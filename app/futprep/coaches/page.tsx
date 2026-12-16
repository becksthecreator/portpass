import { BrandLogo } from "@/app/_components/BrandLogo";
import { CoachPhoto } from "@/app/_components/CoachPhoto";
import Link from "next/link";
import { currentFutprepStaffId, currentFutprepStaffRole } from "@/app/futprep/staff-auth";
import { coachSlotPrompt, listFutprepPrivateServices, listPublicCoachProfiles } from "@/db/coaches";
import { isUploadedCoachPhoto } from "@/lib/imageUpload";
import { money } from "@/lib/privateSessions";
import { workingDaysLabel } from "@/lib/workingDays";
import { byDateAndTime, timeLabel } from "@/lib/privateSessionForm";
import { BOOKING_PATH } from "@/lib/bookingLink";
import "./booking-days.css";
import "../tap-steps.css";
import { initialsOf } from "@/lib/team";
import { MATCHDAY_ID, matchdayStyle } from "@/app/futprep/matchdayLook";
import { getFutprepAvailability } from "@/db/registrations";

// force-dynamic (not ISR/revalidate) because this repo's CI build has no
// Supabase credentials available at build time, and a numeric revalidate
// makes Next try to prerender this page's DB-backed data during `next build`.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Futprep coaches and private sessions in Nassau | PortPass",
  description: "Meet Futprep Athletics' coaches and book a private football session in Nassau. Real prices and times, booked online.",
  alternates: { canonical: "https://portpassbahamas.com/futprep/coaches" },
};

function dayLabel(value:string){
  return new Intl.DateTimeFormat("en-BS",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(`${value}T12:00:00Z`));
}

