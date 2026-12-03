"""Format checks for Indian business IDs.

These catch typos. They do NOT prove that a PAN or GSTIN is real or belongs to the seller:
the shop owner still checks the documents and the GST portal by hand.
"""
import re

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
GSTIN_RE = re.compile(r"^(0[1-9]|[12][0-9]|3[0-8]|97|99)[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")
IFSC_RE = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")
ACCOUNT_RE = re.compile(r"^[0-9]{9,18}$")
PIN_RE = re.compile(r"^[1-9][0-9]{5}$")

_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"


def clean(value):
    return re.sub(r"\s+", "", str(value or "")).upper()


def valid_pan(value):
    return bool(PAN_RE.match(value))


def gstin_checksum_ok(gstin):
    total = 0
    for i, ch in enumerate(gstin[:14]):
        n = _CHARS.index(ch) * (1 if i % 2 == 0 else 2)
        total += n // 36 + n % 36
    return _CHARS[(36 - total % 36) % 36] == gstin[14]


def valid_gstin(value):
    return bool(GSTIN_RE.match(value)) and gstin_checksum_ok(value)


def valid_ifsc(value):
    return bool(IFSC_RE.match(value))


def valid_account(value):
    return bool(ACCOUNT_RE.match(value))


def valid_pin(value):
    return bool(PIN_RE.match(value))


def gstin_matches_pan(gstin, pan):
    """Characters 3 to 12 of a GSTIN are the holder's PAN."""
    return gstin[2:12] == pan


def mask(value, keep=4):
    return "•" * max(len(value) - keep, 0) + value[-keep:] if value else ""
