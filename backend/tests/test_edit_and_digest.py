"""FieldForce iteration 2 tests: PUT /assignments/{id} (edit + reassign) and GET /digest."""
import os
import uuid
import pytest
import requests
from pathlib import Path

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "").rstrip("/")
if not BASE_URL:
    for line in Path("/app/frontend/.env").read_text().splitlines():
        if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
            break
API = f"{BASE_URL}/api"

MASTER_USER = "aura"
MASTER_PASS = "aura.4847"


def _auth(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def master_token():
    r = requests.post(f"{API}/auth/login", json={"username": MASTER_USER, "password": MASTER_PASS}, timeout=30)
    assert r.status_code == 200, f"master login failed: {r.status_code} {r.text}"
    body = r.json()
    assert body["user"]["role"] == "master"
    return body["access_token"]


def _create_tech(master_token, name_prefix="TEST_ed"):
    uname = f"{name_prefix}_{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{API}/technicians",
                      json={"username": uname, "password": "pwpw1234", "name": f"TEST {uname}"},
                      headers=_auth(master_token), timeout=30)
    assert r.status_code == 201, r.text
    tech = r.json()
    r2 = requests.post(f"{API}/auth/login", json={"username": uname, "password": "pwpw1234"}, timeout=30)
    assert r2.status_code == 200
    return {"id": tech["id"], "username": uname, "token": r2.json()["access_token"], "name": tech["name"]}


@pytest.fixture(scope="module")
def tech_a(master_token):
    return _create_tech(master_token, "TEST_techA")


@pytest.fixture(scope="module")
def tech_b(master_token):
    return _create_tech(master_token, "TEST_techB")


@pytest.fixture
def assignment(master_token, tech_a):
    payload = {
        "title": "TEST_Edit source",
        "description": "orig desc",
        "location": "orig loc",
        "priority": "medium",
        "due_date": None,
        "assignee_id": tech_a["id"],
        "photos": [],
    }
    r = requests.post(f"{API}/assignments", json=payload, headers=_auth(master_token), timeout=30)
    assert r.status_code == 201, r.text
    return r.json()


# ---------- PUT /api/assignments/{id} ----------
class TestUpdateAssignment:
    def test_partial_update_title_priority(self, master_token, assignment):
        aid = assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}",
                         json={"title": "TEST_Edited title", "priority": "high"},
                         headers=_auth(master_token), timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["title"] == "TEST_Edited title"
        assert body["priority"] == "high"
        # description unchanged
        assert body["description"] == "orig desc"

        # verify persistence
        r2 = requests.get(f"{API}/assignments/{aid}", headers=_auth(master_token), timeout=30)
        assert r2.status_code == 200
        assert r2.json()["title"] == "TEST_Edited title"
        assert r2.json()["priority"] == "high"

    def test_update_location_and_description(self, master_token, assignment):
        aid = assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}",
                         json={"description": "new desc", "location": "new loc"},
                         headers=_auth(master_token), timeout=30)
        assert r.status_code == 200
        assert r.json()["description"] == "new desc"
        assert r.json()["location"] == "new loc"

    def test_reassign_to_new_tech(self, master_token, assignment, tech_a, tech_b):
        aid = assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}",
                         json={"assignee_id": tech_b["id"]},
                         headers=_auth(master_token), timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["assignee_id"] == tech_b["id"]
        assert body["assignee_name"] == tech_b["name"]

        # OLD tech should NOT see it
        r_a = requests.get(f"{API}/assignments", headers=_auth(tech_a["token"]), timeout=30)
        assert r_a.status_code == 200
        ids_a = [x["id"] for x in r_a.json()]
        assert aid not in ids_a, "Old tech still sees reassigned job"

        # NEW tech SHOULD see it
        r_b = requests.get(f"{API}/assignments", headers=_auth(tech_b["token"]), timeout=30)
        assert r_b.status_code == 200
        ids_b = [x["id"] for x in r_b.json()]
        assert aid in ids_b, "New tech does not see reassigned job"

    def test_reassign_to_nonexistent_tech_404(self, master_token, assignment):
        aid = assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}",
                         json={"assignee_id": "nonexistent-id-xyz"},
                         headers=_auth(master_token), timeout=30)
        assert r.status_code == 404

    def test_invalid_priority_400(self, master_token, assignment):
        aid = assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}",
                         json={"priority": "urgent"},
                         headers=_auth(master_token), timeout=30)
        assert r.status_code == 400

    def test_empty_title_400(self, master_token, assignment):
        aid = assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}",
                         json={"title": "   "},
                         headers=_auth(master_token), timeout=30)
        assert r.status_code == 400

    def test_technician_forbidden_403(self, tech_a, assignment):
        aid = assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}",
                         json={"title": "hack"},
                         headers=_auth(tech_a["token"]), timeout=30)
        assert r.status_code == 403

    def test_update_nonexistent_404(self, master_token):
        r = requests.put(f"{API}/assignments/does-not-exist",
                         json={"title": "x"},
                         headers=_auth(master_token), timeout=30)
        assert r.status_code == 404


