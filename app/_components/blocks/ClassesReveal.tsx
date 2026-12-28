"use client";

import { useEffect } from "react";

// The classes layout's scroll motion: each tile, tab, step and statement
// slides in once as it comes into view. The content is visible by default:
// nothing is hidden until this has run and marked the page (cl-js), so
// without JavaScript, or for anyone who asks for reduced motion, the page is
// simply all there. Failsafes: everything shows before printing, and
// everything shows after a few seconds whatever happens, so no block can
// stay hidden (a full-page capture, a crawler, an observer that never
// fires).
const FAILSAFE_MS = 6000;

export function ClassesReveal() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>("main.cl");
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>(".cl-in"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add("is-in");
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    // Anything already on screen shows at once, without waiting.
    const viewport = window.innerHeight;
    for (const item of items) {
      if (item.getBoundingClientRect().top < viewport * 0.92) item.classList.add("is-in");
      else observer.observe(item);
    }
    const revealAll = () => {
      for (const item of items) item.classList.add("is-in");
      observer.disconnect();
    };
    const failsafe = window.setTimeout(revealAll, FAILSAFE_MS);
    window.addEventListener("beforeprint", revealAll);
    root.classList.add("cl-js");
    return () => {
      observer.disconnect();
      window.clearTimeout(failsafe);
      window.removeEventListener("beforeprint", revealAll);
    };
  }, []);
  return null;
}
