"use strict";

(() => {
  const controls = [
    "[data-tooltip]", "button", "a[href]", "input:not([type=hidden])", "select", "textarea", "summary",
    "[role=button]", "[role=link]", "[role=tab]", "[role=menuitem]", "[role=checkbox]", "[role=radio]",
    "[role=switch]", "[role=combobox]",
  ].join(", ");
  const actionHints = {
    library: "Browse your courses and shared practice.",
    "personal-modules": "Organize courses and participants in your personal modules.",
    "archive-personal-course": "Pause access to this course and keep its saved work.",
    "restore-personal-course": "Make this archived course available again.",
    "restore-course": "Restore access to this archived course.",
    "edit-module": "Set the module name, materials, and courses.",
    "teacher-results": "Review exam scores, retakes, and recorded game activity.",
    "teacher-insights": "Get teaching suggestions based on class-level results.",
    "teacher-reload": "Use your plan’s available refill for classroom intake credits.",
    "use-teacher-proposal": "Apply the suggested module name and source to the setup form.",
    "fund-teacher": "Add the credits needed for this teacher plan purchase.",
    "buy-teacher": "Review the credit cost and activate the annual teacher plan.",
    "buy-teacher-monthly": "Review the credit cost for the next 30 days of teacher access.",
    "upgrade-teacher": "Apply eligible monthly payments toward annual access and see any credit refund.",
    "accept-module-quote": "Review the quoted credit cost for one additional module.",
    "module-tests": "Create, print, or assign tests from this module.",
    "manage-online-tests": "Review submissions, grade tests, and return scores.",
    "assign-online-test": "Choose a classroom and settings for this online test.",
    "assigned-tests": "Open tests assigned to you and review returned scores.",
    credits: "View your balance, add credits, and see prepaid plans.",
    "district-rates": "Compare district subscription allowances and rates.",
    membership: "Review the credit cost for 30 days of plan access.",
    "billing-portal": "Open billing to manage your existing subscription.",
    "resume-payment": "Reopen checkout for this order.",
    "copy-room-code": "Copy the student signup code to your clipboard.",
    "unassign-course": "Remove this course from the current classroom assignment.",
    "resume-attempt": "Continue this exam attempt from where you left off.",
    pause: "Pause the attempt and any running exam timer.",
    "clear-answer": "Remove your selected answers for this question.",
    grade: "Check your answer and review the explanation.",
    "submit-exam": "Finish the attempt and see your results and study plan.",
  };
  const controlHints = [
    ['[data-action="edit-module"][data-id="new"]', "Set up a module to organize classroom courses."],
    ['[data-action="module-archive"][data-mode="archive"], [data-action="personal-module-status"][data-mode="archive"]',
      "Archive the module and keep its saved courses and results."],
    ['[data-action="module-archive"][data-mode="reactivate"], [data-action="personal-module-status"][data-mode="reactivate"]',
      "Restore access to this archived module."],
    ['[data-action="start"][data-timed="true"]', "Start a practice exam with a countdown."],
    ['[data-action="start"][data-timed="false"]', "Start a practice exam without a timer."],
    ['[data-admin-tab="errors"]', "Review recorded browser and server errors."],
    ['[data-admin-tab="audit"]', "Review recorded administrative actions."],
    ['[data-admin-tab="modules"]', "Review extra module requests and send quotes."],
    ["[data-copy-error]", "Copy the error report to your clipboard."],
    ['[data-admin-user][data-suspend="true"]', "Suspend this account’s access."],
    ['[data-admin-user][data-suspend="false"]', "Restore this account’s access."],
    ['[data-admin-user][data-role="support"]', "Grant this account support access."],
    ['[data-admin-user][data-role="learner"]', "Remove support access from this account."],
    ["[data-revoke]", "Disable this signup code for future use."],
    ["[data-submit-assigned]", "Turn in your answers to the teacher."],
    ["[data-leave-test]", "Save your answers and leave the test."],
    ['input[name="signup_code"]', "Enter an invite code or a classroom code from your teacher."],
    ['#teacher-guide [name="goals"]', "Describe what students should learn. Leave out student names."],
    ['#edit-teacher-module [name="course_id"]', "Choose whether to include this course in the module."],
    ['#credit-pack [name="quantity"]', "Enter the number of credit packs to add."],
    ['#credit-pack button[type="submit"]', "Continue with the number of credit packs shown above."],
    ['[data-run="keys"]', "Open the Signal Run keyboard controls."],
    ['[data-run="locker"]', "Choose gear or return to an unlocked route."],
    ['[data-run="equip"]', "Equip this item for Signal Run."],
    ['[data-arena="lobby"]', "Return to the Arena lobby."],
    ['[data-arena="forfeit"]', "End the current match."],
    ["[data-fire]", "Fire at this answer target."],
    ['input:is([name="answer"], [name="assigned-answer"], [name="arena-answer"]):is([type="radio"], [type="checkbox"])',
      "Select this answer choice."],
  ];

  const tooltip = document.createElement("div");
  tooltip.id = "studybudy-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.style.overflowWrap = "anywhere";
  tooltip.hidden = true;
  let anchor = null;
  let hovered = null;
  let focused = null;
  let keyboard = true;
  let timer;

  const clean = (text) => (text || "").replace(/\s+/g, " ").trim();
  const ids = (element, attribute) => (element.getAttribute(attribute) || "").split(/\s+/).filter(Boolean);
  const referencedText = (element, attribute) => clean(ids(element, attribute).map((id) =>
    id === tooltip.id ? "" : document.getElementById(id)?.textContent).join(" "));

  function controlAt(node) {
    if (!(node instanceof Element) || node.closest("canvas, [inert]")) return null;
    const target = node.closest(controls) || node.closest("label")?.control;
    return target?.matches(controls) ? target : null;
  }

  function labelText(element) {
    const copy = element.cloneNode(true);
    copy.querySelectorAll("[hidden], [aria-hidden=true], input, select, textarea, svg, small").forEach((part) => part.remove());
    return clean(copy.textContent) || clean(copy.querySelector("img[alt]")?.alt);
  }

  function hint(target) {
    const contextual = clean(target.dataset.tooltip) ||
      controlHints.find(([selector]) => target.matches(selector))?.[1] ||
      (target.matches('.question-grid [data-action="move"]') ? `Go to question ${Number(target.dataset.index) + 1}.` : "") ||
      (Object.hasOwn(actionHints, target.dataset.action) ? actionHints[target.dataset.action] : "");
    if (contextual) return { text: contextual, describe: true };

    const labels = Array.from(target.labels || []);
    const help = referencedText(target, "aria-describedby") || clean(labels.map((label) => label.querySelector("small")?.textContent).join(" "));
    const buttonValue = target.matches('input:is([type="button"], [type="submit"], [type="reset"])') ? target.value : "";
    const name = referencedText(target, "aria-labelledby") || clean(target.getAttribute("aria-label")) ||
      clean(labels.map(labelText).join(" ")) || labelText(target) || clean(buttonValue) ||
      clean(target.getAttribute("placeholder") || target.getAttribute("alt"));
    const text = help || name;
    return { text: text.length > 140 ? `${text.slice(0, 139).trimEnd()}…` : text, describe: false };
  }

  function close() {
    if (anchor) {
      visibility.unobserve(anchor);
      const descriptions = ids(anchor, "aria-describedby");
      if (descriptions.includes(tooltip.id)) {
        const remaining = descriptions.filter((id) => id !== tooltip.id);
        if (remaining.length) anchor.setAttribute("aria-describedby", remaining.join(" "));
        else anchor.removeAttribute("aria-describedby");
      }
    }
    anchor = null;
    tooltip.hidden = true;
  }

  function dismiss() {
    clearTimeout(timer);
    hovered = focused = null;
    close();
  }

  function position() {
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    if (!anchor.isConnected || !rect.width || !rect.height ||
        rect.bottom <= 0 || rect.top >= height || rect.right <= 0 || rect.left >= width) {
      dismiss();
      return;
    }
    const box = tooltip.getBoundingClientRect();
    const left = Math.max(8, Math.min(width - box.width - 8, rect.left + (rect.width - box.width) / 2));
    const below = rect.bottom + 7;
    const top = below + box.height + 8 <= height ? below : Math.max(8, rect.top - box.height - 7);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  const visibility = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.target === anchor && !entry.isIntersecting)) dismiss();
  });

  function show(target) {
    if (!target?.isConnected || !target.getClientRects().length) return;
    const { text, describe } = hint(target);
    if (!text) return;
    anchor = target;
    const fullscreen = document.fullscreenElement;
    const container = target.closest("dialog[open]") ||
      (fullscreen?.contains(target) && fullscreen !== document.documentElement ? fullscreen : document.body);
    container.append(tooltip);
    tooltip.textContent = text;
    if (describe) {
      const descriptions = ids(target, "aria-describedby");
      if (!descriptions.includes(tooltip.id)) target.setAttribute("aria-describedby", [...descriptions, tooltip.id].join(" "));
    }
    tooltip.hidden = false;
    visibility.observe(target);
    position();
  }

  function update(delay = 0, linger = false) {
    clearTimeout(timer);
    const target = hovered || focused;
    if (target === anchor) return;
    if (!linger) close();
    if (!delay) show(target);
    else timer = setTimeout(() => { close(); show(target); }, delay);
  }

  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch" || event.buttons || event.target === tooltip) return;
    const target = controlAt(event.target);
    if (!target || target === controlAt(event.relatedTarget)) return;
    hovered = target;
    update(220);
  });
  document.addEventListener("pointerout", (event) => {
    if (event.pointerType === "touch" || !hovered || hovered !== controlAt(event.target) ||
        hovered === controlAt(event.relatedTarget) || event.relatedTarget === tooltip) return;
    hovered = null;
    update(140, true);
  });
  tooltip.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "touch" || !anchor) return;
    hovered = anchor;
    update();
  });
  tooltip.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "touch" || !anchor || controlAt(event.relatedTarget) === anchor) return;
    hovered = null;
    update(140, true);
  });
  document.addEventListener("focusin", (event) => {
    const target = controlAt(event.target);
    if (!keyboard || target !== event.target || !target.matches(":focus-visible")) return;
    focused = target;
    if (hovered !== target) hovered = null;
    update();
  });
  document.addEventListener("focusout", (event) => {
    if (event.target !== focused) return;
    focused = null;
    update();
  });
  document.addEventListener("pointerdown", () => {
    keyboard = false;
    dismiss();
  }, { capture: true, passive: true });
  document.addEventListener("click", dismiss, true);
  document.addEventListener("keydown", (event) => {
    keyboard = event.key !== "Escape";
    if (!keyboard) dismiss();
  }, true);
  document.addEventListener("fullscreenchange", dismiss);
  window.addEventListener("blur", dismiss);
  window.addEventListener("resize", position);
  window.addEventListener("scroll", position, { capture: true, passive: true });
})();
