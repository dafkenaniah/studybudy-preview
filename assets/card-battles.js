import { bindGameAudio } from "./game-audio.js";
import { animateDrain, animateEntry, animateEvolution, animateGuard, animateMastery, animateStrike, captureKnockouts } from "./card-battle-effects.js";
import { tournamentPanel } from "./card-battle-tournament.js";

const art = (card) => new URL(`./media/card-${card.art}.webp`, import.meta.url).pathname;
const tag = (text, tone = "") => `<span class="cb-tag ${tone}">${text}</span>`;
const title = (text, attr) => `<button type="button" class="cb-button" ${attr}>${text}</button>`;
const image = (card, lazy = false) => `<img src="${art(card)}" alt="" draggable="false"${lazy ? ' loading="lazy"' : ""}>`;
const formOf = (card, evolved) => evolved && card.evolution ? { ...card, ...card.evolution,
  attack: card.attack + card.evolution.attack, health: card.health + card.evolution.health } : card;
const crest = { heal: "✦", guard: "◈", boost: "✧", defense: "◇" };
const cue = {
  draw: "reveal", correct: "correct", miss: "wrong", timeout: "wrong", summon: "crystal", strike: "impact",
  challenge: "assist", support: "pickup", unlock: "life", guard: "shield", heal: "recover", trap: "shield",
  "guard-attempt": "reveal", "guard-miss": "wrong",
  evolve: "crystal", "evolution-ready": "life", "mastery-ready": "life", "special-ready": "life", "extra-turn": "life",
  redirect: "assist", eliminate: "assist", drain: "hurt", swap: "select",
  revive: "recover", ward: "shield", "team-heal": "recover", "earn-defense": "pickup", "strike-declared": "assist",
};
const pageSize = 20;
const questionAbilities = new Set(["redirect", "eliminate"]);
const detailPanels = [".cb-guide", ".cb-swaps", ".cb-move-log"];

function replaceChanged(current, next) {
  if (current.outerHTML !== next.outerHTML) current.replaceWith(next);
}

function syncBattlefield(field, nextField) {
  replaceChanged(field.querySelector(".cb-turn"), nextField.querySelector(".cb-turn"));
  for (const nextSide of nextField.querySelectorAll(".cb-side")) {
    const side = field.querySelector(`[data-side="${nextSide.dataset.side}"]`);
    replaceChanged(side.querySelector(".cb-life"), nextSide.querySelector(".cb-life"));
    const units = side.querySelector(".cb-units");
    const unitKey = (node) => node.dataset.unit || node.className;
    const previous = new Map([...units.children].map((node) => [unitKey(node), node]));
    [...nextSide.querySelector(".cb-units").children].forEach((next, index) => {
      const key = unitKey(next);
      const current = previous.get(key) || next;
      previous.delete(key);
      if (current !== next && next.dataset.unit) {
        current.className = next.className;
        const picture = current.querySelector(".cb-unit-art img");
        const nextPicture = next.querySelector(".cb-unit-art img");
        if (picture.getAttribute("src") !== nextPicture.getAttribute("src") ||
            picture.dataset.cardHue !== nextPicture.dataset.cardHue) {
          picture.parentElement.replaceChildren(nextPicture);
        }
        replaceChanged(current.querySelector(".cb-unit-plaque"), next.querySelector(".cb-unit-plaque"));
      }
      if (current !== units.children[index]) units.insertBefore(current, units.children[index] || null);
    });
    for (const retired of previous.values()) retired.remove();
  }
}

