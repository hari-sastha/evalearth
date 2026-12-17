import re
from typing import Any, Dict, List, Optional, Tuple
import httpx

from app.config import get_settings


async def _call_gemini(system_prompt: str, user_prompt: str) -> Tuple[Optional[str], Optional[str]]:
    """Call Google Gemini API using GEMINI_API_KEY when configured."""
    settings = get_settings()
    api_key = settings.gemini_api_key.strip()
    if not api_key:
        return None, None

    candidate_models = [settings.gemini_model]
    if "gemini-3-flash-preview" not in candidate_models:
        candidate_models.append("gemini-3-flash-preview")

    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 512},
    }

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=3.0)) as client:
            for model in candidate_models:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                resp = await client.post(
                    url,
                    headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                    json=payload,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    parts = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [])
                    )
                    text = "".join(p.get("text", "") for p in parts if isinstance(p, dict)).strip()
                    if text:
                        return text, f"gemini:{model}"
                elif resp.status_code in (404, 429, 503):
                    continue
                else:
                    break
    except Exception:
        return None, None
    return None, None


async def _call_ollama(system_prompt: str, user_prompt: str) -> Optional[str]:
    """Call local Ollama chat endpoint; return None cleanly when offline."""
    settings = get_settings()
    url = f"{settings.ollama_base_url.rstrip('/')}/api/chat"
    payload = {
        "model": settings.ollama_model,
        "stream": False,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "options": {"temperature": 0.3},
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(30.0, connect=2.0)) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                data = resp.json()
                content = data.get("message", {}).get("content")
                if content and isinstance(content, str):
                    return content.strip()
    except Exception:
        return None
    return None


async def _call_llm(system_prompt: str, user_prompt: str) -> Tuple[Optional[str], str]:
    """Try Gemini API first, then local Ollama, returning (text, provider)."""
    gem_text, gem_provider = await _call_gemini(system_prompt, user_prompt)
    if gem_text and gem_provider:
        return gem_text, gem_provider

    ollama_text = await _call_ollama(system_prompt, user_prompt)
    if ollama_text:
        return ollama_text, f"ollama:{get_settings().ollama_model}"

    return None, "heuristic_fallback"


