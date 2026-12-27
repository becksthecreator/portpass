"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type TouchEvent as ReactTouchEvent } from "react";

export type NavSubsection = { slug: string; name: string; href: string; live: number | null };
export type NavSection = { slug: string; name: string; href: string; live: number | null; subsections: NavSubsection[] };

// The header's section navigation (round 5, §2 and §3). Both halves read
// the same tree the server built from the categories table:
//  - ≥1024px: one "Browse" trigger (pre-ads audit, 24 Nov: it read
//    "Sports & Fitness" while that was the only live section); hover or
//    click opens a dropdown of every live section, each with "All
//    <section> →" and its subsections (live count or "Soon"), then the
//    other industries, "Your industry isn't listed?" and "Book a free
//    First Look" (Adon's fix 2, 8 Dec 2026). Enter
//    opens, Esc closes, Tab cycles inside the open panel, aria-expanded
//    tracks it. The panels are in the DOM (hidden) so crawlers still see
//    every section and subsection link in the header.
//  - below: a "Browse" button opening a bottom sheet -- the sections as big
//    rows, each expanding to its subsections with "All <section> →" first.
//    It closes on the X, a swipe down, Esc, or the Back button: opening
//    pushes a history entry, so Back pops it instead of leaving the page.
// `tide` (brief 22, M4): on a main public page the links to the sections,
// Pricing and About carry the "tide" transition type (the Tide Wipe).
const TIDE_TYPES = ["tide"];

export function SiteNav({ sections, tide = false }: { sections: NavSection[]; tide?: boolean }) {
  const types = tide ? TIDE_TYPES : undefined;
  return (
    <>
      <DesktopNav sections={sections} types={types} />
      <BrowseSheet sections={sections} types={types} />
    </>
  );
}

// The last row of Browse by industry (8 Dec 2026): an industry that isn't
// one of the 16, in a few words, on /industries.
// Then the one main action, "Book a free First Look" (Adon's fix 2).
function NotListed({ className, tabIndex }: { className: string; tabIndex?: number }) {
  return (
    <div className={className}>
      <p><strong>Your industry isn&rsquo;t listed?</strong></p>
      <Link href="/industries#not-listed" tabIndex={tabIndex}>Tell us <span aria-hidden="true">→</span></Link>
      <Link className="nav-first-look" href="/apply" tabIndex={tabIndex}>Book a free First Look <span aria-hidden="true">→</span></Link>
    </div>
  );
}

// "N open" only where an industry has businesses; nothing otherwise.
function openTag(live: number | null): string | null {
  return live !== null && live > 0 ? `${live} open` : null;
}

function liveTag(live: number | null): string | null {
  if (live === null) return null;
  return live > 0 ? String(live) : "Soon";
}

// ---- desktop ---------------------------------------------------------------

// Which panel is open and how it got there: a hover-opened panel closes
// when the pointer leaves and turns into a click-opened one if clicked
// (so hovering then clicking never snaps it shut -- also what a tap on a
// touch laptop does, since it fires mouseenter then click); a click-opened
// panel stays until a click elsewhere, Esc, another trigger or navigation.
type OpenPanel = { slug: string; by: "hover" | "click" } | null;

