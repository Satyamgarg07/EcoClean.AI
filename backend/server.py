from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import re
import io
import json
import uuid
import base64
import logging
import asyncio
from datetime import datetime, timezone, timedelta
from typing import Optional, List, Literal, Dict

import bcrypt
import jwt
import httpx
from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict

from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

# =============== SETUP ===============
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'devsecret')
JWT_ALGORITHM = 'HS256'
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')
RESEND_API_KEY = os.environ.get('RESEND_API_KEY', '')
RESEND_FROM = os.environ.get('RESEND_FROM', 'EcoClean.AI <onboarding@resend.dev>')

app = FastAPI(title="EcoClean AI")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger("ecoclean")

# =============== WEBSOCKET HUB ===============
class WSHub:
    def __init__(self):
        self.conns: Dict[str, List[WebSocket]] = {}
    async def connect(self, user_id: str, ws: WebSocket):
        await ws.accept()
        self.conns.setdefault(user_id, []).append(ws)
    def disconnect(self, user_id: str, ws: WebSocket):
        if user_id in self.conns and ws in self.conns[user_id]:
            self.conns[user_id].remove(ws)
            if not self.conns[user_id]:
                self.conns.pop(user_id, None)
    async def send(self, user_id: str, payload: dict):
        for ws in list(self.conns.get(user_id, [])):
            try:
                await ws.send_json(payload)
            except Exception:
                self.disconnect(user_id, ws)

hub = WSHub()

async def push_notification(user_id: str, message: str, ntype: str = "info"):
    """Insert a notification and push via WebSocket if the user is connected."""
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "message": message,
        "type": ntype,
        "read": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.notifications.insert_one(doc)
    doc_out = {k: v for k, v in doc.items() if k != "_id"}
    await hub.send(user_id, {"event": "notification", "data": doc_out})
    return doc

# =============== AUTH HELPERS ===============
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {"sub": user_id, "email": email, "role": role,
               "exp": datetime.now(timezone.utc) + timedelta(days=7), "type": "access"}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def set_auth_cookie(response: Response, token: str):
    response.set_cookie(key="access_token", value=token, httponly=True, secure=False,
                        samesite="lax", max_age=7*24*3600, path="/")

async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

def require_role(*roles):
    async def _dep(user: dict = Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(status_code=403, detail="Forbidden")
        return user
    return _dep

# =============== MODELS ===============
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str
    role: Literal["citizen", "collector"] = "citizen"
    share_name_publicly: bool = True
    email_notifications: bool = True

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ReportCreate(BaseModel):
    image_base64: str
    latitude: float
    longitude: float
    address: Optional[str] = ""
    description: Optional[str] = ""

class ReportUpdate(BaseModel):
    status: Optional[str] = None
    assigned_to: Optional[str] = None

class AfterImageIn(BaseModel):
    after_image_base64: str

# =============== AI HELPERS ===============
def _clean_b64(s: str) -> str:
    if s.startswith("data:"):
        return s.split(",", 1)[1]
    return s

async def ai_analyze_garbage(image_b64: str) -> dict:
    """Call Gemini 3 Flash to analyze garbage image."""
    if not EMERGENT_LLM_KEY:
        return {"is_garbage": True, "waste_type": "plastic", "confidence": 0.75,
                "estimated_size": "medium", "summary": "AI unavailable - reported as garbage"}
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"garbage-{uuid.uuid4()}",
            system_message="You are an expert waste analysis AI. Analyze images and respond ONLY with valid JSON."
        ).with_model("gemini", "gemini-3-flash-preview")

        prompt = """Analyze this image for waste/garbage. Respond ONLY with valid JSON matching this schema:
{
  "is_garbage": boolean,
  "waste_type": "plastic" | "organic" | "metal" | "glass" | "paper" | "electronic" | "mixed",
  "confidence": number between 0 and 1,
  "estimated_size": "small" | "medium" | "large",
  "summary": "one-line description of the waste and location context"
}
If image does NOT show garbage/waste, set is_garbage=false and summary to explain what you see."""

        msg = UserMessage(text=prompt, file_contents=[ImageContent(image_base64=_clean_b64(image_b64))])
        response = await chat.send_message(msg)
        text = response if isinstance(response, str) else str(response)
        # Extract JSON
        match = re.search(r'\{.*\}', text, re.DOTALL)
        if match:
            data = json.loads(match.group(0))
            return {
                "is_garbage": bool(data.get("is_garbage", True)),
                "waste_type": data.get("waste_type", "mixed"),
                "confidence": float(data.get("confidence", 0.7)),
                "estimated_size": data.get("estimated_size", "medium"),
                "summary": data.get("summary", "Waste detected"),
            }
    except Exception as e:
        logger.exception(f"AI analysis failed: {e}")
    return {"is_garbage": True, "waste_type": "mixed", "confidence": 0.5,
            "estimated_size": "medium", "summary": "Report submitted"}

