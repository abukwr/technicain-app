"""Iter4: /api/reports/monthly endpoint tests + regression on attendance/feedback."""
import os
import uuid
from datetime import datetime, timezone

import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

MASTER_USER = "aura"
MASTER_PASS = "aura.4847"
TECH_USER = "tech1"
TECH_PASS = "tech1234"


@pytest.fixture(scope="module")
def master_headers():
    r = requests.post(f"{API}/auth/login", json={"username": MASTER_USER, "password": MASTER_PASS}, timeout=30)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tech_headers(master_headers):
    r = requests.post(f"{API}/auth/login", json={"username": TECH_USER, "password": TECH_PASS}, timeout=30)
    if r.status_code != 200:
        # create if missing
        cr = requests.post(f"{API}/technicians", headers=master_headers,
                           json={"username": TECH_USER, "password": TECH_PASS, "name": "Test Tech"}, timeout=30)
        assert cr.status_code == 201, cr.text
        r = requests.post(f"{API}/auth/login", json={"username": TECH_USER, "password": TECH_PASS}, timeout=30)
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tech_user_id(tech_headers):
    r = requests.get(f"{API}/auth/me", headers=tech_headers, timeout=30)
    assert r.status_code == 200
    return r.json()["id"]


CURRENT_MONTH = datetime.now(timezone.utc).strftime("%Y-%m")


