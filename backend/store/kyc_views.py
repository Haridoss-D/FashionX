from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from . import kyc_crypto as crypto
from . import kyc_validators as check
from .models import Seller, SellerDocument, SellerVerification
from .throttles import KycThrottle

Kind = SellerDocument.Kind
MAX_FILE_BYTES = 3 * 1024 * 1024
LOCKED = (SellerVerification.Status.SUBMITTED, SellerVerification.Status.APPROVED)

TEXT_FIELDS = ["legal_name", "gst_exempt_reason", "bank_account_holder", "address_line", "address_city", "address_state"]


def required_documents(v):
    docs = [Kind.PAN_CARD, Kind.BANK_PROOF, Kind.ADDRESS_PROOF, Kind.SIGNATURE]
    if not v.gst_exempt:
        docs.append(Kind.GST_CERTIFICATE)
    if v.business_type in (SellerVerification.BusinessType.PARTNERSHIP, SellerVerification.BusinessType.COMPANY):
        docs += [Kind.ENTITY_PROOF, Kind.SIGNATORY_PAN]
    if v.sells_branded:
        docs.append(Kind.BRAND_PROOF)
    return [str(d) for d in docs]


def sniff_file(head):
    """The real file type, from its first bytes. A renamed file is rejected."""
    if head.startswith(b"%PDF"):
        return "application/pdf"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    return ""


def document_list(v):
    return [
        {"kind": d.kind, "label": d.get_kind_display(), "size": d.size, "uploaded_at": d.uploaded_at}
        for d in v.documents.all()
    ]


def seller_view_payload(v):
    return {
        "status": v.status, "status_label": v.get_status_display(), "note": v.reviewer_note,
        "locked": v.status in LOCKED,
        "business_type": v.business_type, "legal_name": v.legal_name, "gstin": v.gstin,
        "gst_exempt": v.gst_exempt, "gst_exempt_reason": v.gst_exempt_reason,
        "pan_masked": check.mask(crypto.decrypt_text(v.pan_enc)),
        "bank_account_holder": v.bank_account_holder,
        "bank_account_masked": check.mask(crypto.decrypt_text(v.bank_account_enc)),
        "bank_ifsc": v.bank_ifsc, "address_line": v.address_line, "address_city": v.address_city,
        "address_state": v.address_state, "address_pin": v.address_pin, "sells_branded": v.sells_branded,
        "documents": document_list(v), "required": required_documents(v),
    }


def blank_verification(seller):
    v, _ = SellerVerification.objects.get_or_create(seller=seller)
    return v


