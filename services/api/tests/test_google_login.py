"""Sign in with Google. Google's token check is replaced by a fake that maps a test
"credential" string to an identity; everything after it (matching, linking, tokens) is real."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.core.config import Settings, get_settings
from app.core.db import get_sessionmaker
from app.models import AuditLog, User
from app.services import google_auth
from app.services.google_auth import GoogleIdentity, InvalidGoogleToken
from tests.conftest import login
from tests.test_flow import API, setup_class

IDENTITIES = {
    "tok-lecturer": GoogleIdentity("g-lect", "gv@school.edu", True, "school.edu"),
    "tok-student-school": GoogleIdentity("g-sv1", "sv001@st.school.edu", True, "st.school.edu"),
    "tok-consumer-fake-school": GoogleIdentity("g-evil", "sv002@st.school.edu", True, None),
    "tok-personal": GoogleIdentity("g-personal", "someone@gmail.com", True, None),
    "tok-unverified": GoogleIdentity("g-unv", "sv003@st.school.edu", False, None),
    "tok-new-school": GoogleIdentity(
        "g-new", "sv555@st.school.edu", True, "st.school.edu", "Nguyễn Văn Năm"
    ),
    # "hd" may name the Workspace's primary domain instead of the student one
    "tok-primary-hd": GoogleIdentity("g-hd", "sv003@st.school.edu", True, "school.edu"),
    "tok-other-workspace": GoogleIdentity("g-ow", "sv004@st.school.edu", True, "evil.example"),
    "tok-new-lecturer": GoogleIdentity("g-nl", "gv9@school.edu", True, "school.edu"),
    "tok-fake-lecturer": GoogleIdentity("g-fl", "gv@school.edu", True, None),
    "tok-admin": GoogleIdentity("g-adm", "admin@school.edu", True, None),
}
CRED = "x" * 20  # min length of GoogleCredentialIn


@pytest.fixture(autouse=True)
def fake_google(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    def verify(credential: str) -> GoogleIdentity:
        key = credential.removeprefix(CRED)
        if key not in IDENTITIES:
            raise InvalidGoogleToken("bad")
        return IDENTITIES[key]

    monkeypatch.setattr(google_auth, "verify_token", verify)
    monkeypatch.setattr(
        get_settings(), "google_client_id", "test-client.apps.googleusercontent.com"
    )
    yield


def google(client: TestClient, key: str, headers: dict[str, str] | None = None, path: str = ""):
    return client.post(f"{API}/auth/google{path}", json={"credential": CRED + key}, headers=headers)


def bearer(r) -> dict[str, str]:  # type: ignore[no-untyped-def]
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_providers_exposes_only_the_public_client_id(client: TestClient) -> None:
    body = client.get(f"{API}/auth/providers").json()
    assert body == {
        "google_client_id": "test-client.apps.googleusercontent.com",
        "google_code_flow": False,
    }


# --- The app's own Google button: authorization code -> verified ID token -----------------

CODE = "4/0-test-code"
CALLBACK = "https://diemdanh.example.edu.vn/google-callback"


@pytest.fixture
def code_flow(monkeypatch: pytest.MonkeyPatch) -> list[dict[str, str]]:
    """Code flow on; Google's token endpoint replaced. Returns the requests it received."""
    sent: list[dict[str, str]] = []

    def post_token(data: dict[str, str]) -> dict[str, object]:
        sent.append(data)
        if data["code"] != CODE:
            raise InvalidGoogleToken("invalid_grant")
        return {"id_token": CRED + "tok-new-school", "access_token": "unused"}

    monkeypatch.setattr(get_settings(), "google_client_secret", "test-secret")
    monkeypatch.setattr(google_auth, "_post_token", post_token)
    return sent


def test_code_flow_off_without_a_client_secret(client: TestClient) -> None:
    r = client.post(f"{API}/auth/google/code", json={"code": CODE, "redirect_uri": CALLBACK})
    assert r.status_code == 404


def test_code_flow_exchanges_and_verifies_then_signs_in(
    client: TestClient, code_flow: list[dict[str, str]]
) -> None:
    assert client.get(f"{API}/auth/providers").json()["google_code_flow"] is True
    r = client.post(f"{API}/auth/google/code", json={"code": CODE, "redirect_uri": CALLBACK})
    assert r.status_code == 200, r.text
    credential = r.json()["credential"]
    assert credential == CRED + "tok-new-school"
    # the callback page as redirect URI, and the secret only ever goes to Google
    assert code_flow == [
        {
            "code": CODE,
            "client_id": "test-client.apps.googleusercontent.com",
            "client_secret": "test-secret",
            "redirect_uri": CALLBACK,
            "grant_type": "authorization_code",
        }
    ]
    assert "test-secret" not in r.text
    # the credential then works like one from Google's own button
    r = client.post(f"{API}/auth/google", json={"credential": credential})
    assert r.status_code == 200 and r.json()["access_token"]