# ---------- GET /api/digest ----------
class TestDigest:
    def test_technician_forbidden(self, tech_a):
        r = requests.get(f"{API}/digest", headers=_auth(tech_a["token"]), timeout=30)
        assert r.status_code == 403

    def test_digest_shape(self, master_token):
        r = requests.get(f"{API}/digest", headers=_auth(master_token), timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        # totals
        assert "totals" in d
        for k in ("total", "pending", "in_progress", "completed"):
            assert k in d["totals"] and isinstance(d["totals"][k], int)
        assert "completed_today" in d and isinstance(d["completed_today"], int)
        assert "awaiting_feedback" in d and isinstance(d["awaiting_feedback"], int)
        assert "recent_feedback" in d and isinstance(d["recent_feedback"], list)

    def test_digest_reflects_completed_today(self, master_token, tech_b):
        # Create + complete an assignment
        r = requests.post(f"{API}/assignments",
                          json={"title": "TEST_digest job", "assignee_id": tech_b["id"], "priority": "low"},
                          headers=_auth(master_token), timeout=30)
        assert r.status_code == 201
        aid = r.json()["id"]

        # tech submits completed feedback
        r2 = requests.post(f"{API}/assignments/{aid}/feedback",
                           json={"status": "completed", "notes": "TEST digest note"},
                           headers=_auth(tech_b["token"]), timeout=30)
        assert r2.status_code == 200

        d = requests.get(f"{API}/digest", headers=_auth(master_token), timeout=30).json()
        assert d["completed_today"] >= 1
        # recent feedback contains our job
        titles = [f["title"] for f in d["recent_feedback"]]
        assert "TEST_digest job" in titles
        # sorted by updated_at desc
        entry = next(f for f in d["recent_feedback"] if f["title"] == "TEST_digest job")
        assert entry["notes"] == "TEST digest note"
        assert entry["status"] == "completed"
        assert entry["assignee_name"] == tech_b["name"]

        # sorted desc by updated_at
        ups = [f.get("updated_at") or "" for f in d["recent_feedback"]]
        assert ups == sorted(ups, reverse=True), "recent_feedback not sorted by updated_at desc"


# ---------- Regression: create assignment + feedback ----------
class TestRegression:
    def test_create_and_feedback(self, master_token, tech_a):
        r = requests.post(f"{API}/assignments",
                          json={"title": "TEST_regr job", "assignee_id": tech_a["id"], "priority": "medium"},
                          headers=_auth(master_token), timeout=30)
        assert r.status_code == 201
        aid = r.json()["id"]
        r2 = requests.post(f"{API}/assignments/{aid}/feedback",
                           json={"status": "in_progress", "notes": "working"},
                           headers=_auth(tech_a["token"]), timeout=30)
        assert r2.status_code == 200
        assert r2.json()["status"] == "in_progress"
        assert r2.json()["feedback"]["notes"] == "working"
