import { disc, glow, line, polygon } from "./platformer-scenery.js";
import { paintBolt, paintBursts } from "./starfighter-effects.js";

export const FLIGHT_HEIGHT = 350;
export const PILOT_Y = 308;
export const FLAGSHIP_Y = 74;
export const POD_COLORS = ["#64eaff", "#ffc66d", "#c0a9ff", "#83f5bf", "#ff9fbe", "#a5c8ff"];
const TWO_PI = Math.PI * 2;
const seed = (index) => Math.abs(Math.sin(index * 127.18 + 41.7) * 43758.534) % 1;
const wrap = (number, span) => ((number % span) + span) % span;
const stars = Array.from({ length: 126 }, (_, i) => ({ x: seed(i + 1), y: seed(i + 127), z: i % 3, light: seed(i + 254) }));
const podFrames = [
  [[0, -28], [13, -18], [27, -10], [24, 12], [10, 24], [-10, 24], [-24, 12], [-27, -10], [-13, -18]],
  [[-20, -23], [20, -23], [27, -11], [22, 20], [10, 26], [-10, 26], [-22, 20], [-27, -11]],
  [[0, -30], [26, -12], [23, 16], [0, 27], [-23, 16], [-26, -12]],
  [[0, -25], [12, -20], [26, -21], [26, 8], [15, 12], [9, 26], [-9, 26], [-15, 12], [-26, 8], [-26, -21], [-12, -20]],
  [[-11, -25], [11, -25], [26, -12], [26, 10], [12, 24], [-12, 24], [-26, 10], [-26, -12]],
  [[0, -26], [13, -19], [22, -24], [27, 3], [17, 21], [0, 27], [-17, 21], [-27, 3], [-22, -24], [-13, -19]],
];

function arc(ctx, color, size, radius, start, sweep) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, start, start + sweep);
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.stroke();
}

export function targetPods(width, count, time, boss) {
  const rows = Math.ceil(count / 3);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / 3);
    const across = Math.min(3, count - row * 3);
    const slot = index % 3 - (across - 1) / 2;
    const speed = boss ? 1.95 : 1.34;
    const sway = time ? Math.sin(time * speed + index * 1.7) * Math.min(15, width * 0.023) : 0;
    return {
      index,
      x: width / 2 + slot * Math.min(width / (across + 0.55), 170) + sway,
      y: (rows === 1 ? 169 : (boss ? 145 : 128) + row * 81) + (time ? Math.sin(time * 1.5 + index * 1.9) * 7 : 0),
    };
  });
}

