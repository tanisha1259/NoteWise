/* ============================================================
   NotebookLM-Style App – STABLE & FIXED
============================================================ */

const $ = id => document.getElementById(id);

/* Escape HTML */
function escapeHtml(t) {
    if (t === null || t === undefined) return "";
    return String(t)
        .replace(/&/g,"&amp;")
        .replace(/</g,"&lt;")
        .replace(/>/g,"&gt;");
}

/* Selected files */
function getSelectedFiles() {
    const checks = document.querySelectorAll("#sources-list input[type='checkbox']");
    const selected = [];
    checks.forEach(cb => { if (cb.checked) selected.push(cb.dataset.filename); });
    return selected;
}

/* ---------------- UPLOAD ---------------- */
async function uploadFiles() {
    const files = $("fileInput").files;
    if (!files.length) return alert("Select files");

    const fd = new FormData();
    for (const f of files) fd.append("files", f);

    const sid = sessionStorage.getItem("session_id");
    if (sid) fd.append("session_id", sid);

    appendAIBubble("Uploading & processing…");

    const res = await fetch("/upload", { method: "POST", body: fd });
    const data = await res.json();

    sessionStorage.setItem("session_id", data.session_id);

    await loadSessions();
    await loadDocuments();

    Object.entries(data.summaries || {}).forEach(([f, s]) => {
        appendAIBubble(`[Summary — ${f}]\n\n${s}`);
    });
}

/* ---------------- LOAD DOCUMENTS ---------------- */
async function loadDocuments() {
    const sid = sessionStorage.getItem("session_id");
    const box = $("sources-list");
    box.innerHTML = "";

    if (!sid) return;

    const res = await fetch(`/sessions/load/${sid}`);
    const meta = await res.json();

    Object.keys(meta.extracted || {}).forEach(fn => {
        const row = document.createElement("div");
        row.className = "source-row";

        row.innerHTML = `
            <div class="source-left">
                <input type="checkbox" class="checkbox-small" data-filename="${fn}">
                <label>${fn}</label>
            </div>
            <button class="glass-btn muted">Preview</button>
        `;

        row.querySelector("button").onclick = () => {
            openToolView();
            $("tool-content").innerHTML =
                `<pre style="white-space:pre-wrap">${escapeHtml(
                    meta.extracted[fn].map(p => p.text).join("\n\n")
                )}</pre>`;
        };

        box.appendChild(row);
    });
}

/* ---------------- SESSIONS ---------------- */
async function loadSessions() {
    const res = await fetch("/sessions/list");
    const data = await res.json();
    const box = $("sessions-list");
    box.innerHTML = "";

    data.sessions.forEach(s => {
        const div = document.createElement("div");
        div.className = "session-item";
        div.innerHTML = `
            <div><b>${escapeHtml(s.title || "New Session")}</b></div>
            <div class="session-meta">${new Date(s.created_at).toLocaleString()}</div>
        `;

        div.onclick = () => loadSession(s.id);
        box.appendChild(div);
    });
}

async function loadSession(id) {
    sessionStorage.setItem("session_id", id);
    await loadDocuments();
}

/* ---------------- CHAT ---------------- */
function appendAIBubble(t) {
    const d = document.createElement("div");
    d.className = "chat-bubble-ai";
    d.innerText = t;
    $("chat-area").appendChild(d);
}
function appendUserBubble(t) {
    const d = document.createElement("div");
    d.className = "chat-bubble-user";
    d.innerText = t;
    $("chat-area").appendChild(d);
}

async function submitChat(e) {
    e.preventDefault();
    const q = $("question").value.trim();
    if (!q) return;

    appendUserBubble(q);
    $("question").value = "";

    const sid = sessionStorage.getItem("session_id");
    const files = getSelectedFiles();
    const filesParam = files.length ? `&files=${files.join(",")}` : "";

    const evt = new EventSource(
        `/stream_chat?question=${encodeURIComponent(q)}&session_id=${sid}${filesParam}`
    );

    const ai = document.createElement("div");
    ai.className = "chat-bubble-ai";
    $("chat-area").appendChild(ai);

    evt.onmessage = e => ai.innerText += e.data + " ";
    evt.addEventListener("done", () => evt.close());
}

/* ---------------- TOOL VIEW ---------------- */
function openToolView() {
    $("tool-view").style.display = "block";
    $("tool-grid").style.display = "none";
}
function closeToolView() {
    $("tool-view").style.display = "none";
    $("tool-grid").style.display = "grid";
}

/* ---------------- MERMAID SANITIZER ---------------- */
function sanitizeMermaid(raw) {
    const lines = raw.split("\n");

    const start = lines.findIndex(l => l.trim() === "mindmap");
    if (start === -1) return "mindmap\n  Topic";

    let rootSeen = false;

    return lines
        .slice(start)
        .map(l => {
            let clean = l
                .replace(/[^a-zA-Z0-9\s]/g, "")
                .replace(/\bPage\s+\d+\b/gi, "")
                .replace(/\bCNS\w+\b/gi, "")
                .trimEnd();

            // enforce single root
            if (clean && !rootSeen && !clean.startsWith("  ")) {
                rootSeen = true;
                return clean;
            }
            return clean;
        })
        .filter(Boolean)
        .join("\n");
}

