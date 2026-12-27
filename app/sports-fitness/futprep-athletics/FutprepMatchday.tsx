import Link from "next/link";
import type { OrganizationListing } from "@/db/organizations";
import { listPublicCoachProfiles } from "@/db/coaches";
import type { ClassCard, WaitlistCard } from "@/lib/futprepMatchday";
import { cardTitle, coachLineup, pagePhotos } from "@/lib/futprepMatchday";
import { WaitlistButton } from "./WaitlistButton";
import "./futprep-matchday.css";

// Futprep's PortPass page, look B "Matchday" (Bex's pick, 10 Dec 2026).
// Every photo slot is optional: the listing holds only consent-confirmed
// photos (withPhotoConsent), and a slot with none shows the black and pink
// panel. Every class card is the programme's own data (lib/futprepMatchday).

function Photo({ url, className }: { url: string | null; className: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- consent-confirmed photo from storage, any size
    <img className={className} src={url} alt="" loading="lazy" decoding="async" />
  ) : (
    <span className={`${className} fm-fallback`} aria-hidden="true" />
  );
}

// The coaches as stored: names, titles and the first coach's whole bio
// (Bex, 12 Dec: "keep the full bio"). No initials or empty photo boxes.
async function coaches() {
  try {
    return coachLineup((await listPublicCoachProfiles()).coaches);
  } catch {
    return { lead: null, others: [] };
  }
}

