const root = document.querySelector("#preview");
const search = new URLSearchParams(location.search);
const mode = search.get("card-battle") === "demo" ? "battle" : search.get("play");
const games = {
  battle: { title: "Knowledge Is Power", id: "card-battle", style: "card-battles" },
  "signal-run": { title: "Signal Run", id: "platformer", style: "platformer" },
  starfighter: { title: "Starfighter", id: "starfighter", style: "starfighter" },
  recall: { title: "Recall arcade", id: "games", style: "study-games" },
};
const escape = (text) => String(text).replace(/[&<>"']/g, (ch) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const sourceButton = () => "";
const storageKey = (key) => `studybudy-preview:v1:${key}`;
const memory = new Map();

function read(key, fallback = null) {
  try { return JSON.parse(localStorage.getItem(storageKey(key))) ?? memory.get(key) ?? fallback; }
  catch { return memory.get(key) ?? fallback; }
}

function write(key, state) {
  memory.set(key, state);
  try { localStorage.setItem(storageKey(key), JSON.stringify(state)); } catch { /* Keep playing in this tab. */ }
}

function checkpoint(key) {
  return { state: read(key), async save(state) { write(key, state); } };
}

async function json(name) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error("The sample questions could not be loaded.");
  return response.json();
}

function gameApi() {
  const worker = new Worker(new URL("./worker.js", import.meta.url));
  const pending = new Map();
  let id = 0;
  worker.onmessage = ({ data }) => {
    const request = pending.get(data.id);
    if (!request) return;
    pending.delete(data.id);
    if (data.error) request.reject(Object.assign(new Error(data.error), { status: data.status }));
    else {
      write("battle", data.save);
      request.resolve(data.result);
    }
  };
  worker.onerror = () => {
    for (const item of pending.values()) item.reject(new Error("The browser could not load the solo battle."));
    pending.clear();
  };
  let queue = Promise.resolve();
  return (path, method = "GET", body = {}) => {
    const result = queue.then(() => new Promise((resolve, reject) => {
      const requestId = ++id;
      const timer = setTimeout(() => {
        pending.delete(requestId);
        reject(new Error("The battle engine took too long to load. Reload the page to try again."));
      }, 25000);
      pending.set(requestId, {
        resolve(value) { clearTimeout(timer); resolve(value); },
        reject(error) { clearTimeout(timer); reject(error); },
      });
      worker.postMessage({ id: requestId, path, method, body: JSON.stringify(body), save: JSON.stringify(read("battle")) });
    }));
    queue = result.catch(() => {});
    return result;
  };
}

function fullscreen(shell) {
  const button = shell.querySelector("[data-fullscreen]");
  function display(active) {
    shell.classList.toggle("game-screen-active", active);
    document.body.classList.toggle("game-screen-open", active);
    button.setAttribute("aria-pressed", String(active));
    button.textContent = active ? "Exit full screen" : "Full screen";
  }
  button.addEventListener("click", () => {
    const active = button.getAttribute("aria-pressed") !== "true";
    display(active);
    if (active) void document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  });
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) display(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && button.getAttribute("aria-pressed") === "true") display(false);
  });
}

async function arcade(element) {
  const bank = await json("science.json");
  const deck = bank.map(({ correct, explanation, ...question }, index) => ({ ...question, index, required: correct.length }));
  const grade = async (index, answer) => {
    const question = bank[index];
    return { ...question, earned: answer.length === question.correct.length &&
      question.correct.every((choice) => answer.includes(choice)) ? question.points : 0 };
  };
  if (mode === "starfighter") {
    const { mountStarfighter } = await import("./starfighter.js");
    mountStarfighter(element, { deck, savedQuestions: deck, grade, sourceButton, checkpoint: checkpoint(mode) });
  } else if (mode === "signal-run") {
    const [{ mountPlatformer }, gear] = await Promise.all([import("./platformer.js"), json("platformer-gear.json")]);
    let progress = read("outfit", { character: "scout", accessory: "none", clears: 0 });
    const view = () => ({ ...progress, gear, sets: 0, training: { exam: 0, grid: 0, campaign: 0 } });
    mountPlatformer(element, { deck, challenges: deck.filter((question) => question.points === 3),
      savedQuestions: deck, grade, sourceButton, progress: view(), checkpoint: checkpoint(mode),
      async clearLevel(level) {
        progress = { ...progress, clears: Math.max(level, progress.clears) };
        write("outfit", progress);
        return view();
      },
      async saveOutfit({ character, accessory }) {
        progress = { ...progress, character, accessory };
        write("outfit", progress);
        return view();
      },
    });
  } else {
    const { mountStudyGames } = await import("./games.js");
    const rounds = bank.map((q) => ({ topic: q.topic, level: q.points, question: q.prompt,
      choices: q.choices, correctIndex: q.correct[0], explanation: q.explanation, hint: `Recall what you know about ${q.topic.toLowerCase()}.` }));
    const cards = bank.filter((_, index) => index % 3 === 0).map((q) =>
      ({ term: q.prompt, definition: `${q.choices[q.correct[0]]}. ${q.explanation}` }));
    mountStudyGames(element, { rounds, cards }, sourceButton,
      { checkpoints: [0, 1, 2].map((index) => checkpoint(`recall-${index}`)) });
  }
}

async function mount() {
  const game = games[mode];
  const stylesheet = document.createElement("link");
  stylesheet.rel = "stylesheet";
  stylesheet.href = new URL(`./${game.style}.css`, import.meta.url);
  document.head.append(stylesheet);
  document.title = `${game.title} | Game and Learn`;
  root.innerHTML = `<a class="preview-back" href="./#play">← Back to preview</a>
    <div class="game-shell">
      <div class="game-screen-toolbar"><strong>${game.title}</strong><div class="game-screen-actions">
        <button type="button" data-fullscreen aria-pressed="false" data-tooltip="Expand this game to fill the screen.">Full screen</button>
      </div></div>
      <section class="${game.id}" id="${game.id}"></section>
    </div>`;
  const gameRoot = root.querySelector("section");
  fullscreen(root.querySelector(".game-shell"));
  gameRoot.innerHTML = `<div class="surface preview-loading" role="status"><h1>${game.title}</h1><p>Loading sample questions…</p></div>`;
  try {
    if (mode === "battle") {
      const api = gameApi();
      const [{ mountCardBattles }, rules, initial] = await Promise.all([
        import("./card-battles.js"), api("/catalog"), api("/demo/lobby"),
      ]);
      const instantAnswers = read("instant-answers", false) === true;
      const session = mountCardBattles(gameRoot, {
        api, endpoint: "/demo", rules, initial, esc: escape, sourceButton, instantAnswers,
      });
      gameRoot.insertAdjacentHTML("beforebegin", `<details class="cb-guide"><summary>Demo profile</summary>
        <label>Submit answers <select name="demo-instant-answers">
          <option value="false"${instantAnswers ? "" : " selected"}>Press Lock answer</option>
          <option value="true"${instantAnswers ? " selected" : ""}>Submit on selection</option>
        </select></label></details>`);
      root.querySelector("[name=demo-instant-answers]").addEventListener("change", (event) => {
        const enabled = event.target.value === "true";
        write("instant-answers", enabled);
        session.setInstantAnswers(enabled);
      });
    } else await arcade(gameRoot);
  } catch (error) {
    gameRoot.innerHTML = `<div class="surface" role="alert"><h1>${game.title}</h1><p>${escape(error.message)}</p><a class="button" href="">Try again</a></div>`;
  }
}

if (Object.hasOwn(games, mode)) void mount();
