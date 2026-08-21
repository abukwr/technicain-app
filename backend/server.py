import os
import uuid
import io
import math
import logging
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import List, Optional

import jwt
import bcrypt
import requests
from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Header, Query
from fastapi.responses import Response
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.concurrency import run_in_threadpool
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_HOURS = int(os.environ.get("ACCESS_TOKEN_HOURS", "72"))

APP_NAME = "fieldforce"
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
EMERGENT_KEY = os.environ.get("EMERGENT_LLM_KEY")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("fieldforce")

app = FastAPI()
api_router = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)


# ---------------------------------------------------------------------------
# Object storage helpers
# ---------------------------------------------------------------------------
_storage_key = None


def init_storage():
    global _storage_key
    if _storage_key:
        return _storage_key
    resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_KEY}, timeout=30)
    resp.raise_for_status()
    _storage_key = resp.json()["storage_key"]
    return _storage_key


def put_object(path: str, data: bytes, content_type: str) -> dict:
    global _storage_key
    key = init_storage()
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    if resp.status_code == 503:
        _storage_key = None
        key = init_storage()
        resp = requests.put(
            f"{STORAGE_URL}/objects/{path}",
            headers={"X-Storage-Key": key, "Content-Type": content_type},
            data=data,
            timeout=120,
        )
    resp.raise_for_status()
    return resp.json()


