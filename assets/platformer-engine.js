import {
  beamState, bonusWorlds, PRISM_CORE_RADIUS, PRISM_FIELD_TOP, PRISM_KEEPER, prismKeeperState, worlds,
} from "./platformer-worlds.js";

export const CRYSTALS_PER_LEVEL = 3;
export const VIEW_HEIGHT = 400;
export const MAX_HULL = 4;
export const STARTING_LIVES = 3;
export const PLAYER = { w: 26, h: 33 };
export const CRYSTAL = { rx: 21, ry: 26 };
export const ENEMY_RADIUS = 15;
export const BOOSTS = Object.freeze([
  { key: "shield", name: "Aegis Cell", effect: "Absorbs one hit." },
  {
    key: "pulse",
    name: "Pulse Coil",
    effect: "Adds damage to your next two hits.",
  },
  { key: "jump", name: "Jump Jets", effect: "Adds an extra jump in midair." },
  {
    key: "slow",
    name: "Clock Shard",
    effect: "Slows the boss’s next three volleys.",
  },
]);
const RANKS = ["Calm", "Alert", "Charged", "Overdrive"];
const JUMP_BUFFER = 0.115;
const LEDGE_GRACE = 0.085;
const KIT = {
  scout: {},
  relay: { shotInterval: 0.19, startingBoosts: { pulse: 2 } },
  kestrel: { airJumps: 1, startingBoosts: { slow: 3 } },
};
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const inside = (x, y, p, padding = 0) =>
  Math.abs(x - p.x) < PLAYER.w / 2 + padding &&
  y > p.y - padding &&
  y < p.y + PLAYER.h + padding;

function touchesCrystal(player, x, y) {
  const dx = Math.max(0, Math.abs(player.x - x) - PLAYER.w / 2);
  const dy = Math.max(0, player.y - y, y - player.y - PLAYER.h);
  return dx / CRYSTAL.rx + dy / CRYSTAL.ry <= 1;
}

export function bossDifficulty(level, misses) {
  return {
    rank: RANKS[misses],
    hull: 4 + level + misses * 2,
    delay: 1.68 - level * 0.11 - misses * 0.19 + (level === 4 ? 0.27 : 0) + (misses === 0 ? 0.38 : 0),
    speed: misses === 0 ? 0.83 : 1 + misses * 0.17,
    mastered: misses === 0,
  };
}

export class SignalRun {
  constructor(random = Math.random, onEffect = () => {}) {
    this.random = random;
    this.onEffect = onEffect;
    this.character = "scout";
    this.accessory = "none";
    this.reset();
  }

  reset(level = 0, bonus = false) {
    this.bonus = bonus ? bonusWorlds[this.character] : null;
    this.level = this.bonus?.base ?? level;
    this.lives = STARTING_LIVES;
    this.log = [];
    this.loadLevel();
  }

  get kit() {
    return KIT[this.character];
  }

  equip(character, accessory) {
    this.character = character;
    this.accessory = accessory;
    if (this.phase === "ready") this.setStartingBoosts();
  }

  setStartingBoosts() {
    this.boosts = { shield: 0, pulse: 0, jump: 0, slow: 0, ...this.kit.startingBoosts };
  }

  loadLevel() {
    this.world = this.bonus || worlds[this.level];
    this.phase = "ready";
    this.time = 0;
    this.crystal = null;
    this.answers = [];
    this.tunnelAnswer = null;
    this.boss = null;
    this.enemies = this.world.enemies.map(([x, y, range, lift = 0], index) =>
      this.enemy(x, y, range, lift, index, 1));
    this.world.relays?.forEach(({ x, y }, relay) => {
      this.enemies.push({ ...this.enemy(x, y, 0, 0, this.enemies.length, 1), relay });
    });
    this.setStartingBoosts();
    this.spawn(58, MAX_HULL);
  }

