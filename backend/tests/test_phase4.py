from fastapi.testclient import TestClient
from app.main import app


def _login(client: TestClient, email: str) -> str:
    res = client.post("/api/auth/login", json={"email": email, "password": "DemoPassword123!"})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def run_phase4_tests():
    with TestClient(app) as client:
        panel_tok = _login(client, "panel@evalearth.dev")
        cand_tok = _login(client, "candidate@evalearth.dev")
        panel_hdr = {"Authorization": f"Bearer {panel_tok}"}

        room_code = "FC-8492-NEXA"

        with client.websocket_connect(f"/ws/facecode/{room_code}?token={panel_tok}") as ws_panel:
            # Consume initial presence frame
            p_init = ws_panel.receive_json()
            assert p_init["type"] == "presence"

            with client.websocket_connect(f"/ws/facecode/{room_code}?token={cand_tok}") as ws_cand:
                # Consume presence broadcasts
                _ = ws_panel.receive_json()
                c_init = ws_cand.receive_json()
                assert c_init["type"] == "presence"
                assert len(c_init["participants"]) == 2

                # 1. Mode change sync
                ws_panel.send_json({"type": "mode_change", "mode": "interview"})
                assert ws_panel.receive_json()["type"] == "mode_change"
                c_mode = ws_cand.receive_json()
                assert c_mode["type"] == "mode_change" and c_mode["mode"] == "interview"
                print("1. FaceCode mode switch sync OK")

                # 2. Collaborative code sync
                ws_cand.send_json({
                    "type": "code_update",
                    "language": "python",
                    "code": "print('facecode-live-ok')",
                })
                p_code = ws_panel.receive_json()
                assert p_code["type"] == "code_update" and "facecode-live-ok" in p_code["code"]
                print("2. Real-time Monaco code sync OK")

                # 3. Diagram board sync
                ws_panel.send_json({
                    "type": "diagram_update",
                    "elements": [{"id": "d1", "type": "box", "x": 20, "y": 20, "w": 120, "h": 50, "label": "Worker"}],
                })
                c_diag = ws_cand.receive_json()
                assert c_diag["type"] == "diagram_update" and c_diag["elements"][0]["label"] == "Worker"
                print("3. Collaborative Diagram Board sync OK")

                # 4. Private interviewer chat is strictly hidden from candidate
                ws_panel.send_json({"type": "private_chat", "content": "Secret panel note: probe concurrency."})
                p_priv = ws_panel.receive_json()
                assert p_priv["type"] == "private_chat"

                # Public chat arrives right after; candidate must see public_chat, NOT private_chat
                ws_panel.send_json({"type": "public_chat", "content": "Please run your code now."})
                p_pub = ws_panel.receive_json()
                assert p_pub["type"] == "public_chat"
                c_msg = ws_cand.receive_json()
                assert c_msg["type"] == "public_chat" and c_msg["message"]["content"] == "Please run your code now."
                print("4. Dual public/private chat isolation OK")

                # 5. Live Compile & Run + Push Question
                run_res = client.post(
                    f"/api/interviews/room/{room_code}/run",
                    json={"language": "python", "code": "print('facecode-live-ok')", "custom_input": ""},
                    headers=panel_hdr,
                )
                assert run_res.status_code == 200
                assert run_res.json()["result"]["results"][0]["actual_output"].strip() == "facecode-live-ok"
                assert ws_cand.receive_json()["type"] == "compile_result"
                assert ws_panel.receive_json()["type"] == "compile_result"

                push_res = client.post(
                    f"/api/interviews/room/{room_code}/push-question",
                    json={"question_id": "q_ml_leakage", "load_starter_code": False},
                    headers=panel_hdr,
                )
                assert push_res.status_code == 200
                assert ws_cand.receive_json()["type"] == "question_pushed"
                assert ws_panel.receive_json()["type"] == "question_pushed"
                print("5. Live Compile & Run + Push Question toast sync OK")

        # 6. 4-Pillar Rubric & AI Post-Interview Summary
        rubric_res = client.post(
            f"/api/interviews/room/{room_code}/rubric",
            json={
                "code_quality": 5,
                "communication": 4,
                "problem_decomposition": 5,
                "debugging": 4,
                "notes": "Clean O(1) deque solution and clear system design diagram.",
            },
            headers=panel_hdr,
        )
        assert rubric_res.status_code == 200

        end_res = client.post(f"/api/interviews/room/{room_code}/end", headers=panel_hdr)
        assert end_res.status_code == 200
        summary = end_res.json()["ai_summary"]
        assert summary["recommendation"] in ("Strong Hire", "Hire", "Lean Hire", "No Hire")
        assert summary["overall_rubric_avg"] == 4.5
        print("6. 4-Pillar Rubric & AI Post-Interview Summary OK:", summary["recommendation"])


if __name__ == "__main__":
    run_phase4_tests()