export async function FutprepMatchday({ listing, badge, classes, waitlist, privateLines, termName, startsLine, registerPath }: {
  listing: OrganizationListing;
  badge: string | null;
  classes: ClassCard[];
  waitlist: WaitlistCard[];
  privateLines: string[];
  termName: string | null;
  startsLine: string | null;
  registerPath: string;
}) {
  const org = listing.organization;
  const photos = pagePhotos(listing.images.map((image) => image.url), org.heroImageUrl);
  const team = await coaches();
  const registerLabel = termName ? `Register for ${termName}` : "Register";

  return (
    <div className="fm">
      <section className={`fm-hero${org.heroImageUrl ? " has-photo" : ""}`} aria-labelledby="fm-hero-title">
        {org.heroImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- consent-checked hero, any size
          <img className="fm-hero-photo" src={org.heroImageUrl} alt="" fetchPriority="high" />
        )}
        <div className="fm-wrap fm-hero-inner">
          {/* Futprep's crest and name on the first screen (HQ for Bex, 11 Dec 2026). */}
          <div className="fm-hero-brand">
            {org.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- the business's own mark
              <img className="fm-hero-mark" src={org.logoUrl} alt="" />
            )}
            <span className="fm-hero-name">{org.name}</span>
          </div>
          {badge && <span className="fm-chip">{badge}</span>}
          <h1 id="fm-hero-title">Football, <em>properly</em> taught.</h1>
          <p>Saturday football at Lyford Cay Lower Campus, for <span className="fm-nowrap">ages 1½–6</span>.</p>
          <div className="fm-cta">
            {classes.length > 0 && <Link className="fm-btn" href={registerPath}>{registerLabel}</Link>}
            <a className="fm-btn fm-btn-ghost" href="#programmes">See programmes</a>
          </div>
        </div>
      </section>

      <section className="fm-sec" id="programmes" aria-labelledby="fm-programmes-title">
        <div className="fm-wrap">
          <div className="fm-kicker">{termName ? `Programmes · ${termName}` : "Programmes"}</div>
          <h2 id="fm-programmes-title">Find the right one for your child</h2>
          <p className="fm-lead">Pick by age. Pay for the term or by the session, in cash or by bank transfer.</p>
          <div className="fm-grid">
            {classes.map((card) => (
              <article className="fm-card" key={card.slug}>
                <div className="fm-card-ph">
                  <Photo url={card.imageUrl} className="fm-card-img" />
                  {card.ages && <span className="fm-card-age">{card.ages}</span>}
                </div>
                <div className="fm-card-body">
                  <h3>{cardTitle(card.name)}</h3>
                  <dl>
                    <dt>When</dt><dd>{card.when}</dd>
                    {card.where && <><dt>Where</dt><dd>{card.where}</dd></>}
                  </dl>
                  <div className="fm-card-foot">
                    <div><b>{card.price}</b>{card.priceNote && <small>{card.priceNote}</small>}</div>
                    <Link className="fm-btn" href={card.href}>{card.action}</Link>
                  </div>
                </div>
              </article>
            ))}
            {privateLines.length > 0 && (
              <article className="fm-card">
                <div className="fm-card-ph">
                  <span className="fm-card-img fm-fallback" aria-hidden="true" />
                  <span className="fm-card-age">Any age</span>
                </div>
                <div className="fm-card-body">
                  <h3>Private sessions</h3>
                  <dl>
                    <dt>When</dt><dd>By arrangement</dd>
                    <dt>Who</dt><dd>One coach, one player</dd>
                  </dl>
                  <div className="fm-card-foot">
                    <div><b>{privateLines[0]}</b>{privateLines.slice(1).map((line) => <small key={line}>{line}</small>)}</div>
                    <Link className="fm-btn" href="/futprep/coaches">Request a private session</Link>
                  </div>
                </div>
              </article>
            )}
          </div>
        </div>
      </section>

      {waitlist.length > 0 && (
        // Programmes not open yet, in one compact block with one waitlist
        // form (HQ for Bex, 12 Dec). Only what the business confirmed shows:
        // ages unless switched off, days and place only when switched on.
        <section className="fm-sec fm-coming" aria-labelledby="fm-coming-title">
          <div className="fm-wrap">
            <div className="fm-kicker">Not open yet</div>
            <h2 id="fm-coming-title">{termName ? `Coming in ${termName}` : "Coming soon"}</h2>
            <ul className="fm-coming-list">
              {waitlist.map((card) => (
                <li key={card.slug}>
                  <div className="fm-coming-head">
                    <h3>{cardTitle(card.name)}</h3>
                    {card.ages && <span className="fm-card-age">{card.ages}</span>}
                  </div>
                  {card.note && <p className="fm-card-note">{card.note}</p>}
                  {(card.when || card.where) && <p className="fm-coming-when">{[card.when, card.where].filter(Boolean).join(" · ")}</p>}
                </li>
              ))}
            </ul>
            <p className="fm-coming-line">Prices and any details not shown here are not confirmed yet.</p>
            <WaitlistButton organizationSlug={org.slug} programmes={waitlist.map((card) => ({ slug: card.slug, title: card.ages ? `${cardTitle(card.name)} (${card.ages.replace(/^Ages /, "ages ")})` : cardTitle(card.name) }))} businessName={org.name} />
          </div>
        </section>
      )}

      <section className="fm-sec" aria-labelledby="fm-steps-title">
        <div className="fm-wrap">
          <div className="fm-kicker">How it works</div>
          <h2 id="fm-steps-title">Three steps. About two minutes.</h2>
          <ol className="fm-steps">
            <li><span className="fm-step-n">01</span><b>Pick a class</b><p>Choose by your child&apos;s age.</p></li>
            <li><span className="fm-step-n">02</span><b>Fill in one form</b><p>Your details and your child&apos;s. It takes about two minutes.</p></li>
            <li><span className="fm-step-n">03</span><b>Pay Futprep directly</b><p>In cash or by bank transfer, for the whole term or each session.</p></li>
          </ol>
        </div>
      </section>

      {team.lead && (
        <section className="fm-dark" aria-labelledby="fm-coaches-title">
          <div className="fm-wrap fm-dark-inner">
            <Photo url={photos.coaches} className="fm-dark-img" />
            <div>
              <div className="fm-kicker">The coaches</div>
              <h2 id="fm-coaches-title">Meet the Futprep coaches</h2>
              <div className="fm-coach-lead">
                <h3>{team.lead.name}</h3>
                {team.lead.title && <p className="fm-coach-title">{team.lead.title}</p>}
                {team.lead.bio && <p className="fm-coach-bio">{team.lead.bio}</p>}
              </div>
              {team.others.length > 0 && (
                <ul className="fm-coaches">
                  {team.others.map((coach) => <li key={coach.name}><b>{coach.name}</b>{coach.title && <span>{coach.title}</span>}</li>)}
                </ul>
              )}
              <Link className="fm-btn fm-btn-ghost" href="/futprep/coaches">Coaches &amp; private sessions</Link>
            </div>
          </div>
        </section>
      )}

      {photos.strip.length > 0 && (
        // One row of as many columns as photos (1 to 4), each cell a fixed
        // height with the photo cropped to it, so a photo of any shape never
        // hangs into the band below (HQ, 12 Dec, live at 1440 and 375).
        <div className="fm-strip" data-count={photos.strip.length} aria-hidden="true" style={{ "--fm-strip-n": photos.strip.length } as React.CSSProperties}>
          {photos.strip.map((url) => (
            // eslint-disable-next-line @next/next/no-img-element -- consent-confirmed gallery photo
            <img key={url} src={url} alt="" loading="lazy" decoding="async" />
          ))}
        </div>
      )}

      <section className="fm-last" aria-labelledby="fm-last-title">
        {startsLine && <div className="fm-kicker">{startsLine}</div>}
        <h2 id="fm-last-title">Save your child&apos;s place</h2>
        {classes.length > 0 ? <Link className="fm-btn" href={registerPath}>Register now</Link> : <a className="fm-btn" href="#programmes">See programmes</a>}
      </section>
    </div>
  );
}
