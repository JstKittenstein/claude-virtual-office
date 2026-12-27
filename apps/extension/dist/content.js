"use strict";
(() => {
  // src/selectors.ts
  var SELECTORS = {
    validatedOn: null,
    /** Bukti halaman chat siap dipakai. Tanpa ini status = unknown. */
    composer: ['[data-testid="chat-input"]', 'fieldset div.ProseMirror[contenteditable="true"]'],
    /** Bukti sedang generating. */
    generating: ['button[aria-label="Stop response"]', 'button[aria-label="Stop Response"]', '[data-is-streaming="true"]']
  };

  // src/detect.ts
  function detectState(dom, isVisible) {
    const present = (list) => list.some((s) => Array.from(dom.querySelectorAll(s)).some(isVisible));
    if (present(SELECTORS.generating)) return "working";
    if (present(SELECTORS.composer)) return "idle";
    return "unknown";
  }
  function isEligibleUrl(raw) {
    if (!raw) return false;
    try {
      const u = new URL(raw);
      if (u.protocol !== "https:" || u.hostname !== "claude.ai") return false;
      return u.pathname === "/" || /^\/(new|chat|project)(\/|$)/.test(u.pathname);
    } catch {
      return false;
    }
  }

  // src/content.ts
  var visible = (el) => el.checkVisibility?.({ visibilityProperty: true }) ?? true;
  if (!window.__cvoLoaded) {
    window.__cvoLoaded = true;
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (sender.id !== chrome.runtime.id) return;
      if (msg?.type === "probe") {
        reply({ eligible: isEligibleUrl(location.href), state: detectState(document, visible) });
      } else if (msg?.type === "diagnose") {
        const count = (s) => document.querySelectorAll(s).length;
        const composer = SELECTORS.composer.map((s) => document.querySelector(s)).find(Boolean);
        const buttons = Array.from(composer?.closest("fieldset")?.querySelectorAll("button") ?? []).map((b) => ({ ariaLabel: b.getAttribute("aria-label"), testId: b.getAttribute("data-testid") }));
        reply({
          validatedOn: SELECTORS.validatedOn,
          composer: SELECTORS.composer.map((s) => [s, count(s)]),
          generating: SELECTORS.generating.map((s) => [s, count(s)]),
          composerButtons: buttons
        });
      }
    });
  }
})();
