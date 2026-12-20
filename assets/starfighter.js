import { FLAGSHIP_Y, FLIGHT_HEIGHT, PILOT_Y, POD_COLORS, paintFlight, pilotPose, targetPods } from "./starfighter-art.js";
import { FlightEffects } from "./starfighter-effects.js";
import { SECTORS, startPatrol, stepPatrol } from "./starfighter-patrol.js";
import { bindGamepad, gamepad } from "./game-controls.js";
import { bindGameAudio } from "./game-audio.js";

const MAX_HULL = 4;
const MAX_SHIELDS = 2;
const BOSS_HULL = 6;
const active = (phase) => phase === "wave" || phase === "boss";
const pausable = (phase) => active(phase) || phase === "patrol" || phase === "boss-review";
const flightKeys = new Set(["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d", " "]);
const patrolControls = "Fly with WASD, arrow keys, or the touch stick. Hold Space or Fire to shoot forward, or hold the mouse to aim and fire. Press Shift or Boost to evade.";
const questionControls = "Shoot a numbered pod, tap an answer, or press 1–6. On touch, aim with the stick and tap Fire.";
const pointsFormat = new Intl.NumberFormat();
const easeOut = (t) => 1 - (1 - t) ** 3;
const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const button = (label, action) => `<button type="button" class="primary" data-flight="${action}">${escape(label)}</button>`;

function readout(name, key, max, hidden = false) {
  return `<div class="flight-vitals flight-${key}" ${hidden ? "hidden" : ""}>
    <span>${name} <strong></strong></span>
    <div class="flight-segments" aria-hidden="true">${"<i></i>".repeat(max)}</div></div>`;
}

function flightScore(flight) {
  let total = flight.patrolScore + (flight.patrol?.points ?? 0);
  let streak = 0;
  for (const entry of flight.log) {
    streak = entry.correct ? streak + 1 : 0;
    if (streak) total += 100 * Math.min(streak, 5) + 50 * (entry.damage || 0);
  }
  return { total, streak };
}

function newFlight(deck) {
  const order = deck.map((question) => question.index);
  return {
    version: 1, roundId: crypto.randomUUID(), order, waveTotal: Math.min(5, order.length), cursor: 0, waves: 0, phase: "ready",
    hull: MAX_HULL, shields: 0, bossHull: BOSS_HULL, selected: [], patrol: null, patrolScore: 0,
    remaining: null, limit: null, log: [],
  };
}

function bossSeconds(question) {
  const words = [question.prompt, ...question.choices].join(" ").trim().split(/\s+/).length;
  return Math.max(13, Math.min(45, 9 + words / 4 + (question.required - 1) * 3));
}

