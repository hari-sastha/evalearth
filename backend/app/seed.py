from datetime import datetime, timedelta, timezone
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.auth import hash_password


async def seed_if_empty(db: AsyncIOMotorDatabase) -> dict:
    """Populate MongoDB with realistic EvalEarth seed data when collections are empty."""
    user_count = await db.users.count_documents({})
    if user_count > 0:
        return {"seeded": False, "reason": "Database already populated"}

    now = datetime.now(timezone.utc)
    demo_pw = hash_password("DemoPassword123!")

    # ------------------------------------------------------------------
    # 1. Users (1 Recruiter, 1 Interviewer, 6 Verified Candidates)
    # ------------------------------------------------------------------
    users = [
        {
            "_id": "usr_recruiter_1",
            "email": "recruiter@evalearth.dev",
            "password_hash": demo_pw,
            "role": "recruiter",
            "name": "Priya Nair",
            "username": "priya-nair",
            "company_name": "NexaScale AI",
            "avatar_initials": "PN",
            "created_at": now - timedelta(days=45),
        },
        {
            "_id": "usr_interviewer_1",
            "email": "panel@evalearth.dev",
            "password_hash": demo_pw,
            "role": "interviewer",
            "name": "Arjun Mehta",
            "username": "arjun-mehta",
            "company_name": "NexaScale AI",
            "avatar_initials": "AM",
            "created_at": now - timedelta(days=40),
        },
        {
            "_id": "usr_cand_1",
            "email": "candidate@evalearth.dev",
            "password_hash": demo_pw,
            "role": "candidate",
            "name": "Aarav Sharma",
            "username": "aarav-dev",
            "company_name": None,
            "avatar_initials": "AS",
            "created_at": now - timedelta(days=30),
        },
        {
            "_id": "usr_cand_2",
            "email": "maya.chen@evalearth.dev",
            "password_hash": demo_pw,
            "role": "candidate",
            "name": "Maya Chen",
            "username": "maya-chen",
            "company_name": None,
            "avatar_initials": "MC",
            "created_at": now - timedelta(days=28),
        },
        {
            "_id": "usr_cand_3",
            "email": "rohan.k@evalearth.dev",
            "password_hash": demo_pw,
            "role": "candidate",
            "name": "Rohan Kulkarni",
            "username": "rohan-kulkarni",
            "company_name": None,
            "avatar_initials": "RK",
            "created_at": now - timedelta(days=25),
        },
        {
            "_id": "usr_cand_4",
            "email": "elena.r@evalearth.dev",
            "password_hash": demo_pw,
            "role": "candidate",
            "name": "Elena Rostova",
            "username": "elena-rostova",
            "company_name": None,
            "avatar_initials": "ER",
            "created_at": now - timedelta(days=22),
        },
        {
            "_id": "usr_cand_5",
            "email": "dev.patel@evalearth.dev",
            "password_hash": demo_pw,
            "role": "candidate",
            "name": "Dev Patel",
            "username": "dev-patel",
            "company_name": None,
            "avatar_initials": "DP",
            "created_at": now - timedelta(days=19),
        },
        {
            "_id": "usr_cand_6",
            "email": "sophia.lin@evalearth.dev",
            "password_hash": demo_pw,
            "role": "candidate",
            "name": "Sophia Lin",
            "username": "sophia-lin",
            "company_name": None,
            "avatar_initials": "SL",
            "created_at": now - timedelta(days=14),
        },
    ]
    await db.users.insert_many(users)

    # ------------------------------------------------------------------
    # 2. Candidate Profiles (GitHub Proof-of-Work & Verified Skills)
    # ------------------------------------------------------------------
    profiles = [
        {
            "_id": "prof_1",
            "user_id": "usr_cand_1",
            "github_username": "aarav-systems",
            "headline": "Senior Backend & Distributed Systems Engineer",
            "location": "Bengaluru, IN (Remote)",
            "experience_years": 4,
            "bio": "Built high-throughput order matching engines, Redis sliding-window limiters, and FastAPI microservices with full pytest + GitHub Actions CI.",
            "composite_proof_score": 93.4,
            "weekly_pitch_timestamps": [now - timedelta(days=2), now - timedelta(days=4)],
            "verified_skills": [
                {"skill": "Python", "score": 95, "verified_via": "OA + GitHub"},
                {"skill": "Distributed Systems", "score": 92, "verified_via": "Classic OA"},
                {"skill": "PostgreSQL / SQL", "score": 89, "verified_via": "SQL Runner"},
                {"skill": "AI Collaboration", "score": 94, "verified_via": "AI-Sandbox"},
                {"skill": "System Design", "score": 91, "verified_via": "FaceCode"},
            ],
            "github_audit": {
                "repos_analyzed": 18,
                "filtered_forks": 4,
                "language_depth": {"Python": 54, "Go": 26, "TypeScript": 14, "SQL": 6},
                "commit_health": "consistent-weekly",
                "tests_ci_signals": 11,
                "github_proof_score": 92.5,
                "summary": "Strong original systems repositories with automated pytest/Go test suites, CI pipelines, and clean modular commits.",
                "top_repos": [
                    {
                        "name": "token-bucket-mesh",
                        "language": "Python",
                        "stars": 312,
                        "commits_90d": 48,
                        "has_tests": True,
                        "has_ci": True,
                        "description": "Distributed Redis-backed sliding window & token bucket rate limiter for FastAPI.",
                        "url": "https://github.com/aarav-systems/token-bucket-mesh",
                    },
                    {
                        "name": "raft-kv-lite",
                        "language": "Go",
                        "stars": 189,
                        "commits_90d": 31,
                        "has_tests": True,
                        "has_ci": True,
                        "description": "Fault-tolerant Raft consensus KV store with chaos test harness.",
                        "url": "https://github.com/aarav-systems/raft-kv-lite",
                    },
                ],
                "audited_at": now - timedelta(days=1),
            },
            "updated_at": now,
        },
        {
            "_id": "prof_2",
            "user_id": "usr_cand_2",
            "github_username": "mayachen-ml",
            "headline": "Staff ML Platform & Full-Stack AI Engineer",
            "location": "San Francisco, US",
            "experience_years": 5,
            "bio": "ML feature store architect specializing in leak-free training pipelines, vLLM inference serving, and Next.js observability consoles.",
            "composite_proof_score": 95.1,
            "weekly_pitch_timestamps": [now - timedelta(days=1)],
            "verified_skills": [
                {"skill": "Python", "score": 96, "verified_via": "AI-Sandbox"},
                {"skill": "ML Pipelines", "score": 95, "verified_via": "OA + GitHub"},
                {"skill": "AI Collaboration", "score": 97, "verified_via": "AI-Sandbox"},
                {"skill": "TypeScript", "score": 88, "verified_via": "GitHub Audit"},
                {"skill": "SQL", "score": 90, "verified_via": "SQL Runner"},
            ],
            "github_audit": {
                "repos_analyzed": 22,
                "filtered_forks": 3,
                "language_depth": {"Python": 64, "TypeScript": 24, "CUDA": 12},
                "commit_health": "high-velocity",
                "tests_ci_signals": 15,
                "github_proof_score": 95.0,
                "summary": "Production-grade ML tooling with rigorous cross-validation unit tests and deterministic evaluation harnesses.",
                "top_repos": [
                    {
                        "name": "leakguard-cv",
                        "language": "Python",
                        "stars": 490,
                        "commits_90d": 62,
                        "has_tests": True,
                        "has_ci": True,
                        "description": "Static + runtime detector for target leakage in scikit-learn & PyTorch pipelines.",
                        "url": "https://github.com/mayachen-ml/leakguard-cv",
                    },
                    {
                        "name": "prompt-eval-bench",
                        "language": "TypeScript",
                        "stars": 215,
                        "commits_90d": 29,
                        "has_tests": True,
                        "has_ci": True,
                        "description": "Local-first LLM regression dashboard powered by Ollama & FastAPI.",
                        "url": "https://github.com/mayachen-ml/prompt-eval-bench",
                    },
                ],
                "audited_at": now - timedelta(days=1),
            },
            "updated_at": now,
        },
        {
            "_id": "prof_3",
            "user_id": "usr_cand_3",
            "github_username": "rohan-infra",
            "headline": "Backend & Observability Engineer",
            "location": "Pune, IN",
            "experience_years": 3,
            "bio": "Focused on streaming log pipelines, ClickHouse analytics, and low-latency Python/Rust services.",
            "composite_proof_score": 88.6,
            "weekly_pitch_timestamps": [now - timedelta(days=3), now - timedelta(days=5), now - timedelta(days=6)],
            "verified_skills": [
                {"skill": "Python", "score": 88, "verified_via": "Classic OA"},
                {"skill": "Distributed Systems", "score": 86, "verified_via": "Classic OA"},
                {"skill": "SQL", "score": 91, "verified_via": "SQL Runner"},
                {"skill": "AI Collaboration", "score": 82, "verified_via": "AI-Sandbox"},
                {"skill": "System Design", "score": 84, "verified_via": "OA"},
            ],
            "github_audit": {
                "repos_analyzed": 14,
                "filtered_forks": 5,
                "language_depth": {"Python": 48, "Rust": 32, "SQL": 20},
                "commit_health": "steady",
                "tests_ci_signals": 8,
                "github_proof_score": 86.4,
                "summary": "Solid telemetry and log-aggregation projects with benchmark suites and clean error handling.",
                "top_repos": [
                    {
                        "name": "window-anomaly-stream",
                        "language": "Python",
                        "stars": 142,
                        "commits_90d": 27,
                        "has_tests": True,
                        "has_ci": False,
                        "description": "Sliding-window Z-score anomaly detector for high-volume JSON logs.",
                        "url": "https://github.com/rohan-infra/window-anomaly-stream",
                    }
                ],
                "audited_at": now - timedelta(days=2),
            },
            "updated_at": now,
        },
        {
            "_id": "prof_4",
            "user_id": "usr_cand_4",
            "github_username": "elena-distributed",
            "headline": "Principal Backend Architect",
            "location": "Berlin, DE",
            "experience_years": 6,
            "bio": "Event-driven financial ledgers, idempotent payment gateways, and PostgreSQL query optimization.",
            "composite_proof_score": 91.2,
            "weekly_pitch_timestamps": [],
            "verified_skills": [
                {"skill": "Python", "score": 91, "verified_via": "Classic OA"},
                {"skill": "Distributed Systems", "score": 94, "verified_via": "FaceCode"},
                {"skill": "SQL", "score": 93, "verified_via": "SQL Runner"},
                {"skill": "AI Collaboration", "score": 85, "verified_via": "AI-Sandbox"},
                {"skill": "System Design", "score": 92, "verified_via": "OA"},
            ],
            "github_audit": {
                "repos_analyzed": 16,
                "filtered_forks": 2,
                "language_depth": {"Python": 50, "Go": 35, "SQL": 15},
                "commit_health": "consistent-weekly",
                "tests_ci_signals": 12,
                "github_proof_score": 91.0,
                "summary": "Deep systems rigor with strong test coverage on concurrency and database migration safety.",
                "top_repos": [
                    {
                        "name": "idempotent-ledger-py",
                        "language": "Python",
                        "stars": 267,
                        "commits_90d": 35,
                        "has_tests": True,
                        "has_ci": True,
                        "description": "Double-entry ledger service with serializable retry middleware.",
                        "url": "https://github.com/elena-distributed/idempotent-ledger-py",
                    }
                ],
                "audited_at": now - timedelta(days=2),
            },
            "updated_at": now,
        },
        {
            "_id": "prof_5",
            "user_id": "usr_cand_5",
            "github_username": "devpatel-ai",
            "headline": "Full-Stack AI Product Engineer",
            "location": "Austin, US",
            "experience_years": 3,
            "bio": "Shipping Next.js + FastAPI copilots, vector search pipelines, and interactive developer sandboxes.",
            "composite_proof_score": 84.3,
            "weekly_pitch_timestamps": [now - timedelta(days=1), now - timedelta(days=2), now - timedelta(days=3), now - timedelta(days=4), now - timedelta(days=5)],
            "verified_skills": [
                {"skill": "Python", "score": 83, "verified_via": "AI-Sandbox"},
                {"skill": "TypeScript", "score": 89, "verified_via": "GitHub Audit"},
                {"skill": "AI Collaboration", "score": 86, "verified_via": "AI-Sandbox"},
                {"skill": "SQL", "score": 78, "verified_via": "SQL Runner"},
                {"skill": "System Design", "score": 80, "verified_via": "OA"},
            ],
            "github_audit": {
                "repos_analyzed": 12,
                "filtered_forks": 6,
                "language_depth": {"TypeScript": 55, "Python": 35, "SQL": 10},
                "commit_health": "bursty",
                "tests_ci_signals": 6,
                "github_proof_score": 81.5,
                "summary": "Fast product builder with rich UI demos; room to strengthen automated integration test coverage.",
                "top_repos": [
                    {
                        "name": "sandbox-monaco-runner",
                        "language": "TypeScript",
                        "stars": 94,
                        "commits_90d": 22,
                        "has_tests": True,
                        "has_ci": False,
                        "description": "Browser-based multi-language code runner UI.",
                        "url": "https://github.com/devpatel-ai/sandbox-monaco-runner",
                    }
                ],
                "audited_at": now - timedelta(days=3),
            },
            "updated_at": now,
        },
        {
            "_id": "prof_6",
            "user_id": "usr_cand_6",
            "github_username": "sophia-data",
            "headline": "Data & Analytics Platform Engineer",
            "location": "Toronto, CA",
            "experience_years": 4,
            "bio": "SQL query engines, streaming anomaly detection, and ML evaluation metrics.",
            "composite_proof_score": 79.8,
            "weekly_pitch_timestamps": [now - timedelta(days=3)],
            "verified_skills": [
                {"skill": "SQL", "score": 92, "verified_via": "SQL Runner"},
                {"skill": "Python", "score": 81, "verified_via": "Classic OA"},
                {"skill": "ML Pipelines", "score": 80, "verified_via": "OA"},
                {"skill": "AI Collaboration", "score": 74, "verified_via": "AI-Sandbox"},
                {"skill": "System Design", "score": 76, "verified_via": "OA"},
            ],
            "github_audit": {
                "repos_analyzed": 10,
                "filtered_forks": 3,
                "language_depth": {"Python": 52, "SQL": 38, "Shell": 10},
                "commit_health": "steady",
                "tests_ci_signals": 7,
                "github_proof_score": 80.2,
                "summary": "Strong SQL data modeling and dbt validation tests across analytics repos.",
                "top_repos": [
                    {
                        "name": "cohort-retention-sql",
                        "language": "SQL",
                        "stars": 118,
                        "commits_90d": 19,
                        "has_tests": True,
                        "has_ci": True,
                        "description": "Reusable window-function SQL templates for SaaS retention & SLA reporting.",
                        "url": "https://github.com/sophia-data/cohort-retention-sql",
                    }
                ],
                "audited_at": now - timedelta(days=3),
            },
            "updated_at": now,
        },
    ]
    await db.candidate_profiles.insert_many(profiles)

    # ------------------------------------------------------------------
    # 3. Question Library (8 items: 3 Coding, 2 SQL, 2 MCQ, 1 Subjective)
    # ------------------------------------------------------------------
    questions = [
        {
            "_id": "q_rate_limiter",
            "slug": "async-order-rate-limiter",
            "type": "coding",
            "difficulty": "medium",
            "skills": ["Python", "Distributed Systems", "Algorithms"],
            "title": "Sliding-Window Order Rate Limiter",
            "problem_markdown": (
                "### Problem Statement\n"
                "You are building the ingestion gateway for **NexaScale's** high-volume order API. "
                "A naive fixed-window limiter is allowing burst spikes at minute boundaries.\n\n"
                "Implement `evaluate_requests(limit, window_sec, requests)` that reads JSON stdin containing:\n"
                "- `limit`: max allowed requests per user inside any `[t - window_sec + 1, t]` inclusive window\n"
                "- `window_sec`: sliding window length in seconds\n"
                "- `requests`: list of `[timestamp_sec, user_id]` sorted in non-decreasing timestamp order\n\n"
                "For each request, output `ALLOW` if the user has strictly fewer than `limit` prior accepted requests in `[t - window_sec + 1, t]`, otherwise `DROP`. "
                "Only `ALLOW`ed requests count toward future window capacity.\n\n"
                "Print one line per request (`ALLOW` or `DROP`)."
            ),
            "constraints": [
                "1 <= len(requests) <= 10^5",
                "1 <= limit <= 10^4",
                "1 <= window_sec <= 86400",
                "Timestamps are non-decreasing integers",
            ],
            "starter_code": {
                "python": (
                    "import json, sys\n"
                    "from collections import defaultdict, deque\n\n"
                    "def solve():\n"
                    "    data = json.loads(sys.stdin.read())\n"
                    "    limit = data['limit']\n"
                    "    window = data['window_sec']\n"
                    "    reqs = data['requests']\n"
                    "    # TODO-free starter: implement sliding window per user\n"
                    "    buckets = defaultdict(deque)\n"
                    "    out = []\n"
                    "    for ts, uid in reqs:\n"
                    "        q = buckets[uid]\n"
                    "        while q and q[0] <= ts - window:\n"
                    "            q.popleft()\n"
                    "        if len(q) < limit:\n"
                    "            q.append(ts)\n"
                    "            out.append('ALLOW')\n"
                    "        else:\n"
                    "            out.append('DROP')\n"
                    "    print('\\n'.join(out))\n\n"
                    "if __name__ == '__main__':\n"
                    "    solve()\n"
                ),
                "javascript": (
                    "const fs = require('fs');\n"
                    "const data = JSON.parse(fs.readFileSync(0, 'utf-8'));\n"
                    "const { limit, window_sec, requests } = data;\n"
                    "const map = new Map();\n"
                    "const out = [];\n"
                    "for (const [ts, uid] of requests) {\n"
                    "  const q = map.get(uid) || [];\n"
                    "  while (q.length && q[0] <= ts - window_sec) q.shift();\n"
                    "  if (q.length < limit) { q.push(ts); out.push('ALLOW'); } else { out.push('DROP'); }\n"
                    "  map.set(uid, q);\n"
                    "}\n"
                    "console.log(out.join('\\n'));\n"
                ),
                "cpp": "// C++17 Sliding Window Rate Limiter\n#include <iostream>\nint main() { return 0; }\n",
                "java": "// Java 17 Sliding Window Rate Limiter\npublic class Main { public static void main(String[] args) {} }\n",
            },
            "visible_tests": [
                {
                    "input": '{"limit": 2, "window_sec": 5, "requests": [[1, "u1"], [2, "u1"], [4, "u1"], [6, "u1"], [6, "u2"]]}',
                    "expected_output": "ALLOW\nALLOW\nDROP\nALLOW\nALLOW",
                    "explanation": "At t=4, u1 already has [1, 2] -> DROP. At t=6, ts=1 expires (6-5=1), leaving [2], so ALLOW.",
                },
                {
                    "input": '{"limit": 1, "window_sec": 10, "requests": [[10, "a"], [15, "a"], [20, "a"]]}',
                    "expected_output": "ALLOW\nDROP\nALLOW",
                    "explanation": "At t=20, t=10 falls outside [11..20], so u='a' is allowed again.",
                },
            ],
            "hidden_tests": [
                {
                    "input": '{"limit": 3, "window_sec": 3, "requests": [[1, "x"], [1, "x"], [1, "x"], [1, "x"], [4, "x"]]}',
                    "expected_output": "ALLOW\nALLOW\nALLOW\nDROP\nALLOW",
                },
                {
                    "input": '{"limit": 2, "window_sec": 1, "requests": [[5, "k"], [5, "k"], [5, "k"], [6, "k"], [6, "k"]]}',
                    "expected_output": "ALLOW\nALLOW\nDROP\nALLOW\nALLOW",
                },
            ],
            "max_score": 100,
            "time_limit_ms": 2000,
            "memory_limit_mb": 256,
            "created_at": now - timedelta(days=20),
        },
        {
            "_id": "q_ml_leakage",
            "slug": "ml-pipeline-data-leakage-fix",
            "type": "coding",
            "difficulty": "medium",
            "skills": ["Python", "ML Pipelines", "Data Engineering"],
            "title": "Fix Feature Scaling Leakage in Train/Test Split",
            "problem_markdown": (
                "### Problem Statement\n"
                "An ML preprocessing script computes `mean` and `std` across the **entire** dataset before splitting into `train` and `test` sets, causing target-distribution leakage.\n\n"
                "Given JSON stdin with `train` (list of floats) and `test` (list of floats), compute z-score standardization **strictly using `train` mean and population std** (`sqrt(sum((x - mean)^2) / n)`), then output two JSON lines:\n"
                "1. Standardized `train` rounded to 4 decimals\n"
                "2. Standardized `test` rounded to 4 decimals\n\n"
                "If `train` std is `0`, output `0.0` for all standardized values."
            ),
            "constraints": [
                "1 <= len(train), len(test) <= 10^4",
                "Round values using round(val, 4)",
            ],
            "starter_code": {
                "python": (
                    "import json, math, sys\n\n"
                    "def standardize_split(train, test):\n"
                    "    mean = sum(train) / len(train)\n"
                    "    var = sum((x - mean) ** 2 for x in train) / len(train)\n"
                    "    std = math.sqrt(var)\n"
                    "    if std == 0:\n"
                    "        return [0.0 for _ in train], [0.0 for _ in test]\n"
                    "    tr_out = [round((x - mean) / std, 4) for x in train]\n"
                    "    te_out = [round((x - mean) / std, 4) for x in test]\n"
                    "    return tr_out, te_out\n\n"
                    "if __name__ == '__main__':\n"
                    "    payload = json.loads(sys.stdin.read())\n"
                    "    tr, te = standardize_split(payload['train'], payload['test'])\n"
                    "    print(json.dumps(tr))\n"
                    "    print(json.dumps(te))\n"
                ),
                "javascript": (
                    "const fs = require('fs');\n"
                    "const { train, test } = JSON.parse(fs.readFileSync(0, 'utf-8'));\n"
                    "const mean = train.reduce((a, b) => a + b, 0) / train.length;\n"
                    "const std = Math.sqrt(train.reduce((a, b) => a + (b - mean) ** 2, 0) / train.length);\n"
                    "const fmt = (arr) => arr.map(x => std === 0 ? 0 : Number(((x - mean) / std).toFixed(4)));\n"
                    "console.log(JSON.stringify(fmt(train)));\n"
                    "console.log(JSON.stringify(fmt(test)));\n"
                ),
            },
            "visible_tests": [
                {
                    "input": '{"train": [10, 20, 30], "test": [40, 50]}',
                    "expected_output": "[-1.2247, 0.0, 1.2247]\n[2.4495, 3.6742]",
                    "explanation": "Train mean=20, population std=8.1649658. Test points use train stats only.",
                },
                {
                    "input": '{"train": [5, 5, 5], "test": [10]}',
                    "expected_output": "[0.0, 0.0, 0.0]\n[0.0]",
                    "explanation": "Zero variance in train safely returns 0.0 without ZeroDivisionError.",
                },
            ],
            "hidden_tests": [
                {
                    "input": '{"train": [0, 10], "test": [5, 15]}',
                    "expected_output": "[-1.0, 1.0]\n[0.0, 2.0]",
                }
            ],
            "max_score": 100,
            "time_limit_ms": 2000,
            "memory_limit_mb": 256,
            "created_at": now - timedelta(days=19),
        },
        {
            "_id": "q_log_anomaly",
            "slug": "sliding-window-log-anomaly",
            "type": "coding",
            "difficulty": "hard",
            "skills": ["Python", "Algorithms", "Observability"],
            "title": "Sliding-Window Service Latency Spike Detector",
            "problem_markdown": (
                "### Problem Statement\n"
                "Given a stream of API latency measurements (integers in ms) and a window size `k`, "
                "flag every index `i >= k` where `latency[i]` is **strictly greater than 2x the integer median** (or float median) of the preceding `k` requests `[i-k .. i-1]`.\n\n"
                "Input JSON: `{\"k\": int, \"latencies\": int[]}`\n"
                "Output: JSON array of 0-based indices flagged as anomalies."
            ),
            "constraints": [
                "1 <= k <= len(latencies) <= 50000",
                "0 <= latencies[i] <= 10^6",
            ],
            "starter_code": {
                "python": (
                    "import json, sys\n\n"
                    "def detect_anomalies(k, latencies):\n"
                    "    flagged = []\n"
                    "    for i in range(k, len(latencies)):\n"
                    "        win = sorted(latencies[i - k:i])\n"
                    "        mid = k // 2\n"
                    "        median = win[mid] if k % 2 == 1 else (win[mid - 1] + win[mid]) / 2\n"
                    "        if latencies[i] > 2 * median:\n"
                    "            flagged.append(i)\n"
                    "    return flagged\n\n"
                    "if __name__ == '__main__':\n"
                    "    data = json.loads(sys.stdin.read())\n"
                    "    print(json.dumps(detect_anomalies(data['k'], data['latencies'])))\n"
                ),
            },
            "visible_tests": [
                {
                    "input": '{"k": 3, "latencies": [10, 12, 11, 25, 13, 12, 50]}',
                    "expected_output": "[3, 6]",
                    "explanation": "At i=3 median([10,12,11])=11 -> 25 > 22. At i=6 median([25,13,12])=13 -> 50 > 26.",
                }
            ],
            "hidden_tests": [
                {
                    "input": '{"k": 4, "latencies": [10, 10, 20, 20, 31, 10]}',
                    "expected_output": "[4]",
                }
            ],
            "max_score": 120,
            "time_limit_ms": 2500,
            "memory_limit_mb": 256,
            "created_at": now - timedelta(days=18),
        },
        {
            "_id": "q_sql_retention",
            "slug": "sql-customer-cohort-revenue",
            "type": "sql",
            "difficulty": "medium",
            "skills": ["SQL", "Analytics", "Data Modeling"],
            "title": "Top Paying Customer Segments by Completed Orders",
            "problem_markdown": (
                "### SQL Challenge\n"
                "You have two tables: `customers(id, name, tier)` and `orders(id, customer_id, amount_usd, status)`.\n\n"
                "Write a SQL query returning `name`, `tier`, and `total_spent` for customers whose **completed** orders total **at least $500**, ordered by `total_spent DESC`, then `name ASC`."
            ),
            "constraints": ["Filter status = 'completed'", "Use standard SQLite-compatible SQL"],
            "starter_code": {
                "sql": (
                    "SELECT c.name, c.tier, SUM(o.amount_usd) AS total_spent\n"
                    "FROM customers c\n"
                    "JOIN orders o ON o.customer_id = c.id\n"
                    "WHERE o.status = 'completed'\n"
                    "GROUP BY c.id, c.name, c.tier\n"
                    "HAVING SUM(o.amount_usd) >= 500\n"
                    "ORDER BY total_spent DESC, c.name ASC;"
                )
            },
            "sql_seed": (
                "CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, tier TEXT);\n"
                "CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, amount_usd INTEGER, status TEXT);\n"
                "INSERT INTO customers VALUES (1, 'Acme Cloud', 'enterprise'), (2, 'Nova Labs', 'growth'), (3, 'ByteForge', 'starter'), (4, 'Orion AI', 'enterprise');\n"
                "INSERT INTO orders VALUES (101, 1, 400, 'completed'), (102, 1, 350, 'completed'), (103, 2, 520, 'completed'), (104, 2, 200, 'refunded'), (105, 3, 180, 'completed'), (106, 4, 900, 'completed');"
            ),
            "sql_expected_columns": ["name", "tier", "total_spent"],
            "correct_answer": [
                {"name": "Orion AI", "tier": "enterprise", "total_spent": 900},
                {"name": "Acme Cloud", "tier": "enterprise", "total_spent": 750},
                {"name": "Nova Labs", "tier": "growth", "total_spent": 520},
            ],
            "max_score": 80,
            "created_at": now - timedelta(days=17),
        },
        {
            "_id": "q_sql_sla_audit",
            "slug": "sql-recruiter-sla-audit",
            "type": "sql",
            "difficulty": "easy",
            "skills": ["SQL", "PostgreSQL / SQL"],
            "title": "Zero-Ghosting SLA Compliance Report",
            "problem_markdown": (
                "### SQL Challenge\n"
                "Given `sla_reviews(id, company_name, responded_within_120h)` (where `responded_within_120h` is `1` or `0`), "
                "compute each company's `total_reviews`, `on_time_reviews`, and `compliance_pct` rounded to 1 decimal place, sorted by `compliance_pct DESC`."
            ),
            "constraints": ["Multiply by 100.0 for floating-point division"],
            "starter_code": {
                "sql": (
                    "SELECT company_name,\n"
                    "       COUNT(*) AS total_reviews,\n"
                    "       SUM(responded_within_120h) AS on_time_reviews,\n"
                    "       ROUND(SUM(responded_within_120h) * 100.0 / COUNT(*), 1) AS compliance_pct\n"
                    "FROM sla_reviews\n"
                    "GROUP BY company_name\n"
                    "ORDER BY compliance_pct DESC, company_name ASC;"
                )
            },
            "sql_seed": (
                "CREATE TABLE sla_reviews (id INTEGER PRIMARY KEY, company_name TEXT, responded_within_120h INTEGER);\n"
                "INSERT INTO sla_reviews VALUES (1, 'NexaScale AI', 1), (2, 'NexaScale AI', 1), (3, 'NexaScale AI', 1), (4, 'CloudGrid', 1), (5, 'CloudGrid', 0), (6, 'VeloData', 0);"
            ),
            "sql_expected_columns": ["company_name", "total_reviews", "on_time_reviews", "compliance_pct"],
            "correct_answer": [
                {"company_name": "NexaScale AI", "total_reviews": 3, "on_time_reviews": 3, "compliance_pct": 100.0},
                {"company_name": "CloudGrid", "total_reviews": 2, "on_time_reviews": 1, "compliance_pct": 50.0},
                {"company_name": "VeloData", "total_reviews": 1, "on_time_reviews": 0, "compliance_pct": 0.0},
            ],
            "max_score": 60,
            "created_at": now - timedelta(days=16),
        },
        {
            "_id": "q_mcq_raft",
            "slug": "mcq-raft-consensus",
            "type": "mcq",
            "difficulty": "medium",
            "skills": ["Distributed Systems", "Architecture"],
            "title": "Raft Consensus Safety & Split-Brain Guarantees",
            "problem_markdown": (
                "In a 5-node Raft cluster, what is the minimum number of nodes that must acknowledge a log entry before the leader commits it, "
                "and why does Raft use randomized election timeouts?"
            ),
            "mcq_options": [
                {"id": "a", "text": "3 nodes (quorum majority); randomized timeouts prevent repeated split votes during leader election."},
                {"id": "b", "text": "5 nodes (all nodes); randomized timeouts reduce disk fsync latency."},
                {"id": "c", "text": "2 nodes; randomized timeouts guarantee linearizable reads without heartbeats."},
                {"id": "d", "text": "4 nodes; randomized timeouts rotate leadership every 5 seconds."},
            ],
            "mcq_multi": False,
            "correct_answer": ["a"],
            "max_score": 40,
            "created_at": now - timedelta(days=15),
        },
        {
            "_id": "q_mcq_kv_cache",
            "slug": "mcq-llm-kv-cache",
            "type": "mcq",
            "difficulty": "medium",
            "skills": ["ML Pipelines", "AI Engineering"],
            "title": "LLM Inference Memory & KV-Cache Scaling",
            "problem_markdown": (
                "Select ALL accurate statements regarding autoregressive Transformer inference optimization:"
            ),
            "mcq_options": [
                {"id": "a", "text": "KV-cache eliminates recomputing Keys and Values for prior tokens during decoding."},
                {"id": "b", "text": "Grouped-Query Attention (GQA) reduces KV-cache memory footprint compared to standard Multi-Head Attention."},
                {"id": "c", "text": "KV-cache size shrinks linearly as context length increases."},
                {"id": "d", "text": "INT4/FP8 weight quantization reduces memory bandwidth bottlenecks during token-by-token generation."},
            ],
            "mcq_multi": True,
            "correct_answer": ["a", "b", "d"],
            "max_score": 40,
            "created_at": now - timedelta(days=14),
        },
        {
            "_id": "q_sys_sandbox",
            "slug": "sysdesign-proctored-code-sandbox",
            "type": "subjective",
            "difficulty": "hard",
            "skills": ["System Design", "Security", "Distributed Systems"],
            "title": "Architect a Multi-Tenant Proctored Code Execution Sandbox",
            "problem_markdown": (
                "### System Design Prompt\n"
                "Design an isolated code execution & proctoring pipeline supporting **10,000 concurrent OA candidates**:\n"
                "1. How do you isolate untrusted Python/C++/JS submissions (seccomp, gVisor/Firecracker, cgroups, read-only rootfs)?\n"
                "2. How do you handle bursty 'Compile & Test' traffic vs hidden test grading queues?\n"
                "3. How do you securely store periodic proctoring snapshots & integrity events without blocking candidate UI latency?"
            ),
            "constraints": ["Address container/microVM isolation, queue backpressure, and audit tamper-resistance."],
            "starter_code": {"text": ""},
            "max_score": 100,
            "created_at": now - timedelta(days=13),
        },
    ]
    await db.questions.insert_many(questions)

    # ------------------------------------------------------------------
    # 4. Assessments (1 Classic Proctored OA + 1 AI-Native Sandbox)
    # ------------------------------------------------------------------
    assessments = [
        {
            "_id": "assess_classic_backend",
            "recruiter_id": "usr_recruiter_1",
            "company_name": "NexaScale AI",
            "title": "Backend & Distributed Systems OA",
            "description": "Production assessment evaluating algorithmic concurrency, SQL data integrity, and distributed systems fundamentals under strict proctoring.",
            "mode": "classic_oa",
            "duration_min": 60,
            "salary_min": 145000,
            "salary_max": 185000,
            "currency": "USD",
            "problem_statement_90d": (
                "In your first 90 days, you will re-architect NexaScale's multi-tenant rate-limiting gateway from single-node Redis locks "
                "to a shard-aware sliding window mesh handling 120k RPS with p99 < 8ms."
            ),
            "question_ids": ["q_rate_limiter", "q_log_anomaly", "q_sql_retention", "q_mcq_raft", "q_sys_sandbox"],
            "section_weights": {"coding": 0.55, "sql": 0.2, "mcq": 0.1, "subjective": 0.15},
            "shuffle_questions": False,
            "proctoring_config": {
                "fullscreen_lock": True,
                "tab_switch_limit": 5,
                "webcam_enabled": True,
                "clipboard_guard": True,
                "surprise_question_enabled": True,
            },
            "cutoff_score": 70.0,
            "company_responsiveness_score": 97.5,
            "required_skills": ["Python", "Distributed Systems", "SQL", "System Design"],
            "status": "published",
            "created_at": now - timedelta(days=12),
        },
        {
            "_id": "assess_ai_sandbox",
            "recruiter_id": "usr_recruiter_1",
            "company_name": "NexaScale AI",
            "title": "AI-Native ML & Full-Stack Builder Sandbox",
            "description": "Real-world engineering sandbox with built-in AI Copilot. Scored on correctness, verification discipline, and AI collaboration quality.",
            "mode": "ai_sandbox",
            "duration_min": 75,
            "salary_min": 160000,
            "salary_max": 210000,
            "currency": "USD",
            "problem_statement_90d": (
                "In your first 90 days, you will ship NexaScale's leak-free feature validation pipeline and build our local-first LLM evaluation console "
                "used by 40+ ML engineers daily."
            ),
            "question_ids": ["q_ml_leakage", "q_rate_limiter", "q_sql_sla_audit", "q_mcq_kv_cache"],
            "section_weights": {"coding": 0.6, "sql": 0.2, "mcq": 0.2, "subjective": 0.0},
            "shuffle_questions": False,
            "proctoring_config": {
                "fullscreen_lock": False,
                "tab_switch_limit": 10,
                "webcam_enabled": True,
                "clipboard_guard": False,
                "surprise_question_enabled": True,
            },
            "cutoff_score": 72.0,
            "company_responsiveness_score": 97.5,
            "required_skills": ["Python", "ML Pipelines", "AI Collaboration", "SQL"],
            "status": "published",
            "created_at": now - timedelta(days=10),
        },
    ]
    await db.assessments.insert_many(assessments)

    # ------------------------------------------------------------------
    # 5. Assessment Attempts (6 Candidates with SLA countdowns & telemetry)
    # ------------------------------------------------------------------
    attempts = [
        {
            "_id": "att_1",
            "assessment_id": "assess_classic_backend",
            "candidate_id": "usr_cand_1",
            "answers": [
                {
                    "question_id": "q_rate_limiter",
                    "question_type": "coding",
                    "language": "python",
                    "code_or_text": "def solve(): # Clean O(1) amortized deque per user\n    ...",
                    "passed_visible": 2,
                    "total_visible": 2,
                    "passed_hidden": 2,
                    "total_hidden": 2,
                    "execution_ms": 42,
                    "score": 98.0,
                    "flagged": False,
                    "submitted_at": now - timedelta(hours=30),
                },
                {
                    "question_id": "q_sql_retention",
                    "question_type": "sql",
                    "language": "sql",
                    "code_or_text": "SELECT c.name, c.tier, SUM(o.amount_usd) AS total_spent FROM customers c JOIN orders o ON o.customer_id = c.id WHERE o.status = 'completed' GROUP BY c.id, c.name, c.tier HAVING SUM(o.amount_usd) >= 500 ORDER BY total_spent DESC, c.name ASC;",
                    "passed_visible": 1,
                    "total_visible": 1,
                    "passed_hidden": 1,
                    "total_hidden": 1,
                    "execution_ms": 8,
                    "score": 80.0,
                    "flagged": False,
                    "submitted_at": now - timedelta(hours=30),
                },
            ],
            "surprise_prompt": "Explain why your deque eviction condition uses `<= ts - window` instead of `< ts - window`, and state the amortized time complexity.",
            "surprise_answer": "Using <= ts - window evicts timestamps outside the inclusive [ts - window + 1, ts] window. Each timestamp enters and leaves the deque at most once, giving O(1) amortized per request.",
            "surprise_evaluation": {"score": 95, "verdict": "Authentic Understanding", "notes": "Accurately explained inclusive window boundary and amortized O(1) bound."},
            "ai_chat_logs": [],
            "proctoring_events": [
                {"event_type": "id_verified", "severity": "info", "detail": "System & camera check passed", "timestamp": now - timedelta(hours=31)},
                {"event_type": "webcam_snapshot", "severity": "info", "detail": "Periodic face presence verified", "timestamp": now - timedelta(hours=30, minutes=35)},
            ],
            "webcam_snapshots": [],
            "telemetry": {
                "prompts_count": 0,
                "ai_code_diffs": 0,
                "test_runs_after_ai": 0,
                "blind_pastes": 0,
                "copy_paste_chars": 0,
                "tab_switches": 0,
                "fullscreen_exits": 0,
                "time_spent_sec": 2740,
            },
            "scores": {"correctness": 94.0, "code_quality": 92.0, "ai_collab": 0.0, "integrity": 100.0, "total": 94.2},
            "rubric_feedback": "Exceptional O(1) sliding window implementation with zero integrity flags.",
            "status": "evaluated",
            "started_at": now - timedelta(hours=31),
            "submitted_at": now - timedelta(hours=30),
            "sla_deadline": now + timedelta(hours=90),
            "recruiter_decision": "interview_scheduled",
            "decision_at": now - timedelta(hours=18),
            "pitch_note": "Built a Redis-backed rate limiter at my current team handling 40k RPS; excited about NexaScale's 90-day shard-aware gateway problem.",
        },
        {
            "_id": "att_2",
            "assessment_id": "assess_ai_sandbox",
            "candidate_id": "usr_cand_2",
            "answers": [
                {
                    "question_id": "q_ml_leakage",
                    "question_type": "coding",
                    "language": "python",
                    "code_or_text": "def standardize_split(train, test): ...",
                    "passed_visible": 2,
                    "total_visible": 2,
                    "passed_hidden": 1,
                    "total_hidden": 1,
                    "execution_ms": 34,
                    "score": 100.0,
                    "flagged": False,
                    "submitted_at": now - timedelta(hours=16),
                }
            ],
            "surprise_prompt": "Why does dividing by sample variance (n-1) vs population variance (n) change downstream regularization behavior when train size is small?",
            "surprise_answer": "With small n, Bessel's correction (n-1) increases estimated std slightly, shrinking standardized feature magnitudes and altering L2 penalty scaling.",
            "surprise_evaluation": {"score": 96, "verdict": "Authentic Understanding", "notes": "Clear statistical intuition linked to L2 regularization."},
            "ai_chat_logs": [
                {"role": "candidate", "content": "Help me verify edge cases when train has zero variance in standardize_split.", "question_id": "q_ml_leakage", "code_diff_lines": 0, "verified_with_test": False, "timestamp": now - timedelta(hours=16, minutes=20)},
                {"role": "copilot", "content": "Guard `if std == 0:` before dividing so constant features return `0.0` cleanly without raising ZeroDivisionError.", "question_id": "q_ml_leakage", "code_diff_lines": 4, "verified_with_test": True, "timestamp": now - timedelta(hours=16, minutes=19)},
            ],
            "proctoring_events": [
                {"event_type": "id_verified", "severity": "info", "detail": "Sandbox identity confirmed", "timestamp": now - timedelta(hours=17)},
            ],
            "webcam_snapshots": [],
            "telemetry": {
                "prompts_count": 3,
                "ai_code_diffs": 2,
                "test_runs_after_ai": 3,
                "blind_pastes": 0,
                "copy_paste_chars": 42,
                "tab_switches": 0,
                "fullscreen_exits": 0,
                "time_spent_sec": 2410,
            },
            "scores": {"correctness": 96.0, "code_quality": 95.0, "ai_collab": 97.0, "integrity": 100.0, "total": 96.1},
            "rubric_feedback": "Model AI-Native workflow: targeted edge-case prompts followed by immediate test verification.",
            "status": "evaluated",
            "started_at": now - timedelta(hours=17),
            "submitted_at": now - timedelta(hours=16),
            "sla_deadline": now + timedelta(hours=104),
            "recruiter_decision": "interview_scheduled",
            "decision_at": now - timedelta(hours=10),
            "pitch_note": "Authored leakguard-cv (490 stars on GitHub). Ready to own NexaScale's feature validation pipeline.",
        },
        {
            "_id": "att_3",
            "assessment_id": "assess_classic_backend",
            "candidate_id": "usr_cand_3",
            "answers": [],
            "surprise_prompt": "How would you optimize your sliding window median from O(N*K log K) to O(N log K)?",
            "surprise_answer": "Maintain two heaps (max-heap for lower half, min-heap for upper half) with lazy deletion using a hash map.",
            "surprise_evaluation": {"score": 90, "verdict": "Authentic Understanding", "notes": "Correct dual-heap lazy deletion strategy."},
            "ai_chat_logs": [],
            "proctoring_events": [
                {"event_type": "tab_switch", "severity": "warn", "detail": "Window focus lost for 4s (1/5)", "timestamp": now - timedelta(hours=45)},
            ],
            "webcam_snapshots": [],
            "telemetry": {"prompts_count": 0, "ai_code_diffs": 0, "test_runs_after_ai": 0, "blind_pastes": 0, "copy_paste_chars": 0, "tab_switches": 1, "fullscreen_exits": 0, "time_spent_sec": 3180},
            "scores": {"correctness": 89.0, "code_quality": 87.0, "ai_collab": 0.0, "integrity": 94.0, "total": 89.4},
            "rubric_feedback": "Solid algorithmic solution; 1 brief tab switch noted.",
            "status": "evaluated",
            "started_at": now - timedelta(hours=46),
            "submitted_at": now - timedelta(hours=45),
            "sla_deadline": now + timedelta(hours=75),
            "recruiter_decision": "pending",
            "decision_at": None,
            "pitch_note": "Built ClickHouse log anomaly streams at scale.",
        },
        {
            "_id": "att_4",
            "assessment_id": "assess_classic_backend",
            "candidate_id": "usr_cand_4",
            "answers": [],
            "surprise_prompt": "How does Raft prevent a stale leader from serving committed writes after a network partition?",
            "surprise_answer": "By checking quorum heartbeats (ReadIndex / leader leases) before responding to client reads.",
            "surprise_evaluation": {"score": 94, "verdict": "Authentic Understanding", "notes": "Precise ReadIndex explanation."},
            "ai_chat_logs": [],
            "proctoring_events": [],
            "webcam_snapshots": [],
            "telemetry": {"prompts_count": 0, "ai_code_diffs": 0, "test_runs_after_ai": 0, "blind_pastes": 0, "copy_paste_chars": 0, "tab_switches": 0, "fullscreen_exits": 0, "time_spent_sec": 2950},
            "scores": {"correctness": 92.0, "code_quality": 93.0, "ai_collab": 0.0, "integrity": 100.0, "total": 92.5},
            "rubric_feedback": "Very strong distributed systems architecture answers.",
            "status": "evaluated",
            "started_at": now - timedelta(hours=105),
            "submitted_at": now - timedelta(hours=104),
            "sla_deadline": now + timedelta(hours=16),
            "recruiter_decision": "pending",
            "decision_at": None,
            "pitch_note": "6 years building idempotent financial ledgers and distributed queues.",
        },
        {
            "_id": "att_5",
            "assessment_id": "assess_ai_sandbox",
            "candidate_id": "usr_cand_5",
            "answers": [],
            "surprise_prompt": "Which test cases did you add after the Copilot suggested refactoring the parser?",
            "surprise_answer": "Added empty input and negative threshold cases.",
            "surprise_evaluation": {"score": 76, "verdict": "Partial", "notes": "Missed large-input boundary check."},
            "ai_chat_logs": [],
            "proctoring_events": [
                {"event_type": "paste_logged", "severity": "warn", "detail": "Large 380-char paste without preceding test run", "timestamp": now - timedelta(hours=52)},
            ],
            "webcam_snapshots": [],
            "telemetry": {"prompts_count": 7, "ai_code_diffs": 5, "test_runs_after_ai": 2, "blind_pastes": 2, "copy_paste_chars": 640, "tab_switches": 2, "fullscreen_exits": 0, "time_spent_sec": 3420},
            "scores": {"correctness": 84.0, "code_quality": 81.0, "ai_collab": 68.0, "integrity": 86.0, "total": 81.2},
            "rubric_feedback": "Functional solution, though 2 blind AI pastes lowered verification ratio.",
            "status": "evaluated",
            "started_at": now - timedelta(hours=53),
            "submitted_at": now - timedelta(hours=52),
            "sla_deadline": now + timedelta(hours=68),
            "recruiter_decision": "feedback_sent",
            "decision_at": now - timedelta(hours=20),
            "pitch_note": "Full-stack AI builder passionate about developer tooling.",
        },
        {
            "_id": "att_6",
            "assessment_id": "assess_ai_sandbox",
            "candidate_id": "usr_cand_6",
            "answers": [],
            "surprise_prompt": "Why does HAVING filter groups while WHERE filters individual rows?",
            "surprise_answer": "WHERE executes prior to GROUP BY aggregation; HAVING filters aggregated group rows.",
            "surprise_evaluation": {"score": 92, "verdict": "Authentic Understanding", "notes": "Clear SQL execution order explanation."},
            "ai_chat_logs": [],
            "proctoring_events": [
                {"event_type": "tab_switch", "severity": "warn", "detail": "Tab switch 1/10", "timestamp": now - timedelta(hours=24)},
            ],
            "webcam_snapshots": [],
            "telemetry": {"prompts_count": 4, "ai_code_diffs": 2, "test_runs_after_ai": 3, "blind_pastes": 0, "copy_paste_chars": 85, "tab_switches": 1, "fullscreen_exits": 0, "time_spent_sec": 3100},
            "scores": {"correctness": 79.0, "code_quality": 82.0, "ai_collab": 84.0, "integrity": 96.0, "total": 81.5},
            "rubric_feedback": "Strong SQL performance; coding optimization can improve.",
            "status": "evaluated",
            "started_at": now - timedelta(hours=25),
            "submitted_at": now - timedelta(hours=24),
            "sla_deadline": now + timedelta(hours=96),
            "recruiter_decision": "pending",
            "decision_at": None,
            "pitch_note": "Specialize in SQL analytics and ML pipeline quality gates.",
        },
    ]
    await db.assessment_attempts.insert_many(attempts)

    # ------------------------------------------------------------------
    # 6. FaceCode Live Interviews (2 Ready-to-Join Sessions)
    # ------------------------------------------------------------------
    interviews = [
        {
            "_id": "int_1",
            "assessment_id": "assess_classic_backend",
            "attempt_id": "att_1",
            "candidate_id": "usr_cand_1",
            "interviewer_ids": ["usr_interviewer_1", "usr_recruiter_1"],
            "room_code": "FC-8492-NEXA",
            "title": "FaceCode System & Coding Round — Aarav Sharma",
            "mode": "interview",
            "active_question_ids": ["q_rate_limiter", "q_sys_sandbox"],
            "shared_code": {
                "language": "python",
                "code": (
                    "import json, sys\n"
                    "from collections import defaultdict, deque\n\n"
                    "# FaceCode Live Collaborative Session: FC-8492-NEXA\n"
                    "def evaluate_requests(limit, window_sec, requests):\n"
                    "    buckets = defaultdict(deque)\n"
                    "    results = []\n"
                    "    for ts, uid in requests:\n"
                    "        q = buckets[uid]\n"
                    "        while q and q[0] <= ts - window_sec:\n"
                    "            q.popleft()\n"
                    "        if len(q) < limit:\n"
                    "            q.append(ts)\n"
                    "            results.append('ALLOW')\n"
                    "        else:\n"
                    "            results.append('DROP')\n"
                    "    return results\n"
                ),
                "last_updated_by": "Aarav Sharma",
            },
            "diagram_state": [
                {"id": "n1", "type": "box", "x": 80, "y": 90, "w": 150, "h": 64, "label": "API Gateway\n(Rate Limiter)"},
                {"id": "n2", "type": "cylinder", "x": 320, "y": 90, "w": 140, "h": 70, "label": "Redis Cluster\n(Sliding Window)"},
                {"id": "e1", "type": "arrow", "x1": 230, "y1": 122, "x2": 320, "y2": 122, "label": "ZREMRANGEBYSCORE"},
            ],
            "public_chat": [
                {
                    "sender_id": "usr_interviewer_1",
                    "sender_name": "Arjun Mehta",
                    "sender_role": "interviewer",
                    "content": "Welcome Aarav! We will start with a quick intro in Meeting Mode and then walk through your rate limiter.",
                    "timestamp": now - timedelta(minutes=12),
                }
            ],
            "private_chat": [
                {
                    "sender_id": "usr_recruiter_1",
                    "sender_name": "Priya Nair",
                    "sender_role": "recruiter",
                    "content": "Panel note: Aarav scored 94.2 on the OA with 100% integrity. Probe multi-region Redis clock skew.",
                    "timestamp": now - timedelta(minutes=10),
                }
            ],
            "rubric_ratings": [],
            "ai_summary": {},
            "status": "live",
            "scheduled_at": now,
            "started_at": now - timedelta(minutes=15),
            "ended_at": None,
        },
        {
            "_id": "int_2",
            "assessment_id": "assess_ai_sandbox",
            "attempt_id": "att_2",
            "candidate_id": "usr_cand_2",
            "interviewer_ids": ["usr_interviewer_1"],
            "room_code": "FC-3107-MLAI",
            "title": "FaceCode ML Architecture Round — Maya Chen",
            "mode": "meeting",
            "active_question_ids": ["q_ml_leakage"],
            "shared_code": {
                "language": "python",
                "code": "# FaceCode Session FC-3107-MLAI — ML Pipeline Review\nimport math\n\ndef standardize_split(train, test):\n    pass\n",
                "last_updated_by": "System",
            },
            "diagram_state": [],
            "public_chat": [],
            "private_chat": [
                {
                    "sender_id": "usr_interviewer_1",
                    "sender_name": "Arjun Mehta",
                    "sender_role": "interviewer",
                    "content": "Maya had 97% AI collaboration discipline in the sandbox. Let's inspect feature drift handling.",
                    "timestamp": now - timedelta(minutes=30),
                }
            ],
            "rubric_ratings": [],
            "ai_summary": {},
            "status": "scheduled",
            "scheduled_at": now + timedelta(hours=3),
            "started_at": None,
            "ended_at": None,
        },
    ]
    await db.interviews.insert_many(interviews)

    return {
        "seeded": True,
        "counts": {
            "users": len(users),
            "candidate_profiles": len(profiles),
            "questions": len(questions),
            "assessments": len(assessments),
            "assessment_attempts": len(attempts),
            "interviews": len(interviews),
        },
    }
