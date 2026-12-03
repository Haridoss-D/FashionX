from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from .earnings import VISIBLE_ITEM, seller_summary
from .models import OrderItem, Payout, Product, Seller, SellerVerification


def admin_seller_payload(seller):
    products = Product.objects.filter(seller=seller)
    return {
        "id": seller.id, "business_name": seller.business_name, "username": seller.user.username,
        "email": seller.user.email, "phone": seller.phone, "city": seller.city, "about": seller.about,
        "status": seller.status, "status_label": seller.get_status_display(),
        "verification_status": getattr(getattr(seller, "verification", None), "status", "NOT_STARTED"),
        "commission_percent": float(seller.commission_percent), "created_at": seller.created_at,
        "products_live": products.filter(is_active=True).count(),
        "products_waiting": products.filter(awaiting_approval=True).count(),
        "orders": OrderItem.objects.filter(VISIBLE_ITEM, seller=seller).values("order").distinct().count(),
        **seller_summary(seller),
    }


class AdminSellersView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        sellers = Seller.objects.select_related("user")
        if request.query_params.get("status") in Seller.Status.values:
            sellers = sellers.filter(status=request.query_params["status"])
        return Response([admin_seller_payload(s) for s in sellers])


class AdminSellerUpdateView(APIView):
    """PATCH /api/admin/sellers/<id>/  {status, commission_percent}"""
    permission_classes = [IsAdminUser]

    def patch(self, request, pk):
        seller = get_object_or_404(Seller.objects.select_related("user"), pk=pk)
        status = request.data.get("status", seller.status)
        if status not in Seller.Status.values:
            return Response({"detail": "Unknown status."}, status=400)

        if "commission_percent" in request.data:
            try:
                rate = Decimal(str(request.data["commission_percent"]))
            except InvalidOperation:
                return Response({"detail": "Enter the commission as a number."}, status=400)
            if not Decimal("0") <= rate <= Decimal("50"):
                return Response({"detail": "Commission must be between 0 and 50 percent."}, status=400)
            seller.commission_percent = rate
        elif status == Seller.Status.APPROVED and seller.status == Seller.Status.PENDING:
            return Response({"detail": "Set the commission before approving."}, status=400)
        if status == Seller.Status.APPROVED and seller.status == Seller.Status.PENDING:
            verification = getattr(seller, "verification", None)
            if not verification or verification.status != SellerVerification.Status.APPROVED:
                return Response({"detail": "Review and approve the seller's verification documents first."}, status=400)

        with transaction.atomic():
            before = seller.status
            seller.status = status
            seller.save()
            if status == Seller.Status.SUSPENDED and before != Seller.Status.SUSPENDED:
                # a suspended seller's products leave the shop at once
                Product.objects.filter(seller=seller, is_active=True).update(is_active=False, hidden_by_suspension=True)
            if status == Seller.Status.APPROVED and before == Seller.Status.SUSPENDED:
                Product.objects.filter(seller=seller, hidden_by_suspension=True).update(
                    is_active=True, hidden_by_suspension=False
                )
        return Response(admin_seller_payload(seller))


class AdminPayoutView(APIView):
    """GET /api/admin/sellers/<id>/payouts/   POST records a payment you made to the seller."""
    permission_classes = [IsAdminUser]

    def get(self, request, pk):
        seller = get_object_or_404(Seller, pk=pk)
        return Response([
            {"id": p.id, "amount": float(p.amount), "reference": p.reference, "note": p.note, "paid_on": p.paid_on}
            for p in Payout.objects.filter(seller=seller)
        ])

    def post(self, request, pk):
        seller = get_object_or_404(Seller.objects.select_related("user"), pk=pk)
        try:
            amount = Decimal(str(request.data.get("amount", ""))).quantize(Decimal("0.01"))
        except InvalidOperation:
            return Response({"detail": "Enter the amount as a number."}, status=400)
        balance = Decimal(str(seller_summary(seller)["balance"]))
        if amount <= 0:
            return Response({"detail": "The amount must be more than zero."}, status=400)
        if amount > balance:
            return Response({"detail": f"That is more than the balance owed (₹{balance})."}, status=400)
        Payout.objects.create(
            seller=seller, amount=amount,
            reference=str(request.data.get("reference", ""))[:100], note=str(request.data.get("note", ""))[:200],
        )
        return Response(admin_seller_payload(seller), status=201)