  spawn(x, hull) {
    this.player = {
      x,
      y: 342 - PLAYER.h,
      dx: 0,
      dy: 0,
      dir: 1,
      landed: true,
      airJumps: 0,
      hull,
      grace: 1.1,
    };
    this.shots = [];
    this.threats = [];
    this.cooldown = 0;
    this.clearJumpIntent();
  }

  clearJumpIntent() {
    this.jumpBuffer = 0;
    this.ledgeGrace = 0;
  }

  get misses() {
    return this.answers.filter((answer) => !answer.correct).length;
  }

  get patrolMisses() {
    return this.misses + (this.tunnelAnswer?.entries.filter(({ result }) => result.earned === 0).length ?? 0);
  }

  get nearTunnel() {
    const { x, y, dy } = this.player;
    return !this.tunnelAnswer && Math.abs(x - this.world.tunnel.x) <= 35 &&
      y + PLAYER.h >= 292 && y < 346 && dy >= 0;
  }

  get activeBridges() {
    return this.world.bridges.filter((_, index) => this.spentCrystal(index)?.correct);
  }

  enemy(x, y, range, lift, index, hull) {
    return { home: { x, y }, x, y, range, lift, index, hull, alive: true };
  }

  reinforce(misses = this.patrolMisses) {
    const { x } = this.player;
    if (misses === 2 || misses === 4) {
      for (const foe of this.enemies) if (foe.alive && foe.relay === undefined) foe.hull++;
    }
    const { arena, platforms } = this.world;
    const ahead = Math.min(arena - 62, x + 150 + (misses - 1) * 22);
    const footing = platforms.find(([left, y, width]) =>
      y === 342 && ahead >= left + 15 && ahead <= left + width - 15);
    this.enemies.push(this.enemy(
      ahead,
      footing ? 316 - (misses % 2) * 17 : 277,
      28 + misses * 3,
      18,
      this.enemies.length,
      1 + Math.floor(misses / 2),
    ));
  }

  spentCrystal(index) {
    return this.answers.find((answer) => answer.crystal === index);
  }

  get nearCrystal() {
    const p = this.player;
    return this.world.crystals.findIndex(
      ([x, y], i) =>
        !this.spentCrystal(i) &&
        Math.abs(p.x - x) <= 49 &&
        Math.abs(p.y + PLAYER.h / 2 - y) <= 81,
    );
  }

  startRoute() {
    this.phase = "route";
  }

  record(question, result) {
    if (this.phase !== "question") return null;
    const correct = result.earned > 0;
    const boost = correct
      ? BOOSTS[Math.floor(this.random() * BOOSTS.length)]
      : null;
    if (boost) {
      this.boosts[boost.key] += { shield: 1, pulse: 2, jump: 1, slow: 3 }[
        boost.key
      ];
      this.player.hull = Math.min(MAX_HULL, this.player.hull + 1);
    }
    const entry = { question, result, correct, crystal: this.crystal, boost };
    this.answers.push(entry);
    if (!correct) this.reinforce();
    this.phase = "feedback";
    this.onEffect(correct ? "reward" : "miss", ...this.world.crystals[this.crystal]);
    return entry;
  }

  recordTunnel(entries) {
    if (this.phase !== "tunnel" || !entries.length) return;
    const failed = entries.filter(({ result }) => result.earned === 0).length;
    const correct = failed === 0;
    this.tunnelAnswer = { correct, entries };
    this.player.x = this.world.tunnel.x;
    this.player.y = 342 - PLAYER.h;
    this.player.dx = 0;
    this.player.dy = 0;
    this.player.landed = true;
    this.player.airJumps = 0;
    this.player.grace = 1;
    if (correct) {
      this.lives++;
      this.player.hull = Math.min(MAX_HULL, this.player.hull + 1);
    } else {
      for (let i = 1; i <= failed; i++) this.reinforce(this.misses + i);
    }
    this.phase = "tunnel-feedback";
    if (correct) this.onEffect("reward", this.player.x, this.player.y + 16);
  }

