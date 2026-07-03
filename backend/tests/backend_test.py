"""EcoClean AI backend integration tests."""
import os
import uuid
import time
import base64
import random
import io
import pytest
import requests
from PIL import Image, ImageDraw

BASE_URL = os.environ['REACT_APP_BACKEND_URL'].rstrip('/') if os.environ.get('REACT_APP_BACKEND_URL') else "https://waste-detect-6.preview.emergentagent.com"
API = f"{BASE_URL}/api"

ADMIN = ("admin@ecoclean.ai", "Admin@123")
COLLECTOR = ("collector@ecoclean.ai", "Collector@123")
CITIZEN = ("citizen@ecoclean.ai", "Citizen@123")


def _make_image(seed=1):
    random.seed(seed)
    img = Image.new('RGB', (300, 300), (120, 100, 80))
    d = ImageDraw.Draw(img)
    for _ in range(80):
        x1, y1 = random.randint(0, 300), random.randint(0, 300)
        d.rectangle([x1, y1, x1 + random.randint(10, 60), y1 + random.randint(10, 60)],
                    fill=(random.randint(0, 255), random.randint(0, 255), random.randint(0, 255)),
                    outline=(0, 0, 0))
    b = io.BytesIO()
    img.save(b, 'JPEG', quality=70)
    return base64.b64encode(b.getvalue()).decode()


IMG1 = _make_image(1)
IMG2 = _make_image(2)
IMG_AFTER = _make_image(99)


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=30)
    return r


@pytest.fixture(scope="session")
def admin_token():
    r = _login(*ADMIN)
    assert r.status_code == 200, f"admin login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def collector_token():
    r = _login(*COLLECTOR)
    assert r.status_code == 200, f"collector login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def citizen_token():
    r = _login(*CITIZEN)
    assert r.status_code == 200, f"citizen login failed: {r.status_code} {r.text}"
    return r.json()["token"]


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


# ============ AUTH ============
class TestAuth:
    def test_register_new_citizen(self):
        email = f"TEST_c_{uuid.uuid4().hex[:8]}@ex.com"
        r = requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Passw0rd!", "name": "T Cit", "role": "citizen"
        }, timeout=30)
        assert r.status_code == 200, r.text
        j = r.json()
        assert "token" in j and j["user"]["role"] == "citizen"
        assert j["user"]["eco_points"] == 0

    def test_register_new_collector(self):
        email = f"TEST_col_{uuid.uuid4().hex[:8]}@ex.com"
        r = requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Passw0rd!", "name": "T Col", "role": "collector"
        }, timeout=30)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "collector"

    def test_login_admin_and_me(self, admin_token):
        r = requests.get(f"{API}/auth/me", headers=H(admin_token), timeout=30)
        assert r.status_code == 200
        assert r.json()["role"] == "admin"

    def test_login_citizen_me(self, citizen_token):
        r = requests.get(f"{API}/auth/me", headers=H(citizen_token), timeout=30)
        assert r.status_code == 200
        assert r.json()["email"] == CITIZEN[0]

    def test_wrong_password_401(self):
        # Use fresh unique email so lockout doesn't affect other tests
        email = f"TEST_wp_{uuid.uuid4().hex[:8]}@ex.com"
        requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Correct1!", "name": "X", "role": "citizen"
        }, timeout=30)
        r = requests.post(f"{API}/auth/login", json={"email": email, "password": "WrongPass"}, timeout=30)
        assert r.status_code == 401

    def test_lockout_after_5_fails(self):
        email = f"TEST_lock_{uuid.uuid4().hex[:8]}@ex.com"
        requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Correct1!", "name": "X", "role": "citizen"
        }, timeout=30)
        codes = []
        for _ in range(6):
            r = requests.post(f"{API}/auth/login", json={"email": email, "password": "wrong"}, timeout=30)
            codes.append(r.status_code)
        assert 429 in codes, f"expected 429 lockout, got {codes}"


# ============ REPORTS ============
@pytest.fixture(scope="session")
def created_report(citizen_token):
    r = requests.post(f"{API}/reports", headers=H(citizen_token), json={
        "image_base64": IMG1,
        "latitude": 12.9716,
        "longitude": 77.5946,
        "address": "MG Road Bengaluru",
        "description": "Trash pile near footpath",
    }, timeout=120)
    assert r.status_code == 200, f"create report failed: {r.status_code} {r.text[:500]}"
    return r.json()


class TestReports:
    def test_create_report_ai_and_points(self, citizen_token, created_report):
        rpt = created_report
        assert "ai" in rpt
        ai = rpt["ai"]
        assert "is_garbage" in ai and "waste_type" in ai and "confidence" in ai
        assert "estimated_size" in ai and "summary" in ai
        assert rpt["priority"] in ("low", "medium", "high")
        # verify citizen points
        me = requests.get(f"{API}/auth/me", headers=H(citizen_token), timeout=30).json()
        assert me["eco_points"] >= 150  # base 150 seeded, more if garbage detected

    def test_duplicate_detection(self, citizen_token, created_report):
        # Submit a second report at nearly-identical coords
        r = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": IMG2,
            "latitude": 12.97161,
            "longitude": 77.59462,
            "address": "MG Road Bengaluru 2",
            "description": "Another pile",
        }, timeout=120)
        assert r.status_code == 200, r.text[:500]
        j = r.json()
        assert j["duplicate_count"] >= 1

    def test_list_reports_citizen_mine(self, citizen_token):
        r = requests.get(f"{API}/reports?mine=true", headers=H(citizen_token), timeout=30)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_get_report_by_id(self, citizen_token, created_report):
        r = requests.get(f"{API}/reports/{created_report['id']}", headers=H(citizen_token), timeout=30)
        assert r.status_code == 200
        assert r.json()["id"] == created_report["id"]

    def test_role_gating_citizen_cannot_list_users(self, citizen_token):
        r = requests.get(f"{API}/users", headers=H(citizen_token), timeout=30)
        assert r.status_code == 403

    def test_role_gating_citizen_cannot_accept(self, citizen_token, created_report):
        r = requests.post(f"{API}/reports/{created_report['id']}/accept",
                          headers=H(citizen_token), timeout=30)
        assert r.status_code == 403


