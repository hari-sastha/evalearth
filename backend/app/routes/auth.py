import re
from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import create_access_token, get_current_user, hash_password, to_public_user, verify_password
from app.db import get_db
from app.models import (
    CandidateProfileModel,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
    UserModel,
    UserPublic,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _slugify_username(name: str) -> str:
    base = re.sub(r"[^a-z0-9-]+", "-", name.lower().strip()).strip("-")
    return base or f"user-{str(ObjectId())[-6:]}"


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest) -> TokenResponse:
    db = get_db()
    user_doc = await db.users.find_one({"email": body.email.strip().lower()})
    if not user_doc or not verify_password(body.password, user_doc["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    token = create_access_token(
        user_id=str(user_doc["_id"]),
        role=user_doc["role"],
        email=user_doc["email"],
    )
    return TokenResponse(access_token=token, user=to_public_user(user_doc))


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest) -> TokenResponse:
    db = get_db()
    email = body.email.strip().lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    username = _slugify_username(body.username or body.name)
    if await db.users.find_one({"username": username}):
        username = f"{username}-{str(ObjectId())[-4:]}"

    user_id = f"usr_{ObjectId()}"
    initials = "".join([part[0].upper() for part in body.name.split()[:2]]) or "EE"
    user_doc = UserModel(
        id=user_id,
        email=email,
        password_hash=hash_password(body.password),
        role=body.role,
        name=body.name.strip(),
        username=username,
        company_name=body.company_name.strip() if body.company_name else None,
        avatar_initials=initials,
        created_at=datetime.now(timezone.utc),
    ).model_dump(by_alias=True)

    await db.users.insert_one(user_doc)

    if body.role == "candidate":
        profile_doc = CandidateProfileModel(
            id=f"prof_{ObjectId()}",
            user_id=user_id,
            github_username="",
            headline="Software Engineer",
        ).model_dump(by_alias=True)
        await db.candidate_profiles.insert_one(profile_doc)

    token = create_access_token(user_id=user_id, role=body.role, email=email)
    return TokenResponse(access_token=token, user=to_public_user(user_doc))


@router.get("/me", response_model=UserPublic)
async def get_me(current_user: UserPublic = Depends(get_current_user)) -> UserPublic:
    return current_user


@router.get("/demo-accounts")
async def get_demo_accounts():
    """Return seeded demo credentials for one-click login UI."""
    return {
        "accounts": [
            {
                "role": "recruiter",
                "label": "Recruiter Console",
                "name": "Priya Nair",
                "company": "NexaScale AI",
                "email": "recruiter@evalearth.dev",
                "password": "DemoPassword123!",
            },
            {
                "role": "interviewer",
                "label": "FaceCode Panel",
                "name": "Arjun Mehta",
                "company": "NexaScale AI",
                "email": "panel@evalearth.dev",
                "password": "DemoPassword123!",
            },
            {
                "role": "candidate",
                "label": "Candidate Workspace",
                "name": "Aarav Sharma",
                "company": "Verified Builder",
                "email": "candidate@evalearth.dev",
                "password": "DemoPassword123!",
            },
        ]
    }
