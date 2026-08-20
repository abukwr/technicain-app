"""FieldForce backend API tests"""
import io
import os
import uuid
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/") if os.environ.get("EXPO_PUBLIC_BACKEND_URL") else None
if not BASE_URL:
    # Fallback: read from frontend/.env
    from pathlib import Path
    for line in Path("/app/frontend/.env").read_text().splitlines():
        if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
            break

API = f"{BASE_URL}/api"


# --- shared state ---
state = {}


@pytest.fixture(scope="module")
def master_token():
    r = requests.post(f"{API}/auth/login", json={"username": "master", "password": "master123"}, timeout=30)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user"]["role"] == "master"
    assert "access_token" in body
    state["master_user"] = body["user"]
    return body["access_token"]


@pytest.fixture(scope="module")
def tech_creds(master_token):
    uname = f"tech_{uuid.uuid4().hex[:6]}"
    payload = {"username": uname, "password": "tech1234", "name": "TEST Tech"}
    r = requests.post(f"{API}/technicians", json=payload,
                      headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["role"] == "technician"
    state["tech_user"] = body
    return {"username": uname, "password": "tech1234", "id": body["id"]}


@pytest.fixture(scope="module")
def tech_token(tech_creds):
    r = requests.post(f"{API}/auth/login",
                      json={"username": tech_creds["username"], "password": tech_creds["password"]}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


# ---- Auth ----
class TestAuth:
    def test_login_master(self, master_token):
        assert master_token

    def test_me(self, master_token):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["role"] == "master"
        assert r.json()["username"] == "master"

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"username": "master", "password": "wrong"}, timeout=30)
        assert r.status_code == 401

    def test_me_without_token(self):
        r = requests.get(f"{API}/auth/me", timeout=30)
        assert r.status_code == 401

    def test_me_invalid_token(self):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer invalid.token.here"}, timeout=30)
        assert r.status_code == 401


