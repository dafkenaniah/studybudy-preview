export function tournamentPanel(lobby, { button, tag, esc, catalog, prizes }) {
  const bracket = lobby.tournament;
  const privateRoom = lobby.act_mode === "private";
  if (lobby.demo || lobby.personal || lobby.solo || (!lobby.manager && !bracket)) return "";

  const name = (id) => esc(bracket.entrants[id] || "Bye");
  const active = ["registration", "running"].includes(bracket?.status);
  const status = {
    registration: "Registration open", running: "In progress", complete: "Complete", canceled: "Canceled",
  }[bracket?.status];
  const cardLabel = (id) => (catalog.sprites[id] || catalog.support[id] || catalog.traps[id])?.name || "Card";

  function prizeEditor() {
    const groups = [["Creatures", catalog.sprites], ["Support cards", catalog.support], ["Defense cards", catalog.traps]];
    const options = groups.map(([label, entries]) => {
      const available = Object.entries(entries).filter(([id]) => !prizes.includes(id))
        .sort(([, a], [, b]) => a.name.localeCompare(b.name));
      return available.length ? `<optgroup label="${label}">${available.map(([id, card]) =>
        `<option value="${esc(id)}">${esc(card.name)}</option>`).join("")}</optgroup>` : "";
    }).join("");
    return `<fieldset class="cb-prize-editor"><legend>Champion prize cards</legend>
      <div class="cb-tournament-form"><label>Choose a card<select name="tournament-prize">
      <option value="">Select a card</option>${options}</select></label>
      ${button("Add card", "tournament-add-prize", "", { tip: "Add this card to the champion’s prizes." })}</div>
      ${prizes.length ? `<ul class="cb-prizes">${prizes.map((id) => `<li><span>${esc(cardLabel(id))}</span>
        ${button("Remove", "tournament-remove-prize", id, { tip: `Remove ${cardLabel(id)} from the prizes.` })}</li>`).join("")}</ul>` : ""}
    </fieldset>`;
  }

  function registration() {
    if (lobby.manager) {
      const ready = bracket.eligible_count >= 2;
      return `<p>${bracket.eligible_count} ${privateRoom ? "players" : "eligible learners"} joined. Start the bracket when registration is ready to close.</p>
        ${privateRoom ? '<p>Use the invite link on the ACT Prep page to add players.</p>' :
          `<form data-tournament-form="prizes" class="cb-tournament-form">${prizeEditor()}
          <button type="submit" class="cb-button" data-tooltip="Save the champion prizes before the bracket starts.">Save prizes</button></form>`}
        <div class="cb-actions">${button("Start tournament", "tournament-start", "", {
          disabled: !lobby.unlocked || !ready, primary: true, tip: "Close registration and seed a single-elimination bracket.",
        })}</div>`;
    }
    if (!bracket.eligible) return "<p>Join when your teacher assigns you the tournament course.</p>";
    const host = privateRoom ? "your host" : "your teacher";
    return `<p>${bracket.joined ? `You’re registered. ${privateRoom ? "Your host" : "Your teacher"} will start the bracket.` : `Join before ${host} starts the bracket.`}</p>
      <div class="cb-actions">${bracket.joined ? button("Withdraw", "tournament-withdraw", "", {
        tip: "Remove your registration before the bracket starts.",
      }) : button("Join tournament", "tournament-join", "", {
        primary: true, disabled: !lobby.unlocked, tip: "Register using your assigned course.",
      })}</div>`;
  }

  function studentMatch() {
    if (!bracket.joined) return "<p>Registration is closed.</p>";
    if (!bracket.opponent) {
      return `<p>${bracket.eliminated ? "You can follow the rest of the tournament below." : "Your next pairing appears when the current round ends."}</p>`;
    }
    if (bracket.match) return `<p>Your match against ${name(bracket.opponent)} is open.</p>
      <div class="cb-actions">${button("Resume tournament match", "resume", bracket.match, {
        primary: true, disabled: !lobby.unlocked, tip: "Return to your active bracket match.",
      })}</div>`;
    const peer = lobby.peers.find((learner) => learner.id === bracket.opponent);
    const ready = Boolean(lobby.unlocked && bracket.eligible && bracket.opponent_eligible && peer && !peer.busy && !lobby.active);
    const hint = !lobby.unlocked ? "Module battles are paused." :
      !bracket.eligible ? "Ask your teacher to restore access to the tournament course." :
        !bracket.opponent_eligible ? "Your opponent needs access to the tournament course." :
        lobby.active ? "Finish your active battle before starting your tournament match." :
          !peer ? "Your opponent needs to open the module lobby." :
            peer.busy ? "Your opponent is finishing another battle." : "Your opponent is online.";
    return `<p>Next opponent <strong>${name(bracket.opponent)}</strong></p><p>${hint}</p>
      <div class="cb-actions">${button("Play tournament match", "tournament-play", "", {
        primary: true, disabled: !ready, tip: "Start the assigned match using the tournament course.",
      })}</div>`;
  }

  function rounds() {
    const resultText = { bye: "Bye", win: "Won", forfeit: "Forfeit", advanced: "Advanced by teacher",
      draw: "Replay after draw", eligibility: "Course access changed" };
    return `<div class="cb-bracket">${bracket.rounds.map((pairs, round) => `<section>
      <h3>${pairs.length === 1 ? "Final" : `Round ${round + 1}`}</h3>
      ${pairs.map((pairing, pair) => {
        const { players, result, started, winner } = pairing;
        const current = bracket.status === "running" && round === bracket.rounds.length - 1 && !winner;
        const resultLabel = resultText[result] || (bracket.status === "canceled" ? "Canceled" : started ? "Started" : "Waiting");
        return `<article class="cb-pairing"><span class="cb-pairing-status">${resultLabel}</span>
          ${players.map((id) => `<div ${id && id === winner ? 'data-winner="true"' : ""}>${name(id)}${id && id === winner ? " · Advanced" : ""}</div>`).join("")}
          ${current && lobby.manager && !privateRoom ? `<form data-tournament-form="advance" data-pair="${pair}" class="cb-tournament-form">
            <label>Choose who advances<select name="advance-${bracket.id}-${round}-${pair}" required>
              <option value="">Select learner</option>${players.map((id) => `<option value="${esc(id)}">${name(id)}</option>`).join("")}
            </select></label><button type="submit" class="cb-button" data-tooltip="Record an advancement for an unfinished match.">Advance</button>
          </form>` : ""}</article>`;
      }).join("")}</section>`).join("")}</div>`;
  }

  function setup() {
    if (privateRoom) return '<p><a href="/assets/act-prep.html">Create another private tournament in ACT Prep</a></p>';
    if (!lobby.unlocked) return "<p>Unlock battles to open tournament registration.</p>";
    if (!lobby.tournament_courses.length) return "<p>Assign a module course to learners before opening registration.</p>";
    return `<form data-tournament-form="open" class="cb-tournament-form">
      <label>Tournament course<select name="tournament-course" required>
        ${lobby.tournament_courses.map(({ id, title }) => `<option value="${esc(id)}">${esc(title)}</option>`).join("")}
      </select></label>${prizeEditor()}<button type="submit" class="cb-button" data-emphasis="true"
        data-tooltip="Let learners assigned to this course register.">Open registration</button></form>`;
  }

  return `<section class="cb-panel cb-tournament" id="cb-tournament" tabindex="-1">
    <header class="cb-panel-header"><h2>Tournament</h2>${status ? tag(status, bracket.status === "complete" ? "gold" : "mint") : ""}</header>
    ${bracket ? `<p>${esc(bracket.title)} · Single elimination</p>` : ""}
    ${bracket?.prizes.length && !(lobby.manager && bracket.status === "registration") ?
      `<p><strong>Champion prizes</strong> · ${bracket.prizes.map((id) => esc(cardLabel(id))).join(" · ")}</p>` : ""}
    ${bracket?.status === "registration" ? registration() : ""}
    ${bracket?.status === "running" && (!lobby.manager || privateRoom) ? studentMatch() : ""}
    ${bracket?.status === "complete" ? `<p class="cb-champion">Champion · ${name(bracket.champion)}</p>` : ""}
    ${bracket?.rounds.length ? rounds() : ""}
    ${lobby.manager ? active ? `<div class="cb-actions">${button("Cancel tournament", "tournament-cancel", "", {
      tip: "Close registration and end any ongoing tournament matches.",
    })}</div>` : setup() : ""}
  </section>`;
}
