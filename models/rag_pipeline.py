import os
import json
from models.llm_client import generate_text_from_context
from models.embedding_model import search_faiss

SESSIONS = "sessions"


# -----------------------------
# DOCUMENT SUMMARY (FINAL)
# -----------------------------
def summarize_document(session_id, new_batch=None):
    """
    Summarize documents from extracted.json (authoritative source).
    """
    summaries = {}

    path = os.path.join(SESSIONS, session_id, "extracted.json")
    if not os.path.exists(path):
        return summaries

    with open(path, "r", encoding="utf-8") as f:
        extracted = json.load(f)

    for fname, pages in extracted.items():
        texts = [
            p.get("text", "").strip()
            for p in pages
            if p.get("text", "").strip()
        ]

        context = "\n\n".join(texts)

        print(f"[DEBUG] Summarizing {fname}, context length = {len(context)}")

        if not context:
            summaries[fname] = "No extractable text found."
            continue

        summaries[fname] = generate_text_from_context(
            prompt="Summarize the following document clearly and concisely.",
            context=context
        ).strip()

    return summaries

# -----------------------------
# QUESTION ANSWERING (RAG)
# -----------------------------
def generate_answer(question, session_id, allowed_files=None):
    path = os.path.join(SESSIONS, session_id, "extracted.json")
    if not os.path.exists(path):
        return "No document context available."

    with open(path, "r", encoding="utf-8") as f:
        extracted = json.load(f)

    texts = []
    for fname, pages in extracted.items():
        if allowed_files and fname not in allowed_files:
            continue
        for p in pages:
            t = p.get("text", "").strip()
            if t:
                texts.append(t)

    context = "\n\n".join(texts)

    try:
        retrieved = search_faiss(question, session_id, top_k=5)
        if retrieved:
            context += "\n\n" + "\n".join(retrieved)
    except Exception:
        pass

    if not context.strip():
        return "No document context available."

    return generate_text_from_context(
        prompt=question,
        context=context
    )