  enterArena() {
    this.checkpointBoosts = { ...this.boosts };
    if (this.misses === 0) this.checkpointBoosts.shield += 2;
    this.phase = "brief";
  }

  startBoss() {
    const difficulty = bossDifficulty(this.level, this.misses);
    this.boosts = { ...this.checkpointBoosts };
    this.spawn(this.world.arena + 36, MAX_HULL);
    this.boss = {
      x: this.world.width - 88,
      y: 291,
      hull: difficulty.hull,
      maxHull: difficulty.hull,
      wait: 1.15,
      turn: 0,
      age: 0,
      difficulty,
    };
    if (this.level === 0) {
      this.boss.prism = { openUntil: 0 };
      this.boss.wait = PRISM_KEEPER.firstVolley;
    }
    this.phase = "boss";
  }

  advance() {
    this.log.push({ name: this.world.name, answers: this.answers, tunnel: this.tunnelAnswer });
    if (this.bonus || this.level + 1 === worlds.length) {
      this.phase = "complete";
      return;
    }
    this.level++;
    this.loadLevel();
  }

  hit() {
    const p = this.player;
    if (p.grace > 0 || p.hull <= 0) return;
    p.grace = 1.0;
    if (this.boosts.shield > 0) {
      this.boosts.shield--;
      this.onEffect("shield", p.x, p.y + 16);
    } else {
      p.hull--;
      if (p.hull <= 0) this.loseLife();
      else this.onEffect("hurt", p.x, p.y + 16);
    }
  }

  loseLife() {
    this.lives = Math.max(0, this.lives - 1);
    this.phase = this.lives === 0 ? "game-over" : this.boss ? "retry" : "route-retry";
    this.onEffect(this.lives === 0 ? "defeat" : "ko", this.player.x, this.player.y + 16);
  }

  fall() {
    const hull = this.player.hull - 1;
    if (hull <= 0) {
      this.player.hull = 0;
      this.loseLife();
      return;
    }
    this.spawn(58, hull);
    this.onEffect("hurt", this.player.x, this.player.y + 16);
  }

  move(dt, input) {
    const p = this.player;
    const oldTop = p.y;
    const wasLanded = p.landed;
    const zone = this.world.zones.find(({ x, w }) => p.x >= x && p.x <= x + w);
    const direction = input.direction ?? (Number(Boolean(input.right)) - Number(Boolean(input.left)));
    if (direction) p.dir = Math.sign(direction);
    p.dx +=
      (direction * 248 - p.dx) *
      Math.min(1, dt * (this.world.glide ? 4.2 : 17));
    this.jumpBuffer = input.jump ? JUMP_BUFFER : Math.max(0, this.jumpBuffer - dt);
    this.ledgeGrace = p.landed ? LEDGE_GRACE : Math.max(0, this.ledgeGrace - dt);
    if (this.jumpBuffer > 0 && (this.ledgeGrace > 0 || p.airJumps > 0)) {
      if (this.ledgeGrace > 0) p.airJumps = (this.kit.airJumps ?? 0) + this.boosts.jump;
      else p.airJumps--;
      this.clearJumpIntent();
      p.dy = -535;
      p.landed = false;
      this.onEffect("jump", p.x, p.y + PLAYER.h);
    }
    const belt = p.landed && zone?.type === "belt" ? zone.force : 0;
    const start = this.phase === "boss" ? this.world.arena + 15 : PLAYER.w;
    p.x = clamp(p.x + (p.dx + belt) * dt, start, this.world.width - 35);
    const lift = zone?.type === "lift" && !p.landed;
    p.dy += (lift ? 810 : 1290) * dt;
    p.y += p.dy * dt;
    p.landed = false;
    if (p.dy >= 0) {
      const candidates = [...this.world.platforms, ...this.activeBridges].filter(
        ([x, y, w]) =>
          p.x + PLAYER.w * 0.38 > x &&
          p.x - PLAYER.w * 0.38 < x + w &&
          oldTop + PLAYER.h <= y + 0.1 &&
          p.y + PLAYER.h >= y,
      );
      if (candidates.length) {
        p.y = Math.min(...candidates.map((platform) => platform[1])) - PLAYER.h;
        if (!wasLanded && p.dy > 160) this.onEffect("land", p.x, p.y + PLAYER.h);
        p.dy = 0;
        p.landed = true;
      }
    }
    p.grace = Math.max(0, p.grace - dt);
    if (
      zone?.type === "beam" &&
      p.y + PLAYER.h > 118 &&
      beamState(this.time, zone.offset) === "live"
    )
      this.hit();
  }

