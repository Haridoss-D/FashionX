from django.http import JsonResponse
from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .admin_views import (
    AdminCustomersView, AdminEnquiryListView, AdminEnquiryUpdateView, AdminOrderListView, AdminSheetsView, AdminOrderUpdateView, AdminProductViewSet, AdminStatsView,
)
from .admin_seller_views import AdminPayoutView, AdminSellersView, AdminSellerUpdateView
from .account_views import LoginView, LogoutView, MeView, MyOrdersView, RegisterView
from .payment_views import CancelPaymentView, RazorpayWebhookView, VerifyPaymentView
from .enquiry_views import EnquiryCreateView
from .kyc_views import AdminDocumentView, AdminKycView, SellerDocumentView, SellerKycView
from .seller_views import (
    SellerEarningsView, SellerMeView, SellerOrdersView, SellerPackView,
    SellerProductViewSet, SellerStatsView,
)
from .tracking_views import CancelOrderView, TrackOrderView
from .views import CategoryViewSet, OrderCreateView, ProductViewSet, delivery_info

router = DefaultRouter()
router.register("categories", CategoryViewSet, basename="category")
router.register("products", ProductViewSet, basename="product")
router.register("admin/products", AdminProductViewSet, basename="admin-product")
router.register("seller/products", SellerProductViewSet, basename="seller-product")


def health(request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("health/", health),
    path("orders/", OrderCreateView.as_view()),
    path("orders/mine/", MyOrdersView.as_view()),
    path("orders/track/", TrackOrderView.as_view()),
    path("orders/cancel/", CancelOrderView.as_view()),
    path("delivery/", delivery_info),
    path("seller/me/", SellerMeView.as_view()),
    path("seller/verification/", SellerKycView.as_view()),
    path("seller/verification/documents/", SellerDocumentView.as_view()),
    path("admin/sellers/<int:pk>/verification/", AdminKycView.as_view()),
    path("admin/sellers/<int:pk>/documents/<str:kind>/", AdminDocumentView.as_view()),
    path("seller/stats/", SellerStatsView.as_view()),
    path("seller/orders/", SellerOrdersView.as_view()),
    path("seller/order-items/<int:pk>/", SellerPackView.as_view()),
    path("seller/earnings/", SellerEarningsView.as_view()),
    path("admin/sellers/", AdminSellersView.as_view()),
    path("admin/sellers/<int:pk>/", AdminSellerUpdateView.as_view()),
    path("admin/sellers/<int:pk>/payouts/", AdminPayoutView.as_view()),
    path("enquiries/", EnquiryCreateView.as_view()),
    path("admin/enquiries/", AdminEnquiryListView.as_view()),
    path("admin/enquiries/<int:pk>/", AdminEnquiryUpdateView.as_view()),
    path("admin/stats/", AdminStatsView.as_view()),
    path("admin/orders/", AdminOrderListView.as_view()),
    path("admin/orders/<int:pk>/", AdminOrderUpdateView.as_view()),
    path("admin/customers/", AdminCustomersView.as_view()),
    path("admin/sheets/", AdminSheetsView.as_view()),
    path("auth/register/", RegisterView.as_view()),
    path("auth/login/", LoginView.as_view()),
    path("auth/logout/", LogoutView.as_view()),
    path("auth/me/", MeView.as_view()),
    path("payments/verify/", VerifyPaymentView.as_view()),
    path("payments/cancel/", CancelPaymentView.as_view()),
    path("payments/webhook/", RazorpayWebhookView.as_view()),
    path("", include(router.urls)),
]
