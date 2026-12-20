const motions = {
  pounce: { wind: [-12, 7, -8], lunge: [46, -22, 14], path: "slash" },
  wisp: { wind: [-5, -6, -9], lunge: [8, -17, 7], path: "arc" },
  swoop: { wind: [0, -53, -15], lunge: [44, -10, 21], path: "dive" },
  leap: { wind: [-5, 8, 5], lunge: [38, -45, -13], path: "arc" },
  tide: { wind: [-10, -8, -14], lunge: [23, -14, 18], path: "wave" },
  fork: { wind: [-6, 1, -6], lunge: [24, -5, 6], path: "fork" },
  bloom: { wind: [-4, 6, -6], lunge: [7, -6, 2], path: "roots" },
  charge: { wind: [-24, 6, -13], lunge: [64, 4, 8], path: "dash" },
  gust: { wind: [-10, -22, -14], lunge: [35, -15, 17], path: "wave" },
  starfall: { wind: [-17, -28, -12], lunge: [29, -13, 15], path: "fall" },
  flare: { wind: [0, -25, -10], lunge: [28, -27, 8], path: "fork" },
  quake: { wind: [-4, -27, -4], lunge: [14, 8, 5], path: "roots" },
  strike: { wind: [-6, 2, -4], lunge: [20, 0, 4], path: "dash" },
};

const paths = {
  dash: [0], slash: [-22], cross: [-31, 24], arc: [-58], wave: [-27], fork: [0, -42, 38],
  roots: [24], fall: [0, -20], dive: [25], orbit: [-63, 54],
};
const masteryPaths = {
  double: "cross", "extra-turn": "orbit", siphon: "arc", "extra-choice": "orbit",
  "lock-swap": "roots", "steal-defense": "dive",
};
const reducedMotion = "(prefers-reduced-motion: reduce)";
const activeEffects = new WeakMap();

function startEffects(element) {
  const layer = element.querySelector(".cb-vfx");
  if (!layer) return;
  activeEffects.get(layer)?.();
  const preference = window.matchMedia(reducedMotion);
  if (preference.matches || typeof layer.animate !== "function") return;

  const bounds = layer.getBoundingClientRect();
  const compact = bounds.width <= 580;
  const running = new Map();
  function dispose() {
    preference.removeEventListener("change", motionChanged);
    activeEffects.delete(layer);
  }
  function cancel() {
    for (const [animation, cleanup] of running) {
      animation.cancel();
      cleanup?.();
    }
    running.clear();
    dispose();
  }
  function motionChanged(event) {
    if (event.matches) cancel();
  }
  return {
    layer, bounds, compact, scale: compact ? .65 : 1, particles: compact ? 12 : 22,
    play(node, frames, timing, cleanup) {
      const animation = node.animate(frames, timing);
      if (!running.size) {
        activeEffects.set(layer, cancel);
        preference.addEventListener("change", motionChanged);
      }
      running.set(animation, cleanup);
      function finished() {
        if (!running.delete(animation)) return;
        cleanup?.();
        if (!running.size) dispose();
      }
      animation.finished.then(finished, finished);
    },
  };
}

function center(bounds, node) {
  if (!node) return [bounds.width * .5, bounds.height * .65];
  const rect = node.getBoundingClientRect();
  return [rect.left - bounds.left + rect.width / 2, rect.top - bounds.top + rect.height * .64];
}

function effect(scene, look, type, [x, y]) {
  const node = document.createElement("span");
  node.className = `cb-fx-${type}`;
  node.dataset.motion = look.motion;
  if (look.element) node.dataset.element = look.element;
  if (look.effect) node.dataset.effect = look.effect;
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  scene.layer.append(node);
  return node;
}

function transient(scene, node, frames, duration, delay = 0, easing = "ease-out") {
  scene.play(node, frames, { duration, delay, easing, fill: "both" }, () => node.remove());
}

function pose(x = 0, y = 0, rotation = 0, scale = 1) {
  return `translate(${x}px, ${y}px) rotate(${rotation}deg) scale(${scale})`;
}