def test_code_flow_rejects_a_bad_code(client: TestClient, code_flow: list[dict[str, str]]) -> None:
    r = client.post(
        f"{API}/auth/google/code", json={"code": "4/0-wrong-code", "redirect_uri": CALLBACK}
    )
    assert r.status_code == 401


@pytest.mark.parametrize(
    "uri",
    [
        "http://diemdanh.example.edu.vn/google-callback",  # plain http off localhost
        "https://diemdanh.example.edu.vn/elsewhere",
        "https://diemdanh.example.edu.vn/google-callback?next=/x",
        "https://user@diemdanh.example.edu.vn/google-callback",
        "javascript:alert(1)//google-callback",
    ],
)
def test_code_flow_rejects_other_redirect_uris(
    client: TestClient, code_flow: list[dict[str, str]], uri: str
) -> None:
    r = client.post(f"{API}/auth/google/code", json={"code": CODE, "redirect_uri": uri})
    assert r.status_code == 401
    assert code_flow == []  # never sent to Google


def test_code_flow_allows_http_on_localhost(
    client: TestClient, code_flow: list[dict[str, str]]
) -> None:
    uri = "http://localhost:3000/google-callback"
    r = client.post(f"{API}/auth/google/code", json={"code": CODE, "redirect_uri": uri})
    assert r.status_code == 200 and code_flow[0]["redirect_uri"] == uri


def test_code_flow_rejects_an_id_token_that_does_not_verify(
    client: TestClient, monkeypatch: pytest.MonkeyPatch, code_flow: list[dict[str, str]]
) -> None:
    monkeypatch.setattr(google_auth, "_post_token", lambda _d: {"id_token": CRED + "forged"})
    r = client.post(f"{API}/auth/google/code", json={"code": CODE, "redirect_uri": CALLBACK})
    assert r.status_code == 401


def test_lecturer_signs_in_by_matching_email_and_gets_linked(client, admin_headers) -> None:
    setup_class(client, admin_headers)
    h = bearer(google(client, "tok-lecturer"))
    me = client.get(f"{API}/auth/me", headers=h).json()
    assert me["email"] == "gv@school.edu" and me["google_linked"] is True
    assert client.get(f"{API}/classes", headers=h).status_code == 200
    # Linked by Google id from now on, even if the Google email changes later.
    IDENTITIES["tok-lecturer-renamed"] = GoogleIdentity(
        "g-lect", "new@school.edu", True, "school.edu"
    )
    assert google(client, "tok-lecturer-renamed").status_code == 200
    db = get_sessionmaker()()
    assert db.scalar(select(AuditLog).where(AuditLog.action == "link_google")) is not None
    db.close()


def test_student_with_school_workspace_email_matches_student_code(client, admin_headers) -> None:
    setup_class(client, admin_headers)
    h = bearer(google(client, "tok-student-school"))
    assert client.get(f"{API}/auth/me", headers=h).json()["student_code"] == "SV001"


@pytest.mark.parametrize(
    "key",
    [
        "tok-consumer-fake-school",  # school-looking address, no "hd" claim
        "tok-other-workspace",
        "tok-fake-lecturer",
        "tok-unverified",
        "tok-personal",
        "tok-new-lecturer",  # lecturers are only added by an admin
    ],
)
def test_only_real_school_accounts_get_in(client, admin_headers, key) -> None:
    setup_class(client, admin_headers)
    refused = google(client, key)
    assert refused.status_code == 403
    assert "@st.school.edu" in refused.json()["detail"] or "@school.edu" in refused.json()["detail"]
    db = get_sessionmaker()()
    assert db.scalars(select(User).where(User.google_sub.is_not(None))).all() == []
    db.close()


def test_forged_token_is_refused(client) -> None:
    assert google(client, "not-a-token").status_code == 401


