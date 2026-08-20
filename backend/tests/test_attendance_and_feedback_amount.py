"""Iter3 backend tests: received_amount in feedback + Attendance endpoints."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

MASTER_USER = "aura"
MASTER_PASS = "aura.4847"
TECH_USER = "tech1"
TECH_PASS = "tech1234"


# ---------- fixtures ----------
@pytest.fixture(scope="module")
def master_headers():
    r = requests.post(f"{API}/auth/login", json={"username": MASTER_USER, "password": MASTER_PASS}, timeout=30)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tech_credentials(master_headers):
    """Ensure tech1/tech1234 exists (create if missing)."""
    # try login first
    r = requests.post(f"{API}/auth/login", json={"username": TECH_USER, "password": TECH_PASS}, timeout=30)
    if r.status_code == 200:
        return TECH_USER, TECH_PASS
    # create via master
    r = requests.post(f"{API}/technicians", headers=master_headers,
                      json={"username": TECH_USER, "password": TECH_PASS, "name": "Test Tech"}, timeout=30)
    assert r.status_code == 201, r.text
    return TECH_USER, TECH_PASS


@pytest.fixture(scope="module")
def tech_headers(tech_credentials):
    u, p = tech_credentials
    r = requests.post(f"{API}/auth/login", json={"username": u, "password": p}, timeout=30)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tech_user_id(tech_headers):
    r = requests.get(f"{API}/auth/me", headers=tech_headers, timeout=30)
    assert r.status_code == 200
    return r.json()["id"]


# ---------- received_amount in feedback ----------
class TestFeedbackReceivedAmount:
    def _create_assignment(self, master_headers, assignee_id):
        r = requests.post(f"{API}/assignments", headers=master_headers, json={
            "title": "TEST_ received_amount",
            "assignee_id": assignee_id,
            "priority": "medium",
        }, timeout=30)
        assert r.status_code == 201, r.text
        return r.json()["id"]

    def test_feedback_stores_and_returns_received_amount(self, master_headers, tech_headers, tech_user_id):
        aid = self._create_assignment(master_headers, tech_user_id)
        try:
            # submit feedback with amount
            r = requests.post(f"{API}/assignments/{aid}/feedback", headers=tech_headers, json={
                "status": "completed",
                "notes": "done",
                "proof_photos": [],
                "received_amount": "1250.75",
            }, timeout=30)
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["feedback"]["received_amount"] == "1250.75"

            # GET assignment returns the field
            g = requests.get(f"{API}/assignments/{aid}", headers=master_headers, timeout=30)
            assert g.status_code == 200
            assert g.json()["feedback"]["received_amount"] == "1250.75"

            # digest includes received_amount
            d = requests.get(f"{API}/digest", headers=master_headers, timeout=30)
            assert d.status_code == 200
            entries = d.json()["recent_feedback"]
            match = next((e for e in entries if e["assignment_id"] == aid), None)
            assert match is not None
            assert match["received_amount"] == "1250.75"
        finally:
            requests.delete(f"{API}/assignments/{aid}", headers=master_headers, timeout=30)

    def test_feedback_without_received_amount_defaults_empty(self, master_headers, tech_headers, tech_user_id):
        aid = self._create_assignment(master_headers, tech_user_id)
        try:
            r = requests.post(f"{API}/assignments/{aid}/feedback", headers=tech_headers, json={
                "status": "in_progress",
                "notes": "wip",
            }, timeout=30)
            assert r.status_code == 200, r.text
            assert r.json()["feedback"]["received_amount"] == ""
        finally:
            requests.delete(f"{API}/assignments/{aid}", headers=master_headers, timeout=30)


# ---------- Attendance ----------
def _delete_today_attendance(tech_user_id):
    """Direct DB cleanup helper via a fresh Mongo client so tests are idempotent."""
    from pymongo import MongoClient
    from datetime import datetime, timezone
    cli = MongoClient(os.environ.get("MONGO_URL", "mongodb://localhost:27017"))
    db = cli[os.environ.get("DB_NAME", "test_database")]
    today = datetime.now(timezone.utc).date().isoformat()
    db.attendance.delete_many({"technician_id": tech_user_id, "date": today})
    cli.close()


class TestAttendance:
    def test_master_cannot_mark_attendance(self, master_headers):
        r = requests.post(f"{API}/attendance", headers=master_headers, json={
            "selfie_path": "x.jpg", "latitude": 1.0, "longitude": 2.0, "address": "somewhere",
        }, timeout=30)
        assert r.status_code == 403, r.text

    def test_technician_cannot_call_master_all(self, tech_headers):
        r = requests.get(f"{API}/attendance", headers=tech_headers, timeout=30)
        assert r.status_code == 403

    def test_mark_and_duplicate(self, tech_headers, tech_user_id, master_headers):
        _delete_today_attendance(tech_user_id)
        r = requests.post(f"{API}/attendance", headers=tech_headers, json={
            "selfie_path": f"fieldforce/uploads/{tech_user_id}/{uuid.uuid4()}.jpg",
            "latitude": 12.9716, "longitude": 77.5946, "address": "Bengaluru, KA",
        }, timeout=30)
        assert r.status_code == 201, r.text
        rec = r.json()
        assert rec["technician_id"] == tech_user_id
        assert rec["latitude"] == 12.9716
        assert rec["longitude"] == 77.5946
        assert rec["address"] == "Bengaluru, KA"
        assert "date" in rec and "timestamp" in rec and "selfie_path" in rec

        # duplicate same day
        r2 = requests.post(f"{API}/attendance", headers=tech_headers, json={
            "selfie_path": "another.jpg", "latitude": 1.0, "longitude": 2.0, "address": "b",
        }, timeout=30)
        assert r2.status_code == 409, r2.text

    def test_attendance_today_marked(self, tech_headers):
        r = requests.get(f"{API}/attendance/today", headers=tech_headers, timeout=30)
        assert r.status_code == 200
        body = r.json()
        assert body["marked"] is True
        assert body["record"] is not None
        assert body["record"]["latitude"] == 12.9716

    def test_attendance_me_current_month(self, tech_headers):
        r = requests.get(f"{API}/attendance/me", headers=tech_headers, timeout=30)
        assert r.status_code == 200
        body = r.json()
        assert body["present_days"] >= 1
        assert len(body["records"]) >= 1
        assert body["month"]  # YYYY-MM

    def test_attendance_master_all(self, master_headers, tech_user_id):
        r = requests.get(f"{API}/attendance", headers=master_headers, timeout=30)
        assert r.status_code == 200
        body = r.json()
        assert "technicians" in body and isinstance(body["technicians"], list)
        assert body["total_present_records"] >= 1
        me = next((t for t in body["technicians"] if t["technician_id"] == tech_user_id), None)
        assert me is not None, "technician summary missing"
        assert me["present_days"] >= 1
        assert any(r_["latitude"] == 12.9716 for r_ in me["records"])

    def test_attendance_master_all_specific_month(self, master_headers):
        # A month with no records should return zeros
        r = requests.get(f"{API}/attendance?month=2000-01", headers=master_headers, timeout=30)
        assert r.status_code == 200
        body = r.json()
        assert body["month"] == "2000-01"
        assert body["total_present_records"] == 0
        for t in body["technicians"]:
            assert t["present_days"] == 0
            assert t["records"] == []


# ---------- Regression: login still works ----------
class TestRegression:
    def test_master_login(self):
        r = requests.post(f"{API}/auth/login", json={"username": MASTER_USER, "password": MASTER_PASS}, timeout=30)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "master"

    def test_tech_login(self, tech_credentials):
        u, p = tech_credentials
        r = requests.post(f"{API}/auth/login", json={"username": u, "password": p}, timeout=30)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "technician"
