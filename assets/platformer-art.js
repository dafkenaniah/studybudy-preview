import { CRYSTAL, CRYSTALS_PER_LEVEL, PLAYER, VIEW_HEIGHT } from "./platformer-engine.js";
import { beamState, PRISM_FIELD_TOP, prismKeeperState } from "./platformer-worlds.js";

import { bake, disc, drawForeground, drawScenery, drawUnderground, glow, line, noise, polygon } from "./platformer-scenery.js";
import { drawPilot } from "./platformer-pilot.js";
export { drawPilot } from "./platformer-pilot.js";

function tag(ctx, text, x, y, color, size = 11, left = -Infinity, right = Infinity) {
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width + 18;
  const height = size + 11;
  x = Math.max(left + width / 2, Math.min(right - width / 2, x));
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, 5);
  ctx.fillStyle = "#111a2a";
  ctx.fill();
  ctx.strokeStyle = `${color}70`;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawHatch(ctx, run, fx) {
  const { x, name } = run.world.tunnel;
  const used = Boolean(run.tunnelAnswer);
  const near = run.phase === "route" && run.nearTunnel;
  const bright = used ? "#68838d" : "#ffe4a6";
  ctx.save();
  ctx.translate(x, 342);
  if (!used) glow(ctx, "#ffe5a56e", 0, -4, near ? 55 : 39);
  ctx.beginPath();
  ctx.moveTo(-28, 1);
  ctx.lineTo(-28, -20);
  ctx.quadraticCurveTo(0, -70, 28, -20);
  ctx.lineTo(28, 1);
  ctx.fillStyle = "#142135";
  ctx.fill();
  ctx.strokeStyle = `${bright}b0`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#080f1d";
  ctx.fillRect(-17, -7, 34, run.phase === "drop" ? 66 : 24);
  for (const side of [-1, 1]) {
    ctx.fillStyle = bright;
    ctx.fillRect(side * 22 - 4, -2, 8, 4);
    disc(ctx, bright, side * 21, -17, 2.3);
    line(ctx, `${bright}63`, 1, [[side * 16, 2], [side * 16, 17]]);
  }
  if (!used) {
    const pulse = fx.motion ? Math.sin(fx.clock * 4.4) * 2 : 0;
    polygon(ctx, bright, [[-6, -24 + pulse], [0, -18 + pulse], [6, -24 + pulse], [6, -20 + pulse], [0, -14 + pulse], [-6, -20 + pulse]]);
    if (near) tag(ctx, `↓  ${name}`, 0, -56, bright);
  }
  ctx.restore();
}

let terrainWorld, terrainLayer;

function drawPlatforms(ctx, { world, level }) {
  if (terrainWorld !== world) {
    terrainWorld = world;
    terrainLayer = bake(world.width, VIEW_HEIGHT, (surface) => {
      const [ink, , accent, stone, ridge] = world.palette;
      for (const [x, y, w] of world.platforms) {
        const floor = y === 342;
        const depth = floor ? 63 : 22;
        const face = surface.createLinearGradient(0, y, 0, y + depth);
        face.addColorStop(0, stone);
        face.addColorStop(1, "#0b1526");
        polygon(surface, face, [[x, y], [x + w, y], [x + w, y + depth - 7], [x + w - 8, y + depth], [x + 8, y + depth], [x, y + depth - 7]]);
        surface.save();
        surface.clip();
        surface.fillStyle = ridge;
        surface.fillRect(x, y, w, 4);
        surface.fillStyle = `${accent}b5`;
        surface.fillRect(x, y, w, 1.5);
        line(surface, `${ink}d0`, 2, [[x, y + 7], [x + w, y + 7]]);
        for (let mark = 10; mark < w; mark += level === 1 ? 29 : 39) {
          const px = x + mark;
          const length = 11 + noise(px + level * 130) * (floor ? 45 : 7);
          if (level === 0 || level === 4) {
            const lean = level === 0 ? 10 : -10;
            polygon(surface, `${ridge}55`, [[px - 7, y + 4], [px + 10, y + 4], [px + lean, y + length], [px - 6, y + length * 0.8]]);
            line(surface, `${accent}46`, 1, [[px + 6, y + 3], [px + lean, y + length]]);
          } else {
            const bottom = y + (floor ? 35 : 17);
            line(surface, `${ridge}67`, 1, [[px - 5, y + 8], [px + 2, bottom], [px + 22, bottom], [px + 27, y + 8]]);
            if (level === 3) line(surface, `${accent}64`, 1, [[px + 1, y + 11], [px + 18, y + 11]]);
            else disc(surface, `${accent}75`, px + 12, y + 12, 1.6);
          }
        }
        surface.restore();
        if (floor) for (const edge of [x, x + w]) {
          line(surface, `${accent}95`, 1.5, [[edge, y + 1], [edge, y + 16]]);
        }
      }
    });
  }
  ctx.drawImage(terrainLayer, 0, 0);
}