  checkRoute(input, previous) {
    const p = this.player;
    if (p.y > VIEW_HEIGHT + 28) {
      this.fall();
      return;
    }
    if (input.down && this.nearTunnel) {
      p.x = this.world.tunnel.x;
      p.dy = 0;
      this.phase = "drop";
      this.onEffect("tunnel", p.x, 342);
      return;
    }
    const contact = this.world.crystals.findIndex(
      ([x, y], i) => !this.spentCrystal(i) && touchesCrystal(p, x, y),
    );
    const crystal = contact >= 0 ? contact : input.open ? this.nearCrystal : -1;
    if (crystal >= 0) {
      if (contact >= 0)
        Object.assign(p, previous, { dx: 0, dy: 0 });
      this.crystal = crystal;
      this.phase = "question";
      this.onEffect("crystal", ...this.world.crystals[crystal]);
      return;
    }
    if (p.x >= this.world.arena) {
      if (this.answers.length === CRYSTALS_PER_LEVEL) this.enterArena();
      else {
        p.x = this.world.arena - 0.5;
        p.dx = Math.min(p.dx, 0);
      }
    }
  }

  shoot(dt, input, consume) {
    const p = this.player;
    this.cooldown -= dt;
    if (input.fire && this.cooldown <= 0) {
      const shot = { x: p.x + p.dir * 16, y: p.y + 11, vx: p.dir * 510 };
      this.shots.push(shot);
      this.cooldown = this.kit.shotInterval ?? 0.27;
      this.onEffect("pulse", shot.x, shot.y);
    }
    const start = this.boss ? this.world.arena - 20 : 0;
    this.shots = this.shots.filter((shot) => {
      shot.x += shot.vx * dt;
      return shot.x >= start && shot.x <= this.world.width && !consume(shot);
    });
  }

  shotDamage() {
    if (this.boosts.pulse === 0) return 1;
    this.boosts.pulse--;
    return 2;
  }

