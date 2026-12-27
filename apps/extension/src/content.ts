import { detectState, isEligibleUrl } from "./detect.ts";
import { SELECTORS } from "./selectors.ts";

declare global { interface Window { __cvoLoaded?: boolean } }

const visible = (el: unknown) => (el as Element).checkVisibility?.({ visibilityProperty: true }) ?? true;

if (!window.__cvoLoaded) {
  window.__cvoLoaded = true;
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (msg?.type === "probe") {
      reply({ eligible: isEligibleUrl(location.href), state: detectState(document, visible) });
    } else if (msg?.type === "diagnose") {
      // Untuk validasi selector. Hanya jumlah match dan atribut tombol di area composer; tanpa teks.
      const count = (s: string) => document.querySelectorAll(s).length;
      const composer = SELECTORS.composer.map((s) => document.querySelector(s)).find(Boolean);
      const buttons = Array.from(composer?.closest("fieldset")?.querySelectorAll("button") ?? [])
        .map((b) => ({ ariaLabel: b.getAttribute("aria-label"), testId: b.getAttribute("data-testid") }));
      reply({
        validatedOn: SELECTORS.validatedOn,
        composer: SELECTORS.composer.map((s) => [s, count(s)]),
        generating: SELECTORS.generating.map((s) => [s, count(s)]),
        composerButtons: buttons,
      });
    }
  });
}
