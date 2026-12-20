const MAX_EXPRESSION_LENGTH = 256;
const MAX_WORK_TEXT_LENGTH = 8000;
const MAX_STROKES = 120;
const MAX_STROKE_POINTS = 300;
const MAX_DRAWING_POINTS = 2500;
const DRAWING_SCALE = 1000;

const BASIC_KEYS = [
  ["C", "Clear", "clear"], ["⌫", "Backspace", "backspace"], ["("], [")"],
  ["7"], ["8"], ["9"], ["÷", "Divide", "/"],
  ["4"], ["5"], ["6"], ["×", "Multiply", "*"],
  ["1"], ["2"], ["3"], ["−", "Subtract", "-"],
  ["0"], [".", "Decimal point"], ["+", "Add"], ["=", "Equals", "equals"],
];

const SCIENTIFIC_KEYS = [
  ["sin", "Sine", "sin("], ["cos", "Cosine", "cos("], ["tan", "Tangent", "tan("], ["xʸ", "Power", "^"],
  ["sin⁻¹", "Inverse sine", "asin("], ["cos⁻¹", "Inverse cosine", "acos("],
  ["tan⁻¹", "Inverse tangent", "atan("], ["x²", "Square", "^2"],
  ["log", "Base ten logarithm", "log("], ["ln", "Natural logarithm", "ln("],
  ["√", "Square root", "sqrt("], ["π", "Pi"],
  ["abs", "Absolute value", "abs("], ["exp", "Natural exponential", "exp("],
  ["∛", "Cube root", "cbrt("], ["e", "Euler's number", "(e)"],
];

const TRIG_QUADRANTS = {
  sin: [0, 1, 0, -1],
  cos: [1, 0, -1, 0],
  tan: [0, NaN, 0, NaN],
};

function trig(fn, value, degrees) {
  const quarterTurn = degrees ? 90 : Math.PI / 2;
  if (value % quarterTurn === 0 && Number.isSafeInteger(value / quarterTurn)) {
    const quadrant = ((value / quarterTurn) % 4 + 4) % 4;
    return TRIG_QUADRANTS[fn][quadrant];
  }
  return Math[fn](degrees ? (value % 360) * (Math.PI / 180) : value);
}

const SCIENTIFIC_FUNCTIONS = {
  sin: (value, degrees) => trig("sin", value, degrees),
  cos: (value, degrees) => trig("cos", value, degrees),
  tan: (value, degrees) => trig("tan", value, degrees),
  asin: (value, degrees) => Math.asin(value) * (degrees ? 180 / Math.PI : 1),
  acos: (value, degrees) => Math.acos(value) * (degrees ? 180 / Math.PI : 1),
  atan: (value, degrees) => Math.atan(value) * (degrees ? 180 / Math.PI : 1),
  log: (value) => value > 0 ? Math.log10(value) : NaN,
  ln: (value) => value > 0 ? Math.log(value) : NaN,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
};

function finite(value) {
  if (Number.isNaN(value)) throw new Error("This operation has no real result.");
  if (!Number.isFinite(value)) throw new Error("The result is outside the calculator’s range.");
  return value;
}

function calculate(expression, scientific, degrees) {
  if (expression.length > MAX_EXPRESSION_LENGTH) throw new Error("The expression is too long.");
  const tokens = expression.toLowerCase().replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-")
    .match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[a-z]+|[^\s]/gu) ?? [];
  let position = 0;

  function take(token) {
    if (tokens[position] !== token) return false;
    position += 1;
    return true;
  }

  function requireScientific() {
    if (!scientific) throw new Error("This operation requires the scientific calculator.");
  }

  function group() {
    const value = sum();
    if (!take(")")) throw new Error("Add a closing parenthesis.");
    return value;
  }

  function term() {
    if (take("(")) return group();
    const token = tokens[position++];
    if (/^(?:\d|\.\d)/.test(token ?? "")) return finite(Number(token));
    if (token === "pi" || token === "π" || token === "e") {
      requireScientific();
      return token === "e" ? Math.E : Math.PI;
    }
    const name = token === "√" ? "sqrt" : token === "∛" ? "cbrt" : token;
    if (Object.hasOwn(SCIENTIFIC_FUNCTIONS, name)) {
      requireScientific();
      if (!take("(")) throw new Error("Put the function’s input in parentheses.");
      return finite(SCIENTIFIC_FUNCTIONS[name](group(), degrees));
    }
    throw new Error("Check the expression and try again.");
  }

  function unary() {
    if (take("-")) return -unary();
    if (take("+")) return unary();
    const base = term();
    if (!take("^")) return base;
    requireScientific();
    return finite(base ** unary());
  }

  function product() {
    let value = unary();
    while (position < tokens.length) {
      if (take("/")) {
        const divisor = unary();
        if (divisor === 0) throw new Error("Cannot divide by zero.");
        value = finite(value / divisor);
        continue;
      }
      const next = tokens[position];
      // A group or named term can follow another term without a multiplication key.
      if (!take("*") && !/^[a-z(π√∛]/.test(next)) break;
      value = finite(value * unary());
    }
    return value;
  }

  function sum() {
    let value = product();
    while (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position++];
      const right = product();
      value = finite(operator === "+" ? value + right : value - right);
    }
    return value;
  }

  const result = sum();
  if (position !== tokens.length) throw new Error("Check the expression and try again.");
  return Number.isInteger(result) ? String(result) : String(Number(result.toPrecision(15)));
}

