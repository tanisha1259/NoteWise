import json
import re
from models.rag_pipeline import generate_answer

# -----------------------------
# Helpers
# -----------------------------
def extract_json_array(text: str):
    """
    Extract the first JSON array from text.
    Returns Python object or None.
    """
    try:
        match = re.search(r"\[[\s\S]*\]", text)
        if not match:
            return None
        return json.loads(match.group(0))
    except Exception:
        return None


def extract_mermaid(text: str):
    """
    Extract mermaid mindmap starting from 'mindmap'
    """
    idx = text.lower().find("mindmap")
    if idx == -1:
        return None
    return text[idx:]


# -----------------------------
# Tool Runner
# -----------------------------
def run_tool(name, prompt, session_id, allowed_files=None):
    name = name.lower()

    if name == "flashcards":
        instruction = (
            "Generate flashcards STRICTLY as a JSON array.\n"
            "Each item must have keys: front, back.\n"
            "Output ONLY valid JSON. No explanations."
        )

        raw = generate_answer(instruction, session_id, allowed_files)
        data = extract_json_array(raw)

        if not data:
            return {"output": "[]"}  # fail-safe empty

        return {"output": json.dumps(data, indent=2)}

    if name == "quiz":
        instruction = (
            "Generate a quiz STRICTLY as a JSON array.\n"
            "Each item must have keys: question, options, answer.\n"
            "Output ONLY valid JSON. No explanations."
        )

        raw = generate_answer(instruction, session_id, allowed_files)
        data = extract_json_array(raw)

        if not data:
            return {"output": "[]"}

        return {"output": json.dumps(data, indent=2)}

    if name == "mindmap":
        instruction = (
            "Generate a Mermaid mindmap.\n"
            "Start with 'mindmap' on first line.\n"
            "Do NOT include explanations."
        )

        raw = generate_answer(instruction, session_id, allowed_files)
        mm = extract_mermaid(raw)

        if not mm:
            mm = "mindmap\n  Topic"

        return {"output": mm}

    if name == "definitions":
        instruction = "Provide concise definitions.\nNo preamble."

        raw = generate_answer(instruction, session_id, allowed_files)
        return {"output": raw.strip()}

    if name == "cheatsheet":
        instruction = (
            "Create a cheatsheet with headings and bullet points.\n"
            "No introduction text."
        )

        raw = generate_answer(instruction, session_id, allowed_files)
        return {"output": raw.strip()}

    if name == "interview":
        instruction = (
            "Generate interview questions and answers.\n"
            "Use '###' for sections.\n"
            "No introduction text."
        )

        raw = generate_answer(instruction, session_id, allowed_files)
        return {"output": raw.strip()}

    return {"output": "Tool not supported"}
