"""Encryption for seller verification data (PAN, bank account number, uploaded documents).

The key lives in the KYC_ENCRYPTION_KEY setting, never in the database. Several keys can be
listed, separated by commas: the first one encrypts, all of them can decrypt (for key changes).
"""
from cryptography.fernet import Fernet, InvalidToken, MultiFernet
from django.conf import settings


class KycNotConfigured(Exception):
    pass


def _fernet():
    keys = [k.strip() for k in settings.KYC_ENCRYPTION_KEY.split(",") if k.strip()]
    if not keys:
        raise KycNotConfigured("Seller verification is not set up on the server yet.")
    try:
        return MultiFernet([Fernet(k) for k in keys])
    except ValueError:
        raise KycNotConfigured("The verification encryption key is not valid.")


def is_configured():
    try:
        _fernet()
        return True
    except KycNotConfigured:
        return False


def encrypt_text(value):
    return _fernet().encrypt(value.encode()).decode() if value else ""


def decrypt_text(token):
    if not token:
        return ""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return ""


def encrypt_bytes(data):
    return _fernet().encrypt(data)


def decrypt_bytes(token):
    return _fernet().decrypt(bytes(token))