function cast(scene, look, path, from, to, { delay = 0, duration = 340, size = 1, trail = false, type = "projectile" } = {}) {
  const bends = paths[path];
  const tracks = trail && bends.length === 1 ? [bends[0], bends[0] < 0 ? 23 : -36] : bends;
  const facing = Math.sign(to[0] - from[0]) || 1;
  for (const [i, bend] of tracks.entries()) {
    const start = path === "fall" || path === "dive"
      ? [to[0] - facing * (64 + i * 26) * scene.scale, Math.max(35, to[1] - (path === "fall" ? 148 : 100) * scene.scale)]
      : from;
    const dx = to[0] - start[0];
    const dy = to[1] - start[1];
    const turn = bend * scene.scale;
    const angle = (vertical) => Math.atan2(vertical, dx) * 180 / Math.PI;
    const scale = i === 0 ? size : size * (path === "cross" ? .9 : .72);
    const shot = effect(scene, look, type, start);
    shot.dataset.path = path;
    if (i && path !== "cross") shot.dataset.trail = "";
    // Keep the bright head visible through contact and stagger a double cut across the hit.
    transient(scene, shot, [
      { opacity: 0, transform: pose(0, 0, angle(dy + turn * 2), scale * .48) },
      { opacity: .88, offset: .32, transform: pose(dx * .26, dy * .26 + turn * .72, angle(dy + turn), scale) },
      { opacity: i && path !== "cross" ? .7 : 1, offset: .8, transform: pose(dx * .83, dy * .83 + turn * .47, angle(dy - turn), scale) },
      { opacity: .84, offset: .92, transform: pose(dx, dy, angle(dy - turn * 2), scale * .78) },
      { opacity: 0, transform: pose(dx * 1.05, dy * 1.05, angle(dy - turn * 2), scale * .62) },
    ], duration + 24 - i * (path === "cross" ? 0 : 16), delay + i * (path === "cross" ? 58 : 16), "linear");
  }
}

function pulse(scene, look, type, at, delay, size, duration = 480) {
  transient(scene, effect(scene, look, type, at), [
    { opacity: 0, transform: pose(0, 0, 0, size * .32) },
    { opacity: .94, offset: .22, transform: pose(0, 0, 0, size * .78) },
    { opacity: 0, transform: pose(0, 0, 0, size * 1.28) },
  ], duration, delay);
}

function motes(scene, look, at, count, delay, size, pattern = "burst") {
  const total = Math.min(count, scene.particles);
  scene.particles -= total;
  for (let i = 0; i < total; i++) {
    const angle = Math.PI * 2 * i / total + .21;
    const range = size * scene.scale * (23 + 11 * (i % 4));
    const horizontal = pattern === "rise" ? Math.cos(angle) * range * .65 : Math.cos(angle) * range;
    const vertical = pattern === "rise" ? -range : Math.sin(angle) * range * .75;
    const outer = pose(horizontal, vertical, i * 49, .62 + .14 * (i % 3));
    const inner = pose(0, 0, i * 25, .29);
    const gather = pattern === "gather";
    transient(scene, effect(scene, look, "spark", at), [
      { opacity: 0, transform: gather ? outer : inner },
      { opacity: .93, offset: gather ? .44 : .17 },
      { opacity: 0, transform: gather ? inner : outer },
    ], 365 + i % 4 * 43, delay + i % 3 * 23);
  }
}

function burst(scene, look, at, delay, size, particles) {
  pulse(scene, look, "ring", at, delay, size);
  motes(scene, look, at, particles, delay, size);
}

function gather(scene, look, at, delay, duration, size = 1) {
  transient(scene, effect(scene, look, "halo", at), [
    { opacity: 0, transform: pose(0, 0, -30, size * 1.15) },
    { opacity: .85, offset: .42, transform: pose(0, 0, -10, size) },
    { opacity: 0, transform: pose(0, 0, 36, size * .38) },
  ], duration, delay, "ease-in");
}

