from typing import Optional
from urllib.parse import urlparse
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING

from app.config import get_settings

_client: Optional[AsyncIOMotorClient] = None
_db: Optional[AsyncIOMotorDatabase] = None


async def connect_to_mongo() -> AsyncIOMotorDatabase:
    """Initialize global Motor client and ensure MongoDB indexes."""
    global _client, _db
    settings = get_settings()
    clean_uri = settings.mongodb_uri.strip().strip('"').strip("'")
    parsed = urlparse(clean_uri)
    try:
        _client = AsyncIOMotorClient(clean_uri, serverSelectionTimeoutMS=8000)
        _db = _client[settings.mongodb_db]
        await _client.admin.command("ping")
    except Exception as exc:
        print(
            f"[EvalEarth DB] Connection failed for host={parsed.hostname!r}, "
            f"user={parsed.username!r}, db={settings.mongodb_db!r}: {exc}"
        )
        raise
    await ensure_indexes(_db)
    return _db


async def close_mongo_connection() -> None:
    """Close Motor client on shutdown."""
    global _client, _db
    if _client is not None:
        _client.close()
        _client = None
        _db = None


def get_db() -> AsyncIOMotorDatabase:
    """Return initialized MongoDB database instance."""
    if _db is None:
        raise RuntimeError("MongoDB connection is not initialized.")
    return _db


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    """Create indexes across all 6 core collections."""
    await db.users.create_index([("email", ASCENDING)], unique=True)
    await db.users.create_index([("username", ASCENDING)], unique=True)

    await db.candidate_profiles.create_index([("user_id", ASCENDING)], unique=True)
    await db.candidate_profiles.create_index([("composite_proof_score", DESCENDING)])

    await db.questions.create_index([("slug", ASCENDING)], unique=True)
    await db.questions.create_index([("type", ASCENDING), ("difficulty", ASCENDING)])

    await db.assessments.create_index([("recruiter_id", ASCENDING)])
    await db.assessments.create_index([("mode", ASCENDING)])

    await db.assessment_attempts.create_index([("assessment_id", ASCENDING), ("candidate_id", ASCENDING)])
    await db.assessment_attempts.create_index([("sla_deadline", ASCENDING)])

    await db.interviews.create_index([("room_code", ASCENDING)], unique=True)
    await db.interviews.create_index([("candidate_id", ASCENDING)])
