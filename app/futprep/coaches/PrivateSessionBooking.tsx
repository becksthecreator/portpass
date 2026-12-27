"use client";

import { FormEvent, useMemo, useState } from "react";
import { byDateAndTime, countWord, MAX_EXTRA_CHILDREN, timeLabel } from "@/lib/privateSessionForm";
import { PrivacyNote } from "@/app/_components/PrivacyNote";
import { dayNote, workingDaysLabel } from "@/lib/workingDays";
import { SlotCalendar } from "./SlotCalendar";
import steamerStyles from "./SteamerLeft.module.css";
import "./booking-easy.css";

export type BookingSlot = { id: number; date: string; startTime: string; endTime: string; location: string };
// blockedDates (brief 31, C2): the coach's days away, as plain dates.
export type BookingCoach = { id: number; displayName: string; slots: BookingSlot[]; workingDays?: number[]; blockedDates?: string[] };
// Brief 31 (C4): Futprep's places that take private sessions.
export type BookingPlace = { id: number; name: string };
export type BookingService = {
  slug: string; name: string; priceCents: number | null; priceUnit: string | null; kind: "session" | "party"; durationMinutes: number;
  // Brief 13: tiers priced per child. A group is 4 to 8 children at a
  // price each; the others are a price for a set number of children.
  minChildren?: number; maxChildren?: number; perChildCents?: number | null;
};