function DesktopNav({ sections, types }: { sections: NavSection[]; types?: string[] }) {
  const [open, setOpen] = useState<OpenPanel>(null);
  const closeTimer = useRef<number | null>(null);
  const rootRef = useRef<HTMLElement>(null);
  const pathname = usePathname();

  useEffect(() => setOpen(null), [pathname]);

  useEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    const onDoc = (event: MouseEvent) => {
      if (root && !root.contains(event.target as Node)) setOpen(null);
    };
    // Esc closes from anywhere on the page; if focus was inside the nav it
    // returns to the trigger that owns the panel.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const trigger = root?.querySelector<HTMLButtonElement>(".nav-item.is-open .nav-trigger") ?? null;
      const focusInside = Boolean(root && document.activeElement && root.contains(document.activeElement));
      setOpen(null);
      if (focusInside) trigger?.focus();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const cancelClose = () => {
    if (closeTimer.current !== null) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = window.setTimeout(() => setOpen((current) => (current?.by === "hover" ? null : current)), 160);
  };

  const isOpen = open !== null;
  return (
    <nav className="site-shell-nav" aria-label="Categories" ref={rootRef}>
      <NavItem
        isOpen={isOpen}
        onHoverOpen={() => {
          cancelClose();
          setOpen((current) => current ?? { slug: "browse", by: "hover" });
        }}
        onHoverLeave={scheduleClose}
        onToggle={() => {
          cancelClose();
          setOpen((current) => {
            if (!current) return { slug: "browse", by: "click" };
            if (current.by === "hover") return { slug: "browse", by: "click" };
            return null;
          });
        }}
      >
        <p className="nav-panel-heading">Browse by industry</p>
        {/* All 16 in list order (Adon's spec); one with businesses shows
            "N open" and its live subsections (Sports & fitness: Football /
            Soccer). */}
        <ul className="nav-panel-list nav-panel-industries">
          {sections.map((section) => (
            <li key={section.slug} className={section.subsections.length > 0 ? "nav-panel-industry-live" : undefined}>
              {/* An open industry's link goes to its section page, as the
                  old "All <section>" row did (scripts/motion/check.mjs
                  clicks it for the Tide Wipe). */}
              <Link className={section.live !== 0 ? "nav-panel-all" : undefined} href={section.href} tabIndex={isOpen ? 0 : -1} transitionTypes={types}>
                {section.name}
                {openTag(section.live) && <small>{openTag(section.live)}</small>}
              </Link>
              {section.subsections.length > 0 && (
                <ul className="nav-panel-subs">
                  {section.subsections.map((sub) => (
                    <li key={sub.slug}>
                      <Link href={sub.href} tabIndex={isOpen ? 0 : -1} transitionTypes={types}>
                        {sub.name}
                        {liveTag(sub.live) && <small>{liveTag(sub.live)}</small>}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <NotListed className="nav-panel-soon" tabIndex={isOpen ? 0 : -1} />
      </NavItem>
    </nav>
  );
}

function NavItem({ isOpen, onHoverOpen, onHoverLeave, onToggle, children }: { isOpen: boolean; onHoverOpen: () => void; onHoverLeave: () => void; onToggle: () => void; children: ReactNode }) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = "nav-panel-browse";

  // Tab and the arrows stay inside the open panel; Esc is handled once,
  // at document level, by DesktopNav.
  function onKeyDown(event: ReactKeyboardEvent) {
    if (!isOpen) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        onToggle();
      }
      return;
    }
    const focusables = [triggerRef.current, ...Array.from(panelRef.current?.querySelectorAll<HTMLElement>("a[href]") ?? [])].filter((el): el is HTMLElement => el !== null);
    if (!focusables.length) return;
    const index = focusables.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Tab") {
      if (event.shiftKey && index <= 0) {
        event.preventDefault();
        focusables[focusables.length - 1].focus();
      } else if (!event.shiftKey && index === focusables.length - 1) {
        event.preventDefault();
        focusables[0].focus();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusables[Math.min(index + 1, focusables.length - 1)].focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusables[Math.max(index - 1, 0)].focus();
    }
  }

  return (
    <div className={`nav-item${isOpen ? " is-open" : ""}`} onMouseEnter={onHoverOpen} onMouseLeave={onHoverLeave} onKeyDown={onKeyDown}>
      <button ref={triggerRef} type="button" className="nav-trigger" aria-expanded={isOpen} aria-controls={panelId} aria-haspopup="true" onClick={onToggle}>
        Browse <span className="nav-caret" aria-hidden="true">▾</span>
      </button>
      <div className="nav-panel" id={panelId} ref={panelRef} hidden={!isOpen}>
        {children}
      </div>
    </div>
  );
}

// ---- phone and tablet ------------------------------------------------------

const SHEET_STATE_KEY = "portpassBrowseSheet";

function sheetInHistory(): boolean {
  const state = typeof window === "undefined" ? null : (window.history.state as Record<string, unknown> | null);
  return Boolean(state && state[SHEET_STATE_KEY]);
}

function BrowseSheet({ sections, types }: { sections: NavSection[]; types?: string[] }) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [dragY, setDragY] = useState(0);
  const dragStart = useRef<number | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const lastPath = useRef(pathname);

  // The sheet is a history entry: opening pushes one, Back pops it (and
  // closes the sheet), and the X / a swipe go back the same way so the
  // history never holds a stale "sheet open" entry. Arriving back on the
  // page the sheet was opened from reopens it, so the next Back closes it
  // instead of leaving the page.
  const openSheet = () => {
    window.history.pushState({ [SHEET_STATE_KEY]: true }, "");
    setOpen(true);
  };
  const closeSheet = useCallback(() => {
    if (sheetInHistory()) window.history.back();
    else setOpen(false);
  }, []);

  useEffect(() => {
    const sync = () => setOpen(sheetInHistory());
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  useEffect(() => {
    if (lastPath.current !== pathname) {
      lastPath.current = pathname;
      setOpen(false);
    }
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      setDragY(0);
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSheet();
        return;
      }
      if (event.key === "Tab" && sheetRef.current) {
        const focusables = Array.from(sheetRef.current.querySelectorAll<HTMLElement>("a[href],button:not([disabled])")).filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const opener = openerRef.current;
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
      opener?.focus({ preventScroll: true });
    };
  }, [open, closeSheet]);

  const onTouchStart = (event: ReactTouchEvent) => {
    dragStart.current = event.touches[0].clientY;
  };
  const onTouchMove = (event: ReactTouchEvent) => {
    if (dragStart.current === null) return;
    setDragY(Math.max(0, event.touches[0].clientY - dragStart.current));
  };
  const onTouchEnd = () => {
    const travelled = dragY;
    dragStart.current = null;
    if (travelled > 90) closeSheet();
    else setDragY(0);
  };

  return (
    <>
      <button ref={openerRef} type="button" className="site-shell-browse-button" aria-haspopup="dialog" aria-expanded={open} onClick={openSheet}>
        Browse <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="sheet-root">
          <div className="sheet-backdrop" onClick={closeSheet} />
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Browse by industry" ref={sheetRef} style={dragY ? { transform: `translateY(${dragY}px)`, transition: "none" } : undefined}>
            <div className="sheet-head" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}>
              <span className="sheet-handle" aria-hidden="true" />
              <div className="sheet-title-row">
                <strong>Browse by industry</strong>
                <button ref={closeRef} type="button" className="sheet-close" aria-label="Close" onClick={closeSheet}>×</button>
              </div>
            </div>
            <ul className="sheet-list">
              {sections.map((section) => {
                if (section.live === 0) {
                  return (
                    <li key={section.slug}>
                      <Link className="sheet-industry" href={section.href} transitionTypes={types}>
                        <span className="sheet-section-name">{section.name}</span>
                      </Link>
                    </li>
                  );
                }
                const isExpanded = expanded === section.slug;
                const tag = openTag(section.live);
                return (
                  <li key={section.slug} className={isExpanded ? "is-open" : undefined}>
                    <button type="button" aria-expanded={isExpanded} aria-controls={`sheet-${section.slug}`} onClick={() => setExpanded(isExpanded ? null : section.slug)}>
                      <span className="sheet-section-name">{section.name}</span>
                      {tag && <small>{tag}</small>}
                      <span className="sheet-caret" aria-hidden="true">▾</span>
                    </button>
                    <div className="sheet-subs" id={`sheet-${section.slug}`} hidden={!isExpanded}>
                      <Link className="sheet-all" href={section.href} transitionTypes={types}>
                        All {section.name} <span aria-hidden="true">→</span>
                      </Link>
                      {section.subsections.map((sub) => (
                        <Link key={sub.slug} href={sub.href} transitionTypes={types}>
                          {sub.name}
                          {liveTag(sub.live) && <small>{liveTag(sub.live)}</small>}
                        </Link>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
            <NotListed className="sheet-soon" />
            <div className="sheet-foot">
              <Link href="/login">Sign in</Link>
              <Link href="/signup">Sign up</Link>
              <Link href="/pricing" transitionTypes={types}>Pricing</Link>
              <Link href="/business">For business</Link>
              <Link href="/about" transitionTypes={types}>About</Link>
              <Link href="/contact">Contact</Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
