from fastapi.testclient import TestClient
from app.main import app


def _login(client: TestClient, email: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": "DemoPassword123!"})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def run_phase2_tests():
    with TestClient(app) as client:
        rec_tok = _login(client, "recruiter@evalearth.dev")
        cand_tok = _login(client, "candidate@evalearth.dev")
        panel_tok = _login(client, "panel@evalearth.dev")

        rec_hdr = {"Authorization": f"Bearer {rec_tok}"}
        cand_hdr = {"Authorization": f"Bearer {cand_tok}"}
        panel_hdr = {"Authorization": f"Bearer {panel_tok}"}

        # 1. Question Library & Candidate Sanitization
        q_rec = client.get("/api/questions", headers=rec_hdr)
        assert q_rec.status_code == 200
        assert len(q_rec.json()["questions"]) >= 8

        a_cand = client.get("/api/assessments/assess_classic_backend", headers=cand_hdr)
        assert a_cand.status_code == 200
        for q in a_cand.json()["questions"]:
            assert "hidden_tests" not in q
            assert "correct_answer" not in q
        print("1. Question library & candidate sanitization OK")

        # 2. Candidate Starts AI-Native Sandbox Attempt & Tests Python Subprocess + Copilot + SQL
        start_res = client.post(
            "/api/attempts/start",
            json={"assessment_id": "assess_ai_sandbox", "pitch_note": "Testing AI sandbox workflow"},
            headers=cand_hdr,
        )
        assert start_res.status_code == 200, start_res.text
        att_id = start_res.json()["attempt"]["id"]

        # Resume does not burn an extra pitch
        resume_res = client.post(
            "/api/attempts/start",
            json={"assessment_id": "assess_ai_sandbox"},
            headers=cand_hdr,
        )
        assert resume_res.status_code == 200
        assert resume_res.json()["resumed"] is True

        # Ask AI Copilot
        copilot_res = client.post(
            f"/api/attempts/{att_id}/ai-copilot",
            json={
                "question_id": "q_ml_leakage",
                "language": "python",
                "current_code": "def standardize_split(train, test):\n    pass",
                "prompt": "What edge case should I guard when train variance is zero?",
            },
            headers=cand_hdr,
        )
        assert copilot_res.status_code == 200, copilot_res.text
        assert copilot_res.json()["reply"]
        print("2. AI Copilot OK -> provider:", copilot_res.json()["provider"])

        # Run Python Visible Tests ("Compile & Test") -> also verifies test_runs_after_ai
        ml_solution = (
            "import json, math, sys\n"
            "def standardize_split(train, test):\n"
            "    mean = sum(train) / len(train)\n"
            "    std = math.sqrt(sum((x - mean) ** 2 for x in train) / len(train))\n"
            "    if std == 0:\n"
            "        return [0.0 for _ in train], [0.0 for _ in test]\n"
            "    return [round((x - mean) / std, 4) for x in train], [round((x - mean) / std, 4) for x in test]\n"
            "if __name__ == '__main__':\n"
            "    p = json.loads(sys.stdin.read())\n"
            "    tr, te = standardize_split(p['train'], p['test'])\n"
            "    print(json.dumps(tr))\n"
            "    print(json.dumps(te))\n"
        )
        run_res = client.post(
            f"/api/attempts/{att_id}/run",
            json={"question_id": "q_ml_leakage", "language": "python", "code": ml_solution},
            headers=cand_hdr,
        )
        assert run_res.status_code == 200, run_res.text
        assert run_res.json()["passed"] == 2 and run_res.json()["total"] == 2, run_res.json()

        # Submit Python Code (visible + hidden)
        sub_res = client.post(
            f"/api/attempts/{att_id}/submit-question",
            json={"question_id": "q_ml_leakage", "language": "python", "code_or_text": ml_solution},
            headers=cand_hdr,
        )
        assert sub_res.status_code == 200, sub_res.text
        assert sub_res.json()["answer"]["passed_hidden"] == 1
        assert sub_res.json()["scores"]["ai_collab"] >= 85.0
        print("3. Python subprocess runner + AI-collab verification OK:", sub_res.json()["scores"])

        # 4. SQL In-Memory Runner + Read-Only Guard
        bad_sql = client.post(
            f"/api/attempts/{att_id}/run",
            json={"question_id": "q_sql_sla_audit", "language": "sql", "code": "DROP TABLE sla_reviews;"},
            headers=cand_hdr,
        )
        assert bad_sql.status_code == 200
        assert bad_sql.json()["passed"] is False and "SELECT" in bad_sql.json()["error"]

        good_sql = (
            "SELECT company_name, COUNT(*) AS total_reviews, "
            "SUM(responded_within_120h) AS on_time_reviews, "
            "ROUND(SUM(responded_within_120h) * 100.0 / COUNT(*), 1) AS compliance_pct "
            "FROM sla_reviews GROUP BY company_name ORDER BY compliance_pct DESC, company_name ASC;"
        )
        sql_sub = client.post(
            f"/api/attempts/{att_id}/submit-question",
            json={"question_id": "q_sql_sla_audit", "language": "sql", "code_or_text": good_sql},
            headers=cand_hdr,
        )
        assert sql_sub.status_code == 200
        assert sql_sub.json()["answer"]["passed_visible"] == 1
        print("4. SQL in-memory runner & read-only guard OK")

        # 5. Proctoring Event + Surprise Question Finish Flow
        proc_res = client.post(
            f"/api/attempts/{att_id}/proctor-event",
            json={"event_type": "tab_switch", "severity": "warn", "detail": "Window blur 1"},
            headers=cand_hdr,
        )
        assert proc_res.status_code == 200
        assert proc_res.json()["tab_switches"] == 1

        fin1 = client.post(f"/api/attempts/{att_id}/finish", json={"time_spent_sec": 920}, headers=cand_hdr)
        assert fin1.status_code == 200
        assert fin1.json()["requires_surprise_question"] is True
        assert len(fin1.json()["surprise_prompt"]) > 15

        surp = client.post(
            f"/api/attempts/{att_id}/surprise-answer",
            json={
                "answer": "Statistics must come from the train split only to avoid target leakage. Checking if std == 0 guards empty variance boundary cases in O(N) time.",
                "time_spent_sec": 960,
            },
            headers=cand_hdr,
        )
        assert surp.status_code == 200, surp.text
        assert surp.json()["evaluation"]["score"] >= 75
        assert surp.json()["attempt"]["sla_deadline"] is not None
        print("5. Proctoring + Surprise Question + 120h SLA creation OK")

        # 6. 5-Pitch Weekly Cap Enforcement (dev.patel@evalearth.dev already has 5 pitches in seed!)
        capped_tok = _login(client, "dev.patel@evalearth.dev")
        cap_res = client.post(
            "/api/attempts/start",
            json={"assessment_id": "assess_classic_backend"},
            headers={"Authorization": f"Bearer {capped_tok}"},
        )
        assert cap_res.status_code == 429, cap_res.text
        print("6. 5-pitch weekly cap strictly enforced (HTTP 429)")

        # 7. GitHub Auditor + Shortlist + Public Portfolio + SLA Dashboard + Interview Scheduling
        gh_res = client.post(
            "/api/talent/github-audit",
            json={"github_username": "aarav-systems"},
            headers=cand_hdr,
        )
        assert gh_res.status_code == 200
        assert gh_res.json()["github_audit"]["github_proof_score"] > 0

        shortlist = client.get("/api/talent/shortlist", headers=rec_hdr)
        assert shortlist.status_code == 200
        assert len(shortlist.json()["shortlist"]) == 6

        pub_prof = client.get("/api/talent/profile/aarav-dev")
        assert pub_prof.status_code == 200
        assert pub_prof.json()["user"]["username"] == "aarav-dev"

        sla = client.get("/api/talent/sla-dashboard", headers=rec_hdr)
        assert sla.status_code == 200
        assert sla.json()["responsiveness_score"] >= 90.0

        sched = client.post(
            "/api/interviews",
            json={
                "candidate_id": "usr_cand_1",
                "assessment_id": "assess_ai_sandbox",
                "attempt_id": att_id,
                "title": "Follow-up Architecture Round",
            },
            headers=rec_hdr,
        )
        assert sched.status_code == 201, sched.text
        room_code = sched.json()["room_code"]

        # Candidate cannot see private_chat in room fetch; interviewer can
        room_cand = client.get(f"/api/interviews/room/{room_code}", headers=cand_hdr)
        assert room_cand.status_code == 200
        assert "private_chat" not in room_cand.json()
        room_panel = client.get(f"/api/interviews/room/{room_code}", headers=panel_hdr)
        assert room_panel.status_code == 200
        assert "private_chat" in room_panel.json()
        print("7. GitHub Audit, Shortlist, Public Profile, SLA & FaceCode Scheduling OK")


if __name__ == "__main__":
    run_phase2_tests()