function planet(ctx, x, y, boss) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25);
  const light = boss ? "#e29a9a" : "#91d5ed";
  const dark = boss ? "#2a1429" : "#0b1936";
  glow(ctx, `${light}40`, 0, 0, 91);
  const radius = 54;
  for (const [rx, ry, color] of [[87, 16, `${light}55`], [98, 21, `${light}32`], [107, 23, `${light}18`]]) {
    ctx.beginPath();
    ctx.ellipse(0, 3, rx, ry, 0, 0, TWO_PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  const surface = ctx.createRadialGradient(-24, -28, 2, 13, 17, 74);
  surface.addColorStop(0, light);
  surface.addColorStop(0.52, boss ? "#784254" : "#386489");
  surface.addColorStop(1, dark);
  disc(ctx, surface, 0, 0, radius);
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 9; i++) {
    const band = -47 + i * 12;
    ctx.beginPath();
    ctx.ellipse(-5, band, 68, 8 + i * 0.5, 0.08, 0, Math.PI);
    ctx.lineWidth = 2 + (i % 3);
    ctx.strokeStyle = i % 2 ? `${light}25` : `${dark}45`;
    ctx.stroke();
  }
  ctx.restore();
  for (const [rx, ry, opacity] of [[87, 16, "90"], [98, 21, "55"], [107, 23, "36"]]) {
    ctx.beginPath();
    ctx.ellipse(0, 3, rx, ry, 0, 0, Math.PI);
    ctx.strokeStyle = `${light}${opacity}`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

function starscape(ctx, width, time, boss, bank, surge) {
  const fade = ctx.createLinearGradient(0, 0, 0, FLIGHT_HEIGHT);
  fade.addColorStop(0, "#050b19");
  fade.addColorStop(0.64, boss ? "#291225" : "#151b3d");
  fade.addColorStop(1, "#081523");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, FLIGHT_HEIGHT);
  glow(ctx, boss ? "#bc3c5358" : "#614ac05a", width * 0.68 + Math.sin(time * 0.28) * 25 - bank * 15, 103, Math.max(210, width * 0.47));
  glow(ctx, boss ? "#d6784530" : "#1988b640", width * 0.28 - bank * 26, 199, Math.max(135, width * 0.33));
  glow(ctx, "#607dd72b", width * 0.91 - bank * 8, 275, Math.max(112, width * 0.23));
  for (const { x, y, z, light } of stars) {
    if (z === 2) continue;
    const px = wrap(x * width - bank * (7 + z * 16), width);
    const py = wrap(y * FLIGHT_HEIGHT + time * (4 + z * 14), FLIGHT_HEIGHT);
    ctx.globalAlpha = (0.32 + light * 0.49) * (0.87 + Math.sin(time * 2 + x * 42) * 0.13);
    ctx.fillStyle = z ? "#b6d9ff" : "#a2a0e5";
    ctx.fillRect(px, py, z ? 1.5 : 1, 1.1 + z * (1.6 + surge * 8));
  }
  ctx.globalAlpha = 1;
  planet(ctx, width * 0.16 - bank * 18 + Math.sin(time * 0.23) * 11, 78 + Math.sin(time * 0.32) * 6, boss);
  for (let i = 0; i < 7; i++) {
    const x = wrap(seed(i + 510) * width - bank * 38 + time * (2 - i * 0.55), width);
    const y = wrap(seed(i + 530) * FLIGHT_HEIGHT + time * (14 + i * 2), FLIGHT_HEIGHT);
    const size = 4 + seed(i + 550) * 8;
    polygon(ctx, boss ? "#71405585" : "#40568287", [[x - size, y - 1], [x - size * 0.25, y - size * 0.63], [x + size, y - size * 0.12], [x + size * 0.38, y + size * 0.52]]);
    line(ctx, boss ? "#b36c7265" : "#718fb965", 1, [[x - size, y - 1], [x - size * 0.25, y - size * 0.63], [x + size, y - size * 0.12]]);
  }
  for (const { x, y, z, light } of stars) {
    if (z !== 2) continue;
    const px = wrap(x * width - bank * 48, width);
    const py = wrap(y * FLIGHT_HEIGHT + time * (35 + light * 29), FLIGHT_HEIGHT);
    ctx.fillStyle = light > 0.83 ? "#e8f6ffb0" : "#87c0ef65";
    ctx.fillRect(px, py, 1.2 + light * 0.85, 3 + light * 6 + surge * 25);
  }
  const edge = Math.min(24, width * 0.065);
  for (const x of [edge, width - edge]) {
    const dir = x < width / 2 ? 1 : -1;
    line(ctx, "#b8d9ff36", 1, [[x + dir * 23, 44], [x, 44], [x, 65]]);
    line(ctx, "#b8d9ff47", 1, [[x, 282], [x, 326], [x + dir * 34, 326]]);
    for (let y = 108; y < 275; y += 25) {
      line(ctx, "#b8d9ff34", 1, [[x, y], [x + dir * (y % 2 ? 8 : 4), y]]);
    }
  }
}

function drawBoss(ctx, width, time, hull, flare, shake) {
  const y = FLAGSHIP_Y + Math.sin(time * 1.25) * 4;
  ctx.save();
  ctx.translate(width / 2 + shake, y);
  ctx.scale(Math.min(1, width / 315), 1);
  glow(ctx, "#f9466175", 0, 6, 125);
  const skin = ctx.createLinearGradient(0, -39, 0, 37);
  skin.addColorStop(0, "#78516c");
  skin.addColorStop(0.44, "#33233d");
  skin.addColorStop(1, "#150e24");
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const jet = 26 + 8 * Math.sin(time * 23 + side);
    for (const x of [72, 102]) {
      glow(ctx, "#ff784d73", x, 12, 28);
      polygon(ctx, "#ff784f", [[x - 6, 11], [x + 6, 11], [x + 3, jet], [x, jet + 4], [x - 3, jet]]);
      polygon(ctx, "#fff0be", [[x - 2, 10], [x + 2, 10], [x, jet - 4]]);
    }
    polygon(ctx, skin, [[11, -25], [43, -18], [79, -31], [122, -39], [113, -16], [125, 1], [107, 19], [78, 23], [49, 13], [26, 27], [11, 18]]);
    ctx.strokeStyle = "#d58395";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    polygon(ctx, "#a56c80", [[37, -14], [80, -26], [114, -32], [107, -20], [75, -13], [49, -4]]);
    polygon(ctx, "#492d46", [[35, 2], [69, -7], [111, -14], [114, 0], [101, 12], [76, 15], [48, 7]]);
    line(ctx, "#f38689", 2, [[33, 8], [58, 1], [87, 5], [107, -3]]);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < Math.ceil(hull / 2) ? "#ffca91" : "#200f29";
      ctx.fillRect(58 + 11 * i, -11 - i * 1.9, 6, 3);
    }
    line(ctx, "#e196a9", 1, [[55, 12], [55, 23], [48, 31]]);
    ctx.restore();
  }
  polygon(ctx, skin, [[0, -40], [23, -27], [33, -8], [28, 16], [15, 29], [0, 38], [-15, 29], [-28, 16], [-33, -8], [-23, -27]]);
  ctx.strokeStyle = "#e895aa";
  ctx.lineWidth = 2;
  ctx.stroke();
  polygon(ctx, "#21132d", [[0, -29], [18, -13], [18, 11], [0, 26], [-18, 11], [-18, -13]]);
  arc(ctx, "#ff9a91", 2, 17, time * 2, 2.5);
  arc(ctx, "#ff9a91", 2, 17, time * 2 + Math.PI, 2.5);
  glow(ctx, hull <= 2 ? "#ff684ed0" : "#ff7088a0", 0, 0, 23 + flare * 16);
  disc(ctx, "#ff835e", 0, 0, 8 + Math.sin(time * (hull <= 2 ? 12 : 5)) * 1.4 + flare * 3);
  disc(ctx, "#fff2c7", 0, 0, 4 + flare * 2);
  ctx.restore();
}

