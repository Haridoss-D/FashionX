from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class Profile(models.Model):
    """Extra customer details that Django's built-in User does not have."""
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    phone = models.CharField(max_length=20, blank=True)
    notify_orders = models.BooleanField(default=True)   # order updates
    notify_offers = models.BooleanField(default=False)  # offers and new arrivals (opt-in)

    def __str__(self):
        return f"Profile of {self.user}"


class Category(models.Model):
    name = models.CharField(max_length=80, unique=True)
    slug = models.SlugField(unique=True)
    image_url = models.URLField(blank=True)

    class Meta:
        verbose_name_plural = "categories"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Product(models.Model):
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name="products")
    name = models.CharField(max_length=160)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    mrp = models.DecimalField(
        "MRP (original price)", max_digits=10, decimal_places=2, null=True, blank=True,
        help_text="Fill only if the product is on sale.",
    )
    image_url = models.URLField(blank=True, help_text="Link to the product photo")
    sizes = models.JSONField(default=list, blank=True, help_text='Example: ["S", "M", "L", "XL"]')
    colors = models.JSONField(default=list, blank=True, help_text='Example: ["Black", "Beige"]')
    rating = models.DecimalField(max_digits=2, decimal_places=1, default=Decimal("0.0"))
    rating_count = models.PositiveIntegerField(default=0)
    stock = models.PositiveIntegerField(default=0)
    is_featured = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    highlights = models.JSONField(default=list, blank=True, help_text='Short key facts: [{"label": "Fabric", "value": "Cotton"}]')
    features = models.TextField(blank=True, help_text="One feature per line")
    specifications = models.JSONField(default=list, blank=True, help_text='Table rows: [{"label": "Fit", "value": "Regular"}]')
    manufacturer_info = models.TextField(blank=True)
    seller = models.ForeignKey("Seller", null=True, blank=True, on_delete=models.SET_NULL, related_name="products")  # empty = sold by the shop itself
    awaiting_approval = models.BooleanField(default=False, help_text="A seller product waiting for the shop to check it.")
    admin_note = models.CharField(max_length=500, blank=True, help_text="Why a seller product was sent back.")
    hidden_by_suspension = models.BooleanField(default=False)
    return_days = models.PositiveSmallIntegerField(
        default=7, help_text="Days allowed for returns. 0 means no returns."
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.name

    @property
    def discount_percent(self):
        if self.mrp and self.mrp > self.price:
            return int(round((self.mrp - self.price) / self.mrp * 100))
        return 0


class Order(models.Model):
    class Payment(models.TextChoices):
        ONLINE = "ONLINE", "Online (Razorpay)"
        COD = "COD", "Cash on Delivery"

    class PaymentStatus(models.TextChoices):
        PENDING = "PENDING", "Pending"
        PAID = "PAID", "Paid"
        FAILED = "FAILED", "Failed"

    class Status(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SHIPPED = "SHIPPED", "Shipped"
        DELIVERED = "DELIVERED", "Delivered"
        CANCELLED = "CANCELLED", "Cancelled"

    order_number = models.CharField(max_length=20, unique=True, editable=False, blank=True, null=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="orders"
    )  # empty for guest checkout
    full_name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=20)
    address = models.TextField()
    city = models.CharField(max_length=80)
    state = models.CharField(max_length=80)
    pin_code = models.CharField(max_length=10)

    payment_method = models.CharField(max_length=10, choices=Payment.choices)
    payment_status = models.CharField(max_length=10, choices=PaymentStatus.choices, default=PaymentStatus.PENDING)
    razorpay_order_id = models.CharField(max_length=60, blank=True)
    razorpay_payment_id = models.CharField(max_length=60, blank=True)

    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    shipping = models.DecimalField(max_digits=8, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    estimated_delivery = models.DateField(null=True, blank=True)

    synced_to_sheet = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    @property
    def cancel_deadline(self):
        return self.created_at + timedelta(hours=24)

    @property
    def can_cancel(self):
        """Customers may cancel within 24 hours, until the order is shipped."""
        return self.status == self.Status.PENDING and timezone.now() < self.cancel_deadline

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.order_number:
            self.order_number = f"ORD{12000 + self.pk}"
            super().save(update_fields=["order_number"])

    def __str__(self):
        return f"{self.order_number} - {self.full_name}"


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True)
    name = models.CharField(max_length=160)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField(default=1)
    size = models.CharField(max_length=10, blank=True)
    color = models.CharField(max_length=30, blank=True)
    seller = models.ForeignKey("Seller", null=True, blank=True, on_delete=models.SET_NULL, related_name="order_items")
    commission_percent = models.DecimalField(max_digits=4, decimal_places=1, default=0)  # the rate on the day of the order
    packed = models.BooleanField(default=False)  # the seller has packed it

    def __str__(self):
        return f"{self.name} x {self.quantity}"


class Review(models.Model):
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="reviews")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="reviews")
    rating = models.PositiveSmallIntegerField(validators=[MinValueValidator(1), MaxValueValidator(5)])
    comment = models.TextField(blank=True, max_length=1000)
    is_visible = models.BooleanField(default=True, help_text="Untick to hide a review from the shop.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["product", "user"], name="one_review_per_user_and_product"),
        ]

    def __str__(self):
        return f"{self.product} - {self.rating} stars"


