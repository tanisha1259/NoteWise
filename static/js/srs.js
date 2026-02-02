/* ============================================================
   SRS ENGINE (SM-2) — Short, Clean & Modular
============================================================ */

let SRS_ALL = [];
let SRS_DUE = [];
let SRS_INDEX = 0;

/* -----------------------
   Create Card IDs
------------------------ */
function hashID(str) {
    let h = 2166136261 >>> 0;
    for (let c of str) {
        h ^= c.charCodeAt(0);
        h = Math.imul(h, 16777619);
    }
    return "card_" + (h >>> 0).toString(36);
}

/* -----------------------
   Convert Flashcards → SRS format
------------------------ */
function convertToSrs(cards) {
    return cards.map(c => ({
        id: hashID(c.front + "::" + c.back),
        front: c.front,
        back: c.back,
        easiness: 2.5,
        interval: 0,
        repetitions: 0,
        nextReview: null,
        lastReviewed: null
    }));
}

/* -----------------------
   Load saved SRS from server
------------------------ */
async function srsLoad() {
    try {
        const res = await fetch("/srs/load");
        return (await res.json()).cards || [];
    } catch {
        return [];
    }
}

/* -----------------------
   Save SRS state
------------------------ */
async function srsSave() {
    await fetch("/srs/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cards: SRS_ALL })
    });

    $("tool-content").innerHTML = `
        <div class="glass card" style="text-align:center;">
            <h3>Progress Saved</h3>
            <p class="muted">Your schedule is updated.</p>
        </div>
    `;
}

/* -----------------------
   SM-2 Algorithm
------------------------ */
function sm2(card, quality) {
    quality = Math.max(0, Math.min(5, quality));

    if (quality < 3) {
        card.repetitions = 0;
        card.interval = 1;
    } else {
        if (card.repetitions === 0) card.interval = 1;
        else if (card.repetitions === 1) card.interval = 6;
        else card.interval = Math.round(card.interval * card.easiness);

        card.repetitions++;
    }

    // Easiness factor
    card.easiness = Math.max(
        1.3,
        card.easiness + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))
    );

    // Next review date
    const next = new Date();
    next.setUTCDate(next.getUTCDate() + Math.max(1, card.interval));

    card.nextReview = next.toISOString();
    card.lastReviewed = new Date().toISOString();
    return card;
}

/* -----------------------
   Start SRS Review from Flashcards
------------------------ */
async function startSrsFromFlashcards(cards) {
    const raw = convertToSrs(cards);
    const saved = await srsLoad();

    // merge
    const map = {};
    saved.forEach(c => (map[c.id] = c));

    SRS_ALL = raw.map(c => (map[c.id] ? { ...c, ...map[c.id] } : c));

    calculateDueCards();
    renderSrsCard();
}

/* -----------------------
   Determine due cards
------------------------ */
function calculateDueCards() {
    const today = new Date().toISOString().slice(0, 10);

    SRS_DUE = SRS_ALL.filter(card => {
        if (!card.nextReview) return true;
        return card.nextReview.slice(0, 10) <= today;
    });

    SRS_INDEX = 0;

    if (SRS_DUE.length === 0) {
        $("tool-content").innerHTML = `
            <div class="glass card" style="text-align:center;">
                <h3>No cards due today 🎉</h3>
                <button class="glass-btn" onclick="startFullSrsReview()">Review All</button>
            </div>
        `;
    }
}

/* -----------------------
   Optional: Full Review
------------------------ */
function startFullSrsReview() {
    SRS_DUE = [...SRS_ALL];
    SRS_INDEX = 0;
    renderSrsCard();
}

/* -----------------------
   Render the current card
------------------------ */
function renderSrsCard() {
    if (SRS_INDEX >= SRS_DUE.length) {
        $("tool-content").innerHTML = `
            <div class="glass card" style="text-align:center;">
                <h3>Review Complete 🎉</h3>
                <button class="glass-btn" onclick="srsSave()">Save Progress</button>
            </div>
        `;
        return;
    }

    const card = SRS_DUE[SRS_INDEX];

    $("tool-content").innerHTML = `
        <div class="glass card" style="text-align:center;">

            <p class="muted">Card ${SRS_INDEX + 1} of ${SRS_DUE.length}</p>

            <h4 style="margin-bottom:14px;">${escapeHtml(card.front)}</h4>

            <button class="glass-btn" onclick="showSrsBack()">Show Answer</button>

            <div id="srs-back" style="display:none; margin-top:14px;">
                <div class="glass card">${escapeHtml(card.back)}</div>
            </div>

            <p class="muted" style="margin-top:20px;">How well did you recall?</p>

            <div style="display:flex; justify-content:center; gap:10px; margin-top:10px;">
                <button class="glass-btn" onclick="gradeSrs(0)">Again</button>
                <button class="glass-btn" onclick="gradeSrs(3)">Hard</button>
                <button class="glass-btn" onclick="gradeSrs(4)">Good</button>
                <button class="glass-btn" onclick="gradeSrs(5)">Easy</button>
            </div>
        </div>
    `;
}

function showSrsBack() {
    $("srs-back").style.display = "block";
}

/* -----------------------
   Grade current card
------------------------ */
function gradeSrs(q) {
    const updated = sm2(SRS_DUE[SRS_INDEX], q);

    // update in master list
    SRS_ALL = SRS_ALL.map(c => (c.id === updated.id ? updated : c));

    SRS_INDEX++;
    renderSrsCard();
}
