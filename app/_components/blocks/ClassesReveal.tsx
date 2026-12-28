"use client";

import { useEffect } from "react";

// The classes layout's scroll motion: each tile, tab, step and statement
// slides in once as it comes into view. Nothing is hidden until this has
// run, so without JavaScript, or for anyone who asks for reduced motion,
// the page is simply all there.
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
    root.classList.add("cl-js");
    return () => observer.disconnect();
  }, []);
  return null;
}
