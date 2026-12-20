export function gamepad(label, actions) {
  return `<div class="game-pad" role="group" aria-label="${label} touch controls">
    <div class="game-stick" aria-hidden="true"><i></i><span></span></div>
    <div class="game-face">${actions.map(([key, name], index) =>
      `<button type="button" data-pad="${key}" class="face-${index}">${name}</button>`).join("")}</div>
  </div>`;
}

export function bindGamepad(pad, { move, press, release }, signal) {
  const stick = pad.querySelector(".game-stick");
  const listen = { signal };
  const held = new Map();
  let pointer = null;

  function center() {
    pointer = null;
    stick.classList.remove("held");
    stick.style.removeProperty("--stick-x");
    stick.style.removeProperty("--stick-y");
    move(0, 0);
  }

  function drag(event) {
    const { left, top, width, height } = stick.getBoundingClientRect();
    const radius = width * 0.33;
    const x = (event.clientX - left - width / 2) / radius;
    const y = (event.clientY - top - height / 2) / radius;
    const extent = Math.hypot(x, y);
    const travel = Math.min(1, extent);
    const strength = Math.max(0, (travel - 0.14) / 0.86) / (extent || 1);
    stick.style.setProperty("--stick-x", `${x * radius / Math.max(1, extent)}px`);
    stick.style.setProperty("--stick-y", `${y * radius / Math.max(1, extent)}px`);
    move(x * strength, y * strength);
  }

  stick.addEventListener("pointerdown", event => {
    if (pointer !== null || event.button !== 0) return;
    event.preventDefault();
    pointer = event.pointerId;
    stick.setPointerCapture(pointer);
    stick.classList.add("held");
    drag(event);
  }, listen);
  stick.addEventListener("pointermove", event => {
    if (event.pointerId === pointer) drag(event);
  }, listen);

  pad.addEventListener("pointerdown", event => {
    const button = event.target.closest("button[data-pad]");
    if (event.button !== 0 || !button || button.disabled) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    held.set(event.pointerId, button);
    button.classList.add("pressed");
    press(button.dataset.pad);
  }, listen);

  function lift(id) {
    const button = held.get(id);
    if (!button) return;
    held.delete(id);
    if ([...held.values()].includes(button)) return;
    button.classList.remove("pressed");
    release?.(button.dataset.pad);
  }

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    pad.addEventListener(type, event => {
      if (event.pointerId === pointer) center();
      lift(event.pointerId);
    }, listen);
  }
  pad.addEventListener("click", event => {
    const button = event.target.closest("button[data-pad]");
    if (event.detail || !button || button.disabled) return;
    press(button.dataset.pad);
    release?.(button.dataset.pad);
  }, listen);

  return () => {
    const captured = pointer;
    center();
    if (captured !== null && stick.hasPointerCapture(captured)) stick.releasePointerCapture(captured);
    for (const [id, button] of held) {
      lift(id);
      if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    }
  };
}
