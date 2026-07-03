"""Tests for P2 features: emergency, volunteer, schedules, monthly PDF, achievements, google-session."""
import os
import io
import uuid
import base64
import random
import requests
import pytest
from PIL import Image, ImageDraw

BASE_URL = (os.environ.get('REACT_APP_BACKEND_URL') or open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split('\n')[0]).rstrip('/')
API = f"{BASE_URL}/api"

ADMIN = ("admin@ecoclean.ai", "Admin@123")
COLLECTOR = ("collector@ecoclean.ai", "Collector@123")
CITIZEN = ("citizen@ecoclean.ai", "Citizen@123")


def _make_image(seed=1):
    random.seed(seed)
    img = Image.new('RGB', (200, 200), (120, 100, 80))
    d = ImageDraw.Draw(img)
    for _ in range(40):
        x1, y1 = random.randint(0, 200), random.randint(0, 200)
        d.rectangle([x1, y1, x1 + 40, y1 + 40],
                    fill=(random.randint(0, 255), random.randint(0, 255), random.randint(0, 255)))
    b = io.BytesIO(); img.save(b, 'JPEG', quality=60)
    return base64.b64encode(b.getvalue()).decode()


IMG = _make_image(7)


def _login(email, password):
    return requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=30)


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def admin_token():
    r = _login(*ADMIN); assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def collector_token():
    r = _login(*COLLECTOR); assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def citizen_token():
    r = _login(*CITIZEN); assert r.status_code == 200, r.text
    return r.json()["token"]


# ============ EMERGENCY ============
class TestEmergency:
    def test_emergency_flag(self, citizen_token):
        c = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": IMG, "latitude": 12.34, "longitude": 77.66,
            "address": "emg", "description": "emergency test",
        }, timeout=120)
        assert c.status_code == 200, c.text[:300]
        rid = c.json()["id"]

        r = requests.post(f"{API}/reports/{rid}/emergency", headers=H(citizen_token), timeout=30)
        assert r.status_code == 200, r.text
        # verify
        g = requests.get(f"{API}/reports/{rid}", headers=H(citizen_token), timeout=30).json()
        assert g["priority"] == "high"
        assert g.get("is_emergency") is True

    def test_emergency_unknown_404(self, citizen_token):
        r = requests.post(f"{API}/reports/{uuid.uuid4()}/emergency", headers=H(citizen_token), timeout=30)
        assert r.status_code == 404

    def test_emergency_notifies_collectors(self, citizen_token, collector_token):
        c = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": IMG, "latitude": 12.35, "longitude": 77.67,
            "address": "emg2", "description": "n test",
        }, timeout=120)
        rid = c.json()["id"]
        requests.post(f"{API}/reports/{rid}/emergency", headers=H(citizen_token), timeout=30)
        n = requests.get(f"{API}/notifications", headers=H(collector_token), timeout=30).json()
        assert any(x.get("type") == "emergency" for x in n)


# ============ VOLUNTEERS ============
class TestVolunteers:
    _created_email = None

    def test_public_register_volunteer(self):
        email = f"TEST_vol_{uuid.uuid4().hex[:6]}@ex.com"
        TestVolunteers._created_email = email
        r = requests.post(f"{API}/volunteers", json={
            "name": "Vol Test", "email": email, "phone": "9999999999",
            "city": "Bangalore", "availability": "weekends", "ngo": "GreenEarth",
            "message": "want to help"
        }, timeout=30)
        assert r.status_code == 200, r.text
        j = r.json()
        assert j["email"] == email and "id" in j

    def test_list_volunteers_admin(self, admin_token):
        r = requests.get(f"{API}/volunteers", headers=H(admin_token), timeout=30)
        assert r.status_code == 200
        emails = [v["email"] for v in r.json()]
        assert TestVolunteers._created_email in emails

    def test_list_volunteers_citizen_forbidden(self, citizen_token):
        r = requests.get(f"{API}/volunteers", headers=H(citizen_token), timeout=30)
        assert r.status_code == 403