def test_workspace_primary_domain_and_admin_are_accepted(client, admin_headers) -> None:
    setup_class(client, admin_headers)
    h = bearer(google(client, "tok-primary-hd"))
    assert client.get(f"{API}/auth/me", headers=h).json()["student_code"] == "SV003"
    # Admins may use any Google account.
    h = bearer(google(client, "tok-admin"))
    assert client.get(f"{API}/auth/me", headers=h).json()["role"] == "admin"


def test_linked_student_cannot_come_back_with_a_personal_address(client, admin_headers) -> None:
    setup_class(client, admin_headers)
    bearer(google(client, "tok-student-school"))
    IDENTITIES["tok-left-school"] = GoogleIdentity("g-sv1", "me@gmail.com", True, None)
    assert google(client, "tok-left-school").status_code == 403


def test_new_school_account_is_created_from_its_email(client, admin_headers) -> None:
    setup_class(client, admin_headers)
    h = bearer(google(client, "tok-new-school"))
    me = client.get(f"{API}/auth/me", headers=h).json()
    assert me["role"] == "student" and me["google_linked"] is True
    assert me["student_code"] == "SV555" and me["full_name"] == "Nguyễn Văn Năm"
    # No class by itself, and no lecturer rights.
    assert client.get(f"{API}/students/me/attendance", headers=h).json() == []
    assert client.get(f"{API}/classes", headers=h).status_code == 403
    db = get_sessionmaker()()
    assert db.scalar(select(AuditLog).where(AuditLog.action == "signup_google")) is not None
    db.close()


def test_disabled_account_is_told_so(client, admin_headers) -> None:
    setup_class(client, admin_headers)
    with get_sessionmaker()() as db:
        db.execute(update(User).where(User.email == "sv001@st.school.edu").values(is_active=False))
        db.commit()
    r = google(client, "tok-student-school")
    assert r.status_code == 403 and "khoá" in r.json()["detail"]


def test_password_sign_in_is_gone(client, admin_headers) -> None:
    """ADR 0006: Google is the only way in."""
    setup_class(client, admin_headers)
    form = {"username": "sv001@st.school.edu", "password": "anything"}
    assert client.post(f"{API}/auth/login", data=form).status_code in (404, 405)
    h = login(client, "sv001@st.school.edu")
    body = {"current_password": "a" * 8, "new_password": "b" * 8}
    assert client.post(f"{API}/auth/change-password", json=body, headers=h).status_code in (
        404,
        405,
    )
    # Sign-in links the Google account itself: there is no separate linking step.
    assert client.post(
        f"{API}/auth/google/link", json={"credential": "x" * 30}, headers=h
    ).status_code in (
        404,
        405,
    )
    assert client.get(f"{API}/auth/me").status_code == 401  # no token, no access


def test_disabled_when_no_client_id(client, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "google_client_id", "")
    monkeypatch.setattr(get_settings(), "google_client_secret", "secret-without-a-client")
    body = client.get(f"{API}/auth/providers").json()
    assert body == {"google_client_id": None, "google_code_flow": False}


def test_verify_token_rejects_bad_tokens(monkeypatch) -> None:
    from google.oauth2 import id_token

    monkeypatch.undo()  # the real verify_token, but with Google's check stubbed below
    monkeypatch.setattr(get_settings(), "google_client_id", "cid")

    def bad(*_a: object, **_k: object) -> dict[str, object]:
        raise ValueError("Token expired")

    monkeypatch.setattr(id_token, "verify_oauth2_token", bad)
    with pytest.raises(InvalidGoogleToken):
        google_auth.verify_token("t")

    def wrong_issuer(*_a: object, **_k: object) -> dict[str, object]:
        return {"iss": "evil.example", "sub": "1", "email": "a@b.c", "email_verified": True}

    monkeypatch.setattr(id_token, "verify_oauth2_token", wrong_issuer)
    with pytest.raises(InvalidGoogleToken):
        google_auth.verify_token("t")


def test_school_domain_tolerates_at_sign_and_case() -> None:
    assert Settings(student_email_domain=" @St.School.edu ").student_email("SV1") == (
        "sv1@st.school.edu"
    )
    with pytest.raises(ValueError):
        Settings(lecturer_email_domain="@")


@pytest.mark.parametrize("key", ["tok-lecturer", "tok-student-school"])
def test_second_google_sign_in_uses_the_stored_link(client, admin_headers, key) -> None:
    setup_class(client, admin_headers)
    first = google(client, key)
    assert first.status_code == 200, first.text
    for _ in range(2):  # log out, sign in again with the same Google account
        again = google(client, key)
        assert again.status_code == 200, again.text