class SellerKycView(APIView):
    """The seller's own verification. Only the seller can see it, and only while it is not locked."""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [KycThrottle]

    def _seller(self, request):
        return getattr(request.user, "seller", None)

    def _guard(self, request, editing):
        seller = self._seller(request)
        if not seller:
            return None, Response({"detail": "Apply as a seller first."}, status=400)
        if seller.status == Seller.Status.SUSPENDED:
            return None, Response({"detail": "Your account is suspended."}, status=403)
        if not crypto.is_configured():
            return None, Response({"detail": "Seller verification is not set up on the server yet."}, status=503)
        v = blank_verification(seller)
        if editing and v.status in LOCKED:
            return None, Response({"detail": "Your verification is locked. Contact customer care to change it."}, status=409)
        return v, None

    def get(self, request):
        v, error = self._guard(request, editing=False)
        return error or Response(seller_view_payload(v))

    def put(self, request):
        """Save the details so far. Empty fields are left alone."""
        v, error = self._guard(request, editing=True)
        if error:
            return error
        data, errors = {}, {}
        post = request.data

        def text(name, limit):
            if name in post:
                data[name] = str(post.get(name) or "").strip()[:limit]

        for name in TEXT_FIELDS:
            text(name, 300 if name == "gst_exempt_reason" else 200)
        if "business_type" in post:
            if post["business_type"] not in SellerVerification.BusinessType.values + [""]:
                errors["business_type"] = "Choose your business type."
            data["business_type"] = post["business_type"]
        for flag in ("gst_exempt", "sells_branded"):
            if flag in post:
                data[flag] = post[flag] is True or str(post[flag]).lower() == "true"

        for name, validator, message in (
            ("gstin", check.valid_gstin, "That GSTIN does not look right. Check each character."),
            ("bank_ifsc", check.valid_ifsc, "IFSC has 11 characters, like SBIN0001234."),
            ("address_pin", check.valid_pin, "Enter a valid 6-digit PIN code."),
        ):
            if name in post:
                value = check.clean(post.get(name))
                if value and not validator(value):
                    errors[name] = message
                data[name] = value

        pan = check.clean(post.get("pan_number")) if post.get("pan_number") else ""
        if pan and not check.valid_pan(pan):
            errors["pan_number"] = "PAN has 10 characters, like ABCDE1234F."
        account = check.clean(post.get("bank_account_number")) if post.get("bank_account_number") else ""
        if account and not check.valid_account(account):
            errors["bank_account_number"] = "Account numbers have 9 to 18 digits."

        gstin = data.get("gstin", v.gstin)
        known_pan = pan or crypto.decrypt_text(v.pan_enc)
        if gstin and known_pan and "gstin" not in errors and "pan_number" not in errors:
            if not check.gstin_matches_pan(gstin, known_pan):
                errors["gstin"] = "This GSTIN does not belong to the PAN you entered."
        if errors:
            return Response(errors, status=400)

        for name, value in data.items():
            setattr(v, name, value)
        if pan:
            v.pan_enc = crypto.encrypt_text(pan)
        if account:
            v.bank_account_enc = crypto.encrypt_text(account)
        if v.status in (SellerVerification.Status.NEEDS_CHANGES, SellerVerification.Status.REJECTED):
            v.status = SellerVerification.Status.DRAFT
        v.save()
        return Response(seller_view_payload(v))

    def post(self, request):
        """Send for review. Everything required must be filled in."""
        v, error = self._guard(request, editing=True)
        if error:
            return error
        problems = []
        if request.data.get("declaration") is not True:
            problems.append("Tick the box to confirm that your details are true.")
        for label, value in (
            ("business type", v.business_type), ("legal name", v.legal_name), ("PAN number", v.pan_enc),
            ("bank account holder name", v.bank_account_holder), ("bank account number", v.bank_account_enc),
            ("IFSC code", v.bank_ifsc), ("pickup address", v.address_line), ("city", v.address_city),
            ("state", v.address_state), ("PIN code", v.address_pin),
        ):
            if not value:
                problems.append(f"Add your {label}.")
        if not v.gst_exempt and not v.gstin:
            problems.append("Add your GSTIN, or tick that you are not GST registered and say why.")
        if v.gst_exempt and not v.gst_exempt_reason:
            problems.append("Say why you do not need a GSTIN.")
        have = set(v.documents.values_list("kind", flat=True))
        for kind in required_documents(v):
            if kind not in have:
                problems.append(f"Upload: {Kind(kind).label}.")
        if problems:
            return Response({"detail": "Some things are missing.", "problems": problems}, status=400)
        v.status = SellerVerification.Status.SUBMITTED
        v.submitted_at = timezone.now()
        v.reviewer_note = ""
        v.save()
        return Response(seller_view_payload(v))


class SellerDocumentView(SellerKycView):
    parser_classes = [MultiPartParser]

    def post(self, request):
        v, error = self._guard(request, editing=True)
        if error:
            return error
        kind, upload = request.data.get("kind"), request.FILES.get("file")
        if kind not in Kind.values:
            return Response({"detail": "Unknown document type."}, status=400)
        if not upload:
            return Response({"detail": "Choose a file."}, status=400)
        if upload.size > MAX_FILE_BYTES:
            return Response({"detail": "The file is too big. The limit is 3 MB."}, status=400)
        content = upload.read()
        kind_found = sniff_file(content[:8])
        if not kind_found:
            return Response({"detail": "Upload a PDF, JPG or PNG file."}, status=400)
        if kind == Kind.SIGNATURE and kind_found == "application/pdf":
            return Response({"detail": "Upload the signature as an image (JPG or PNG)."}, status=400)
        SellerDocument.objects.update_or_create(
            verification=v, kind=kind,
            defaults={"content_type": kind_found, "size": len(content), "data_enc": crypto.encrypt_bytes(content)},
        )
        if v.status in (SellerVerification.Status.NEEDS_CHANGES, SellerVerification.Status.REJECTED):
            v.status = SellerVerification.Status.DRAFT
            v.save(update_fields=["status"])
        return Response(seller_view_payload(v))

    def delete(self, request):
        v, error = self._guard(request, editing=True)
        if error:
            return error
        v.documents.filter(kind=request.query_params.get("kind", "")).delete()
        return Response(seller_view_payload(v))


