"""Iteration 5 tests: weekly digest + unsubscribe + email_notifications privacy."""
import os
import jwt
import requests
import pytest
from datetime import datetime, timezone, timedelta
from pymongo import MongoClient

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://waste-detect-6.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"
JWT_SECRET = "a3f8c9e2d1b4657890abcdef1234567890fedcba0987654321abcdef01234567"
JWT_ALG = "HS256"

MONGO = MongoClient("mongodb://localhost:27017")
DB = MONGO["test_database"]


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=15)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="module")
def admin_token():
    DB.login_attempts.delete_many({})
    return _login("admin@ecoclean.ai", "Admin@123")


@pytest.fixture(scope="module")
def citizen_token():
    return _login("citizen@ecoclean.ai", "Citizen@123")


@pytest.fixture(scope="module")
def citizen_id(citizen_token):
    r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15)
    assert r.status_code == 200
    return r.json()["id"]


# --- Weekly digest (dry_run + auth) ---
class TestWeeklyDigest:
    def test_non_admin_forbidden(self, citizen_token):
        r = requests.post(f"{API}/admin/send-weekly-digest?dry_run=true",
                          headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15)
        assert r.status_code == 403

    def test_unauthenticated(self):
        r = requests.post(f"{API}/admin/send-weekly-digest?dry_run=true", timeout=15)
        assert r.status_code in (401, 403)

    def test_dry_run_admin(self, admin_token):
        r = requests.post(f"{API}/admin/send-weekly-digest?dry_run=true",
                          headers={"Authorization": f"Bearer {admin_token}"}, timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("would_send") is True
        assert "count" in data and isinstance(data["count"], int)
        assert "recipients" in data and isinstance(data["recipients"], list)
        assert "stats" in data
        assert "week_reports" in data["stats"]
        assert "week_completed" in data["stats"]

    def test_no_api_key_returns_400(self, admin_token):
        # RESEND_API_KEY should NOT be set
        assert not os.environ.get("RESEND_API_KEY")
        r = requests.post(f"{API}/admin/send-weekly-digest",
                          headers={"Authorization": f"Bearer {admin_token}"}, timeout=15)
        assert r.status_code == 400
        detail = r.json().get("detail", "")
        assert "Email provider not configured" in detail
        assert "RESEND_API_KEY" in detail


# --- Unsubscribe endpoint ---
class TestUnsubscribe:
    def test_invalid_token(self):
        r = requests.get(f"{API}/unsubscribe/junk", timeout=15)
        assert r.status_code == 400

    def test_wrong_purpose_token(self, citizen_id):
        payload = {"sub": citizen_id, "purpose": "auth",
                   "exp": datetime.now(timezone.utc) + timedelta(days=1)}
        tok = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)
        r = requests.get(f"{API}/unsubscribe/{tok}", timeout=15)
        assert r.status_code == 400

    def test_valid_token_unsubscribes(self, citizen_id, citizen_token):
        # Reset the flag first
        requests.post(f"{API}/users/me/privacy",
                      headers={"Authorization": f"Bearer {citizen_token}"},
                      json={"email_notifications": True}, timeout=15)

        payload = {"sub": citizen_id, "purpose": "unsub",
                   "exp": datetime.now(timezone.utc) + timedelta(days=365)}
        tok = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)
        r = requests.get(f"{API}/unsubscribe/{tok}", timeout=15)
        assert r.status_code == 200
        assert "text/html" in r.headers.get("content-type", "")
        assert "Unsubscribed" in r.text

        # Verify in DB
        u = DB.users.find_one({"id": citizen_id})
        assert u is not None
        assert u.get("email_notifications") is False

        # Verify via /auth/me
        r2 = requests.get(f"{API}/auth/me",
                          headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15)
        assert r2.status_code == 200
        assert r2.json().get("email_notifications") is False


