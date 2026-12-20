const motions = {
  pounce: { wind: [-12, 7, -8], lunge: [46, -22, 14], path: "dash", particles: 9 },
  wisp: { wind: [-5, -6, -9], lunge: [8, -17, 7], path: "arc", particles: 13 },
  swoop: { wind: [0, -53, -15], lunge: [44, -10, 21], path: "dive", particles: 12 },
  leap: { wind: [-5, 8, 5], lunge: [38, -45, -13], path: "arc", particles: 12 },
  tide: { wind: [-10, -8, -14], lunge: [23, -14, 18], path: "wave", particles: 14 },
  fork: { wind: [-6, 1, -6], lunge: [24, -5, 6], path: "fork", particles: 16 },
  bloom: { wind: [-4, 6, -6], lunge: [7, -6, 2], path: "roots", particles: 12 },
  charge: { wind: [-24, 6, -13], lunge: [64, 4, 8], path: "dash", particles: 15 },
  gust: { wind: [-10, -22, -14], lunge: [35, -15, 17], path: "wave", particles: 15 },
  starfall: { wind: [-17, -28, -12], lunge: [29, -13, 15], path: "fall", particles: 20 },
  flare: { wind: [0, -25, -10], lunge: [28, -27, 8], path: "fork", particles: 18 },
  quake: { wind: [-4, -27, -4], lunge: [14, 8, 5], path: "roots", particles: 20 },
  strike: { wind: [-6, 2, -4], lunge: [20, 0, 4], path: "dash", particles: 6 },
};

function center(layer, node, fallback = [0.5, 0.65]) {
  const box = layer.getBoundingClientRect();
  if (!node) return [box.width * fallback[0], box.height * fallback[1]];
  const rect = node.getBoundingClientRect();
  return [rect.left - box.left + rect.width / 2, rect.top - box.top + rect.height * .64];
}

function effect(layer, motion, type, [x, y]) {
  const node = document.createElement("span");
  node.className = `cb-fx-${type}`;
  node.dataset.motion = motion;
  node.style.left = `${x}px`;
  node.style.top = `${y}px`;
  layer.append(node);
  return node;
}

function play(node, frames, timing) {
  const animation = node.animate(frames, timing);
  animation.finished.then(() => node.remove(), () => node.remove());
}

function transform(x, y, rotation, scale) {
  return `translate(${x}px, ${y}px) rotate(${rotation}deg) scale(${scale})`;
}

function cast(layer, motion, path, origin, target, size, delay = 0, duration = 430) {
  const [tx, ty] = target;
  const sign = Math.sign(tx - origin[0]) || 1;
  const angles = path === "fork" ? [-25, 0, 25] : path === "fall" ? [-1, 1] : [0];
  angles.forEach((angle, index) => {
    const fall = path === "fall" || path === "dive";
    const start = fall ? [tx - 72 * sign + angle * 26, Math.max(12, ty - (path === "dive" ? 97 : 150))] : origin;
    const offset = path === "fork" ? angle : 0;
    const arc = path === "arc" ? -64 : path === "wave" ? -22 : path === "roots" ? 27 : offset;
    const endX = tx - start[0];
    const endY = ty - start[1];
    const tilt = path === "fall" ? 48 * sign : path === "dive" ? 36 * sign : -12 * sign + offset;
    const ray = effect(layer, motion, "projectile", start);
    play(ray, [
      { opacity: 0, transform: transform(0, 0, tilt, .45) },
      { opacity: .97, offset: .48, transform: transform(endX * .54, endY * .5 + arc, tilt, size) },
      { opacity: 0, transform: transform(endX, endY + offset / 2, tilt + (path === "arc" ? sign * 55 : 0), size * 1.32) },
    ], { duration, delay: delay + index * 26, easing: "cubic-bezier(.28,.55,.55,1)", fill: "both" });
  });
}