function calculatorKeys(keys) {
  return keys.map(([label, description, value = label]) =>
    `<button type="button" data-calc-key="${value}"${description ? ` aria-label="${description}"` : ""}>${label}</button>`,
  ).join("");
}

export function mountCalculator(container, tier) {
  if (tier !== "basic" && tier !== "scientific") return null;
  const scientific = tier === "scientific";
  const panel = container.ownerDocument.createElement("div");
  panel.className = "online-test-widget online-test-calculator";
  panel.setAttribute("role", "group");
  panel.setAttribute("aria-label", scientific ? "Scientific calculator" : "Basic calculator");
  panel.innerHTML = `
    <label class="online-test-widget-field">
      Expression
      <input class="online-test-calculator-display" type="text" inputmode="none" autocomplete="off"
        autocapitalize="off" spellcheck="false" maxlength="${MAX_EXPRESSION_LENGTH}">
    </label>
    <p class="online-test-calculator-status" role="status" aria-atomic="true"></p>
    ${scientific ? `
      <label class="online-test-widget-field online-test-widget-option">
        Angle unit
        <select><option value="deg">Degrees</option><option value="rad">Radians</option></select>
      </label>
      <div class="online-test-calculator-keys">${calculatorKeys(SCIENTIFIC_KEYS)}</div>` : ""}
    <div class="online-test-calculator-keys">${calculatorKeys(BASIC_KEYS)}</div>`;
  const display = panel.querySelector("input");
  const angle = panel.querySelector("select");
  const status = panel.querySelector("[role=status]");
  let showingResult = false;

  function announce(message = "", error = false) {
    status.textContent = message;
    status.classList.toggle("online-test-calculator-error", error);
    if (error) display.setAttribute("aria-invalid", "true");
    else display.removeAttribute("aria-invalid");
  }

  function edited() {
    showingResult = false;
    announce();
  }

  function startsNewExpression(text) {
    return showingResult && !/^[+\-*/^×÷−]/.test(text)
      && display.selectionStart === display.value.length;
  }

  function insert(text) {
    const start = startsNewExpression(text) ? 0 : display.selectionStart;
    const end = display.selectionEnd;
    if (display.value.length - (end - start) + text.length > MAX_EXPRESSION_LENGTH) {
      announce("The expression is too long.", true);
      return;
    }
    display.setRangeText(text, start, end, "end");
    edited();
  }

  function useKey(key) {
    if (key === "clear") {
      display.value = "";
      edited();
    } else if (key === "backspace") {
      const { selectionStart, selectionEnd } = display;
      const start = selectionStart === selectionEnd ? Math.max(0, selectionStart - 1) : selectionStart;
      display.setRangeText("", start, selectionEnd, "end");
      edited();
    } else if (key === "equals") {
      if (!display.value.trim()) return;
      try {
        display.value = calculate(display.value, scientific, angle?.value === "deg");
        display.setSelectionRange(display.value.length, display.value.length);
        showingResult = true;
        announce(`Result ${display.value}`);
      } catch (error) {
        announce(error.message, true);
      }
    } else {
      insert(key);
    }
  }

  display.addEventListener("input", edited);
  angle?.addEventListener("change", () => announce());
  panel.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-calc-key]");
    if (!button) return;
    useKey(button.dataset.calcKey);
    button.focus({ preventScroll: true });
  });
  panel.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey
        || event.altKey || event.target === angle) return;
    const { key } = event;
    if (event.target === display && key !== "Enter" && key !== "=" && key !== "Escape") {
      if (key.length === 1 && startsNewExpression(key)) display.select();
      return;
    }

    let action;
    if (key === "=" || (key === "Enter" && event.target === display)) action = "equals";
    else if (key === "Escape" && display.value) action = "clear";
    else if (key === "Backspace") action = "backspace";
    else if (/^[a-z0-9.+\-*/^()×÷−π√∛]$/iu.test(key)) action = key;
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    useKey(action);
  });
  container.append(panel);
  return panel;
}