# ============ COLLECTOR FLOW ============
class TestCollectorFlow:
    def test_nearby_collector_returns_pending(self, collector_token):
        r = requests.get(f"{API}/reports?nearby_collector=true", headers=H(collector_token), timeout=30)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_accept_and_complete(self, citizen_token, collector_token):
        # create fresh pending report for this test
        c = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": IMG1, "latitude": 13.05, "longitude": 77.55,
            "address": "test", "description": "coll test",
        }, timeout=120)
        assert c.status_code == 200
        rpt = c.json()
        if rpt["status"] != "pending":
            pytest.skip("AI classified as non-garbage - cannot test collector flow")
        rid = rpt["id"]
        a = requests.post(f"{API}/reports/{rid}/accept", headers=H(collector_token), timeout=30)
        assert a.status_code == 200, a.text
        g = requests.get(f"{API}/reports/{rid}", headers=H(collector_token), timeout=30).json()
        assert g["status"] == "assigned"
        # complete
        comp = requests.post(f"{API}/reports/{rid}/complete", headers=H(collector_token),
                             json={"after_image_base64": IMG_AFTER}, timeout=120)
        assert comp.status_code == 200, comp.text
        j = comp.json()
        assert j["status"] in ("completed", "assigned")  # depends on AI verification


# ============ ADMIN ============
class TestAdmin:
    def test_admin_list_all_reports(self, admin_token):
        r = requests.get(f"{API}/reports", headers=H(admin_token), timeout=30)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_users(self, admin_token):
        r = requests.get(f"{API}/users", headers=H(admin_token), timeout=30)
        assert r.status_code == 200
        assert len(r.json()) >= 3

    def test_admin_reject_then_approve(self, admin_token, citizen_token):
        c = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": IMG2, "latitude": 20.0, "longitude": 78.0,
            "address": "adm test", "description": "adm",
        }, timeout=120)
        rid = c.json()["id"]
        r = requests.post(f"{API}/reports/{rid}/reject", headers=H(admin_token), timeout=30)
        assert r.status_code == 200
        g = requests.get(f"{API}/reports/{rid}", headers=H(admin_token), timeout=30).json()
        assert g["status"] == "rejected"
        r = requests.post(f"{API}/reports/{rid}/approve", headers=H(admin_token), timeout=30)
        assert r.status_code == 200
        g = requests.get(f"{API}/reports/{rid}", headers=H(admin_token), timeout=30).json()
        assert g["status"] == "pending"

    def test_admin_assign_collector(self, admin_token, citizen_token, collector_token):
        c = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": IMG1, "latitude": 21.0, "longitude": 79.0,
            "address": "assign", "description": "assign",
        }, timeout=120)
        rid = c.json()["id"]
        # get collector id
        me = requests.get(f"{API}/auth/me", headers=H(collector_token), timeout=30).json()
        r = requests.post(f"{API}/reports/{rid}/assign", headers=H(admin_token),
                          json={"collector_id": me["id"]}, timeout=30)
        assert r.status_code == 200, r.text
        g = requests.get(f"{API}/reports/{rid}", headers=H(admin_token), timeout=30).json()
        assert g["assigned_to"] == me["id"]
        assert g["status"] == "assigned"

    def test_admin_analytics(self, admin_token):
        r = requests.get(f"{API}/admin/analytics", headers=H(admin_token), timeout=30)
        assert r.status_code == 200
        j = r.json()
        assert "daily" in j and isinstance(j["daily"], list)
        assert "collector_performance" in j and isinstance(j["collector_performance"], list)

    def test_stats(self):
        r = requests.get(f"{API}/stats", timeout=30)
        assert r.status_code == 200
        j = r.json()
        for k in ["total", "pending", "assigned", "completed", "rejected", "citizens", "collectors"]:
            assert k in j


# ============ LEADERBOARD / NOTIFICATIONS ============
class TestMisc:
    def test_leaderboard_sorted(self):
        r = requests.get(f"{API}/leaderboard", timeout=30)
        assert r.status_code == 200
        arr = r.json()
        assert isinstance(arr, list)
        pts = [u["eco_points"] for u in arr]
        assert pts == sorted(pts, reverse=True)

    def test_notifications_and_read(self, citizen_token):
        r = requests.get(f"{API}/notifications", headers=H(citizen_token), timeout=30)
        assert r.status_code == 200
        notifs = r.json()
        assert isinstance(notifs, list)
        if notifs:
            nid = notifs[0]["id"]
            r2 = requests.post(f"{API}/notifications/{nid}/read", headers=H(citizen_token), timeout=30)
            assert r2.status_code == 200