function drawZones(ctx, run, camera, width, fx) {
  const accent = run.world.palette[2];
  for (const zone of run.world.zones) {
    const { x, w, type } = zone;
    if (x + w < camera - 12 || x > camera + width + 12) continue;
    if (type === "belt") {
      const sign = Math.sign(zone.force);
      const travel = fx.motion ? (fx.clock * 44) % 22 : 8;
      ctx.fillStyle = "#101827";
      ctx.fillRect(x, 338, w, 11);
      for (let mark = 8 + travel; mark < w - 7; mark += 22) {
        const px = sign > 0 ? x + mark : x + w - mark;
        line(ctx, accent, 1.7, [[px - 4 * sign, 339], [px + 3 * sign, 343], [px - 4 * sign, 347]]);
      }
    } else if (type === "lift") {
      const current = ctx.createLinearGradient(0, 124, 0, 342);
      current.addColorStop(0, `${accent}00`);
      current.addColorStop(1, `${accent}40`);
      ctx.fillStyle = current;
      ctx.fillRect(x, 124, w, 218);
      for (let mark = 12; mark < w; mark += 21) {
        const phase = ((fx.motion ? fx.clock * 72 : 0) + mark * 13) % 195;
        const y = 338 - phase;
        const bend = Math.sin(mark + phase / 30) * 5;
        line(ctx, `${accent}6a`, 1.2, [[x + mark, y + 15], [x + mark + bend, y], [x + mark + bend, y - 13]]);
        if (mark % 2 === 0) polygon(ctx, `${accent}ce`, [[x + mark + bend - 4, y], [x + mark + bend, y - 8], [x + mark + bend + 4, y]]);
      }
    } else {
      const state = beamState(run.time, zone.offset);
      const color = state === "live" ? "#ff9788" : state === "warning" ? "#ffe19b" : accent;
      ctx.fillStyle = `${color}${state === "live" ? "74" : state === "warning" ? "38" : "13"}`;
      ctx.fillRect(x, 118, w, 224);
      if (state === "live") {
        ctx.fillStyle = "#fff1db";
        ctx.fillRect(x + w / 2 - 1.5, 118, 3, 224);
        line(ctx, "#ffb1a8", 1.3, [[x, 118], [x, 342]]);
        line(ctx, "#ffb1a8", 1.3, [[x + w, 118], [x + w, 342]]);
      } else if (state === "warning") {
        ctx.save();
        ctx.setLineDash([4, 6]);
        line(ctx, color, 1.5, [[x + w / 2, 118], [x + w / 2, 342]]);
        ctx.restore();
      }
      for (const y of [111, 339]) {
        ctx.fillStyle = "#172137";
        ctx.fillRect(x - 6, y, w + 12, 9);
        ctx.fillStyle = color;
        ctx.fillRect(x - 2, y + 3, w + 4, 3);
      }
      if (state === "warning") tag(ctx, "!", x + w / 2, 96, color);
    }
  }
}

