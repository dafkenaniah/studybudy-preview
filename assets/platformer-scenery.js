import { VIEW_HEIGHT } from "./platformer-engine.js";

export function polygon(ctx, color, points) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function disc(ctx, color, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function glow(ctx, color, x, y, radius) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, "#00000000");
  disc(ctx, light, x, y, radius);
}

export function line(ctx, color, width, points) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export function noise(n) {
  const value = Math.sin(n * 127.1 + 18.2) * 43758.5453;
  return value - Math.floor(value);
}

export function bake(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"));
  return canvas;
}

function ellipse(ctx, fill, x, y, rx, ry, angle = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function garden(ctx, x, h, c, shadow, index) {
  polygon(ctx, shadow, [[x - 12, 376], [x + 12, h + 57], [x + 117, h - 12], [x + 204, 376]]);
  polygon(ctx, c, [[x + 57, 376], [x + 81, h + 56], [x + 117, h - 12], [x + 142, h + 42], [x + 204, 376]]);
  ctx.globalAlpha *= 0.7;
  for (let branch = 0; branch < 3; branch++) {
    const base = x + branch * 47 + 33;
    const y = 207 + noise(index * 3 + branch + 8) * 70;
    line(ctx, shadow, 3, [[base + 5, 350], [base + 5, y + 24], [base - 5, y + 7]]);
    polygon(ctx, c, [[base - 6, y], [base + 5, y + 12], [base + 17, y - 18], [base + 23, y + 8], [base + 7, y + 27]]);
  }
}

function yard(ctx, x, h, c, shadow, index) {
  const top = h + 20;
  const shift = 52 + noise(index + 4) * 33;
  ctx.fillStyle = shadow;
  ctx.fillRect(x + 33, top + 8, 12, 300);
  ctx.fillRect(x + 155, top + 8, 11, 300);
  ctx.fillRect(x + 22, top + 5, 153, 10);
  line(ctx, c, 1.8, [[x + 22, top + 6], [x + 45, top - 24], [x + 156, top - 24], [x + 176, top + 6]]);
  for (let i = 0; i < 5; i++) line(ctx, c, 1.1, [[x + 43 + i * 23, top - 25], [x + 55 + i * 23, top + 7]]);
  line(ctx, c, 2, [[x + shift, top + 13], [x + shift, top + 80]]);
  ctx.fillStyle = shadow;
  ctx.fillRect(x + shift - 23, top + 79, 46, 22);
  ctx.fillStyle = c;
  ctx.fillRect(x + shift - 20, top + 82, 12, 3);
  ctx.fillRect(x + shift + 8, top + 82, 12, 3);
}

function archive(ctx, x, h, c, shadow, index) {
  const w = 89 + noise(index + 9) * 32;
  polygon(ctx, shadow, [[x + 20, 370], [x + 20, h + 44], [x + 20 + w * 0.45, h + 5], [x + 20 + w, h + 44], [x + 20 + w, 370]]);
  for (let i = 0; i < 3; i++) {
    const column = x + 30 + i * (w - 23) / 3;
    ctx.fillStyle = c;
    ctx.fillRect(column, h + 64, 3, 203);
    ctx.beginPath();
    ctx.ellipse(column + 12, h + 67, 7, 16, 0, Math.PI, 2 * Math.PI);
    ctx.lineTo(column + 19, h + 135);
    ctx.lineTo(column + 5, h + 135);
    ctx.closePath();
    ctx.fill();
  }
  line(ctx, c, 3, [[x + 12, h + 48], [x + 31 + w, h + 48]]);
}

function foundry(ctx, x, h, c, shadow, index) {
  const center = x + 107;
  polygon(ctx, shadow, [[x + 3, 386], [x + 20, h + 85], [center - 9, h + 43], [center + 79, h + 85], [x + 201, 386]]);
  const dome = 42 + noise(index + 3) * 12;
  disc(ctx, shadow, center + 4, h + 79, dome);
  ctx.strokeStyle = c;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(center + 4, h + 79, dome - 2, Math.PI + 0.18, 1.99 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = shadow;
  ctx.fillRect(x + 28, h + 15, 15, 130);
  ctx.fillRect(x + 18, h + 11, 35, 8);
  ctx.fillStyle = c;
  for (let i = 0; i < 4; i++) ctx.fillRect(x + 51 + i * 29, h + 100, 4, 49 - i * 4);
  line(ctx, c, 3, [[x + 12, h + 180], [x + 163, h + 180], [x + 186, h + 165]]);
}

function spire(ctx, x, h, c, shadow, index) {
  const peak = h - 12 + noise(index + 95) * 37;
  polygon(ctx, shadow, [[x + 20, 383], [x + 37, peak + 66], [x + 73, peak + 38], [x + 95, peak], [x + 117, peak + 38], [x + 153, peak + 66], [x + 168, 383]]);
  polygon(ctx, c, [[x + 90, 383], [x + 95, peak], [x + 116, peak + 38], [x + 140, 383]]);
  line(ctx, c, 2, [[x + 95, peak - 30], [x + 95, peak + 29]]);
  ctx.strokeStyle = c;
  ctx.lineWidth = 1.2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(x + 95, peak - 25, i * 8, i * 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = shadow;
  for (let j = 0; j < 5; j++) ctx.fillRect(x + 90, peak + 34 + 17 * j, 14, 3);
}

const scenery = [garden, yard, archive, foundry, spire];
const atmosphere = [
  { top: "#07152b", middle: "#246263", light: "#bbffe1", horizon: "#69a58d", accent: "#a0f0d4" },
  { top: "#181326", middle: "#5d414f", light: "#ffcf9d", horizon: "#a9786b", accent: "#ffe4ac" },
  { top: "#091c38", middle: "#215879", light: "#bff6ff", horizon: "#5ba4b7", accent: "#7de9ff" },
  { top: "#211227", middle: "#6d3746", light: "#ffb58d", horizon: "#ac634c", accent: "#ffc884" },
  { top: "#110f30", middle: "#423b74", light: "#e8cfff", horizon: "#8176a4", accent: "#dabdff" },
];

function drawCaveRoof(ctx, width, colors, level) {
  const { top, accent, light } = colors;
  const step = 72;
  const end = Math.ceil(width / step) + 1;
  const depths = [47, 52, 65, 51, 44];
  for (const layer of [1, 0]) {
    const edge = [];
    for (let i = -2; i <= end; i++) {
      const x = i * step;
      const y = 13 + noise(i + 10 + layer * 5) * depths[level] + layer * 15;
      edge.push([x, y], [x + 30, y + noise(i + 25) * (layer ? 50 : 27)], [x + 52, y + 4]);
      if (!layer) {
        polygon(ctx, `${accent}17`, [[x - 18, 0], [x + 30, 0], [x + 30, y + 22], [x + 16, y + 9]]);
      }
    }
    polygon(ctx, layer ? `${top}85` : `${top}ec`, [[-150, 0], ...edge, [width + 150, 0]]);
    line(ctx, `${accent}${layer ? "2b" : "23"}`, 1, edge);
  }
  for (let i = -1; i <= end; i++) {
    if ((i + level * 5) % 3 !== 1) continue;
    const x = i * step + 32;
    const y = 73 + noise(i + level * 7) * 61;
    line(ctx, `${accent}51`, 1, [[x, 10], [x, y]]);
    glow(ctx, `${light}a0`, x, y + 4, 31);
    polygon(ctx, `${top}fa`, [[x - 8, y], [x, y - 7], [x + 8, y], [x + 5, y + 10], [x - 5, y + 10]]);
    polygon(ctx, light, [[x, y - 3], [x + 4, y + 3], [x + 2, y + 7], [x - 3, y + 6], [x - 4, y + 2]]);
  }
}

function drawCavernDepth(ctx, level, width, colors) {
  const { top, light, accent } = colors;
  const tile = 260;
  for (let i = -1; i <= Math.ceil(width / tile) + 1; i++) {
    const x = i * tile;
    const tall = 88 + noise(i + 2) * 78;
    const y = 340 - tall;
    if (level === 0 || level === 4) {
      polygon(ctx, `${top}b0`, [[x - 60, 391], [x - 7, y + 45], [x + 14, y], [x + 33, y + 38], [x + 70, 390]]);
      polygon(ctx, `${accent}23`, [[x - 7, y + 45], [x + 14, y], [x + 33, y + 38], [x + 40, 321]]);
      for (const [n, lean] of [[0, -1], [1, 1], [2, 1]]) {
        const sx = x + 28 + n * 12;
        const sy = 268 + n * 13;
        line(ctx, `${accent}36`, 1.3, [[sx - 8, 350], [sx, sy + 17], [sx + lean * 15, sy + 1]]);
        glow(ctx, `${light}61`, sx + lean * 15, sy + 1, 17);
        polygon(ctx, `${light}b8`, [[sx + lean * 15, sy - 3], [sx + lean * 20, sy + 1], [sx + lean * 14, sy + 7]]);
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(x, 363);
      ctx.lineTo(x, y + 38);
      ctx.quadraticCurveTo(x + 54, y - 59, x + 108, y + 38);
      ctx.lineTo(x + 108, 363);
      ctx.lineWidth = 12;
      ctx.strokeStyle = `${top}8f`;
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `${accent}33`;
      ctx.stroke();
      const cy = y + 29;
      glow(ctx, `${light}51`, x + 53, cy, 30);
      line(ctx, `${accent}5c`, 1, [[x + 53, y - 8], [x + 53, cy]]);
      disc(ctx, `${light}b0`, x + 53, cy, level === 2 ? 2 : 3.5);
    }
  }
  const fade = ctx.createLinearGradient(0, 321, 0, 400);
  fade.addColorStop(0, "#00000000");
  fade.addColorStop(1, `${top}ee`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 321, width, 79);
}

function drawLandmarks(ctx, width, run, colors) {
  const { level, world } = run;
  const { top, light, horizon } = colors;
  const ridge = world.palette[4];
  for (let x = 155; x < width + 240; x += 545) {
    ctx.save();
    ctx.translate(x, 0);
    glow(ctx, `${light}37`, 0, 161, 156);
    if (level === 0) {
      for (const [dx, y, w, bend] of [[-71, 139, 29, -15], [-20, 111, 41, -20], [36, 153, 29, 29], [79, 206, 16, 22]]) {
        polygon(ctx, `${top}91`, [[dx - w, 371], [dx - w, y + w], [dx + bend, y], [dx + w, y + w], [dx + w + 31, 371]]);
        polygon(ctx, `${ridge}61`, [[dx + bend, y], [dx + w, y + w], [dx + w + 31, 371], [dx + 4, 371]]);
        line(ctx, `${light}48`, 1, [[dx - w, y + w], [dx + bend, y], [dx + 4, 371]]);
      }
    } else if (level === 1) {
      const rail = [[-149, 122], [-122, 100], [101, 100], [145, 126]];
      line(ctx, `${top}d9`, 14, rail);
      line(ctx, `${light}66`, 1, rail);
      line(ctx, `${top}a9`, 10, [[-120, 105], [-120, 322], [-175, 377]]);
      line(ctx, `${top}a9`, 10, [[104, 105], [104, 322], [160, 377]]);
      for (let n = -109; n < 101; n += 23) line(ctx, `${light}44`, 2, [[n, 102], [n + 15, 126]]);
      line(ctx, `${top}ab`, 5, [[-135, 129], [145, 129]]);
    } else if (level === 2) {
      ctx.fillStyle = `${top}8f`;
      for (const n of [-95, 0, 95]) {
        ctx.beginPath();
        ctx.moveTo(n - 39, 362);
        ctx.lineTo(n - 39, 202);
        ctx.quadraticCurveTo(n - 38, 151, n, n ? 112 : 80);
        ctx.quadraticCurveTo(n + 38, 151, n + 39, 202);
        ctx.lineTo(n + 39, 362);
        ctx.fill();
        ctx.strokeStyle = `${light}3e`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = `${ridge}41`;
        ctx.fillRect(n - 7, 181, 14, 116);
        ctx.fillStyle = `${top}8f`;
      }
      line(ctx, `${light}75`, 2, [[-139, 220], [139, 220]]);
    } else if (level === 3) {
      polygon(ctx, `${top}a8`, [[-112, 359], [-111, 231], [-65, 187], [74, 187], [117, 240], [117, 359]]);
      ellipse(ctx, `${top}b8`, 5, 198, 77, 68);
      ellipse(ctx, `${ridge}64`, 5, 198, 51, 45);
      ellipse(ctx, `${top}ef`, 5, 198, 46, 41);
      for (let n = -27; n < 40; n += 13) {
        glow(ctx, `${light}5e`, n, 204, 20);
        line(ctx, `${light}9a`, 2, [[n, 179], [n, 218]]);
      }
      line(ctx, `${top}cc`, 16, [[-93, 234], [-93, 133], [-79, 112], [-47, 112]]);
      line(ctx, `${light}4d`, 2, [[-101, 185], [-101, 130], [-80, 105], [-47, 105]]);
      line(ctx, `${top}cc`, 15, [[88, 234], [88, 119]]);
      line(ctx, `${ridge}92`, 4, [[72, 119], [103, 119]]);
    } else {
      polygon(ctx, `${top}a8`, [[-98, 374], [-53, 239], [-48, 159], [0, 104], [48, 159], [53, 239], [98, 374]]);
      polygon(ctx, `${ridge}46`, [[0, 104], [48, 159], [53, 239], [98, 374], [25, 352]]);
      line(ctx, `${light}7e`, 1.5, [[-53, 239], [-48, 159], [0, 104], [48, 159], [53, 239]]);
      line(ctx, `${light}74`, 2, [[0, 104], [0, 63]]);
      glow(ctx, `${light}72`, 0, 65, 36);
      disc(ctx, `${light}b0`, 0, 65, 3);
      for (let row = 0; row < 4; row++) line(ctx, `${horizon}96`, 2, [[-30, 166 + row * 27], [31, 166 + row * 27]]);
    }
    ctx.restore();
  }
}

function drawRidges(ctx, width, { horizon, light, top }, level) {
  const peaks = [];
  for (let i = -2; i <= width / 64 + 3; i++) {
    peaks.push([i * 64, 178 + noise(i + level * 121) * 82]);
    peaks.push([i * 64 + 29, 217 + noise(i + level * 121 + 4) * 66]);
  }
  polygon(ctx, `${horizon}73`, [[-150, 400], ...peaks, [width + 150, 400]]);
  line(ctx, `${light}35`, 1, peaks);
  for (let i = -1; i < width / 130 + 2; i++) {
    const x = i * 130 + noise(i + 123) * 55;
    const y = 190 + noise(i + 103 + level * 57) * 101;
    polygon(ctx, `${top}34`, [[x - 61, 370], [x - 23, y + 19], [x, y - 17], [x + 24, y + 24], [x + 63, 374]]);
    line(ctx, `${light}20`, 1, [[x, y - 17], [x - 16, y + 31], [x - 23, 343]]);
  }
}

let cachedWorld, cachedLayers, cachedSky, cachedTunnel;

function buildScenery(run, colors) {
  const { level, world, bonus } = run;
  const width = world.width;
  const { top, middle, light, horizon } = colors;
  cachedWorld = world;
  cachedTunnel = null;
  cachedSky = bake(2, VIEW_HEIGHT, (ctx) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_HEIGHT);
    gradient.addColorStop(0, bonus ? world.palette[0] : top);
    gradient.addColorStop(0.56, bonus ? world.palette[1] : middle);
    gradient.addColorStop(1, horizon);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 2, VIEW_HEIGHT);
  });
  cachedLayers = [
    [0.11, bake(width, VIEW_HEIGHT, (ctx) => {
      for (let x = 180; x < width + 300; x += 630) {
        glow(ctx, `${light}a2`, x, level === 2 ? 44 : 141, 197);
        for (let i = 0; i < 4; i++) {
          const start = x + i * 36 - 55;
          polygon(ctx, `${light}15`, [[start, 0], [start + 18, 0], [start + 156 - i * 42, 338], [start + 98 - i * 41, 338]]);
        }
      }
      drawRidges(ctx, width, colors, level);
    })],
    [0.28, bake(width, VIEW_HEIGHT, (ctx) => {
      drawLandmarks(ctx, width, run, colors);
      for (let i = -1; i <= width / 224 + 1; i++) {
        ctx.save();
        ctx.globalAlpha = 0.3;
        scenery[level](ctx, i * 224 + 75, 185 + noise(i + 17 * level) * 44, world.palette[4], world.palette[0], i);
        ctx.restore();
      }
      const haze = ctx.createLinearGradient(0, 222, 0, 400);
      haze.addColorStop(0, "#00000000");
      haze.addColorStop(0.5, `${horizon}2d`);
      haze.addColorStop(1, `${top}bd`);
      ctx.fillStyle = haze;
      ctx.fillRect(0, 222, width, 178);
    })],
    [0.52, bake(width, VIEW_HEIGHT, (ctx) => {
      drawCavernDepth(ctx, level, width, colors);
      drawCaveRoof(ctx, width, colors, level);
    })],
  ];
}

function drawWeather(ctx, level, camera, width, { light, top }, time, motion) {
  const offset = camera * 0.37;
  const start = Math.floor((offset - 80) / 48);
  const end = Math.ceil((offset + width + 80) / 48);
  for (let i = start; i <= end; i++) {
    const seed = noise(i + level * 289);
    const phase = time * (0.45 + seed * 0.38) + i * 1.83;
    const x = i * 48 - offset + seed * 24 + Math.sin(phase) * 16;
    const drift = (seed + time * (level === 3 ? 0.12 : 0.07)) % 1;
    const y = level === 2 || level === 3 ? 322 - drift * 229 : 112 + seed * 192 + Math.cos(phase) * 9;
    ctx.globalAlpha = (level === 2 || level === 3 ? Math.sin(drift * Math.PI) : 0.7 + Math.sin(phase) * 0.22) *
      (motion ? 0.62 : 0.37);
    if (level === 2) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6 + seed * 4, 0, Math.PI * 2);
      ctx.strokeStyle = light;
      ctx.lineWidth = 0.8;
      ctx.stroke();
      disc(ctx, light, x - 1, y - 1, 0.8);
    } else if (level === 3) {
      line(ctx, light, 0.9, [[x - 2, y + 5 + seed * 6], [x, y]]);
      disc(ctx, light, x, y, 1 + seed);
    } else if (level === 4) {
      line(ctx, light, 0.8, [[x - 3, y], [x + 3, y]]);
      line(ctx, light, 0.8, [[x, y - 2], [x, y + 2]]);
    } else {
      disc(ctx, light, x, y, 0.65 + seed * 1.5);
      if (level === 0 && i % 3 === 0) ellipse(ctx, `${light}46`, x, y, 5, 2, phase);
    }
  }
  ctx.globalAlpha = 1;
  for (let i = Math.floor((camera * 0.28 - 400) / 545); i <= (camera * 0.28 + width + 120) / 545; i++) {
    const x = 155 + i * 545 - camera * 0.28;
    if (level === 1) {
      const travel = Math.sin(time * 0.49 + i * 1.42) * 87;
      const cabin = x + travel;
      line(ctx, `${top}b8`, 2, [[cabin, 130], [cabin - 3, 170], [cabin + 3, 170], [cabin, 130]]);
      polygon(ctx, `${top}dc`, [[cabin - 23, 171], [cabin + 21, 171], [cabin + 17, 192], [cabin - 19, 192]]);
      line(ctx, `${light}8e`, 2, [[cabin - 16, 177], [cabin + 15, 177]]);
    } else if (level === 3 && motion) {
      for (let n = 0; n < 3; n++) {
        const rise = (time * 0.24 + n / 3 + noise(i)) % 1;
        ellipse(ctx, `${top}39`, x + 88 + rise * 52, 116 - rise * 65, 8 + rise * 17, 4 + rise * 7, -0.15);
      }
    } else if (level === 4 && motion) {
      const progress = (time * 0.43 + i * 0.19 + 1) % 1;
      ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.38;
      ctx.beginPath();
      ctx.ellipse(x, 65, 6 + progress * 112, 3 + progress * 25, 0, 0, Math.PI * 2);
      ctx.strokeStyle = light;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

export function drawScenery(ctx, run, camera, width, fx) {
  const { level, world } = run;
  const colors = atmosphere[level];
  if (cachedWorld !== world) buildScenery(run, colors);
  ctx.drawImage(cachedSky, 0, 0, width, VIEW_HEIGHT);
  for (const [depth, layer] of cachedLayers) ctx.drawImage(layer, -Math.round(camera * (fx.motion ? depth : 0.28)), 0);
  drawWeather(ctx, level, camera, width, colors, fx.motion ? fx.clock : 0, fx.motion);
}

export function drawForeground(ctx, run, camera, width, fx) {
  const { level, world } = run;
  const [ink, , accent] = world.palette;
  const offset = camera * (fx.motion ? 1.17 : 1);
  for (let i = Math.floor(offset / 126) - 1; i <= (width + offset) / 126 + 1; i++) {
    const x = i * 126 - offset;
    const y = 390 - noise(i + level * 9) * 11;
    if (level === 0 || level === 4) {
      const lean = fx.motion ? Math.sin(fx.clock * 1.1 + i) * 4 : 0;
      polygon(ctx, "#090f20", [[x - 31, 400], [x - 10, y + 2], [x + lean, y - 9], [x + 12, y + 7], [x + 38, 400]]);
      line(ctx, `${accent}37`, 1, [[x - 10, y + 2], [x + lean, y - 9], [x + 1, 400]]);
    } else {
      ctx.fillStyle = "#101321";
      ctx.fillRect(x, y, 20, 400 - y);
      ctx.fillStyle = ink;
      ctx.fillRect(x + 2, y + 2, 16, 2);
      line(ctx, `${accent}4a`, 1, [[x + 4, y + 2], [x + 16, y + 2]]);
    }
  }
}

export function drawUnderground(ctx, run, width, fx) {
  const { world } = run;
  if (!cachedTunnel || cachedTunnel.width !== Math.ceil(width) || cachedWorld !== world) {
    if (cachedWorld !== world) buildScenery(run, atmosphere[run.level]);
    cachedTunnel = bake(Math.ceil(width), VIEW_HEIGHT, (cave) => {
      cave.fillStyle = "#101728";
      cave.fillRect(0, 0, width + 1, VIEW_HEIGHT);
      glow(cave, `${world.palette[4]}88`, width * 0.5, 128, Math.max(185, width * 0.45));
      cave.strokeStyle = `${world.palette[4]}42`;
      cave.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const x = width * 0.5;
        const w = 44 + i * 38;
        cave.beginPath();
        cave.moveTo(x - w, 400);
        cave.lineTo(x - w, 155 - i * 13);
        cave.quadraticCurveTo(x, -49 + i * 3, x + w, 155 - i * 13);
        cave.lineTo(x + w, 400);
        cave.stroke();
      }
      for (const mirror of [false, true]) {
        cave.save();
        if (mirror) { cave.translate(width, 0); cave.scale(-1, 1); }
        polygon(cave, "#20263d", [[0, 0], [81, 0], [131, 48], [89, 165], [133, 267], [104, 400], [0, 400]]);
        for (let i = 0; i < 5; i++) {
          const x = 24 + i * 13;
          const y = 106 + i * 57;
          glow(cave, `${world.palette[2]}70`, x, y, 38);
          polygon(cave, world.palette[4], [[x - 8, y + 12], [x - 3, y - 5], [x + 6, y - 17], [x + 10, y + 2], [x + 3, y + 16]]);
          polygon(cave, `${world.palette[2]}b0`, [[x - 3, y - 5], [x + 6, y - 17], [x + 2, y + 10]]);
        }
        cave.restore();
      }
    });
  }
  ctx.drawImage(cachedTunnel, 0, 0);
  if (fx.motion) {
    for (let i = 0; i < 12; i++) {
      const drift = (noise(i + 62) + fx.clock * 0.06) % 1;
      ctx.globalAlpha = Math.sin(Math.PI * drift) * 0.6;
      disc(ctx, world.palette[2], 14 + noise(i) * (width - 28) + Math.sin(fx.clock + i) * 7, 390 - drift * 335, 1 + noise(i + 72));
    }
    ctx.globalAlpha = 1;
  }
}