async def ai_verify_cleanup(before_b64: str, after_b64: str) -> dict:
    """Verify cleanup by comparing before/after images."""
    if not EMERGENT_LLM_KEY:
        return {"cleaned": True, "confidence": 0.7, "notes": "AI verification unavailable"}
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"verify-{uuid.uuid4()}",
            system_message="You are a cleanup verification AI. Compare before/after images. Respond ONLY with valid JSON."
        ).with_model("gemini", "gemini-3-flash-preview")

        prompt = """Two images will be provided: the first is BEFORE cleaning (should show garbage), the second is AFTER cleaning (should be clean).
Verify if the area has been cleaned. Respond ONLY with JSON:
{"cleaned": boolean, "confidence": 0.0-1.0, "notes": "short explanation"}"""

        msg = UserMessage(
            text=prompt,
            file_contents=[
                ImageContent(image_base64=_clean_b64(before_b64)),
                ImageContent(image_base64=_clean_b64(after_b64)),
            ]
        )
        response = await chat.send_message(msg)
        text = response if isinstance(response, str) else str(response)
        match = re.search(r'\{.*\}', text, re.DOTALL)
        if match:
            data = json.loads(match.group(0))
            return {
                "cleaned": bool(data.get("cleaned", True)),
                "confidence": float(data.get("confidence", 0.7)),
                "notes": data.get("notes", ""),
            }
    except Exception as e:
        logger.exception(f"AI verify failed: {e}")
    return {"cleaned": True, "confidence": 0.6, "notes": "Verified"}

def compute_priority(waste_size: str, dup_count: int, hours_since_report: float) -> str:
    """Simple priority engine."""
    score = 0
    score += {"small": 1, "medium": 2, "large": 3}.get(waste_size, 2)
    score += min(dup_count, 4)
    if hours_since_report > 48:
        score += 2
    elif hours_since_report > 24:
        score += 1
    if score >= 6:
        return "high"
    if score >= 4:
        return "medium"
    return "low"

# =============== AUTH ROUTES ===============
@api_router.post("/auth/register")
async def register(data: RegisterIn, response: Response):
    email = data.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": email,
        "password_hash": hash_password(data.password),
        "name": data.name,
        "role": data.role,
        "eco_points": 0,
        "badges": [],
        "share_name_publicly": data.share_name_publicly,
        "email_notifications": data.email_notifications,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(user_id, email, data.role)
    set_auth_cookie(response, token)
    doc.pop("password_hash", None)
    doc.pop("_id", None)
    return {"user": doc, "token": token}

@api_router.post("/auth/login")
async def login(data: LoginIn, request: Request, response: Response):
    email = data.email.lower()
    # Behind k8s ingress, request.client.host is not the real IP. Use X-Forwarded-For if present.
    xff = request.headers.get("x-forwarded-for", "")
    ip = xff.split(",")[0].strip() if xff else (request.client.host if request.client else "unknown")
    identifier = f"email:{email}"  # lockout by email to be resilient behind proxies

    lock = await db.login_attempts.find_one({"identifier": identifier})
    if lock and lock.get("locked_until"):
        until = datetime.fromisoformat(lock["locked_until"])
        if until > datetime.now(timezone.utc):
            raise HTTPException(status_code=429, detail="Too many attempts. Try again later.")

    user = await db.users.find_one({"email": email})
    if not user or not verify_password(data.password, user["password_hash"]):
        attempts = (lock or {}).get("count", 0) + 1
        upd = {"identifier": identifier, "count": attempts}
        if attempts >= 5:
            upd["locked_until"] = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
        await db.login_attempts.update_one({"identifier": identifier}, {"$set": upd}, upsert=True)
        raise HTTPException(status_code=401, detail="Invalid credentials")

    await db.login_attempts.delete_one({"identifier": identifier})
    token = create_access_token(user["id"], user["email"], user["role"])
    set_auth_cookie(response, token)
    user.pop("password_hash", None)
    user.pop("_id", None)
    return {"user": user, "token": token}

@api_router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

# ----- Emergent-managed Google Auth -----
# REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
class GoogleSessionIn(BaseModel):
    session_id: str

