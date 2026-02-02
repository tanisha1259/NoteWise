# app.py — FINAL VERSION (with intelligent session titles)
import os, json, uuid, time
from datetime import datetime
from flask import Flask, request, jsonify, send_from_directory, render_template, Response

from models.ocr_extractor import extract_text_from_pdf, extract_text_from_image
from models.embedding_model import build_faiss_index, search_faiss
from models.rag_pipeline import summarize_document, generate_answer
from models.tool_pipeline import run_tool


app = Flask(__name__, static_folder="static", template_folder="templates")

UPLOADS = "uploads"
SESSIONS = "sessions"
os.makedirs(UPLOADS, exist_ok=True)
os.makedirs(SESSIONS, exist_ok=True)

# ---------------------
# Helper Functions
# ---------------------
def session_dir(sid):
    return os.path.join(SESSIONS, sid)


def load_json(path, default=None):
    if not os.path.exists(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)


def latest_session():
    folders = [d for d in os.listdir(SESSIONS) if os.path.isdir(session_dir(d))]
    if not folders:
        return None
    return max(folders, key=lambda s: os.path.getmtime(session_dir(s)))


# 🔥 NEW: Session title generator
def generate_session_title_from_text(text):
    if not text:
        return "New Session"

    lines = [l.strip() for l in text.split("\n") if len(l.strip()) > 5]
    if not lines:
        return "New Session"

    title = lines[0][:60]
    return title.title()


# ---------------------
# ROUTE: Home
# ---------------------
@app.route("/")
def index():
    return render_template("index.html")


# ---------------------
# ROUTE: UPLOAD FILES
# ---------------------
@app.route("/upload", methods=["POST"])
def upload():
    files = request.files.getlist("files")
    if not files:
        return jsonify({"status": "error", "message": "No files uploaded"}), 400

    client_sid = request.form.get("session_id")
    if client_sid and os.path.exists(session_dir(client_sid)):
        session_id = client_sid
    else:
        session_id = uuid.uuid4().hex
        os.makedirs(session_dir(session_id), exist_ok=True)

    extracted = load_json(os.path.join(session_dir(session_id), "extracted.json"), {}) or {}
    new_batch = {}

    for f in files:
        fname = f.filename
        if not fname:
            continue

        dest = os.path.join(UPLOADS, f"{session_id}__{fname}")
        f.save(dest)

        try:
            if fname.lower().endswith(".pdf"):
                new_batch[fname] = extract_text_from_pdf(dest)

            elif fname.lower().endswith((".png", ".jpg", ".jpeg", ".bmp")):
                extracted_text = extract_text_from_image(dest)
                new_batch[fname] = [{"page": 1, "text": extracted_text}]

            elif fname.lower().endswith(".pptx"):
                from pptx import Presentation
                slides = []
                prs = Presentation(dest)
                for i, slide in enumerate(prs.slides):
                    text = "\n".join(
                        shape.text.strip() for shape in slide.shapes if hasattr(shape, "text")
                    )
                    slides.append({"page": i + 1, "text": text})
                new_batch[fname] = slides

            else:
                text = open(dest, "r", encoding="utf-8", errors="ignore").read()
                new_batch[fname] = [{"page": 1, "text": text}]
        except Exception as e:
            print("Extraction error:", e)
            new_batch[fname] = [{"page": 1, "text": ""}]

    extracted.update(new_batch)
    save_json(os.path.join(session_dir(session_id), "extracted.json"), extracted)

    # Build embeddings
    append_flag = os.path.exists(os.path.join(session_dir(session_id), "embeddings.index"))
    build_faiss_index(new_batch, session_id=session_id, append=append_flag)

    # Summaries
    summaries = summarize_document(session_id, new_batch)

    # 🔥 NEW: Generate session title from content
    combined_text = ""
    for pages in new_batch.values():
        for p in pages:
            combined_text += p.get("text", "") + "\n"

    session_title = generate_session_title_from_text(combined_text)

    # Update meta.json
    meta_path = os.path.join(session_dir(session_id), "meta.json")
    meta = load_json(meta_path, {
        "id": session_id,
        "title": session_title,
        "created_at": datetime.utcnow().isoformat(),
        "files": [],
        "summaries": {},
        "qa": [],
        "tools": {}
    })

    # Set title ONLY once
    if not meta.get("title"):
        meta["title"] = session_title

    meta["files"] = list(set(meta.get("files", []) + list(new_batch.keys())))
    meta["summaries"].update(summaries)
    meta["updated_at"] = datetime.utcnow().isoformat()
    save_json(meta_path, meta)

    return jsonify({
        "status": "success",
        "session_id": session_id,
        "title": meta["title"],
        "summaries": summaries
    })


# ---------------------
# ROUTE: LIST SESSIONS
# ---------------------
@app.route("/sessions/list")
def list_sessions():
    out = []
    for sid in sorted(os.listdir(SESSIONS), reverse=True):
        meta = load_json(os.path.join(session_dir(sid), "meta.json"), {})
        if meta:
            out.append({
                "id": sid,
                "title": meta.get("title", "New Session"),
                "created_at": meta.get("created_at"),
                "files": meta.get("files", [])
            })
    return jsonify({"sessions": out})


# ---------------------
# ROUTE: LOAD SESSION
# ---------------------
@app.route("/sessions/load/<sid>")
def load_session(sid):
    sdir = session_dir(sid)
    meta = load_json(os.path.join(sdir, "meta.json"), {})
    extracted = load_json(os.path.join(sdir, "extracted.json"), {})
    meta["extracted"] = extracted
    return jsonify(meta)


# ---------------------
# ROUTE: STREAM CHAT (SSE)
# ---------------------
@app.route("/stream_chat")
def stream_chat():
    question = request.args.get("question")
    session_id = request.args.get("session_id") or latest_session()
    selected = request.args.get("files")

    if not session_id or not question:
        return Response("data:\n\n", mimetype="text/event-stream")

    selected_files = selected.split(",") if selected else None

    def stream():
        answer = generate_answer(question, session_id, selected_files)
        for chunk in answer.split(" "):
            yield f"data: {chunk} \n\n"
            time.sleep(0.01)

        meta_path = os.path.join(session_dir(session_id), "meta.json")
        meta = load_json(meta_path, {})
        meta.setdefault("qa", []).append({
            "question": question,
            "answer": answer,
            "ts": datetime.utcnow().isoformat()
        })
        save_json(meta_path, meta)

        yield "event: done\ndata: __done__\n\n"

    return Response(stream(), mimetype="text/event-stream")


# ---------------------
# ROUTE: TOOL ENGINE
# ---------------------
@app.route("/tool/<name>")
def tool_route(name):
    sid = request.args.get("session_id") or latest_session()
    prompt = request.args.get("prompt", "")
    files_param = request.args.get("files", "")
    allowed_files = [f for f in files_param.split(",") if f] if files_param else None

    if not sid:
        return jsonify({"error": "no session"}), 400

    result = run_tool(name=name, prompt=prompt, session_id=sid, allowed_files=allowed_files)
    return jsonify(result)


# ---------------------
# ROUTE: Serve uploads
# ---------------------
@app.route("/uploads/<path:filename>")
def serve_upload(filename):
    return send_from_directory(UPLOADS, filename)


if __name__ == "__main__":
    app.run(debug=True, threaded=True)
