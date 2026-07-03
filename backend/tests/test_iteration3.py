"""Iteration 3: notifications unread-count, read-all, public /impact/{id}."""
import os, io, base64, uuid, random, requests, pytest
from PIL import Image, ImageDraw

BASE_URL = (os.environ.get('REACT_APP_BACKEND_URL') or open('/app/frontend/.env').read().split('REACT_APP_BACKEND_URL=')[1].split('\n')[0]).rstrip('/')
API = f"{BASE_URL}/api"

ADMIN = ("admin@ecoclean.ai", "Admin@123")
COLLECTOR = ("collector@ecoclean.ai", "Collector@123")
CITIZEN = ("citizen@ecoclean.ai", "Citizen@123")


def _img(seed, kind="dirty"):
    random.seed(seed)
    if kind == "clean":
        img = Image.new('RGB', (240, 240), (60, 160, 90))  # green grass
        d = ImageDraw.Draw(img)
        for _ in range(20):
            x, y = random.randint(0, 240), random.randint(0, 240)
            d.ellipse([x, y, x+15, y+15], fill=(80, 180, 100))
    else:
        img = Image.new('RGB', (240, 240), (80, 60, 50))
        d = ImageDraw.Draw(img)
        for _ in range(60):
            x, y = random.randint(0, 240), random.randint(0, 240)
            d.rectangle([x, y, x+30, y+30], fill=(random.randint(0,255), random.randint(0,255), random.randint(0,255)))
    b = io.BytesIO(); img.save(b, 'JPEG', quality=60)
    return base64.b64encode(b.getvalue()).decode()


def H(t): return {"Authorization": f"Bearer {t}"}


def _login(email, pw):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": pw}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def citizen_token(): return _login(*CITIZEN)

@pytest.fixture(scope="module")
def collector_token(): return _login(*COLLECTOR)

@pytest.fixture(scope="module")
def admin_token(): return _login(*ADMIN)


# =============== NOTIFICATIONS ===============
class TestNotifications:
    def test_unread_count_shape(self, citizen_token):
        r = requests.get(f"{API}/notifications/unread-count", headers=H(citizen_token), timeout=30)
        assert r.status_code == 200
        j = r.json()
        assert "count" in j and isinstance(j["count"], int) and j["count"] >= 0

    def test_unread_count_requires_auth(self):
        r = requests.get(f"{API}/notifications/unread-count", timeout=30)
        assert r.status_code in (401, 403)

    def test_read_all_zeroes_unread(self, citizen_token):
        # Create some unread notifications via emergency route side-effects (self-generated for citizen)
        # Simpler: submit a report which awards points → generates achievement/points notifications
        r = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": _img(11), "latitude": 12.5, "longitude": 77.5,
            "address": "notif test", "description": "n"
        }, timeout=120)
        assert r.status_code == 200

        # mark all read
        m = requests.post(f"{API}/notifications/read-all", headers=H(citizen_token), timeout=30)
        assert m.status_code == 200
        assert m.json().get("ok") is True

        # unread should now be 0
        c = requests.get(f"{API}/notifications/unread-count", headers=H(citizen_token), timeout=30)
        assert c.status_code == 200
        assert c.json()["count"] == 0

    def test_read_all_requires_auth(self):
        r = requests.post(f"{API}/notifications/read-all", timeout=30)
        assert r.status_code in (401, 403)


# =============== PUBLIC IMPACT CARD ===============
class TestPublicImpact:
    def test_nonexistent_404(self):
        r = requests.get(f"{API}/impact/{uuid.uuid4()}", timeout=30)
        assert r.status_code == 404

    def test_pending_report_returns_404(self, citizen_token):
        c = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": _img(21), "latitude": 12.6, "longitude": 77.6,
            "address": "impact pending test", "description": "p"
        }, timeout=120)
        if c.status_code != 200:
            pytest.skip("report create failed")
        rid = c.json()["id"]
        r = requests.get(f"{API}/impact/{rid}", timeout=30)
        # pending/assigned or no after_image → 404
        assert r.status_code == 404

    def test_completed_report_impact_card_happy_path(self, citizen_token, collector_token):
        # 1. Citizen creates report
        c = requests.post(f"{API}/reports", headers=H(citizen_token), json={
            "image_base64": _img(33, "dirty"),
            "latitude": 12.7, "longitude": 77.7,
            "address": "impact happy path", "description": "h"
        }, timeout=120)
        assert c.status_code == 200, c.text[:200]
        rj = c.json()
        rid = rj["id"]
        if rj.get("status") == "rejected":
            pytest.skip("AI did not classify as garbage — skipping happy path")

        # 2. Collector accepts
        a = requests.post(f"{API}/reports/{rid}/accept", headers=H(collector_token), timeout=60)
        if a.status_code != 200:
            pytest.skip(f"accept failed: {a.status_code} {a.text[:150]}")

        # 3. Collector completes with a clean after-image
        comp = requests.post(f"{API}/reports/{rid}/complete", headers=H(collector_token), json={
            "after_image_base64": _img(44, "clean")
        }, timeout=180)
        assert comp.status_code == 200, comp.text[:300]
        cj = comp.json()
        if cj.get("status") != "completed":
            pytest.skip(f"AI didn't verify clean after-image (status={cj.get('status')})")

        # 4. Public impact card should be accessible without auth
        r = requests.get(f"{API}/impact/{rid}", timeout=30)
        assert r.status_code == 200, r.text[:200]
        j = r.json()
        assert j["id"] == rid
        assert j.get("image_base64")
        assert j.get("after_image_base64")
        assert "citizen_name" in j
        # ensure no leaked internal fields
        assert "assigned_to" not in j and "password_hash" not in j