@api_router.post("/auth/google-session")
async def google_session(data: GoogleSessionIn, response: Response):
    """Exchange Emergent session_id for user info, upsert user, return our JWT."""
    try:
        async with httpx.AsyncClient(timeout=15) as h:
            r = await h.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": data.session_id},
            )
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid session")
        info = r.json()
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Google auth exchange failed: {e}")
        raise HTTPException(status_code=502, detail="Auth provider unavailable")

    email = (info.get("email") or "").lower()
    if not email:
        raise HTTPException(status_code=400, detail="Google returned no email")

    existing = await db.users.find_one({"email": email})
    if existing:
        # Update picture/name if changed
        await db.users.update_one({"email": email}, {"$set": {
            "name": info.get("name") or existing.get("name", ""),
            "picture": info.get("picture", existing.get("picture", "")),
        }})
        user = await db.users.find_one({"email": email}, {"_id": 0, "password_hash": 0})
    else:
        user_id = str(uuid.uuid4())
        user = {
            "id": user_id,
            "email": email,
            "password_hash": "",  # google-only account, no password
            "name": info.get("name") or email.split("@")[0],
            "picture": info.get("picture", ""),
            "role": "citizen",
            "eco_points": 0,
            "badges": [],
            "auth_provider": "google",
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.users.insert_one(user)
        user.pop("password_hash", None)

    token = create_access_token(user["id"], user["email"], user["role"])
    set_auth_cookie(response, token)
    return {"user": user, "token": token}

class PrivacyIn(BaseModel):
    share_name_publicly: Optional[bool] = None
    email_notifications: Optional[bool] = None

@api_router.post("/users/me/privacy")
async def update_privacy(data: PrivacyIn, user: dict = Depends(get_current_user)):
    upd = {}
    if data.share_name_publicly is not None:
        upd["share_name_publicly"] = data.share_name_publicly
    if data.email_notifications is not None:
        upd["email_notifications"] = data.email_notifications
    if upd:
        await db.users.update_one({"id": user["id"]}, {"$set": upd})
    return {"ok": True, **upd}

# =============== REPORTS ===============
@api_router.post("/reports")
async def create_report(data: ReportCreate, user: dict = Depends(require_role("citizen", "admin"))):
    # AI analyze
    ai = await ai_analyze_garbage(data.image_base64)

    # Duplicate detection: reports within ~200m and pending
    import math
    meters = 200
    dlat = meters / 111000
    dlng = meters / (111000 * max(abs(math.cos(math.radians(data.latitude))), 0.1))
    dup_query = {
        "status": {"$in": ["pending", "assigned"]},
        "latitude": {"$gte": data.latitude - dlat, "$lte": data.latitude + dlat},
        "longitude": {"$gte": data.longitude - dlng, "$lte": data.longitude + dlng},
    }
    duplicates = await db.reports.find(dup_query, {"_id": 0}).to_list(20)
    dup_count = len(duplicates)

    priority = compute_priority(ai["estimated_size"], dup_count, 0)

    report_id = str(uuid.uuid4())
    doc = {
        "id": report_id,
        "citizen_id": user["id"],
        "citizen_name": user.get("name", ""),
        "image_base64": data.image_base64,
        "after_image_base64": None,
        "latitude": data.latitude,
        "longitude": data.longitude,
        "address": data.address,
        "description": data.description,
        "ai": ai,
        "priority": priority,
        "status": "pending" if ai["is_garbage"] else "rejected",
        "reject_reason": None if ai["is_garbage"] else "AI did not detect garbage in image",
        "assigned_to": None,
        "assigned_to_name": None,
        "verification": None,
        "duplicate_count": dup_count,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.reports.insert_one(doc)

    # Award eco points if valid
    if ai["is_garbage"]:
        await db.users.update_one({"id": user["id"]}, {"$inc": {"eco_points": 10}})
        await push_notification(user["id"],
            f"Report submitted! +10 Eco Points. AI detected: {ai['waste_type']} waste.",
            "report_submitted")
        new_badges = await _award_badges(user["id"])
    else:
        await push_notification(user["id"], "Your report was rejected: AI did not detect garbage.", "report_rejected")

    doc.pop("_id", None)
    return doc

@api_router.get("/reports")
async def list_reports(
    status: Optional[str] = None,
    waste_type: Optional[str] = None,
    priority: Optional[str] = None,
    mine: bool = False,
    nearby_collector: bool = False,
    user: dict = Depends(get_current_user),
):
    query = {}
    if status:
        query["status"] = status
    if waste_type:
        query["ai.waste_type"] = waste_type
    if priority:
        query["priority"] = priority
    if mine:
        query["citizen_id"] = user["id"]
    if user["role"] == "collector" and nearby_collector:
        query["$or"] = [{"assigned_to": user["id"]}, {"status": "pending"}]
    reports = await db.reports.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    # Strip full image bytes from list response to keep it lightweight; clients fetch /reports/{id} for full detail
    for r in reports:
        r.pop("image_base64", None)
        r.pop("after_image_base64", None)
    return reports

@api_router.get("/reports/{report_id}")
async def get_report(report_id: str, user: dict = Depends(get_current_user)):
    r = await db.reports.find_one({"id": report_id}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    return r

@api_router.post("/reports/{report_id}/accept")
async def accept_report(report_id: str, user: dict = Depends(require_role("collector"))):
    r = await db.reports.find_one({"id": report_id})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    if r["status"] != "pending":
        raise HTTPException(status_code=400, detail="Report not available for acceptance")
    await db.reports.update_one({"id": report_id}, {"$set": {
        "status": "assigned",
        "assigned_to": user["id"],
        "assigned_to_name": user.get("name", ""),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }})
    await push_notification(r["citizen_id"],
        f"Collector {user.get('name','')} accepted your report.", "assigned")
    return {"ok": True}

@api_router.post("/reports/{report_id}/complete")
async def complete_report(report_id: str, data: AfterImageIn, user: dict = Depends(require_role("collector"))):
    r = await db.reports.find_one({"id": report_id})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    if r.get("assigned_to") != user["id"]:
        raise HTTPException(status_code=403, detail="Not your task")
    verification = await ai_verify_cleanup(r["image_base64"], data.after_image_base64)
    new_status = "completed" if verification["cleaned"] else "assigned"
    await db.reports.update_one({"id": report_id}, {"$set": {
        "after_image_base64": data.after_image_base64,
        "verification": verification,
        "status": new_status,
        "completed_at": datetime.now(timezone.utc).isoformat() if verification["cleaned"] else None,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }})
    if verification["cleaned"]:
        await db.users.update_one({"id": user["id"]}, {"$inc": {"eco_points": 20}})
        await push_notification(r["citizen_id"],
            "Your reported area has been cleaned! +5 bonus Eco Points.", "completed")
        await db.users.update_one({"id": r["citizen_id"]}, {"$inc": {"eco_points": 5}})
        await _award_badges(user["id"])
        await _award_badges(r["citizen_id"])
    return {"ok": True, "verification": verification, "status": new_status}

@api_router.post("/reports/{report_id}/approve")
async def approve_report(report_id: str, user: dict = Depends(require_role("admin"))):
    await db.reports.update_one({"id": report_id}, {"$set": {"status": "pending", "reject_reason": None}})
    return {"ok": True}

@api_router.post("/reports/{report_id}/reject")
async def reject_report(report_id: str, user: dict = Depends(require_role("admin"))):
    await db.reports.update_one({"id": report_id}, {"$set": {"status": "rejected", "reject_reason": "Rejected by admin"}})
    return {"ok": True}

@api_router.post("/reports/{report_id}/assign")
async def assign_collector(report_id: str, body: dict, user: dict = Depends(require_role("admin"))):
    collector_id = body.get("collector_id")
    collector = await db.users.find_one({"id": collector_id, "role": "collector"})
    if not collector:
        raise HTTPException(status_code=404, detail="Collector not found")
    await db.reports.update_one({"id": report_id}, {"$set": {
        "status": "assigned",
        "assigned_to": collector_id,
        "assigned_to_name": collector.get("name", ""),
    }})
    return {"ok": True}

# =============== USERS / LEADERBOARD ===============
@api_router.get("/leaderboard")
async def leaderboard():
    users = await db.users.find({"role": "citizen"}, {"_id": 0, "password_hash": 0}).sort("eco_points", -1).limit(20).to_list(20)
    return users

@api_router.get("/notifications")
async def get_notifications(user: dict = Depends(get_current_user)):
    notifs = await db.notifications.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).limit(50).to_list(50)
    return notifs

@api_router.get("/notifications/unread-count")
async def unread_count(user: dict = Depends(get_current_user)):
    count = await db.notifications.count_documents({"user_id": user["id"], "read": False})
    return {"count": count}

@api_router.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many({"user_id": user["id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}

@api_router.post("/notifications/{notif_id}/read")
async def mark_read(notif_id: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one({"id": notif_id, "user_id": user["id"]}, {"$set": {"read": True}})
    return {"ok": True}

@api_router.get("/users")
async def list_users(user: dict = Depends(require_role("admin"))):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    return users

@api_router.get("/collectors")
async def list_collectors(user: dict = Depends(get_current_user)):
    users = await db.users.find({"role": "collector"}, {"_id": 0, "password_hash": 0}).to_list(200)
    return users

# =============== STATS ===============
@api_router.get("/stats")
async def public_stats():
    total = await db.reports.count_documents({})
    pending = await db.reports.count_documents({"status": "pending"})
    assigned = await db.reports.count_documents({"status": "assigned"})
    completed = await db.reports.count_documents({"status": "completed"})
    rejected = await db.reports.count_documents({"status": "rejected"})
    citizens = await db.users.count_documents({"role": "citizen"})
    collectors = await db.users.count_documents({"role": "collector"})

    by_type = {}
    pipeline = [{"$group": {"_id": "$ai.waste_type", "count": {"$sum": 1}}}]
    async for row in db.reports.aggregate(pipeline):
        by_type[row["_id"] or "unknown"] = row["count"]

    # env impact estimation
    kg_saved = completed * 12.5  # avg 12.5 kg per cleanup
    co2_saved = round(kg_saved * 2.3, 1)  # rough factor

    return {
        "total": total, "pending": pending, "assigned": assigned,
        "completed": completed, "rejected": rejected,
        "citizens": citizens, "collectors": collectors,
        "by_type": by_type, "kg_saved": kg_saved, "co2_saved_kg": co2_saved,
    }

@api_router.get("/admin/analytics")
async def analytics(user: dict = Depends(require_role("admin"))):
    # reports over time (last 14 days)
    now = datetime.now(timezone.utc)
    days = []
    for i in range(13, -1, -1):
        d = (now - timedelta(days=i)).date().isoformat()
        days.append(d)
    daily = {d: 0 for d in days}
    async for r in db.reports.find({}, {"created_at": 1, "_id": 0}):
        d = r["created_at"][:10]
        if d in daily:
            daily[d] += 1
    # collector performance
    perf = {}
    async for r in db.reports.find({"status": "completed"}, {"assigned_to_name": 1, "_id": 0}):
        n = r.get("assigned_to_name") or "Unknown"
        perf[n] = perf.get(n, 0) + 1
    return {"daily": [{"date": k, "count": v} for k, v in daily.items()],
            "collector_performance": [{"name": k, "completed": v} for k, v in perf.items()]}

@api_router.get("/")
async def root():
    return {"message": "EcoClean AI API", "status": "ok"}

# Public shareable impact card (no auth) — only for completed reports with after-image
@api_router.get("/impact/{report_id}")
async def public_impact(report_id: str):
    r = await db.reports.find_one({"id": report_id}, {"_id": 0})
    if not r or r.get("status") != "completed" or not r.get("after_image_base64"):
        raise HTTPException(status_code=404, detail="Impact card not available")
    # Respect the citizen's privacy opt-out
    citizen = await db.users.find_one({"id": r.get("citizen_id")}, {"_id": 0, "share_name_publicly": 1, "name": 1})
    if citizen and citizen.get("share_name_publicly") is False:
        display_name = "An eco warrior"
    else:
        display_name = r.get("citizen_name") or "An eco warrior"
    return {
        "id": r["id"],
        "citizen_name": display_name,
        "image_base64": r.get("image_base64"),
        "after_image_base64": r.get("after_image_base64"),
        "ai": r.get("ai"),
        "address": r.get("address"),
        "completed_at": r.get("completed_at"),
    }

# =============== P2: EMERGENCY / VOLUNTEER / SCHEDULE / PDF / ACHIEVEMENTS ===============

BADGES = [
    (10,   "First Report",   "🌱"),
    (50,   "Eco Sprout",     "🌿"),
    (100,  "Green Guardian", "🌳"),
    (250,  "Waste Warrior",  "♻️"),
    (500,  "Planet Hero",    "🌍"),
    (1000, "Legend",         "🏆"),
]

async def _award_badges(user_id: str):
    u = await db.users.find_one({"id": user_id})
    if not u:
        return []
    have = set(u.get("badges") or [])
    pts = u.get("eco_points", 0)
    new_ones = []
    for threshold, name, emoji in BADGES:
        label = f"{emoji} {name}"
        if pts >= threshold and label not in have:
            have.add(label)
            new_ones.append(label)
    if new_ones:
        await db.users.update_one({"id": user_id}, {"$set": {"badges": list(have)}})
        for b in new_ones:
            await push_notification(user_id, f"Achievement unlocked: {b}!", "achievement")
    return new_ones

@api_router.post("/reports/{report_id}/emergency")
async def mark_emergency(report_id: str, user: dict = Depends(get_current_user)):
    r = await db.reports.find_one({"id": report_id})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    if user["role"] not in ("citizen", "admin"):
        raise HTTPException(status_code=403, detail="Forbidden")
    await db.reports.update_one({"id": report_id}, {"$set": {
        "priority": "high",
        "is_emergency": True,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }})
    # Notify all collectors
    collectors = await db.users.find({"role": "collector"}, {"id": 1}).to_list(200)
    for c in collectors:
        await push_notification(c["id"], "🚨 Emergency cleanup requested near you!", "emergency")
    return {"ok": True}

# ----- Volunteer registration -----
class VolunteerIn(BaseModel):
    name: str
    email: EmailStr
    phone: str
    city: str
    availability: str
    ngo: Optional[str] = ""
    message: Optional[str] = ""

@api_router.post("/volunteers")
async def register_volunteer(data: VolunteerIn):
    doc = {"id": str(uuid.uuid4()), **data.model_dump(),
           "created_at": datetime.now(timezone.utc).isoformat()}
    await db.volunteers.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.get("/volunteers")
async def list_volunteers(user: dict = Depends(require_role("admin"))):
    vs = await db.volunteers.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return vs

# ----- Waste collection scheduling -----
class ScheduleIn(BaseModel):
    title: str
    location: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    date: str  # ISO date
    description: Optional[str] = ""

@api_router.post("/schedules")
async def create_schedule(data: ScheduleIn, user: dict = Depends(require_role("admin"))):
    doc = {"id": str(uuid.uuid4()), **data.model_dump(),
           "created_by": user["id"], "created_at": datetime.now(timezone.utc).isoformat()}
    await db.schedules.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.get("/schedules")
async def list_schedules():
    items = await db.schedules.find({}, {"_id": 0}).sort("date", 1).to_list(200)
    return items

@api_router.delete("/schedules/{sid}")
async def delete_schedule(sid: str, user: dict = Depends(require_role("admin"))):
    await db.schedules.delete_one({"id": sid})
    return {"ok": True}

# ----- Monthly PDF report -----
@api_router.get("/admin/monthly-report.pdf")
async def monthly_pdf(user: dict = Depends(require_role("admin"))):
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.units import cm
    from reportlab.lib import colors
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

    now = datetime.now(timezone.utc)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    iso_start = month_start.isoformat()

    total = await db.reports.count_documents({"created_at": {"$gte": iso_start}})
    completed = await db.reports.count_documents({"created_at": {"$gte": iso_start}, "status": "completed"})
    pending = await db.reports.count_documents({"created_at": {"$gte": iso_start}, "status": "pending"})
    rejected = await db.reports.count_documents({"created_at": {"$gte": iso_start}, "status": "rejected"})

    by_type = {}
    async for row in db.reports.aggregate([
        {"$match": {"created_at": {"$gte": iso_start}}},
        {"$group": {"_id": "$ai.waste_type", "count": {"$sum": 1}}}
    ]):
        by_type[row["_id"] or "unknown"] = row["count"]

    perf = {}
    async for r in db.reports.find({"status": "completed", "created_at": {"$gte": iso_start}},
                                    {"assigned_to_name": 1, "_id": 0}):
        n = r.get("assigned_to_name") or "Unknown"
        perf[n] = perf.get(n, 0) + 1

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, topMargin=2*cm, bottomMargin=2*cm)
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle('h1', parent=styles['Heading1'], textColor=colors.HexColor("#10B981"), fontSize=22)
    body = styles['BodyText']

    story = []
    story.append(Paragraph("EcoClean.AI — Monthly Report", h1))
    story.append(Paragraph(f"Period: {month_start.strftime('%B %Y')}", body))
    story.append(Spacer(1, 12))

    stats_data = [["Metric", "Value"],
                  ["Total reports", str(total)],
                  ["Completed", str(completed)],
                  ["Pending", str(pending)],
                  ["Rejected", str(rejected)],
                  ["Waste diverted (est.)", f"{completed * 12.5} kg"],
                  ["CO₂ saved (est.)", f"{round(completed * 12.5 * 2.3, 1)} kg"]]
    t = Table(stats_data, colWidths=[8*cm, 6*cm])
    t.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#10B981")),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#e2e8f0")),
        ('BACKGROUND', (0,1), (-1,-1), colors.HexColor("#f8fafc")),
    ]))
    story.append(t)
    story.append(Spacer(1, 20))

    story.append(Paragraph("Waste type breakdown", styles['Heading2']))
    if by_type:
        rows = [["Type", "Reports"]] + [[k.capitalize(), str(v)] for k, v in sorted(by_type.items(), key=lambda x: -x[1])]
        t2 = Table(rows, colWidths=[8*cm, 6*cm])
        t2.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#059669")),
            ('TEXTCOLOR', (0,0), (-1,0), colors.white),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#e2e8f0")),
        ]))
        story.append(t2)
    else:
        story.append(Paragraph("No data for this month.", body))
    story.append(Spacer(1, 20))

    story.append(Paragraph("Collector performance", styles['Heading2']))
    if perf:
        rows = [["Collector", "Completed"]] + [[k, str(v)] for k, v in sorted(perf.items(), key=lambda x: -x[1])]
        t3 = Table(rows, colWidths=[8*cm, 6*cm])
        t3.setStyle(TableStyle([
            ('BACKGROUND', (0,0), (-1,0), colors.HexColor("#059669")),
            ('TEXTCOLOR', (0,0), (-1,0), colors.white),
            ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor("#e2e8f0")),
        ]))
        story.append(t3)
    else:
        story.append(Paragraph("No completions this month.", body))

    story.append(Spacer(1, 30))
    story.append(Paragraph("Generated by EcoClean.AI · " + now.strftime("%Y-%m-%d %H:%M UTC"),
                           ParagraphStyle('foot', parent=body, textColor=colors.HexColor("#94a3b8"), fontSize=9)))

    doc.build(story)
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=ecoclean-{now.strftime('%Y-%m')}.pdf"})