function coordinate(value) {
  return Math.max(0, Math.min(DRAWING_SCALE, Math.round(value)));
}

function restoreStrokes(saved) {
  const strokes = [];
  if (!Array.isArray(saved)) return strokes;
  let remaining = MAX_DRAWING_POINTS;
  for (const stroke of saved.slice(0, MAX_STROKES)) {
    if (!remaining) break;
    if (!Array.isArray(stroke)) continue;
    const points = [];
    for (const point of stroke.slice(0, MAX_STROKE_POINTS)) {
      if (Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1])) {
        points.push([coordinate(point[0]), coordinate(point[1])]);
        remaining -= 1;
        if (!remaining) break;
      }
    }
    if (points.length) strokes.push(points);
  }
  return strokes;
}

function limitWorkText(text) {
  if (text.length <= MAX_WORK_TEXT_LENGTH) return text;
  // The textarea's native limit counts UTF-16 units. The saved limit counts characters.
  const characters = Array.from(text);
  return characters.length <= MAX_WORK_TEXT_LENGTH ? text : characters.slice(0, MAX_WORK_TEXT_LENGTH).join("");
}

export function mountShowWork(container, initial, onChange, { readOnly = false } = {}) {
  const panel = container.ownerDocument.createElement("details");
  panel.className = "online-test-widget online-test-work";
  panel.innerHTML = `
    <summary>Show work</summary>
    <div class="online-test-work-body">
      <label class="online-test-widget-field online-test-widget-option">
        Work mode
        <select><option value="text">Typing</option><option value="pencil">Pencil</option></select>
      </label>
      <label class="online-test-widget-field online-test-work-text">
        Written work
        <textarea rows="5" maxlength="${2 * MAX_WORK_TEXT_LENGTH}" aria-description="Up to 8,000 characters."></textarea>
      </label>
      <div class="online-test-work-pencil">
        ${readOnly ? "" : '<p class="online-test-work-hint">Draw with a mouse, touch, or pen.</p>'}
        <div class="online-test-work-pad">
          <canvas width="1200" height="600" role="img" aria-label="Pencil work">Pencil work requires canvas support.</canvas>
        </div>
        ${readOnly ? "" : `
          <div class="online-test-work-actions">
            <button type="button" data-work-undo>Undo stroke</button>
            <button type="button" data-work-clear>Clear drawing</button>
          </div>
          <p class="online-test-work-hint" role="status"></p>`}
      </div>
    </div>`;
  const select = panel.querySelector("select");
  const textField = panel.querySelector(".online-test-work-text");
  const textarea = panel.querySelector("textarea");
  const pencilField = panel.querySelector(".online-test-work-pencil");
  const canvas = panel.querySelector("canvas");
  const undo = panel.querySelector("[data-work-undo]");
  const clear = panel.querySelector("[data-work-clear]");
  const status = panel.querySelector("[role=status]");
  const strokes = restoreStrokes(initial?.strokes);
  let pointCount = strokes.reduce((count, stroke) => count + stroke.length, 0);
  let context;
  let active = null;
  let mode = initial?.mode === "pencil" ? "pencil" : "text";
  textarea.value = typeof initial?.text === "string" ? limitWorkText(initial.text) : "";
  textarea.readOnly = readOnly;
  select.disabled = readOnly;
  select.value = mode;

  function prepareDrawing() {
    if (context || mode !== "pencil" || !panel.open) return;
    context = canvas.getContext("2d");
    if (!context) return;
    context.strokeStyle = "#172e27";
    context.fillStyle = context.strokeStyle;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = 5.5;
    strokes.forEach(draw);
  }

  function draw(points) {
    if (!context) return;
    const width = canvas.width / DRAWING_SCALE;
    const height = canvas.height / DRAWING_SCALE;
    const [x, y] = points[0];
    context.beginPath();
    if (points.length === 1) {
      context.arc(x * width, y * height, context.lineWidth / 2, 0, 2 * Math.PI);
      context.fill();
      return;
    }
    context.moveTo(x * width, y * height);
    for (let i = 1; i < points.length; i += 1) {
      const [nextX, nextY] = points[i];
      context.lineTo(nextX * width, nextY * height);
    }
    context.stroke();
  }

  function atDrawingLimit() {
    return strokes.length >= MAX_STROKES || pointCount >= MAX_DRAWING_POINTS;
  }

  function refreshDrawingControls(message = "") {
    canvas.setAttribute("aria-label", `Pencil work, ${strokes.length} ${strokes.length === 1 ? "stroke" : "strokes"}`);
    if (readOnly) return;
    undo.disabled = clear.disabled = strokes.length === 0;
    const notice = atDrawingLimit()
      ? "Drawing limit reached. Undo a stroke or clear the drawing to add more."
      : message;
    if (status.textContent !== notice) status.textContent = notice;
  }

  function refreshMode() {
    textField.hidden = mode !== "text";
    pencilField.hidden = mode !== "pencil";
    prepareDrawing();
  }

  function changed() {
    onChange?.(mode === "text"
      ? { mode, text: textarea.value }
      : { mode, strokes: strokes.map((stroke) => stroke.map(([x, y]) => [x, y])) });
  }

  function addPoints(event) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const points = active.points;
    const limit = Math.min(MAX_STROKE_POINTS, MAX_DRAWING_POINTS - pointCount);
    const samples = event.getCoalescedEvents?.() ?? [];
    for (const { clientX, clientY } of [...samples, event]) {
      if (points.length >= limit) break;
      const x = coordinate((clientX - bounds.left) / bounds.width * DRAWING_SCALE);
      const y = coordinate((clientY - bounds.top) / bounds.height * DRAWING_SCALE);
      const previous = points[points.length - 1];
      if (previous?.[0] === x && previous[1] === y) continue;
      const point = [x, y];
      points.push(point);
      draw(previous ? [previous, point] : [point]);
    }
  }

  function finishStroke() {
    if (!active) return false;
    const { pointerId, points } = active;
    active = null;
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
    if (!points.length) return false;
    strokes.push(points);
    pointCount += points.length;
    refreshDrawingControls(points.length === MAX_STROKE_POINTS
      ? "Stroke limit reached. Start another stroke to continue."
      : "");
    return true;
  }

  if (!readOnly) {
    select.addEventListener("change", () => {
      finishStroke();
      mode = select.value;
      refreshMode();
      changed();
    });
    textarea.addEventListener("input", () => {
      const text = limitWorkText(textarea.value);
      if (textarea.value !== text) textarea.value = text;
      changed();
    });
    canvas.addEventListener("pointerdown", (event) => {
      prepareDrawing();
      if (event.button !== 0 || active || !context || atDrawingLimit()) return;
      canvas.setPointerCapture(event.pointerId);
      active = { pointerId: event.pointerId, points: [] };
      refreshDrawingControls();
      addPoints(event);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (active?.pointerId === event.pointerId) addPoints(event);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      canvas.addEventListener(type, (event) => {
        if (active?.pointerId !== event.pointerId) return;
        if (type === "pointerup") addPoints(event);
        if (finishStroke()) changed();
      });
    }
    undo.addEventListener("click", () => {
      finishStroke();
      if (!strokes.length) return;
      pointCount -= strokes.pop().length;
      context?.clearRect(0, 0, canvas.width, canvas.height);
      strokes.forEach(draw);
      refreshDrawingControls();
      changed();
    });
    clear.addEventListener("click", () => {
      finishStroke();
      if (!strokes.length) return;
      strokes.length = 0;
      pointCount = 0;
      context?.clearRect(0, 0, canvas.width, canvas.height);
      refreshDrawingControls();
      changed();
    });
  }

  panel.addEventListener("toggle", () => {
    if (panel.open) prepareDrawing();
    else if (finishStroke()) changed();
  });
  refreshMode();
  refreshDrawingControls();
  container.append(panel);
  return panel;
}
