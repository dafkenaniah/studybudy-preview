const TWO_PI = Math.PI * 2;
const MAX_BURSTS = 12;

export class FlightEffects {
  constructor() {
    this.bursts = [];
    this.entry = 0;
    this.recoil = 0;
    this.shake = 0;
  }

  launch() {
    this.entry = 1;
    this.recoil = 0;
    this.shake = 0;
  }

  advance(dt) {
    this.entry = Math.max(0, this.entry - dt * 1.75);
    this.recoil = Math.max(0, this.recoil - dt * 8);
    this.shake = Math.max(0, this.shake - dt * 2.8);
    for (const burst of this.bursts) burst.age += dt;
    this.bursts = this.bursts.filter(({ age, delay, life }) => age < life + delay);
  }

  burst(x, y, color, { strength = 1, label = "", delay = 0, countershot = false } = {}) {
    const sparks = Array.from({ length: Math.round(8 * strength) }, (_, index) => ({
      angle: index * 2.39996 + Math.random() * 0.45,
      speed: (40 + Math.random() * 95) * strength,
      size: 1 + Math.random() * 2,
    }));
    this.bursts.push({ x, y, color, strength, label, delay, countershot, age: 0, life: label ? 1.02 : 0.42, sparks });
    if (this.bursts.length > MAX_BURSTS) this.bursts.shift();
  }
}

function line(ctx, color, thickness, x, y, toX, toY) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(toX, toY);
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.stroke();
}

export function paintBolt(ctx, fromX, fromY, toX, toY, progress, color, reduced) {
  const tail = Math.max(0, progress - (reduced ? 0.09 : 0.27));
  const dx = toX - fromX;
  const dy = toY - fromY;
  const x = fromX + dx * progress;
  const y = fromY + dy * progress;
  const tailX = fromX + dx * tail;
  const tailY = fromY + dy * tail;
  ctx.save();
  ctx.lineCap = "round";
  line(ctx, `${color}38`, 13, tailX, tailY, x, y);
  line(ctx, color, 5, tailX, tailY, x, y);
  line(ctx, "#f8ffff", 2, tailX, tailY, x, y);
  ctx.restore();
}

export function paintBursts(ctx, width, bursts, reduced, bossY) {
  for (const burst of bursts) {
    const { x: anchor, y, color, age, life, strength, label, delay, countershot, sparks } = burst;
    const x = anchor * width;
    if (age < delay) {
      if (countershot) paintBolt(ctx, width / 2, bossY, x, y, age / delay, "#ff6f78", reduced);
      continue;
    }
    const elapsed = age - delay;
    const t = elapsed / life;
    const energy = Math.max(0, 1 - elapsed / 0.46);
    ctx.save();
    if (energy > 0) {
      const radius = (reduced ? 22 : 9 + elapsed * 73) * strength;
      ctx.globalAlpha = energy * (reduced ? 0.55 : 0.9);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, TWO_PI);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1 + energy * 2;
      ctx.stroke();
      if (!reduced) {
        ctx.lineCap = "round";
        for (const { angle, speed, size } of sparks) {
          const dx = Math.cos(angle);
          const dy = Math.sin(angle);
          const travel = speed * elapsed + 6;
          const tail = Math.max(0, travel - size * (2 + 3 * energy));
          line(ctx, size > 2 ? color : "#fff6dd", size, x + dx * tail, y + dy * tail, x + dx * travel, y + dy * travel);
        }
      }
    }
    if (label) {
      ctx.globalAlpha = Math.min(1, (1 - t) * 3);
      ctx.font = "900 18px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const half = ctx.measureText(label).width / 2 + 8;
      const labelX = Math.max(half, Math.min(width - half, x));
      const labelY = Math.max(39, Math.min(326, y - 33 - (reduced ? 0 : Math.min(24, t * 34))));
      ctx.lineJoin = "round";
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#080f21";
      ctx.fillStyle = color;
      ctx.strokeText(label, labelX, labelY);
      ctx.fillText(label, labelX, labelY);
    }
    ctx.restore();
  }
}