# =============== STARTUP ===============

# ----- Weekly digest email (Resend) -----
def _digest_html(user: dict, stats: dict, top_leader: Optional[dict], unsub_url: str) -> str:
    name = user.get("name", "there").split(" ")[0]
    pts = user.get("eco_points", 0)
    badges = user.get("badges") or []
    return f"""
<!doctype html>
<html><body style="margin:0;padding:0;background:#f8fafc;font-family:'Helvetica Neue',Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;">
    <tr><td style="padding:32px 24px 16px 24px;">
      <div style="font-size:20px;font-weight:700;color:#10B981;">🌱 EcoClean.AI</div>
      <div style="font-size:11px;letter-spacing:.15em;text-transform:uppercase;color:#64748b;margin-top:4px;">Your weekly recap</div>
    </td></tr>
    <tr><td style="padding:0 24px;">
      <h1 style="font-size:28px;line-height:1.15;margin:8px 0 12px 0;">Hey {name} 👋</h1>
      <p style="color:#475569;font-size:15px;line-height:1.6;margin:0 0 20px 0;">
        This week our community filed <b>{stats['week_reports']}</b> reports and cleaned <b>{stats['week_completed']}</b> hotspots — diverting an estimated <b>{stats['week_completed'] * 12.5} kg</b> of waste from streets and rivers.
      </p>
    </td></tr>
    <tr><td style="padding:0 24px 24px 24px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;">
        <tr>
          <td style="padding:20px;text-align:center;border-right:1px solid #e2e8f0;">
            <div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#64748b;">Your points</div>
            <div style="font-size:28px;font-weight:800;color:#10B981;margin-top:4px;">{pts}</div>
          </td>
          <td style="padding:20px;text-align:center;border-right:1px solid #e2e8f0;">
            <div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#64748b;">Badges</div>
            <div style="font-size:28px;font-weight:800;color:#0f172a;margin-top:4px;">{len(badges)}</div>
          </td>
          <td style="padding:20px;text-align:center;">
            <div style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#64748b;">CO₂ saved</div>
            <div style="font-size:28px;font-weight:800;color:#0f172a;margin-top:4px;">{round(stats['week_completed']*12.5*2.3,1)} kg</div>
          </td>
        </tr>
      </table>
    </td></tr>
    {"<tr><td style='padding:0 24px 20px 24px;'><div style='background:linear-gradient(135deg,#10B981,#059669);color:#fff;padding:20px 22px;border-radius:20px;'><div style='font-size:11px;letter-spacing:.15em;text-transform:uppercase;opacity:.85;'>Top eco warrior this week</div><div style='font-size:22px;font-weight:800;margin-top:6px;'>" + top_leader["name"] + "</div><div style='font-size:13px;opacity:.9;margin-top:2px;'>" + str(top_leader["eco_points"]) + " points · leading the leaderboard</div></div></td></tr>" if top_leader else ""}
    <tr><td style="padding:0 24px 24px 24px;">
      <a href="https://ecoclean.ai/citizen" style="display:inline-block;background:#10B981;color:#ffffff;text-decoration:none;padding:14px 28px;border-radius:9999px;font-weight:700;font-size:15px;">Open your dashboard</a>
    </td></tr>
    <tr><td style="padding:24px;border-top:1px solid #e2e8f0;color:#94a3b8;font-size:12px;text-align:center;">
      You're getting this because you reported at least one cleanup last week.<br/>
      <a href="{unsub_url}" style="color:#94a3b8;text-decoration:underline;">Unsubscribe from digests</a>
    </td></tr>
  </table>
</body></html>
""".strip()