function drawLiquid(ctx, { level }, camera, width, fx) {
  if (level !== 2 && level !== 3) return;
  const water = level === 2;
  const phase = fx.motion ? fx.clock * (water ? 2.1 : 1.25) : 0;
  const fade = ctx.createLinearGradient(0, 366, 0, 400);
  fade.addColorStop(0, water ? "#56b9e191" : "#f49757c4");
  fade.addColorStop(1, water ? "#14334dda" : "#903247a6");
  const edge = [];
  const start = Math.floor(camera / 15) * 15;
  for (let x = start; x <= camera + width + 30; x += 15)
    edge.push([x, 372 + Math.sin(x / 31 - phase) * 3.4 + Math.sin(x / 82 + phase * 0.7) * 2]);
  polygon(ctx, fade, [[start, 400], ...edge, [camera + width + 30, 400]]);
  line(ctx, water ? "#8cdef198" : "#ffcb82a0", 1.3, edge);
}

function drawCrystals(ctx, run, camera, width, fx) {
  const { world } = run;
  const [, , accent, stone, ridge] = world.palette;
  const nearby = run.phase === "route" ? run.nearCrystal : -1;
  for (const [i, [x, y]] of world.crystals.entries()) {
    if (x < camera - 70 || x > camera + width + 70) continue;
    const answer = run.spentCrystal(i);
    const near = nearby === i;
    const color = answer ? answer.correct ? "#9fe8c5" : "#ffbd9f" : near ? "#fff5ba" : accent;
    const { rx, ry } = CRYSTAL;
    ctx.save();
    ctx.translate(x, y);
    if (!answer) {
      const phase = fx.motion ? fx.clock * 1.3 + i * 1.4 : i * 1.4;
      glow(ctx, `${color}${near ? "a8" : "67"}`, 0, 0, near ? 53 : 39);
      ctx.strokeStyle = `${color}${near ? "b9" : "64"}`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 1, 29, 15, -0.32, 0, Math.PI * 2);
      ctx.stroke();
      const orbitX = Math.cos(phase) * 28;
      const orbitY = Math.sin(phase) * 15 - orbitX * 0.24;
      polygon(ctx, color, [[orbitX - 2, orbitY], [orbitX, orbitY - 4], [orbitX + 2, orbitY], [orbitX, orbitY + 4]]);
    }
    polygon(ctx, answer ? stone : color, [[0, -ry], [rx, 0], [0, ry], [-rx, 0]]);
    ctx.strokeStyle = answer ? `${color}c0` : "#faffed";
    ctx.lineWidth = near ? 2 : 1.2;
    ctx.stroke();
    polygon(ctx, answer ? `${ridge}80` : "#ffffff8c", [[0, -ry], [8, 0], [0, ry], [-7, 0]]);
    if (!answer) {
      polygon(ctx, "#ffffffad", [[0, -ry], [-7, 0], [-rx, 0]]);
      polygon(ctx, `${ridge}90`, [[8, 0], [rx, 0], [0, ry]]);
    }
    disc(ctx, "#122236", 0, 0, 11);
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(answer ? (answer.correct ? "✓" : "×") : `${i + 1}`, 0, 0);
    ctx.restore();
  }
}