  patrol(dt, input, previous) {
    const p = this.player;
    const misses = this.patrolMisses;
    for (const e of this.enemies) {
      if (!e.alive || e.relay !== undefined) continue;
      const cycle = this.time * (1.05 + this.level * 0.19 + misses * 0.24) + e.index * 1.3;
      e.x = e.home.x + Math.sin(cycle) * e.range;
      e.y = e.home.y + Math.sin(cycle * 1.5) * e.lift;
    }
    this.shoot(dt, input, (shot) => {
      const hit = this.enemies.find((e) =>
        e.alive && Math.hypot(shot.x - e.x, shot.y - e.y) < ENEMY_RADIUS + 3);
      if (hit) {
        hit.hull -= hit.relay === undefined ? this.shotDamage() : 1;
        hit.alive = hit.hull > 0;
        this.onEffect("impact", hit.x, hit.y, hit);
      }
      return Boolean(hit);
    });
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.relay !== undefined) {
        const { start, w } = this.world.relays[e.relay];
        if (p.x + PLAYER.w / 2 > start && p.x - PLAYER.w / 2 < start + w &&
            p.y + PLAYER.h > PRISM_FIELD_TOP && p.y < 342) this.hit();
        continue;
      }
      if (!inside(e.x, e.y, p, ENEMY_RADIUS - 2)) continue;
      const top = e.y - ENEMY_RADIUS;
      if (p.dy >= 0 && previous.y + PLAYER.h <= top + 7) {
        e.alive = --e.hull > 0;
        p.y = top - PLAYER.h;
        p.dy = -350;
        p.landed = false;
        this.onEffect("impact", e.x, e.y, e);
      } else this.hit();
    }
  }

  fight(dt, input) {
    const p = this.player;
    const b = this.boss;
    b.age += dt;
    const amplitudes = [0, 12, 39, 25, 17];
    b.y =
      293 -
      ((1 + Math.sin(b.age * (1.8 + this.level * 0.2))) *
        amplitudes[this.level]) /
        2;
    b.wait -= dt;
    if (b.wait <= 0) {
      const slow = this.boosts.slow > 0 ? 0.7 : 1;
      if (this.boosts.slow > 0) this.boosts.slow--;
      const speed = b.difficulty.speed * slow;
      const origin = {
        x: b.x - 31,
        y: b.y,
        playerX: p.x,
        playerY: p.y + 14,
        turn: b.turn++,
        prism: Boolean(b.prism),
      };
      for (const shot of this.world.pattern(origin)) {
        this.threats.push({
          x: shot.x ?? origin.x,
          y: shot.y ?? origin.y,
          vx: shot.vx * speed,
          vy: shot.vy * speed,
          gravity: shot.gravity ?? 0,
        });
      }
      if (b.prism) {
        const extra = slow < 1 ? 0.3 : 0;
        b.prism.openUntil = b.age + PRISM_KEEPER.recovery + extra;
        b.wait = b.difficulty.delay + PRISM_KEEPER.pause + extra;
        this.onEffect("core-open", b.x, prismKeeperState(b).coreY);
      } else {
        b.wait = b.difficulty.delay / slow;
      }
      this.onEffect("volley", origin.x, origin.y, b);
    }
    const prism = prismKeeperState(b);
    this.shoot(dt, input, (shot) => {
      if (Math.abs(shot.x - b.x) < 32 && Math.abs(shot.y - b.y) < (prism ? 55 : 43)) {
        if (prism && (prism.phase !== "open" || Math.abs(shot.y - prism.coreY) > PRISM_CORE_RADIUS)) {
          this.onEffect("deflect", shot.x, shot.y);
          return true;
        }
        b.hull -= this.shotDamage() + Number(Boolean(b.difficulty.mastered));
        if (b.hull > 0) this.onEffect("impact", shot.x, shot.y, b);
        return true;
      }
      return false;
    });
    this.threats = this.threats.filter((shot) => {
      shot.vy += shot.gravity * dt;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      if (inside(shot.x, shot.y, p, 6)) {
        this.hit();
        return false;
      }
      return (
        shot.x > this.world.arena - 16 &&
        shot.x < this.world.width + 25 &&
        shot.y < VIEW_HEIGHT + 15 &&
        shot.y > -70
      );
    });
    if (Math.abs(p.x - b.x) < 35 && Math.abs(p.y + 18 - b.y) < 38) this.hit();
    if (this.phase === "boss" && b.hull <= 0) {
      this.phase = "cleared";
      this.onEffect("victory", b.x, b.y, b);
    }
  }

  step(dt, input) {
    if (this.phase === "drop") {
      this.player.y += 195 * dt;
      if (this.player.y > VIEW_HEIGHT) this.phase = "tunnel";
      return;
    }
    if (!["route", "boss"].includes(this.phase)) return;
    this.time += dt;
    const { x, y, landed } = this.player;
    const previous = { x, y, landed };
    this.move(dt, input);
    if (this.phase === "route") this.checkRoute(input, previous);
    if (this.phase === "route") this.patrol(dt, input, previous);
    if (this.phase === "boss") this.fight(dt, input);
  }
}