def get_object(path: str):
    key = init_storage()
    resp = requests.get(f"{STORAGE_URL}/objects/{path}", headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


# ---------------------------------------------------------------------------
# Auth helpers
# ---------------------------------------------------------------------------
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_token(user_id: str, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": user_id, "role": role, "iat": now, "exp": now + timedelta(hours=ACCESS_TOKEN_HOURS)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def public_user(doc: dict) -> dict:
    return {
        "id": doc["id"],
        "username": doc["username"],
        "name": doc.get("name", doc["username"]),
        "role": doc["role"],
        "is_active": doc.get("is_active", True),
    }


async def get_current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> dict:
    err = HTTPException(status_code=401, detail="Invalid or expired credentials")
    if not creds or not creds.credentials:
        raise err
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
    except jwt.PyJWTError:
        raise err
    if not user_id:
        raise err
    user = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user or not user.get("is_active", True):
        raise err
    return user


async def require_master(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] != "master":
        raise HTTPException(status_code=403, detail="Master access required")
    return user


def decode_token_id(token: str) -> Optional[str]:
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload.get("sub")
    except jwt.PyJWTError:
        return None


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------
class LoginInput(BaseModel):
    username: str
    password: str


class TechnicianCreate(BaseModel):
    username: str = Field(min_length=3, max_length=64)
    password: str = Field(min_length=4, max_length=128)
    name: str = Field(min_length=1, max_length=120)


class TechnicianUpdate(BaseModel):
    name: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None


class ManualAttendance(BaseModel):
    technician_id: str
    date: Optional[str] = None  # YYYY-MM-DD, defaults to today


class BulkDelete(BaseModel):
    ids: List[str]


class Feedback(BaseModel):
    status: str
    notes: Optional[str] = ""
    proof_photos: List[str] = []
    signature: Optional[str] = None
    received_amount: Optional[str] = ""
    completed_at: Optional[str] = None


class AttendanceCreate(BaseModel):
    selfie_path: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    address: Optional[str] = ""


class SiteCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    latitude: float
    longitude: float
    radius: int = 200  # meters


class AssignmentCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: Optional[str] = ""
    location: Optional[str] = ""
    priority: str = "medium"  # low | medium | high
    due_date: Optional[str] = None
    assignee_id: str
    photos: List[str] = []
    customer_name: Optional[str] = ""
    customer_phone1: Optional[str] = ""
    customer_phone2: Optional[str] = ""
    brand: Optional[str] = ""
    model: Optional[str] = ""
    warranty_status: Optional[str] = None  # in_warranty | amc | out_of_warranty
    service_charges: Optional[str] = ""


# ---------------------------------------------------------------------------
# Auth routes
# ---------------------------------------------------------------------------
@api_router.post("/auth/login")
async def login(body: LoginInput):
    user = await db.users.find_one({"username": body.username})
    if not user or not verify_password(body.password, user["hashed_password"]) or not user.get("is_active", True):
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    token = create_token(user["id"], user["role"])
    return {"access_token": token, "token_type": "bearer", "user": public_user(user)}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return public_user(user)


# ---------------------------------------------------------------------------
# Technician management (master only)
# ---------------------------------------------------------------------------
@api_router.post("/technicians", status_code=201)
async def create_technician(body: TechnicianCreate, master: dict = Depends(require_master)):
    existing = await db.users.find_one({"username": body.username})
    if existing:
        raise HTTPException(status_code=409, detail="Username already exists")
    doc = {
        "id": str(uuid.uuid4()),
        "username": body.username,
        "name": body.name,
        "hashed_password": hash_password(body.password),
        "role": "technician",
        "is_active": True,
        "created_by": master["id"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    return public_user(doc)


@api_router.get("/technicians")
async def list_technicians(master: dict = Depends(require_master)):
    techs = await db.users.find({"role": "technician"}, {"_id": 0}).sort("created_at", -1).to_list(500)
    result = []
    for t in techs:
        pu = public_user(t)
        pu["active_count"] = await db.assignments.count_documents(
            {"assignee_id": t["id"], "status": {"$ne": "completed"}}
        )
        result.append(pu)
    return result


@api_router.put("/technicians/{tech_id}")
async def update_technician(tech_id: str, body: TechnicianUpdate, master: dict = Depends(require_master)):
    tech = await db.users.find_one({"id": tech_id, "role": "technician"})
    if not tech:
        raise HTTPException(status_code=404, detail="Technician not found")
    updates = {}
    if body.name is not None:
        if not body.name.strip():
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        updates["name"] = body.name.strip()
    if body.username is not None:
        uname = body.username.strip().lower()
        if len(uname) < 3:
            raise HTTPException(status_code=400, detail="Username too short")
        clash = await db.users.find_one({"username": uname, "id": {"$ne": tech_id}})
        if clash:
            raise HTTPException(status_code=409, detail="Username already exists")
        updates["username"] = uname
    if body.password:
        if len(body.password) < 4:
            raise HTTPException(status_code=400, detail="Password too short")
        updates["hashed_password"] = hash_password(body.password)
    if updates:
        await db.users.update_one({"id": tech_id}, {"$set": updates})
        if "name" in updates:
            await db.attendance.update_many({"technician_id": tech_id}, {"$set": {"technician_name": updates["name"]}})
    updated = await db.users.find_one({"id": tech_id}, {"_id": 0})
    return public_user(updated)


@api_router.post("/technicians/bulk-delete")
async def bulk_delete_technicians(body: BulkDelete, master: dict = Depends(require_master)):
    if not body.ids:
        return {"deleted": 0}
    res = await db.users.delete_many({"id": {"$in": body.ids}, "role": "technician"})
    # Clean up their attendance records
    await db.attendance.delete_many({"technician_id": {"$in": body.ids}})
    return {"deleted": res.deleted_count}


@api_router.delete("/technicians/{tech_id}")
async def delete_technician(tech_id: str, master: dict = Depends(require_master)):
    res = await db.users.delete_one({"id": tech_id, "role": "technician"})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Technician not found")
    await db.attendance.delete_many({"technician_id": tech_id})
    return {"ok": True}


# ---------------------------------------------------------------------------
# Assignments
# ---------------------------------------------------------------------------
async def _decorate_assignment(a: dict) -> dict:
    a.pop("_id", None)
    tech = await db.users.find_one({"id": a.get("assignee_id")}, {"_id": 0})
    a["assignee_name"] = tech.get("name") if tech else "Unassigned"
    return a


@api_router.post("/assignments", status_code=201)
async def create_assignment(body: AssignmentCreate, master: dict = Depends(require_master)):
    tech = await db.users.find_one({"id": body.assignee_id, "role": "technician"})
    if not tech:
        raise HTTPException(status_code=404, detail="Technician not found")
    doc = {
        "id": str(uuid.uuid4()),
        "title": body.title,
        "description": body.description or "",
        "location": body.location or "",
        "priority": body.priority,
        "due_date": body.due_date,
        "assignee_id": body.assignee_id,
        "photos": body.photos,
        "customer_name": body.customer_name or "",
        "customer_phone1": body.customer_phone1 or "",
        "customer_phone2": body.customer_phone2 or "",
        "brand": body.brand or "",
        "model": body.model or "",
        "warranty_status": body.warranty_status,
        "service_charges": body.service_charges or "",
        "status": "pending",
        "feedback": None,
        "created_by": master["id"],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.assignments.insert_one(doc.copy())
    return await _decorate_assignment(doc)


@api_router.get("/assignments")
async def list_assignments(user: dict = Depends(get_current_user)):
    query = {} if user["role"] == "master" else {"assignee_id": user["id"]}
    items = await db.assignments.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    for a in items:
        tech = await db.users.find_one({"id": a.get("assignee_id")}, {"_id": 0})
        a["assignee_name"] = tech.get("name") if tech else "Unassigned"
    return items


@api_router.get("/assignments/{assignment_id}")
async def get_assignment(assignment_id: str, user: dict = Depends(get_current_user)):
    a = await db.assignments.find_one({"id": assignment_id}, {"_id": 0})
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if user["role"] != "master" and a.get("assignee_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Not your assignment")
    return await _decorate_assignment(a)


class AssignmentUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    location: Optional[str] = None
    priority: Optional[str] = None
    due_date: Optional[str] = None
    assignee_id: Optional[str] = None
    photos: Optional[List[str]] = None
    customer_name: Optional[str] = None
    customer_phone1: Optional[str] = None
    customer_phone2: Optional[str] = None
    brand: Optional[str] = None
    model: Optional[str] = None
    warranty_status: Optional[str] = None
    service_charges: Optional[str] = None


@api_router.put("/assignments/{assignment_id}")
async def update_assignment(assignment_id: str, body: AssignmentUpdate, master: dict = Depends(require_master)):
    a = await db.assignments.find_one({"id": assignment_id})
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")
    updates = {}
    if body.title is not None:
        if not body.title.strip():
            raise HTTPException(status_code=400, detail="Title cannot be empty")
        updates["title"] = body.title.strip()
    if body.description is not None:
        updates["description"] = body.description
    if body.location is not None:
        updates["location"] = body.location
    if body.priority is not None:
        if body.priority not in ("low", "medium", "high"):
            raise HTTPException(status_code=400, detail="Invalid priority")
        updates["priority"] = body.priority
    if body.due_date is not None or "due_date" in body.model_fields_set:
        updates["due_date"] = body.due_date
    if body.photos is not None:
        updates["photos"] = body.photos
    if body.customer_name is not None:
        updates["customer_name"] = body.customer_name
    if body.customer_phone1 is not None:
        updates["customer_phone1"] = body.customer_phone1
    if body.customer_phone2 is not None:
        updates["customer_phone2"] = body.customer_phone2
    if body.brand is not None:
        updates["brand"] = body.brand
    if body.model is not None:
        updates["model"] = body.model
    if body.service_charges is not None:
        updates["service_charges"] = body.service_charges
    if body.warranty_status is not None or "warranty_status" in body.model_fields_set:
        updates["warranty_status"] = body.warranty_status
    if body.assignee_id is not None and body.assignee_id != a.get("assignee_id"):
        tech = await db.users.find_one({"id": body.assignee_id, "role": "technician"})
        if not tech:
            raise HTTPException(status_code=404, detail="Technician not found")
        updates["assignee_id"] = body.assignee_id
        updates["reassigned_at"] = datetime.now(timezone.utc).isoformat()
    if updates:
        await db.assignments.update_one({"id": assignment_id}, {"$set": updates})
    updated = await db.assignments.find_one({"id": assignment_id}, {"_id": 0})
    return await _decorate_assignment(updated)


@api_router.post("/assignments/{assignment_id}/feedback")
async def submit_feedback(assignment_id: str, body: Feedback, user: dict = Depends(get_current_user)):
    a = await db.assignments.find_one({"id": assignment_id})
    if not a:
        raise HTTPException(status_code=404, detail="Assignment not found")
    if user["role"] != "master" and a.get("assignee_id") != user["id"]:
        raise HTTPException(status_code=403, detail="Not your assignment")
    if body.status not in ("pending", "in_progress", "completed"):
        raise HTTPException(status_code=400, detail="Invalid status")

    completed_at = body.completed_at
    if body.status == "completed" and not completed_at:
        completed_at = datetime.now(timezone.utc).isoformat()

    feedback = {
        "status": body.status,
        "notes": body.notes or "",
        "proof_photos": body.proof_photos,
        "signature": body.signature,
        "received_amount": body.received_amount or "",
        "completed_at": completed_at,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "submitted_by": user["id"],
    }
    await db.assignments.update_one(
        {"id": assignment_id}, {"$set": {"status": body.status, "feedback": feedback}}
    )
    updated = await db.assignments.find_one({"id": assignment_id}, {"_id": 0})
    return await _decorate_assignment(updated)


@api_router.post("/assignments/bulk-delete")
async def bulk_delete_assignments(body: BulkDelete, master: dict = Depends(require_master)):
    if not body.ids:
        return {"deleted": 0}
    res = await db.assignments.delete_many({"id": {"$in": body.ids}})
    return {"deleted": res.deleted_count}


@api_router.delete("/assignments/{assignment_id}")
async def delete_assignment(assignment_id: str, master: dict = Depends(require_master)):
    res = await db.assignments.delete_one({"id": assignment_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return {"ok": True}


@api_router.get("/digest")
async def digest(master: dict = Depends(require_master)):
    items = await db.assignments.find({}, {"_id": 0}).to_list(2000)
    users_map = {}
    for u in await db.users.find({"role": "technician"}, {"_id": 0}).to_list(1000):
        users_map[u["id"]] = u.get("name", u["username"])

    totals = {"total": len(items), "pending": 0, "in_progress": 0, "completed": 0}
    today = datetime.now(timezone.utc).date().isoformat()
    completed_today = 0
    with_feedback = []

    for a in items:
        st = a.get("status", "pending")
        if st in totals:
            totals[st] += 1
        fb = a.get("feedback")
        if fb:
            ca = fb.get("completed_at")
            if st == "completed" and ca and str(ca)[:10] == today:
                completed_today += 1
            with_feedback.append({
                "assignment_id": a["id"],
                "title": a.get("title"),
                "assignee_name": users_map.get(a.get("assignee_id"), "Unassigned"),
                "status": fb.get("status", st),
                "notes": fb.get("notes", ""),
                "proof_count": len(fb.get("proof_photos", []) or []),
                "has_signature": bool(fb.get("signature")),
                "received_amount": fb.get("received_amount", ""),
                "completed_at": fb.get("completed_at"),
                "updated_at": fb.get("updated_at"),
            })

    with_feedback.sort(key=lambda x: x.get("updated_at") or "", reverse=True)

    return {
        "date": today,
        "totals": totals,
        "completed_today": completed_today,
        "awaiting_feedback": totals["total"] - len(with_feedback),
        "recent_feedback": with_feedback[:30],
    }


# ---------------------------------------------------------------------------
# Attendance
# ---------------------------------------------------------------------------
async def require_technician(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] != "technician":
        raise HTTPException(status_code=403, detail="Technician access required")
    return user


def _haversine_m(lat1, lon1, lat2, lon2) -> float:
    r = 6371000.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


# ----- Attendance sites (geofence) -----
@api_router.get("/sites")
async def list_sites(user: dict = Depends(get_current_user)):
    return await db.sites.find({}, {"_id": 0}).sort("name", 1).to_list(200)


@api_router.post("/sites", status_code=201)
async def create_site(body: SiteCreate, master: dict = Depends(require_master)):
    doc = {
        "id": str(uuid.uuid4()),
        "name": body.name.strip(),
        "latitude": body.latitude,
        "longitude": body.longitude,
        "radius": max(20, int(body.radius)),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.sites.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.delete("/sites/{site_id}")
async def delete_site(site_id: str, master: dict = Depends(require_master)):
    res = await db.sites.delete_one({"id": site_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Site not found")
    return {"ok": True}


@api_router.post("/attendance", status_code=201)
async def mark_attendance(body: AttendanceCreate, user: dict = Depends(require_technician)):
    now = datetime.now(timezone.utc)
    today = now.date().isoformat()
    existing = await db.attendance.find_one({"technician_id": user["id"], "date": today})
    if existing:
        raise HTTPException(status_code=409, detail="Attendance already marked for today")

    # Geofence enforcement: if any sites are defined, technician must be within one.
    sites = await db.sites.find({}, {"_id": 0}).to_list(200)
    matched_site = None
    if sites:
        if body.latitude is None or body.longitude is None:
            raise HTTPException(status_code=422, detail="Location is required to mark attendance")
        for s in sites:
            dist = _haversine_m(body.latitude, body.longitude, s["latitude"], s["longitude"])
            if dist <= s["radius"]:
                matched_site = s
                break
        if not matched_site:
            nearest = min(
                sites,
                key=lambda s: _haversine_m(body.latitude, body.longitude, s["latitude"], s["longitude"]),
            )
            nd = int(_haversine_m(body.latitude, body.longitude, nearest["latitude"], nearest["longitude"]))
            raise HTTPException(
                status_code=422,
                detail=f"You are {nd}m from '{nearest['name']}'. Move within {nearest['radius']}m to check in.",
            )

    doc = {
        "id": str(uuid.uuid4()),
        "technician_id": user["id"],
        "technician_name": user.get("name", user["username"]),
        "date": today,
        "timestamp": now.isoformat(),
        "selfie_path": body.selfie_path,
        "latitude": body.latitude,
        "longitude": body.longitude,
        "address": body.address or "",
        "site_id": matched_site["id"] if matched_site else None,
        "site_name": matched_site["name"] if matched_site else None,
        "created_at": now.isoformat(),
    }
    await db.attendance.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.post("/attendance/manual", status_code=201)
async def mark_attendance_manual(body: ManualAttendance, master: dict = Depends(require_master)):
    tech = await db.users.find_one({"id": body.technician_id, "role": "technician"})
    if not tech:
        raise HTTPException(status_code=404, detail="Technician not found")
    now = datetime.now(timezone.utc)
    date = body.date or now.date().isoformat()
    try:
        d = datetime.strptime(date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date")
    if d > now.date():
        raise HTTPException(status_code=400, detail="Cannot mark a future date")
    existing = await db.attendance.find_one({"technician_id": body.technician_id, "date": date})
    if existing:
        raise HTTPException(status_code=409, detail="Attendance already marked for this day")
    doc = {
        "id": str(uuid.uuid4()),
        "technician_id": body.technician_id,
        "technician_name": tech.get("name", tech["username"]),
        "date": date,
        "timestamp": now.isoformat(),
        "selfie_path": "",
        "latitude": None,
        "longitude": None,
        "address": "Marked by admin",
        "site_id": None,
        "site_name": None,
        "manual": True,
        "marked_by": master["id"],
        "created_at": now.isoformat(),
    }
    await db.attendance.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.delete("/attendance/{record_id}")
async def delete_attendance(record_id: str, master: dict = Depends(require_master)):
    res = await db.attendance.delete_one({"id": record_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    return {"ok": True}




@api_router.get("/attendance/today")
async def attendance_today(user: dict = Depends(require_technician)):
    today = datetime.now(timezone.utc).date().isoformat()
    rec = await db.attendance.find_one({"technician_id": user["id"], "date": today}, {"_id": 0})
    return {"marked": rec is not None, "record": rec}


@api_router.get("/attendance/me")
async def attendance_me(month: Optional[str] = Query(None), user: dict = Depends(require_technician)):
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    records = await db.attendance.find(
        {"technician_id": user["id"], "date": {"$regex": f"^{month}"}}, {"_id": 0}
    ).sort("date", -1).to_list(100)
    return {"month": month, "present_days": len(records), "records": records}


@api_router.get("/attendance")
async def attendance_all(month: Optional[str] = Query(None), master: dict = Depends(require_master)):
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    techs = await db.users.find({"role": "technician"}, {"_id": 0}).sort("name", 1).to_list(1000)
    records = await db.attendance.find({"date": {"$regex": f"^{month}"}}, {"_id": 0}).sort("timestamp", -1).to_list(2000)
    by_tech: dict = {}
    for r in records:
        by_tech.setdefault(r["technician_id"], []).append(r)
    summary = []
    for t in techs:
        recs = by_tech.get(t["id"], [])
        summary.append({
            "technician_id": t["id"],
            "name": t.get("name", t["username"]),
            "present_days": len(recs),
            "records": recs,
        })
    return {"month": month, "total_present_records": len(records), "technicians": summary}


@api_router.get("/attendance/technician/{tech_id}")
async def attendance_technician(tech_id: str, month: Optional[str] = Query(None), master: dict = Depends(require_master)):
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    tech = await db.users.find_one({"id": tech_id, "role": "technician"}, {"_id": 0})
    if not tech:
        raise HTTPException(status_code=404, detail="Technician not found")
    records = await db.attendance.find(
        {"technician_id": tech_id, "date": {"$regex": f"^{month}"}}, {"_id": 0}
    ).sort("date", 1).to_list(100)
    return {
        "month": month,
        "technician_id": tech_id,
        "name": tech.get("name", tech["username"]),
        "present_days": len(records),
        "records": records,
    }


def _parse_amount(val) -> float:
    if not val:
        return 0.0
    s = "".join(ch for ch in str(val) if ch.isdigit() or ch == ".")
    try:
        return float(s) if s else 0.0
    except ValueError:
        return 0.0


@api_router.get("/reports/monthly")
async def monthly_report(month: Optional[str] = Query(None), master: dict = Depends(require_master)):
    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    techs = await db.users.find({"role": "technician"}, {"_id": 0}).sort("name", 1).to_list(1000)

    # attendance counts
    att = await db.attendance.find({"date": {"$regex": f"^{month}"}}, {"_id": 0}).to_list(3000)
    present_by_tech: dict = {}
    for r in att:
        present_by_tech[r["technician_id"]] = present_by_tech.get(r["technician_id"], 0) + 1

    # collections + completed jobs from assignments feedback in month
    assignments = await db.assignments.find({}, {"_id": 0}).to_list(3000)
    collected_by_tech: dict = {}
    jobs_by_tech: dict = {}
    for a in assignments:
        fb = a.get("feedback")
        if not fb:
            continue
        when = fb.get("completed_at") or fb.get("updated_at")
        if not when or str(when)[:7] != month:
            continue
        tid = a.get("assignee_id")
        collected_by_tech[tid] = collected_by_tech.get(tid, 0.0) + _parse_amount(fb.get("received_amount"))
        if fb.get("status") == "completed":
            jobs_by_tech[tid] = jobs_by_tech.get(tid, 0) + 1

    rows = []
    total_collected = 0.0
    total_present = 0
    total_jobs = 0
    for t in techs:
        tid = t["id"]
        collected = round(collected_by_tech.get(tid, 0.0), 2)
        present = present_by_tech.get(tid, 0)
        jobs = jobs_by_tech.get(tid, 0)
        total_collected += collected
        total_present += present
        total_jobs += jobs
        rows.append({
            "technician_id": tid,
            "name": t.get("name", t["username"]),
            "present_days": present,
            "jobs_completed": jobs,
            "collected": collected,
        })

    return {
        "month": month,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "totals": {
            "present_records": total_present,
            "jobs_completed": total_jobs,
            "collected": round(total_collected, 2),
        },
        "technicians": rows,
    }


def _build_attendance_xlsx(month: str, techs: list, records: list) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment

    wb = Workbook()
    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill("solid", fgColor="3B5546")

    by_tech: dict = {}
    for r in records:
        by_tech.setdefault(r["technician_id"], []).append(r)

    # Summary sheet
    ws = wb.active
    ws.title = "Summary"
    ws.append([f"Attendance Report — {month}"])
    ws["A1"].font = Font(bold=True, size=14)
    ws.append([])
    headers = ["Technician", "Present Days"]
    ws.append(headers)
    for c in range(1, len(headers) + 1):
        cell = ws.cell(row=3, column=c)
        cell.font = header_font
        cell.fill = header_fill
    for t in techs:
        recs = by_tech.get(t["id"], [])
        ws.append([t.get("name", t["username"]), len(recs)])
    ws.column_dimensions["A"].width = 28
    ws.column_dimensions["B"].width = 14

    # Details sheet
    wd = wb.create_sheet("Details")
    dheaders = ["Technician", "Date", "Time", "Site", "Latitude", "Longitude", "Address"]
    wd.append(dheaders)
    for c in range(1, len(dheaders) + 1):
        cell = wd.cell(row=1, column=c)
        cell.font = header_font
        cell.fill = header_fill
    ordered = sorted(records, key=lambda r: (r.get("technician_name", ""), r.get("date", "")))
    for r in ordered:
        ts = r.get("timestamp", "")
        try:
            time_str = datetime.fromisoformat(ts).strftime("%H:%M")
        except Exception:
            time_str = ""
        wd.append([
            r.get("technician_name", ""),
            r.get("date", ""),
            time_str,
            r.get("site_name") or "",
            r.get("latitude"),
            r.get("longitude"),
            r.get("address", ""),
        ])
    widths = [26, 12, 8, 18, 12, 12, 40]
    for i, w in enumerate(widths, start=1):
        wd.column_dimensions[chr(64 + i)].width = w

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


@api_router.get("/reports/attendance.xlsx")
async def export_attendance_xlsx(month: Optional[str] = Query(None), token: Optional[str] = Query(None),
                                 authorization: Optional[str] = Header(None)):
    # Support master auth via header (native fetch) or ?token= (web download link)
    user_id = None
    if authorization and authorization.lower().startswith("bearer "):
        user_id = decode_token_id(authorization.split(" ", 1)[1])
    elif token:
        user_id = decode_token_id(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    user = await db.users.find_one({"id": user_id})
    if not user or user.get("role") != "master":
        raise HTTPException(status_code=403, detail="Master access required")

    if not month:
        month = datetime.now(timezone.utc).strftime("%Y-%m")
    techs = await db.users.find({"role": "technician"}, {"_id": 0}).sort("name", 1).to_list(1000)
    records = await db.attendance.find({"date": {"$regex": f"^{month}"}}, {"_id": 0}).sort("timestamp", -1).to_list(5000)
    content = await run_in_threadpool(_build_attendance_xlsx, month, techs, records)
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="attendance-{month}.xlsx"'},
    )



# ---------------------------------------------------------------------------
# File upload / download
# ---------------------------------------------------------------------------
@api_router.post("/upload")
async def upload_file(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    data = await file.read()
    ext = (file.filename or "file.jpg").split(".")[-1].lower()
    if ext not in ("jpg", "jpeg", "png", "webp", "heic", "gif"):
        ext = "jpg"
    path = f"{APP_NAME}/uploads/{user['id']}/{uuid.uuid4()}.{ext}"
    content_type = file.content_type or "image/jpeg"
    try:
        result = await run_in_threadpool(put_object, path, data, content_type)
    except requests.HTTPError as e:
        code = e.response.status_code if e.response is not None else 500
        if code == 402:
            raise HTTPException(status_code=402, detail="Storage quota exceeded")
        raise HTTPException(status_code=502, detail="Upload failed")
    return {"path": result["path"]}


class Base64Upload(BaseModel):
    data: str
    ext: str = "png"


@api_router.post("/upload-base64")
async def upload_base64(body: Base64Upload, user: dict = Depends(get_current_user)):
    import base64 as _b64
    raw = body.data
    if "," in raw:
        raw = raw.split(",", 1)[1]
    try:
        content = _b64.b64decode(raw)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image data")
    ext = body.ext.lower() if body.ext.lower() in ("png", "jpg", "jpeg", "webp") else "png"
    path = f"{APP_NAME}/uploads/{user['id']}/{uuid.uuid4()}.{ext}"
    content_type = "image/png" if ext == "png" else "image/jpeg"
    try:
        result = await run_in_threadpool(put_object, path, content, content_type)
    except requests.HTTPError as e:
        code = e.response.status_code if e.response is not None else 500
        if code == 402:
            raise HTTPException(status_code=402, detail="Storage quota exceeded")
        raise HTTPException(status_code=502, detail="Upload failed")
    return {"path": result["path"]}


@api_router.get("/files/{path:path}")
async def download_file(path: str, token: Optional[str] = Query(None),
                        authorization: Optional[str] = Header(None)):
    # Auth via bearer header (native) or ?token= (web <img>)
    user_id = None
    if authorization and authorization.lower().startswith("bearer "):
        user_id = decode_token_id(authorization.split(" ", 1)[1])
    elif token:
        user_id = decode_token_id(token)
    if not user_id:
        raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        content, content_type = await run_in_threadpool(get_object, path)
    except Exception:
        raise HTTPException(status_code=404, detail="File not found")
    return Response(content=content, media_type=content_type,
                    headers={"Cache-Control": "public, max-age=86400"})


# ---------------------------------------------------------------------------
# Startup
# ---------------------------------------------------------------------------
@app.on_event("startup")
async def startup():
    # Seed master account idempotently
    username = os.environ["ADMIN_USERNAME"]
    existing = await db.users.find_one({"username": username})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "username": username,
            "name": os.environ.get("ADMIN_NAME", "Master Admin"),
            "hashed_password": hash_password(os.environ["ADMIN_PASSWORD"]),
            "role": "master",
            "is_active": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Seeded master account: %s", username)
    try:
        await run_in_threadpool(init_storage)
        logger.info("Object storage initialized")
    except Exception as e:
        logger.warning("Object storage init failed (will retry on demand): %s", e)


@app.on_event("shutdown")
async def shutdown():
    client.close()


app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