export function pilotPose(width, bank, time, recoil) {
  const x = width / 2 + bank * Math.min(27, width * 0.07);
  const y = PILOT_Y + Math.sin(time * 3) * 2.5 + recoil * 5;
  const tilt = bank * 0.45;
  return { x, y, tilt, muzzleX: x + 31 * Math.sin(tilt), muzzleY: y - 31 * Math.cos(tilt) };
}

function drawPilot(ctx, pose, time, shields, recoil, surge, shake) {
  ctx.save();
  ctx.translate(pose.x + shake, pose.y);
  ctx.rotate(pose.tilt);
  if (shields) {
    glow(ctx, "#45dcfd32", 0, -2, 51);
    arc(ctx, "#78eeff80", 1.4, 36, time * 0.75, 5.12);
    if (shields > 1) arc(ctx, "#a5ffdc75", 1.1, 41, -time * 0.68, 4.2);
  }
  const flame = 29 + Math.sin(time * 31) * 5 + surge * 13;
  glow(ctx, "#44d6ff98", 0, 18, 31 + surge * 14);
  polygon(ctx, "#3b9fffad", [[-10, 13], [-6, flame - 1], [0, flame + 6], [6, flame - 1], [10, 13]]);
  polygon(ctx, "#89faff", [[-5, 13], [0, flame - 2], [5, 13]]);
  polygon(ctx, "#f2ffff", [[-2, 13], [0, flame - 10], [2, 13]]);
  const armor = ctx.createLinearGradient(0, -33, 0, 21);
  armor.addColorStop(0, "#e6f9ff");
  armor.addColorStop(0.45, "#698cb4");
  armor.addColorStop(1, "#293b66");
  polygon(ctx, armor, [[0, -33], [11, -19], [15, -1], [28, 8], [38, 5], [32, 18], [20, 21], [9, 13], [0, 19], [-9, 13], [-20, 21], [-32, 18], [-38, 5], [-28, 8], [-15, -1], [-11, -19]]);
  ctx.strokeStyle = "#a7dbf6";
  ctx.lineWidth = 1.25;
  ctx.stroke();
  polygon(ctx, "#c8e9f5", [[0, -31], [9, -15], [9, 6], [0, 13], [-9, 6], [-9, -15]]);
  polygon(ctx, "#103054", [[0, -20], [6, -9], [4, 3], [0, 6], [-4, 3], [-6, -9]]);
  line(ctx, "#79edff", 1.6, [[-4, -6], [0, -12], [3, -8]]);
  line(ctx, "#ffc074", 2.4, [[-30, 13], [-23, 14], [-17, 10]]);
  line(ctx, "#ffc074", 2.4, [[30, 13], [23, 14], [17, 10]]);
  if (recoil) {
    glow(ctx, "#78faffba", 0, -32, 11 + recoil * 9);
    disc(ctx, "#eaffff", 0, -31, recoil * 4);
  }
  ctx.restore();
}

