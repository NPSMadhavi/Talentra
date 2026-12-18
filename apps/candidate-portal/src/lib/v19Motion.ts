const EASE = "cubic-bezier(.22,1,.36,1)";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function v19Animate(
  el: Element | null | undefined,
  from: Keyframe,
  duration: number,
  delay = 0,
  easing = EASE,
) {
  if (!el || typeof el.animate !== "function" || prefersReducedMotion()) return;
  try {
    el.animate([from, {}], { duration, delay, easing, fill: "backwards" });
  } catch {
    // Ignore WAAPI errors on unsupported browsers
  }
}

export function v19AnimateWords(container: HTMLElement | null, startDelay = 120): number {
  if (!container || prefersReducedMotion()) return startDelay;
  const targets = container.querySelectorAll<HTMLElement>("[data-v19-words]");
  let idx = 0;
  targets.forEach((el) => {
    const words = el.querySelectorAll<HTMLElement>(".wd");
    if (words.length > 0) {
      words.forEach((w) => {
        v19Animate(
          w,
          { opacity: 0, transform: "translateY(40%)", filter: "blur(4px)" },
          850,
          startDelay + idx++ * 75,
        );
      });
    } else {
      v19Animate(el, { opacity: 0, transform: "translateY(12px)" }, 850, startDelay + idx++ * 75);
    }
  });
  return startDelay + idx * 75;
}

export function v19AnimateContainer(root: HTMLElement | null) {
  if (!root || prefersReducedMotion()) return;
  v19Animate(root, { opacity: 0 }, 700, 0, "cubic-bezier(.33,0,.2,1)");
  root.querySelectorAll<HTMLElement>("[data-v19-rise]").forEach((el) => {
    const delay = Number(el.dataset.v19Rise || 0);
    v19Animate(el, { opacity: 0, transform: "translateY(12px)" }, 850, delay);
  });
  root.querySelectorAll<HTMLElement>("[data-v19-step-dot]").forEach((el, i) => {
    v19Animate(el, { opacity: 0, transform: "scale(.6)" }, 600, 150 + i * 100);
  });
  v19AnimateWords(root, 120);
}