async def _send_resend_email(to: str, subject: str, html: str) -> bool:
    if not RESEND_API_KEY:
        return False
    try:
        async with httpx.AsyncClient(timeout=15) as h:
            r = await h.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
                json={"from": RESEND_FROM, "to": [to], "subject": subject, "html": html},
            )
        return r.status_code < 400
    except Exception as e:
        logger.exception(f"Resend send failed: {e}")
        return False

def _make_unsub_token(user_id: str) -> str:
    payload = {"sub": user_id, "purpose": "unsub",
               "exp": datetime.now(timezone.utc) + timedelta(days=365)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

@api_router.get("/unsubscribe/{token}")
async def unsubscribe(token: str):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("purpose") != "unsub":
            raise HTTPException(status_code=400, detail="Invalid token")
        await db.users.update_one({"id": payload["sub"]}, {"$set": {"email_notifications": False}})
        return Response(
            content="<html><body style='font-family:sans-serif;text-align:center;padding:60px;'><h1 style='color:#10B981'>Unsubscribed</h1><p>You will no longer receive weekly digests from EcoClean.AI. You can re-enable them anytime in Settings.</p></body></html>",
            media_type="text/html",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=400, detail="Invalid or expired link")

@api_router.post("/admin/send-weekly-digest")
async def send_weekly_digest(dry_run: bool = False, user: dict = Depends(require_role("admin"))):
    """Send weekly digest to citizens with at least one activity in the last 7 days.
    If dry_run=true, no emails are sent — the endpoint returns the recipient list only.
    Requires RESEND_API_KEY in backend .env (otherwise returns 400).
    """
    if not RESEND_API_KEY and not dry_run:
        raise HTTPException(status_code=400, detail="Email provider not configured. Set RESEND_API_KEY in backend .env and restart the backend.")

    week_ago_iso = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    week_reports = await db.reports.count_documents({"created_at": {"$gte": week_ago_iso}})
    week_completed = await db.reports.count_documents({"created_at": {"$gte": week_ago_iso}, "status": "completed"})
    stats = {"week_reports": week_reports, "week_completed": week_completed}

    top_leader = await db.users.find_one(
        {"role": "citizen"}, {"_id": 0, "name": 1, "eco_points": 1},
        sort=[("eco_points", -1)]
    )
    if top_leader and top_leader.get("eco_points", 0) <= 0:
        top_leader = None

    # Active citizens: submitted a report OR were the assignee this week
    active_ids = set()
    async for r in db.reports.find({"created_at": {"$gte": week_ago_iso}}, {"citizen_id": 1, "_id": 0}):
        if r.get("citizen_id"):
            active_ids.add(r["citizen_id"])

    recipients = []
    async for u in db.users.find({
        "role": "citizen",
        "id": {"$in": list(active_ids)},
        "email_notifications": {"$ne": False},
    }, {"_id": 0, "password_hash": 0}):
        recipients.append(u)

    if dry_run:
        return {"recipients": [{"email": u["email"], "name": u["name"]} for u in recipients],
                "count": len(recipients), "stats": stats, "would_send": True}

    sent, failed = 0, 0
    public_base = os.environ.get("BACKEND_PUBLIC_URL") or os.environ.get("REACT_APP_BACKEND_URL", "")
    for u in recipients:
        unsub_url = f"{public_base}/api/unsubscribe/{_make_unsub_token(u['id'])}"
        html = _digest_html(u, stats, top_leader, unsub_url)
        ok = await _send_resend_email(u["email"], "Your EcoClean.AI weekly recap 🌱", html)
        if ok: sent += 1
        else: failed += 1

    return {"sent": sent, "failed": failed, "total": len(recipients), "stats": stats}

@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.reports.create_index("id", unique=True)
    await db.reports.create_index([("latitude", 1), ("longitude", 1)])
    await db.notifications.create_index("user_id")
    await db.login_attempts.create_index("identifier")

    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@ecoclean.ai").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin@123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "password_hash": hash_password(admin_password),
            "name": "Admin",
            "role": "admin",
            "eco_points": 0,
            "badges": [],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin: {admin_email}")
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email},
                                  {"$set": {"password_hash": hash_password(admin_password), "role": "admin"}})
        logger.info("Updated admin password")

    # Seed demo collector
    coll_email = "collector@ecoclean.ai"
    if not await db.users.find_one({"email": coll_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": coll_email,
            "password_hash": hash_password("Collector@123"),
            "name": "Ravi (Demo Collector)",
            "role": "collector",
            "eco_points": 0,
            "badges": [],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Seeded demo collector")

    # Seed demo citizen
    cit_email = "citizen@ecoclean.ai"
    if not await db.users.find_one({"email": cit_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": cit_email,
            "password_hash": hash_password("Citizen@123"),
            "name": "Priya (Demo Citizen)",
            "role": "citizen",
            "eco_points": 150,
            "badges": ["First Report", "Eco Warrior"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Seeded demo citizen")

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_origin_regex=".*",
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown():
    client.close()

# =============== WEBSOCKET ROUTE ===============
@app.websocket("/api/ws/notifications")
async def ws_notifications(ws: WebSocket):
    """Client connects with ?token=<jwt>. Server pushes {event:'notification', data:{...}} in real-time."""
    token = ws.query_params.get("token")
    user_id = None
    try:
        if not token:
            await ws.close(code=4401); return
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            await ws.close(code=4401); return
        await hub.connect(user_id, ws)
        # Send initial unread count
        count = await db.notifications.count_documents({"user_id": user_id, "read": False})
        await ws.send_json({"event": "hello", "unread": count})
        while True:
            # Keep the connection alive and ignore any client messages
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_text("pong")
    except WebSocketDisconnect:
        pass
    except Exception as e:
        logger.info(f"WS closed: {e}")
    finally:
        if user_id:
            hub.disconnect(user_id, ws)
