import { drawPilot, paint } from "./platformer-art.js";
import { RunEffects } from "./platformer-effects.js";
import { bindGamepad, gamepad } from "./game-controls.js";
import { bindGameAudio } from "./game-audio.js";
import {
  CRYSTALS_PER_LEVEL,
  BOOSTS,
  MAX_HULL,
  SignalRun,
  VIEW_HEIGHT,
  bossDifficulty,
} from "./platformer-engine.js";
import { bonusWorlds, worlds } from "./platformer-worlds.js";

const bindings = [
  { action: "left", label: "Move left", keys: ["ArrowLeft", "a"] },
  { action: "right", label: "Move right", keys: ["ArrowRight", "d"] },
  { action: "jump", label: "Jump", keys: [" ", "ArrowUp", "w"] },
  { action: "fire", label: "Fire (hold)", keys: ["x", "j"] },
  { action: "open", label: "Open a nearby crystal", keys: ["e"] },
  { action: "down", label: "Drop into a nearby tunnel", keys: ["ArrowDown", "s"] },
  { action: "pause", label: "Pause or resume", keys: ["p"] },
];
const commands = new Map(bindings.flatMap(({ action, keys }) => keys.map((key) => [key, action])));
const keyLabels = {
  ArrowLeft: "Left Arrow", ArrowRight: "Right Arrow", ArrowUp: "Up Arrow",
  ArrowDown: "Down Arrow", " ": "Space",
};
const active = (phase) => phase === "route" || phase === "boss";
const STEP = 1 / 120;
const MAX_FRAME = 1 / 15;
const MAX_CANVAS_PIXELS = 1_600_000;
const escape = (text) => String(text).replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const button = (label, action, extra = "") =>
  `<button type="button" class="primary" data-run="${action}" ${extra}>${escape(label)}</button>`;
const trainingLabels = { exam: "Practice exam", grid: "Topic Grid", campaign: "Signal Run campaign" };
const fields = ["level", "lives", "phase", "time", "crystal", "answers", "tunnelAnswer", "boss",
  "enemies", "boosts", "player", "shots", "threats", "cooldown", "checkpointBoosts", "log"];

function mapRunQuestions(state, transform) {
  const mapTunnel = (entry) => entry ? { ...entry, entries: entry.entries.map(transform) } : null;
  return {
    ...state,
    answers: state.answers.map(transform),
    tunnelAnswer: mapTunnel(state.tunnelAnswer),
    log: state.log.map((level) => ({
      ...level, answers: level.answers.map(transform), tunnel: mapTunnel(level.tunnel),
    })),
  };
}