function drawGate(ctx, run, camera, width, fx) {
  const { world, answers } = run;
  const x = world.arena;
  if (x < camera - 160 || x > camera + width + 160) return;
  const remaining = CRYSTALS_PER_LEVEL - answers.length;
  const accent = remaining ? "#ffd29a" : "#acffd3";
  const [ink, , , stone, ridge] = world.palette;
  for (const [post, y] of [[x, 170], [world.width - 42, 182]]) {
    polygon(ctx, ink, [[post - 13, 342], [post - 8, y], [post, y - 10], [post + 8, y], [post + 13, 342]]);
    line(ctx, ridge, 2, [[post - 8, 342], [post - 3, y + 16], [post, y + 10], [post + 3, y + 16], [post + 8, 342]]);
    ctx.fillStyle = stone;
    ctx.fillRect(post - 7, y + 13, 14, 34);
    for (let n = 0; n < CRYSTALS_PER_LEVEL; n++) disc(ctx, n < answers.length ? "#b5ffe1" : `${accent}8e`, post, y + 21 + n * 8, 2.6);
  }
  if (remaining) {
    const phase = fx.motion ? fx.clock * 26 % 16 : 0;
    ctx.fillStyle = `${accent}2b`;
    ctx.fillRect(x - 7, 212, 14, 130);
    for (let y = 217 + phase; y < 338; y += 16) line(ctx, `${accent}bb`, 1.2, [[x - 6, y + 4], [x + 6, y - 4]]);
    if (run.phase === "route" && Math.abs(run.player.x - x) < 175)
      tag(ctx, `${remaining} ${remaining === 1 ? "crystal" : "crystals"} to open`, x - 69, 159, accent);
  }
}

function drawPrismRelay(ctx, { x, y, alive }, { start, w }, run, camera, width, fx) {
  const active = "#ffba88";
  const idle = "#a9f5cc";
  const color = alive ? active : idle;
  const left = start, right = start + w;
  ctx.save();
  if (alive) {
    ctx.fillStyle = "#ff94664d";
    ctx.fillRect(left, PRISM_FIELD_TOP, w, 342 - PRISM_FIELD_TOP);
    const shift = fx.motion ? (fx.clock * 27) % 13 : 5;
    for (let offset = shift; offset < w - 1; offset += 13) {
      const notch = left + offset;
      line(ctx, "#ffd3a8a8", 1.2, [[notch, 341], [Math.min(right, notch + 9), PRISM_FIELD_TOP]]);
    }
    line(ctx, active, 1.8, [[left, 342], [left, PRISM_FIELD_TOP], [right, PRISM_FIELD_TOP], [right, 342]]);
  } else {
    ctx.save();
    ctx.setLineDash([4, 5]);
    line(ctx, "#a9f5cc73", 1.4, [[left, 341], [right, 341]]);
    ctx.restore();
  }
  ctx.fillStyle = "#183643";
  ctx.fillRect(x - 13, y + 11, 26, 14);
  line(ctx, "#65a9a1", 1.6, [[x - 13, y + 19], [x - 13, y + 11], [x + 13, y + 11], [x + 13, y + 19]]);
  if (alive) glow(ctx, "#ff97646b", x, y, 24);
  polygon(ctx, "#142232", [[x - 16, y], [x - 9, y - 13], [x + 9, y - 13], [x + 16, y], [x + 9, y + 13], [x - 9, y + 13]]);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (alive) {
    polygon(ctx, active, [[x, y - 8], [x + 7, y], [x, y + 8], [x - 7, y]]);
    disc(ctx, "#fff3cc", x, y, 2.2);
  } else {
    line(ctx, idle, 2, [[x - 5, y], [x - 1, y + 4], [x + 6, y - 4]]);
  }
  if (run.phase === "route" && Math.abs(run.player.x - x) < 155) {
    tag(ctx, alive ? "Fire at relay" : "Field off", x, y - 41, color,
      width > 900 ? 17 : 13, camera + 8, camera + width - 8);
  }
  ctx.restore();
}

