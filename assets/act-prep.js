import { mountCalculator } from "./online-test-widgets.js";

const root = document.querySelector("#act-prep");
const preview = document.body.hasAttribute("data-preview");
const endpoint = new URL("../api/act-prep", import.meta.url);
const fallbackKey = "studybudy:act-prep:v1:sample";
const official = "https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/free-act-test-prep.html";
const escape = (text) => String(text).replace(/[&<>"']/g, (ch) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
let data;
let state;
let timer;
let key = fallbackKey;
let invite;

function readInvite() {
  const code = new URLSearchParams(location.hash.slice(1)).get("invite");
  return !preview && /^[a-zA-Z0-9_-]{32}$/.test(code || "") ? code : null;
}

function clearInvite() {
  if (!invite) return;
  invite = null;
  history.replaceState(history.state, "", location.pathname + location.search);
}

async function api(path = "", method = "GET", body = {}) {
  const response = await fetch(`${endpoint}${path}`, method === "GET" ? {} : {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(typeof error?.detail === "string" ? error.detail : "Game and Learn could not complete this action.");
  }
  return response.json();
}

function load() {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function save() {
  try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* Continue with page memory. */ }
}

function showStatus(message) {
  const status = root.querySelector("[data-status]");
  if (status) status.textContent = message;
}

const selected = () => data.sections[state.section];
const questionIDs = () => state.indices;
const question = (index = state.position) => selected().questions[questionIDs()[index]];
const groupName = () => state.section + (state.section === "Science" ? " (optional)" : "");
const letter = (index) => "ABCD"[index];
const button = (text, action, extras = "") => `<button type="button" data-act="${action}" ${extras}>${text}</button>`;

function passage(section) {
  if (!section.passage) return "";
  const [text, table] = section.passage.split("\n\nSalt concentration");
  if (!table) return `<details class="act-prep-passage" open><summary>Reading passage</summary><p>${escape(text)}</p></details>`;
  return `<details class="act-prep-passage" open><summary>Experiment and results</summary><p>${escape(text)}</p>
    <div class="act-prep-data"><table><thead><tr><th scope="col">Salt (g/L)</th><th scope="col">Sprouted by day 4</th><th scope="col">Sprouted by day 8</th></tr></thead>
    <tbody>${table.trim().split("\n").slice(1).map((line) => {
      const [salt, day4, day8] = line.trim().split(/\s+/).map(Number);
      return `<tr><th scope="row">${salt}</th><td>${day4}</td><td>${day8}</td></tr>`;
    }).join("")}</tbody></table></div></details>`;
}

function timedLabel(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function menu() {
  const access = data.unlocked ? `<p>You have access to the full practice pack.</p>
    <div class="actions">${button("Join open battle lobby", "pool", 'class="primary"')}
      ${button("Create private tournament", "create")}</div>
    ${invite ? `<div class="actions">${button("Accept private invite", "join", 'class="primary"')}</div>` : ""}
    ${data.rooms?.length ? `<ul>${data.rooms.map((room) =>
      `<li><a href="../?card-battle=${encodeURIComponent(room.id)}">Open ${room.owner ? "your" : "invited"} tournament</a>
      ${room.invite ? button("Copy invite", "copy", `data-invite="${escape(room.invite)}"`) : ""}</li>`).join("")}</ul>` : ""}` :
    preview ? "<p>Try the free sample. The full Game and Learn app supports one-time access and online battles.</p>" :
    !data.signed_in ? '<p><a href="../?act-prep=1" data-act="sign-in">Sign in to unlock the full pack and online battles.</a></p>' :
    data.price == null ? "<p>Try the free sample. Full access will open when pricing is set.</p>" :
    `<p>Unlock the full pack and online battles with one purchase of ${data.price.toLocaleString()} credits.</p>
      ${button(`Unlock for ${data.price.toLocaleString()} credits`, "purchase", 'class="primary"')}`;
  root.innerHTML = `<section class="surface"><h2>${preview ? "Free sample" : "Practice and battles"}</h2>${access}
    ${invite && state ? `<div class="actions">${button("Return to your saved drill", "return-drill")}</div>` : ""}
    ${data.custom?.length ? `<h3>Your reinforcement courses</h3><ul>${data.custom.map(({ id, section, skills }) =>
      `<li><a href="../?card-battle=${encodeURIComponent(id)}">Play ${escape(section)} vs AI</a> · ${skills.map(escape).join(", ")}</li>`).join("")}</ul>` : ""}
    <p class="act-prep-status" role="status" data-status></p></section>
    <div class="feature-grid">${Object.entries(data.sections).map(([name, section]) =>
      `<article><h2>${name}${name === "Science" ? " (optional)" : ""}</h2>
        <p>${section.questions.length} original questions in this drill. The full ACT section has ${section.count} questions in ${section.minutes} minutes.</p>
        ${name === "Math" ? "<p>Scientific calculator available.</p>" : ""}
        <div class="actions">${button("Practice", "start", `class="primary" data-section="${name}"`)}
        ${button("Timed drill", "start", `data-timed data-section="${name}"`)}</div></article>`).join("")}
        <article><h2>Writing (optional)</h2><p>One essay in 40 minutes. Use the official prompts and scoring examples to practice.</p>
          <a class="button" href="https://www.act.org/content/act/en/products-and-services/the-act/test-preparation/writing-sample-essays.html">Open Writing practice</a></article>
    </div>${!preview && data.signed_in ? '<p><a href="../?act-import=1">Import an official ACT practice section into Game and Learn</a></p>' : ""}`;
}

function run() {
  const existingCalculator = root.querySelector("[data-calculator]");
  const [skill, , prompt, choices, correct, explanation] = question();
  const locked = state.checked[state.position] === true;
  const cursor = state.position;
  const answer = state.answers[cursor];
  root.innerHTML = `<section class="surface">
    <div class="act-prep-header"><h2>${groupName()}</h2>${state.ends ? '<strong data-clock aria-label="Time remaining"></strong>' : ""}</div>
    <div class="act-prep-nav" aria-label="Questions">${questionIDs().map((_, i) =>
      button(i + 1, "select", `data-number="${i}" aria-label="Question ${i + 1}${state.answers[i] !== null ? ", answered" : ""}"
        ${i === cursor ? 'aria-current="step" class="primary"' : ""}`)).join("")}</div>
    ${passage(selected())}<p class="meta">Question ${cursor + 1} of ${questionIDs().length} · ${escape(skill)}</p>
    <h3 tabindex="-1">${escape(prompt)}</h3>
    <fieldset class="act-prep-choices" aria-label="Answer choices" ${locked ? "disabled" : ""}>
      ${choices.map((option, i) => `<label class="${locked && i === correct ? "correct" : ""}"><input type="radio" name="answer" value="${i}" ${answer === i ? "checked" : ""}>
          <span>${letter(i)}. ${escape(option)}</span></label>`).join("")}</fieldset>
    ${locked ? `<p role="status" class="feedback"><strong>${answer === correct ? "Correct." : `Correct answer ${letter(correct)}.`}</strong>
      ${escape(explanation)}</p>` : ""}
    <div class="actions act-prep-actions">
      ${button("Previous", "select", `data-number="${cursor - 1}" ${cursor === 0 ? "disabled" : ""}`)}
      ${button("Next", "select", `data-number="${cursor + 1}" ${cursor === questionIDs().length - 1 ? "disabled" : ""}`)}
      ${state.ends || locked ? "" : button("Grade and lock answer", "grade", answer === null ? "disabled" : "")}
      ${button("Submit drill", "submit", 'class="primary"')}
      ${button("Save and exit", "exit")}</div>
    ${state.section === "Math" ? '<details data-calculator><summary>Scientific calculator</summary><div></div></details>' : ""}</section>`;
  if (state.section === "Math") {
    const calculator = root.querySelector("[data-calculator]");
    if (existingCalculator) calculator.replaceWith(existingCalculator);
    else mountCalculator(calculator.firstElementChild.nextElementSibling, "scientific");
  }
  updateClock();
}

function results() {
  const rows = questionIDs().map((id, i) => {
    const [skill, , prompt, choices, correct, explanation] = question(i);
    return { id, skill, prompt, choices, correct, explanation, answer: state.answers[i] };
  });
  const missed = rows.filter((row) => row.answer !== row.correct);
  const built = data.custom?.find((course) => course.attempt === state.attempt?.replaceAll("-", ""));
  root.innerHTML = `<section class="surface"><h2>${groupName()} results</h2>
    <p>${rows.length - missed.length} of ${rows.length} correct (${Math.round(100 * (rows.length - missed.length) / rows.length)}%).</p>
    ${state.expired ? "<p>Time expired. Your saved answers have been scored.</p>" : ""}
    ${missed.length ? `<h3>Skills to revisit</h3><p>${[...new Set(missed.map(({ skill }) => skill))].map(escape).join(" · ")}</p>` :
      "<p>You answered every question correctly.</p>"}
    ${passage(selected())}
    ${missed.map(({ skill, prompt, choices, correct, explanation, answer }) =>
      `<article class="act-prep-review"><strong>${escape(skill)}</strong><p>${escape(prompt)}</p>
        <p>Your answer ${answer === null ? "—" : `${letter(answer)}. ${escape(choices[answer])}`}</p>
        <details><summary>Answer and explanation</summary><p>${letter(correct)}. ${escape(choices[correct])}</p><p>${escape(explanation)}</p></details></article>`).join("")}
    <div class="actions">${missed.length ? button("Retry missed questions", "retry", `data-indices="${missed.map(({ id }) => id).join(",")}"`) : ""}
      ${button("Choose another section", "menu", 'class="primary"')}</div>
    ${built ? `<div class="act-prep-actions"><a class="button" href="../?card-battle=${encodeURIComponent(built.id)}">Open your reinforcement course</a></div>` :
      missed.length && data.unlocked && data.reinforcement_price != null ? `<div class="act-prep-actions">
      <h3>Reinforce your misses in a solo battle</h3><p>Build a course with new questions on the skills you missed and play against AI.</p>
      ${button(`Build for ${data.reinforcement_price.toLocaleString()} credits`, "reinforce")}
      <p class="act-prep-status" data-status role="status"></p></div>` : ""}
    <p><a href="${official}">More practice and explanations from ACT</a></p></section>`;
}

function updateClock() {
  if (!state?.ends || state.finished || state.exited) return;
  const seconds = Math.max(0, Math.ceil((state.ends - Date.now()) / 1000));
  if (!seconds) finish(true);
  else {
    const clock = root.querySelector("[data-clock]");
    if (clock) clock.textContent = timedLabel(seconds);
  }
}

function render() {
  clearInterval(timer);
  if (!state || invite) menu();
  else if (state.finished) results();
  else if (state.exited) {
    root.innerHTML = `<section class="surface"><h2>${groupName()} drill saved</h2>
      ${state.ends ? '<p>The timer continues while you are away.</p>' : ""}
      <div class="actions">${button("Resume", "resume", 'class="primary"')}${button("Discard drill", "discard")}</div></section>`;
  } else {
    run();
    if (state.ends && !state.finished) timer = setInterval(updateClock, 250);
  }
}

function start(section, timed, indices = data.sections[section].questions.map((_, i) => i)) {
  const drill = data.sections[section];
  state = { section, position: 0, finished: false, indices, attempt: crypto.randomUUID(), answers: indices.map(() => null),
    checked: indices.map(() => false),
    ends: timed ? Date.now() + Math.round(60000 * drill.minutes * indices.length / drill.count) : null };
  save();
  render();
}

function finish(expired = false) {
  state.finished = true;
  state.expired = expired;
  save();
  render();
}

root.addEventListener("change", (event) => {
  if (event.target.name !== "answer" || state.finished || state.checked[state.position]) return;
  if (state.ends && Date.now() >= state.ends) {
    finish(true);
    return;
  }
  state.answers[state.position] = Number(event.target.value);
  root.querySelector(`[data-act="select"][data-number="${state.position}"]`)
    ?.setAttribute("aria-label", `Question ${state.position + 1}, answered`);
  const grade = root.querySelector('[data-act="grade"]');
  if (grade) grade.disabled = false;
  save();
});

root.addEventListener("click", async (event) => {
  const control = event.target.closest("[data-act]");
  if (!control) return;
  const action = control.dataset.act;
  if (action === "sign-in") {
    sessionStorage.setItem("studybudy:act-prep-invite", invite || "");
    return;
  }
  if (action === "return-drill") {
    clearInvite();
    render();
    return;
  }
  if (state?.ends && !state.finished && Date.now() >= state.ends) {
    finish(true);
    return;
  }
  if (action === "start") {
    if (invite && state && !confirm("Start a new drill and replace the saved one?")) return;
    clearInvite();
    start(control.dataset.section, control.hasAttribute("data-timed"));
  }
  if (action === "select") { state.position = Number(control.dataset.number); save(); run(); root.querySelector("h3").focus(); }
  if (action === "grade") { state.checked[state.position] = true; save(); run(); root.querySelector(".feedback").setAttribute("tabindex", "-1"); root.querySelector(".feedback").focus(); }
  if (action === "submit") {
    const unanswered = state.answers.filter((answer) => answer === null).length;
    if (!unanswered || confirm(`Submit with ${unanswered} unanswered?`)) finish();
  }
  if (action === "retry") start(state.section, false, control.dataset.indices.split(",").map(Number));
  if (action === "resume" || action === "exit") { state.exited = action === "exit"; save(); render(); }
  if (action === "menu" || (action === "discard" && confirm("Discard this drill?"))) { state = null; save(); render(); }
  if (!["purchase", "pool", "create", "join", "copy", "reinforce"].includes(action)) return;
  control.disabled = true;
  try {
    if (action === "purchase") {
      if (!confirm(`Make a one-time purchase for ${data.price.toLocaleString()} credits?`)) return;
      data = await api("/purchase", "POST", { price: data.price });
      key = `studybudy:act-prep:v1:${data.storage_key}`;
      render();
      if (invite) showStatus("Access unlocked. Select Accept private invite to join.");
    } else if (action === "reinforce") {
      if (!confirm(`Spend ${data.reinforcement_price.toLocaleString()} credits on a private reinforcement course?`)) return;
      if (!state.attempt) { state.attempt = crypto.randomUUID(); save(); }
      const result = await api("/reinforcement", "POST", { attempt: state.attempt, section: state.section,
        indices: state.indices, answers: state.answers, price: data.reinforcement_price });
      control.textContent = "Open your reinforcement course";
      location.href = `../?card-battle=${encodeURIComponent(result.id)}`;
    } else if (action === "copy") {
      const link = new URL(location.href);
      link.search = "";
      link.hash = new URLSearchParams({ invite: control.dataset.invite });
      await navigator.clipboard.writeText(link.href);
      showStatus("Private tournament invite copied.");
    } else {
      const result = await api(`/rooms/${action}`, "POST", action === "join" ? { invite } : {});
      location.href = `../?card-battle=${encodeURIComponent(result.id)}`;
    }
  } catch (error) { showStatus(error.message); }
  finally { control.disabled = false; }
});

window.addEventListener("hashchange", () => {
  invite = readInvite();
  if (data) render();
});

async function initialize() {
  try {
    invite = readInvite();
    if (preview) {
      const response = await fetch(new URL("./act-prep.json", import.meta.url));
      if (!response.ok) throw new Error("Sample questions could not be loaded.");
      data = { sections: await response.json() };
    } else data = await api();
    if (data.storage_key) key = `studybudy:act-prep:v1:${data.storage_key}`;
    state = load();
    if (state && (!data.sections[state.section] || !Array.isArray(state.indices) ||
        !state.indices.every((id) => data.sections[state.section].questions[id]))) state = null;
    render();
  } catch (error) { root.innerHTML = `<p role="alert">${escape(error.message)}</p>`; }
}

void initialize();
