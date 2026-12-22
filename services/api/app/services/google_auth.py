"""Sign in with Google: verify the ID token, then find the account it belongs to.

Students and lecturers need their school Google Workspace account (ADR 0007). A student with no
account yet gets one on first sign-in, with the code from the school address: it has no class by
itself; joining one needs the lecturer's approval. Lecturer and admin accounts are created by an
admin.
"""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import conflict, forbidden
from app.models import Role, Student, User
from app.services.audit import audit

_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str
    email: str
    email_verified: bool
    hosted_domain: str | None  # "hd" claim: set only for Google Workspace accounts
    name: str = ""  # display name on the Google account


class InvalidGoogleToken(Exception):
    pass


def verify_token(credential: str) -> GoogleIdentity:
    """Check signature, audience, issuer and expiry with Google's public keys."""
    client_id = get_settings().google_client_id
    if not client_id:
        raise InvalidGoogleToken("Google sign-in is not configured")
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    try:
        claims = id_token.verify_oauth2_token(credential, google_requests.Request(), client_id)
    except ValueError as exc:  # bad signature, wrong audience, expired...
        raise InvalidGoogleToken(str(exc)) from exc
    if claims.get("iss") not in _ISSUERS:
        raise InvalidGoogleToken("wrong issuer")
    return GoogleIdentity(
        sub=str(claims["sub"]),
        email=str(claims.get("email", "")).lower(),
        email_verified=bool(claims.get("email_verified")),
        hosted_domain=(str(claims["hd"]).lower() if claims.get("hd") else None),
        name=str(claims.get("name", "")).strip(),
    )


_TOKEN_URL = "https://oauth2.googleapis.com/token"


def _post_token(data: dict[str, str]) -> dict[str, object]:
    """POST to Google's token endpoint. Separate so tests can replace the network call."""
    import requests  # installed with google-auth[requests]

    try:
        r = requests.post(_TOKEN_URL, data=data, timeout=10)
    except requests.RequestException as exc:
        raise InvalidGoogleToken("token endpoint unreachable") from exc
    if r.status_code != 200:
        # Google's error body names the problem (invalid_grant...); it holds no secret.
        raise InvalidGoogleToken(f"token endpoint returned {r.status_code}")
    body = r.json()
    return body if isinstance(body, dict) else {}


def code_flow_enabled() -> bool:
    s = get_settings()
    return bool(s.google_client_id and s.google_client_secret)


CALLBACK_PATH = "/google-callback"


def valid_redirect_uri(uri: str) -> bool:
    """The web app's callback page: https (or http on localhost), path /google-callback.

    Google also refuses a redirect URI that is not registered on the OAuth client or that
    differs from the one the code was issued for; this check only keeps junk away from it.
    """
    from urllib.parse import urlsplit

    try:
        parts = urlsplit(uri)
    except ValueError:
        return False
    local = parts.hostname in {"localhost", "127.0.0.1"}
    return (
        (parts.scheme == "https" or (parts.scheme == "http" and local))
        and bool(parts.hostname)
        and parts.path == CALLBACK_PATH
        and not parts.query
        and not parts.fragment
        and parts.username is None
    )


def exchange_code(code: str, redirect_uri: str) -> str:
    """Trade the authorization code from the app's own Google button for an ID token.

    The button opens Google's account chooser in a popup that returns to the web app's
    /google-callback page; `redirect_uri` must be that same URL. The ID token is verified here,
    then returned so sign-in takes it as the `credential`, exactly like a token from Google's own
    button.
    """
    s = get_settings()
    if not code_flow_enabled():
        raise InvalidGoogleToken("Google code flow is not configured")
    if not valid_redirect_uri(redirect_uri):
        raise InvalidGoogleToken("bad redirect_uri")
    body = _post_token(
        {
            "code": code,
            "client_id": s.google_client_id,
            "client_secret": s.google_client_secret,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
        }
    )
    token = body.get("id_token")
    if not isinstance(token, str) or not token:
        raise InvalidGoogleToken("no id_token in the response")
    verify_token(token)
    return token