export default async function FutprepCoachesPage(){
  const [{coaches},services,staffId]=await Promise.all([
    listPublicCoachProfiles(),
    // Only confirmed (published) prices are offered to parents.
    listFutprepPrivateServices({publishedOnly:true}).catch(()=>[]),
    // Brief 16, C1: a coach signed in to the staff area sees a prompt on
    // their own card while their schedule is empty. Parents never do: the
    // prompt needs the staff cookie and a login linked to this coach. A
    // helper can't open the slot editor, so a helper never sees it either.
    Promise.all([currentFutprepStaffId(),currentFutprepStaffRole()]).then(([id,role])=>role&&role!=="helper"?id:null).catch(()=>null),
  ]);
  // "Holiday camps" only while a camp is open (Bex, 12 Dec: no Christmas camp).
  const campOpen=await getFutprepAvailability().then((offers)=>offers.some((offer)=>offer.programType==="camp")).catch(()=>false);
  const own=staffId?await coachSlotPrompt(staffId).catch(()=>null):null;
  // Bex, 12 Dec 2026: one booking form everywhere. Every Book button opens
  // /futprep/book (the month calendar, then the day's times), never a
  // drawer with every slot listed.
  const bookHref=(coachSlug:string|null,serviceSlug:string|null=null)=>{const q=new URLSearchParams();if(coachSlug)q.set("coach",coachSlug);if(serviceSlug)q.set("service",serviceSlug);const t=q.toString();return t?`${BOOKING_PATH}?${t}`:BOOKING_PATH;};
  // Brief 29, part B: the button reads the published sessions ("30 min $35 ·
  // 60 min $70"), and the party button is there only while a party service
  // is published.
  const sessionPrices=services.filter((s)=>s.kind==="session"&&s.priceCents!==null).sort((a,b)=>a.durationMinutes-b.durationMinutes).map((s)=>`${s.durationMinutes} min ${money(s.priceCents!)}`).join(" · ");
  const partyService=services.find((s)=>s.kind==="party"&&s.priceCents!==null);
  const partyLabel=partyService?`Book a party · ${money(partyService.priceCents!)} →`:null;

  return (
    <main id={MATCHDAY_ID} className="futprep-team-page" style={matchdayStyle}>
      <header className="futprep-team-header">
        <Link className="brand" href="/"><BrandLogo /></Link>
        <nav><Link href="/sports-fitness/futprep-athletics">Futprep home</Link> {campOpen&&<Link href="/futprep/camps">Holiday camps</Link>}</nav>
      </header>

      <section className="futprep-team-hero">
        <span>Futprep Athletics · Team</span>
        <h1>The people behind<br/>the <em>progress.</em></h1>
        <p>Meet the coaches and team members shaping the Futprep experience on the field and in the community.</p>
        <Link className="private-session-trigger" href={bookHref(null)}>Book a private session →</Link>
      </section>

      <section className="futprep-team-grid">
        {coaches.map((coach)=>(
          <article className="futprep-team-card" id={coach.slug} key={coach.slug}>
            <div className={isUploadedCoachPhoto(coach.photo_url) ? "futprep-team-photo is-square" : "futprep-team-photo"}>
              {coach.photo_url ? <CoachPhoto src={coach.photo_url} alt={coach.display_name} fallback={<div className="futprep-team-initial"><span className="coach-initials" aria-hidden="true">{initialsOf(coach.display_name)}</span></div>} /> : <div className="futprep-team-initial"><span className="coach-initials" aria-hidden="true">{initialsOf(coach.display_name)}</span></div>}
              <span>{coach.member_type==="coach" ? "Coach" : "Team"}</span>
            </div>
            <div className="futprep-team-copy">
              <small>{coach.position_title}</small>
              <h2>{coach.display_name}</h2>
              {coach.nickname && <p className="coach-nickname">&ldquo;{coach.nickname}&rdquo;</p>}
              <p>{coach.bio}</p>
              {(coach.licenses.length>0 || coach.played_at.length>0 || coach.favorite_player || coach.favorite_team) && (
                <dl className="coach-facts">
                  {coach.licenses.length>0 && <div><dt>Licenses</dt><dd>{coach.licenses.join(" · ")}</dd></div>}
                  {coach.played_at.length>0 && <div><dt>Played at</dt><dd>{coach.played_at.join(" · ")}</dd></div>}
                  {coach.favorite_player && <div><dt>Favorite player</dt><dd>{coach.favorite_player}</dd></div>}
                  {coach.favorite_team && <div><dt>Favorite team</dt><dd>{coach.favorite_team}</dd></div>}
                </dl>
              )}
              {own?.coachId===coach.id && own.needsSlots && (
                <Link className="coach-own-prompt" href={`/futprep/staff/private-sessions?coach=${coach.id}#weekly-slots`}>
                  <strong>This is your card.</strong> <span>Add your weekly slots so parents can book</span> <span className="prompt-arrow" aria-hidden="true">→</span>
                </Link>
              )}
              {coach.bookable && (
                <div className="coach-availability">
                  <strong>Availability</strong>
                  {(()=>{
                    // The card says what the calendar will show: the next open
                    // time, or that this coach takes requests for a time.
                    const open=coach.availability.filter((s)=>s.status==="available").sort(byDateAndTime((s)=>s.availability_date,(s)=>s.start_time));
                    const next=open[0];
                    return next ? <>
                      <span className="availability-next">Next: {dayLabel(next.availability_date)}, {timeLabel(next.start_time)}</span>
                      <span className="availability-count">{open.length} open {open.length===1?"time":"times"}{(coach.working_days??[]).length>0?` · ${workingDaysLabel(coach.working_days)}`:""}</span>
                    </> : (coach.working_days??[]).length>0
                      ? <span className="availability-days">{workingDaysLabel(coach.working_days)} · suggest a time</span>
                      : <span className="availability-unset">Times coming soon. You can still request a time.</span>;
                  })()}
                  {sessionPrices && <span className="availability-price">{sessionPrices}</span>}
                  <div className="coach-book-actions">
                    <Link className="private-session-trigger" href={bookHref(coach.slug)}>{coach.availability.some((s)=>s.status==="available")?"Pick a time →":"Request a time →"}</Link>
                    {partyService && partyLabel && <Link className="private-session-trigger" href={bookHref(coach.slug,partyService.slug)}>{partyLabel}</Link>}
                  </div>
                </div>
              )}
              {coach.testimonial_quote && <blockquote>“{coach.testimonial_quote}”{coach.testimonial_name && <cite>— {coach.testimonial_name}</cite>}</blockquote>}
              {coach.intro_video_url && <a className="coach-video-link" href={coach.intro_video_url} target="_blank" rel="noreferrer">Watch introduction ↗</a>}
            </div>
          </article>
        ))}
      </section>

      <section className="futprep-team-note">
        <div><span>Private lessons + birthdays</span><h2>Request it here. Keep the conversation simple.</h2></div>
        <p>A request is not confirmed until a coach accepts it. If a coach needs to refer the session, Futprep tracks the handoff and the parent must be informed.</p>
        <Link className="private-session-trigger" href={bookHref(null)}>Start a request →</Link>
      </section>

      <footer className="futprep-team-footer">
        <span>Futprep Athletics · Bookings by PortPass</span>
        <Link href="/futprep/staff/login">Staff login</Link>
      </footer>
    </main>
  );
}
