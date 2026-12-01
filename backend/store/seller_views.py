from decimal import Decimal

from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions, serializers, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from .admin_serializers import SellerProductSerializer
from .earnings import VISIBLE_ITEM, VISIBLE_ORDER, line_amounts, seller_lines, seller_summary
from .models import Order, OrderItem, Payout, Product, Seller
from .serializers import normalize_phone


class IsApprovedSeller(permissions.BasePermission):
    message = "You need an approved seller account."

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user and user.is_authenticated and hasattr(user, "seller")
            and user.seller.status == Seller.Status.APPROVED
        )


def seller_payload(seller):
    return {
        "id": seller.id, "business_name": seller.business_name, "phone": seller.phone, "city": seller.city,
        "about": seller.about, "status": seller.status, "commission_percent": float(seller.commission_percent),
    }


class SellerApplySerializer(serializers.Serializer):
    business_name = serializers.CharField(max_length=120)
    phone = serializers.CharField(max_length=20)
    city = serializers.CharField(max_length=80, required=False, allow_blank=True)
    about = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate_phone(self, value):
        return normalize_phone(value)


class SellerMeView(APIView):
    """GET /api/seller/me/ tells the app whether this customer is a seller yet.  POST applies."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        seller = getattr(request.user, "seller", None)
        return Response({"seller": seller_payload(seller) if seller else None})

    def post(self, request):
        if hasattr(request.user, "seller"):
            return Response({"detail": "You have already applied."}, status=400)
        data = SellerApplySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        seller = Seller.objects.create(user=request.user, **data.validated_data)
        return Response({"seller": seller_payload(seller)}, status=201)


class SellerStatsView(APIView):
    permission_classes = [IsApprovedSeller]

    def get(self, request):
        seller = request.user.seller
        products = Product.objects.filter(seller=seller)
        return Response({
            "seller": seller_payload(seller),
            "live": products.filter(is_active=True).count(),
            "waiting": products.filter(awaiting_approval=True).count(),
            "to_pack": OrderItem.objects.filter(
                VISIBLE_ITEM, seller=seller, packed=False, order__status=Order.Status.PENDING
            ).count(),
            "orders": OrderItem.objects.filter(VISIBLE_ITEM, seller=seller).values("order").distinct().count(),
            "low_stock": list(products.filter(is_active=True, stock__lt=5).values("name", "stock")[:8]),
            **seller_summary(seller),
        })


class SellerProductViewSet(viewsets.ModelViewSet):
    """A seller's own products only."""
    permission_classes = [IsApprovedSeller]
    serializer_class = SellerProductSerializer

    def get_queryset(self):
        return (
            Product.objects.filter(seller=self.request.user.seller)
            .select_related("category", "seller").prefetch_related("variants").order_by("-created_at")
        )

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["seller"] = self.request.user.seller
        return context

    def perform_destroy(self, instance):  # hide instead of delete, so old orders keep their details
        instance.is_active = False
        instance.save(update_fields=["is_active"])


class SellerOrderSerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()
    my_total = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ["order_number", "created_at", "status", "estimated_delivery", "items", "my_total"]

    def _mine(self, order):
        seller_id = self.context["seller"].id
        return [i for i in order.items.all() if i.seller_id == seller_id]

    def get_items(self, order):
        return [
            {"id": i.id, "name": i.name, "color": i.color, "size": i.size, "quantity": i.quantity,
             "price": float(i.price), "packed": i.packed}
            for i in self._mine(order)
        ]

    def get_my_total(self, order):
        return float(sum(i.price * i.quantity for i in self._mine(order)))


class SellerOrdersView(generics.ListAPIView):
    """Orders that contain this seller's products. Customer names and addresses are not shared."""
    permission_classes = [IsApprovedSeller]
    serializer_class = SellerOrderSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["seller"] = self.request.user.seller
        return context

    def get_queryset(self):
        return (
            Order.objects.filter(VISIBLE_ORDER, items__seller=self.request.user.seller)
            .distinct().prefetch_related("items").order_by("-created_at")[:100]
        )


class SellerPackView(APIView):
    """PATCH /api/seller/order-items/<id>/  {packed: true}"""
    permission_classes = [IsApprovedSeller]

    def patch(self, request, pk):
        item = get_object_or_404(OrderItem.objects.select_related("order"), pk=pk, seller=request.user.seller)
        if item.order.status != Order.Status.PENDING:
            return Response({"detail": "This order has already shipped or been cancelled."}, status=400)
        item.packed = request.data.get("packed") is True
        item.save(update_fields=["packed"])
        return Response({"id": item.id, "packed": item.packed})


class SellerEarningsView(APIView):
    permission_classes = [IsApprovedSeller]

    def get(self, request):
        seller = request.user.seller
        lines = []
        for item in seller_lines(seller)[:200]:
            sale, fee, net = line_amounts(item)
            lines.append({
                "order_number": item.order.order_number, "date": item.order.created_at, "name": item.name,
                "quantity": item.quantity, "sale": float(sale), "commission": float(fee), "net": float(net),
                "status": item.order.status,
            })
        payouts = [
            {"id": p.id, "amount": float(p.amount), "reference": p.reference, "note": p.note, "paid_on": p.paid_on}
            for p in Payout.objects.filter(seller=seller)[:50]
        ]
        return Response({
            **seller_summary(seller), "commission_percent": float(seller.commission_percent),
            "lines": lines, "payouts": payouts,
        })