function lifeImpact(scene, element, label, delay) {
  const impact = element.querySelector(".cb-impact");
  if (!impact) return;
  impact.textContent = label;
  scene.play(impact, [
    { opacity: 0, transform: "translateY(12px) scale(.8)" },
    { opacity: 1, transform: "translateY(0)", offset: .24 },
    { opacity: 1, transform: "translateY(-5px)", offset: .72 },
    { opacity: 0, transform: "translateY(-14px)" },
  ], { duration: 790, delay, easing: "ease-out" }, () => { impact.textContent = ""; });
}

function ward(scene, at, delay = 0) {
  transient(scene, effect(scene, { motion: "shield" }, "ward", at), [
    { opacity: 0, transform: pose(0, 0, 0, .78) },
    { opacity: .92, transform: pose(0, 0, 0, 1.03), offset: .32 },
    { opacity: .76, transform: pose(0, 0, 0, .97), offset: .65 },
    { opacity: 0, transform: pose(0, 0, 0, 1.18) },
  ], 510, delay);
}

function restore(scene, look, at, delay, count) {
  pulse(scene, look, "lift", at, delay, .9, 590);
  motes(scene, look, at, count, delay, 1.1, "rise");
}

export function captureKnockouts(field, strike) {
  const defeated = new Map();
  const layer = field.querySelector(".cb-vfx");
  if (!layer || window.matchMedia(reducedMotion).matches) return defeated;
  const bounds = layer.getBoundingClientRect();
  for (const note of strike?.notes || []) {
    if (note.kind !== "defeated") continue;
    const unit = field.querySelector(`[data-unit="${CSS.escape(note.unit)}"]`);
    const portrait = unit?.querySelector(".cb-unit-art img");
    if (!portrait) continue;
    const at = center(bounds, portrait);
    const image = portrait.cloneNode();
    const style = getComputedStyle(portrait);
    image.className = "cb-defeated-art";
    image.style.width = `${portrait.offsetWidth}px`;
    image.style.height = `${portrait.offsetHeight}px`;
    image.style.left = `${at[0]}px`;
    image.style.top = `${at[1]}px`;
    image.style.transform = style.transform;
    image.style.filter = style.filter;
    defeated.set(note.unit, { image, at });
  }
  return defeated;
}

export function animateGuard(element, side) {
  const scene = startEffects(element);
  if (!scene || !side) return;
  const at = center(scene.bounds, side.querySelector(".cb-units"));
  ward(scene, at);
  burst(scene, { motion: "shield" }, at, 120, .88, 7);
}

export function animateDrain(element, event) {
  const scene = startEffects(element);
  if (!scene) return;
  const target = element.querySelector(`[data-side="${1 - event.player}"] .cb-life`);
  const caster = element.querySelector(`[data-side="${event.player}"] .cb-life`);
  const at = center(scene.bounds, target);
  const to = center(scene.bounds, caster);
  const look = { motion: "drain" };
  cast(scene, look, "arc", at, to, { size: 1.1 });
  burst(scene, look, at, 0, 1, 8);
  lifeImpact(scene, element, `−${event.amount} life`, 70);
}

function strikeAftermath(scene, look, event, spots, impactAt) {
  const { from, to, allies, life, hits } = spots;
  if (look.effect === "overflow" && event.target && event.power && event.amount) {
    cast(scene, look, "dash", to, life, { delay: impactAt + 52, duration: 170, size: .65 });
    pulse(scene, look, "ring", life, impactAt + 210, .66, 330);
  }
  for (const note of event.notes || []) {
    const hit = hits.get(note.unit);
    const delay = impactAt + 105;
    switch (note.kind) {
      case "splash":
        if (hit) {
          cast(scene, look, "wave", to, hit, { delay: impactAt + 20, duration: 170, size: .75 });
          burst(scene, look, hit, impactAt + 175, .8, 5);
        }
        break;
      case "rebirth":
        if (hit) restore(scene, { motion: "flare", effect: "rebirth" }, hit, delay, 4);
        break;
      case "siphon": {
        const drain = { motion: "drain", effect: "siphon" };
        cast(scene, drain, "arc", to, from, { delay, size: 1.05 });
        restore(scene, drain, from, delay + 325, 4);
        break;
      }
      case "steal-defense":
        cast(scene, look, "arc", life, from, { delay, type: "token" });
        pulse(scene, look, "halo", from, delay + 310, .8);
        break;
      case "shield":
        ward(scene, from, delay);
        break;
      case "heal": case "oath":
        restore(scene, look, from, delay, 4);
        break;
      case "repair":
        allies.forEach((at, i) => restore(scene, look, at, delay + i * 50, 3));
        break;
      case "charge": case "extra-turn":
        gather(scene, look, from, delay, 530);
        motes(scene, look, from, 4, delay, .95, "gather");
        break;
      case "weaken": case "lock-swap": case "extra-choice":
        pulse(scene, look, "seal", to, delay, .94, 620);
        break;
    }
  }
}