async def copilot_chat(
    question: Dict[str, Any],
    current_code: str,
    language: str,
    prompt: str,
    history: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """Provide AI-Native Sandbox Copilot guidance via Gemini, Ollama, or heuristic fallback."""
    title = question.get("title", "Coding Task")
    q_type = question.get("type", "coding")
    sys_msg = (
        "You are EvalEarth's AI-Native Engineering Copilot. Help the candidate debug, reason about edge cases, "
        "and structure tests cleanly without dumping blind copy-paste full solutions. Keep responses concise (under 140 words)."
    )
    user_msg = (
        f"Problem: {title} ({q_type})\nLanguage: {language}\n"
        f"Current Code ({len(current_code.splitlines())} lines):\n```\n{current_code[:1500]}\n```\n"
        f"Candidate Question: {prompt}"
    )

    llm_reply, provider = await _call_llm(sys_msg, user_msg)
    if llm_reply:
        diff_est = max(1, min(8, len(llm_reply.splitlines()) // 2))
        return {
            "reply": llm_reply,
            "provider": provider,
            "suggested_diff_lines": diff_est,
            "verification_tip": "Run Compile & Test after applying any suggestion to verify edge cases.",
        }

    # Deterministic Heuristic Fallback Engine
    p_low = prompt.lower()
    code_lines = len([ln for ln in current_code.splitlines() if ln.strip()])

    if q_type == "sql":
        if "having" in p_low or "where" in p_low or "group" in p_low:
            reply = (
                "Remember SQL execution order: `WHERE` filters raw rows before `GROUP BY`, while `HAVING` filters "
                "aggregated groups (e.g., `HAVING SUM(amount_usd) >= 500`). Check column aliases and `ORDER BY` tie-breakers."
            )
        else:
            reply = (
                f"For `{title}`, join the tables on foreign keys first, filter statuses in `WHERE`, and verify your "
                "selected column names match the expected schema (`Run Query` to inspect output rows)."
            )
    elif any(k in p_low for k in ("edge", "zero", "empty", "corner", "fail")):
        reply = (
            f"Key edge cases to guard in `{title}`: (1) empty or single-element input, "
            "(2) zero variance / division-by-zero guards (`if std == 0:`), and (3) inclusive vs exclusive window boundaries (`<=` vs `<`). "
            "Add a custom input case and click **Compile & Test** to verify."
        )
    elif any(k in p_low for k in ("complex", "time", "optimize", "o(", "slow", "tle")):
        reply = (
            f"To keep `{title}` within the {question.get('time_limit_ms', 2000)}ms budget, avoid nested O(N^2) slices. "
            "Use a `collections.deque` or hash map for O(1) amortized eviction/lookup, and verify with a larger custom input."
        )
    elif any(k in p_low for k in ("bug", "error", "fix", "wrong", "stdout", "stderr")):
        reply = (
            f"Inspecting your {code_lines}-line `{language}` draft: verify JSON stdin parsing (`sys.stdin.read()`), "
            "ensure output formatting matches line-by-line stdout expectations, and check off-by-one boundary comparisons."
        )
    else:
        reply = (
            f"Decomposition hint for `{title}`:\n"
            "1. Parse input strictly and initialize state per key/window.\n"
            "2. Evict expired elements before checking capacity or thresholds.\n"
            "3. Verify output precision/order against Sample Test 1 using **Compile & Test**."
        )

    return {
        "reply": reply,
        "provider": "heuristic_fallback",
        "suggested_diff_lines": 3,
        "verification_tip": "Verify suggestions with Compile & Test to boost your AI Collaboration score.",
    }


def compute_ai_collab_score(telemetry: Dict[str, Any]) -> float:
    """
    Score AI Collaboration Discipline (0-100):
    Rewards test-run verification after AI prompts and penalizes blind pastes.
    """
    prompts = int(telemetry.get("prompts_count", 0))
    test_runs_after_ai = int(telemetry.get("test_runs_after_ai", 0))
    blind_pastes = int(telemetry.get("blind_pastes", 0))
    copy_chars = int(telemetry.get("copy_paste_chars", 0))

    if prompts == 0 and blind_pastes == 0:
        return 80.0  # Independent solver baseline in sandbox

    verification_ratio = min(1.0, test_runs_after_ai / max(1, prompts))
    base = 55.0 + (verification_ratio * 40.0)
    if 1 <= prompts <= 6:
        base += 5.0  # Focused, high-signal prompting

    penalty = (blind_pastes * 12.0) + max(0.0, (copy_chars - 250) / 80.0)
    return round(max(10.0, min(100.0, base - penalty)), 1)


async def generate_surprise_question(
    answers: List[Dict[str, Any]],
    questions_by_id: Dict[str, Dict[str, Any]],
) -> str:
    """Generate a targeted end-of-test complexity/edge-case verification prompt."""
    target_ans = None
    target_q = None
    for ans in answers:
        if ans.get("code_or_text", "").strip() and ans.get("question_type") in ("coding", "sql"):
            target_ans = ans
            target_q = questions_by_id.get(ans["question_id"], {})
            break

    if not target_ans or not target_q:
        return (
            "In 2-4 sentences, explain the worst-case time and space complexity of your primary solution "
            "and one edge case your implementation explicitly guards against."
        )

    code = target_ans["code_or_text"][:1400]
    q_title = target_q.get("title", "your submitted solution")

    llm_prompt, _ = await _call_llm(
        "Generate ONE concise follow-up question (1-2 sentences) asking the candidate to explain a specific line, "
        "boundary condition, or time/space complexity tradeoff in their submitted code.",
        f"Problem: {q_title}\nSubmitted Code:\n{code}",
    )
    if llm_prompt:
        return llm_prompt

    # Heuristic tailored prompt extracting actual function/identifiers from submitted code
    fn_match = re.findall(r"def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(", code)
    fn_name = fn_match[0] if fn_match else "your solution"
    if target_ans.get("question_type") == "sql":
        return (
            f"Regarding your SQL query for '{q_title}': explain why your filtering/aggregation clauses "
            "produce accurate results on tied totals or refunded rows, and how an index would speed it up."
        )
    if "deque" in code or "window" in code.lower():
        return (
            f"In `{fn_name}` for '{q_title}': explain the exact boundary condition for evicting expired timestamps "
            "and why each element is processed in O(1) amortized time."
        )
    if "std" in code or "mean" in code:
        return (
            f"In `{fn_name}` for '{q_title}': why must statistics be computed solely from the training split, "
            "and how does your code avoid ZeroDivisionError on constant features?"
        )
    return (
        f"Walk through `{fn_name}` for '{q_title}': state its worst-case time & space complexity and explain "
        "what happens on empty or boundary inputs."
    )


async def evaluate_surprise_answer(
    prompt: str, answer: str, submitted_code: str = ""
) -> Dict[str, Any]:
    """Evaluate authenticity and technical depth of the candidate's surprise response."""
    cleaned = answer.strip()
    if len(cleaned) < 15:
        return {
            "score": 25,
            "verdict": "Suspicious / Shallow",
            "notes": "Response was too brief or empty to verify authorship of the submitted solution.",
            "provider": "heuristic_fallback",
        }

    llm_eval, provider = await _call_llm(
        "Score the candidate's explanation 0-100 on authenticity and technical correctness. "
        "Reply strictly in format: SCORE:<int> | VERDICT:<Authentic Understanding|Partial|Suspicious> | NOTES:<one sentence>.",
        f"Question: {prompt}\nCode snippet: {submitted_code[:800]}\nCandidate Answer: {cleaned}",
    )
    if llm_eval:
        m_score = re.search(r"SCORE:\s*(\d+)", llm_eval)
        m_verdict = re.search(r"VERDICT:\s*([^|\n]+)", llm_eval)
        m_notes = re.search(r"NOTES:\s*(.+)", llm_eval)
        if m_score:
            sc = max(0, min(100, int(m_score.group(1))))
            verdict = m_verdict.group(1).strip() if m_verdict else ("Authentic Understanding" if sc >= 75 else "Partial")
            notes = m_notes.group(1).strip() if m_notes else llm_eval[:180]
            return {"score": sc, "verdict": verdict, "notes": notes, "provider": provider}

    technical_signals = [
        "o(", "complexity", "amortized", "space", "memory", "edge", "zero", "empty",
        "boundary", "deque", "hash", "window", "median", "heap", "leakage", "train",
        "test", "where", "having", "group", "index", "split", "quorum", "timeout",
    ]
    lower = cleaned.lower()
    hits = sum(1 for tok in technical_signals if tok in lower)
    word_count = len(cleaned.split())
    score = min(98, 45 + hits * 8 + min(20, word_count // 2))
    verdict = "Authentic Understanding" if score >= 75 else ("Partial" if score >= 50 else "Suspicious / Shallow")
    notes = (
        f"Matched {hits} concrete complexity/domain concepts across {word_count} words."
        if hits >= 2
        else "Limited technical specificity; follow up during FaceCode round."
    )
    return {
        "score": score,
        "verdict": verdict,
        "notes": notes,
        "provider": "heuristic_fallback",
    }


async def evaluate_subjective_answer(question: Dict[str, Any], answer_text: str) -> Dict[str, Any]:
    """Grade subjective / system design prompt on architectural depth."""
    cleaned = answer_text.strip()
    max_score = float(question.get("max_score", 100))
    if len(cleaned) < 20:
        return {"score": 0.0, "feedback": "Answer too short to evaluate.", "provider": "heuristic_fallback"}

    keywords = [
        "sandbox", "seccomp", "gvisor", "firecracker", "cgroup", "container", "queue",
        "backpressure", "redis", "kafka", "worker", "timeout", "isolation", "s3",
        "async", "latency", "audit", "hash", "rate limit", "horizontal", "replica",
    ]
    lower = cleaned.lower()
    hits = sum(1 for kw in keywords if kw in lower)
    words = len(cleaned.split())
    ratio = min(1.0, 0.35 + hits * 0.08 + min(0.30, words / 250.0))
    score = round(max_score * ratio, 1)
    return {
        "score": score,
        "feedback": f"Covered {hits} architecture/isolation concepts ({words} words).",
        "provider": "heuristic_fallback",
    }


async def compile_facecode_summary(
    interview: Dict[str, Any],
    candidate_name: str,
    candidate_profile: Optional[Dict[str, Any]],
    attempt: Optional[Dict[str, Any]],
) -> Dict[str, Any]:
    """Compile post-interview AI summary combining FaceCode rubric, code, and OA telemetry."""
    ratings = interview.get("rubric_ratings", [])
    if ratings:
        avg_cq = sum(r.get("code_quality", 4) for r in ratings) / len(ratings)
        avg_comm = sum(r.get("communication", 4) for r in ratings) / len(ratings)
        avg_pd = sum(r.get("problem_decomposition", 4) for r in ratings) / len(ratings)
        avg_dbg = sum(r.get("debugging", 4) for r in ratings) / len(ratings)
        overall_rubric = round((avg_cq + avg_comm + avg_pd + avg_dbg) / 4.0, 2)
        notes = " | ".join([r.get("notes", "") for r in ratings if r.get("notes")])
    else:
        avg_cq = avg_comm = avg_pd = avg_dbg = 4.0
        overall_rubric = 4.0
        notes = "No manual panel notes submitted yet."

    oa_total = (attempt or {}).get("scores", {}).get("total", 85.0)
    composite_proof = (candidate_profile or {}).get("composite_proof_score", 85.0)
    shared_code = interview.get("shared_code", {}).get("code", "")
    code_lines = len([l for l in shared_code.splitlines() if l.strip()])

    if overall_rubric >= 4.4 and oa_total >= 85:
        recommendation = "Strong Hire"
    elif overall_rubric >= 3.7 and oa_total >= 70:
        recommendation = "Hire"
    elif overall_rubric >= 3.0:
        recommendation = "Lean Hire"
    else:
        recommendation = "No Hire"

    llm_summary, provider = await _call_llm(
        "Write a crisp 3-sentence engineering hiring summary combining rubric averages, OA score, and code signal.",
        f"Candidate: {candidate_name}, Rubric Avg: {overall_rubric}/5 (CQ={avg_cq}, Comm={avg_comm}, Decomp={avg_pd}, Debug={avg_dbg}), "
        f"OA Score: {oa_total}, Composite Proof: {composite_proof}, Code Lines: {code_lines}, Panel Notes: {notes}",
    )

    executive_summary = llm_summary or (
        f"{candidate_name} achieved a {overall_rubric}/5.0 FaceCode panel average across {len(ratings) or 1} evaluator(s) "
        f"(Code Quality {avg_cq:.1f}, Communication {avg_comm:.1f}, Decomposition {avg_pd:.1f}, Debugging {avg_dbg:.1f}) "
        f"paired with an OA score of {oa_total:.1f}% and Composite Proof Score of {composite_proof:.1f}. "
        f"Live session produced {code_lines} lines of collaborative code. Recommendation: {recommendation}."
    )

    return {
        "recommendation": recommendation,
        "overall_rubric_avg": overall_rubric,
        "pillar_averages": {
            "code_quality": round(avg_cq, 2),
            "communication": round(avg_comm, 2),
            "problem_decomposition": round(avg_pd, 2),
            "debugging": round(avg_dbg, 2),
        },
        "oa_score": oa_total,
        "composite_proof_score": composite_proof,
        "executive_summary": executive_summary,
        "panel_notes": notes,
        "provider": provider if llm_summary else "heuristic_fallback",
    }