export function mountCardBattles(element, { api, endpoint, initial, rules, esc, sourceButton, instantAnswers = false }) {
  const soloOnly = initial.demo || initial.solo;
  const actPool = initial.act_mode === "pool";
  const actTournament = initial.act_mode === "private";
  const deck = initial.demo ? "the science deck" : initial.solo ? "your course deck" : "your shared course deck";
  const groupLobby = !soloOnly && initial.personal;
  const peerLabel = initial.act_mode ? "player" : groupLobby ? "group member" : "classmate";
  let lobby = initial;
  let match = null;
  let view = "lobby";
  let dismissed = null;
  let error = "";
  let errorInteractive = false;
  let signature = "";
  let lastHeartbeat = 0;
  let timer;
  let queued = Promise.resolve();
  let polling = false;
  let unavailable = false;
  let moving = false;
  let destroyed = false;
  let answers = new Set();
  let answerSubmitting = false;
  let picks = {};
  let tradePeer = null;
  let tradeCards = {};
  let category = "sprites";
  let filter = lobby.demo ? "species" : "all";
  let habitat = "";
  let elementFilter = "";
  let page = 0;
  let rankings = null;
  let lastRankRefresh = 0;
  let lineupCard = null;
  let lineupReplace = "";
  let seenEvents = new Set();
  let pendingEvents = [];
  let announcement = "";
  let questionEndsAt = null;
  let prizeDraft = null;
  let prizeBracket = null;
  const controller = new AbortController();
  const play = isManager() && !actTournament ? () => {} : bindGameAudio(element);
  const moveStatus = document.createElement("div");
  moveStatus.className = "cb-move-status";
  moveStatus.setAttribute("role", "status");
  element.after(moveStatus);
  const request = (path, method, body) => api(endpoint + path, method, body, { signal: controller.signal });
  const button = (label, action, value = "", opts = {}) => title(esc(label),
    `data-battle="${action}" data-key="${esc(value)}" ${opts.primary ? 'data-emphasis="true"' : ""} ${opts.disabled ? "disabled" : ""} ${opts.tip ? `data-tooltip="${esc(opts.tip)}"` : ""}`);
  const cardName = (key) => (rules.sprites[key] || rules.support[key] || rules.traps[key])?.name || "Card";
  const battleForm = (unit) => formOf(rules.sprites[unit.kind], unit.evolved);
  const motionEnabled = () => typeof element.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function isManager() { return lobby.manager; }

  function instructions() {
    return `<details class="cb-guide"><summary>How to play</summary><ul>
      <li>Draw a question each turn. A correct answer lets you strike, guard, or summon. Stronger creatures unlock at 3, 6, and 10 correct answers.</li>
      <li>Each question gives you ${rules.question_seconds} seconds. Correct answers on your turn earn a critical hit chance on your next basic attack. ${rules.critical_tiers.map(([seconds, chance]) => `${chance}% within ${seconds} seconds`).join(", ")}. A critical hit adds up to ${rules.critical_max_bonus} damage before defenses.</li>
      <li>Use the number keys to select answer choices while the question is focused.</li>
      <li>Featured species can evolve at 4, 7, 11, or 14 correct answers. Correct challenge and defense answers count. Evolving a creature on your field uses your command and grants +1 attack and +2 health.</li>
      <li>Answer ${rules.special_streak} questions correctly in a row to charge a signature move or evolved ability. After you spend it, earn another with a fresh streak. A miss resets an unfinished streak.</li>
      <li>Use a charged question ability before submitting your answer. Use a charged combat ability after a correct draw.</li>
      <li>A missed answer can open the door to a harder question on the same topic. Your rival can choose to restore life or drain yours if you miss again.</li>
      <li>Bring up to ${rules.deck_size} creatures, including one starter. Field up to two at a time. Swapped creatures keep their health and evolution on the bench.</li>
      <li>Guard uses your command to draw a separate question from the hardest available tier. A correct answer raises ${rules.guard_shield} shield against life damage. A miss or timeout ends your turn.</li>
      <li>Equip ${rules.defense_slots} defenses in your collection. Start with one in hand, then draw a random equipped defense each time you evolve or defeat a creature. Set a defense face down and answer correctly when its trigger occurs to block an incoming strike.</li>
      <li>An attack on an open field hits life directly. If your field is empty when you earn a command, summon an unlocked creature. Keep answering questions to unlock any remaining reserves.</li>
      <li>Each knockout costs ${rules.knockout_loss} life. A player loses when their life reaches zero or their entire lineup is knocked out.</li>
      <li>Earn points by completing battles. Winners also get a chance at a creature card. Open the collection to spend points, set your lineup, or equip a card earned through an A on an exam.</li>
    </ul></details>`;
  }

  function banner() {
    return `<header class="cb-banner"><div class="cb-banner-copy"><h1>${esc(lobby.name)}</h1>
      <p>${lobby.demo ? "Answer science questions, summon creatures, and duel an AI opponent." :
        soloOnly ? "Answer your own course questions to summon creatures and duel an AI opponent." :
        actTournament ? "Duel invited players using ACT English and Math questions." :
        actPool ? "Play against another ACT Prep player or practice against an AI opponent." :
        isManager() ? `Manage Knowledge Is Power for learners in this ${groupLobby ? "study group" : "classroom module"}.` :
          `Answer course questions to summon creatures and duel a ${peerLabel} or an AI opponent.`}</p>
      <div class="cb-actions">${isManager() && !actTournament ? button(lobby.unlocked ? "Lock battles" : "Unlock battles", "settings", "", { primary: true,
        tip: lobby.unlocked ? "Disable battles for learners, pause active duels, and clear open invitations." : "Enable battles for enrolled learners." }) :
        `${button("Collection", "collection", "", { primary: true })}${tag(`${lobby.points || 0} battle points`)}`}
      ${initial.act_mode ? '<a class="cb-button" href="/assets/act-prep.html">Back to ACT Prep</a>' : ""}
      ${soloOnly || actTournament ? "" : button("Leaderboard", "rankings", "", { tip: `See the ${actPool ? "ACT Prep pool" : groupLobby ? "study group" : "module"} rankings.` })}</div></div>
      ${image(rules.sprites.lantern)}</header>`;
  }

  function soloPanel() {
    return `<section class="cb-panel cb-ai"><h2>Play vs AI</h2>
      <p>${lobby.demo ? "Try three opponents with the same sample science questions." :
        soloOnly ? "Choose an opponent by difficulty." : actPool ? "Practice ACT English and Math in a solo duel." : "Practice with your assigned course questions in a solo duel."}</p>
      ${lobby.active ? button("Resume battle", "resume", lobby.active, { primary: true }) :
        `<div class="cb-ai-choices">${Object.entries(rules.opponents).map(([key, opponent]) =>
          `<div><strong>${esc(opponent.name)}</strong>${button(`Play ${opponent.label}`, "start-cpu", key, { primary: key === "standard",
            tip: `${opponent.name} plays at ${opponent.label.toLowerCase()} difficulty.` })}</div>`).join("")}</div>`}
      ${soloOnly && lobby.last ? `<div class="cb-actions">${button("Last battle results", "results", lobby.last)}</div>` : ""}</section>`;
  }

  function offerDetails(offer) {
    const description = offer.kind === "battle" ? `Battle with ${offer.name}` : offer.sent ?
      `Offer ${cardName(offer.give)} to ${offer.name} for ${cardName(offer.want)}` :
      `${offer.name} offers ${cardName(offer.give)} for your ${cardName(offer.want)}`;
    return `<li class="cb-list-row"><div><strong>${esc(description)}</strong><small>${offer.accepted ? "Waiting for a reply" : "Your response is needed"}</small></div>
      <div class="cb-actions">${!offer.accepted ? button("Accept", "accept", offer.id, { primary: true }) : ""}${button(offer.sent ? "Cancel" : "Decline", "decline", offer.id)}</div></li>`;
  }

  function tradeForm(peer) {
    const options = (cards) => cards.map((key) => `<option value="${esc(key)}">${esc(cardName(key))}</option>`).join("");
    return `<form class="cb-trade" data-battle-trade="${esc(peer.id)}">
      <label>Offer a support card<select aria-label="Offer a support card" name="give" required><option value="">Select card</option>${options(Object.keys(lobby.collection))}</select></label>
      <label>Request a support card<select aria-label="Request a support card" name="want" required><option value="">Select card</option>${options(peer.cards)}</select></label>
      <div class="cb-actions"><button type="submit" class="cb-button" data-emphasis="true">Send trade</button>${button("Close trade", "trade-form", peer.id)}</div></form>`;
  }

  function rankingView() {
    return `<section class="cb-panel cb-rankings"><header class="cb-panel-header"><h1>${actPool ? "ACT Prep" : groupLobby ? "Study group" : "Module"} leaderboard</h1>
      ${button("Back to lobby", "lobby")}</header>
      <p>${esc(rankings.module)} · Wins earn 3 points. Draws earn 1.</p>
      ${rankings.rankings.length ? `<div class="cb-ranking-scroll"><table>
        <thead><tr><th scope="col">Rank</th><th scope="col">Learner</th><th scope="col">Wins</th><th scope="col">Losses</th><th scope="col">Draws</th><th scope="col">Points</th></tr></thead>
        <tbody>${rankings.rankings.map((row) => `<tr><td>${row.rank}</td><th scope="row">${esc(row.name)}</th>
        <td>${row.wins}</td><td>${row.losses}</td><td>${row.draws}</td><td>${row.points}</td></tr>`).join("")}</tbody>
      </table></div>` : "<p>No learners are enrolled yet.</p>"}</section>`;
  }

  function lobbyView() {
    if (soloOnly) return `${banner()}${soloPanel()}${instructions()}`;
    const tournament = tournamentPanel(lobby, { button, tag, esc, catalog: rules, prizes: tournamentPrizes() });
    if (actTournament) return `${banner()}${tournament}${instructions()}`;
    if (isManager()) {
      return `${banner()}<section class="cb-panel"><h2>${groupLobby ? "Study group access" : "Module access"}</h2>${tag(lobby.unlocked ? "Enabled for learners" : "Disabled for learners", lobby.unlocked ? "mint" : "gold")}
        <p>${lobby.unlocked ? "Learners with a shared assigned course can invite each other or join matchmaking." : "Unlock battles to let learners join. Paused duels resume when both players return."}</p></section>${tournament}${instructions()}`;
    }
    const players = lobby.peers.map((peer) => `<li class="cb-list-row"><div><strong>${esc(peer.name)}</strong>
      <small>${peer.busy ? "In a battle" : peer.ready ? "Looking for a match" : "Online"}</small></div><div class="cb-actions">
      ${button("Invite", "invite", peer.id, { disabled: peer.busy || Boolean(lobby.active), tip: `Invite this ${peerLabel} to a battle.` })}
      ${peer.cards.length && Object.keys(lobby.collection).length ? button("Trade", "trade-form", peer.id, { tip: "Offer a support card in exchange for one of theirs." }) : ""}</div>
      ${tradePeer === peer.id ? tradeForm(peer) : ""}</li>`).join("");
    return `${banner()}${tournament}<div class="cb-lobby-columns"><section class="cb-panel"><header class="cb-panel-header"><h2>${actPool ? "Players" : groupLobby ? "Group members" : "Classmates"} online</h2>
      ${tag(lobby.unlocked ? String(lobby.peers.length) : "Locked", lobby.unlocked ? "mint" : "gold")}</header>
      ${!lobby.unlocked ? `<p>${groupLobby ? "The group manager has locked battles for this study group." : "Your teacher has locked battles for this module."}</p>` :
        `${lobby.active ? button("Resume battle", "resume", lobby.active, { primary: true }) :
          button(lobby.ready ? "Stop looking" : "Find a match", lobby.ready ? "stop" : "ready", "", { primary: !lobby.ready, tip: `Find a ${peerLabel} who is also looking for a match.` })}
        ${players ? `<ul class="cb-list">${players}</ul>` : `<p>${actPool ? "Select Find a match to wait for another player." : `Open this lobby with a ${peerLabel} who shares one of your assigned courses.`}</p>`}`}</section>
      <section class="cb-panel"><header class="cb-panel-header"><h2>Invitations</h2></header>
      ${lobby.offers.length ? `<ul class="cb-list">${lobby.offers.map(offerDetails).join("")}</ul>` : "<p>Battle and trade invitations appear here.</p>"}
      ${lobby.last ? button("Last battle results", "results", lobby.last) : ""}</section></div>
      ${lobby.unlocked && !lobby.active ? soloPanel() : ""}${instructions()}`;
  }

  function collection() {
    const names = { sprites: "Creatures", support: "Support", traps: "Defense" };
    const owned = category === "sprites" ? lobby.monsters : category === "support" ? lobby.collection : lobby.traps;
    const inventory = owned || {};
    const creatureMode = category === "sprites";
    const pairMode = filter === "species" || filter === "legendary";
    const starters = lobby.lineup.filter((entry) => !rules.sprites[entry].required);
    const space = lobby.lineup.length < rules.deck_size;
    const defenses = lobby.equipped_defenses || [lobby.equipped_trap].filter(Boolean);
    const entries = Object.entries(rules[category]).filter(([key, card]) => {
      if (creatureMode && ((habitat && card.habitat !== habitat) || (elementFilter && card.element !== elementFilter))) return false;
      return filter === "all" || (filter === "owned" && inventory[key]) || (filter === "shop" && !inventory[key]) ||
        (creatureMode && ((filter === "lineup" && lobby.lineup.includes(key)) ||
          (filter === "species" && card.evolution) || (filter === "legendary" && card.legendary) || String(card.required) === filter));
    });
    if (filter === "species") entries.sort(([, a], [, b]) => Number(a.legendary) - Number(b.legendary));
    const limit = pairMode ? 12 : pageSize;
    const pages = Math.max(1, Math.ceil(entries.length / limit));
    page = Math.min(page, pages - 1);
    const tile = ([key, card]) => {
      const creature = creatureMode;
      const slotted = creature ? lobby.lineup.includes(key) : category === "support" ? lobby.equipped === key : defenses.includes(key);
      const forms = pairMode && card.evolution;
      const slots = lineupCard === key ? lobby.lineup.filter((kind) => !card.required || rules.sprites[kind].required || starters.length > 1) : [];
      const lastStarter = starters.length === 1 && starters[0] === key;
      const lineupForm = `<form class="cb-lineup-form" data-battle-lineup="${esc(key)}">
        <label>Replace a creature<select name="lineup-replace" required><option value="">Choose a slot</option>
        ${slots.map((kind) => `<option value="${esc(kind)}"${lineupReplace === kind ? " selected" : ""}>${esc(cardName(kind))}</option>`).join("")}</select></label>
        <div class="cb-actions"><button type="submit" class="cb-button" data-emphasis="true">Replace</button>
        ${button("Cancel", "choose-lineup", key)}</div></form>`;
      return `<article class="cb-collectible ${card.tone || ""}" ${creature ? `data-habitat="${esc(card.habitat)}" data-element="${esc(card.element)}"${card.legendary ? " data-legendary" : ""}` : ""}
        ${card.flavor ? `data-tooltip="${esc(card.flavor)}"` : ""}>
        <div class="cb-collectible-art${forms ? " cb-form-pair" : ""}">
        ${creature ? `<span class="cb-habitat">${esc(card.habitat)}</span>${card.legendary ? '<span class="cb-rarity">Legendary</span>' : ""}` : ""}
        ${forms ? `<div>${image(card, true)}</div><span aria-hidden="true">→</span><div>${image(card.evolution, true)}</div>` :
          creature ? image(card, true) : `<span aria-hidden="true">${crest[card.kind] || crest.defense}</span>`}</div>
        <div class="cb-collectible-body"><h3>${esc(card.name)}</h3>
        <p>${creature ? `<b class="cb-element">${esc(card.element)}</b> · ${card.attack} attack · ${card.health} health<br>${card.required ? `Summon at ${card.required} correct` : "Starter"}` : esc(card.effect)}</p>
        ${card.evolution ? `<details class="cb-evolution-details" ${forms ? "open" : ""}>
          <summary>${esc(card.evolution.name)} <small>· ${card.evolution.at} correct</small></summary>
          <dl><dt>${esc(card.move.name)}</dt><dd>${esc(card.move.description)}</dd>
            <dt>${esc(card.evolution.move.name)}</dt><dd>${esc(card.evolution.move.description)}</dd>
            <dt class="cb-collectible-mastery">${esc(card.evolution.mastery.name)} <small>· Evolved ability</small></dt>
            <dd>${esc(card.evolution.mastery.description)}</dd></dl></details>` : ""}
        ${slotted ? creature ? button("Remove from lineup", "remove-lineup", key, { disabled: lastStarter,
          tip: lastStarter ? "Keep at least one starter in your lineup." : "Move this creature to your reserves." }) : category === "traps" ?
          tag(`Equipped · Slot ${defenses.indexOf(key) + 1}`, "mint") : button("Unequip", "equip") : inventory[key] ?
          (creature ? lineupCard === key ? lineupForm : button("Add to lineup", space ? "lineup" : "choose-lineup", key,
            { tip: space ? "Add this creature to an open slot." : "Choose a creature in your lineup to replace." }) :
            category === "support" ? button("Equip", "equip", key, { tip: "Equip for your next battle." }) : tag("Owned")) :
          card.cost > 0 ? button(`Unlock · ${card.cost} pts`, "buy", key, { disabled: lobby.points < card.cost,
            tip: lobby.points < card.cost ? "Earn more battle points by completing matches." : "Spend earned battle points to add this card to your collection." }) : tag("Starter")}</div></article>`;
    };
    const facets = (name, label, field, selected) => `<label>${label}<select name="${name}">
      <option value="">All ${label.toLowerCase()}s</option>${[...new Set(Object.values(rules.sprites).map((card) => card[field]))]
        .sort().map((value) => `<option value="${esc(value)}"${selected === value ? " selected" : ""}>${esc(value)}</option>`).join("")}</select></label>`;
    return `<section class="cb-panel cb-collection"><header class="cb-panel-header"><h1>Card collection</h1>${tag(`${lobby.points || 0} battle points`, "gold")}</header>
      <div class="cb-actions cb-collection-tools">${button("Back to lobby", "lobby")}
      ${Object.entries(names).map(([key, label]) => button(label, "category", key, { primary: category === key })).join("")}
      <label>Show <select name="card-filter"><option value="all">All cards</option><option value="owned">Owned</option><option value="shop">Available to unlock</option>
      ${creatureMode ? `<option value="lineup">In lineup</option><option value="legendary">Legendary</option><option value="species">Species &amp; evolutions</option>${[0, 3, 6, 10].map((count) => `<option value="${count}">${count ? `${count} correct answers` : "Starter tier"}</option>`).join("")}` : ""}</select></label>
      ${creatureMode ? facets("card-habitat", "Habitat", "habitat", habitat) + facets("card-element", "Element", "element", elementFilter) : ""}</div>
      <p class="cb-small">${Object.keys(inventory).length} of ${Object.keys(rules[category]).length} owned${entries.length < Object.keys(rules[category]).length ?
        ` · ${entries.length} matching` : ""}</p>
      ${creatureMode ? `<div class="cb-lineup"><strong>Your lineup · ${lobby.lineup.length}/${rules.deck_size} creatures</strong>
        <ul>${lobby.lineup.map((kind) => `<li>${esc(cardName(kind))}${kind === starters[0] ? " · Lead" : ""}</li>`).join("")}</ul></div>` : ""}
      ${category === "traps" ? `<div class="cb-lineup"><strong>Defense loadout</strong><p class="cb-small">Each defense you earn is drawn at random from these slots.</p>
        <div class="cb-defense-loadout">${defenses.map((key, i) => `<label>Defense ${i + 1}<select name="defense-slot-${i}" data-defense-slot="${i}">
          ${Object.keys(inventory).map((id) => `<option value="${esc(id)}"${key === id ? " selected" : ""}>${esc(cardName(id))}</option>`).join("")}
          </select><small>${esc(rules.traps[key].effect)}</small></label>`).join("")}</div></div>` : ""}
      <div class="cb-collection-grid${pairMode ? " cb-species-grid" : ""}">${entries.slice(page * limit, (page + 1) * limit).map(tile).join("") || '<p>No cards match this filter.</p>'}</div>
      ${pages > 1 ? `<div class="cb-actions cb-pages">${button("Previous", "previous-page", "", { disabled: page === 0 })}<span>Page ${page + 1} of ${pages}</span>${button("Next", "next-page", "", { disabled: page + 1 === pages })}</div>` : ""}</section>`;
  }

  function fighter(player, slot, own) {
    const unitCard = (unit) => {
      const base = rules.sprites[unit.kind];
      const card = formOf(base, unit.evolved);
      const ready = own && base.evolution && !unit.evolved && player.correct >= base.evolution.at;
      return `<div class="cb-unit${unit.evolved ? " cb-evolved" : ""}" data-unit="${esc(unit.id)}">
        <div class="cb-unit-art">${image(card)}</div><div class="cb-unit-plaque">
        <strong>${esc(card.name)}</strong><span>${card.attack} attack · ${unit.hp}/${card.health} health</span>
        ${unit.rebirth ? '<span class="cb-form-status">Rebirth ward</span>' : ""}
        ${ready ? '<span class="cb-form-status">Ready to evolve</span>' : ""}
        <meter class="cb-unit-health" min="0" max="${card.health}" value="${unit.hp}" aria-label="${esc(`${card.name} health`)}"></meter></div></div>`;
    };
    const maximum = match.max_life ?? rules.life;
    return `<section class="cb-side ${own ? "cb-own" : "cb-opponent"}" data-side="${slot}" aria-label="${esc(own ? "Your side" : player.name)}">
      <div class="cb-units">${player.board.map(unitCard).join("") || "<span class=\"cb-empty-field\">Open field</span>"}
      ${player.trap_armed ? '<span class="cb-card-back" aria-hidden="true">◇</span>' : ""}</div>
      <div class="cb-life"><div><strong>${esc(own ? "You" : player.name)}</strong><span>${player.life} / ${maximum} life</span></div>
        <p>${player.creatures_remaining} ${player.creatures_remaining === 1 ? "creature" : "creatures"} left</p>
        <p>${player.correct} correct · ${player.defense_cards} defense ${player.defense_cards === 1 ? "card" : "cards"}${player.guard ? ` · ${player.guard} shield` : ""}${player.boost ? ` · +${player.boost} next strike` : ""}${player.weakened ? ` · −${player.weakened} next strike` : ""}${player.trap_armed ? " · Defense set" : ""}${player.swap_locked ? " · Swaps blocked" : ""}</p>
        ${own && typeof player.special_ready === "boolean" ? `<p class="cb-special-status">${player.special_ready ? "Special move charged" :
          `Special move · ${player.special_streak}/${rules.special_streak} correct in a row`}</p>` : ""}
        <meter min="0" max="${maximum}" value="${player.life}" aria-label="${esc(own ? "Your life" : `${player.name} life`)}"></meter></div>
      </section>`;
  }

  function attackCreature(attack) {
    return formOf(rules.sprites[attack.sprite], attack.evolved).name;
  }

  function attackCallout() {
    const attack = match.events.findLast(({ kind }) => kind === "strike" || kind === "strike-declared");
    if (!attack) return "";
    const incoming = attack.kind === "strike-declared" && ["trap-offer", "trap-answer"].includes(match.phase);
    if (attack.kind === "strike-declared" && !incoming) return "";
    const type = attack.mastery ? "Mastery" : attack.move ? "Signature" : "";
    const label = `${incoming ? "Incoming attack" : "Last attack"}${type ? ` · ${type}` : ""}`;
    const owner = attack.player === match.you ? "You" : match.players[attack.player].name;
    return `<div class="cb-attack-callout" ${incoming ? 'data-incoming="true"' : ""}>
      <small>${label}</small><strong>${esc(attack.move || "Basic attack")}</strong>
      <span>${esc(owner)} · ${esc(attackCreature(attack))}</span></div>`;
  }

  function battlefield() {
    const { you, players, turn, phase } = match;
    const turnTag = phase === "ended" ? "Battle complete" : match.bonus_turn ?
      `${match.actor === you ? "Your" : "Rival"} bonus turn` : `Turn ${turn}`;
    return `<div class="cb-field" data-match="${esc(match.id)}"><div class="cb-turn">${tag(turnTag, match.bonus_turn && phase !== "ended" ? "gold" : "")}${attackCallout()}</div>
      <span class="cb-impact" aria-hidden="true"></span>
      <div class="cb-vfx" aria-hidden="true"></div>
      ${fighter(players[you], you, true)}${fighter(players[1 - you], 1 - you, false)}</div>`;
  }

  function question() {
    const { card, phase } = match;
    const multi = card.required > 1;
    const heading = { "trap-answer": "Defense question", "guard-answer": "Guard question", challenge: "Challenge question", "redirect-answer": "Relayed question" }[phase] || "Question card";
    return `<form class="cb-question" data-battle-question><div class="cb-panel-header"><h2 tabindex="-1">${heading}</h2>
      ${card.defense ? tag(`Block ${card.defense}%`, "mint") : phase === "guard-answer" ? tag(`Earn ${rules.guard_shield} shield`, "mint") : tag(esc(card.topic || card.title))}</div>
      <div class="cb-question-clock" data-question-clock data-tooltip="Submit your answer before time runs out. A timeout counts as a missed question.">
        <strong data-clock-label>${rules.question_seconds}s left</strong>
        <progress max="${rules.question_seconds}" value="${rules.question_seconds}" aria-label="Question time remaining"></progress>
      </div>
      ${phase === "redirect-answer" ? `<p>A correct answer counts toward your abilities. A miss drains up to ${rules.redirect_drain} of your life through shields.</p>` : ""}
      ${phase === "guard-answer" ? "<p>Answer correctly to shield your life. Your turn ends when you answer or time runs out.</p>" : ""}
      <p class="cb-prompt">${esc(card.prompt)}</p><fieldset class="cb-choice-set" ${answerSubmitting ? "disabled" : ""}>
      <legend>${multi ? `Select ${card.required} answers` : "Select one answer"}${instantAnswers ?
        ` · Submits ${multi ? "after the last selection" : "immediately"}` : ""}</legend>
      ${card.choices.map((text, index) => `<label class="cb-choice"><input type="${multi ? "checkbox" : "radio"}" name="answer" value="${index}"
        ${answers.has(index) ? "checked" : multi && answers.size >= card.required ? "disabled" : ""}>
        <span class="cb-letter" aria-hidden="true">${String.fromCharCode(65 + index)}</span><span>${esc(text)}</span></label>`).join("")}</fieldset>
      ${!instantAnswers || (errorInteractive && answers.size === card.required) ?
        `<button type="submit" class="cb-button" data-emphasis="true" ${answers.size !== card.required || answerSubmitting ? "disabled" : ""}>
        ${instantAnswers ? "Retry answer" : "Lock answer"}</button>` : ""}</form>
      ${phase === "answer" ? masteryOptions(match.players[match.you], { answering: true }) : ""}`;
  }

  function updateQuestionClock() {
    const clock = element.querySelector("[data-question-clock]");
    if (!clock || questionEndsAt === null) return;
    const remaining = Math.max(0, (questionEndsAt - performance.now()) / 1000);
    const seconds = Math.ceil(remaining);
    const label = clock.querySelector("[data-clock-label]");
    const text = seconds ? `${seconds}s left` : "Time’s up";
    if (label.textContent !== text) label.textContent = text;
    clock.querySelector("progress").value = remaining;
    clock.toggleAttribute("data-urgent", seconds <= 5);
    const form = clock.closest("form");
    form.querySelector("fieldset").disabled = !seconds || answerSubmitting;
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = !seconds || answerSubmitting || answers.size !== match.card.required;
  }

  function picker(name, label, options) {
    return `<label>${esc(label)}<select name="${name}" data-command-pick><option value="">Choose ${esc(label.toLowerCase())}</option>
      ${options.map(([id, text]) => `<option value="${esc(id)}" ${picks[name] === id ? "selected" : ""}>${esc(text)}</option>`).join("")}</select></label>`;
  }

  function unitOptions(units) {
    return units.map((unit) => [unit.id, `${battleForm(unit).name} · ${unit.hp} health`]);
  }

  function evolutionOptions(player) {
    const candidates = player.board.filter((unit) => rules.sprites[unit.kind].evolution && !unit.evolved);
    if (!candidates.length) return "";
    return `<section class="cb-evolutions"><h3>Evolution</h3><div class="cb-evolution-options">
      ${candidates.map((unit) => {
        const base = rules.sprites[unit.kind];
        const evolved = base.evolution;
        const remaining = Math.max(0, evolved.at - player.correct);
        return `<article><div class="cb-evolution-icon">${image(evolved)}</div><div>
          <strong>${esc(evolved.name)}</strong>
          <progress value="${Math.min(player.correct, evolved.at)}" max="${evolved.at}" aria-label="${esc(`${base.name} evolution progress`)}"></progress>
          <p>${player.correct >= evolved.at ? "Evolution ready" : `${player.correct}/${evolved.at} correct · ${remaining} to go`}</p>
          ${button(`Evolve ${base.name}`, "evolve", unit.id, { disabled: remaining > 0,
            tip: `Use your command to gain +1 attack, +2 health${player.used_signatures?.includes(unit.kind) ? "." : ` and ${evolved.move.name}.`}` })}</div></article>`;
      }).join("")}</div></section>`;
  }

  function reviveOptions(player, unit) {
    const options = player.fallen.map((ally) => [ally.id, `Revive ${battleForm(ally).name}`]);
    if (!unit.rebirth) options.push(["self", "Ward this creature"]);
    return options;
  }

  function selectedReviveTarget(player, unit) {
    const options = reviveOptions(player, unit);
    return options.length === 1 ? options[0][0] : picks[`revive-${unit.id}`];
  }

  function masteryOptions(player, { answering = false, targetReady = false } = {}) {
    const candidates = player.board.filter((unit) => unit.evolved &&
      (!answering || questionAbilities.has(battleForm(unit).mastery.effect)));
    if (!candidates.length) return "";
    return `<section class="cb-mastery" aria-label="Evolved abilities"><h3>Evolved abilities</h3><div class="cb-mastery-grid">
      ${candidates.map((unit) => {
        const form = battleForm(unit);
        const move = form.mastery;
        const { effect } = move;
        const questionMove = questionAbilities.has(effect);
        const rival = match.players[1 - match.you];
        const usesStreak = typeof player.special_ready === "boolean";
        const maximum = usesStreak ? rules.special_streak : rules.mastery_recharge;
        const remaining = usesStreak ? (player.special_ready ? 0 : maximum - player.special_streak) :
          Math.max(0, (player.mastery_ready_at?.[unit.kind] || 0) - player.correct);
        const revival = effect === "revive" ? reviveOptions(player, unit) : [];
        let restriction = "";
        if (effect === "extra-turn" && match.bonus_turn) restriction = "Available on your next regular turn";
        else if (effect === "extra-choice" && rival.extra_choice) restriction = "Your rival already has an extra choice queued";
        else if (effect === "steal-defense" && !rival.defense_cards) restriction = "Your rival has no unplayed defense cards";
        else if (effect === "eliminate" && answering && (match.card.trimmed ||
          match.card.choices.length - match.card.required < 2)) restriction = "No more choices can be removed";
        else if (effect === "team-heal" && player.life === match.max_life &&
          [...player.board, ...player.bench].every((ally) => ally.hp === battleForm(ally).health)) restriction = "Your team is at full health";
        else if (effect === "revive") {
          if (!revival.length) restriction = "Already warded";
          else if (!selectedReviveTarget(player, unit)) restriction = "Choose a creature to revive or ward";
        } else if (!questionMove && effect !== "team-heal" && !targetReady) restriction = "Choose a target above";
        const playable = !remaining && !restriction && (!questionMove || answering);
        const status = remaining ? `${remaining} ${remaining === 1 ? "answer" : "answers"} to ${usesStreak ? "complete your streak" : "recharge"}` : restriction ||
          (questionMove && !answering ? "Ready to use on a drawn question" : "Ready");
        const label = effect === "redirect" ? `Pass question · ${move.name}` : effect === "eliminate" ? `Remove a choice · ${move.name}` : move.name;
        return `<article data-effect="${move.effect}">
          <div class="cb-mastery-label"><strong>${esc(move.name)}</strong><small>${esc(form.name)}</small></div>
          <p>${esc(move.description)}</p>
          ${revival.length > 1 && !remaining ? picker(`revive-${unit.id}`, "Revive or ward", revival) : ""}
          ${remaining ? `<progress value="${maximum - remaining}" max="${maximum}" aria-label="${esc(`${move.name} recharge`)}"></progress>` : ""}
          <div class="cb-mastery-footer">${tag(status, playable ? "mint" : "")}
            ${questionMove && !answering ? "" : button(label, "mastery", unit.id,
              { primary: playable, disabled: !playable, tip: move.description })}</div></article>`;
      }).join("")}</div></section>`;
  }

  function swapOptions(player, summonable) {
    if (!player.board.length) return "";
    const resting = player.bench.map((unit) => [`bench:${unit.id}`, `${battleForm(unit).name} · ${unit.hp} health`]);
    const fresh = summonable.filter((kind) => !player.bench.some((unit) => unit.kind === kind))
      .map((kind) => [`lineup:${kind}`, cardName(kind)]);
    const choices = [...resting, ...fresh];
    if (!choices.length) return "";
    return `<details class="cb-swaps"><summary>Swap creatures${player.swap_locked ? " · Blocked" : ""}</summary>
      <p>Creatures on your bench keep their health, evolution, and ability recharge.</p>
      ${player.swap_locked ? "<p>Your rival blocked swaps for this turn.</p>" :
        `<div class="cb-swap-picks">${player.board.length > 1 ? picker("swap-out", "Swap out", unitOptions(player.board)) : ""}
        ${picker("swap-in", "Bring in", choices)}${button("Swap", "swap", "", {
          disabled: !picks["swap-in"] || (player.board.length > 1 && !picks["swap-out"]),
          tip: "Send your active creature to the bench and end your turn.",
        })}</div>`}</details>`;
  }

  function commands() {
    const player = match.players[match.you];
    const enemy = match.players[1 - match.you];
    const unavailable = new Set([...player.board, ...player.fallen].map((unit) => unit.kind));
    const canSummon = player.lineup.filter((key) => !unavailable.has(key) && rules.sprites[key].required <= player.correct);
    const summonPicker = picker("sprite", "Creature", canSummon.map((key) => {
      const resting = player.bench.find((unit) => unit.kind === key);
      return [key, resting ? `${battleForm(resting).name} · Bench` : cardName(key)];
    }));
    if (match.must_summon) {
      return `<h2>Summon a creature</h2><p>Your field is open. Choose a creature from your reserves to protect your life.</p>
        ${summonPicker}<div class="cb-actions">${button("Summon", "summon", "", {
          primary: true, disabled: !canSummon.includes(picks.sprite),
        })}</div>`;
    }
    const nextSummon = player.lineup.filter((key) => !unavailable.has(key))
      .map((key) => rules.sprites[key].required).filter((required) => required > player.correct);
    const toUnlock = Math.min(...nextSummon) - player.correct;
    const chosen = rules.sprites[picks.sprite];
    const full = player.board.length >= 2;
    const replaceable = full && chosen ? player.board.filter((unit) => rules.sprites[unit.kind].required <= chosen.required) : [];
    let target = picks.target;
    let attacker = picks.attacker;
    if (enemy.board.length === 1) target = enemy.board[0].id;
    if (player.board.length === 1) attacker = player.board[0].id;
    const active = player.board.find((unit) => unit.id === attacker);
    const move = active && battleForm(active).move;
    const spent = active && player.used_signatures?.includes(active.kind);
    const waitingForCharge = player.special_ready === false;
    const defenseHand = player.defense_hand || [];
    const defenseOptions = [...new Set(defenseHand)];
    const selectedDefense = defenseOptions.includes(picks.defense) ? picks.defense : defenseOptions[0];
    const readyToStrike = Boolean(active && (!enemy.board.length || target));
    return `<h2>Choose a command</h2><div class="cb-command-grid"><section><h3>Strike</h3>
      ${player.board.length ? `${player.board.length > 1 ? picker("attacker", "Attacker", unitOptions(player.board)) : `<p>${esc(battleForm(player.board[0]).name)} is ready.</p>`}
        ${enemy.board.length > 1 ? picker("target", "Target", unitOptions(enemy.board)) : `<p>${enemy.board.length ? `Target ${esc(battleForm(enemy.board[0]).name)}.` : "Strike your rival directly."}</p>`}
        <div class="cb-actions">${button("Attack", "strike", "", { primary: true, disabled: !readyToStrike })}
        ${move ? button(move.name, "signature", "", { disabled: !readyToStrike || spent || waitingForCharge,
          tip: waitingForCharge ? `Answer ${rules.special_streak} questions correctly in a row to charge this move.` :
            spent ? "This creature already used its signature." : move.description }) : ""}</div>
        ${match.critical_chance ? `<p class="cb-move-help">${match.critical_chance}% critical hit chance on Attack</p>` : ""}
        ${move ? `<p class="cb-move-help">${waitingForCharge ? `${player.special_streak}/${rules.special_streak} correct in a row to charge` :
          spent ? "Signature spent for this duel." : esc(move.description)}</p>` : ""}` : `<p>Your field is open.${Number.isFinite(toUnlock) ?
          ` Get ${toUnlock} more ${toUnlock === 1 ? "answer" : "answers"} right to unlock a creature.` : ""}</p>`}</section>
      <section><h3>Summon</h3>${summonPicker}
        ${full && chosen ? player.swap_locked ? "<p>Your rival blocked replacements for this turn.</p>" :
          replaceable.length ? picker("replace", "Creature to replace", unitOptions(replaceable)) : "<p>Choose an equal- or higher-tier creature or open Swap creatures.</p>" : ""}
        ${button("Summon", "summon", "", { disabled: !chosen || (full && (player.swap_locked || !replaceable.some((unit) => unit.id === picks.replace))) })}</section></div>
      ${masteryOptions(player, { targetReady: !enemy.board.length || Boolean(target) })}
      ${evolutionOptions(player)}
      ${swapOptions(player, canSummon)}
      <div class="cb-actions cb-defense-actions">${button("Guard", "guard", "", {
        disabled: !match.guard_available,
        tip: match.guard_available ? `Answer one of the hardest available questions to gain ${rules.guard_shield} shield against life damage.` :
          "Guard needs a different question from your course.",
      })}
      ${player.defense_cards && !player.trap_armed ? `${defenseOptions.length > 1 ? `<label>Defense card<select name="defense" data-command-pick>
        ${defenseOptions.map((key) => `<option value="${esc(key)}"${key === selectedDefense ? " selected" : ""}>${esc(cardName(key))} ×${defenseHand.filter((id) => id === key).length}</option>`).join("")}
        </select></label>` : ""}${button("Set defense face down", "arm", selectedDefense ?? "", {
        tip: selectedDefense ? `${cardName(selectedDefense)}. ${rules.traps[selectedDefense].effect}` : "Spend one defense card to prepare a block.",
      })}${selectedDefense ? `<small class="cb-defense-condition">${esc(cardName(selectedDefense))} · ${esc(rules.traps[selectedDefense].effect)}</small>` : ""}` : ""}
      ${player.armed_defense ? `<small class="cb-defense-condition">${esc(cardName(player.armed_defense))} set · ${esc(rules.traps[player.armed_defense].effect)}</small>` : ""}
      ${player.support && !player.used_support ? button(`Play ${cardName(player.support)}`, "support", "", { tip: `${rules.support[player.support].effect}. You can still choose a command.` }) : ""}
      ${button("Pass turn", "pass", "", { tip: "End this turn without spending a card." })}</div>`;
  }

  function result() {
    const header = match.winner === match.you ? "You won the duel" : match.winner !== null ? "Your rival won the duel" :
      match.end === "draw" ? "The duel ended in a draw" : "The duel ended early";
    const reward = match.reward;
    const tournamentResult = match.tournament && {
      win: match.winner === match.you ? "You advanced in the bracket." : "Your opponent advanced in the bracket.",
      forfeit: match.tournament.winner === match.you ? "You advanced by forfeit." : "Your opponent advanced by forfeit.",
      advanced: match.tournament.winner === match.you ? "Your teacher advanced you." : "Your teacher advanced your opponent.",
      draw: "The bracket is open for a replay.",
      eligibility: "Course access changed. Your teacher can resolve the pairing.",
      canceled: "Your teacher canceled the tournament.",
    }[match.tournament.outcome];
    const prizes = match.tournament?.winner === match.you ? match.tournament.prizes : [];
    return `<div class="cb-result"><h2>${header}</h2><p>You answered ${match.players[match.you].correct} correctly.</p>
      ${match.victory_reason === "creatures" ? `<p>${match.winner === match.you ? "Your rival" : "You"} ran out of creatures.</p>` : ""}
      ${tournamentResult ? `<p>${tournamentResult}</p>` : ""}
      ${prizes?.length ? `<p><strong>Champion prizes</strong> · ${prizes.map((card) => esc(cardName(card))).join(" · ")}</p>` : ""}
      ${reward?.points ? `<div class="cb-reward">${tag(`+${reward.points} battle points`, "gold")}${reward.monster ? `<div>${image(rules.sprites[reward.monster])}<strong>${esc(cardName(reward.monster))} joined your collection</strong></div>` : ""}</div>` : ""}
      ${match.review.length ? `<h3>Review missed questions</h3>${match.review.map((q) => `<details class="cb-review"><summary>${esc(q.prompt)}</summary>
        <p><strong>Your answer</strong> ${q.chosen ? q.chosen.map((i) => esc(q.choices[i])).join(" · ") : "Time expired"}</p>
        <p><strong>Correct answer</strong> ${q.correct.map((i) => esc(q.choices[i])).join(" · ")}</p>
        ${q.explanation ? `<p>${esc(q.explanation)}</p>` : ""}${q.source ? sourceButton(q.source, q.course_id) : ""}</details>`).join("")}` : ""}
      ${match.tournament ? button("Back to bracket", "tournament-lobby", "", { primary: true }) :
        button("Back to lobby", "lobby", "", { primary: true })}</div>`;
  }

  function turnPanel() {
    if (match.phase === "ended") return result();
    if (!match.playing) {
      const courseChanged = match.tournament ? "Course access changed. Ask your teacher to restore access or resolve this pairing." :
        "Course access changed for this duel. End it to start a new one with your shared courses.";
      const reason = soloOnly ? "The questions for this duel are no longer available. End it to start a new battle." :
        !match.unlocked ? `${groupLobby ? "The group manager" : "Your teacher"} locked this lobby. The duel will resume when it reopens.` :
        !match.permitted ? courseChanged : "The duel resumes when both players are back online.";
      return `<h2>Battle paused</h2><p>${reason}</p>`;
    }
    if ((match.responder ?? (match.phase === "challenge-offer" ? 1 - match.actor : match.actor)) !== match.you) {
      const hint = match.phase === "guard-answer" ? "They’re answering a hard question to raise a shield." :
        match.bonus_turn && match.actor !== match.you && ["draw", "answer"].includes(match.phase)
        ? "Your rival gets a new question for the bonus turn." :
        match.cpu ? "Your AI opponent is choosing a move." : "You can act when their turn is complete.";
      return `<h2>${esc(match.players[1 - match.you].name)} is playing</h2><p>${hint}</p>`;
    }
    switch (match.phase) {
      case "draw":
        return `<div class="cb-draw"><span class="cb-card-back" aria-hidden="true">✧</span><div><h2>${match.bonus_turn ? "Your bonus turn" : "Your turn"}</h2>
          <p>Draw from ${deck} to earn a command.</p>${button("Draw question", "draw", "", { primary: true })}</div></div>`;
      case "answer": case "challenge": case "trap-answer": case "redirect-answer": case "guard-answer":
        return match.card ? question() : "";
      case "command": return commands();
      case "challenge-offer":
        return `<h2>Play a challenge?</h2><p>Your rival missed. Give them a harder question on the same topic. A second miss triggers your chosen effect.</p><div class="cb-actions">
          ${button("Restore 5 life", "heal")}${button("Drain 6 life", "drain", "", { primary: true,
            tip: "If your rival misses again, they lose up to 6 life through shields." })}${button("Pass", "pass")}</div>`;
      case "trap-offer":
        return `<h2>Activate your defense?</h2><p>${match.players[match.you].armed_defense ?
          `${esc(cardName(match.players[match.you].armed_defense))} can trigger now. ` : ""}Answer correctly to block part or all of the strike.</p><div class="cb-actions">
          ${button("Reveal defense card", "activate", "", { primary: true })}${button("Take the hit", "pass")}</div>`;
      default: return "";
    }
  }

  function recentMoves() {
    const entries = match.events.map((event) => {
      const text = describe(event);
      if (!text) return "";
      return `<li>${Number.isInteger(event.turn) ? `<span>Turn ${event.turn}</span>` : ""}${esc(text)}</li>`;
    }).filter(Boolean).reverse();
    if (!entries.length) return "";
    return `<details class="cb-move-log"><summary>Recent moves</summary><ol>${entries.join("")}</ol></details>`;
  }

  function matchView() {
    return `<header class="cb-match-header"><h1>${esc(lobby.name)}</h1><div class="cb-actions">
      ${button(match.tournament ? "Bracket" : "Lobby", match.tournament ? "tournament-lobby" : "lobby", "", { tip: "Your current duel is saved." })}
      ${match.phase !== "ended" ? button(match.tournament ? "Forfeit match" : "End battle", "leave", "", {
        tip: match.tournament ? "End this match and advance your opponent." : "Close the duel for both players.",
      }) : ""}</div></header>
      ${battlefield()}<p class="cb-announcement">${esc(announcement)}</p>
      <section class="cb-panel cb-play" tabindex="-1">${turnPanel()}</section>${recentMoves()}`;
  }

  function describe(event) {
    const own = event.player === match.you;
    const player = own ? "You" : match.players[event.player]?.name || "Your rival";
    switch (event.kind) {
      case "draw": return `${player} drew a question.`;
      case "correct": return `${player} answered correctly.`;
      case "miss": return `${player} missed the question.`;
      case "timeout": return own ? "You ran out of time." : `${player} ran out of time.`;
      case "unlock": return `${player} can now summon ${cardName(event.sprite)}.`;
      case "evolution-ready": return `${cardName(event.sprite)} can now evolve into ${rules.sprites[event.sprite].evolution.name}.`;
      case "mastery-ready": return `${rules.sprites[event.sprite].evolution.mastery.name} is ready again.`;
      case "evolve": return `${cardName(event.sprite)} evolved into ${rules.sprites[event.sprite].evolution.name}.`;
      case "redirect": return `${player} used ${event.move} to pass the question across the field.`;
      case "eliminate": return `${player} used ${event.move} to remove a wrong choice.`;
      case "extra-turn": return `${player} earned a bonus turn${event.move ? ` with ${event.move}` : ""}. A new question starts that turn.`;
      case "swap": return `${player} swapped ${cardName(event.out)} for ${cardName(event.sprite)}.`;
      case "earn-defense": return `${player} earned ${event.amount} defense ${event.amount === 1 ? "card" : "cards"}.`;
      case "team-heal": return `${player} used ${event.move} to recover ${event.amount} life and ${event.health} total creature health.`;
      case "revive": return `${player} used ${event.move} to revive ${cardName(event.sprite)}${event.resting ? " on the bench" : ""}.`;
      case "ward": return `${player} used ${event.move} to ward against a knockout.`;
      case "summon": return `${player} summoned ${cardName(event.sprite)}.`;
      case "strike-declared": return `${player} called ${event.move || "a basic attack"} with ${attackCreature(event)}.`;
      case "strike": {
        const attacker = `${own ? "Your" : `${player}’s`} ${attackCreature(event)}`;
        if (event.defense === 100) return `${attacker} ${event.move ? `used ${event.move}` : "attacked"}. The defense blocked it.`;
        const details = (event.notes || []).map(({ kind, amount, sprite }) => ({
          shield: `Gained ${amount} shield.`, heal: `Restored ${amount} life.`, repair: `Restored ${amount} total creature health.`,
          siphon: `Siphoned ${amount} life back.`,
          weaken: `The rival’s next strike loses ${amount} attack.`, charge: `Stored ${amount} attack for the next strike.`,
          knockout: amount ? `Knockout penalties dealt ${amount} of that damage.` : "",
          defeated: `${cardName(sprite)} was knocked out.`,
          splash: `A second creature took ${amount} damage.`, rebirth: `${cardName(sprite)} returned to the field.`,
          oath: "A rebirth ward is active.",
          "extra-choice": "The next eligible question gains another choice.",
          "lock-swap": "The rival’s swaps are blocked for one turn.",
          "steal-defense": "Stole one unplayed defense card.",
        })[kind]).filter(Boolean);
        return [event.critical ? `Critical hit! +${event.critical} strike damage.` : "",
          `${attacker} ${event.move ? `used ${event.move}` : "struck"} for ${event.amount} life damage${event.blocked ? ` (${event.blocked} blocked)` : ""}.`, ...details].filter(Boolean).join(" ");
      }
      case "guard-attempt": return `${player} drew a Guard question.`;
      case "guard": return event.shield ? `${player} finished the turn with ${event.shield} shield.` : `${player} raised a shield.`;
      case "guard-miss": return `${own ? "You gained" : `${player} gained`} no shield this turn.`;
      case "pass-turn": return `${player} passed the turn.`;
      case "support": return `${player} played ${cardName(event.card)}.`;
      case "challenge": return `${player} played a Challenge Card.`;
      case "deflect": return `${player} answered the challenge and gained a shield.`;
      case "heal": return `${player} recovered ${event.amount} life.`;
      case "drain": return own ? `You drained ${event.amount} life from your rival.` : `${player} drained ${event.amount} of your life.`;
      case "arm": case "trap-set": return `${player} set a defense card face down.`;
      case "activate": case "trap-reveal": return `${player} revealed ${event.defense_card ? cardName(event.defense_card) : "a defense card"}.`;
      case "special-ready": return "Your special move is charged.";
      case "trap": return event.correct ? `${player} blocked ${event.defense}% of the strike.` : `${player} missed the defense question.`;
      case "defense": return `${player} blocked ${event.amount ?? 0} damage.`;
      default: return "";
    }
  }

  function effects(defeated) {
    const events = pendingEvents;
    pendingEvents = [];
    const event = events.findLast((item) => ["strike", "evolve", "summon", "swap", "revive"].includes(item.kind))
      || events.findLast((item) => ["draw", "guard", "guard-attempt", "ward", "team-heal", "evolution-ready", "mastery-ready", "redirect",
        "eliminate", "unlock", "challenge", "activate", "trap", "trap-reveal", "support", "drain", "heal", "defense"].includes(item.kind));
    const sound = [...events].reverse().find((item) => cue[item.kind]);
    if (events.length && match.phase === "ended" && match.winner !== null) play(match.winner === match.you ? "victory" : "defeat");
    else if (sound) play(cue[sound.kind]);
    if (!event || !motionEnabled()) return;
    const side = element.querySelector(`[data-side="${event.player}"]`);
    const unit = side?.querySelector(`[data-unit="${CSS.escape(event.unit || "none")}"]`);
    const panel = element.querySelector(".cb-play");
    if (event.kind === "strike") {
      animateStrike(element, unit, event, defeated, rules.sprites[event.sprite]);
    } else if (event.kind === "guard") {
      animateGuard(element, side);
    } else if (event.kind === "drain") {
      animateDrain(element, event);
    } else if (event.kind === "evolve") {
      animateEvolution(element, unit, rules.sprites[event.sprite]);
    } else if (["summon", "swap"].includes(event.kind)) {
      animateEntry(element, unit, event.kind);
    } else if (["ward", "revive", "team-heal", "redirect", "eliminate"].includes(event.kind)) {
      animateMastery(element, unit, event);
    } else if (["draw", "guard-attempt"].includes(event.kind) && match.card) {
      panel?.animate([{ opacity: .3, transform: "perspective(800px) rotateX(-18deg) translateY(14px)" }, { opacity: 1, transform: "none" }], 320);
    } else {
      const field = element.querySelector(".cb-field");
      field?.animate([{ boxShadow: "inset 0 0 55px #d8bcff, 0 0 30px #9869e580" }, { boxShadow: "inset 0 0 0 transparent" }], 620);
    }
  }

  function render() {
    const content = view === "battle" && match ? matchView() :
      view === "collection" ? collection() : view === "rankings" ? rankingView() : lobbyView();
    const markup = `<div class="cb-error" role="alert" ${error ? "" : "hidden"}>${esc(error)}</div>${content}`;
    if (signature === markup) {
      if (pendingEvents.length) effects();
      return;
    }
    signature = markup;
    const status = view === "battle" ? announcement : "";
    if (moveStatus.textContent !== status) moveStatus.textContent = status;
    const focus = document.activeElement;
    const focusData = element.contains(focus) && focus !== element ?
      { action: focus.dataset.battle, key: focus.dataset.key, name: focus.name, value: focus.value } : null;
    const openDetails = detailPanels.filter((selector) => element.querySelector(selector)?.open);
    const focusedDetails = detailPanels.find((selector) => focus === element.querySelector(`${selector} > summary`));
    const tournamentChoices = new Map([...element.querySelectorAll(".cb-tournament-form select")]
      .map((select) => [select.name, select.value]));
    const field = element.querySelector(".cb-field");
    let defeated;
    if (view === "battle" && field?.dataset.match === match.id) {
      const layout = document.createElement("template");
      layout.innerHTML = markup;
      const [errorPanel, header, nextField, ...controls] = layout.content.children;
      const strike = pendingEvents.findLast(({ kind }) => kind === "strike");
      if (strike?.defeated && motionEnabled()) defeated = captureKnockouts(field, strike);
      syncBattlefield(field, nextField);
      element.querySelector(".cb-error").replaceWith(errorPanel);
      element.querySelector(".cb-match-header").replaceWith(header);
      while (field.nextElementSibling) field.nextElementSibling.remove();
      field.after(...controls);
    } else {
      element.innerHTML = markup;
    }
    updateQuestionClock();
    for (const selector of openDetails) {
      const details = element.querySelector(selector);
      if (details) details.open = true;
    }
    for (const select of element.querySelectorAll(".cb-tournament-form select")) {
      const choice = tournamentChoices.get(select.name);
      if ([...select.options].some((option) => option.value === choice)) select.value = choice;
    }
    if (view === "collection") element.querySelector('[name="card-filter"]').value = filter;
    const trade = element.querySelector("[data-battle-trade]");
    if (trade) for (const [name, value] of Object.entries(tradeCards)) trade.elements[name].value = value;
    if (focusData) {
      const { action, key, name, value } = focusData;
      const found = [...element.querySelectorAll("button, select, input, summary")].find((control) => !control.disabled && (
        action ? control.dataset.battle === action && control.dataset.key === key : name && control.name === name &&
          (!(control instanceof HTMLInputElement) || value === control.value)));
      (found || (focusedDetails && element.querySelector(`${focusedDetails} > summary`)) ||
        element.querySelector(".cb-play"))?.focus({ preventScroll: true });
    }
    effects(defeated);
  }

  function setMatch(next) {
    if (match?.id !== next.id) {
      seenEvents = new Set(next.events.map((event) => event.id));
      announcement = "";
    }
    pendingEvents = next.events.filter((event) => !seenEvents.has(event.id));
    seenEvents = new Set(next.events.map((event) => event.id));
    if (match?.id !== next.id || match?.phase !== next.phase || match?.turn !== next.turn) {
      answers = new Set();
      picks = {};
    } else if (match.card?.choices.length !== next.card?.choices.length) answers = new Set();
    match = next;
    questionEndsAt = next.clock ? performance.now() + (next.clock.deadline - next.clock.server_time) * 1000 : null;
    const lines = pendingEvents.filter(({ kind }) => kind !== "draw").map(describe).filter(Boolean);
    if (lines.length) announcement = lines.join(" ");
  }

  async function openMatch(id) {
    setMatch(await request(`/matches/${encodeURIComponent(id)}`));
    view = "battle";
  }

  function cpuReady() {
    return view === "battle" && match?.cpu && match.playing && match.phase !== "ended" && match.responder !== match.you;
  }

  async function refresh(forceLobby = false) {
    const now = Date.now();
    if (!soloOnly && (!isManager() || actTournament) && now - lastHeartbeat >= 7000) {
      lobby = await request("/lobby", "POST", { action: "heartbeat" });
      lastHeartbeat = now;
    } else if (forceLobby || (!soloOnly && view !== "battle")) {
      lobby = await request("/lobby");
    }
    if (cpuReady()) {
      try {
        await send("cpu")();
      } catch (error) {
        if (error.status !== 409) throw error;
        await openMatch(match.id);
      }
    } else if (view === "battle" && match?.phase !== "ended") await openMatch(match.id);
    else if (view === "lobby" && lobby.active && lobby.active !== dismissed && lobby.unlocked) await openMatch(lobby.active);
    else if (view === "rankings" && now - lastRankRefresh > 5000) {
      rankings = await request("/leaderboard");
      lastRankRefresh = now;
    }
  }

  function enqueue(work, interactive = false) {
    queued = queued.then(async () => {
      if (destroyed) return;
      const previousPhase = match?.phase;
      try {
        await work();
        if (interactive || !errorInteractive) {
          error = "";
          errorInteractive = false;
        }
        if (unavailable) {
          unavailable = false;
          if (!polling) schedule();
        }
      } catch (failure) {
        if (destroyed || failure.name === "AbortError") return;
        window.studybudyReportError?.(failure);
        error = failure.message;
        errorInteractive = interactive;
        if ([401, 403, 404].includes(failure.status)) {
          unavailable = true;
          clearTimeout(timer);
          if (view === "battle") view = "lobby";
        }
      }
      if (destroyed) return;
      render();
      if (interactive && view === "battle") {
        if (previousPhase === "command" && match.phase === "guard-answer" && match.responder === match.you) {
          element.querySelector(".cb-question h2")?.focus();
        } else if (!element.contains(document.activeElement)) {
          element.querySelector(".cb-play")?.focus({ preventScroll: true });
        }
      }
    });
    return queued;
  }

  function schedule() {
    if (destroyed || unavailable) return;
    timer = setTimeout(async () => {
      if (destroyed) return;
      if (!moving && !polling) {
        polling = true;
        await enqueue(refresh);
        polling = false;
      }
      schedule();
    }, cpuReady() ? 850 : view === "battle" && match?.phase !== "ended" ? 1250 : 2400);
  }

  function interact(work) {
    if (moving) return;
    moving = true;
    enqueue(work, true).finally(() => { moving = false; });
  }

  function send(action, body = {}) {
    const { id, revision, turn, phase, card } = match;
    return async () => {
      const path = `/matches/${encodeURIComponent(id)}`;
      let next = await request(path, "POST", { action, revision, ...body });
      // Leaving is independent of the turn. Retry once if a rival moved during confirmation.
      if (action === "leave" && next.phase !== "ended" && next.revision !== revision) {
        next = await request(path, "POST", { action, revision: next.revision });
      }
      if (action === "answer" && next.revision !== revision && next.turn === turn && next.phase === phase &&
          next.card?.prompt === card?.prompt && JSON.stringify(next.card?.choices) === JSON.stringify(card?.choices)) {
        next = await request(path, "POST", { action, revision: next.revision, ...body });
      }
      setMatch(next);
      if (next.phase === "ended") lobby = await request("/lobby");
    };
  }

  function submitAnswer(form) {
    if (moving || form.querySelector("fieldset").disabled || answers.size !== match.card?.required) return;
    const submit = send("answer", { answers: [...answers] });
    answerSubmitting = true;
    updateQuestionClock();
    interact(async () => {
      try {
        await submit();
      } finally {
        answerSubmitting = false;
      }
    });
  }

  async function changeLobby(action, target, body = {}) {
    lobby = await request("/lobby", "POST", { action, target: target || null, ...body });
    lastHeartbeat = Date.now();
    if (lobby.active && lobby.active !== dismissed && view === "lobby") await openMatch(lobby.active);
  }

  async function changeTournament(action, fields = {}) {
    const bracket = lobby.tournament;
    lobby = await request("/tournament", "POST", { action, bracket: bracket?.id, ...fields });
    if (["open", "prizes", "cancel", "start"].includes(action)) prizeDraft = null;
    if (action === "play" && lobby.active) {
      dismissed = null;
      await openMatch(lobby.active);
    }
  }

  function tournamentPrizes() {
    const bracket = lobby.tournament;
    if ((bracket?.id ?? null) !== prizeBracket) {
      prizeBracket = bracket?.id ?? null;
      prizeDraft = null;
    }
    return prizeDraft ?? (bracket?.status === "registration" ? bracket.prizes : []);
  }

  element.addEventListener("click", (event) => {
    const control = event.target.closest("[data-battle]");
    if (!control || control.disabled || moving) return;
    const { battle: action, key } = control.dataset;
    if (["lobby", "tournament-lobby", "collection", "category", "previous-page", "next-page", "trade-form", "choose-lineup"].includes(action)) {
      if (action === "lobby" || action === "tournament-lobby") {
        if (match?.phase !== "ended") dismissed = match?.id;
        view = "lobby";
        void enqueue(() => refresh(true), true);
      } else if (action === "collection") view = "collection";
      else if (action === "category") { category = key; filter = lobby.demo && key === "sprites" ? "species" : "all"; page = 0; lineupCard = null; }
      else if (action === "choose-lineup") { lineupCard = lineupCard === key ? null : key; lineupReplace = ""; }
      else if (action === "trade-form") { tradePeer = tradePeer === key ? null : key; tradeCards = {}; }
      else page += action === "previous-page" ? -1 : 1;
      render();
      if (action === "tournament-lobby") element.querySelector("#cb-tournament")?.scrollIntoView({ block: "start" });
      return;
    }
    if (action === "resume" || action === "results") interact(() => openMatch(key));
    else if (action === "rankings") interact(async () => {
      rankings = await request("/leaderboard");
      lastRankRefresh = Date.now();
      view = "rankings";
    });
    else if (action === "settings") interact(async () => {
      lobby = await request("/settings", "PUT", { unlocked: !lobby.unlocked });
    });
    else if (action === "tournament-add-prize" || action === "tournament-remove-prize") {
      const prizes = tournamentPrizes();
      const card = action === "tournament-add-prize" ? control.closest("fieldset").querySelector("select").value : key;
      if (!card) return;
      prizeDraft = action === "tournament-add-prize" ? [...new Set([...prizes, card])] : prizes.filter((id) => id !== card);
      render();
    } else if (["tournament-start", "tournament-join", "tournament-withdraw", "tournament-play", "tournament-cancel"].includes(action)) {
      const move = action.slice("tournament-".length);
      if (move === "cancel" && !window.confirm("Cancel this tournament? Any open matches will end.")) return;
      const fields = move === "play" ? { round: lobby.tournament.rounds.length - 1 } :
        move === "start" && prizeDraft ? { prizes: tournamentPrizes() } : {};
      interact(() => changeTournament(move, fields));
    }
    else if (["ready", "stop", "invite", "accept", "decline", "equip", "lineup", "remove-lineup", "buy", "start-cpu"].includes(action)) {
      const card = rules.sprites[key] || rules.support[key] || rules.traps[key];
      if (action === "buy" && !window.confirm(`Spend ${card.cost} battle points to unlock ${card.name}?`)) return;
      if (["ready", "invite", "accept", "start-cpu"].includes(action)) dismissed = null;
      interact(() => changeLobby(action, key));
    } else if (action === "strike" || action === "signature" || action === "mastery") {
      if (element.querySelector("[data-battle-question] fieldset:disabled")) return;
      const player = match.players[match.you];
      const { board } = player;
      const enemy = match.players[1 - match.you].board;
      const unit = board.find((item) => item.id === key);
      const effect = unit && battleForm(unit).mastery?.effect;
      let target = enemy.length === 1 ? enemy[0].id : enemy.length ? picks.target : null;
      if (effect === "revive") {
        target = selectedReviveTarget(player, unit);
        if (target === "self") target = null;
      }
      interact(send(action, { unit: action === "mastery" ? key : board.length === 1 ? board[0].id : picks.attacker, target }));
    } else if (action === "swap") {
      const { board } = match.players[match.you];
      const [source, id] = picks["swap-in"].split(":");
      interact(send(action, { unit: board.length === 1 ? board[0].id : picks["swap-out"],
        ...(source === "bench" ? { target: id } : { sprite: id }) }));
    } else if (action === "summon") interact(send(action, { sprite: picks.sprite, target: picks.replace || null }));
    else if (action === "evolve") interact(send(action, { unit: key }));
    else if (action === "arm") interact(send(action, { target: key || null }));
    else if (action === "leave") {
      const prompt = match.tournament ? "Forfeit this match? Your opponent will advance." :
        soloOnly ? "End this battle?" : "End this battle for both players?";
      if (window.confirm(prompt)) interact(send(action));
    } else interact(send(action));
  }, { signal: controller.signal });

  element.addEventListener("keydown", (event) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || !/^[1-8]$/.test(event.key)) return;
    const form = event.target.closest("[data-battle-question]");
    const choice = form?.querySelector(`input[name="answer"][value="${Number(event.key) - 1}"]`);
    if (!choice || choice.matches(":disabled")) return;
    event.preventDefault();
    choice.click();
    choice.focus({ preventScroll: true });
  }, { signal: controller.signal });

  element.addEventListener("change", (event) => {
    const control = event.target;
    const form = control.closest("[data-battle-question]");
    if (form && control.name === "answer") {
      if (control.type === "radio") answers = new Set([Number(control.value)]);
      else if (control.checked) answers.add(Number(control.value));
      else answers.delete(Number(control.value));
      for (const choice of form.querySelectorAll('input[type="checkbox"]')) {
        choice.disabled = !choice.checked && answers.size >= match.card.required;
      }
      const submit = form.querySelector('button[type="submit"]');
      if (submit) submit.disabled = answers.size !== match.card.required;
      if (instantAnswers) submitAnswer(form);
    } else if (control.matches("[data-command-pick]")) {
      picks[control.name] = control.value;
      if (control.name === "sprite") picks.replace = "";
      render();
    } else if (["card-filter", "card-habitat", "card-element"].includes(control.name)) {
      if (control.name === "card-filter") filter = control.value;
      else if (control.name === "card-habitat") habitat = control.value;
      else elementFilter = control.value;
      page = 0;
      lineupCard = null;
      render();
    } else if (control.matches("[data-defense-slot]")) {
      interact(() => changeLobby("equip-trap", control.value, { position: Number(control.dataset.defenseSlot) }));
    } else if (control.name === "lineup-replace") {
      lineupReplace = control.value;
    } else if (control.closest("[data-battle-trade]")) tradeCards[control.name] = control.value;
  }, { signal: controller.signal });

  element.addEventListener("submit", (event) => {
    const form = event.target;
    if (form.matches("[data-battle-question]")) {
      event.preventDefault();
      submitAnswer(form);
    } else if (form.matches("[data-battle-trade]")) {
      event.preventDefault();
      interact(async () => {
        await changeLobby("trade", form.dataset.battleTrade, tradeCards);
        tradePeer = null;
        tradeCards = {};
      });
    } else if (form.matches("[data-battle-lineup]")) {
      event.preventDefault();
      interact(async () => {
        await changeLobby("lineup", form.dataset.battleLineup, { replace: lineupReplace });
        lineupCard = null;
        lineupReplace = "";
      });
    } else if (form.matches("[data-tournament-form]")) {
      event.preventDefault();
      const move = form.dataset.tournamentForm;
      if (move === "prizes") {
        interact(() => changeTournament(move, { prizes: tournamentPrizes() }));
        return;
      }
      const selection = form.querySelector("select").value;
      if (!selection) return;
      if (move === "open") interact(() => changeTournament(move, { course: selection, prizes: tournamentPrizes() }));
      else if (window.confirm("Advance the selected learner? Their current match will end.")) {
        const fields = { winner: selection, round: lobby.tournament.rounds.length - 1, pair: Number(form.dataset.pair) };
        interact(() => changeTournament(move, fields));
      }
    }
  }, { signal: controller.signal });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !moving && !polling && !unavailable) void enqueue(() => refresh(true));
  }, { signal: controller.signal });
  render();
  void enqueue(refresh);
  schedule();
  const questionTick = setInterval(updateQuestionClock, 100);
  return {
    setInstantAnswers(enabled) {
      instantAnswers = enabled;
      render();
    },
    destroy() {
      destroyed = true;
      clearTimeout(timer);
      clearInterval(questionTick);
      moveStatus.remove();
      controller.abort();
    },
  };
}