# ============ SCHEDULES ============
class TestSchedules:
    _sid = None

    def test_create_schedule_admin(self, admin_token):
        r = requests.post(f"{API}/schedules", headers=H(admin_token), json={
            "title": "TEST Cleanup Drive", "location": "Lalbagh",
            "date": "2026-02-15", "description": "monthly drive"
        }, timeout=30)
        assert r.status_code == 200, r.text
        TestSchedules._sid = r.json()["id"]

    def test_create_schedule_citizen_403(self, citizen_token):
        r = requests.post(f"{API}/schedules", headers=H(citizen_token), json={
            "title": "X", "location": "Y", "date": "2026-02-15"
        }, timeout=30)
        assert r.status_code == 403

    def test_list_schedules_public(self):
        r = requests.get(f"{API}/schedules", timeout=30)
        assert r.status_code == 200
        ids = [s["id"] for s in r.json()]
        assert TestSchedules._sid in ids

    def test_delete_schedule_citizen_403(self, citizen_token):
        r = requests.delete(f"{API}/schedules/{TestSchedules._sid}",
                            headers=H(citizen_token), timeout=30)
        assert r.status_code == 403

    def test_delete_schedule_admin(self, admin_token):
        r = requests.delete(f"{API}/schedules/{TestSchedules._sid}",
                            headers=H(admin_token), timeout=30)
        assert r.status_code == 200


# ============ MONTHLY PDF ============
class TestMonthlyPDF:
    def test_pdf_admin(self, admin_token):
        r = requests.get(f"{API}/admin/monthly-report.pdf", headers=H(admin_token), timeout=60)
        assert r.status_code == 200, r.text[:200]
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert len(r.content) > 500
        assert r.content[:4] == b"%PDF"

    def test_pdf_citizen_403(self, citizen_token):
        r = requests.get(f"{API}/admin/monthly-report.pdf", headers=H(citizen_token), timeout=30)
        assert r.status_code == 403


# ============ GOOGLE SESSION ============
class TestGoogleSession:
    def test_fake_session_rejected(self):
        r = requests.post(f"{API}/auth/google-session",
                          json={"session_id": "obviously-fake-not-real-xyz-123"}, timeout=30)
        # Emergent will reject → 401. Could also be 502 if provider unreachable.
        assert r.status_code in (401, 502), f"got {r.status_code}: {r.text[:200]}"


# ============ ACHIEVEMENTS ============
class TestAchievements:
    def test_badges_auto_awarded_on_report(self, citizen_token):
        # citizen starts at 150 points; after submit +10 → will cross 10,50,100
        me1 = requests.get(f"{API}/auth/me", headers=H(citizen_token), timeout=30).json()
        pts1 = me1["eco_points"]
        r = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": IMG, "latitude": 15.0, "longitude": 76.0,
            "address": "badge test", "description": "b",
        }, timeout=120)
        assert r.status_code == 200
        me2 = requests.get(f"{API}/auth/me", headers=H(citizen_token), timeout=30).json()
        badges = me2.get("badges", [])
        # If report was accepted as garbage, points increased and badges with emojis added
        if me2["eco_points"] > pts1:
            has_emoji = any("🌱" in b or "🌿" in b or "🌳" in b for b in badges)
            assert has_emoji, f"expected emoji badge, got {badges}"

    def test_achievement_notification(self, citizen_token):
        n = requests.get(f"{API}/notifications", headers=H(citizen_token), timeout=30).json()
        # Only assert type presence if user has crossed thresholds
        me = requests.get(f"{API}/auth/me", headers=H(citizen_token), timeout=30).json()
        if any("🌱" in b or "🌿" in b or "🌳" in b for b in me.get("badges", [])):
            assert any(x.get("type") == "achievement" for x in n)
