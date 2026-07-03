"""Iteration 4 tests: privacy opt-out + WebSocket notifications."""
import os
import asyncio
import json
import uuid
import pytest
import requests
import websockets

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://waste-detect-6.preview.emergentagent.com").rstrip("/")
WS_BASE = BASE_URL.replace("https://", "wss://").replace("http://", "ws://")

CITIZEN = {"email": "citizen@ecoclean.ai", "password": "Citizen@123"}
ADMIN = {"email": "admin@ecoclean.ai", "password": "Admin@123"}

TINY_PNG = ("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABAQMAAAAl21bKAAAAA1BMVEUAAAB1oJqfAAAA"
            "AXRSTlMAQObYZgAAAApJREFUCNdjYAAAAAIAAeIhvDMAAAAASUVORK5CYII=")


def _login(payload):
    r = requests.post(f"{BASE_URL}/api/auth/login", json=payload, timeout=15)
    assert r.status_code == 200, f"login failed {r.status_code}: {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="module")
def citizen_token():
    return _login(CITIZEN)


@pytest.fixture(scope="module")
def admin_token():
    return _login(ADMIN)


def _auth(tok):
    return {"Authorization": f"Bearer {tok}"}


# -------- Privacy opt-out --------
class TestPrivacy:
    def test_privacy_toggle_persists(self, citizen_token):
        # set false
        r = requests.post(f"{BASE_URL}/api/users/me/privacy",
                          json={"share_name_publicly": False},
                          headers=_auth(citizen_token), timeout=15)
        assert r.status_code == 200
        assert r.json()["share_name_publicly"] is False

        me = requests.get(f"{BASE_URL}/api/auth/me", headers=_auth(citizen_token), timeout=15).json()
        assert me["share_name_publicly"] is False

        # reset to true
        r = requests.post(f"{BASE_URL}/api/users/me/privacy",
                          json={"share_name_publicly": True},
                          headers=_auth(citizen_token), timeout=15)
        assert r.status_code == 200
        me = requests.get(f"{BASE_URL}/api/auth/me", headers=_auth(citizen_token), timeout=15).json()
        assert me["share_name_publicly"] is True

    def test_register_share_name_flag(self):
        # false
        email1 = f"TEST_priv_{uuid.uuid4().hex[:8]}@ex.com"
        r = requests.post(f"{BASE_URL}/api/auth/register",
                          json={"email": email1, "password": "pass1234", "name": "Priv User",
                                "role": "citizen", "share_name_publicly": False}, timeout=15)
        assert r.status_code == 200
        assert r.json()["user"]["share_name_publicly"] is False

        # default true
        email2 = f"TEST_priv_{uuid.uuid4().hex[:8]}@ex.com"
        r = requests.post(f"{BASE_URL}/api/auth/register",
                          json={"email": email2, "password": "pass1234", "name": "Priv User 2",
                                "role": "citizen"}, timeout=15)
        assert r.status_code == 200
        assert r.json()["user"]["share_name_publicly"] is True

    def test_impact_masks_name(self, citizen_token, admin_token):
        """Find or create a completed report for this citizen, verify masking."""
        # Get citizen user id
        me = requests.get(f"{BASE_URL}/api/auth/me", headers=_auth(citizen_token), timeout=15).json()
        citizen_id = me["id"]

        # find a completed report for this citizen. If none, we mutate one via direct approach:
        reports = requests.get(f"{BASE_URL}/api/reports?mine=true",
                               headers=_auth(citizen_token), timeout=15).json()
        completed = [r for r in reports if r.get("status") == "completed"]
        if not completed:
            pytest.skip("No completed report for citizen; cannot test /impact masking end-to-end")

        rid = completed[0]["id"]

        # Set share=false → 'An eco warrior'
        requests.post(f"{BASE_URL}/api/users/me/privacy",
                      json={"share_name_publicly": False},
                      headers=_auth(citizen_token), timeout=15)
        r = requests.get(f"{BASE_URL}/api/impact/{rid}", timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["citizen_name"] == "An eco warrior"

        # Set share=true → real name
        requests.post(f"{BASE_URL}/api/users/me/privacy",
                      json={"share_name_publicly": True},
                      headers=_auth(citizen_token), timeout=15)
        r = requests.get(f"{BASE_URL}/api/impact/{rid}", timeout=15)
        assert r.status_code == 200
        assert r.json()["citizen_name"] and r.json()["citizen_name"] != "An eco warrior"


# -------- WebSocket --------
class TestWebSocket:
    def test_ws_missing_token_closes(self):
        async def run():
            url = f"{WS_BASE}/api/ws/notifications"
            try:
                async with websockets.connect(url) as ws:
                    await ws.recv()
                    return None
            except websockets.exceptions.InvalidStatus as e:
                return ("http", e.response.status_code)
            except websockets.exceptions.ConnectionClosed as e:
                return ("close", e.code)
            except Exception as e:
                return ("err", str(e))
        result = asyncio.run(run())
        assert result is not None
        # Accept either close-code 4401 or HTTP-level rejection
        assert result[0] in ("close", "http"), f"unexpected: {result}"
        if result[0] == "close":
            assert result[1] == 4401

    def test_ws_invalid_token_closes(self):
        async def run():
            url = f"{WS_BASE}/api/ws/notifications?token=not-a-jwt"
            try:
                async with websockets.connect(url) as ws:
                    await ws.recv()
                    return None
            except websockets.exceptions.ConnectionClosed as e:
                return e.code
            except Exception:
                return -1
        code = asyncio.run(run())
        assert code == 4401 or code == -1

    def test_ws_hello_message(self, citizen_token):
        async def run():
            url = f"{WS_BASE}/api/ws/notifications?token={citizen_token}"
            async with websockets.connect(url) as ws:
                raw = await asyncio.wait_for(ws.recv(), timeout=10)
                return json.loads(raw)
        msg = asyncio.run(run())
        assert msg["event"] == "hello"
        assert "unread" in msg
        assert isinstance(msg["unread"], int)

    def test_ws_receives_push_on_report_submit(self, citizen_token):
        """Open WS, submit report via HTTP, expect a push notification."""
        async def run():
            url = f"{WS_BASE}/api/ws/notifications?token={citizen_token}"
            async with websockets.connect(url) as ws:
                # consume hello
                hello = json.loads(await asyncio.wait_for(ws.recv(), timeout=10))
                assert hello["event"] == "hello"

                # submit report in background via requests (sync) in thread
                loop = asyncio.get_event_loop()
                def submit():
                    return requests.post(
                        f"{BASE_URL}/api/reports",
                        json={"image_base64": TINY_PNG, "latitude": 12.97,
                              "longitude": 77.59, "address": "TEST_WS", "description": "ws push test"},
                        headers=_auth(citizen_token), timeout=60,
                    )
                fut = loop.run_in_executor(None, submit)

                # Wait for any push within 60s (AI call can take a while)
                got_push = False
                deadline = loop.time() + 90
                while loop.time() < deadline:
                    try:
                        raw = await asyncio.wait_for(ws.recv(), timeout=90)
                    except asyncio.TimeoutError:
                        break
                    m = json.loads(raw)
                    if m.get("event") == "notification":
                        got_push = True
                        break
                resp = await fut
                assert resp.status_code == 200, resp.text
                return got_push
        assert asyncio.run(run()), "WS push notification not received after report submission"


# -------- Regression on existing endpoints --------
class TestRegression:
    def test_auth_me(self, citizen_token):
        r = requests.get(f"{BASE_URL}/api/auth/me", headers=_auth(citizen_token), timeout=10)
        assert r.status_code == 200
        assert r.json()["email"] == CITIZEN["email"]

    def test_stats(self):
        r = requests.get(f"{BASE_URL}/api/stats", timeout=10)
        assert r.status_code == 200
        assert "total" in r.json()

    def test_notifications(self, citizen_token):
        r = requests.get(f"{BASE_URL}/api/notifications", headers=_auth(citizen_token), timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_unread_count(self, citizen_token):
        r = requests.get(f"{BASE_URL}/api/notifications/unread-count",
                         headers=_auth(citizen_token), timeout=10)
        assert r.status_code == 200
        assert "count" in r.json()

    def test_read_all(self, citizen_token):
        r = requests.post(f"{BASE_URL}/api/notifications/read-all",
                          headers=_auth(citizen_token), timeout=10)
        assert r.status_code == 200

    def test_leaderboard(self):
        r = requests.get(f"{BASE_URL}/api/leaderboard", timeout=10)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_reports_list(self, citizen_token):
        r = requests.get(f"{BASE_URL}/api/reports", headers=_auth(citizen_token), timeout=10)
        assert r.status_code == 200

    def test_admin_analytics(self, admin_token):
        r = requests.get(f"{BASE_URL}/api/admin/analytics", headers=_auth(admin_token), timeout=15)
        assert r.status_code == 200
        assert "daily" in r.json()

    def test_schedules_list(self):
        r = requests.get(f"{BASE_URL}/api/schedules", timeout=10)
        assert r.status_code == 200

    def test_pdf(self, admin_token):
        r = requests.get(f"{BASE_URL}/api/admin/monthly-report.pdf",
                         headers=_auth(admin_token), timeout=30)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")