export function animateStrike(element, unit, event, defeated, card) {
  const scene = startEffects(element);
  if (!scene) return;
  const side = element.querySelector(`[data-side="${event.player}"]`);
  const defending = element.querySelector(`[data-side="${1 - event.player}"]`);
  if (!side || !defending) return;
  const targetArt = event.target && defending.querySelector(`[data-unit="${CSS.escape(event.target)}"] .cb-unit-art`);
  const attackingArt = unit?.querySelector(".cb-unit-art");
  const move = event.mastery ? card?.evolution?.mastery : event.evolved ? card?.evolution?.move : card?.move;
  const special = Boolean(event.move);
  const moveEffect = special ? event.effect ?? move?.effect : undefined;
  const animation = event.animation ?? move?.animation ?? card?.move?.animation;
  const motion = special && Object.hasOwn(motions, animation) ? animation : "strike";
  const elementName = event.element ?? (event.evolved ? card?.evolution?.element : undefined) ?? card?.element;
  const look = { motion, element: special ? elementName : undefined, effect: moveEffect };
  const evolved = Boolean(event.evolved && special);
  const enhanced = evolved || event.mastery;
  const blocked = event.defense === 100;
  const size = event.mastery ? 1.28 : evolved || event.critical ? 1.16 : 1;
  const life = center(scene.bounds, defending.querySelector(".cb-life"));
  const from = center(scene.bounds, attackingArt || side.querySelector(".cb-units"));
  const to = defeated?.get(event.target)?.at ?? (targetArt ? center(scene.bounds, targetArt) : life);
  const hits = new Map([[event.target, to]]);
  for (const note of event.notes || []) {
    if (!note.unit || hits.has(note.unit)) continue;
    const art = defending.querySelector(`[data-unit="${CSS.escape(note.unit)}"] .cb-unit-art`);
    const at = defeated?.get(note.unit)?.at ?? (art && center(scene.bounds, art));
    if (at) hits.set(note.unit, at);
  }
  const allies = moveEffect === "repair" ? Array.from(side.querySelectorAll(".cb-unit-art"), (art) => center(scene.bounds, art)) : [];
  const facing = Math.sign(to[0] - from[0]) || 1;
  const { wind, lunge, path } = motions[motion];
  const reach = Math.min(scene.scale * size, Math.max(.3, Math.abs(to[0] - from[0]) / 116));
  const launch = enhanced ? 245 : special ? 195 : 105;
  const flight = enhanced ? 335 : special ? 275 : 213;
  const impactAt = launch + flight;

  if (attackingArt) {
    scene.play(attackingArt, [
      { transform: "none", easing: "ease-out" },
      { transform: pose(wind[0] * facing * reach, wind[1] * reach, wind[2] * facing, .94), offset: .25, easing: "ease-in" },
      { transform: pose(lunge[0] * facing * reach, lunge[1] * reach, lunge[2] * facing, 1 + .08 * size), offset: .47, easing: "ease-out" },
      { transform: pose(3 * facing, -3, 0, 1.02), offset: .78 },
      { transform: "none" },
    ], { duration: impactAt + 245 });
  }
  if (special || event.critical) {
    gather(scene, event.critical ? { motion: "critical" } : look, from, 0, launch + 120, enhanced ? 1.15 : .94);
    if (enhanced) {
      pulse(scene, look, "seal", from, 30, 1.06, launch + 255);
      motes(scene, look, from, scene.compact ? 3 : 5, 15, .95, "gather");
    }
  }
  const route = Object.hasOwn(masteryPaths, moveEffect) ? masteryPaths[moveEffect] : moveEffect === "pierce" ? "dash" : path;
  cast(scene, look, route, from, to, { delay: launch, duration: flight, size, trail: enhanced });
  if (event.defense) ward(scene, to, impactAt - 165);
  const impact = blocked ? { motion: "shield" } : event.critical ? { motion: "critical" } : look;
  burst(scene, impact, to, impactAt, size, special ? (scene.compact ? 6 : 11) : 4);
  if (special && !blocked) {
    pulse(scene, impact, "imprint", to, impactAt - 12, size, enhanced ? 465 : 340);
    if (enhanced) pulse(scene, impact, "ring", to, impactAt + (moveEffect === "double" ? 58 : 100), size * 1.19);
  }
  const notes = event.notes || [];
  for (const [id, { image, at }] of defeated || []) {
    const delay = impactAt + (id === event.target ? 0 : 175);
    scene.layer.prepend(image);
    transient(scene, image, [
      { opacity: 1, scale: 1 },
      { opacity: .85, scale: 1.06, translate: "-50% -69%", offset: .29 },
      { opacity: 0, scale: .82, translate: "-50% -86%" },
    ], 405, delay);
    if (id !== event.target && !notes.some((note) => note.kind === "splash" && note.unit === id)) {
      burst(scene, look, at, delay, .8, 3);
    }
  }
  if (!blocked && targetArt && (event.power || moveEffect === "creature")) {
    const force = (special ? 15 : 10) * reach;
    scene.play(targetArt, [
      { transform: "none" },
      { transform: pose(force * facing, route === "roots" ? -7 : -3, 7 * facing, .95), offset: .23 },
      { transform: pose(-2 * facing, 0, -2 * facing, 1.01), offset: .61 },
      { transform: "none" },
    ], { duration: 330, delay: impactAt, easing: "ease-out" });
  }
  if (!blocked) {
    strikeAftermath(scene, look, event, { from, to, allies, life, hits }, impactAt);
  }
  const creatureHit = event.target && (event.power || moveEffect === "creature");
  const damage = event.amount ? `−${event.amount} life` : creatureHit ? "Creature hit" : "No damage";
  lifeImpact(scene, element, blocked ? "Blocked" : event.critical ? `Critical! ${damage}` : damage, impactAt);
}