function drawPod(ctx, pod, color, marked, targeted, time, scale, entry) {
  ctx.save();
  ctx.translate(pod.x, pod.y);
  const size = scale * (1 - entry * 0.22);
  ctx.scale(size, size);
  const pulse = 0.5 + Math.sin(time * 5 + pod.index * 1.1) * 0.5;
  glow(ctx, `${color}${marked || targeted ? "75" : "34"}`, 0, 0, 39 + pulse * 4);
  ctx.save();
  ctx.rotate((pulse - 0.5) * 0.14);
  const body = ctx.createLinearGradient(0, -25, 0, 25);
  body.addColorStop(0, marked ? color : `${color}ae`);
  body.addColorStop(0.36, marked ? `${color}b0` : "#334361");
  body.addColorStop(1, "#0a1327");
  polygon(ctx, body, podFrames[pod.index]);
  ctx.strokeStyle = color;
  ctx.lineWidth = targeted || marked ? 2.1 : 1.4;
  ctx.stroke();
  for (const side of [-1, 1]) {
    polygon(ctx, color, [[side * 18, 5], [side * 23, 2], [side * 21, 11], [side * 17, 13]]);
  }
  ctx.restore();
  disc(ctx, marked ? color : "#0b1428", 0, 0, 15.4);
  arc(ctx, `${color}b0`, 1, 16.5, 0, TWO_PI);
  ctx.font = "900 20px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = marked ? "#081329" : "#f5f9ff";
  ctx.fillText(String(pod.index + 1), 0, 0.5);
  if (marked) {
    disc(ctx, "#0c1930", 19, -17, 8.5);
    line(ctx, color, 2.2, [[15, -17], [18, -14], [23, -20]]);
  }
  if (targeted) {
    for (const x of [-33, 33]) {
      const step = x < 0 ? 7 : -7;
      line(ctx, "#ebfbff", 1.7, [[x + step, -27], [x, -27], [x, -20]]);
      line(ctx, "#ebfbff", 1.7, [[x, 20], [x, 27], [x + step, 27]]);
    }
  }
  ctx.restore();
}

function drawAim(ctx, { x, y }, locked) {
  ctx.save();
  ctx.translate(x, y);
  const radius = locked ? 5 : 10;
  const color = locked ? "#a7f9ffb0" : "#d6f7ff";
  if (!locked) arc(ctx, color, 1.25, radius, 0, TWO_PI);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    line(ctx, color, 1.3, [[0, -radius - 3], [0, -radius - 8]]);
  }
  ctx.restore();
}

const enemyFrames = {
  scout: [[-19, -10], [-7, -6], [0, -14], [7, -6], [19, -10], [12, 7], [0, 15], [-12, 7]],
  raider: [[-23, -16], [-5, -9], [0, -12], [5, -9], [23, -16], [16, 3], [0, 19], [-16, 3]],
  gunship: [[-24, -10], [-14, -16], [14, -16], [24, -10], [25, 7], [15, 10], [9, 18], [-9, 18], [-15, 10], [-25, 7]],
};
const enemyColors = { scout: "#ffa47c", raider: "#ff80a9", gunship: "#ffd281" };