# -------- reports/monthly ------------------------------------------------------
class TestReportsMonthly:
    def test_master_only_403_for_technician(self, tech_headers):
        r = requests.get(f"{API}/reports/monthly?month={CURRENT_MONTH}", headers=tech_headers, timeout=30)
        assert r.status_code == 403

    def test_requires_auth(self):
        r = requests.get(f"{API}/reports/monthly?month={CURRENT_MONTH}", timeout=30)
        assert r.status_code in (401, 403)

    def test_report_structure_current_month(self, master_headers, tech_user_id):
        r = requests.get(f"{API}/reports/monthly?month={CURRENT_MONTH}", headers=master_headers, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["month"] == CURRENT_MONTH
        assert "generated_at" in body
        assert set(body["totals"].keys()) == {"present_records", "jobs_completed", "collected"}
        assert isinstance(body["technicians"], list)
        # Each row shape
        for row in body["technicians"]:
            assert set(row.keys()) >= {"technician_id", "name", "present_days", "jobs_completed", "collected"}
            assert isinstance(row["present_days"], int)
            assert isinstance(row["jobs_completed"], int)
            assert isinstance(row["collected"], (int, float))
        # tech1 must be present in list
        me = next((t for t in body["technicians"] if t["technician_id"] == tech_user_id), None)
        assert me is not None, "tech1 missing in report rows"

    def test_totals_match_sums(self, master_headers):
        r = requests.get(f"{API}/reports/monthly?month={CURRENT_MONTH}", headers=master_headers, timeout=30)
        body = r.json()
        sum_days = sum(t["present_days"] for t in body["technicians"])
        sum_jobs = sum(t["jobs_completed"] for t in body["technicians"])
        sum_coll = round(sum(t["collected"] for t in body["technicians"]), 2)
        assert body["totals"]["present_records"] == sum_days
        assert body["totals"]["jobs_completed"] == sum_jobs
        assert round(body["totals"]["collected"], 2) == sum_coll

    def test_defaults_to_current_month(self, master_headers):
        r = requests.get(f"{API}/reports/monthly", headers=master_headers, timeout=30)
        assert r.status_code == 200, r.text
        assert r.json()["month"] == CURRENT_MONTH

    def test_empty_month_returns_zeros(self, master_headers):
        r = requests.get(f"{API}/reports/monthly?month=2000-01", headers=master_headers, timeout=30)
        assert r.status_code == 200
        body = r.json()
        assert body["month"] == "2000-01"
        assert body["totals"] == {"present_records": 0, "jobs_completed": 0, "collected": 0.0}
        for row in body["technicians"]:
            assert row["present_days"] == 0
            assert row["jobs_completed"] == 0
            assert row["collected"] == 0.0

    def test_report_reflects_new_completed_feedback(self, master_headers, tech_headers, tech_user_id):
        """Create a job, submit completed feedback with received_amount, verify report increments."""
        # baseline
        base = requests.get(f"{API}/reports/monthly?month={CURRENT_MONTH}", headers=master_headers, timeout=30).json()
        base_row = next((t for t in base["technicians"] if t["technician_id"] == tech_user_id), None)
        base_jobs = base_row["jobs_completed"]
        base_coll = base_row["collected"]

        # create + complete
        ca = requests.post(f"{API}/assignments", headers=master_headers, json={
            "title": f"TEST_report_{uuid.uuid4().hex[:6]}",
            "assignee_id": tech_user_id,
            "priority": "medium",
        }, timeout=30)
        assert ca.status_code == 201, ca.text
        aid = ca.json()["id"]
        try:
            fb = requests.post(f"{API}/assignments/{aid}/feedback", headers=tech_headers, json={
                "status": "completed", "notes": "ok", "received_amount": "100.50",
            }, timeout=30)
            assert fb.status_code == 200, fb.text

            after = requests.get(f"{API}/reports/monthly?month={CURRENT_MONTH}", headers=master_headers, timeout=30).json()
            row = next(t for t in after["technicians"] if t["technician_id"] == tech_user_id)
            assert row["jobs_completed"] == base_jobs + 1
            assert round(row["collected"] - base_coll, 2) == 100.50
        finally:
            requests.delete(f"{API}/assignments/{aid}", headers=master_headers, timeout=30)


# -------- Regression: attendance still exposes lat/lng/selfie_path -----------
class TestAttendanceForMap:
    def test_master_attendance_records_have_coords_and_selfie(self, master_headers):
        r = requests.get(f"{API}/attendance?month={CURRENT_MONTH}", headers=master_headers, timeout=30)
        assert r.status_code == 200, r.text
        techs = r.json()["technicians"]
        # find at least one record with coords + selfie_path across all techs
        found = False
        for t in techs:
            for rec in t["records"]:
                if "latitude" in rec and "longitude" in rec and "selfie_path" in rec:
                    found = True
                    assert isinstance(rec["latitude"], (int, float))
                    assert isinstance(rec["longitude"], (int, float))
                    break
            if found:
                break
        assert found, "Expected at least one attendance record with lat/lng/selfie_path"


# -------- Regression: create/edit assignment + search + digest still work ----
class TestCoreRegression:
    def test_master_login(self):
        r = requests.post(f"{API}/auth/login", json={"username": MASTER_USER, "password": MASTER_PASS}, timeout=30)
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "master"

    def test_tech_login(self):
        r = requests.post(f"{API}/auth/login", json={"username": TECH_USER, "password": TECH_PASS}, timeout=30)
        assert r.status_code == 200

    def test_create_edit_delete_assignment(self, master_headers, tech_user_id):
        c = requests.post(f"{API}/assignments", headers=master_headers, json={
            "title": "TEST_regression_edit",
            "assignee_id": tech_user_id,
            "priority": "low",
        }, timeout=30)
        assert c.status_code == 201, c.text
        aid = c.json()["id"]

        e = requests.put(f"{API}/assignments/{aid}", headers=master_headers, json={
            "title": "TEST_regression_edit_v2",
            "priority": "high",
        }, timeout=30)
        assert e.status_code == 200, e.text
        assert e.json()["title"] == "TEST_regression_edit_v2"
        assert e.json()["priority"] == "high"

        d = requests.delete(f"{API}/assignments/{aid}", headers=master_headers, timeout=30)
        assert d.status_code in (200, 204)

    def test_search_assignments(self, master_headers, tech_user_id):
        aid = requests.post(f"{API}/assignments", headers=master_headers, json={
            "title": "TEST_search_uniqueSalmon",
            "assignee_id": tech_user_id,
            "priority": "medium",
        }, timeout=30).json()["id"]
        try:
            r = requests.get(f"{API}/assignments?search=uniqueSalmon", headers=master_headers, timeout=30)
            assert r.status_code == 200
            items = r.json()
            assert any(a["id"] == aid for a in items), "search did not return created assignment"
        finally:
            requests.delete(f"{API}/assignments/{aid}", headers=master_headers, timeout=30)

    def test_digest_still_works(self, master_headers):
        r = requests.get(f"{API}/digest", headers=master_headers, timeout=30)
        assert r.status_code == 200
        body = r.json()
        assert "recent_feedback" in body
