from django.db.models import Q, Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone
from rest_framework import generics, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from .admin_serializers import (
    AdminOrderSerializer, AdminOrderUpdateSerializer, AdminProductSerializer,
)
from . import sheets
from .models import Enquiry, Order, Product, Seller, SellerVerification

# Orders that count: Cash on Delivery, or online orders that were actually paid.
# (Abandoned online checkouts are left out, same as the Google Sheet.)
VISIBLE = Q(payment_method=Order.Payment.COD) | Q(payment_status=Order.PaymentStatus.PAID)


class StaffOnly:
    permission_classes = [IsAdminUser]  # is_staff accounts only


def month_floor(dt, months_back):
    year, month = dt.year, dt.month - months_back
    while month < 1:
        month += 12
        year -= 1
    return dt.replace(year=year, month=month, day=1, hour=0, minute=0, second=0, microsecond=0)


class AdminStatsView(StaffOnly, APIView):
    def get(self, request):
        orders = Order.objects.filter(VISIBLE)
        paid = Order.objects.filter(payment_status=Order.PaymentStatus.PAID).exclude(status=Order.Status.CANCELLED)

        now = timezone.localtime()
        rows = (
            paid.filter(created_at__gte=month_floor(now, 5))
            .annotate(m=TruncMonth("created_at")).values("m").annotate(total=Sum("total"))
        )
        by_month = {}
        for r in rows:
            m = timezone.localtime(r["m"])
            by_month[(m.year, m.month)] = float(r["total"])
        sales = []
        for back in range(5, -1, -1):
            d = month_floor(now, back)
            sales.append({"label": d.strftime("%b"), "total": by_month.get((d.year, d.month), 0)})

        return Response({
            "products": Product.objects.filter(is_active=True).count(),
            "customers": orders.values("phone").distinct().count(),
            "orders": orders.count(),
            "revenue": float(paid.aggregate(t=Sum("total"))["t"] or 0),
            "sales": sales,
            "new_enquiries": Enquiry.objects.filter(is_done=False).count(),
            "verifications": SellerVerification.objects.filter(status=SellerVerification.Status.SUBMITTED).count(),
            "pending_sellers": Seller.objects.filter(status=Seller.Status.PENDING).count(),
            "pending_products": Product.objects.filter(awaiting_approval=True).count(),
            "recent_orders": AdminOrderSerializer(
                orders.prefetch_related("items__seller").order_by("-created_at")[:5], many=True
            ).data,
        })


class AdminOrderListView(StaffOnly, generics.ListAPIView):
    serializer_class = AdminOrderSerializer

    def get_queryset(self):
        qs = Order.objects.filter(VISIBLE).prefetch_related("items__seller").order_by("-created_at")
        p = self.request.query_params
        if p.get("status"):
            qs = qs.filter(status=p["status"])
        if p.get("search"):
            term = p["search"]
            qs = qs.filter(Q(order_number__icontains=term) | Q(full_name__icontains=term) | Q(phone__icontains=term))
        return qs[:200]


class AdminOrderUpdateView(StaffOnly, generics.UpdateAPIView):
    queryset = Order.objects.all()
    serializer_class = AdminOrderUpdateSerializer
    http_method_names = ["patch"]


class AdminProductViewSet(StaffOnly, viewsets.ModelViewSet):
    queryset = Product.objects.select_related("category", "seller").prefetch_related("variants").order_by("-created_at")
    serializer_class = AdminProductSerializer

    def perform_destroy(self, instance):
        # Hide instead of delete, so old orders keep their product details
        instance.is_active = False
        instance.save(update_fields=["is_active"])

    @action(detail=True, methods=["post"])
    def review(self, request, pk=None):
        """POST {approve: true}  or  {approve: false, note: "what to fix"} for a seller's product."""
        product = self.get_object()
        if request.data.get("approve") is True:
            if product.seller_id and product.seller.status != Seller.Status.APPROVED:
                return Response({"detail": "This seller is not approved, so the product cannot go live."}, status=400)
            product.awaiting_approval, product.is_active, product.admin_note = False, True, ""
        else:
            note = str(request.data.get("note", "")).strip()[:500]
            if not note:
                return Response({"detail": "Tell the seller what to fix."}, status=400)
            product.awaiting_approval, product.is_active, product.admin_note = False, False, note
        product.save(update_fields=["awaiting_approval", "is_active", "admin_note"])
        return Response(self.get_serializer(product).data)