export function mountStarfighter(root, { deck, savedQuestions, checkpoint, grade, sourceButton }) {
  const play = bindGameAudio(root);
  const records = new Map([...deck, ...savedQuestions].map((question) => [question.index, question]));
  const saved = checkpoint.state;
  let flight = saved?.version === 1 && Array.isArray(saved.order) && saved.order.length &&
    saved.order.every((id) => records.has(id)) && Array.isArray(saved.selected) && Array.isArray(saved.log)
    ? saved : newFlight(deck);
  flight.roundId ||= crypto.randomUUID();
  flight.patrolScore ??= 0;
  let paused = saved === flight && pausable(flight.phase);
  let checking = false;
  let aim = { x: 0, y: 135, visible: false };
  let stickX = 0, stickY = 0, lockedTarget = null, viewWidth = 0;
  let podScale = 1;
  let bank = 0;
  let pods = [];
  let shots = [];
  let touchFire = false, fireQueued = false, boostQueued = false, firePointer = null, queuedAim = null;
  let patrolPress = false;
  const heldKeys = new Set();
  const effects = new FlightEffects();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let score = flightScore(flight);
  let scoreFrom = score.total, shownScore = score.total, scoreAge = 1;
  let pilotTime = 0;
  let nextIn = 0.8;
  let previous = null;
  let lastSaved = 0;
  let lastTimer = "";
  let network = "";
  let panelKey = "";
  const signals = new AbortController();
  const listen = { signal: signals.signal };

  root.innerHTML = `<div class="flight-meter">
    <div class="flight-stage"><span class="flight-stage-name"></span><strong class="flight-progress"></strong></div>
    <div class="flight-score"><span>Score</span><strong>${pointsFormat.format(score.total)}</strong><span class="flight-streak"></span></div>
    <div class="flight-readouts">
      ${readout("Hull", "hull", MAX_HULL)}
      ${readout("Shields", "shields", MAX_SHIELDS)}
      ${readout("Flagship", "boss-hull", BOSS_HULL, true)}
    </div>
    <button type="button" data-flight="pause">Pause</button>
    </div>
    <div class="flight-layout">
      <div class="flight-view">
        <div class="flight-field">
          <canvas tabindex="0" aria-label="Starfighter flight deck" aria-describedby="flight-controls"></canvas>
          <div class="flight-patrol-hud" hidden>
            <span class="flight-patrol-objective"></span><span class="flight-patrol-time"></span>
            <span class="flight-patrol-boost"></span><span class="flight-patrol-bonus"></span>
          </div>
          <div class="flight-countdown" hidden><progress></progress><span></span></div>
        </div>
        ${gamepad("Starfighter", [["fire", "Fire"], ["boost", "Boost"], ["previous", "Prev"], ["next", "Next"], ["clear", "Clear"]])}
        <p id="flight-controls"></p>
      </div>
      <section class="flight-panel" aria-labelledby="flight-prompt"></section>
    </div><p class="flight-announcement" role="status"></p><p class="flight-sync" role="status" hidden></p>`;
  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const panel = root.querySelector(".flight-panel");
  const timer = root.querySelector(".flight-countdown");
  const clock = timer.querySelector("progress");
  clock.setAttribute("aria-label", "Boss question time remaining");
  const timerLabel = timer.querySelector("span");
  const pauseButton = root.querySelector('[data-flight="pause"]');
  const stageName = root.querySelector(".flight-stage-name");
  const progressLabel = root.querySelector(".flight-progress");
  const scoreCard = root.querySelector(".flight-score");
  const scoreValue = scoreCard.querySelector("strong");
  const streakLabel = scoreCard.querySelector(".flight-streak");
  const hull = root.querySelector(".flight-hull");
  const shields = root.querySelector(".flight-shields");
  const flagship = root.querySelector(".flight-boss-hull");
  const announcement = root.querySelector(".flight-announcement");
  const syncStatus = root.querySelector(".flight-sync");
  const pad = root.querySelector(".game-pad");
  const [patrolObjective, patrolTime, patrolBoost, patrolBonus] = root.querySelector(".flight-patrol-hud").children;
  const controls = root.querySelector("#flight-controls");
  const padFire = pad.querySelector('[data-pad="fire"]');
  const padBoost = pad.querySelector('[data-pad="boost"]');
  padBoost.dataset.tooltip = "Dash in the direction you’re flying and evade incoming fire. Boost recharges in three seconds.";
  const resetPad = bindGamepad(pad, {
    move(x, y) { stickX = x; stickY = y; },
    press(action) {
      if (flight.phase === "patrol" && !paused) {
        if (action === "fire") touchFire = fireQueued = true;
        if (action === "boost") boostQueued = true;
        return;
      }
      if (!active(flight.phase) || paused || checking || network || !pods.length) return;
      if (action === "fire") {
        const target = aimedPod(aim);
        if (aim.visible) fire(target ?? { ...aim, index: null });
      } else if (action === "clear") {
        shots = [];
        flight.selected = [];
        render();
        persist();
      } else {
        const current = lockedTarget ?? aimedPod(aim)?.index ?? (action === "next" ? -1 : 0);
        const direction = action === "next" ? 1 : -1;
        lockedTarget = (current + direction + pods.length) % pods.length;
        aim = { ...pods[lockedTarget], visible: true };
      }
    },
    release(action) { if (action === "fire") touchFire = false; },
  }, signals.signal);

  function clearControls() {
    heldKeys.clear();
    touchFire = fireQueued = boostQueued = false;
    queuedAim = null;
    const pointer = firePointer;
    firePointer = null;
    if (pointer !== null && canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
    resetPad();
  }

  function question() {
    return records.get(flight.order[flight.cursor % flight.order.length]);
  }

  function persist() {
    if (!root.isConnected) return;
    lastSaved = performance.now();
    checkpoint.save(flight).then(() => { syncStatus.hidden = true; }).catch((error) => {
      syncStatus.textContent = error.message;
      syncStatus.hidden = false;
    });
  }

  function phaseTitle(text) {
    return `<h3 id="flight-prompt" tabindex="-1">${escape(text)}</h3>`;
  }

  function choiceNumber(index) {
    return `<span class="flight-number" style="--pod-color:${POD_COLORS[index]}">${index + 1}</span>`;
  }

  function reviewTitle(entry) {
    if (entry.timeout) return "Time expired";
    if (!entry.correct) return "Wrong target";
    if (entry.boss) return `${entry.damage} damage to the flagship`;
    return "Target confirmed";
  }

  function feedback(entry, brief = false) {
    const q = records.get(entry.question);
    const prompt = `<p class="flight-reviewed-prompt">${escape(q.prompt)}</p>`;
    if (entry.timeout) return `${prompt}<p>No answer was scored.</p>${!brief && q.source ? sourceButton(q.source) : ""}`;
    const { result } = entry;
    const source = result.source ?? q.source;
    return `${prompt}<p class="flight-answer-label">Correct ${result.correct.length > 1 ? "answers" : "answer"}</p>
      <ul class="flight-answers">${result.correct.map((index) =>
        `<li>${choiceNumber(index)}<span>${escape(q.choices[index])}</span></li>`).join("")}</ul>
      ${result.explanation ? `<p>${escape(result.explanation)}</p>` : ""}${!brief && source ? sourceButton(source) : ""}`;
  }

  function summary(won) {
    const missed = new Map(flight.log.filter((entry) => !entry.correct).map((entry) => [entry.question, entry]));
    return `${phaseTitle(won ? "Enemy flagship destroyed" : "Your ship is down")}
      <p>${flight.log.filter((entry) => entry.correct).length} of ${flight.log.length} questions answered correctly.</p>
      ${missed.size ? `<details><summary>Review missed questions</summary>${[...missed.values()].map((entry) =>
        `<article class="flight-review">${feedback(entry)}</article>`).join("")}</details>` : ""}
      <div class="actions">${button(!won && flight.bossStarted ? "Retry boss" : "Fly again", !won && flight.bossStarted ? "retry-boss" : "restart")}
      ${!won && flight.bossStarted ? '<button type="button" data-flight="restart">New mission</button>' : ""}</div>`;
  }

  function questionHtml() {
    const q = question();
    const last = flight.log.at(-1);
    return `<div class="flight-question" tabindex="0">
      ${q.topic ? `<p class="flight-topic">${escape(q.topic)}</p>` : ""}${phaseTitle(q.prompt)}</div>
      <div class="flight-orders"><p class="flight-instruction">${q.required === 1 ? "Hit one target" : `Hit ${q.required} different targets`}</p>
      <span class="flight-selection" role="status"></span></div>
      <div class="flight-choices">${q.choices.map((choice, index) =>
        `<button type="button" data-fire="${index}" aria-pressed="false" style="--pod-color:${POD_COLORS[index]}">
          ${choiceNumber(index)}<span>${escape(choice)}</span><span class="flight-choice-lock" aria-hidden="true">✓</span></button>`).join("")}</div>
      <div class="flight-error" hidden><p role="alert"></p>${button("Check hits again", "retry-grade")}</div>
      ${flight.phase === "boss" && last?.boss ? `<details class="flight-last-hit" data-tone="${last.correct ? "success" : "danger"}">
        <summary>Previous hit · ${reviewTitle(last)}</summary>${feedback(last, true)}</details>` : ""}`;
  }

  function updateQuestion() {
    const status = panel.querySelector(".flight-selection");
    const selection = checking ? "Checking hits…" : `${flight.selected.length}/${question().required} locked`;
    if (status.textContent !== selection) status.textContent = selection;
    for (const choice of panel.querySelectorAll("[data-fire]")) {
      choice.disabled = checking || Boolean(network);
      choice.setAttribute("aria-pressed", flight.selected.includes(Number(choice.dataset.fire)));
    }
    const error = panel.querySelector(".flight-error");
    error.hidden = !network;
    if (network && error.firstElementChild.textContent !== network) error.firstElementChild.textContent = network;
  }

  function renderTimer() {
    const on = flight.phase === "boss" && !paused;
    if (timer.hidden === on) timer.hidden = !on;
    if (!on) return;
    if (clock.max !== flight.limit) clock.max = flight.limit;
    clock.value = flight.remaining;
    const fraction = flight.remaining / flight.limit;
    const urgency = fraction < 0.26 ? "low" : fraction < 0.53 ? "mid" : "high";
    if (timer.dataset.urgency !== urgency) timer.dataset.urgency = urgency;
    const seconds = `${Math.ceil(flight.remaining)}s`;
    if (seconds !== lastTimer) {
      lastTimer = seconds;
      timerLabel.textContent = seconds;
    }
  }

  function updateReadout(element, value, max) {
    const amount = Math.max(0, value);
    element.querySelector("strong").textContent = `${amount}/${max}`;
    for (const [index, segment] of [...element.querySelectorAll("i")].entries()) {
      segment.classList.toggle("filled", index < amount);
    }
  }

  function updateScore() {
    const updated = flightScore(flight);
    const gained = updated.total - score.total;
    if (gained) {
      scoreFrom = shownScore;
      scoreAge = motion.matches ? 1 : 0;
      if (gained > 0 && !motion.matches) {
        scoreCard.getAnimations().forEach((animation) => animation.cancel());
        scoreCard.animate([
          { backgroundColor: "#273c50", boxShadow: "inset 0 0 18px #ffcd7870" },
          { backgroundColor: "#131f35", boxShadow: "inset 0 0 18px #ffcd7800" },
        ], { duration: 540, easing: "ease-out" });
      }
    }
    score = updated;
    streakLabel.textContent = `Streak ${score.streak}`;
    scoreCard.classList.toggle("on-streak", score.streak > 1);
    return gained;
  }

  function render(focus = false) {
    const { phase } = flight;
    const patrol = phase === "patrol";
    const dogfight = patrol && !paused;
    pad.inert = (!patrol && !active(phase)) || paused || checking || Boolean(network);
    if (pad.inert) clearControls();
    for (const key of ["boost", "previous", "next", "clear"]) {
      pad.querySelector(`[data-pad="${key}"]`).hidden = key === "boost" ? !patrol : patrol;
    }
    padFire.dataset.tooltip = patrol ? "Hold to fire your ship’s blaster." : "Fire at the answer pod under your reticle.";
    controls.textContent = patrol ? patrolControls : questionControls;
    patrolObjective.parentElement.hidden = !dogfight;
    root.toggleAttribute("data-dogfight", dogfight);
    const boss = ["brief", "boss", "boss-review", "won"].includes(phase) || (phase === "lost" && flight.bossStarted);
    root.dataset.phase = phase;
    root.classList.toggle("flight-flagship", boss);
    stageName.textContent = boss ? "Flagship encounter" : patrol ? SECTORS[flight.patrol.index].name : "Patrol waves";
    progressLabel.textContent = boss ? "Rapid-fire round"
      : `${Math.min(flight.waves + Number(patrol || phase === "wave"), flight.waveTotal)} / ${flight.waveTotal} waves`;
    updateReadout(hull, flight.hull, MAX_HULL);
    updateReadout(shields, flight.shields, MAX_SHIELDS);
    flagship.hidden = !boss;
    if (boss) updateReadout(flagship, flight.bossHull, BOSS_HULL);
    pauseButton.disabled = !pausable(phase);
    pauseButton.textContent = paused ? "Resume" : "Pause";
    pauseButton.dataset.tooltip = paused ? "Resume your mission." : "Pause the mission and its timer. Press P to toggle.";
    const key = paused ? "paused" : `${phase}:${flight.cursor}`;
    if (panelKey !== key) {
      panelKey = key;
      const reviewing = !paused && (phase === "wave-review" || phase === "boss-review");
      const entry = flight.log.at(-1);
      panel.dataset.tone = reviewing ? entry.correct ? "success" : "danger"
        : !paused && phase === "won" ? "success" : !paused && phase === "lost" ? "danger" : "";
      if (paused) {
        panel.innerHTML = `${phaseTitle("Mission paused")}<p>Resume from your saved position.</p>${button("Resume mission", "resume")}`;
      } else if (patrol) {
        panel.innerHTML = phaseTitle(SECTORS[flight.patrol.index].name);
      } else if (active(phase)) panel.innerHTML = questionHtml();
      else if (phase === "ready") {
        panel.innerHTML = `${phaseTitle("Launch your fighter")}<p>Dodge enemy fire, break up patrols, and fly through shield and spread-shot pickups. Between patrols, shoot the numbered pods that match your answers.</p><p>${patrolControls}</p>${button("Launch mission", "launch")}`;
      } else if (reviewing) {
        panel.innerHTML = `${phaseTitle(reviewTitle(entry))}${feedback(entry, entry.boss)}
          ${entry.boss ? '<p class="flight-instruction">Next target incoming…</p>' : button("Continue patrol", "continue")}`;
      } else if (phase === "brief") {
        panel.innerHTML = `${phaseTitle("Enemy flagship ahead")}<p>Answer before the timer runs out. Correct hits damage the flagship. Early hits deal twice the damage.</p>${button("Engage flagship", "boss")}`;
      } else panel.innerHTML = summary(phase === "won");
      panel.scrollTop = 0;
    }
    if (!paused && active(phase)) updateQuestion();
    renderTimer();
    if (focus && (patrol || active(phase)) && !paused) canvas.focus({ preventScroll: true });
  }

  function setPaused(value) {
    if (paused === value || !pausable(flight.phase)) return;
    paused = value;
    shots = [];
    aim.visible = false;
    render(!value);
    if (!value && active(flight.phase) && flight.selected.length === question().required) void evaluate();
    if (value) persist();
  }

  function launch(phase) {
    flight.phase = phase;
    clearControls();
    flight.selected = [];
    network = "";
    shots = [];
    lockedTarget = null;
    aim.visible = false;
    effects.launch();
    const limit = phase === "boss" ? bossSeconds(question()) : null;
    flight.limit = limit;
    flight.remaining = limit;
    if (phase === "boss") flight.bossStarted = true;
    if (phase === "patrol") flight.patrol = startPatrol(flight.waves);
    positionPods();
    render(true);
    persist();
  }

  function continueWave() {
    if (flight.hull <= 0) flight.phase = "lost";
    else if (flight.waves >= flight.waveTotal) {
      flight.phase = "brief";
      effects.launch();
      play("boss");
    }
    else { launch("patrol"); play("launch"); return; }
    render();
    panel.querySelector("h3").focus({ preventScroll: true });
    persist();
  }

  function updatePatrolHUD(patrol) {
    const cleared = patrol.clearedAt !== null;
    const ship = patrol.pilot;
    const statuses = [
      [patrolObjective, cleared ? "Sector clear · +250" : `Craft down ${patrol.kills}/${patrol.total}`],
      [patrolTime, cleared ? "Collect supplies" : `${Math.max(0, Math.ceil(patrol.limit - patrol.elapsed))}s to scan`],
      [patrolBoost, ship.cooldown > 0 ? `Boost in ${Math.ceil(ship.cooldown)}s` : "Boost ready"],
      [patrolBonus, ship.overdrive > 0 ? `Spread shot ${Math.ceil(ship.overdrive)}s` : patrol.combo > 1 ? `${patrol.combo}× combo` : ""],
    ];
    for (const [element, text] of statuses) {
      if (element.textContent !== text) element.textContent = text;
    }
  }

  function patrolEffect(kind, at, points) {
    const colors = {
      armor: "#ffe4a2", kill: "#ff9f75", shield: "#82eaff", hurt: "#ff9b90",
      boost: "#82eaff", pickup: at.type === "shield" ? "#8af4bb" : "#ffe188",
    };
    const labels = { kill: kind === "kill" ? `+${pointsFormat.format(points)}` : "", shield: "Shield hit", hurt: "Hull hit",
      pickup: at.type === "shield" ? "Shield cell" : "Spread shot" };
    if (kind === "fire") effects.recoil = 0.68;
    if (kind === "hurt") effects.shake = 0.67;
    if (colors[kind]) effects.burst(at.x, at.y, colors[kind], { strength: kind === "kill" ? 1.37 : 0.8, label: labels[kind] });
    if (kind === "hurt" || kind === "shield" || kind === "pickup") {
      updateReadout(hull, flight.hull, MAX_HULL);
      updateReadout(shields, flight.shields, MAX_SHIELDS);
    }
    play(({ fire: "pulse", armor: "impact", kill: "impact", boost: "dodge", cleared: "complete" })[kind] ?? kind);
  }

  function flyPatrol(width, dt) {
    const patrol = flight.patrol;
    const left = heldKeys.has("a") || heldKeys.has("arrowleft");
    const right = heldKeys.has("d") || heldKeys.has("arrowright");
    const up = heldKeys.has("w") || heldKeys.has("arrowup");
    const down = heldKeys.has("s") || heldKeys.has("arrowdown");
    const input = {
      x: Number(right) - Number(left) + stickX, y: Number(down) - Number(up) + stickY,
      fire: heldKeys.has(" ") || touchFire || fireQueued || firePointer !== null,
      aim: firePointer !== null ? aim : queuedAim, boost: boostQueued,
    };
    const before = patrol.points;
    const result = stepPatrol(patrol, width, dt, input, flight, MAX_SHIELDS, patrolEffect);
    fireQueued = boostQueued = false;
    queuedAim = null;
    if (patrol.points !== before) updateScore();
    updatePatrolHUD(patrol);
    if (!result) return;
    flight.patrolScore += patrol.points;
    flight.patrol = null;
    if (result === "complete") {
      launch("wave");
      announcement.textContent = "Scan ready. Shoot the pods that match your answer.";
    } else {
      flight.phase = "lost";
      aim.visible = false;
      play("defeat");
      render();
      panel.querySelector("h3").focus({ preventScroll: true });
      persist();
    }
  }

  function showImpact({ correct, boss, timeout, absorbed, damage, gained, target }) {
    const won = flight.phase === "won";
    effects.shake = won ? 1 : correct ? 0.34 + damage * 0.13 : absorbed ? 0.45 : 0.76;
    if (correct && boss) {
      effects.burst(0.5, FLAGSHIP_Y, "#ffce87", { strength: won ? 2.7 : 1.25 + damage * 0.28, label: `+${pointsFormat.format(gained)}` });
      if (won) {
        effects.burst(0.43, FLAGSHIP_Y - 9, "#ff8272", { strength: 1.35, delay: 0.13 });
        effects.burst(0.57, FLAGSHIP_Y + 9, "#ff964f", { strength: 1.6, delay: 0.24 });
      }
    } else if (correct) {
      effects.burst(target ? target.x / viewWidth : 0.5, target?.y ?? 163, "#92f6bf", { strength: 1.4, label: `+${pointsFormat.format(gained)}` });
      effects.burst(0.5, PILOT_Y, "#69e4ff", { strength: 0.65, delay: 0.1 });
    } else {
      const label = timeout ? "Time expired" : absorbed ? "Shield hit" : "Hull hit";
      effects.burst(0.5, PILOT_Y, absorbed ? "#82eaff" : "#ff9b90",
        { strength: absorbed ? 1 : 1.7, label, delay: boss ? 0.23 : 0, countershot: boss });
    }
  }

  function resolve(result, timeout = false) {
    const correct = Boolean(result?.earned);
    const boss = flight.phase === "boss";
    const damage = boss && correct ? flight.remaining >= flight.limit * 0.53 ? 2 : 1 : 0;
    const absorbed = !correct && flight.shields > 0;
    const target = pods[flight.selected.at(-1)];
    const focusReview = root.contains(document.activeElement) || document.activeElement === document.body;
    if (correct && boss) flight.bossHull -= damage;
    else if (correct) flight.shields = Math.min(flight.shields + 1, MAX_SHIELDS);
    else if (absorbed) flight.shields--;
    else flight.hull--;
    flight.log.push({ question: question().index, correct, result, timeout, damage, boss });
    flight.cursor++;
    if (!boss) flight.waves++;
    if (boss && flight.bossHull <= 0) flight.phase = "won";
    else if (flight.hull <= 0) flight.phase = "lost";
    else flight.phase = boss ? "boss-review" : "wave-review";
    if (flight.phase === "won") play("victory");
    else if (flight.phase === "lost") play("defeat");
    else if (timeout) play("timeout");
    else play(correct ? "correct" : "wrong");
    if (flight.phase !== "boss-review") paused = false;
    nextIn = 1.05;
    const gained = updateScore();
    showImpact({ correct, boss, timeout, absorbed, damage, gained, target });
    shots = [];
    render();
    if (flight.phase === "boss-review") {
      announcement.textContent = `${reviewTitle(flight.log.at(-1))}. Next target incoming.`;
    } else if (focusReview) panel.querySelector("h3").focus({ preventScroll: true });
    persist();
  }

  async function evaluate() {
    if (checking || !active(flight.phase)) return;
    checking = true;
    network = "";
    shots = [];
    render();
    let result;
    try {
      result = await grade(question().index, [...flight.selected]);
    } catch (error) {
      checking = false;
      network = error.message;
      render();
      return;
    }
    if (!root.isConnected) return;
    checking = false;
    resolve(result);
  }

  function hit(index) {
    const selected = flight.selected.indexOf(index);
    if (selected >= 0) flight.selected.splice(selected, 1);
    else flight.selected.push(index);
    if (flight.selected.length === question().required) void evaluate();
    else {
      play("impact");
      render();
    }
    persist();
  }

  function fire(pod) {
    if (!viewWidth || !active(flight.phase) || paused || checking || network || shots.some((shot) => shot.index === pod.index)) return;
    const { x, y, index } = pod;
    const pose = pilotPose(viewWidth, bank, motion.matches ? 0 : pilotTime, motion.matches ? 0 : effects.recoil);
    shots.push({ x: x / viewWidth, y, index, fromX: pose.muzzleX / viewWidth, fromY: pose.muzzleY, age: 0, duration: 0.17 });
    effects.recoil = 1;
    play("laser");
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = FLIGHT_HEIGHT / rect.height;
    return { x: (event.clientX - rect.left) * scale, y: (event.clientY - rect.top) * scale, visible: true };
  }

  function aimedPod({ x, y }) {
    let distance = 31 * podScale;
    let closest = null;
    for (const pod of pods) {
      const gap = Math.hypot(pod.x - x, pod.y - y);
      if (gap < distance) { closest = pod; distance = gap; }
    }
    return closest;
  }

  canvas.addEventListener("pointermove", (event) => {
    if (paused || (flight.phase === "patrol" && firePointer !== event.pointerId && event.pointerType === "touch")) return;
    lockedTarget = null;
    aim = point(event);
  });
  canvas.addEventListener("pointerleave", () => { if (firePointer === null) aim.visible = false; });
  canvas.addEventListener("pointerdown", (event) => {
    patrolPress = flight.phase === "patrol";
    if (!patrolPress || paused || event.button !== 0 || event.pointerType === "touch") return;
    canvas.focus({ preventScroll: true });
    firePointer = event.pointerId;
    fireQueued = true;
    queuedAim = aim = point(event);
    canvas.setPointerCapture(firePointer);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, (event) => {
      if (firePointer === event.pointerId) firePointer = null;
    });
  }
  canvas.addEventListener("click", (event) => {
    if (patrolPress || !active(flight.phase)) return;
    canvas.focus({ preventScroll: true });
    lockedTarget = null;
    aim = point(event);
    fire(aimedPod(aim) ?? { ...aim, index: null });
  });
  root.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (!target || target.disabled) return;
    if (target.dataset.fire !== undefined) {
      const pod = pods[Number(target.dataset.fire)];
      if (pod) { lockedTarget = null; aim = { ...pod, visible: true }; fire(pod); }
      return;
    }
    switch (target.dataset.flight) {
      case "pause": setPaused(!paused); break;
      case "resume": setPaused(false); break;
      case "launch": launch("patrol"); play("launch"); break;
      case "continue": continueWave(); break;
      case "boss": launch("boss"); play("launch"); break;
      case "retry-grade": void evaluate(); break;
      case "retry-boss":
        flight.log = flight.log.filter((entry) => !entry.boss);
        flight.hull = MAX_HULL;
        flight.shields = 0;
        flight.bossHull = BOSS_HULL;
        updateScore();
        launch("boss");
        play("launch");
        break;
      case "restart":
        paused = false;
        flight = newFlight(deck);
        updateScore();
        launch("patrol");
        play("launch");
        break;
    }
  });
  root.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (flight.phase === "patrol" && !paused) {
      if (flightKeys.has(key) && (key !== " " || !event.target.closest("button"))) {
        event.preventDefault();
        heldKeys.add(key);
        if (key === " " && !event.repeat) fireQueued = true;
      } else if ((key === "shift" || key === "x") && !event.repeat) {
        event.preventDefault();
        boostQueued = true;
      }
    }
    if (event.repeat) return;
    if (key === "p") {
      event.preventDefault();
      setPaused(!paused);
    } else if (/^[1-6]$/.test(key) && !paused && active(flight.phase)) {
      const pod = pods[Number(key) - 1];
      if (pod) { event.preventDefault(); lockedTarget = pod.index; aim = { ...pod, visible: true }; fire(pod); }
    }
  });
  window.addEventListener("keyup", (event) => heldKeys.delete(event.key.toLowerCase()), listen);
  window.addEventListener("blur", () => { if (root.isConnected) setPaused(true); }, listen);
  window.addEventListener("pagehide", persist, listen);
  document.addEventListener("visibilitychange", () => { if (document.hidden && root.isConnected) setPaused(true); }, listen);
  document.addEventListener("click", (event) => {
    if (root.isConnected && !root.contains(event.target) && event.target.closest("[data-action]")) persist();
  }, { ...listen, capture: true });

  function positionPods() {
    pods = active(flight.phase) && viewWidth
      ? targetPods(viewWidth, question().choices.length, motion.matches ? 0 : pilotTime, flight.phase === "boss")
      : [];
  }

  function frame(now) {
    if (!root.isConnected) { signals.abort(); return; }
    const dt = previous === null ? 0 : Math.min(0.12, (now - previous) / 1000);
    previous = now;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * scale);
    const h = Math.round(canvas.clientHeight * scale);
    if (!w || !h) { requestAnimationFrame(frame); return; }
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ratio = h / FLIGHT_HEIGHT;
    const width = w / ratio;
    if (viewWidth && width !== viewWidth) aim.x *= width / viewWidth;
    viewWidth = width;
    podScale = Math.max(1, Math.min(1.4, 275 / canvas.clientHeight));
    const moving = active(flight.phase) && !paused;
    if (!paused) {
      pilotTime += dt;
      effects.advance(dt);
    }
    if (flight.phase === "patrol" && !paused) {
      flyPatrol(width, dt);
      if (flight.phase === "patrol" && now - lastSaved > 2500) persist();
    }
    if (shownScore !== score.total) {
      scoreAge = motion.matches ? 1 : Math.min(1, scoreAge + dt / 0.5);
      const value = Math.round(scoreFrom + (score.total - scoreFrom) * easeOut(scoreAge));
      if (shownScore !== value) {
        shownScore = value;
        scoreValue.textContent = pointsFormat.format(value);
      }
    }
    if (moving && flight.phase === "boss" && !checking && !network) {
      flight.remaining = Math.max(0, flight.remaining - dt);
      if (flight.remaining === 0) resolve(null, true);
      else renderTimer();
    }
    positionPods();
    if (moving && active(flight.phase)) {
      const inFlight = shots;
      shots = [];
      for (const shot of inFlight) {
        if (checking || network) break;
        shot.age += dt;
        if (shot.age < shot.duration) shots.push(shot);
        else {
          const pod = pods[shot.index];
          if (pod) {
            effects.burst(pod.x / width, pod.y, POD_COLORS[pod.index], { strength: 0.74 });
            hit(pod.index);
          } else {
            effects.burst(shot.x, shot.y, "#8ad6ff", { strength: 0.55 });
          }
        }
      }
      if (now - lastSaved > 2500) persist();
    } else if (!moving && !paused && flight.phase === "boss-review") {
      nextIn -= dt;
      if (nextIn <= 0) launch("boss");
    }
    const boss = Boolean(flight.bossStarted) || flight.phase === "brief";
    if (moving && active(flight.phase) && (stickX || stickY)) {
      lockedTarget = null;
      if (!aim.visible) aim = { x: width * 0.5, y: FLIGHT_HEIGHT * 0.46, visible: true };
      aim.x = Math.max(0, Math.min(width, aim.x + stickX * 242 * dt));
      aim.y = Math.max(0, Math.min(FLIGHT_HEIGHT, aim.y + stickY * 242 * dt));
    } else if (lockedTarget !== null && pods[lockedTarget]) {
      aim = { ...pods[lockedTarget], visible: true };
    }
    const desiredBank = aim.visible && (pods.length > 0) ? (aim.x / width - 0.5) * 2 : 0;
    if (!paused) bank += (desiredBank - bank) * (motion.matches ? 1 : 1 - Math.exp(-dt * 9));
    const locked = aim.visible ? aimedPod(aim)?.index ?? null : null;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paintFlight(ctx, { width, time: pilotTime, pods, podScale, aim, locked, bank, shots, selected: flight.selected, boss,
      bossHull: flight.bossHull, shields: flight.shields, effects, reduced: motion.matches, lost: flight.phase === "lost",
      patrol: flight.phase === "patrol" ? flight.patrol : null });
    requestAnimationFrame(frame);
  }
  updateScore();
  render();
  requestAnimationFrame(frame);
}
