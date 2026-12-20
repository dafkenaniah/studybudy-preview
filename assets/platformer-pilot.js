import { disc, glow, polygon } from "./platformer-scenery.js";

const pilots = {
  scout: { shell: "#b8eee4", shade: "#37808a", light: "#b9ffe0", trail: "#64d9be" },
  relay: { shell: "#ffe2a0", shade: "#a0523a", light: "#fff1b0", trail: "#ee994d" },
  kestrel: { shell: "#f3c5ec", shade: "#783f86", light: "#ffe3a5", trail: "#ec8cb2" },
  warden: { shell: "#c8e4ff", shade: "#434e98", light: "#c6fbff", trail: "#86a5ff" },
};
const ink = "#142036";

function shaded(ctx, bright, dark) {
  const fill = ctx.createLinearGradient(-9, -5, 10, 29);
  fill.addColorStop(0, bright);
  fill.addColorStop(1, dark);
  return fill;
}

function rounded(ctx, color, x, y, w, h, radius) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function cloak(ctx, colors, player, time) {
  const flutter = player.landed === false ? 5 + Math.sin(time * 11) * 2 : Math.sin(time * 12) * 2 + Math.abs(player.dx ?? 0) / 95;
  ctx.beginPath();
  ctx.moveTo(-9, 13);
  ctx.quadraticCurveTo(-13, 19, -20 - flutter, 24 - flutter);
  ctx.quadraticCurveTo(-17, 29, -8, 28);
  ctx.lineTo(2, 17);
  ctx.closePath();
  ctx.fillStyle = shaded(ctx, colors.trail, colors.shade);
  ctx.fill();
  polygon(ctx, `${colors.light}63`, [[-11, 16], [-10, 19], [-21 - flutter, 24 - flutter], [-17, 24]]);
}

function scout(ctx, c) {
  ctx.beginPath();
  ctx.moveTo(-14, 10);
  ctx.quadraticCurveTo(-16, 3, -9, -2);
  ctx.quadraticCurveTo(0, -9, 10, 0);
  ctx.quadraticCurveTo(17, 5, 13, 13);
  ctx.quadraticCurveTo(9, 19, -5, 18);
  ctx.quadraticCurveTo(-13, 17, -14, 10);
  ctx.fillStyle = shaded(ctx, c.shell, c.shade);
  ctx.fill();
  rounded(ctx, ink, -7, 3, 18, 11, 4);
  polygon(ctx, c.light, [[3, 6], [8, 6], [10, 8], [8, 10], [3, 10], [1, 8]]);
  polygon(ctx, "#ffffff70", [[-12, 6], [-11, 1], [-6, -2], [3, -2], [-5, 0]]);
}

function relay(ctx, c) {
  rounded(ctx, c.shade, -18, 12, 16, 16, 6);
  disc(ctx, ink, -14, 20, 6);
  disc(ctx, c.trail, -14, 20, 4);
  disc(ctx, c.light, -14, 20, 1.4);
  rounded(ctx, shaded(ctx, c.shell, c.shade), -13, -2, 28, 21, [6, 4, 8, 6]);
  rounded(ctx, ink, -8, 3, 21, 11, 3);
  for (const x of [-6, -1, 4, 9]) rounded(ctx, c.light, x, 7, 3, 4, 1);
  rounded(ctx, c.shell, -16, 0, 5, 12, 2);
  rounded(ctx, c.trail, -6, -4, 11, 3, 1);
}

function kestrel(ctx, c, player) {
  const sweep = player.landed === false ? 7 : 0;
  polygon(ctx, c.shade, [[-7, 13], [-20 - sweep, 8 - sweep], [-17, 17], [-25 - sweep, 24], [-14, 26], [-3, 23]]);
  polygon(ctx, c.trail, [[-6, 14], [-20 - sweep, 8 - sweep], [-13, 18], [-25 - sweep, 24], [-13, 21]]);
  polygon(ctx, shaded(ctx, c.shell, c.shade), [[-12, 6], [-7, -4], [4, -6], [11, -2], [18, 9], [10, 9], [5, 17], [-7, 17], [-13, 10]]);
  polygon(ctx, "#fbd7f7", [[-13, 8], [-7, -4], [4, -6], [0, -2], [-7, 2], [-9, 8]]);
  polygon(ctx, ink, [[-6, 5], [10, 1], [15, 7], [5, 11], [-5, 12]]);
  polygon(ctx, c.light, [[2, 6], [10, 4], [11, 6], [4, 9]]);
}

function warden(ctx, c) {
  polygon(ctx, c.shade, [[-21, 18], [-14, 12], [14, 12], [21, 18], [13, 26], [-13, 26]]);
  polygon(ctx, shaded(ctx, c.shell, c.shade), [[-13, 4], [-7, -7], [7, -7], [16, 3], [13, 14], [4, 20], [-8, 16]]);
  polygon(ctx, c.shell, [[-13, 4], [-7, -7], [7, -7], [5, -3], [-5, -3], [-9, 4]]);
  polygon(ctx, ink, [[-7, 3], [7, 1], [15, 5], [10, 12], [-4, 12]]);
  polygon(ctx, c.light, [[1, 6], [8, 4], [11, 6], [8, 9], [2, 9]]);
  polygon(ctx, ink, [[-18, 12], [-10, 15], [-9, 25], [-16, 31], [-22, 25]]);
  polygon(ctx, c.trail, [[-18, 14], [-12, 16], [-11, 24], [-16, 28], [-20, 23]]);
  polygon(ctx, c.light, [[-17, 17], [-14, 21], [-17, 25], [-19, 21]]);
}

