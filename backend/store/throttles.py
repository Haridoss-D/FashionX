from rest_framework.throttling import SimpleRateThrottle


class TrackThrottle(SimpleRateThrottle):
    """Limits order lookups and cancellations, so nobody can guess order numbers."""
    scope = "track"

    def get_rate(self):
        return "40/hour"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class EnquiryThrottle(SimpleRateThrottle):
    """Limits the seller, advertise and support forms, to stop spam."""
    scope = "enquiries"

    def get_rate(self):
        return "10/hour"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class KycThrottle(SimpleRateThrottle):
    """Limits verification uploads and saves, per logged-in user."""
    scope = "kyc"

    def get_rate(self):
        return "120/hour"

    def get_cache_key(self, request, view):
        ident = request.user.pk if request.user and request.user.is_authenticated else self.get_ident(request)
        return self.cache_format % {"scope": self.scope, "ident": ident}