function entry(scene, art, at, kind) {
  const direction = art.closest(".cb-own") ? -1 : 1;
  const swapping = kind === "swap";
  const reviving = kind === "revive";
  const look = { motion: reviving ? "flare" : swapping ? "gust" : "evolve", effect: reviving ? "rebirth" : undefined };
  if (reviving) restore(scene, look, at, 30, 8);
  else burst(scene, look, at, 205, .85, 8);
  scene.play(art, [
    { opacity: 0, transform: pose(swapping ? 40 * direction * scene.scale : 0, reviving ? 21 : -14, 0, .67) },
    { opacity: 1, transform: pose(0, 1, 0, 1.06), offset: .62 },
    { opacity: 1, transform: "none" },
  ], { duration: 580, easing: "ease-out" });
}

export function animateEntry(element, unit, kind) {
  const art = unit?.querySelector(".cb-unit-art");
  if (!art) return;
  const scene = startEffects(element);
  if (scene) entry(scene, art, center(scene.bounds, art), kind);
}

export function animateMastery(element, unit, event) {
  const scene = startEffects(element);
  if (!scene) return;
  const side = element.querySelector(`[data-side="${event.player}"]`);
  if (!side) return;
  const art = unit?.querySelector(".cb-unit-art");
  const at = center(scene.bounds, art || side.querySelector(".cb-units"));
  if (event.kind === "revive") {
    if (art) entry(scene, art, at, "revive");
    else restore(scene, { motion: "flare", effect: "rebirth" }, at, 30, 8);
  } else if (event.kind === "team-heal") {
    const life = center(scene.bounds, side.querySelector(".cb-life"));
    const look = { motion: "bloom", effect: "repair" };
    if (event.health) restore(scene, look, at, 55, 7);
    if (event.amount) restore(scene, look, life, event.health ? 185 : 55, 5);
  } else if (event.kind === "ward") {
    ward(scene, at, 70);
    restore(scene, { motion: "flare", effect: "rebirth" }, at, 80, 5);
  } else if (event.kind === "redirect") {
    const rival = center(scene.bounds, element.querySelector(`[data-side="${1 - event.player}"] .cb-units`));
    const look = { motion: "wisp", effect: "extra-choice" };
    cast(scene, look, "arc", at, rival, { delay: 65, type: "token" });
    pulse(scene, look, "halo", rival, 360, .75);
  } else if (event.kind === "eliminate") {
    const look = { motion: "tide", effect: "extra-choice" };
    pulse(scene, look, "imprint", at, 40, .87);
    motes(scene, look, at, 5, 90, .77);
  }
}

