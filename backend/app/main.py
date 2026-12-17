from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import close_mongo_connection, connect_to_mongo, get_db
from app.routes.auth import router as auth_router
from app.routes.questions import router as questions_router
from app.routes.assessments import router as assessments_router
from app.routes.attempts import router as attempts_router
from app.routes.talent import router as talent_router
from app.routes.interviews import router as interviews_router, ws_router as facecode_ws_router
from app.seed import seed_if_empty


@asynccontextmanager
async def lifespan(app: FastAPI):
    db = await connect_to_mongo()
    await seed_if_empty(db)
    yield
    await close_mongo_connection()


settings = get_settings()

app = FastAPI(
    title="EvalEarth API",
    description="Upgraded HackerEarth OA, FaceCode Live Interview & Proof-First AI Hiring Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(questions_router)
app.include_router(assessments_router)
app.include_router(attempts_router)
app.include_router(talent_router)
app.include_router(interviews_router)
app.include_router(facecode_ws_router)


@app.get("/api/health")
async def health():
    db = get_db()
    await db.command("ping")
    return {
        "status": "ok",
        "service": "evalearth-api",
        "collections": {
            "users": await db.users.count_documents({}),
            "candidate_profiles": await db.candidate_profiles.count_documents({}),
            "questions": await db.questions.count_documents({}),
            "assessments": await db.assessments.count_documents({}),
            "assessment_attempts": await db.assessment_attempts.count_documents({}),
            "interviews": await db.interviews.count_documents({}),
        },
    }
