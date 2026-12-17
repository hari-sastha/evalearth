# EvalEarth — HackerEarth OA, FaceCode & Proof-First AI Hiring Platform

**EvalEarth** is a full-stack technical hiring platform combining the classic **HackerEarth Assessments & FaceCode Live Interview** workflow with a **Proof-First, Zero-Ghosting AI Hiring** layer.

---

## Core Modules & Capabilities

1. **HackerEarth Recruiter Console (`/recruiter`)**
   - Fixed `240px` navy sidebar (`#2C3454`) with **Assessments**, **Question Library**, **FaceCode Interviews**, **Verified Talent Pool**, and **Company SLA & Analytics**.
   - **Test Builder:** Create `Classic Proctored OA` or `AI-Native Work Sandbox` tests with mandatory transparent salary ranges, first 90-day problem statements, proctoring toggles, and question library selection.
   - **Proof & Telemetry Inspector:** Inspect candidate code submissions, Surprise Complexity Question evaluations, AI Copilot prompt/verification discipline, and proctoring timelines.
   - **Reciprocal Shortlisting:** Top-10 pre-verified candidates ranked by Composite Proof Score (GitHub Audit + OA + AI Collab + Skill Match).
   - **Zero-Ghosting 120h SLA Engine:** Tracks live 5-day recruiter decision countdowns and dynamically updates public Company Responsiveness Score (%).

2. **Candidate Hub & Distraction-Free OA Workspace (`/candidate`, `/candidate/test/[assessmentId]`)**
   - **Anti-Spam 5-Pitch Weekly Cap:** Candidates can pitch at most 5 roles per rolling 7-day window.
   - **Pre-Test System & Identity Check:** Browser, camera (`getUserMedia` with simulated fallback), and optional ID snapshot verification.
   - **Coding / SQL / MCQ / Subjective IDE:** Monaco Editor (`#1E222D` dark or light), Python/Node.js real subprocess runner, in-memory SQLite runner for SQL challenges, Custom Input console, collapsible Question Palette, and optional **AI Copilot** 3rd pane (`ai_sandbox` mode).
   - **Proctoring & Surprise Question:** Full-screen lock, tab-switch warning banner & auto-submit, clipboard guard, floating webcam thumbnail, and an end-of-test tailored **Surprise Complexity Question**.

3. **FaceCode Live Technical Interview Room (`/facecode/[roomCode]`)**
   - **Meeting Mode / Interview Mode** segmented switch synced in real time via FastAPI WebSockets (`/ws/facecode/{room_code}`).
   - **Collaborative Monaco IDE + Live Compile & Run** broadcasting results to all participants.
   - **Collaborative Diagram Board:** Shared SVG whiteboard for boxes, database cylinders, arrows, text labels, and freehand architecture sketches.
   - **Question Library Push Drawer:** Push new questions mid-interview with instant toast notifications.
   - **Dual Chat Isolation:** Public Candidate Chat + Private Interviewer-Only Panel Chat (strictly blocked from candidate sockets).
   - **4-Pillar Rubric & AI Summary:** Score Code Quality, Communication, Problem Decomposition, and Debugging (1–5 stars), then compile an AI Post-Interview Summary.

4. **Public Shareable Verified Portfolio (`/u/[username]`)**
   - Displays Composite Proof Score, Recharts **SkillsGraph Radar**, **GitHub Proof-of-Work Audit** (forks filtered, language depth, CI/test signals), and verified OA/Sandbox badges.

---

## Tech Stack

- **Frontend:** Next.js 14 (App Router, TypeScript), Tailwind CSS, Lucide Icons, `@monaco-editor/react`, Recharts
- **Backend:** Python 3.10+/3.11+, FastAPI, WebSockets, Pydantic v2, Uvicorn
- **Database:** MongoDB (`motor` async driver; works with MongoDB Compass `mongodb://localhost:27017/evalearth` or MongoDB Atlas via `MONGODB_URI`)
- **AI / LLM:** Google **Gemini API** (`GEMINI_API_KEY`, default `gemini-3.1-flash-lite`) or local **Ollama** (`http://localhost:11434`, e.g. `qwen2.5-coder:7b`) with an automatic deterministic **Heuristic Fallback Engine** when offline.

---

## Local Setup & Run Instructions

### Prerequisites
- **MongoDB** running locally (`mongodb://localhost:27017/evalearth`) or a MongoDB Atlas URI
- **Python 3.10+** (3.11+ recommended)
- **Node.js 18+ / 20+** and `npm`
- *(Optional)* **Ollama** running locally on port `11434` (`ollama pull qwen2.5-coder:7b`)