export function animateEvolution(element, unit, card) {
  const art = unit?.querySelector(".cb-unit-art");
  const evolved = art?.querySelector("img");
  if (!evolved || !card?.evolution) return;
  const scene = startEffects(element);
  if (!scene) return;
  const look = { motion: card.evolution.move.animation, element: card.evolution.element || card.element, effect: "evolution" };
  const duration = 1340;
  const height = art.offsetHeight;
  const [x, y] = center(scene.bounds, art);
  const rise = Math.min(38, height * .27);
  const reveal = [x, y - rise];
  const feet = [x, y + height * .34];
  const old = document.createElement("img");
  old.className = "cb-form-echo";
  old.src = new URL(`./media/card-${card.art}.webp`, import.meta.url).pathname;
  old.alt = "";
  old.draggable = false;
  art.append(old);
  scene.play(art, [
    { transform: "none", easing: "ease-out" },
    { transform: pose(0, 3, 0, .94), offset: .22, easing: "ease-in-out" },
    { transform: pose(0, -rise, 0, 1.04), offset: .49 },
    { transform: pose(0, -rise * .82, 0, 1.1), offset: .64, easing: "ease-in" },
    { transform: pose(0, 2, 0, .985), offset: .87, easing: "ease-out" },
    { transform: "none" },
  ], { duration });
  transient(scene, old, [
    { opacity: 1 }, { opacity: 1, offset: .69 }, { opacity: 0 },
  ], 790, 0, "linear");
  scene.play(evolved, [
    { opacity: 0 }, { opacity: 0, offset: .39 }, { opacity: 1, offset: .59 }, { opacity: 1 },
  ], { duration });
  pulse(scene, look, "seal", feet, 0, 1.16, 755);
  motes(scene, look, reveal, scene.compact ? 4 : 7, 95, 1.4, "gather");
  gather(scene, look, reveal, 90, 575, 1.35);
  pulse(scene, look, "lift", reveal, 430, 1.24, 610);
  pulse(scene, look, "imprint", reveal, 610, 1.35, 450);
  burst(scene, look, reveal, 650, 1.24, scene.compact ? 6 : 10);
  burst(scene, { ...look, motion: "evolve" }, feet, 1135, .85, 4);
  const margin = Math.min(83, scene.bounds.width / 2);
  const titleX = Math.min(Math.max(x, margin), scene.bounds.width - margin);
  const titleY = Math.max(y - height * .64 - rise * .4, 91);
  const title = effect(scene, look, "form-name", [titleX, titleY]);
  title.textContent = card.evolution.name;
  transient(scene, title, [
    { opacity: 0, transform: "translateY(7px)" },
    { opacity: 1, transform: "translateY(0)", offset: .24 },
    { opacity: 1, transform: "translateY(0)", offset: .78 },
    { opacity: 0, transform: "translateY(-4px)" },
  ], 1070, 655);
}
