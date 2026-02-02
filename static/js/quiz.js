/* ============================================================
   QUIZ ENGINE — FIXED LOGIC (index-based, reliable)
============================================================ */

let quizData = [];
let quizIndex = 0;
let quizScore = 0;

function startQuiz(data) {
    quizData = data;
    quizIndex = 0;
    quizScore = 0;
    renderQuizQuestion();
}

function renderQuizQuestion() {
    const q = quizData[quizIndex];

    $("tool-content").innerHTML = `
        <div style="padding:18px;">
            <h3 style="margin-bottom:12px;">Question ${quizIndex + 1}</h3>
            <p style="margin-bottom:18px;">${escapeHtml(q.question)}</p>

            <div id="quiz-options">
                ${q.options.map((opt, idx) => `
                    <button
                        class="quiz-btn gradient-stroke"
                        data-idx="${idx}"
                        onclick="selectQuizOption(${idx})">
                        ${escapeHtml(opt)}
                    </button>
                `).join("")}
            </div>

            <div style="margin-top:16px; text-align:right;">
                <button class="glass-btn" onclick="nextQuizQuestion()">Next</button>
            </div>
        </div>
    `;

    // normalize answer → index
    window.correctIndex =
        typeof q.answer === "number"
            ? q.answer
            : q.options.indexOf(q.answer);
}

function selectQuizOption(selectedIdx) {
    const q = quizData[quizIndex];
    const buttons = document.querySelectorAll(".quiz-btn");

    buttons.forEach(b => b.disabled = true);

    if (selectedIdx === window.correctIndex) {
        buttons[selectedIdx].classList.add("correct");
        quizScore++;
    } else {
        buttons[selectedIdx].classList.add("wrong");
        if (buttons[window.correctIndex]) {
            buttons[window.correctIndex].classList.add("correct");
        }
    }
}

function nextQuizQuestion() {
    quizIndex++;
    if (quizIndex >= quizData.length) {
        showQuizResults();
    } else {
        renderQuizQuestion();
    }
}

function showQuizResults() {
    const percent = Math.round((quizScore / quizData.length) * 100);

    $("tool-content").innerHTML = `
        <div style="text-align:center; padding:24px;">
            <div style="
                width:140px;
                height:140px;
                border-radius:50%;
                margin:auto;
                background: conic-gradient(
                    var(--accentA) ${percent}%,
                    rgba(255,255,255,0.08) ${percent}%
                );
                display:flex;
                align-items:center;
                justify-content:center;
                font-size:2rem;
                font-weight:700;">
                ${quizScore}/${quizData.length}
            </div>

            <h2 style="margin-top:18px;">Quiz Completed</h2>
            <p class="muted">You got ${quizScore} correct.</p>
        </div>
    `;
}