class ProductVariant(models.Model):
    """One colour and size of a product, with its own price and stock."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name="variants")
    color = models.CharField(max_length=30, blank=True)
    size = models.CharField(max_length=10, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    mrp = models.DecimalField("MRP (original price)", max_digits=10, decimal_places=2, null=True, blank=True)
    stock = models.PositiveIntegerField(default=0)
    image_url = models.URLField(blank=True, help_text="Photo for this colour")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(fields=["product", "color", "size"], name="unique_variant_per_product"),
        ]

    def __str__(self):
        return f"{self.product} {self.color} {self.size}".strip()


class Enquiry(models.Model):
    """Messages from the Become a Seller, Advertise and Customer Care forms."""

    class Kind(models.TextChoices):
        SELLER = "SELLER", "Become a seller"
        ADVERTISE = "ADVERTISE", "Advertise"
        SUPPORT = "SUPPORT", "Customer care"

    kind = models.CharField(max_length=10, choices=Kind.choices)
    name = models.CharField(max_length=120)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20)
    business = models.CharField(max_length=120, blank=True)
    order_number = models.CharField(max_length=20, blank=True)
    message = models.TextField(max_length=2000)
    is_done = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "enquiries"

    def __str__(self):
        return f"{self.get_kind_display()} - {self.name}"


class Seller(models.Model):
    """A shop owner who sells their own products through FashionX."""

    class Status(models.TextChoices):
        PENDING = "PENDING", "Waiting for approval"
        APPROVED = "APPROVED", "Approved"
        SUSPENDED = "SUSPENDED", "Suspended"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="seller")
    business_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    city = models.CharField(max_length=80, blank=True)
    about = models.TextField(max_length=500, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    commission_percent = models.DecimalField(
        max_digits=4, decimal_places=1, default=0,
        validators=[MinValueValidator(0), MaxValueValidator(50)],
        help_text="The share of each sale that the shop keeps.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.business_name


class Payout(models.Model):
    """Money the shop has paid out to a seller."""
    seller = models.ForeignKey(Seller, on_delete=models.CASCADE, related_name="payouts")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    reference = models.CharField(max_length=100, blank=True, help_text="Bank or UPI reference")
    note = models.CharField(max_length=200, blank=True)
    paid_on = models.DateField(default=timezone.localdate)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-paid_on", "-id"]

    def __str__(self):
        return f"{self.seller} {self.amount}"


class SellerVerification(models.Model):
    """The documents and details a seller must give before the shop approves them."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Not submitted"
        SUBMITTED = "SUBMITTED", "Under review"
        NEEDS_CHANGES = "NEEDS_CHANGES", "Changes needed"
        APPROVED = "APPROVED", "Verified"
        REJECTED = "REJECTED", "Rejected"

    class BusinessType(models.TextChoices):
        INDIVIDUAL = "INDIVIDUAL", "Individual or proprietorship"
        PARTNERSHIP = "PARTNERSHIP", "Partnership or LLP"
        COMPANY = "COMPANY", "Company"

    seller = models.OneToOneField(Seller, on_delete=models.CASCADE, related_name="verification")
    status = models.CharField(max_length=14, choices=Status.choices, default=Status.DRAFT)
    business_type = models.CharField(max_length=12, choices=BusinessType.choices, blank=True)
    legal_name = models.CharField(max_length=150, blank=True)  # as on the PAN or GST certificate
    gstin = models.CharField(max_length=15, blank=True)
    gst_exempt = models.BooleanField(default=False)
    gst_exempt_reason = models.CharField(max_length=300, blank=True)
    pan_enc = models.TextField(blank=True)  # encrypted PAN number
    bank_account_holder = models.CharField(max_length=120, blank=True)
    bank_account_enc = models.TextField(blank=True)  # encrypted account number
    bank_ifsc = models.CharField(max_length=11, blank=True)
    address_line = models.CharField(max_length=200, blank=True)
    address_city = models.CharField(max_length=80, blank=True)
    address_state = models.CharField(max_length=80, blank=True)
    address_pin = models.CharField(max_length=6, blank=True)
    sells_branded = models.BooleanField(default=False)
    reviewer_note = models.CharField(max_length=500, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Verification of {self.seller}"


class SellerDocument(models.Model):
    """One uploaded file. The file itself is stored encrypted."""

    class Kind(models.TextChoices):
        GST_CERTIFICATE = "GST_CERTIFICATE", "GST certificate"
        PAN_CARD = "PAN_CARD", "PAN card"
        SIGNATORY_PAN = "SIGNATORY_PAN", "Authorised person's PAN card"
        BANK_PROOF = "BANK_PROOF", "Cancelled cheque or bank statement"
        ADDRESS_PROOF = "ADDRESS_PROOF", "Pickup and business address proof"
        SIGNATURE = "SIGNATURE", "Signature"
        ENTITY_PROOF = "ENTITY_PROOF", "Incorporation or partnership document"
        BRAND_PROOF = "BRAND_PROOF", "Brand or trademark proof"
        LICENSE = "LICENSE", "Category licence"

    verification = models.ForeignKey(SellerVerification, on_delete=models.CASCADE, related_name="documents")
    kind = models.CharField(max_length=16, choices=Kind.choices)
    content_type = models.CharField(max_length=30)
    size = models.PositiveIntegerField()
    data_enc = models.BinaryField(editable=False)
    uploaded_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["verification", "kind"], name="one_document_per_kind"),
        ]

    def __str__(self):
        return f"{self.get_kind_display()} ({self.verification.seller})"
