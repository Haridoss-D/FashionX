"""How much a seller has earned, from the order lines that carry their name."""
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Q, Sum

from .models import Order, OrderItem, Payout

# Same rule as the admin: Cash on Delivery orders, or online orders that were paid
VISIBLE_ITEM = Q(order__payment_method=Order.Payment.COD) | Q(order__payment_status=Order.PaymentStatus.PAID)
VISIBLE_ORDER = Q(payment_method=Order.Payment.COD) | Q(payment_status=Order.PaymentStatus.PAID)


def money(value):
    return Decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def seller_lines(seller):
    return (
        OrderItem.objects.filter(VISIBLE_ITEM, seller=seller)
        .exclude(order__status=Order.Status.CANCELLED)
        .select_related("order")
        .order_by("-order__created_at", "-id")
    )


def line_amounts(item):
    """(sale, commission, seller's share) for one order line."""
    sale = money(item.price * item.quantity)
    commission = money(sale * item.commission_percent / 100)
    return sale, commission, sale - commission


def seller_summary(seller):
    """Only delivered orders count as earned. Orders still on the way are shown as pending."""
    sales = commission = pending = Decimal("0")
    for item in seller_lines(seller):
        sale, fee, net = line_amounts(item)
        if item.order.status == Order.Status.DELIVERED:
            sales += sale
            commission += fee
        else:
            pending += net
    paid = Payout.objects.filter(seller=seller).aggregate(total=Sum("amount"))["total"] or Decimal("0")
    earned = sales - commission
    return {
        "delivered_sales": float(sales), "commission": float(commission), "earned": float(earned),
        "pending": float(pending), "paid": float(paid), "balance": float(earned - paid),
    }
