from fastapi.testclient import TestClient
from app.main import app


def run_phase1_smoke():
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200, health.text
        hdata = health.json()
        print("HEALTH:", hdata)
        assert hdata["status"] == "ok"
        assert hdata["collections"]["users"] == 8
        assert hdata["collections"]["candidate_profiles"] == 6
        assert hdata["collections"]["questions"] == 8
        assert hdata["collections"]["assessments"] == 2
        assert hdata["collections"]["assessment_attempts"] == 6
        assert hdata["collections"]["interviews"] == 2

        for email, expected_role in [
            ("recruiter@evalearth.dev", "recruiter"),
            ("panel@evalearth.dev", "interviewer"),
            ("candidate@evalearth.dev", "candidate"),
        ]:
            res = client.post(
                "/api/auth/login",
                json={"email": email, "password": "DemoPassword123!"},
            )
            assert res.status_code == 200, res.text
            data = res.json()
            assert data["user"]["role"] == expected_role
            me = client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {data['access_token']}"},
            )
            assert me.status_code == 200, me.text
            assert me.json()["email"] == email
            print(f"AUTH OK: {email} -> {expected_role}")

        bad = client.post(
            "/api/auth/login",
            json={"email": "recruiter@evalearth.dev", "password": "WrongPassword"},
        )
        assert bad.status_code == 401
        print("INVALID LOGIN REJECTED (401)")


if __name__ == "__main__":
    run_phase1_smoke()