---

### 1. Start MongoDB (if not already running as a service)

- **macOS (Homebrew):**
  ```bash
  brew services start mongodb-community
  ```
- **Linux (systemd):**
  ```bash
  sudo systemctl start mongod
  ```
- **Windows (PowerShell):**
  ```powershell
  # Either start the MongoDB Windows Service, or run mongod against a local data folder:
  mkdir .mongo-data -Force
  & "C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe" --dbpath "$PWD\.mongo-data" --port 27017 --bind_ip 127.0.0.1,::1
  ```
  You can inspect all 6 auto-seeded collections (`users`, `candidate_profiles`, `questions`, `assessments`, `assessment_attempts`, `interviews`) in **MongoDB Compass** using `mongodb://localhost:27017/evalearth`.

---

### 2. Backend Setup (`FastAPI`)

Copy `backend/.env.example` to `backend/.env` (already included for local dev) and adjust `MONGODB_URI`, `OLLAMA_MODEL`, or `GITHUB_TOKEN` if desired.

- **Linux / macOS:**
  ```bash
  cd backend
  python3 -m venv .venv
  source .venv/bin/activate
  pip install -r requirements.txt
  uvicorn app.main:app --reload --port 8000
  ```
- **Windows (PowerShell):**
  ```powershell
  cd backend
  python -m venv .venv
  .\.venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  uvicorn app.main:app --reload --port 8000
  ```

The backend auto-seeds the database on first boot and serves API docs at `http://localhost:8000/docs`.

---

### 3. Frontend Setup (`Next.js`)

- **Linux / macOS / Windows:**
  ```bash
  cd frontend
  npm install --legacy-peer-deps
  npm run dev
  ```
Open `http://localhost:3000` in your browser.

---

### 4. Seeded One-Click Demo Accounts (`/login`)

| Role | Name | Email | Password |
| :--- | :--- | :--- | :--- |
| **Recruiter** | Priya Nair (NexaScale AI) | `recruiter@evalearth.dev` | `DemoPassword123!` |
| **Interviewer** | Arjun Mehta (FaceCode Panel) | `panel@evalearth.dev` | `DemoPassword123!` |
| **Candidate** | Aarav Sharma (`/u/aarav-dev`) | `candidate@evalearth.dev` | `DemoPassword123!` |

Seeded live FaceCode rooms ready to test immediately: `FC-8492-NEXA` and `FC-3107-MLAI`.

---

## Verification Tests

Run backend integration tests against local MongoDB:
```bash
cd backend
# Windows: $env:PYTHONPATH="."; .\.venv\Scripts\python.exe tests/test_phase2.py
# Linux/macOS: PYTHONPATH=. python tests/test_phase2.py
# Phase 4 WebSocket & FaceCode tests:
# Windows: $env:PYTHONPATH="."; .\.venv\Scripts\python.exe tests/test_phase4.py
# Linux/macOS: PYTHONPATH=. python tests/test_phase4.py
```

Build frontend for production:
```bash
cd frontend
npm run build
```


---

## Deploying from GitHub (MongoDB Atlas + Render + Vercel)

1. **Database — MongoDB Atlas (Free Tier)**
   - Create an M0 cluster on MongoDB Atlas, allow network access (`0.0.0.0/0` for cloud hosts), and copy your `mongodb+srv://...` connection string.

2. **Backend — Render / Railway (`backend/`)**
   - Connect `https://github.com/hari-sastha/evalearth` in Render (`New +` -> `Blueprint` using `render.yaml`, or `Web Service` with Root Directory `backend`).
   - Build command: `pip install -r requirements.txt`
   - Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Environment variables:
     - `MONGODB_URI`: your MongoDB Atlas URI
     - `MONGODB_DB`: `evalearth`
     - `JWT_SECRET`: a strong random secret
     - `GEMINI_API_KEY`: your Google Gemini API key (powers AI Copilot, Surprise Question grading, and FaceCode summaries in production)
     - `GEMINI_MODEL`: `gemini-3.1-flash-lite`
     - `CORS_ORIGINS`: your Vercel frontend URL (e.g. `https://evalearth.vercel.app`)

3. **Frontend — Vercel (`frontend/`)**
   - Import the GitHub repo in Vercel with **Root Directory** set to `frontend`.
   - Install Command: `npm install --legacy-peer-deps`
   - Environment variables:
     - `NEXT_PUBLIC_API_URL`: `https://<your-backend-domain>`
     - `NEXT_PUBLIC_WS_URL`: `wss://<your-backend-domain>`