class AdminCustomersView(StaffOnly, APIView):
    """One row per mobile number, built from orders (guests included)."""

    def get(self, request):
        customers = {}
        for o in Order.objects.filter(VISIBLE).order_by("created_at"):
            c = customers.setdefault(o.phone, {"phone": o.phone, "orders": 0, "total_spent": 0})
            c.update(name=o.full_name, email=o.email, city=o.city, last_order=o.created_at)
            if o.status != Order.Status.CANCELLED:
                c["orders"] += 1
                c["total_spent"] += float(o.total)
        return Response(sorted(customers.values(), key=lambda c: c["last_order"], reverse=True))


def sheets_hint(error):
    e = error.lower()
    if "json" in e:
        return "GOOGLE_SERVICE_ACCOUNT_JSON in Render is not valid. Paste the whole key file again."
    if "invalid_grant" in e or "401" in e:
        return "The key looks invalid or deleted. Create a new JSON key and paste it into Render."
    if "403" in e or "permission" in e:
        return "Share the Google Sheet with the service account email as Editor."
    if "404" in e or "notfound" in e:
        return "Check GOOGLE_SHEET_ID, and that the sheet is shared with the service account email."
    return ""


class AdminSheetsView(StaffOnly, APIView):
    """GET: is the Google Sheet connected?   POST: copy orders that are not in the sheet yet."""

    def get(self, request):
        data = {
            "configured": sheets.is_configured(), "connected": False, "title": "", "error": "", "hint": "",
            "unsynced": Order.objects.filter(VISIBLE, synced_to_sheet=False).count(),
        }
        if data["configured"]:
            try:
                data["title"] = sheets._spreadsheet().title
                data["connected"] = True
            except Exception as exc:
                data["error"] = f"{type(exc).__name__}: {exc}"[:300]
                data["hint"] = sheets_hint(data["error"])
        return Response(data)

    def post(self, request):
        if not sheets.is_configured():
            return Response({"detail": "Google Sheets is not set up on the server."}, status=400)
        done = failed = 0
        error = ""
        for order in Order.objects.filter(VISIBLE, synced_to_sheet=False).order_by("created_at")[:10]:
            try:
                if sheets.sync_order(order.pk):
                    done += 1
            except Exception as exc:
                failed += 1
                error = error or f"{type(exc).__name__}: {exc}"[:300]
        return Response({
            "synced": done, "failed": failed, "error": error, "hint": sheets_hint(error),
            "remaining": Order.objects.filter(VISIBLE, synced_to_sheet=False).count(),
        })


from rest_framework import serializers as drf_serializers  # noqa: E402


class AdminEnquirySerializer(drf_serializers.ModelSerializer):
    kind_label = drf_serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = Enquiry
        fields = [
            "id", "kind", "kind_label", "name", "email", "phone", "business", "order_number",
            "message", "is_done", "created_at",
        ]
        read_only_fields = [f for f in fields if f != "is_done"]


class AdminEnquiryListView(StaffOnly, generics.ListAPIView):
    serializer_class = AdminEnquirySerializer

    def get_queryset(self):
        qs = Enquiry.objects.all()
        p = self.request.query_params
        if p.get("kind"):
            qs = qs.filter(kind=p["kind"])
        if p.get("done") in ("true", "false"):
            qs = qs.filter(is_done=p["done"] == "true")
        return qs[:200]


class AdminEnquiryUpdateView(StaffOnly, generics.UpdateAPIView):
    queryset = Enquiry.objects.all()
    serializer_class = AdminEnquirySerializer
    http_method_names = ["patch"]