/* ---------------- MINDMAP ZOOM ---------------- */
function enableMindmapZoom() {
    const container = document.querySelector(".mindmap-container");
    const svg = container?.querySelector("svg");
    if (!svg) return;

    let scale = 1;
    let x = 0, y = 0;

    svg.style.transformOrigin = "center center";

    container.onwheel = e => {
        e.preventDefault();
        scale += e.deltaY > 0 ? -0.1 : 0.1;
        scale = Math.min(Math.max(scale, 0.4), 2.5);
        svg.style.transform = `scale(${scale})`;
    };
}


/* ===================================================
   🔥 FIXED openTool() – THIS IS THE KEY PART
=================================================== */
window.openTool = async function(name) {
    const sid = sessionStorage.getItem("session_id");
    if (!sid) return alert("Upload a document first.");

    openToolView();
    $("tool-content").innerHTML = `
        <div class="muted" style="display:flex;align-items:center;gap:8px;">
            <i class="fa fa-spinner fa-spin"></i>
            Generating… This may take 30–90 seconds
        </div>
    `;


    const files = getSelectedFiles();
    const filesParam = files.length ? `&files=${files.join(",")}` : "";

    const res = await fetch(`/tool/${name}?session_id=${sid}${filesParam}`);
    const rawText = await res.text();

    let data;
    try {
        data = JSON.parse(rawText);
    } catch (e) {
        console.error("RAW TOOL RESPONSE ↓↓↓");
        console.error(rawText);

        $("tool-content").innerHTML = `
            <div class="muted">
                Tool backend returned invalid JSON.<br>
                Check console for raw output.
            </div>
        `;
        return;
    }
    const output = (data.output || "").trim();

    /* -------- MINDMAP -------- */
    if (name === "mindmap") {
        const clean = sanitizeMermaid(output);

        $("tool-content").innerHTML = `
            <div class="mindmap-container">
                <div class="mermaid">${clean}</div>
            </div>
        `;

        // force fresh render
        window._mermaid.init(undefined, document.querySelectorAll(".mermaid"));

        // wait until SVG exists
        setTimeout(() => enableMindmapZoom(), 400);
        return;
    }


    /* -------- QUIZ -------- */
    if (name === "quiz") {
        const jsonStart = output.indexOf("[");
        const jsonEnd = output.lastIndexOf("]");

        if (jsonStart === -1 || jsonEnd === -1) {
            $("tool-content").innerHTML =
                "<div class='muted'>Quiz format invalid. Try again.</div>";
            console.error("Quiz raw output:", output);
            return;
        }

        const quizJson = output.slice(jsonStart, jsonEnd + 1);
        startQuiz(JSON.parse(quizJson));
        return;
    }


    /* -------- FLASHCARDS -------- */
    if (name === "flashcards") {
        const jsonStart = output.indexOf("[");
        const jsonEnd = output.lastIndexOf("]");

        if (jsonStart === -1 || jsonEnd === -1) {
            $("tool-content").innerHTML =
                "<div class='muted'>Flashcards format invalid. Try again.</div>";
            console.error("Flashcards raw output:", output);
            return;
        }

        const cardsJson = output.slice(jsonStart, jsonEnd + 1);
        startFlashcards(JSON.parse(cardsJson));
        return;
    }

    /* -------- DEFINITIONS -------- */
    if (name === "definitions") {
        $("tool-content").innerHTML = output
            .split("\n\n")
            .map(b => `<div class="glossary-card">${escapeHtml(b)}</div>`)
            .join("");
        return;
    }

    /* -------- CHEATSHEET -------- */
    if (name === "cheatsheet") {
        const sections = output.split("**").filter(Boolean);

        $("tool-content").innerHTML = sections.map(s => {
            const lines = s.split("\n").filter(l => l.trim());
            const title = lines.shift();

            return `
                <div class="cheat-tile" style="margin-bottom:12px;">
                    <b>${escapeHtml(title)}</b>
                    <ul>
                        ${lines.map(l => `<li>${escapeHtml(l.replace(/^[-•]\s*/, ""))}</li>`).join("")}
                    </ul>
                </div>
            `;
        }).join("");

        return;
    }

    /* -------- INTERVIEW -------- */
    if (name === "interview") {
        const sections = output.split("###").filter(Boolean);

        $("tool-content").innerHTML = sections.map(s => {
            const lines = s.split("\n").filter(l => l.trim());
            const title = lines.shift();

            return `
                <div class="interview-section">
                    <div class="interview-heading">
                        ${escapeHtml(title)}
                    </div>
                    <div style="white-space:pre-wrap; word-break:break-word;">
                        ${escapeHtml(lines.join("\n"))}
                    </div>
                </div>
            `;
        }).join("");

        return;
    }

    $("tool-content").innerHTML = `<pre>${escapeHtml(output)}</pre>`;
};

/* INIT */
window.onload = () => {
    loadSessions();
    if (sessionStorage.getItem("session_id")) loadDocuments();
};

(function initRightResize(){
    const handle = document.getElementById("right-resize-handle");
    const layout = document.getElementById("layout-container");
    if (!handle || !layout) return;

    let dragging = false;

    handle.onmousedown = () => dragging = true;
    window.onmouseup = () => dragging = false;

    window.onmousemove = e => {
        if (!dragging) return;
        const w = Math.max(260, window.innerWidth - e.clientX);
        layout.style.gridTemplateColumns = `260px 1fr ${w}px`;
        localStorage.setItem("rightPanelWidth", w);
    };

    const saved = localStorage.getItem("rightPanelWidth");
    if (saved) {
        layout.style.gridTemplateColumns = `260px 1fr ${saved}px`;
    }
})();