function drawPrismArena(ctx, run, state, camera, width) {
  if (!state || run.phase !== "boss") return;
  const { phase, high, shotY } = state;
  const color = phase === "open" ? "#b9fff1" : phase === "guarded" ? "#dbd5fc" : high ? "#e4c7ff" : "#ffd09b";
  const label = phase === "guarded" ? "Shielded"
    : phase === "warning" ? high ? "High volley · stay low" : "Low volley · jump"
    : high ? "Core low · fire" : "Core high · jump + fire";
  ctx.save();
  if (phase === "warning") {
    ctx.setLineDash([7, 8]);
    line(ctx, `${color}b0`, 1.35, [[Math.max(run.world.arena, camera - 15), shotY], [Math.min(run.boss.x - 37, camera + width + 15), shotY]]);
    ctx.setLineDash([]);
  }
  tag(ctx, label, camera + width / 2, 167, color, width > 900 ? 19 : 15, camera + 8, camera + width - 8);
  ctx.restore();
}

function drawBoss(ctx, boss, level, palette, fx, prism) {
  const { x, y } = boss;
  const [, , accent, stone, ridge] = palette;
  const age = fx.motion ? boss.age : 0;
  const charging = prism ? prism.phase === "warning" : boss.wait <= 0.42;
  const guarded = prism && prism.phase !== "open";
  const volley = fx.motion ? fx.recent("volley", 0.18) : 0;
  const hit = fx.hit(boss);
  const core = charging ? "#ffb98e" : "#fef3cf";
  const halo = charging ? "#ff9b71" : accent;
  ctx.save();
  ctx.translate(x, y);
  glow(ctx, `${halo}${charging ? "9c" : "65"}`, 0, 0, 69);
  ctx.beginPath();
  ctx.ellipse(0, 0, 49 + volley * 7, 53 + volley * 4, Math.sin(age * 0.8) * 0.3, 0, Math.PI * 2);
  ctx.strokeStyle = `${halo}${charging ? "ce" : "62"}`;
  ctx.lineWidth = charging ? 2.4 : 1;
  ctx.stroke();
  ctx.rotate(volley * 0.06);
  if (level === 0) {
    if (guarded) {
      polygon(ctx, "#c2a9ff26", [[0, -54], [43, -36], [52, 8], [30, 44], [-30, 44], [-52, 8], [-43, -36]]);
      ctx.strokeStyle = charging ? "#ffd0a3" : "#d5bcff";
      ctx.lineWidth = 2.2;
      ctx.stroke();
      line(ctx, "#f4e6ff86", 1.4, [[-44, -34], [-27, -26], [-42, 8], [-26, 30]]);
    }
    polygon(ctx, accent, [
      [0, -43],
      [39, -7],
      [24, 33],
      [-24, 33],
      [-39, -7],
    ]);
    polygon(ctx, ridge, [
      [0, -43],
      [7, 17],
      [24, 33],
      [39, -7],
    ]);
    polygon(ctx, `${accent}b0`, [[-24, 32], [-15, 1], [0, -43], [-9, 10], [7, 17]]);
    line(ctx, "#fff5cb99", 1.5, [[-39, -7], [0, -43], [39, -7]]);
    for (const side of [-1, 1]) {
      const drift = Math.sin(age * 2.8 + side) * 3;
      polygon(ctx, stone, [[side * 31, -16 + drift], [side * 46, -7 + drift], [side * 42, 11 + drift], [side * 33, 4 + drift]]);
    }
  } else if (level === 1) {
    ctx.fillStyle = ridge;
    ctx.fillRect(-39, -38, 78, 69);
    disc(ctx, stone, -26, 31, 12);
    disc(ctx, stone, 26, 31, 12);
    ctx.fillStyle = accent;
    ctx.fillRect(-47, -14, 17, 25);
    ctx.fillStyle = stone;
    for (let i = -1; i <= 1; i++) ctx.fillRect(i * 15 - 3, -30, 6, 9);
    line(ctx, "#ffe5a283", 2, [[-38, -37], [38, -37], [38, -18]]);
    for (const side of [-1, 1]) {
      const turn = age * 4.2 + side * 2;
      const cx = side * 26;
      disc(ctx, "#192131", cx, 31, 8);
      line(ctx, accent, 1.5, [[cx + 5 * Math.cos(turn), 31 + 5 * Math.sin(turn)], [cx - 5 * Math.cos(turn), 31 - 5 * Math.sin(turn)]]);
    }
    ctx.fillStyle = core;
    ctx.fillRect(-44, -8, 9, 3);
    ctx.fillRect(-44, 3, 9, 3);
  } else if (level === 2) {
    disc(ctx, ridge, 0, 0, 41);
    disc(ctx, accent, 0, 0, 30);
    disc(ctx, stone, 0, 0, 22);
    for (let n = 0; n < 3; n++) {
      const orbit = age * 0.9 + n * Math.PI * 2 / 3;
      disc(ctx, accent, Math.cos(orbit) * 34, Math.sin(orbit) * 34, 4.5);
    }
    ctx.beginPath();
    ctx.arc(0, 0, 37, -2.7, -0.6);
    ctx.strokeStyle = "#e5faffbd";
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (level === 3) {
    polygon(ctx, ridge, [
      [-37, 22],
      [-29, -19],
      [0, -42],
      [29, -19],
      [37, 22],
      [0, 39],
    ]);
    polygon(ctx, accent, [
      [-27, 30],
      [-15, 46 + Math.sin(age * 9) * 4],
      [0, 34],
      [16, 46 + Math.sin(age * 9 + 2) * 3],
      [27, 30],
    ]);
    line(ctx, "#fff1c5b9", 2, [[-29, -19], [0, -42], [29, -19]]);
    for (const side of [-1, 1]) {
      line(ctx, stone, 3, [[side * 24, -12], [side * 26, 22], [side * 16, 27]]);
      line(ctx, core, 1.8, [[side * 21, -6], [side * 22, 15]]);
    }
  } else {
    ctx.save();
    ctx.rotate(age * 0.8);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      polygon(ctx, ridge, [
        [13, -8],
        [49, 0],
        [13, 8],
        [6, 0],
      ]);
      line(ctx, `${accent}bf`, 1.1, [[13, -8], [49, 0], [16, 5]]);
    }
    ctx.restore();
    disc(ctx, accent, 0, 0, 22);
  }
  if (prism) {
    if (guarded) {
      disc(ctx, "#15243a", 0, 2, 13);
      line(ctx, "#dcc9ff", 2.6, [[-5, -3], [5, 7]]);
      line(ctx, "#dcc9ff", 2.6, [[5, -3], [-5, 7]]);
    } else {
      // Keep the target aligned to the height the engine accepts after the volley.
      ctx.rotate(-volley * 0.06);
      const center = prism.coreY - y;
      glow(ctx, "#aaffdc87", 0, center, 28);
      disc(ctx, "#142c38", 0, center, 14);
      polygon(ctx, "#adffcf", [[0, center - 11], [10, center], [0, center + 11], [-10, center]]);
      disc(ctx, "#fff9dc", 0, center, 4.8);
    }
  } else {
    disc(ctx, "#12192b", 0, 0, 14);
    disc(ctx, halo, 0, 0, charging ? 10 : 7.5);
    disc(ctx, core, 0, 0, 4.5);
  }
  if (hit) {
    ctx.globalAlpha = hit * 0.56;
    ctx.strokeStyle = "#fff5da";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, prism && !guarded ? prism.coreY - y : 0, 23, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEnemy(ctx, enemy, level, fx) {
  const { x, y, hull, index } = enemy;
  const ink = "#222338";
  const body = ["#ff926e", "#ffc478", "#8fdcff", "#ff855a", "#e8aaff"][level];
  const time = fx.motion ? fx.clock : 0;
  const hit = fx.hit(enemy);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(fx.motion ? Math.sin(time * 4.2 + index) * 0.08 : 0);
  ctx.strokeStyle = "#fff4d8";
  ctx.lineWidth = 1.5;
  if (level < 2) {
    const shape = level === 0 ? [[-16,7],[-12,-11],[0,-17],[13,-11],[16,7]] :
      [[-16,9],[-16,-13],[15,-13],[15,9]];
    polygon(ctx, body, shape);
    ctx.stroke();
    disc(ctx, ink, -8, 10, 5);
    disc(ctx, ink, 8, 10, 5);
    for (const side of [-1, 1])
      disc(ctx, body, side * 8 + Math.cos(time * 13) * 1.8, 10 + Math.sin(time * 13) * 1.8, 1.2);
  } else {
    const spread = level === 2 ? 21 : 18;
    const flap = fx.motion ? Math.sin(time * 10 + index) * 4 : 0;
    polygon(ctx, level === 3 ? "#bb5470" : `${body}c0`, [[-spread,-10 + flap],[-8,-2],[-12,8],[-spread + 2,5]]);
    polygon(ctx, level === 3 ? "#bb5470" : `${body}c0`, [[spread,-10 + flap],[8,-2],[12,8],[spread - 2,5]]);
    polygon(ctx, body, [[-13,-6],[-7,-9],[0,-14],[7,-9],[13,-6],[10,9],[0,14],[-10,9]]);
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.fillRect(-9, -7, 18, 9);
  ctx.fillStyle = "#fff8e0";
  ctx.fillRect(-5, -5, 3, 4);
  ctx.fillRect(2, -5, 3, 4);
  if (hit) {
    ctx.globalAlpha = hit * 0.64;
    disc(ctx, "#fffaf0", 0, 0, 13);
    ctx.globalAlpha = 1;
  }
  if (hull > 1) {
    for (let i = 0; i < hull; i++) {
      const x = (i - (hull - 1) / 2) * 6;
      polygon(ctx, "#fff2ad", [[x - 2, -21], [x, -24], [x + 2, -21], [x, -18]]);
    }
  }
  ctx.restore();
}

function drawProjectiles(ctx, run, camera, width) {
  const beam = run.character === "relay" ? "#ffcf77" : run.character === "kestrel" ? "#ffd0f7" : "#90f9df";
  for (const { x, y, vx } of run.shots) {
    if (x < camera - 26 || x > camera + width + 26) continue;
    const tail = x - Math.sign(vx) * 18;
    line(ctx, `${beam}63`, 5, [[tail, y], [x, y]]);
    line(ctx, beam, 2, [[(tail + x) / 2, y], [x, y]]);
    disc(ctx, "#fffdf0", x, y, 2.1);
  }
  for (const { x, y, vx, vy } of run.threats) {
    if (x < camera - 26 || x > camera + width + 26) continue;
    const length = Math.hypot(vx, vy) || 1;
    const sx = vx / length, sy = vy / length;
    const outer = run.boss?.prism && y < 290 ? "#e2c5ff"
      : ["#ffbc88", "#ffdb94", "#9bf3ff", "#ffa16c", "#eac1ff"][run.level];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(sy, sx));
    polygon(ctx, `${outer}68`, [[-23, 0], [-5, -5], [1, -4], [5, 0], [1, 4], [-5, 5]]);
    if (run.level === 2) {
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.strokeStyle = outer;
      ctx.lineWidth = 2;
      ctx.stroke();
      disc(ctx, "#fffbea", 1, -1.5, 2.3);
    } else {
      polygon(ctx, outer, [[-8, 0], [0, -6.5], [7, 0], [0, 6.5]]);
      polygon(ctx, "#fff9e5", [[-3.5, 0], [0, -3.5], [4, 0], [0, 3.5]]);
    }
    ctx.restore();
  }
}

function drawPlayer(ctx, run, fx) {
  const { player } = run;
  if (player.hull <= 0) return;
  const { x, y, grace } = player;
  const shield = Boolean(run.boosts.shield);
  const ward = fx.recent("shield", 0.27);
  const hurt = fx.recent("hurt", 0.28);
  if (run.phase !== "drop" && !player.landed) {
    const below = [...run.world.platforms, ...run.activeBridges].reduce((top, [left, height, w]) =>
      left < x && left + w > x && height >= y + PLAYER.h - 1 ? Math.min(top, height) : top, Infinity);
    const proximity = Math.max(0, 1 - (below - y - PLAYER.h) / 105);
    if (proximity) {
      ctx.beginPath();
      ctx.ellipse(x, below - 1, 9 + proximity * 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(4, 10, 21, ${0.49 * proximity})`;
      ctx.fill();
    }
  }
  ctx.save();
  ctx.translate(x, y);
  drawPilot(ctx, player, run.character, run.accessory, fx.motion ? fx.clock : 0, {
    motion: fx.motion, landing: fx.recent("land", 0.16), recoil: fx.recent("pulse", 0.12), hurt,
    drop: run.phase === "drop",
  });
  ctx.restore();
  if (shield || grace > 0) {
    ctx.save();
    ctx.globalAlpha = shield ? 0.73 + ward * 0.27 : 0.24 + Math.min(1, grace) * 0.51;
    ctx.strokeStyle = shield || ward ? "#94e9ff" : hurt ? "#ffb49e" : "#f2f4ff";
    ctx.lineWidth = 1.3 + ward * 1.1;
    ctx.beginPath();
    ctx.ellipse(x, y + 15, 20 + ward * 4, 23 + ward * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function paint(ctx, run, width, fx, dt) {
  const { world, level, boss } = run;
  const camera = fx.follow(run, width, dt);
  if (run.phase === "tunnel" || run.phase === "tunnel-feedback") {
    drawUnderground(ctx, run, width, fx);
    return;
  }
  drawScenery(ctx, run, camera, width, fx);
  ctx.save();
  const shake = fx.motion ? Math.sin(fx.clock * 83) * fx.jolts : 0;
  ctx.translate(-camera + shake, 0);
  drawLiquid(ctx, run, camera, width, fx);
  drawPlatforms(ctx, run);
  drawZones(ctx, run, camera, width, fx);
  const [, , accent] = world.palette;
  for (const [x, y, w] of run.activeBridges) {
    if (x + w < camera || x > camera + width) continue;
    const shine = fx.motion ? (fx.clock * 39) % 20 : 7;
    ctx.fillStyle = "#101d30";
    ctx.fillRect(x, y + 2, w, 10);
    ctx.fillStyle = `${accent}55`;
    ctx.fillRect(x, y + 3, w, 7);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, w, 2.5);
    for (let link = x + shine + 3; link < x + w - 6; link += 20)
      polygon(ctx, `${accent}b6`, [[link, y + 3], [link + 7, y + 3], [link + 3, y + 11]]);
  }
  if (world.tunnel.x > camera - 160 && world.tunnel.x < camera + width + 160) drawHatch(ctx, run, fx);
  drawCrystals(ctx, run, camera, width, fx);
  drawGate(ctx, run, camera, width, fx);
  if (!boss) for (const enemy of run.enemies) {
    if (enemy.relay !== undefined) {
      if (enemy.x > camera - 28 && enemy.x < camera + width + 85)
        drawPrismRelay(ctx, enemy, world.relays[enemy.relay], run, camera, width, fx);
    } else if (enemy.alive && enemy.x > camera - 24 && enemy.x < camera + width + 24) {
      drawEnemy(ctx, enemy, level, fx);
    }
  }
  const prism = boss ? prismKeeperState(boss) : null;
  drawPrismArena(ctx, run, prism, camera, width);
  if (boss?.hull > 0 && boss.x > camera - 75 && boss.x < camera + width + 75)
    drawBoss(ctx, boss, level, world.palette, fx, prism);
  drawPlayer(ctx, run, fx);
  drawProjectiles(ctx, run, camera, width);
  fx.draw(ctx, camera, width);
  ctx.restore();
  drawForeground(ctx, run, camera, width, fx);
}
