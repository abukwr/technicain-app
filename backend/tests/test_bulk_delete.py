"""Bulk delete tests: assignments & technicians, plus DELETE /technicians/{id}."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/") + "/api"
MASTER = {"username": "aura", "password": "aura.4847"}


@pytest.fixture(scope="module")
def master_token():
    r = requests.post(f"{BASE_URL}/auth/login", json=MASTER, timeout=15)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def master_h(master_token):
    return {"Authorization": f"Bearer {master_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def tech_creds():
    # Create + login a throwaway technician for 403 checks
    unique = f"ztest_auth_{uuid.uuid4().hex[:6]}"
    return {"username": unique, "password": "pw12345", "name": "Ztest Auth"}


@pytest.fixture(scope="module")
def tech_token(master_h, tech_creds):
    r = requests.post(f"{BASE_URL}/technicians", json=tech_creds, headers=master_h, timeout=15)
    assert r.status_code == 201, r.text
    # login
    l = requests.post(f"{BASE_URL}/auth/login", json={"username": tech_creds["username"], "password": tech_creds["password"]}, timeout=15)
    assert l.status_code == 200
    yield l.json()["access_token"]
    # cleanup handled at end via master
    # find tech id and delete
    techs = requests.get(f"{BASE_URL}/technicians", headers=master_h).json()
    for t in techs:
        if t["username"] == tech_creds["username"]:
            requests.delete(f"{BASE_URL}/technicians/{t['id']}", headers=master_h)
            break


# ---- Assignments bulk delete ----
class TestAssignmentsBulkDelete:
    def _create_tech(self, master_h):
        payload = {"username": f"ztest_a_{uuid.uuid4().hex[:6]}", "password": "pw12345", "name": "Ztest A"}
        r = requests.post(f"{BASE_URL}/technicians", json=payload, headers=master_h, timeout=15)
        assert r.status_code == 201, r.text
        return r.json()["id"]

    def _create_assignment(self, master_h, tech_id, title):
        body = {"title": title, "description": "TEST", "assignee_id": tech_id, "priority": "medium"}
        r = requests.post(f"{BASE_URL}/assignments", json=body, headers=master_h, timeout=15)
        assert r.status_code == 201, r.text
        return r.json()["id"]

    def test_bulk_delete_empty_ids(self, master_h):
        r = requests.post(f"{BASE_URL}/assignments/bulk-delete", json={"ids": []}, headers=master_h, timeout=15)
        assert r.status_code == 200
        assert r.json() == {"deleted": 0}

    def test_bulk_delete_two_assignments(self, master_h):
        tech_id = self._create_tech(master_h)
        try:
            a1 = self._create_assignment(master_h, tech_id, "TEST_bulk_a1")
            a2 = self._create_assignment(master_h, tech_id, "TEST_bulk_a2")
            r = requests.post(f"{BASE_URL}/assignments/bulk-delete", json={"ids": [a1, a2]}, headers=master_h, timeout=15)
            assert r.status_code == 200, r.text
            assert r.json() == {"deleted": 2}
            # verify GET returns 404
            g = requests.get(f"{BASE_URL}/assignments/{a1}", headers=master_h)
            assert g.status_code == 404
        finally:
            requests.delete(f"{BASE_URL}/technicians/{tech_id}", headers=master_h)

    def test_bulk_delete_forbidden_for_tech(self, tech_token):
        h = {"Authorization": f"Bearer {tech_token}", "Content-Type": "application/json"}
        r = requests.post(f"{BASE_URL}/assignments/bulk-delete", json={"ids": ["nope"]}, headers=h, timeout=15)
        assert r.status_code == 403, r.text

    def test_bulk_delete_unknown_ids_returns_zero(self, master_h):
        r = requests.post(
            f"{BASE_URL}/assignments/bulk-delete",
            json={"ids": [str(uuid.uuid4()), str(uuid.uuid4())]},
            headers=master_h,
            timeout=15,
        )
        assert r.status_code == 200
        assert r.json() == {"deleted": 0}


# ---- Technicians bulk delete ----
class TestTechniciansBulkDelete:
    def _create_tech(self, master_h, prefix="ztest_tbd"):
        payload = {"username": f"{prefix}_{uuid.uuid4().hex[:6]}", "password": "pw12345", "name": prefix}
        r = requests.post(f"{BASE_URL}/technicians", json=payload, headers=master_h, timeout=15)
        assert r.status_code == 201, r.text
        return r.json()["id"]

    def test_bulk_delete_empty_ids(self, master_h):
        r = requests.post(f"{BASE_URL}/technicians/bulk-delete", json={"ids": []}, headers=master_h, timeout=15)
        assert r.status_code == 200
        assert r.json() == {"deleted": 0}

    def test_bulk_delete_two_techs(self, master_h):
        t1 = self._create_tech(master_h)
        t2 = self._create_tech(master_h)
        r = requests.post(
            f"{BASE_URL}/technicians/bulk-delete",
            json={"ids": [t1, t2]},
            headers=master_h,
            timeout=15,
        )
        assert r.status_code == 200, r.text
        assert r.json() == {"deleted": 2}
        # verify no longer in list
        techs = requests.get(f"{BASE_URL}/technicians", headers=master_h).json()
        ids = {t["id"] for t in techs}
        assert t1 not in ids
        assert t2 not in ids

    def test_bulk_delete_forbidden_for_tech(self, tech_token):
        h = {"Authorization": f"Bearer {tech_token}", "Content-Type": "application/json"}
        r = requests.post(f"{BASE_URL}/technicians/bulk-delete", json={"ids": ["nope"]}, headers=h, timeout=15)
        assert r.status_code == 403

    def test_bulk_delete_does_not_delete_master(self, master_h):
        # Try to bulk-delete master user (should be ignored since role filter is technician)
        me = requests.get(f"{BASE_URL}/auth/me", headers=master_h).json()
        r = requests.post(f"{BASE_URL}/technicians/bulk-delete", json={"ids": [me["id"]]}, headers=master_h, timeout=15)
        assert r.status_code == 200
        assert r.json() == {"deleted": 0}
        # Master must still be able to auth
        r2 = requests.get(f"{BASE_URL}/auth/me", headers=master_h)
        assert r2.status_code == 200


# ---- DELETE /technicians/{id} ----
class TestDeleteTechnician:
    def test_delete_unknown_id_404(self, master_h):
        r = requests.delete(f"{BASE_URL}/technicians/{uuid.uuid4()}", headers=master_h, timeout=15)
        assert r.status_code == 404

    def test_delete_tech_success(self, master_h):
        payload = {"username": f"ztest_del_{uuid.uuid4().hex[:6]}", "password": "pw12345", "name": "Ztest Del"}
        r = requests.post(f"{BASE_URL}/technicians", json=payload, headers=master_h, timeout=15)
        assert r.status_code == 201
        tid = r.json()["id"]
        d = requests.delete(f"{BASE_URL}/technicians/{tid}", headers=master_h, timeout=15)
        assert d.status_code == 200
        assert d.json().get("ok") is True
        # second delete returns 404
        d2 = requests.delete(f"{BASE_URL}/technicians/{tid}", headers=master_h, timeout=15)
        assert d2.status_code == 404

    def test_delete_tech_forbidden_for_tech(self, tech_token):
        h = {"Authorization": f"Bearer {tech_token}"}
        r = requests.delete(f"{BASE_URL}/technicians/{uuid.uuid4()}", headers=h, timeout=15)
        assert r.status_code == 403
