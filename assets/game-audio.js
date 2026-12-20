const preferenceKey = "studybudy:games:sound";

// Each tone specifies its waveform, pitch sweep, length, volume, and optional offset.
const cues = {
  select: [["sine", 510, 630, 0.07, 0.045]],
  assist: [["sine", 370, 550, 0.13, 0.045]],
  reveal: [["sine", 630, 390, 0.13, 0.045]],
  correct: [["sine", 523, 523, 0.13, 0.065], ["sine", 784, 784, 0.17, 0.06, 0.08]],
  wrong: [["triangle", 340, 260, 0.18, 0.055]],
  complete: [["sine", 392, 392, 0.18, 0.055], ["sine", 523, 523, 0.24, 0.06, 0.11]],
  victory: [["triangle", 523, 523, 0.16, 0.055], ["triangle", 659, 659, 0.19, 0.055, 0.12],
    ["sine", 1047, 1047, 0.32, 0.065, 0.25]],
  defeat: [["triangle", 330, 220, 0.19, 0.06], ["sine", 165, 113, 0.26, 0.06, 0.14]],
  timeout: [["triangle", 740, 610, 0.09, 0.045], ["triangle", 330, 215, 0.16, 0.055, 0.1]],
  launch: [["triangle", 145, 515, 0.26, 0.065]],
  boss: [["triangle", 123, 86, 0.35, 0.075], ["sine", 185, 147, 0.31, 0.05, 0.14]],
  laser: [["sawtooth", 930, 190, 0.11, 0.035]],
  pulse: [["triangle", 660, 285, 0.085, 0.033]],
  impact: [["triangle", 270, 75, 0.12, 0.055]],
  hurt: [["sawtooth", 220, 90, 0.14, 0.045]],
  shield: [["sine", 810, 280, 0.16, 0.05]],
  crystal: [["sine", 880, 1320, 0.19, 0.045], ["sine", 659, 990, 0.17, 0.04, 0.075]],
  tunnel: [["triangle", 345, 132, 0.25, 0.05]],
  pickup: [["sine", 550, 830, 0.16, 0.055], ["sine", 990, 1320, 0.18, 0.05, 0.09]],
  life: [["triangle", 440, 660, 0.15, 0.05], ["sine", 880, 1320, 0.26, 0.055, 0.12]],
  jump: [["sine", 245, 435, 0.09, 0.045]],
  land: [["sine", 135, 70, 0.055, 0.035]],
  recover: [["triangle", 260, 690, 0.17, 0.05]],
  dodge: [["sine", 290, 570, 0.10, 0.04]],
  light: [["triangle", 480, 175, 0.08, 0.044]],
  heavy: [["sawtooth", 325, 109, 0.14, 0.05]],
  ko: [["triangle", 485, 64, 0.31, 0.07]],
  drop: [["sine", 740, 540, 0.21, 0.045]],
};

function readPreference() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    return saved === null ? localStorage.getItem("studybudy:arena:sound") !== "false" : saved !== "off";
  } catch {
    return true;
  }
}

let enabled = readPreference();
let context, output, resuming;
const lastCue = new Map();
const playing = new Set();

export function soundToggle() {
  return `<button type="button" data-game-sound data-tooltip="Turn game sound effects on or off. This setting carries across games." aria-label="Game sound effects" aria-pressed="${enabled}">Sound ${enabled ? "on" : "off"}</button>`;
}

function wake() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!enabled || !Audio) return;
  try {
    if (!context) {
      const audio = new Audio();
      output = audio.createGain();
      output.connect(audio.destination);
      context = audio;
    }
    // Safari can interrupt the context when the user switches apps.
    if (context.state !== "running") resuming = context.resume().catch(() => {});
  } catch {
    // The games remain playable on devices with unavailable audio output.
  }
}

function playCue(kind, delay) {
  const now = context.currentTime + delay;
  if (now - (lastCue.get(kind) ?? -Infinity) < 0.1) return;
  lastCue.set(kind, now);
  for (const [wave, from, to, seconds, volume, offset = 0] of cues[kind]) {
    const start = now + offset;
    const end = start + seconds;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, end);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(envelope).connect(output);
    oscillator.addEventListener("ended", () => {
      playing.delete(oscillator);
      oscillator.disconnect();
      envelope.disconnect();
    }, { once: true });
    oscillator.start(start);
    oscillator.stop(end);
    playing.add(oscillator);
  }
}

export function bindGameAudio(root) {
  const shell = root.closest(".game-shell") ?? root;
  shell.querySelector(".game-screen-actions")?.insertAdjacentHTML("afterbegin", soundToggle());
  // Mouse down can activate audio. For touch, wait for a completed tap.
  shell.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") wake();
  }, true);
  shell.addEventListener("pointerup", wake, true);
  shell.addEventListener("keydown", (event) => {
    if (!event.repeat) wake();
  }, true);
  shell.addEventListener("click", (event) => {
    if (!event.target.closest("[data-game-sound]")) {
      wake();
      return;
    }
    enabled = !enabled;
    try {
      localStorage.setItem(preferenceKey, enabled ? "on" : "off");
    } catch {
      // Keep the current setting for this visit when storage is restricted.
    }
    if (output) output.gain.value = Number(enabled);
    if (enabled) wake();
    else for (const oscillator of playing) oscillator.stop();
    for (const button of shell.querySelectorAll("[data-game-sound]")) {
      button.textContent = `Sound ${enabled ? "on" : "off"}`;
      button.setAttribute("aria-pressed", enabled);
    }
  }, true);

  return (kind, delay = 0) => {
    if (!Object.hasOwn(cues, kind) || !enabled || !context) return;
    const canPlay = () => enabled && root.isConnected && !document.hidden && context.state === "running";
    if (canPlay()) playCue(kind, delay);
    else if (context.state !== "running" && resuming) {
      const requested = performance.now();
      void resuming.then(() => {
        if (performance.now() - requested < 250 && canPlay()) playCue(kind, delay);
      });
    }
  };
}