function drawPatrol(ctx, width, patrol, reduced) {
  for (const enemy of patrol.enemies) {
    if (enemy.hull <= 0 || enemy.y < -23) continue;
    const x = enemy.x * width;
    const color = enemyColors[enemy.type];
    ctx.save();
    ctx.translate(x, enemy.y);
    if (enemy.aim !== null) {
      const gun = [Math.cos(enemy.aim), Math.sin(enemy.aim)];
      glow(ctx, "#ff492872", 0, 12, 37);
      ctx.setLineDash([4, 6]);
      line(ctx, "#ffb5a0c0", 1.4, [[0, 12], [gun[0] * 410, 12 + gun[1] * 410]]);
      ctx.setLineDash([]);
    }
    const body = ctx.createLinearGradient(0, -16, 0, 19);
    body.addColorStop(0, "#412843");
    body.addColorStop(0.6, "#774357");
    body.addColorStop(1, "#23192d");
    if (!reduced) glow(ctx, `${color}4b`, 0, -5, 34);
    for (const side of [-1, 1]) {
      const wing = side * (enemy.type === "gunship" ? 17 : 10);
      const exhaust = reduced ? -20 : -20 - Math.sin(patrol.elapsed * 24 + side + enemy.seed) * 4;
      polygon(ctx, `${color}cb`, [[wing - 3, -5], [wing, exhaust], [wing + 3, -5]]);
    }
    polygon(ctx, enemy.flash ? "#ffdbe3" : body, enemyFrames[enemy.type]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    polygon(ctx, "#1e1326", [[-6, -5], [6, -5], [5, 5], [0, 10], [-5, 5]]);
    disc(ctx, enemy.aim === null ? color : "#fff1b4", 0, 4, enemy.aim === null ? 3 : 5);
    if (enemy.type === "gunship" && enemy.hull === 2) arc(ctx, "#ffe0a5b8", 1.5, 26, 0.1, Math.PI - 0.2);
    ctx.restore();
  }
  for (const bolt of patrol.bolts) {
    paintBolt(ctx, bolt.x * width - bolt.vx * 0.11, bolt.y - bolt.vy * 0.11,
      bolt.x * width, bolt.y, 1, "#6decff", reduced);
  }
  for (const bolt of patrol.hostile) {
    const x = bolt.x * width;
    const color = "#ff754f";
    if (!reduced) glow(ctx, "#ff4b5eaa", x, bolt.y, 14);
    line(ctx, color, 3.5, [[x - bolt.vx * 0.106, bolt.y - bolt.vy * 0.106], [x, bolt.y]]);
    disc(ctx, "#fff4c5", x, bolt.y, 4.2);
  }
  for (const drop of patrol.drops) {
    const x = drop.x * width, y = drop.y;
    const shield = drop.type === "shield";
    const color = shield ? "#87f5c1" : "#ffe188";
    if (!reduced) glow(ctx, `${color}8c`, x, y, 25);
    polygon(ctx, "#111f35", [[x, y - 12], [x + 11, y], [x, y + 12], [x - 11, y]]);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    line(ctx, color, 1.7, shield
      ? [[x - 5, y - 4], [x + 5, y - 4], [x + 3, y + 2], [x, y + 5], [x - 3, y + 2], [x - 5, y - 4]]
      : [[x + 2, y - 6], [x - 3, y], [x + 3, y], [x - 2, y + 6]]);
  }
}

export function paintFlight(ctx, scene) {
  const { width, time, pods, podScale, aim, locked, bank, shots, selected, boss, bossHull, shields, effects, reduced, lost, patrol } = scene;
  const motionTime = reduced ? 0 : time;
  const { entry, recoil, shake, bursts } = effects;
  const surge = reduced ? 0 : entry * entry;
  // Shake the scenery and ships while keeping the reticle aligned with hit tests.
  const jolt = reduced ? 0 : Math.sin(time * 85) * shake * 8;
  starscape(ctx, width, motionTime, boss, reduced ? 0 : bank + jolt * 0.032, surge);
  const flagshipY = FLAGSHIP_Y + Math.sin(motionTime * 1.25) * 4;
  if (boss && bossHull > 0) drawBoss(ctx, width, motionTime, bossHull, shake, jolt);
  for (const pod of pods) {
    drawPod(ctx, pod, POD_COLORS[pod.index], selected.includes(pod.index), locked === pod.index, motionTime, podScale, surge);
  }
  if (patrol) {
    const ship = patrol.pilot;
    drawPatrol(ctx, width, patrol, reduced);
    const pose = { x: ship.x * width, y: ship.y, tilt: reduced ? 0 : ship.tilt };
    if (ship.boost > 0 || ship.guard > 0) {
      glow(ctx, ship.boost ? "#9df1ff85" : "#ffb08472", pose.x, pose.y, 46);
    }
    if (!lost) drawPilot(ctx, pose, motionTime, shields, recoil, ship.boost > 0 && !reduced ? 0.84 : 0, 0);
    if (aim.visible) drawAim(ctx, aim, false);
  } else if (!lost) {
    drawPilot(ctx, pilotPose(width, bank, motionTime, reduced ? 0 : recoil), motionTime, shields, recoil, surge, -jolt * 0.7);
  }
  for (const shot of shots) {
    const target = pods[shot.index];
    paintBolt(ctx, shot.fromX * width, shot.fromY, target?.x ?? shot.x * width, target?.y ?? shot.y,
      shot.age / shot.duration, shot.index === null ? "#8ad6ff" : POD_COLORS[shot.index], reduced);
  }
  if (aim.visible && pods.length) drawAim(ctx, aim, locked !== null);
  paintBursts(ctx, width, bursts, reduced, flagshipY);
}