def _is_school_account(ident: GoogleIdentity, domain: str) -> bool:
    """A Workspace account with an address in `domain`.

    A consumer Google account can carry a school-looking address but has no "hd" claim. Either
    school domain is accepted there: "hd" may name the Workspace's primary domain.
    """
    s = get_settings()
    return (
        ident.email_verified
        and ident.email.partition("@")[2] == domain
        and ident.hosted_domain in (s.student_email_domain, s.lecturer_email_domain)
    )


def school_code(ident: GoogleIdentity) -> str | None:
    """The student code in a school student address, or None for any other account."""
    if not _is_school_account(ident, get_settings().student_email_domain):
        return None
    return ident.email.partition("@")[0] or None


def _require_school_account(user: User, ident: GoogleIdentity) -> None:
    s = get_settings()
    if user.role == Role.STUDENT:
        domain = s.student_email_domain
    elif user.role == Role.LECTURER:
        domain = s.lecturer_email_domain
    else:  # admins are added by hand and may use any Google account
        return
    if not _is_school_account(ident, domain):
        raise forbidden(f"Vui lòng đăng nhập bằng email trường (@{domain}).")


def _student_by_code(db: Session, code: str) -> Student | None:
    return db.scalar(select(Student).where(func.lower(Student.student_code) == code.lower()))


def _student_by_school_email(db: Session, ident: GoogleIdentity) -> User | None:
    code = school_code(ident)
    student = _student_by_code(db, code) if code else None
    return student.user if student else None


def find_user(db: Session, ident: GoogleIdentity) -> User | None:
    user = db.scalar(select(User).where(User.google_sub == ident.sub))
    if user is not None:
        return user
    if not ident.email_verified:
        return None
    return db.scalar(select(User).where(User.email == ident.email)) or _student_by_school_email(
        db, ident
    )


def link(db: Session, user: User, ident: GoogleIdentity) -> None:
    if user.google_sub == ident.sub:
        return
    if user.google_sub is not None:
        raise conflict("Tài khoản này đã liên kết với một tài khoản Google khác")
    other = db.scalar(select(User.id).where(User.google_sub == ident.sub))
    if other is not None:
        raise conflict("Tài khoản Google này đã liên kết với người dùng khác")
    user.google_sub = ident.sub
    audit(db, user.id, "link_google", "user", user.id)


def _no_account(ident: GoogleIdentity) -> HTTPException:
    # Naming the Google account helps when the browser has several signed in.
    # Returned to the caller only (their own address), never logged.
    s = get_settings()
    return forbidden(
        f"Tài khoản Google {ident.email or 'này'} không đăng nhập được. Sinh viên dùng email "
        f"trường (@{s.student_email_domain}). Giảng viên dùng email @{s.lecturer_email_domain} "
        "đã được quản trị viên thêm vào hệ thống."
    )


def sign_in(db: Session, ident: GoogleIdentity) -> User:
    """The account for this Google identity, linked on first use (audited in `link`).

    A school student account that matches nobody is created here, with the code from its address.
    """
    user = find_user(db, ident)
    if user is not None:
        if not user.is_active:
            raise forbidden("Tài khoản này đã bị khoá. Vui lòng liên hệ quản trị viên.")
        _require_school_account(user, ident)
        link(db, user, ident)
        return user
    code = school_code(ident)
    if code is None:
        raise _no_account(ident)
    return _create_student(db, ident, code.upper(), ident.name or code.upper())


def _create_student(db: Session, ident: GoogleIdentity, code: str, full_name: str) -> User:
    user = User(
        email=ident.email,
        full_name=full_name,
        role=Role.STUDENT,
        google_sub=ident.sub,
    )
    try:
        with db.begin_nested():
            db.add(user)
            db.flush()
            db.add(Student(user_id=user.id, student_code=code, full_name=full_name))
            db.flush()
    except IntegrityError as exc:  # the same code or email signed up a moment ago
        raise conflict("MSSV hoặc email này vừa được đăng ký, hãy thử đăng nhập lại") from exc
    audit(db, user.id, "signup_google", "user", user.id)
    return user