// "$120 · $60 per child", "$35 per child · 4–8 children", "$80".
function priceLine(s: BookingService): string {
  if (s.priceCents === null) return "";
  if (s.priceUnit === "per_child") return `${money(s.priceCents)} per child · ${s.minChildren ?? 4}–${s.maxChildren ?? 8} children`;
  if ((s.minChildren ?? 1) > 1 && s.perChildCents) return `${money(s.priceCents)} · ${money(s.perChildCents)} per child`;
  return money(s.priceCents);
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayLabel = (iso: string) => DAY.format(new Date(`${iso}T12:00:00Z`));
const money = (cents: number | null) => (cents === null ? "" : `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`);

// Request a private session or a party (brief 06 v2, Part B): the service
// and its price, a coach, and one of the coach's open times -- or a
// suggested time when none suits. It is a request until the coach
// accepts; the reference (FP-S0007) is numbered like the business's
// payment requests.
export type BookingAttribution = { utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; referrerHost: string | null; viaPortpass: boolean };

export function PrivateSessionBooking({
  coaches, services, schemaReady, preferredCoachId, preferredServiceSlug, defaultKind = "session", triggerLabel = "Book a private session →", inline = false, attribution, places = [],
}: {
  coaches: BookingCoach[]; services: BookingService[]; schemaReady: boolean; preferredCoachId?: number; defaultKind?: "session" | "party"; triggerLabel?: string;
  // Brief 29, part D: /futprep/book opens the form on the page itself, with
  // a coach and a service already chosen, and passes on where the link came
  // from (brief 05's attribution).
  preferredServiceSlug?: string | null; inline?: boolean; attribution?: BookingAttribution | null;
  places?: BookingPlace[];
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [sentChild, setSentChild] = useState("");
  const firstService = (preferredServiceSlug ? services.find((s) => s.slug === preferredServiceSlug) : undefined) ?? services.find((s) => s.kind === defaultKind) ?? services[0] ?? null;
  const [serviceSlug, setServiceSlug] = useState<string>(firstService?.slug ?? "");
  const [coachId, setCoachId] = useState<number | null>(preferredCoachId ?? null);
  const [pickingCoach, setPickingCoach] = useState(!coaches.some((c) => c.id === preferredCoachId));
  const firstDate = (id: number | null) => coaches.find((c) => c.id === id)?.slots[0]?.date ?? null;
  const [date, setDate] = useState<string | null>(() => firstDate(preferredCoachId ?? null));
  const [slotId, setSlotId] = useState<number | null>(null);
  const [children, setChildren] = useState(4);
  const [age, setAge] = useState<number | null>(null);
  const [otherAge, setOtherAge] = useState(false);
  const [extras, setExtras] = useState<Array<{ name: string; age: string }>>([]);
  const [details, setDetails] = useState(false);
  const [suggestedDate, setSuggestedDate] = useState("");
  const [place, setPlace] = useState<string>(places[0] ? String(places[0].id) : "suggest");
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const service = services.find((s) => s.slug === serviceSlug) ?? null;
  const coach = coaches.find((c) => c.id === coachId) ?? null;
  const slots = useMemo(() => [...(coach?.slots ?? [])].sort(byDateAndTime((s: BookingSlot) => s.date, (s) => s.startTime)), [coach]);
  // Bex, 11 Dec 2026: a coach with open times is booked from a calendar of
  // those times only; a coach with none (or "any coach") keeps
  // suggest-a-time.
  const useCalendar = slots.length > 0;
  const daySlots = slots.filter((slot) => slot.date === date);
  const slot = slots.find((s) => s.id === slotId) ?? null;
  // Brief 29, part C: a suggested date must be one of the coach's working
  // days; brief 31 (C2, C3): never a day the coach is away, and a coach with
  // no days set confirms a time. The API enforces the same rules; these are
  // the gentle messages first.
  const workingDays = coach?.workingDays ?? [];
  const note = coach && !useCalendar ? dayNote({ name: coach.displayName, workingDays, blockedDates: coach.blockedDates ?? [] }, suggestedDate || null) : null;
  const dayOff = note && note.kind !== "confirm" ? note.message : "";
  const confirmNote = note?.kind === "confirm" ? note.message : "";
  const legacyType = service?.kind === "party" ? "birthday" : defaultKind === "party" ? "birthday" : "private_lesson";
  const variableChildren = service ? (service.maxChildren ?? 1) > (service.minChildren ?? 1) : false;
  const childrenCount = service ? (variableChildren ? Math.min(Math.max(children, service.minChildren ?? 1), service.maxChildren ?? 8) : service.minChildren ?? 1) : 1;
  const totalCents = service?.priceCents === null || service?.priceCents === undefined ? null : service.priceUnit === "per_child" ? service.priceCents * childrenCount : service.priceCents;
  // Short labels for the segmented service buttons: "30 min" when each
  // service has its own length, else its name.
  const lengthsDiffer = new Set(services.map((s) => s.durationMinutes)).size === services.length;
  const extraCount = extras.length;

  function chooseCoach(id: number | null) {
    setCoachId(id);
    setDate(firstDate(id));
    setSlotId(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (useCalendar && !slot) return setError("Pick a day, then a time.");
    if (age === null) return setError("Pick your child's age.");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    const childName = String(form.get("childName") ?? "").trim();
    try {
      const response = await fetch("/api/futprep/private-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: legacyType,
          serviceSlug: service?.slug ?? null,
          childrenCount: service ? childrenCount : null,
          preferredCoachId: coachId,
          availabilityId: slot ? slot.id : null,
          parentName: form.get("parentName"),
          parentEmail: form.get("parentEmail"),
          parentPhone: form.get("parentPhone"),
          childName,
          childAge: age,
          extraChildren: extras.map((child) => ({ name: child.name, age: Number(child.age) })),
          requestedDate: slot ? "" : form.get("requestedDate"),
          requestedStartTime: slot ? "" : form.get("requestedStartTime"),
          durationMinutes: service?.durationMinutes ?? Number(form.get("durationMinutes") ?? 60),
          locationId: !slot && place !== "suggest" ? Number(place) : null,
          locationPreference: !slot && place === "suggest" ? form.get("locationPreference") ?? "" : "",
          sessionGoal: form.get("sessionGoal") ?? "",
          notes: form.get("notes") ?? "",
          utmSource: attribution?.utmSource ?? null,
          utmMedium: attribution?.utmMedium ?? null,
          utmCampaign: attribution?.utmCampaign ?? null,
          referrerHost: attribution?.referrerHost ?? null,
          viaPortpass: attribution?.viaPortpass ?? false,
        }),
      });
      const data = (await response.json()) as { referenceCode?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Could not send your request.");
      setSentChild(childName.split(" ")[0] ?? "");
      setReference(data.referenceCode ?? "Sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send your request.");
    } finally {
      setBusy(false);
    }
  }

  const priceText = service && totalCents !== null ? money(totalCents) : "";
  const summary = slot && coach ? [dayLabel(slot.date), timeLabel(slot.startTime), coach.displayName, service ? `${service.durationMinutes} min` : "", priceText].filter(Boolean).join(" · ") : "";

  const body = <>
        {reference ? <div className="private-session-success">
          <span>Request mailed</span>
          <div className="request-mail-scene" aria-hidden="true">
            <div className="request-mail-card">
              <div className="request-mail-stamp">FP</div>
              <div className="request-mail-lines"><i/><i/><i/></div>
            </div>
            <div className={`request-mail-steamer ${steamerStyles.fromLeft}`}>
              <svg viewBox="0 0 220 120" role="presentation">
                <path className="request-steamer-hull" d="M28 75h154l-18 24H53z" />
                <rect className="request-steamer-deck" x="55" y="54" width="90" height="23" rx="4" />
                <rect className="request-steamer-cabin" x="84" y="34" width="48" height="22" rx="3" />
                <rect className="request-steamer-window" x="92" y="40" width="10" height="8" rx="1" />
                <rect className="request-steamer-window" x="109" y="40" width="10" height="8" rx="1" />
                <rect className="request-steamer-stack" x="61" y="24" width="15" height="34" rx="2" />
                <rect className="request-steamer-stack-cap" x="57" y="20" width="23" height="7" rx="2" />
                <circle className="request-steamer-wheel" cx="151" cy="80" r="17" />
                <path className="request-steamer-wheel-spokes" d="M151 64v32M135 80h32M140 69l22 22M162 69l-22 22" />
                <path className="request-steamer-mail" d="M94 59h28v16H94zM95 60l13 10 13-10" />
              </svg>
              <i className="request-steam-puff puff-one" />
              <i className="request-steam-puff puff-two" />
              <i className="request-steam-puff puff-three" />
            </div>
            <div className="request-mail-water"><i/><i/><i/></div>
          </div>
          <p className="tap-step is-done"><span>3</span>Done</p>
          <h2>On its way.</h2>
          <p>Your request has gone to the Futprep coaches. It is not confirmed until a coach accepts it; you will get an email with the time, place and how to pay.</p>
          <div className="request-reference">
            <small>Your reference</small>
            <strong>{reference}</strong>
            <span className="request-reference-full">Use it as the transfer reference if you pay by bank.</span>
          </div>
          {/* One clear next step (Bex, 11 Dec 2026). The name is not carried
              in the link: addresses end up in logs and analytics. */}
          <a className="book-next-step" href="/futprep/register">Register {sentChild || "your child"} for a class</a>
          {inline ? <a className="private-session-back" href="/futprep/coaches">Back to the coaches</a> : <button type="button" onClick={() => setOpen(false)}>Done</button>}
        </div> : <>
          {/* The page has its own heading; the drawer needs this one. */}
          {!inline && <>
            <span className="private-session-kicker">Futprep private sessions &amp; parties</span>
            <h2>{service?.kind === "party" ? "Book a football party." : "Book a private session."}</h2>
          </>}
          <p className="private-session-intro">Pick a day and a time, then tell us who&apos;s coming. A coach confirms before anything is booked.</p>
          {!schemaReady && <p className="private-session-warning">Booking is being connected. Please try again shortly.</p>}
          <form className="book-easy" onSubmit={submit}>
            <p className="tap-step"><span>1</span>Pick</p>
            {services.length > 1 && (
              <div className="book-field">
                <p className="book-label" id="book-length">{lengthsDiffer ? "Length" : "Session"}</p>
                <div className="book-segmented" role="group" aria-labelledby="book-length">
                  {services.map((s) => (
                    <button key={s.slug} type="button" aria-pressed={s.slug === serviceSlug} onClick={() => setServiceSlug(s.slug)}>
                      <strong>{lengthsDiffer ? `${s.durationMinutes} min` : s.name}</strong>
                      {s.priceCents !== null && <span>{priceLine(s)}</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {services.length === 0 && (
              <label><span>Request type</span><select name="requestType" defaultValue={legacyType}><option value="private_lesson">Private lesson</option><option value="birthday">Birthday session</option></select></label>
            )}
            {pickingCoach ? (
              <label><span>Coach</span>
                <select value={coachId ?? ""} onChange={(e) => chooseCoach(Number(e.target.value) || null)}>
                  <option value="">Any available coach</option>
                  {coaches.map((c) => <option value={c.id} key={c.id}>{c.displayName}{c.slots.length ? "" : " (suggest a time)"}</option>)}
                </select>
              </label>
            ) : coach && (
              <p className="book-coach">With <strong>{coach.displayName}</strong> <button type="button" className="book-link-button" onClick={() => setPickingCoach(true)}>change</button></p>
            )}

            {useCalendar ? (
              <>
                <div className="book-field">
                  <p className="book-label">Day</p>
                  <SlotCalendar key={coachId ?? 0} slots={slots} selected={date} onSelect={(d) => { setDate(d); setSlotId(null); }} />
                </div>
                <div className="book-field">
                  <p className="book-label" id="book-times">Times{date ? `: ${dayLabel(date)}` : ""}</p>
                  <div className="book-times" role="group" aria-labelledby="book-times">
                    {daySlots.length === 0 ? <p className="book-hint">Tap an open day to see its times.</p> : daySlots.map((s) => (
                      <button key={s.id} type="button" aria-pressed={s.id === slotId} onClick={() => setSlotId(s.id)}>{timeLabel(s.startTime)}</button>
                    ))}
                  </div>
                </div>
                <div className={`book-summary${slot ? " is-set" : ""}`} aria-live="polite">
                  {slot ? <>
                    <strong>{summary}</strong>
                    {slot.location && <span>{slot.location}</span>}
                    {extraCount > 0 && <span>{priceText ? `${priceText} is the price for one. ` : ""}The coach confirms the price for {countWord(extraCount + 1)}.</span>}
                  </> : <span>Pick a time to see your session here.</span>}
                </div>
              </>
            ) : (
              <div className="private-session-two">
                <label><span>Suggested date</span><input name="requestedDate" type="date" min={today} required value={suggestedDate} onChange={(e) => setSuggestedDate(e.target.value)} aria-invalid={dayOff ? true : undefined} /></label>
                {coach && workingDays.length > 0 && <p className="private-session-days">{coach.displayName} works {workingDaysLabel(workingDays)}.</p>}
                {dayOff && <p className="form-error" role="alert">{dayOff}</p>}
                {confirmNote && <p className="private-session-days">{confirmNote}</p>}
                <label><span>Suggested start time</span><input name="requestedStartTime" type="time" required /></label>
              </div>
            )}

            <p className="tap-step"><span>2</span>Who</p>
            <label><span>Your name</span><input name="parentName" autoComplete="name" required /></label>
            <label><span>Phone</span><input name="parentPhone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="242-555-0123" /></label>
            {/* Kept required: the reference and the coach's answer go by email. */}
            <label><span>Email</span><input name="parentEmail" type="email" inputMode="email" autoComplete="email" required /></label>
            <label><span>Child&apos;s first name</span><input name="childName" autoComplete="off" required /></label>
            <div className="book-field">
              <p className="book-label" id="book-age">Child&apos;s age</p>
              <div className="book-chips" role="group" aria-labelledby="book-age">
                {Array.from({ length: 12 }, (_, i) => i + 3).map((n) => (
                  <button key={n} type="button" aria-pressed={!otherAge && age === n} onClick={() => { setOtherAge(false); setAge(n); }}>{n}</button>
                ))}
                <button type="button" aria-pressed={otherAge} onClick={() => { setOtherAge(true); setAge(null); }}>Other</button>
              </div>
              {otherAge && <label className="book-other-age"><span>Age (1 to 18)</span><input type="number" inputMode="numeric" min="1" max="18" value={age ?? ""} onChange={(e) => setAge(Number(e.target.value) >= 1 && Number(e.target.value) <= 18 ? Number(e.target.value) : null)} /></label>}
            </div>

            {variableChildren && service && (
              <label><span>How many children?</span>
                <select value={childrenCount} onChange={(e) => setChildren(Number(e.target.value))}>
                  {Array.from({ length: (service.maxChildren ?? 8) - (service.minChildren ?? 4) + 1 }, (_, i) => (service.minChildren ?? 4) + i).map((count) => <option key={count} value={count}>{count} children</option>)}
                </select>
              </label>
            )}

            {!variableChildren && extras.map((child, index) => (
              <fieldset key={index} className="book-extra">
                <legend>Child {index + 2}</legend>
                <label><span>First name</span><input value={child.name} autoComplete="off" required onChange={(e) => setExtras((rows) => rows.map((row, i) => (i === index ? { ...row, name: e.target.value } : row)))} /></label>
                <label><span>Age</span><input type="number" inputMode="numeric" min="1" max="18" required value={child.age} onChange={(e) => setExtras((rows) => rows.map((row, i) => (i === index ? { ...row, age: e.target.value } : row)))} /></label>
                <button type="button" className="book-link-button" onClick={() => setExtras((rows) => rows.filter((_, i) => i !== index))}>Remove</button>
              </fieldset>
            ))}
            {!variableChildren && extras.length < MAX_EXTRA_CHILDREN && (
              <button type="button" className="book-add" onClick={() => setExtras((rows) => [...rows, { name: "", age: "" }])}>+ Add another child</button>
            )}

            <button type="button" className="book-details-toggle" aria-expanded={details} aria-controls="book-details" onClick={() => setDetails((d) => !d)}>
              {details ? "Hide details" : "Add details (optional)"}
            </button>
            <div id="book-details" className="book-details" hidden={!details}>
              {!service && (
                <label><span>Length</span><select name="durationMinutes" defaultValue="60"><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option><option value="90">90 minutes</option><option value="120">120 minutes</option></select></label>
              )}
              {!useCalendar && places.length > 0 && (
                <label><span>Where</span>
                  <select value={place} onChange={(e) => setPlace(e.target.value)}>
                    {places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    <option value="suggest">Suggest a place</option>
                  </select>
                </label>
              )}
              {!useCalendar && place === "suggest" && <label><span>Where would suit you?</span><input name="locationPreference" placeholder="Lyford Cay, home, other…" /></label>}
              <label><span>{service?.kind === "party" ? "About the party (how many children, the occasion)" : "What should the coach focus on?"}</span><textarea name="sessionGoal" rows={3} placeholder={service?.kind === "party" ? "Up to 15 children, a 7th birthday…" : "Confidence, first touch, shooting…"} /></label>
              <label><span>Anything else?</span><textarea name="notes" rows={2} /></label>
              <p className="private-session-days">Please don&apos;t put medical details here. Futprep&apos;s desk will ask for anything the coach needs to know.</p>
            </div>

            {!useCalendar && service && totalCents !== null && (
              <p className="private-session-price">
                Price: <strong>{money(totalCents)}</strong>
                {service.priceUnit === "per_child" ? ` (${money(service.priceCents)} per child × ${childrenCount})` : (service.minChildren ?? 1) > 1 && service.perChildCents ? ` (${money(service.perChildCents)} per child)` : ""}.
                {extraCount > 0 && ` That's for one: the coach confirms the price for ${countWord(extraCount + 1)}.`}
              </p>
            )}
            <p className="book-pay">Pay cash at the session or by bank transfer using your reference.</p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="private-session-submit" disabled={busy || !schemaReady || dayOff !== ""} type="submit">{busy ? "Sending…" : "Send request"}</button>
            <PrivacyNote childDetails />
          </form>
        </>}
  </>;

  // The full-page form (/futprep/book): no drawer, no motion, the same body.
  if (inline) return <section className="private-session-inline" aria-label="Request a Futprep session">{body}</section>;

  return <>
    <button className="private-session-trigger" type="button" onClick={() => setOpen(true)}>{triggerLabel}</button>
    {open && <div className="private-session-backdrop" role="presentation" onMouseDown={() => setOpen(false)}>
      <aside className="private-session-drawer" role="dialog" aria-modal="true" aria-label="Request a Futprep session" onMouseDown={(e) => e.stopPropagation()}>
        <button className="private-session-close" type="button" onClick={() => setOpen(false)} aria-label="Close">×</button>
        {body}
      </aside>
    </div>}
  </>;
}
