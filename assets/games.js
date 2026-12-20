import { bindGameAudio } from "./game-audio.js";

const styles = document.createElement("link");
styles.rel = "stylesheet";
styles.href = new URL("./study-games.css", import.meta.url).href;
document.head.append(styles);

const modes = [
  { key: "grid", label: "Topic Grid" },
  { key: "ladder", label: "Recall Ladder" },
  { key: "flash", label: "Flashcards" },
];

export function mountStudyGames(root, pack, sourceButton, { checkpoints = [], arcade = false } = {}) {
  const play = bindGameAudio(root);
  const escape = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );
  const ladder = pack.rounds
    .map((q, index) => ({ q, index }))
    .sort((a, b) => a.q.level - b.q.level);
  const groups = new Map();
  pack.rounds.forEach((q, index) => {
    if (!groups.has(q.topic)) groups.set(q.topic, []);
    groups.get(q.topic).push(index);
  });
  const syncErrors = modes.map(() => "");
  let mode = 0,
    score = 0,
    current = null,
    step = 0,
    answer = null,
    card = 0,
    revealed = false,
    known = 0,
    misses = 0,
    roundId;
  let used = new Set(),
    assists = new Set(),
    hiddenChoices = new Set(),
    clue = "";
  const button = (content, action, index, attrs) =>
    `<button type="button" data-game="${action}" data-index="${index}" ${attrs}>${content}</button>`;
  const btn = (label, action, index = "", extra = "") =>
    button(escape(label), action, index, extra);
  const points = (q) => q.level * 100;

  root.innerHTML = `<div class="study-game-layout">
    <div class="actions game-tabs" role="group" aria-label="Study games">
      ${modes.map(({ label }, index) => btn(label, "mode", index, 'aria-controls="study-game-body"')).join("")}
    </div>
    <div class="bar game-progress">
      <p class="meta game-position"></p><strong class="game-tally"></strong>
      <div class="game-meter" role="progressbar" aria-valuemin="0"><span></span></div>
    </div>
    <div>
      <div class="game-body" id="study-game-body"></div>
      <div class="game-sync-actions">
        <p class="meta game-sync" role="status"></p>
        ${btn("Retry sync", "sync", "", "hidden")}
      </div>
    </div>
  </div>`;
  const tabs = root.querySelectorAll(".game-tabs button");
  const position = root.querySelector(".game-position");
  const tally = root.querySelector(".game-tally");
  const meter = root.querySelector(".game-meter");
  const fill = meter.firstElementChild;
  const scene = root.querySelector(".game-body");
  const syncMessage = root.querySelector(".game-sync");
  const retry = root.querySelector("[data-game=sync]");

  function reset(next = mode) {
    mode = next;
    score = 0;
    step = 0;
    answer = null;
    card = 0;
    revealed = false;
    known = 0;
    misses = 0;
    used = new Set();
    assists = new Set();
    hiddenChoices = new Set();
    clue = "";
    current = mode === 1 ? ladder[0].index : null;
    roundId = crypto.randomUUID();
  }
  const snapshot = () => ({
    roundId, score, current, step, answer, card, revealed, known, misses, clue,
    used: [...used], assists: [...assists], hiddenChoices: [...hiddenChoices],
  });
  function restore(next) {
    reset(next);
    const state = checkpoints[mode]?.state;
    if (!state || !Array.isArray(state.used) || !Array.isArray(state.assists) ||
        !Array.isArray(state.hiddenChoices) || typeof state.roundId !== "string") return;
    ({ roundId, score, current, step, answer, card, revealed, known, misses, clue } = state);
    used = new Set(state.used);
    assists = new Set(state.assists);
    hiddenChoices = new Set(state.hiddenChoices);
  }
  function renderSync() {
    syncMessage.textContent = syncErrors[mode];
    retry.hidden = !syncErrors[mode];
  }
  function save() {
    const index = mode;
    const checkpoint = checkpoints[index];
    if (!checkpoint) return;
    const state = snapshot();
    checkpoint.state = state;
    syncErrors[index] = "";
    checkpoint.save(state).catch((error) => {
      if (!root.isConnected || checkpoint.state !== state) return;
      syncErrors[index] = error.message;
      if (mode === index) renderSync();
    });
  }
  function prompt(q) {
    const options = q.choices.map((value, index) => {
      if (hiddenChoices.has(index)) return "";
      const correct = answer !== null && index === q.correctIndex;
      const wrong = answer !== null && index === answer && !correct;
      const mark = correct ? "Answer key" : wrong ? "Your choice" : "";
      return button(
        `<span class="game-option-letter" aria-hidden="true">${"ABCD"[index]}</span>
         <span class="game-option-text">${escape(value)}</span>
         ${mark ? `<small class="game-option-mark" aria-hidden="true">${mark}</small>` : ""}`,
        "answer", index, `class="${correct ? "correct" : wrong ? "wrong" : ""}"
        ${answer === null ? "" : "disabled"} ${mark ? `aria-description="${mark}"` : ""}`,
      );
    }).join("");
    const assistButtons = [
      ["Trim choices", "trim"],
      ["Coach line", "coach"],
      ["Find the source", "source"],
    ];
    const correct = answer === q.correctIndex;
    const next = mode === 0 ? "Back to the board" : step + 1 === ladder.length ? "See ladder results" : "Next rung";
    return `<section class="game-question">
      <div class="game-question-meta">
        <p class="eyebrow">${escape(q.topic)}</p>
        ${mode === 0 ? `<span>${points(q)} points available</span>` : ""}
      </div>
      <h2 tabindex="-1">${escape(q.question)}</h2>
      ${mode === 1 && answer === null ? `<div class="actions game-assists" role="group" aria-label="One-use study assists">
        ${assistButtons.map(([label, key]) => btn(label, key, "", assists.has(key) ? "disabled" : "")).join("")}
      </div>` : ""}
      ${clue && answer === null ? `<p class="feedback game-hint" tabindex="-1">${escape(clue)}</p>` : ""}
      <div class="game-options" role="group" aria-label="Answer choices">${options}</div>
      ${answer === null ? "" : `<section class="feedback game-result ${correct ? "game-result-correct" : "game-result-review"}"
        tabindex="-1" aria-labelledby="study-answer-result"
        aria-describedby="${correct ? "" : "study-answer-key "}study-answer-explanation">
        <div class="game-result-title">
          <strong id="study-answer-result">${correct ? "Correct" : "Review this one"}</strong>
          ${correct && mode === 0 ? `<span>+${points(q)} points</span>` : ""}
        </div>
        ${correct ? "" : `<p id="study-answer-key"><strong>Correct answer</strong> · ${escape(q.choices[q.correctIndex])}</p>`}
        <p id="study-answer-explanation">${escape(q.explanation)}</p>
        ${sourceButton(q.source)}
      </section>
      <div class="actions game-continue">${btn(next, "next", "", 'class="game-primary"')}</div>`}
    </section>`;
  }
  function completion(title, detail, label) {
    return `<section class="game-complete">
      <span class="game-complete-mark" aria-hidden="true">✓</span>
      <h2 tabindex="-1">${title}</h2><p>${detail}</p>
      ${btn(label, "reset", "", 'class="game-primary"')}
    </section>`;
  }
  function board() {
    const columns = [...groups].map(([topic, indexes]) => `<section class="board-column">
      <h3>${escape(topic)}</h3>
      ${indexes.map((index) => {
        const value = points(pack.rounds[index]);
        const done = used.has(index);
        return button(`<span>${value}</span><small aria-hidden="true">${done ? "Done" : "pts"}</small>`,
          "pick", index, `aria-label="${escape(topic)}, ${value} points" ${done ? 'disabled aria-description="Answered"' : ""}`);
      }).join("")}
    </section>`).join("");
    return `<section class="game-board">
      <h2 tabindex="-1">Choose a prompt</h2>
      ${arcade ? '<p class="meta">Finish the board to earn credit toward a Signal Run character.</p>' : ""}
      <div class="board">${columns}</div>
    </section>`;
  }
  function flashcard(item) {
    return `<section class="game-card-stage">
      <div class="flash-card" data-revealed="${revealed}">
        <h2 tabindex="-1">${escape(item.term)}</h2>
        ${revealed ? `<section class="game-definition" tabindex="-1" aria-labelledby="study-definition-label" aria-describedby="study-definition">
          <h3 id="study-definition-label" class="eyebrow">Definition</h3>
          <p id="study-definition">${escape(item.definition)}</p>
          ${sourceButton(item.source)}
        </section>` : "<p>Say or write the definition from memory.</p>"}
      </div>
      <div class="actions game-continue">${revealed
        ? btn("Got it", "known", "", 'class="game-primary"') + btn("Review again", "miss")
        : btn("Reveal definition", "reveal", "", 'class="game-primary"')}</div>
    </section>`;
  }
  function render(action = "") {
    let body, label, summary, completed, total;
    if (mode === 0) {
      total = pack.rounds.length;
      completed = used.size;
      label = `${completed} of ${total} prompts answered`;
      summary = `${score} points`;
      body = current !== null
        ? prompt(pack.rounds[current])
        : completed === total
          ? completion("Board complete", "Revisit the topics that cost points, then try from memory again.", "Play again")
          : board();
    } else if (mode === 1) {
      total = ladder.length;
      completed = used.size;
      label = step < total ? `Rung ${step + 1} of ${total}` : `${total} of ${total} rungs finished`;
      summary = `${score} correct · ${assists.size} of 3 assists used`;
      body = step >= total
        ? completion("Ladder complete", `You answered ${score} of ${total} prompts correctly.`, "Run the ladder again")
        : `<div class="ladder" role="list" aria-label="Rungs">${ladder.map((_, i) =>
          `<span role="listitem" class="${i === step ? "here" : i < step ? "done" : ""}"
            ${i === step ? 'aria-current="step"' : ""}>${i + 1}</span>`).join("")}</div>${prompt(pack.rounds[current])}`;
    } else {
      total = pack.cards.length;
      completed = card;
      label = card < total ? `Card ${card + 1} of ${total}` : `${total} of ${total} cards reviewed`;
      const item = pack.cards[card];
      const results = `${known} recalled · ${misses} to reinforce`;
      summary = item ? results : "";
      body = item ? flashcard(item) : completion("Flashcards complete", results, "Start again");
    }
    root.dataset.studyMode = modes[mode].key;
    tabs.forEach((tab, index) => tab.setAttribute("aria-pressed", index === mode));
    position.textContent = label;
    tally.textContent = summary;
    meter.setAttribute("aria-label", `${modes[mode].label} progress`);
    meter.setAttribute("aria-valuemax", total);
    meter.setAttribute("aria-valuenow", completed);
    fill.style.transform = `scaleX(${completed / total})`;
    scene.dataset.transition = action;
    scene.innerHTML = body;
    renderSync();
  }
  function focus(target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function click(event) {
    const b = event.target.closest("[data-game]");
    if (!b || b.disabled) return;
    const value = Number(b.dataset.index),
      action = b.dataset.game;
    const q = pack.rounds[current];
    if (action === "mode") {
      if (value === mode) return;
      restore(value);
      play("select");
      render(action);
      root.scrollTop = 0;
      focus(b);
      return;
    } else if (action === "sync") {
      save();
      renderSync();
      focus(scene.querySelector("h2"));
      return;
    } else if (action === "reset") {
      reset();
      play("select");
    } else if (action === "pick") {
      current = value;
      answer = null;
      play("select");
    } else if (action === "answer") {
      answer = value;
      used.add(current);
      const correct = value === q.correctIndex;
      if (correct) score += mode === 0 ? points(q) : 1;
      play(correct ? "correct" : "wrong");
    } else if (action === "next") {
      answer = null;
      hiddenChoices.clear();
      clue = "";
      if (mode === 0) current = null;
      else {
        step++;
        current = ladder[step]?.index;
      }
      const complete = (mode === 0 && used.size === pack.rounds.length) ||
        (mode === 1 && step === ladder.length);
      play(complete ? "complete" : "select");
    } else if (action === "trim") {
      assists.add("trim");
      const wrong = q.choices
        .map((_, index) => index)
        .filter((index) => index !== q.correctIndex);
      hiddenChoices = new Set(wrong.slice(0, wrong.length - 1));
      clue = "Two choices remain. Compare them against the rule you remember.";
      play("assist");
    } else if (action === "coach") {
      assists.add("coach");
      clue = q.hint;
      play("assist");
    } else if (action === "source") {
      assists.add("source");
      clue = `${q.topic} · ${q.source.label || "Source"} · p. ${q.source.page}`;
      play("assist");
    } else if (action === "reveal") {
      revealed = true;
      play("reveal");
    } else if (action === "known" || action === "miss") {
      if (action === "known") known++;
      else misses++;
      card++;
      revealed = false;
      play(action === "known" ? "correct" : "wrong");
      if (card === pack.cards.length) play("complete", 0.24);
    }
    save();
    render(action);
    const target = {
      answer: ".game-result",
      trim: ".game-hint",
      coach: ".game-hint",
      source: ".game-hint",
      reveal: ".game-definition",
    }[action] ?? "h2";
    focus(scene.querySelector(target));
  }
  restore(0);
  render();
  root.addEventListener("click", click);
}