function wear(ctx, accessory, time) {
  if (accessory === "crown") {
    polygon(ctx, "#397e82", [[-11, 3], [-13, -5], [-6, -2], [0, -11], [5, -2], [10, -6], [11, 2]]);
    polygon(ctx, "#d4fff5", [[-11, 0], [-13, -5], [-6, -2], [0, -11], [5, -2], [10, -6], [6, 0]]);
  } else if (accessory === "lantern") {
    const swing = Math.sin(time * 8);
    const x = 16 + swing * 2;
    glow(ctx, "#ffb44ebd", x, 24, 15);
    polygon(ctx, "#552c3b", [[x - 4, 16], [x + 4, 16], [x + 6, 28], [x - 6, 28]]);
    polygon(ctx, "#ffe08b", [[x - 2, 19], [x + 2, 19], [x + 4, 26], [x - 4, 26]]);
  } else if (accessory === "halo") {
    const y = -8 + Math.sin(time * 4) * 1.2;
    glow(ctx, "#af8fbbb8", 0, y, 21);
    ctx.beginPath();
    ctx.ellipse(0, y, 13, 4, -0.15, 0, Math.PI * 2);
    ctx.strokeStyle = "#ecd2ff";
    ctx.lineWidth = 2;
    ctx.stroke();
    disc(ctx, "#fffbe2", 10, y - 4, 2);
  }
}

export function drawPilot(ctx, player, character, accessory, time, pose = {}) {
  const colors = pilots[character] ?? pilots.scout;
  const { motion = true, landing = 0, recoil = 0, hurt = 0, drop = false } = pose;
  const grounded = player.landed !== false && !drop;
  const direction = player.dir < 0 ? -1 : 1;
  const speed = Math.min(1, Math.abs(player.dx ?? 0) / 215);
  const flight = grounded ? 0 : Math.max(-0.8, Math.min(1, (player.dy ?? 0) / 490));
  const stride = motion && grounded ? Math.sin(time * 24) * speed : 0;
  ctx.save();
  ctx.scale(direction, 1);
  if (motion) {
    ctx.translate(0, 32);
    ctx.rotate((player.dx ?? 0) * direction / 3100 + flight * 0.07 - recoil * 0.1);
    ctx.scale(1 + landing * 0.15 - Math.abs(flight) * 0.06, 1 - landing * 0.14 + Math.abs(flight) * 0.08);
    ctx.translate(-recoil * 2, -32 + (grounded ? Math.sin(time * 3.5) * 0.7 - Math.abs(stride) : 0));
  }
  if (motion && (flight < -0.25 || drop)) {
    const exhaust = drop ? Math.sin(time * 22) * 5 : Math.abs(flight) * 7;
    polygon(ctx, `${colors.trail}83`, [[-10, 26], [-4, 25], [-8, 41 + exhaust]]);
    polygon(ctx, `${colors.light}a3`, [[4, 25], [11, 26], [7, 38 + exhaust]]);
  }
  if (character === "scout") cloak(ctx, colors, player, time);
  if (accessory === "scarf") {
    const flutter = Math.sin(time * 12) * 2;
    polygon(ctx, "#d16d46", [[-7, 16], [-20, 17 + flutter], [-28, 14 + flutter], [-27, 21 + flutter], [-17, 23], [-5, 20]]);
    polygon(ctx, "#ffd49b", [[-10, 16], [-20, 17 + flutter], [-27, 14 + flutter], [-18, 20], [-7, 19]]);
  } else if (accessory === "fins") {
    polygon(ctx, "#50bff9", [[-7, 14], [-24, 9], [-20, 19], [-25, 23], [-9, 24]]);
    polygon(ctx, "#b8f9ff", [[-10, 15], [-24, 9], [-17, 17], [-25, 23], [-14, 20]]);
  }
  const leftFoot = grounded ? 25 - Math.max(0, stride) * 4 : 23;
  const rightFoot = grounded ? 25 + Math.min(0, stride) * 4 : 24;
  rounded(ctx, ink, -11 - stride * 4, leftFoot, 10, 8, 2);
  rounded(ctx, ink, 3 + stride * 4, rightFoot, 12, 8, 2);
  rounded(ctx, colors.shade, -10 - stride * 4, leftFoot + 3, 7, 2, 1);
  rounded(ctx, colors.shade, 6 + stride * 4, rightFoot + 3, 7, 2, 1);
  rounded(ctx, shaded(ctx, colors.shell, colors.shade), -10, 13, 22, 15, 5);
  rounded(ctx, ink, -5, 19, 13, 5, 2);
  disc(ctx, colors.light, 0, 21.4, 2.1);
  if (character === "relay") relay(ctx, colors);
  else if (character === "kestrel") kestrel(ctx, colors, player);
  else if (character === "warden") warden(ctx, colors);
  else scout(ctx, colors);
  wear(ctx, accessory, time);
  if (recoil > 0) {
    rounded(ctx, ink, 9, 11, 12, 6, 2);
    rounded(ctx, colors.light, 17, 12, 5, 3, 1);
  }
  if (hurt > 0) {
    ctx.globalAlpha = hurt * 0.48;
    polygon(ctx, "#ffac8c", [[-13, 4], [-6, -5], [13, 1], [15, 11], [7, 18], [-13, 15]]);
  }
  ctx.restore();
}