function burst(layer, motion, at, particles, delay, size) {
  const ring = effect(layer, motion, "ring", at);
  play(ring, [
    { opacity: .9, transform: transform(0, 0, 0, .32) },
    { opacity: .65, offset: .36, transform: transform(0, 0, 15, size) },
    { opacity: 0, transform: transform(0, 0, 30, size * 1.6) },
  ], { duration: 460, delay, easing: "ease-out", fill: "both" });
  for (let i = 0; i < particles; i++) {
    const angle = Math.PI * 2 * i / particles;
    const range = size * (22 + 12 * (i % 4));
    const spark = effect(layer, motion, "spark", at);
    play(spark, [
      { opacity: 0, transform: transform(0, 0, 0, .4) },
      { opacity: .96, offset: .12 },
      { opacity: 0, transform: transform(Math.cos(angle) * range,
        Math.sin(angle) * range, i * 19, .2) },
    ], { duration: 430 + i % 4 * 56, delay: delay + (i % 3) * 22, easing: "ease-out", fill: "both" });
  }
}

function lifeImpact(element, label, delay) {
  const impact = element.querySelector(".cb-impact");
  impact.textContent = label;
  impact.animate([
    { opacity: 0, transform: "translateY(14px) scale(.68)" },
    { opacity: 1, transform: "translateY(0) scale(1.08)", offset: .24 },
    { opacity: 1, transform: "translateY(-11px)", offset: .65 },
    { opacity: 0, transform: "translateY(-26px)" },
  ], { duration: 860, delay, easing: "ease-out" });
}

function ward(layer, at, delay = 0) {
  play(effect(layer, "shield", "ward", at), [
    { opacity: 0, transform: transform(0, 0, 0, .75) },
    { opacity: .94, transform: transform(0, 0, 0, 1.1), offset: .31 },
    { opacity: .84, transform: transform(0, 0, 0, .99), offset: .58 },
    { opacity: 0, transform: transform(0, 0, 0, 1.25) },
  ], { duration: 530, delay, fill: "both" });
}