# ---- Technicians ----
class TestTechnicians:
    def test_create_technician_master(self, tech_creds):
        assert tech_creds["id"]

    def test_list_technicians(self, master_token, tech_creds):
        r = requests.get(f"{API}/technicians", headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 200
        techs = r.json()
        assert isinstance(techs, list)
        found = [t for t in techs if t["id"] == tech_creds["id"]]
        assert len(found) == 1
        assert "active_count" in found[0]
        assert isinstance(found[0]["active_count"], int)

    def test_tech_cannot_create_technician(self, tech_token):
        r = requests.post(f"{API}/technicians",
                          json={"username": f"x_{uuid.uuid4().hex[:6]}", "password": "abcd1234", "name": "X"},
                          headers={"Authorization": f"Bearer {tech_token}"}, timeout=30)
        assert r.status_code == 403

    def test_tech_cannot_list_technicians(self, tech_token):
        r = requests.get(f"{API}/technicians", headers={"Authorization": f"Bearer {tech_token}"}, timeout=30)
        assert r.status_code == 403

    def test_create_technician_duplicate(self, master_token, tech_creds):
        r = requests.post(f"{API}/technicians",
                          json={"username": tech_creds["username"], "password": "abcd1234", "name": "Dup"},
                          headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 409


# ---- Assignments ----
class TestAssignments:
    def test_create_assignment(self, master_token, tech_creds):
        payload = {
            "title": "TEST Fix router",
            "description": "Router in office 42 needs replacement",
            "location": "123 Main St",
            "priority": "high",
            "due_date": "2026-01-31T10:00:00Z",
            "assignee_id": tech_creds["id"],
            "photos": [],
        }
        r = requests.post(f"{API}/assignments", json=payload,
                          headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 201, r.text
        body = r.json()
        assert body["title"] == payload["title"]
        assert body["status"] == "pending"
        assert body["assignee_id"] == tech_creds["id"]
        assert body["assignee_name"] == "TEST Tech"
        assert "_id" not in body
        state["assignment_id"] = body["id"]

    def test_create_assignment_invalid_tech(self, master_token):
        r = requests.post(f"{API}/assignments",
                          json={"title": "X", "assignee_id": "nonexistent-id"},
                          headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 404

    def test_tech_cannot_create_assignment(self, tech_token, tech_creds):
        r = requests.post(f"{API}/assignments",
                          json={"title": "X", "assignee_id": tech_creds["id"]},
                          headers={"Authorization": f"Bearer {tech_token}"}, timeout=30)
        assert r.status_code == 403

    def test_list_assignments_master(self, master_token):
        r = requests.get(f"{API}/assignments", headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert any(a["id"] == state["assignment_id"] for a in data)

    def test_list_assignments_tech_scoped(self, tech_token, tech_creds):
        r = requests.get(f"{API}/assignments", headers={"Authorization": f"Bearer {tech_token}"}, timeout=30)
        assert r.status_code == 200
        data = r.json()
        # All assignments must belong to this tech
        for a in data:
            assert a["assignee_id"] == tech_creds["id"]
        assert any(a["id"] == state["assignment_id"] for a in data)

    def test_get_assignment_by_id(self, tech_token):
        r = requests.get(f"{API}/assignments/{state['assignment_id']}",
                         headers={"Authorization": f"Bearer {tech_token}"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["id"] == state["assignment_id"]

    def test_get_assignment_forbidden_for_other_tech(self, master_token):
        # Create a second tech, ensure they cannot access first tech's assignment
        uname = f"tech2_{uuid.uuid4().hex[:6]}"
        rc = requests.post(f"{API}/technicians",
                           json={"username": uname, "password": "abcd1234", "name": "Other"},
                           headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert rc.status_code == 201
        rl = requests.post(f"{API}/auth/login",
                           json={"username": uname, "password": "abcd1234"}, timeout=30)
        other_token = rl.json()["access_token"]
        r = requests.get(f"{API}/assignments/{state['assignment_id']}",
                         headers={"Authorization": f"Bearer {other_token}"}, timeout=30)
        assert r.status_code == 403


# ---- Feedback ----
class TestFeedback:
    def test_submit_feedback_completed_sets_completed_at(self, tech_token):
        payload = {
            "status": "completed",
            "notes": "Done and dusted",
            "proof_photos": [],
            "signature": '{"paths":["M0,0 L10,10"]}',
        }
        r = requests.post(f"{API}/assignments/{state['assignment_id']}/feedback",
                          json=payload, headers={"Authorization": f"Bearer {tech_token}"}, timeout=30)
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "completed"
        assert body["feedback"]["status"] == "completed"
        assert body["feedback"]["completed_at"] is not None
        assert body["feedback"]["signature"] == payload["signature"]

    def test_feedback_mirrors_on_assignment_get(self, master_token):
        r = requests.get(f"{API}/assignments/{state['assignment_id']}",
                         headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["status"] == "completed"

    def test_feedback_invalid_status(self, tech_token):
        r = requests.post(f"{API}/assignments/{state['assignment_id']}/feedback",
                          json={"status": "bogus", "notes": ""},
                          headers={"Authorization": f"Bearer {tech_token}"}, timeout=30)
        assert r.status_code == 400


# ---- Upload / Files ----
class TestUpload:
    def test_upload_and_download(self, master_token):
        # 1x1 PNG
        png = (b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
               b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xff\xff?"
               b"\x00\x05\xfe\x02\xfe\xdc\xccY\xe7\x00\x00\x00\x00IEND\xaeB`\x82")
        files = {"file": ("test.png", io.BytesIO(png), "image/png")}
        r = requests.post(f"{API}/upload", files=files,
                          headers={"Authorization": f"Bearer {master_token}"}, timeout=60)
        assert r.status_code == 200, r.text
        path = r.json()["path"]
        assert path
        state["upload_path"] = path

        # download with token query
        r2 = requests.get(f"{API}/files/{path}", params={"token": master_token}, timeout=60)
        assert r2.status_code == 200
        assert r2.content == png

    def test_upload_unauthenticated(self):
        r = requests.post(f"{API}/upload", files={"file": ("a.png", io.BytesIO(b"x"), "image/png")}, timeout=30)
        assert r.status_code == 401

    def test_files_unauthenticated(self):
        r = requests.get(f"{API}/files/nonexistent/path.png", timeout=30)
        assert r.status_code == 401


# ---- Cleanup ----
class TestCleanup:
    def test_delete_assignment(self, master_token):
        r = requests.delete(f"{API}/assignments/{state['assignment_id']}",
                            headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 200

    def test_delete_nonexistent_assignment(self, master_token):
        r = requests.delete(f"{API}/assignments/nonexistent-id",
                            headers={"Authorization": f"Bearer {master_token}"}, timeout=30)
        assert r.status_code == 404
