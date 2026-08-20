"""Backend tests for new assignment fields (customer_name, brand, model, warranty_status, service_charges)
and PUT updates. Also validates that GET endpoints return these fields."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

MASTER_USER = "aura"
MASTER_PASS = "aura.4847"


@pytest.fixture(scope="module")
def master_token():
    r = requests.post(f"{API}/auth/login", json={"username": MASTER_USER, "password": MASTER_PASS}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def master_headers(master_token):
    return {"Authorization": f"Bearer {master_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def technician_id(master_headers):
    # Get or create a technician
    r = requests.get(f"{API}/technicians", headers=master_headers, timeout=30)
    assert r.status_code == 200
    techs = r.json()
    if techs:
        return techs[0]["id"]
    # Create one
    uname = f"TEST_tech_{uuid.uuid4().hex[:6]}"
    r = requests.post(f"{API}/technicians", headers=master_headers,
                      json={"username": uname, "password": "tech1234", "name": "TEST Tech"}, timeout=30)
    assert r.status_code == 201, r.text
    return r.json()["id"]


@pytest.fixture
def created_assignment(master_headers, technician_id):
    payload = {
        "title": "TEST_ HVAC repair",
        "description": "TEST desc",
        "location": "24 Elm St",
        "priority": "high",
        "assignee_id": technician_id,
        "customer_name": "John Carter",
        "brand": "Carrier",
        "model": "X-200",
        "warranty_status": "in_warranty",
        "service_charges": "$150",
    }
    r = requests.post(f"{API}/assignments", headers=master_headers, json=payload, timeout=30)
    assert r.status_code == 201, r.text
    a = r.json()
    yield a
    # cleanup
    requests.delete(f"{API}/assignments/{a['id']}", headers=master_headers, timeout=30)


class TestAssignmentNewFields:
    def test_post_returns_new_fields(self, created_assignment):
        a = created_assignment
        assert a["customer_name"] == "John Carter"
        assert a["brand"] == "Carrier"
        assert a["model"] == "X-200"
        assert a["warranty_status"] == "in_warranty"
        assert a["service_charges"] == "$150"

    def test_get_single_returns_new_fields(self, master_headers, created_assignment):
        r = requests.get(f"{API}/assignments/{created_assignment['id']}", headers=master_headers, timeout=30)
        assert r.status_code == 200
        a = r.json()
        assert a["customer_name"] == "John Carter"
        assert a["brand"] == "Carrier"
        assert a["model"] == "X-200"
        assert a["warranty_status"] == "in_warranty"
        assert a["service_charges"] == "$150"

    def test_get_list_returns_new_fields(self, master_headers, created_assignment):
        r = requests.get(f"{API}/assignments", headers=master_headers, timeout=30)
        assert r.status_code == 200
        items = r.json()
        found = next((x for x in items if x["id"] == created_assignment["id"]), None)
        assert found is not None
        assert found["customer_name"] == "John Carter"
        assert found["brand"] == "Carrier"
        assert found["warranty_status"] == "in_warranty"

    def test_put_updates_new_fields(self, master_headers, created_assignment):
        aid = created_assignment["id"]
        update = {
            "customer_name": "Jane Smith",
            "brand": "Daikin",
            "model": "Z-9",
            "warranty_status": "amc",
            "service_charges": "$275",
        }
        r = requests.put(f"{API}/assignments/{aid}", headers=master_headers, json=update, timeout=30)
        assert r.status_code == 200, r.text
        a = r.json()
        assert a["customer_name"] == "Jane Smith"
        assert a["brand"] == "Daikin"
        assert a["model"] == "Z-9"
        assert a["warranty_status"] == "amc"
        assert a["service_charges"] == "$275"

        # Verify persistence via GET
        r2 = requests.get(f"{API}/assignments/{aid}", headers=master_headers, timeout=30)
        assert r2.status_code == 200
        g = r2.json()
        assert g["warranty_status"] == "amc"
        assert g["customer_name"] == "Jane Smith"

    def test_put_changes_warranty_to_out_of_warranty(self, master_headers, created_assignment):
        aid = created_assignment["id"]
        r = requests.put(f"{API}/assignments/{aid}", headers=master_headers,
                         json={"warranty_status": "out_of_warranty"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["warranty_status"] == "out_of_warranty"

        r = requests.put(f"{API}/assignments/{aid}", headers=master_headers,
                         json={"warranty_status": "in_warranty"}, timeout=30)
        assert r.status_code == 200
        assert r.json()["warranty_status"] == "in_warranty"

    def test_post_without_new_fields_defaults(self, master_headers, technician_id):
        payload = {
            "title": "TEST_ minimal",
            "assignee_id": technician_id,
        }
        r = requests.post(f"{API}/assignments", headers=master_headers, json=payload, timeout=30)
        assert r.status_code == 201, r.text
        a = r.json()
        assert a["customer_name"] == ""
        assert a["brand"] == ""
        assert a["model"] == ""
        assert a["service_charges"] == ""
        assert a.get("warranty_status") is None
        requests.delete(f"{API}/assignments/{a['id']}", headers=master_headers, timeout=30)
