"""
Iter5 tests: attendance sites (geofence), per-technician monthly attendance,
and .xlsx export endpoint.
"""
import os
import uuid
import pytest
import requests
from datetime import datetime, timezone
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

MASTER_USERNAME = "aura"
MASTER_PASSWORD = "aura.4847"


def _login(session: requests.Session, username: str, password: str) -> str:
    r = session.post(f"{API}/auth/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"login failed {r.status_code}: {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def api_client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def master_token(api_client):
    return _login(api_client, MASTER_USERNAME, MASTER_PASSWORD)


@pytest.fixture(scope="module")
def tech_credentials():
    # Prefer pre-existing tech1 from previous iterations; fall back to a fresh test tech.
    return {"username": "tech1", "password": "tech1234"}


@pytest.fixture(scope="module")
def tech_token(api_client, master_token, tech_credentials):
    # Try to login as tech1; if it doesn't exist, create it.
    r = api_client.post(f"{API}/auth/login", json=tech_credentials)
    if r.status_code == 200:
        return r.json()["access_token"]
    hdrs = {"Authorization": f"Bearer {master_token}"}
    api_client.post(f"{API}/technicians", json={
        "username": tech_credentials["username"],
        "password": tech_credentials["password"],
        "name": "Test Tech",
    }, headers=hdrs)
    r = api_client.post(f"{API}/auth/login", json=tech_credentials)
    assert r.status_code == 200
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def tech_id(api_client, master_token, tech_credentials):
    r = api_client.get(f"{API}/technicians", headers={"Authorization": f"Bearer {master_token}"})
    assert r.status_code == 200
    for t in r.json():
        if t["username"] == tech_credentials["username"]:
            return t["id"]
    pytest.skip("tech1 not present")


# -------------------- SITES (geofence) --------------------
class TestSites:
    """POST/GET/DELETE /api/sites"""

    created_site_id = None

    def test_list_sites_requires_auth(self, api_client):
        r = api_client.get(f"{API}/sites")
        assert r.status_code == 401 or r.status_code == 403

    def test_technician_cannot_create_site(self, api_client, tech_token):
        r = api_client.post(f"{API}/sites",
                            json={"name": "TEST_bad", "latitude": 1.0, "longitude": 2.0, "radius": 100},
                            headers={"Authorization": f"Bearer {tech_token}"})
        assert r.status_code == 403

    def test_master_creates_site(self, api_client, master_token):
        payload = {"name": f"TEST_site_{uuid.uuid4().hex[:6]}", "latitude": 12.9716, "longitude": 77.5946, "radius": 250}
        r = api_client.post(f"{API}/sites", json=payload,
                            headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 201, r.text
        data = r.json()
        assert data["name"] == payload["name"]
        assert data["latitude"] == payload["latitude"]
        assert data["longitude"] == payload["longitude"]
        assert data["radius"] == payload["radius"]
        assert "id" in data
        TestSites.created_site_id = data["id"]

    def test_any_user_can_list_sites(self, api_client, tech_token):
        r = api_client.get(f"{API}/sites", headers={"Authorization": f"Bearer {tech_token}"})
        assert r.status_code == 200
        sites = r.json()
        assert isinstance(sites, list)
        # our test site should be listed
        assert any(s["id"] == TestSites.created_site_id for s in sites)

    def test_master_deletes_site(self, api_client, master_token):
        if not TestSites.created_site_id:
            pytest.skip("no site created")
        r = api_client.delete(f"{API}/sites/{TestSites.created_site_id}",
                              headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 200
        # verify not listed
        r2 = api_client.get(f"{API}/sites", headers={"Authorization": f"Bearer {master_token}"})
        assert not any(s["id"] == TestSites.created_site_id for s in r2.json())

    def test_delete_unknown_site_404(self, api_client, master_token):
        r = api_client.delete(f"{API}/sites/{uuid.uuid4()}",
                              headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 404


# -------------------- GEOFENCE ATTENDANCE --------------------
class TestGeofence:
    """POST /api/attendance geofence enforcement"""

    _site_id = None

    @pytest.fixture(autouse=True, scope="class")
    def _site(self, request, api_client, master_token, tech_token, tech_id):
        # Ensure a fresh test site near Bengaluru exists for the test
        payload = {"name": f"TEST_gf_{uuid.uuid4().hex[:6]}", "latitude": 12.9716, "longitude": 77.5946, "radius": 300}
        r = api_client.post(f"{API}/sites", json=payload,
                            headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 201
        TestGeofence._site_id = r.json()["id"]

        # Ensure today's attendance is clear for tech1 by deleting all today's records via master
        # (there is no delete endpoint; we test 422/201/409 in-order in the same day)
        yield
        # teardown - remove the test site
        api_client.delete(f"{API}/sites/{TestGeofence._site_id}",
                          headers={"Authorization": f"Bearer {master_token}"})

    def test_master_cannot_check_in(self, api_client, master_token):
        r = api_client.post(f"{API}/attendance",
                            json={"selfie_path": "x/y.jpg", "latitude": 12.9716, "longitude": 77.5946},
                            headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 403

    def test_far_from_all_sites_returns_422(self, api_client, tech_token):
        # Only run if tech1 has not already checked in today; otherwise this will 409
        chk = api_client.get(f"{API}/attendance/today", headers={"Authorization": f"Bearer {tech_token}"})
        if chk.status_code == 200 and chk.json().get("marked"):
            pytest.skip("tech1 already checked in today; cannot test geofence 422 without wipe")
        r = api_client.post(f"{API}/attendance",
                            json={"selfie_path": "x/y.jpg", "latitude": 28.6139, "longitude": 77.2090,
                                  "address": "TEST_far"},
                            headers={"Authorization": f"Bearer {tech_token}"})
        assert r.status_code == 422, r.text
        detail = r.json().get("detail", "")
        assert "m from" in detail.lower() or "move within" in detail.lower(), detail

    def test_within_radius_returns_201_with_site_name(self, api_client, tech_token, master_token):
        chk = api_client.get(f"{API}/attendance/today", headers={"Authorization": f"Bearer {tech_token}"})
        if chk.status_code == 200 and chk.json().get("marked"):
            # Verify duplicate-day returns 409 path (still meaningful)
            r = api_client.post(f"{API}/attendance",
                                json={"selfie_path": "x/y.jpg", "latitude": 12.9716, "longitude": 77.5946,
                                      "address": "TEST_near"},
                                headers={"Authorization": f"Bearer {tech_token}"})
            assert r.status_code == 409, r.text
            return
        r = api_client.post(f"{API}/attendance",
                            json={"selfie_path": "x/y.jpg", "latitude": 12.9718, "longitude": 77.5948,
                                  "address": "TEST_near"},
                            headers={"Authorization": f"Bearer {tech_token}"})
        assert r.status_code == 201, r.text
        rec = r.json()
        assert rec.get("site_name"), f"site_name not returned: {rec}"

    def test_duplicate_same_day_returns_409(self, api_client, tech_token):
        r = api_client.post(f"{API}/attendance",
                            json={"selfie_path": "x/y.jpg", "latitude": 12.9716, "longitude": 77.5946},
                            headers={"Authorization": f"Bearer {tech_token}"})
        assert r.status_code == 409


# -------------------- PER-TECHNICIAN MONTHLY --------------------
class TestTechnicianMonthly:
    """GET /api/attendance/technician/{tech_id}?month=YYYY-MM (master only)"""

    def test_master_gets_technician_month(self, api_client, master_token, tech_id):
        month = datetime.now(timezone.utc).strftime("%Y-%m")
        r = api_client.get(f"{API}/attendance/technician/{tech_id}?month={month}",
                           headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 200
        data = r.json()
        assert data["technician_id"] == tech_id
        assert data["month"] == month
        assert "name" in data
        assert "present_days" in data
        assert isinstance(data["records"], list)
        assert data["present_days"] == len(data["records"])

    def test_master_default_month_when_omitted(self, api_client, master_token, tech_id):
        r = api_client.get(f"{API}/attendance/technician/{tech_id}",
                           headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 200
        assert r.json()["month"] == datetime.now(timezone.utc).strftime("%Y-%m")

    def test_unknown_tech_returns_404(self, api_client, master_token):
        r = api_client.get(f"{API}/attendance/technician/{uuid.uuid4()}",
                           headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 404

    def test_technician_cannot_access(self, api_client, tech_token, tech_id):
        r = api_client.get(f"{API}/attendance/technician/{tech_id}",
                           headers={"Authorization": f"Bearer {tech_token}"})
        assert r.status_code == 403


# -------------------- .XLSX EXPORT --------------------
class TestXlsxExport:
    """GET /api/reports/attendance.xlsx"""

    XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    def test_no_token_401(self, api_client):
        r = api_client.get(f"{API}/reports/attendance.xlsx")
        assert r.status_code == 401

    def test_technician_token_403(self, api_client, tech_token):
        r = api_client.get(f"{API}/reports/attendance.xlsx",
                           headers={"Authorization": f"Bearer {tech_token}"})
        assert r.status_code == 403

    def test_master_bearer_returns_xlsx(self, api_client, master_token):
        month = datetime.now(timezone.utc).strftime("%Y-%m")
        r = api_client.get(f"{API}/reports/attendance.xlsx?month={month}",
                           headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 200, r.text[:300]
        assert r.headers.get("content-type", "").startswith(self.XLSX_MIME)
        cd = r.headers.get("content-disposition", "")
        assert "attachment" in cd.lower()
        assert ".xlsx" in cd.lower()
        assert len(r.content) > 500, "xlsx body too small"
        # xlsx is a ZIP archive - must start with 'PK'
        assert r.content[:2] == b"PK", "not a valid xlsx (missing PK header)"

    def test_master_query_token_returns_xlsx(self, api_client, master_token):
        month = datetime.now(timezone.utc).strftime("%Y-%m")
        r = api_client.get(f"{API}/reports/attendance.xlsx?month={month}&token={master_token}")
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith(self.XLSX_MIME)
        assert r.content[:2] == b"PK"

    def test_default_month(self, api_client, master_token):
        r = api_client.get(f"{API}/reports/attendance.xlsx",
                           headers={"Authorization": f"Bearer {master_token}"})
        assert r.status_code == 200
        assert r.content[:2] == b"PK"
