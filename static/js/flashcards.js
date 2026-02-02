/* ============================================================
   FLASHCARDS ENGINE — Flip Animation + Navigation (fixed)
============================================================ */

let flashcards = [];
let fcIndex = 0;
let flipped = false;

function startFlashcards(cards) {
    flashcards = cards;
    fcIndex = 0;
    flipped = false;
    renderFlashcard();
}

function renderFlashcard() {
    const card = flashcards[fcIndex];
    const progress = Math.round(((fcIndex + 1) / flashcards.length) * 100);

    $("tool-content").innerHTML = `
        <div style="text-align:center;">
            <p class="muted">Flashcard ${fcIndex + 1} of ${flashcards.length}</p>

            <!-- Flashcard -->
            <div class="flashcard" id="fcCard" onclick="flipFlashcard()">
                <div class="flashcard-inner ${flipped ? 'flipped' : ''}" id="fcInner">
                    <div class="flashcard-face front">
                        <div class="card-inner">
                            <div style="font-size:1.2rem; font-weight:600;">
                                ${escapeHtml(card.front)}
                            </div>
                        </div>
                    </div>

                    <div class="flashcard-face back">
                        <div class="card-inner">
                            <div style="font-size:1.1rem;">
                                ${escapeHtml(card.back)}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Progress -->
            <div style="height:10px; width:70%; margin:16px auto; background:rgba(255,255,255,0.07); border-radius:10px;">
                <div style="height:100%; width:${progress}%; background:linear-gradient(90deg, var(--accentA), var(--accentB)); border-radius:10px;"></div>
            </div>

            <!-- Buttons -->
            <div style="display:flex; justify-content:center; gap:14px;">
                <button class="glass-btn" onclick="prevFlashcard()">Prev</button>
                <button class="glass-btn" onclick="flipFlashcard()">Flip</button>
                <button class="glass-btn" onclick="nextFlashcard()">Next</button>
            </div>
        </div>
    `;
}

function flipFlashcard() {
    flipped = !flipped;
    const card = document.getElementById("fcCard");
    if (!card) return;

    if (flipped) card.classList.add("flipped");
    else card.classList.remove("flipped");
}


function nextFlashcard() {
    if (fcIndex < flashcards.length - 1) {
        fcIndex++;
        flipped = false;
        renderFlashcard();
    }
}

function prevFlashcard() {
    if (fcIndex > 0) {
        fcIndex--;
        flipped = false;
        renderFlashcard();
    }
}
