from typing import Optional

from fastapi import Depends, Header, Request

from app.auth.models import AuthenticatedUser
from app.auth.verifier import SupabaseTokenVerifier
from app.core.config import Settings, get_settings
from app.core.exceptions import AuthenticationError

_verifier: Optional[SupabaseTokenVerifier] = None


def get_token_verifier(settings: Settings = Depends(get_settings)) -> SupabaseTokenVerifier:
    global _verifier
    if _verifier is None or _verifier.settings != settings:
        _verifier = SupabaseTokenVerifier(settings)
    return _verifier


async def get_current_user(
    request: Request,
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    verifier: SupabaseTokenVerifier = Depends(get_token_verifier),
) -> AuthenticatedUser:
    """Reusable authenticated user dependency.

    Enforces Bearer token presence, validates signature, issuer, audience and expiry,
    and derives the authenticated user ID strictly from the verified token.
    Never accepts client-supplied user_id.
    """
    if not authorization:
        raise AuthenticationError("Authorization header is required.")

    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise AuthenticationError("Authorization header must use the Bearer scheme.")

    token = parts[1].strip()
    user = verifier.verify_token(token)
    path = request.url.path
    if request.method == "POST":
        limits = {"silent-assist": (6,3600), "analysis": (20,3600), "evidence": (30,3600), "referrals": (20,3600)}
        operation = path.rsplit("/", 1)[-1]
        if operation in limits:
            from app.core.limits import charge
            charge(f"{operation}:{user.id}", *limits[operation], verifier.settings)
    if user.partner_org and path.startswith("/api/v1/partner/"):
        from app.core.limits import charge
        charge(f"org:{user.partner_org}", 300, 60, verifier.settings)
    return user