export function mountPlatformer(root, options) {
  const { grade, sourceButton, saveOutfit, clearLevel, checkpoint } = options;
  const play = bindGameAudio(root);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const effects = new RunEffects(motion.matches);
  const run = new SignalRun(Math.random, cue);
  function cue(kind, x, y, target) {
    play(kind);
    effects.cue(kind, run, x, y, target);
  }
  const progress = options.progress;
  let deck = options.deck;
  let challenges = options.challenges;
  let tunnelEntries = [];
  let runId = crypto.randomUUID();
  let isCampaign = true;
  let savedClear = false;
  let loot = [];
  let lockerOpen = false;
  let paused = false;
  let syncError = "";
  let outfitError = "";
  let clearError = "";
  let pendingClear = false;
  let pendingOutfit = false;
  let lastSave = 0;
  let lastTime = null;
  let stepTime = 0;
  let paintTime = 0;
  let frameId = 0;
  let dirty = true;
  let size;
  let currentPhase = null;
  let lastHud = "";
  let submitting = false;
  let stickX = 0, stickY = 0;
  const pressed = new Set();
  const queued = new Set();
  const touchHeld = new Set();
  const events = new AbortController();
  const listen = { signal: events.signal };

  run.equip(progress.character, progress.accessory);
  let saved = checkpoint.state;
  if (saved?.version === 2) {
    const questions = new Map(options.savedQuestions.map((question) => [question.index, question]));
    const lookup = (index) => {
      const question = questions.get(index);
      if (!question) throw new Error("Saved question unavailable");
      return question;
    };
    const expand = (entry) => ({ ...entry, question: lookup(entry.question) });
    try {
      saved = {
        ...saved,
        version: 1,
        run: mapRunQuestions(saved.run, expand),
        deck: saved.deck.map(lookup),
        challenges: saved.challenges.map(lookup),
        tunnelEntries: saved.tunnelEntries.map(expand),
      };
    } catch {
      saved = null;
    }
  }
  if (saved?.version === 1 && saved.run?.player && Array.isArray(saved.run.answers) &&
      worlds[saved.run.level] && typeof saved.runId === "string" &&
      saved.deck?.length && saved.challenges?.length &&
      (!saved.bonus || (saved.character === progress.character && bonusWorlds[progress.character]))) {
    run.reset(saved.run.level, saved.bonus);
    for (const key of fields) if (Object.hasOwn(saved.run, key)) run[key] = saved.run[key];
    ({ deck, challenges, tunnelEntries, runId, isCampaign, savedClear, loot } = saved);
    paused = active(run.phase);
  }

  root.innerHTML = `
    <header class="run-header">
      <div><p class="run-level"></p><h2 class="run-world"></h2></div>
      <div class="run-meters">
        <div class="run-readout run-crystals"><span>Crystals <b></b></span><div class="run-pips" aria-hidden="true"></div></div>
        <div class="run-readout run-hull"><span>Hull <b></b></span><div class="run-pips" aria-hidden="true"></div></div>
        <div class="run-readout run-lives"><span>Lives <b></b></span></div>
        <div class="run-menu">
          <button type="button" class="run-key-button" data-run="keys" aria-haspopup="dialog">Keyboard controls</button>
          <button type="button" data-run="locker">Locker &amp; routes</button>
          <button type="button" data-run="pause">Pause</button>
        </div>
      </div>
    </header>
    <div class="run-stage">
      <canvas class="run-canvas" tabindex="0" aria-label="Signal Run platforming area" aria-describedby="run-keys"></canvas>
      <div class="run-boss" hidden><div><strong></strong><span></span></div><meter min="0" aria-label="Boss hull"></meter></div>
      <div class="run-panel" role="region" aria-labelledby="run-panel-title" hidden></div>
    </div>
    <div class="run-toolbar">
      <p class="run-powers"></p><p class="run-hint" hidden></p><p class="run-patrol" hidden></p>
    </div>
    ${gamepad("Signal Run", [["jump", "Jump"], ["fire", "Fire"], ["open", "Crystal"], ["down", "Drop"]])}
    <p id="run-keys" hidden>Open Keyboard controls for the full key guide. Use Tab to reach the guide.</p>
    <dialog class="run-key-guide" aria-labelledby="run-key-title">
      <h3 id="run-key-title">Keyboard controls</h3>
      <p>Use these keys while the playfield is focused.</p>
      <dl>${bindings.map(({ label, keys }) => `<div><dt>${label}</dt><dd>
        ${keys.map((key) => `<kbd>${keyLabels[key] ?? key.toUpperCase()}</kbd>`).join(" <span>or</span> ")}
      </dd></div>`).join("")}</dl>
      <form method="dialog"><button type="submit" class="primary" autofocus>Close controls</button></form>
    </dialog>
    <p class="run-sync" role="status" hidden></p>`;

  const canvas = root.querySelector(".run-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const panel = root.querySelector(".run-panel");
  const keyGuide = root.querySelector(".run-key-guide");
  const keyButton = root.querySelector('[data-run="keys"]');
  const pauseButton = root.querySelector('[data-run="pause"]');
  const lockerButton = root.querySelector('[data-run="locker"]');
  const pad = root.querySelector(".game-pad");
  const controls = [...pad.querySelectorAll("[data-pad]")];
  const resetPad = bindGamepad(pad, {
    move(x, y) { stickX = x; stickY = y; },
    press(action) { touchHeld.add(action); queued.add(action); },
    release(action) { touchHeld.delete(action); },
  }, events.signal);
  const bossMeter = root.querySelector(".run-boss");
  const bossName = bossMeter.querySelector("strong");
  const bossValue = bossMeter.querySelector("span");
  const bossGauge = bossMeter.querySelector("meter");
  const levelLabel = root.querySelector(".run-level");
  const worldLabel = root.querySelector(".run-world");
  const crystalLabel = root.querySelector(".run-crystals b");
  const hullLabel = root.querySelector(".run-hull b");
  const livesLabel = root.querySelector(".run-lives b");
  const crystalPips = root.querySelector(".run-crystals .run-pips");
  const hullPips = root.querySelector(".run-hull .run-pips");
  const powersLabel = root.querySelector(".run-powers");
  const hintLabel = root.querySelector(".run-hint");
  const patrolMeter = root.querySelector(".run-patrol");
  const syncStatus = root.querySelector(".run-sync");
  const canUseLocker = () => ["ready", "complete", "game-over"].includes(run.phase);
  crystalPips.innerHTML = "<i></i>".repeat(CRYSTALS_PER_LEVEL);
  hullPips.innerHTML = "<i></i>".repeat(MAX_HULL);

  function persist() {
    if (!root.isConnected) return;
    lastSave = performance.now();
    const reference = (entry) => ({ ...entry, question: entry.question.index });
    const data = {
      version: 2, runId, isCampaign, savedClear, loot,
      deck: deck.map((question) => question.index),
      challenges: challenges.map((question) => question.index),
      tunnelEntries: tunnelEntries.map(reference),
      character: run.character, bonus: Boolean(run.bonus),
      run: mapRunQuestions(Object.fromEntries(fields.map((key) => [key, run[key]])), reference),
    };
    checkpoint.save(data).then(() => {
      if (!syncError) return;
      syncError = "";
      syncStatus.hidden = true;
    }).catch((error) => {
      syncError = error.message;
      syncStatus.textContent = syncError;
      syncStatus.hidden = false;
    });
  }

  function renderHud() {
    const { world, level, answers, boss, player, boosts, phase, lives, patrolMisses } = run;
    const near = phase === "route" && run.nearCrystal >= 0;
    const tunnel = phase === "route" && run.nearTunnel;
    const powers = BOOSTS.filter(({ key }) => boosts[key]).map(({ key, name }) => `${name} ×${boosts[key]}`);
    const hud = [world.name, answers.length, player.hull, boss?.hull, boss?.maxHull, phase, near, tunnel, lives,
      patrolMisses, paused, lockerOpen, run.character, powers.join()].join("|");
    if (hud === lastHud) return;
    lastHud = hud;
    root.style.setProperty("--run-accent", world.palette[2]);
    levelLabel.textContent = run.bonus ? "Character route" : `Level ${level + 1} of ${worlds.length}`;
    worldLabel.textContent = world.name;
    crystalLabel.textContent = `${answers.length}/${CRYSTALS_PER_LEVEL}`;
    hullLabel.textContent = `${player.hull}/${MAX_HULL}`;
    livesLabel.textContent = lives;
    for (const [index, pip] of Array.from(crystalPips.children).entries()) {
      const answer = run.spentCrystal(index);
      pip.dataset.state = answer ? answer.correct ? "earned" : "missed" : "empty";
    }
    for (const [index, pip] of Array.from(hullPips.children).entries())
      pip.dataset.state = index < player.hull ? player.hull === 1 ? "critical" : "filled" : "empty";
    patrolMeter.hidden = !patrolMisses || phase === "boss";
    patrolMeter.textContent = `Patrol alert ${patrolMisses}/5`;
    bossMeter.hidden = !boss || phase !== "boss" || paused;
    if (boss) {
      bossName.textContent = world.boss;
      bossValue.textContent = `Hull ${Math.max(0, boss.hull)}/${boss.maxHull}`;
      bossGauge.max = boss.maxHull;
      bossGauge.value = Math.max(0, boss.hull);
    }
    pauseButton.textContent = paused ? "Resume" : "Pause";
    pauseButton.disabled = !active(phase);
    lockerButton.disabled = !canUseLocker();
    powersLabel.textContent = powers.length ? powers.join(" · ") : "Power-ups come from correct answers.";
    hintLabel.hidden = !tunnel && !near;
    hintLabel.textContent = tunnel ? `↓ ${world.tunnel.name} · Challenge for a life` : "Jump into the crystal or use E / Crystal.";
    pad.inert = paused || lockerOpen || !active(phase);
    for (const control of controls) {
      const key = control.dataset.pad;
      control.disabled = paused || !active(phase) || (key === "open" && !near) || (key === "down" && !tunnel);
    }
  }

  function tunnelQuestions() {
    const start = (run.level * 2 + Number(Boolean(run.bonus))) % challenges.length;
    return Array.from({ length: Math.min(challenges.length, 2) }, (_, i) => challenges[(start + i) % challenges.length]);
  }

  function currentQuestion() {
    if (run.phase === "tunnel") return tunnelQuestions()[tunnelEntries.length];
    return deck[(run.level * CRYSTALS_PER_LEVEL + run.crystal) % deck.length];
  }

  function questionHtml(question) {
    const input = question.required === 1 ? "radio" : "checkbox";
    const underground = run.phase === "tunnel";
    const count = underground ? tunnelQuestions().length : 0;
    return `<p class="run-kicker">${underground ? `Tunnel challenge ${tunnelEntries.length + 1}/${count} · ` : ""}${escape(question.topic)}</p>
      <h3 id="run-panel-title" tabindex="-1">${underground ? escape(run.world.tunnel.name) : `Question crystal ${run.crystal + 1}`}</h3>
      ${underground ? `<p class="run-tunnel-rule">${count === 2 ? "Answer both questions correctly" : "Answer correctly"} to gain one life.</p>` : ""}
      <p>${escape(question.prompt)}</p><form>
      <fieldset><legend>Select ${question.required} ${question.required === 1 ? "answer" : "answers"}</legend>
      ${question.choices.map((choice, index) => `<label><input name="answer" value="${index}" type="${input}"><span>${escape(choice)}</span></label>`).join("")}
      </fieldset><p class="run-error" role="status" hidden></p>
      <button class="primary" type="submit">${underground && tunnelEntries.length + 1 < count ? "Next challenge question" : "Check answer"}</button></form>`;
  }

  function explanation({ question, result }) {
    const answer = result.correct.map((index) => escape(question.choices[index])).join(" · ");
    return `<p><strong>Correct ${result.correct.length === 1 ? "answer" : "answers"}</strong> ${answer}</p><p>${escape(result.explanation)}</p>`;
  }

  function feedbackHtml(entry) {
    const { result, boost, correct } = entry;
    return `<p class="run-kicker">${escape(result.topic)}</p>
      <h3 id="run-panel-title" tabindex="-1">${correct ? `Power-up earned · ${boost.name}` : "Crystal opened · answer missed"}</h3>
      <p class="run-award">${boost ? `${boost.effect} Restores one hull if damaged.${run.world.bridges[entry.crystal] ? " A bridge lit up ahead." : ""}` : "A reinforcement joined the patrols and this level’s boss gained strength."}</p>
      ${explanation(entry)}
      <div class="actions">${sourceButton(result.source)}${button("Back to the route", "continue")}</div>`;
  }

  function tunnelFeedback() {
    const { correct, entries } = run.tunnelAnswer;
    return `<p class="run-kicker">${escape(run.world.tunnel.name)}</p>
      <h3 id="run-panel-title" tabindex="-1">${correct ? "Extra life earned" : "Tunnel challenge complete"}</h3>
      <p class="run-award">${correct ? `You now have ${run.lives} lives.` : "Missed answers sent reinforcements to the route."}</p>
      ${entries.map((entry, i) => `<section class="run-answer"><h4>Question ${i + 1} · ${entry.result.earned ? "Correct" : "Review"}</h4>
        ${explanation(entry)}${sourceButton(entry.result.source)}</section>`).join("")}
      <div class="actions">${button("Back to the route", "continue")}</div>`;
  }

  function summaryHtml() {
    const entries = run.log.flatMap((level) => level.answers);
    const tunnels = run.log.flatMap((level) => level.tunnel ? level.tunnel.entries : []);
    const correct = entries.filter((entry) => entry.correct).length;
    const missed = new Map([...entries, ...tunnels]
      .filter((entry) => !entry.result.earned).map((entry) => [entry.question.index, entry]));
    const review = [...missed.values()].map(({ result, question }) =>
      `<li><strong>${escape(result.topic)}</strong><p>${escape(question.prompt)}</p>${sourceButton(result.source)}</li>`).join("");
    const title = run.bonus ? `${run.world.name} complete` : "Signal Run complete";
    return `<h3 id="run-panel-title" tabindex="-1">${escape(title)}</h3>
      <p>${run.log.length} ${run.log.length === 1 ? "boss" : "bosses"} cleared · ${correct} of ${entries.length} crystals answered correctly</p>
      ${isCampaign ? '<p class="run-award">Campaign completion saved to your character unlocks.</p>' : ""}
      ${review ? `<details><summary>Review missed topics</summary><ul>${review}</ul></details>` : ""}
      <div class="actions">${button("Start a new campaign", "reset")}${button("Locker & routes", "locker")}</div>`;
  }

  function card(title, description, label, action, kicker = "") {
    return `${kicker ? `<p class="run-kicker">${escape(kicker)}</p>` : ""}
      <h3 id="run-panel-title" tabindex="-1">${escape(title)}</h3><p>${escape(description)}</p>${button(label, action)}`;
  }

  function renderLocker() {
    const target = progress.sets >= 2 ? 2 : progress.sets + 1;
    const outfit = (items, category) => items.map((item) => {
      const isCharacter = category === "character";
      const unlocked = isCharacter ? item.training <= progress.sets : item.clears <= progress.clears;
      const selected = progress[category] === item.id;
      const character = isCharacter ? item.id : progress.character;
      const accessory = isCharacter ? progress.accessory : item.id;
      const locked = isCharacter ? `${item.training} ${item.training === 1 ? "study set" : "study sets"}` : `Clear level ${item.clears}`;
      return `<button type="button" class="run-item" data-run="equip" data-category="${category}" data-id="${item.id}"
        aria-pressed="${selected}" ${!unlocked || pendingOutfit ? "disabled" : ""}>
        <canvas width="108" height="74" data-character="${character}" data-accessory="${accessory}" aria-hidden="true"></canvas>
        <strong>${escape(item.name)}</strong><span>${escape(unlocked ? selected ? "Equipped" : "Equip" : locked)}</span>
        ${item.perk ? `<small>${escape(item.perk)}</small>` : ""}</button>`;
    }).join("");
    const route = progress.gear.characters.find((item) => item.id === progress.character)?.route;
    panel.innerHTML = `<h3 id="run-panel-title" tabindex="-1">Locker &amp; routes</h3>
      <p>Complete an exam, a Topic Grid board, and all five Signal Run levels to unlock Relay Runner. Repeat the set for Ember Kestrel.</p>
      <div class="run-training">${Object.entries(trainingLabels).map(([kind, label]) =>
        `<span>${label} <strong>${Math.min(progress.training[kind], target)}/${target}</strong></span>`).join("")}</div>
      <h4>Characters</h4><div class="run-outfits">${outfit(progress.gear.characters, "character")}</div>
      <h4>Accessories</h4><div class="run-outfits">${outfit(progress.gear.accessories, "accessory")}</div>
      <p class="run-error" role="status" ${outfitError ? "" : "hidden"}>${escape(outfitError)}</p>
      <h4>Routes</h4><div class="actions">
      ${worlds.map(({ name }, i) => button(name, "select", `data-level="${i}" ${i > progress.clears ? "disabled" : ""}`)).join("")}
      ${route ? button(route, "bonus") : ""}</div>
      <button type="button" data-run="close-locker">Close locker</button>`;
    for (const preview of panel.querySelectorAll("canvas")) {
      const previewCtx = preview.getContext("2d");
      previewCtx.translate(54, 20);
      previewCtx.scale(1.42, 1.42);
      drawPilot(previewCtx, { dir: 1 }, preview.dataset.character, preview.dataset.accessory, 0);
    }
  }

  function renderPhase() {
    const phase = lockerOpen ? "locker" : paused ? "paused" : run.phase;
    if (currentPhase === phase) return;
    currentPhase = phase;
    panel.dataset.phase = phase;
    panel.dataset.tone = phase === "feedback" ? run.answers.at(-1).correct ? "earned" : "missed"
      : phase === "tunnel-feedback" ? run.tunnelAnswer.correct ? "earned" : "missed"
      : phase === "cleared" || phase === "complete" ? "earned" : "";
    panel.classList.toggle("run-locker", phase === "locker");
    panel.classList.toggle("run-underground", phase === "tunnel" || phase === "tunnel-feedback");
    panel.hidden = active(phase) || phase === "drop";
    canvas.tabIndex = active(phase) ? 0 : -1;
    if (panel.hidden) {
      panel.replaceChildren();
      if (active(phase)) canvas.focus({ preventScroll: true });
      return;
    }
    pressed.clear();
    queued.clear();
    resetPad();
    run.clearJumpIntent();
    const { world, misses, level } = run;
    const stats = bossDifficulty(level, misses);
    switch (phase) {
      case "ready":
        panel.innerHTML = card(world.name, world.tip, run.bonus ? "Start bonus route" : `Start level ${level + 1}`, "route") +
          (level === 0 && !run.bonus ? '<p class="run-ready-tip">Explore optional tunnels for extra lives. Your run saves as you play.</p>' : "");
        break;
      case "locker":
        renderLocker();
        break;
      case "paused":
        panel.innerHTML = card("Run paused", "Resume from this spot when you’re ready.", "Resume run", "resume") +
          `<div class="actions"><button type="button" data-run="restart-confirm">Start a new campaign</button></div>`;
        break;
      case "question":
      case "tunnel":
        panel.innerHTML = questionHtml(currentQuestion());
        break;
      case "feedback":
        panel.innerHTML = feedbackHtml(run.answers.at(-1));
        break;
      case "tunnel-feedback":
        panel.innerHTML = tunnelFeedback();
        break;
      case "brief":
        panel.innerHTML = card(world.boss, world.attack, "Fight boss", "boss",
          `${stats.rank} · ${stats.hull} boss hull · ${misses} of ${CRYSTALS_PER_LEVEL} crystals missed`);
        if (stats.mastered) panel.insertAdjacentHTML("beforeend",
          '<p class="run-award">Perfect crystal score. Your shots deal extra damage and you start with two extra shields.</p>');
        break;
      case "retry":
        panel.innerHTML = card("Boss checkpoint", "Your answers, difficulty, and earned power-ups carry into the retry.", "Retry boss", "boss");
        break;
      case "route-retry":
        panel.innerHTML = card("Route checkpoint", "Your completed crystals and tunnel result carry into the retry.", "Retry route", "route-retry");
        break;
      case "game-over":
        panel.innerHTML = card("Out of lives", "Tunnels offer a chance to earn a life. Your unlocked gear and training credits are saved.", "Start a new campaign", "reset");
        break;
      case "cleared": {
        const last = run.bonus || level + 1 === worlds.length;
        panel.innerHTML = card(`${world.boss} defeated`,
          `${CRYSTALS_PER_LEVEL - misses} of ${CRYSTALS_PER_LEVEL} crystals answered correctly.`,
          last ? "See run results" : "Next level", "advance", loot.length ? "New gear earned" : "");
        panel.querySelector("button").disabled = !savedClear;
        if (loot.length) panel.insertAdjacentHTML("beforeend", `<p class="run-award">${escape(loot.join(" · "))}</p>`);
        if (clearError) panel.insertAdjacentHTML("beforeend", `<p class="run-error" role="status">${escape(clearError)}</p>${button("Retry save", "save-clear")}`);
        else if (!savedClear) panel.insertAdjacentHTML("beforeend", '<p role="status">Saving your clear…</p>');
        break;
      }
      case "complete":
        panel.innerHTML = summaryHtml();
        break;
    }
    panel.scrollTop = 0;
    panel.querySelector("h3")?.focus({ preventScroll: true });
  }

  function refresh() {
    renderPhase();
    renderHud();
    invalidate();
  }

  function setPaused(value) {
    if (!active(run.phase)) return;
    paused = value;
    pressed.clear();
    queued.clear();
    resetPad();
    run.clearJumpIntent();
    stepTime = 0;
    refresh();
    if (paused) persist();
  }

  function restart(level = 0, bonus = false) {
    run.reset(level, bonus);
    effects.reset();
    runId = crypto.randomUUID();
    isCampaign = level === 0 && !bonus;
    deck = [...options.deck];
    for (let index = deck.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [deck[index], deck[swap]] = [deck[swap], deck[index]];
    }
    challenges = options.challenges;
    savedClear = false;
    loot = [];
    tunnelEntries = [];
    clearError = "";
    lockerOpen = false;
  }

  async function recordClear() {
    if (pendingClear || savedClear) return;
    pendingClear = true;
    clearError = "";
    currentPhase = null;
    refresh();
    try {
      if (!run.bonus) {
        const before = progress.clears;
        const sets = progress.sets;
        Object.assign(progress, await clearLevel(run.level + 1, isCampaign ? runId : null));
        loot = progress.gear.accessories.filter((item) => before < item.clears && item.clears <= progress.clears).map((item) => item.name);
        loot.push(...progress.gear.characters.filter((item) => sets < item.training && item.training <= progress.sets).map((item) => item.name));
      }
      savedClear = true;
      persist();
    } catch (error) {
      clearError = error.message;
    } finally {
      pendingClear = false;
      currentPhase = null;
      if (root.isConnected) refresh();
    }
  }

  async function equip(target) {
    if (pendingOutfit) return;
    const outfit = { character: progress.character, accessory: progress.accessory,
      [target.dataset.category]: target.dataset.id };
    pendingOutfit = true;
    outfitError = "";
    panel.querySelectorAll("[data-run=equip]").forEach((item) => { item.disabled = true; });
    try {
      Object.assign(progress, await saveOutfit(outfit));
      const changedPilot = run.character !== progress.character;
      run.equip(progress.character, progress.accessory);
      if (run.bonus && changedPilot) {
        restart();
        lockerOpen = true;
      }
      play("select");
      persist();
    } catch (error) {
      outfitError = error.message;
    } finally {
      pendingOutfit = false;
      currentPhase = null;
      if (root.isConnected) refresh();
    }
  }

  root.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target || target.disabled) return;
    const action = target.dataset.run;
    if (pendingOutfit && action !== "close-locker") return;
    switch (action) {
      case "keys":
        if (active(run.phase) && !paused) setPaused(true);
        keyGuide.showModal();
        return;
      case "pause": setPaused(!paused); return;
      case "resume": setPaused(false); return;
      case "restart-confirm":
        if (!window.confirm("Replace this campaign checkpoint with a new run?")) return;
        paused = false;
        restart();
        break;
      case "locker": lockerOpen = true; break;
      case "close-locker": lockerOpen = false; break;
      case "equip": void equip(target); return;
      case "select": restart(Number(target.dataset.level)); break;
      case "bonus": restart(0, true); break;
      case "route":
        run.startRoute();
        cue("launch", run.player.x, run.player.y + 20);
        break;
      case "continue": run.startRoute(); break;
      case "route-retry": run.spawn(58, MAX_HULL); run.startRoute(); break;
      case "boss":
        run.startBoss();
        cue("boss", run.boss.x, run.boss.y);
        break;
      case "save-clear": void recordClear(); return;
      case "advance":
        if (!savedClear) return;
        run.advance();
        if (run.phase === "ready") effects.reset();
        savedClear = false;
        loot = [];
        tunnelEntries = [];
        break;
      case "reset": restart(); break;
      default: return;
    }
    refresh();
    persist();
  });

  keyGuide.addEventListener("close", () => keyButton.focus({ preventScroll: true }));

  root.addEventListener("submit", async (event) => {
    if (!panel.contains(event.target) || !["question", "tunnel"].includes(run.phase)) return;
    event.preventDefault();
    if (submitting) return;
    const form = event.target;
    const status = form.querySelector(".run-error");
    const fieldset = form.querySelector("fieldset");
    const submit = form.querySelector("button");
    const answer = new FormData(form).getAll("answer").map(Number);
    const question = currentQuestion();
    status.hidden = true;
    if (answer.length !== question.required) {
      status.textContent = `Select ${question.required} ${question.required === 1 ? "answer" : "answers"}.`;
      status.hidden = false;
      return;
    }
    submitting = true;
    fieldset.disabled = true;
    submit.disabled = true;
    try {
      const result = await grade(question.index, answer);
      if (!root.isConnected) return;
      if (run.phase === "tunnel") {
        tunnelEntries.push({ question, result });
        if (tunnelEntries.length === tunnelQuestions().length) run.recordTunnel(tunnelEntries);
        play(run.tunnelAnswer?.correct ? "life" : result.earned > 0 ? "correct" : "wrong");
        currentPhase = null;
      } else {
        run.record(question, result);
        play(result.earned > 0 ? "correct" : "wrong");
        if (result.earned > 0) play("pickup", 0.24);
      }
      refresh();
      persist();
    } catch (error) {
      status.textContent = error.message;
      status.hidden = false;
    } finally {
      submitting = false;
      fieldset.disabled = false;
      submit.disabled = false;
    }
  });

  root.addEventListener("keydown", (event) => {
    if (keyGuide.open || !active(run.phase) || event.target.closest("input, select, textarea")) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const action = commands.get(key);
    if (action === "pause") {
      event.preventDefault();
      if (!event.repeat) setPaused(!paused);
      return;
    }
    if (paused || event.target !== canvas || !action) return;
    event.preventDefault();
    if (!event.repeat) { pressed.add(action); queued.add(action); }
  });
  window.addEventListener("keyup", (event) => {
    pressed.delete(commands.get(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  }, listen);
  window.addEventListener("blur", () => {
    if (root.isConnected && active(run.phase)) setPaused(true);
  }, listen);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && root.isConnected && active(run.phase)) setPaused(true);
    lastTime = null;
    if (!document.hidden) invalidate();
  }, listen);
  document.addEventListener("click", (event) => {
    if (root.isConnected && !root.contains(event.target) && event.target.closest("[data-action]")) persist();
  }, { ...listen, capture: true });
  window.addEventListener("pagehide", persist, listen);
  canvas.addEventListener("pointerdown", () => {
    if (active(run.phase) && !paused) canvas.focus({ preventScroll: true });
  }, listen);

  function invalidate() {
    dirty = true;
    if (!root.isConnected) { events.abort(); return; }
    if (!frameId && !document.hidden) frameId = requestAnimationFrame(frame);
  }

  const resize = new ResizeObserver(([{ contentRect }]) => {
    size = contentRect;
    invalidate();
  });
  resize.observe(canvas);
  events.signal.addEventListener("abort", () => resize.disconnect(), { once: true });
  window.addEventListener("resize", invalidate, listen);
  motion.addEventListener("change", () => {
    effects.preference(motion.matches);
    invalidate();
  }, listen);

  function frame(time) {
    if (!root.isConnected) { events.abort(); return; }
    const dt = lastTime === null ? 0 : Math.min((time - lastTime) / 1000, MAX_FRAME);
    lastTime = time;
    paintTime += dt;
    if (!paused) effects.update(dt);
    const phase = run.phase;
    if (!paused && (active(phase) || phase === "drop")) {
      const input = (name) => queued.has(name) || pressed.has(name) || touchHeld.has(name);
      stepTime += dt;
      while (stepTime >= STEP && run.phase === phase) {
        run.step(STEP, {
          direction: stickX || Number(input("right")) - Number(input("left")),
          fire: input("fire"), jump: queued.has("jump"), open: queued.has("open"),
          down: stickY > 0.7 || input("down"),
        });
        queued.clear();
        stepTime -= STEP;
      }
      if (run.phase !== phase) {
        stepTime = 0;
        refresh();
        persist();
        if (run.phase === "cleared") void recordClear();
      } else {
        renderHud();
        if (time - lastSave > 2500) persist();
      }
    }
    const lively = !paused && (active(run.phase) || run.phase === "drop");
    const ambient = effects.motion && !paused && !lockerOpen && ["ready", "brief", "tunnel"].includes(run.phase);
    if (dirty || paintTime >= (lively ? 1 / 60 : effects.animating ? 1 / 45 : 1 / 30) - 0.001) {
      if (size?.width && size?.height) {
        const scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_CANVAS_PIXELS / (size.width * size.height)));
        const w = Math.round(size.width * scale);
        const h = Math.round(size.height * scale);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ratio = h / VIEW_HEIGHT;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        paint(ctx, run, w / ratio, effects, Math.min(paintTime, MAX_FRAME));
      }
      dirty = false;
      paintTime = 0;
    }
    frameId = 0;
    if (!document.hidden && (lively || ambient || (!paused && effects.animating))) {
      frameId = requestAnimationFrame(frame);
    } else {
      lastTime = null;
    }
  }
  refresh();
  if (run.phase === "cleared" && !savedClear) void recordClear();
}