# ---------------------------------------------------------------- shop owner side

class StaffOnly:
    permission_classes = [permissions.IsAdminUser]


def admin_payload(v):
    pan = crypto.decrypt_text(v.pan_enc)
    return {
        "status": v.status, "status_label": v.get_status_display(), "note": v.reviewer_note,
        "business_type": v.get_business_type_display(), "legal_name": v.legal_name,
        "gstin": v.gstin, "gst_exempt": v.gst_exempt, "gst_exempt_reason": v.gst_exempt_reason,
        "pan": pan, "bank_account_holder": v.bank_account_holder,
        "bank_account": crypto.decrypt_text(v.bank_account_enc), "bank_ifsc": v.bank_ifsc,
        "address": ", ".join(x for x in (v.address_line, v.address_city, v.address_state, v.address_pin) if x),
        "sells_branded": v.sells_branded, "submitted_at": v.submitted_at, "reviewed_at": v.reviewed_at,
        "documents": document_list(v), "required": required_documents(v),
        "gstin_matches_pan": bool(v.gstin and pan and check.gstin_matches_pan(v.gstin, pan)),
    }


class AdminKycView(StaffOnly, APIView):
    def get(self, request, pk):
        if not crypto.is_configured():
            return Response({"detail": "Verification encryption key is not set on the server."}, status=503)
        seller = get_object_or_404(Seller, pk=pk)
        v = getattr(seller, "verification", None)
        return Response(admin_payload(v) if v else {"status": "NOT_STARTED", "status_label": "Not started", "documents": []})

    def post(self, request, pk):
        """POST {decision: "approve" | "changes" | "reject", note}"""
        seller = get_object_or_404(Seller, pk=pk)
        v = getattr(seller, "verification", None)
        if not v or v.status != SellerVerification.Status.SUBMITTED:
            return Response({"detail": "Only a submitted verification can be reviewed."}, status=400)
        decision = request.data.get("decision")
        note = str(request.data.get("note", "")).strip()[:500]
        if decision == "approve":
            v.status, v.reviewer_note = SellerVerification.Status.APPROVED, ""
        elif decision in ("changes", "reject"):
            if not note:
                return Response({"detail": "Write a note so the seller knows why."}, status=400)
            v.status = SellerVerification.Status.NEEDS_CHANGES if decision == "changes" else SellerVerification.Status.REJECTED
            v.reviewer_note = note
        else:
            return Response({"detail": "Unknown decision."}, status=400)
        v.reviewed_at = timezone.now()
        v.save()
        return Response(admin_payload(v))


class AdminDocumentView(StaffOnly, APIView):
    """Opens one uploaded document. Only shop staff can reach this."""

    def get(self, request, pk, kind):
        doc = get_object_or_404(SellerDocument, verification__seller_id=pk, kind=kind)
        try:
            data = crypto.decrypt_bytes(doc.data_enc)
        except crypto.KycNotConfigured:
            return Response({"detail": "Verification encryption key is not set on the server."}, status=503)
        except Exception:
            return Response({"detail": "This file could not be decrypted. Check the encryption key."}, status=500)
        extension = {"application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg"}[doc.content_type]
        response = HttpResponse(data, content_type=doc.content_type)
        response["Content-Disposition"] = f'inline; filename="{kind.lower()}.{extension}"'
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "no-store"
        return response