export function captureKnockouts(field, strike) {
  const defeated = new Map();
  const layer = field.querySelector(".cb-vfx");
  for (const note of strike?.notes || []) {
    if (note.kind !== "defeated") continue;
    const unit = field.querySelector(`[data-unit="${CSS.escape(note.unit)}"]`);
    const portrait = unit?.querySelector(".cb-unit-art img");
    if (!portrait) continue;
    const at = center(layer, portrait);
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
  const layer = element.querySelector(".cb-vfx");
  const at = center(layer, side.querySelector(".cb-units"));
  ward(layer, at);
  burst(layer, "shield", at, 9, 120, .9);
}

export function animateDrain(element, event) {
  const layer = element.querySelector(".cb-vfx");
  const target = element.querySelector(`[data-side="${1 - event.player}"] .cb-life`);
  const caster = element.querySelector(`[data-side="${event.player}"] .cb-life`);
  const at = center(layer, target);
  cast(layer, "drain", "arc", at, center(layer, caster), 1.25);
  burst(layer, "drain", at, 14, 0, 1.1);
  target?.animate([{ filter: "brightness(1.8)" }, { filter: "none" }], 430);
  lifeImpact(element, `−${event.amount} life`, 70);
}

export function animateStrike(element, unit, event, defeated) {
  const layer = element.querySelector(".cb-vfx");
  const defending = element.querySelector(`[data-side="${1 - event.player}"]`);
  const target = event.target && defending.querySelector(`[data-unit="${CSS.escape(event.target)}"]`);
  const motion = event.animation && motions[event.animation] ? event.animation : "strike";
  const { wind, lunge, path, particles } = motions[motion];
  const blocked = event.defense === 100;
  const size = event.mastery ? 1.6 : event.critical || (event.evolved && event.move) ? 1.4 : 1;
  const attackingArt = unit?.querySelector(".cb-unit-art");
  const from = center(layer, attackingArt || element.querySelector(`[data-side="${event.player}"] .cb-units`));
  const to = defeated?.get(event.target)?.at ||
    center(layer, target?.querySelector(".cb-unit-art") || defending.querySelector(".cb-units"));
  const facing = Math.sign(to[0] - from[0]) || 1;
  const impactAt = 435;
  const pose = ([x, y, tilt], scale) => ({
    transform: transform(x * facing * size, y * size, tilt * facing, scale),
  });
  attackingArt?.animate([
    { ...pose([0, 0, 0], 1), easing: "ease-out" },
    { ...pose(wind, .94), offset: .23, easing: "ease-in" },
    { ...pose(lunge, 1 + .09 * size), offset: .45, easing: "ease-out" },
    { ...pose([4, -3, 0], 1.03), offset: .72 },
    pose([0, 0, 0], 1),
  ], { duration: 710 });
  if (event.move || event.critical) {
    play(effect(layer, motion, "halo", from), [
      { opacity: 0, transform: transform(0, 0, 0, 1.18) },
      { opacity: .78, transform: transform(0, 0, 32, .8), offset: .55 },
      { opacity: 0, transform: transform(0, 0, 64, .43) },
    ], { duration: 360, fill: "both" });
  }
  cast(layer, motion, path, from, to, size, 200, 270);
  if (event.defense) ward(layer, to, impactAt - 170);
  burst(layer, blocked ? "shield" : event.critical ? "flare" : motion, to, particles, impactAt, size);
  for (const { image, at } of defeated?.values() || []) {
    layer.prepend(image);
    play(image, [
      { opacity: 1, scale: 1 },
      { opacity: .95, scale: 1.07, translate: "-50% -69%", offset: .26 },
      { opacity: 0, scale: .82, translate: "-50% -83%" },
    ], { duration: 420, delay: impactAt, fill: "both", easing: "ease-out" });
    if (at !== to) burst(layer, motion, at, 8, impactAt + 90, .85);
  }
  if (!blocked) {
    target?.querySelector(".cb-unit-art").animate([
      { filter: "none" },
      { filter: "brightness(1.5)", transform: transform(12 * facing, -4, 7 * facing, .96), offset: .23 },
      { filter: "none", transform: transform(-3 * facing, 0, -3 * facing, 1), offset: .61 },
      { filter: "none", transform: "none" },
    ], { duration: 365, delay: impactAt });
    if (event.amount) defending.querySelector(".cb-life")?.animate([
      { filter: "none" }, { filter: "brightness(1.35)", offset: .25 }, { filter: "none" },
    ], { duration: 330, delay: impactAt });
  }
  for (const note of event.notes || []) {
    if (note.kind === "splash" || note.kind === "rebirth") {
      const other = defending.querySelector(`[data-unit="${CSS.escape(note.unit)}"] .cb-unit-art`);
      if (other) burst(layer, note.kind === "rebirth" ? "flare" : motion, center(layer, other), 8, impactAt + 90, 1);
    } else if (note.kind === "siphon") {
      cast(layer, "drain", "arc", to, from, 1.1, impactAt + 85, 330);
      burst(layer, "drain", from, 8, impactAt + 390, .75);
    } else if (["heal", "repair", "shield", "oath"].includes(note.kind)) {
      burst(layer, note.kind === "shield" ? "shield" : motion, from, 8, impactAt + 125, .85);
    }
  }
  const damage = event.amount ? `−${event.amount} life` : event.power && event.target ? "Creature hit" : "No damage";
  lifeImpact(element, blocked ? "Blocked" : event.critical ? `Critical! ${damage}` : damage, impactAt);
}

export function animateEntry(element, unit, kind) {
  const art = unit?.querySelector(".cb-unit-art");
  if (!art) return;
  const layer = element.querySelector(".cb-vfx");
  const at = center(layer, art);
  const direction = unit.closest(".cb-own") ? -1 : 1;
  const swapping = kind === "swap";
  const reviving = kind === "revive";
  burst(layer, reviving ? "bloom" : swapping ? "gust" : "evolve", at, 9, 205, .85);
  art.animate([
    { opacity: 0, transform: transform(swapping ? 48 * direction : 0, reviving ? 24 : -14, 0, .66), filter: "brightness(1.5)" },
    { opacity: 1, transform: transform(0, 2, 0, 1.07), filter: "none", offset: .61 },
    { opacity: 1, transform: "none", filter: "none" },
  ], { duration: 580, easing: "ease-out" });
}

export function animateEvolution(element, unit, card) {
  if (!unit) return;
  const layer = element.querySelector(".cb-vfx");
  const art = unit.querySelector(".cb-unit-art");
  const evolved = art.firstElementChild;
  const motion = card.evolution.move.animation;
  const duration = 1460;
  const at = center(layer, art);
  const [x, y] = at;
  const rise = Math.min(38, art.offsetHeight * .27);
  const reveal = [x, y - rise];
  const feet = [x, y + art.offsetHeight * .34];
  const old = document.createElement("img");
  old.className = "cb-form-echo";
  old.src = new URL(`./media/card-${card.art}.webp`, import.meta.url).href;
  old.alt = "";
  old.style.setProperty("--cb-hue", `${Number(card.hue) || 0}deg`);
  art.append(old);
  art.animate([
    { transform: "none", easing: "ease-out" },
    { transform: transform(0, 4, 0, .94), offset: .22, easing: "ease-out" },
    { transform: transform(0, -rise, 0, 1.02), offset: .52 },
    { transform: transform(0, -rise * .85, 0, 1.11), offset: .65, easing: "ease-in" },
    { transform: transform(0, 3, 0, .98), offset: .86, easing: "ease-out" },
    { transform: "none" },
  ], { duration });
  play(old, [
    { opacity: 1 },
    { opacity: 1, filter: "brightness(1.65) saturate(.75)", offset: .61 },
    { opacity: 1, filter: "brightness(2.5) saturate(0)", offset: .84 },
    { opacity: 0, filter: "brightness(2.5) saturate(0)" },
  ], { duration: 735, fill: "both" });
  evolved.animate([
    { opacity: 0 },
    { opacity: 0, offset: .40 },
    { opacity: .83, filter: "brightness(1.8) saturate(.55)", offset: .53 },
    { opacity: 1, filter: "brightness(1.12)", offset: .68 },
    { opacity: 1 },
  ], { duration, easing: "linear" });
  play(effect(layer, motion, "halo", reveal), [
    { opacity: 0, transform: transform(0, rise, 0, 1.35) },
    { opacity: .87, offset: .65, transform: transform(0, 0, 82, .84) },
    { opacity: 0, transform: transform(0, 0, 114, .4) },
  ], { duration: 785, easing: "ease-in", fill: "both" });
  play(effect(layer, motion, "veil", reveal), [
    { opacity: 0, transform: "scale(.36)" },
    { opacity: .82, transform: "scale(1.13)", offset: .37 },
    { opacity: 0, transform: "scale(1.45)" },
  ], { duration: 620, delay: 445, easing: "ease-out", fill: "both" });
  burst(layer, motion, reveal, 18, 625, 1.38);
  burst(layer, "evolve", feet, 9, 1190, .86);
  const titleX = Math.min(Math.max(x, 78), layer.offsetWidth - 78);
  const title = effect(layer, motion, "form-name", [titleX, Math.max(y - rise - 35, 53)]);
  title.textContent = card.evolution.name;
  play(title, [
    { opacity: 0, transform: "translateY(8px)" },
    { opacity: 1, transform: "translateY(0)", offset: .23 },
    { opacity: 1, transform: "translateY(0)", offset: .8 },
    { opacity: 0, transform: "translateY(-7px)" },
  ], { duration: 1190, delay: 665, fill: "both" });
}