# --- Privacy endpoint accepts email_notifications ---
class TestPrivacy:
    def test_update_both_fields(self, citizen_token):
        r = requests.post(f"{API}/users/me/privacy",
                          headers={"Authorization": f"Bearer {citizen_token}"},
                          json={"share_name_publicly": False, "email_notifications": True},
                          timeout=15)
        assert r.status_code == 200
        me = requests.get(f"{API}/auth/me",
                          headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15).json()
        assert me.get("share_name_publicly") is False
        assert me.get("email_notifications") is True

        # flip both back
        r = requests.post(f"{API}/users/me/privacy",
                          headers={"Authorization": f"Bearer {citizen_token}"},
                          json={"share_name_publicly": True, "email_notifications": False},
                          timeout=15)
        assert r.status_code == 200
        me = requests.get(f"{API}/auth/me",
                          headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15).json()
        assert me.get("share_name_publicly") is True
        assert me.get("email_notifications") is False


# --- Dry-run recipient list respects email_notifications flag ---
class TestDryRunFiltering:
    def test_disable_email_notifications_reduces_count(self, admin_token, citizen_token, citizen_id):
        # Ensure citizen has email_notifications=True and an active report
        requests.post(f"{API}/users/me/privacy",
                      headers={"Authorization": f"Bearer {citizen_token}"},
                      json={"email_notifications": True}, timeout=15)

        # Create a report in last 7 days for this citizen (if none)
        # Use a tiny 1x1 PNG base64
        img_b64 = ("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGNgAAIAAAUAAeIVWU"
                   "cAAAAASUVORK5CYII=")
        DB.reports.insert_one({
            "id": "TEST_iter5_report",
            "citizen_id": citizen_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "pending",
            "latitude": 0.0, "longitude": 0.0,
            "image_base64": img_b64, "description": "TEST",
        })

        try:
            r = requests.post(f"{API}/admin/send-weekly-digest?dry_run=true",
                              headers={"Authorization": f"Bearer {admin_token}"}, timeout=15)
            assert r.status_code == 200
            data_before = r.json()
            emails_before = {x["email"] for x in data_before["recipients"]}
            assert "citizen@ecoclean.ai" in emails_before

            # Disable
            requests.post(f"{API}/users/me/privacy",
                          headers={"Authorization": f"Bearer {citizen_token}"},
                          json={"email_notifications": False}, timeout=15)

            r2 = requests.post(f"{API}/admin/send-weekly-digest?dry_run=true",
                               headers={"Authorization": f"Bearer {admin_token}"}, timeout=15)
            data_after = r2.json()
            emails_after = {x["email"] for x in data_after["recipients"]}
            assert "citizen@ecoclean.ai" not in emails_after
            assert data_after["count"] == data_before["count"] - 1
        finally:
            DB.reports.delete_one({"id": "TEST_iter5_report"})
            requests.post(f"{API}/users/me/privacy",
                          headers={"Authorization": f"Bearer {citizen_token}"},
                          json={"email_notifications": True}, timeout=15)


# --- Regression smoke: prior endpoints still work ---
class TestRegression:
    def test_auth_me(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {admin_token}"}, timeout=15)
        assert r.status_code == 200

    def test_reports_list(self, citizen_token):
        r = requests.get(f"{API}/reports", headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15)
        assert r.status_code == 200

    def test_admin_analytics(self, admin_token):
        r = requests.get(f"{API}/admin/analytics", headers={"Authorization": f"Bearer {admin_token}"}, timeout=15)
        assert r.status_code == 200

    def test_notifications(self, citizen_token):
        r = requests.get(f"{API}/notifications", headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15)
        assert r.status_code == 200

    def test_unread_count(self, citizen_token):
        r = requests.get(f"{API}/notifications/unread-count",
                         headers={"Authorization": f"Bearer {citizen_token}"}, timeout=15)
        assert r.status_code == 200

    def test_leaderboard(self):
        r = requests.get(f"{API}/leaderboard", timeout=15)
        assert r.status_code == 200

    def test_impact_requires_report_id(self):
        # /impact/{report_id} - a bogus id should 404, but route exists (not 405)
        r = requests.get(f"{API}/impact/nonexistent", timeout=15)
        assert r.status_code in (200, 401, 403, 404)
