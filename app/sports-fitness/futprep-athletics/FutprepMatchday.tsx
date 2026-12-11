import Link from "next/link";
import type { OrganizationListing } from "@/db/organizations";
import { listPublicCoachProfiles } from "@/db/coaches";
import type { ClassCard, WaitlistCard } from "@/lib/futprepMatchday";
import { pagePhotos, shortName } from "@/lib/futprepMatchday";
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

// Alex's title, exactly as Bex confirmed it (10 Dec 2026, via HQ). Other
// titles in the mock-up (University of The Bahamas, USA Soccer) are not
// confirmed and are left out.
const LEAD_COACH_LINE = "Coach Alexander Thompson, Head Coach of the Bahamas U14 Boys National Team.";

async function coachNames(): Promise<string[]> {
  try {
    const { coaches } = await listPublicCoachProfiles();
    return coaches.map((coach) => coach.display_name);
  } catch {
    return [];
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
  const coaches = await coachNames();
  const registerLabel = termName ? `Register for ${termName}` : "Register";

  return (
    <div className="fm">
      <section className={`fm-hero${org.heroImageUrl ? " has-photo" : ""}`} aria-labelledby="fm-hero-title">
        {org.heroImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- consent-checked hero, any size
          <img className="fm-hero-photo" src={org.heroImageUrl} alt="" fetchPriority="high" />
        )}
        <div className="fm-wrap fm-hero-inner">
          {org.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- the business's own mark
            <img className="fm-hero-mark" src={org.logoUrl} alt={org.name} />
          )}
          {badge && <span className="fm-chip">{badge}</span>}
          <h1 id="fm-hero-title">Football, <em>properly</em> taught.</h1>
          <p>Saturday football at Lyford Cay Lower Campus, for ages 1½ and up.</p>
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
                  <h3>{shortName(card.name)}</h3>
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
            {waitlist.map((card) => (
              <article className="fm-card fm-card-soon" key={card.slug}>
                <div className="fm-card-ph">
                  <span className="fm-card-img fm-fallback" aria-hidden="true" />
                  {card.ages && <span className="fm-card-age">{card.ages}</span>}
                </div>
                <div className="fm-card-body">
                  <h3>{shortName(card.name)}</h3>
                  {card.note && <p className="fm-card-note">{card.note}</p>}
                  {(card.when || card.where) && (
                    <dl>
                      {card.when && <><dt>When</dt><dd>{card.when}</dd></>}
                      {card.where && <><dt>Where</dt><dd>{card.where}</dd></>}
                    </dl>
                  )}
                  <p className="fm-card-soon-line">{card.when ? "Coming soon. The price is not confirmed yet." : "Coming soon. Days, times, place and price are not confirmed yet."}</p>
                  <div className="fm-card-foot fm-card-foot-soon">
                    <WaitlistButton organizationSlug={org.slug} programSlug={card.slug} programName={shortName(card.name)} businessName={org.name} />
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
                    <Link className="fm-btn" href="/futprep/coaches">Book a session</Link>
                  </div>
                </div>
              </article>
            )}
          </div>
        </div>
      </section>

      <section className="fm-sec" aria-labelledby="fm-steps-title">
        <div className="fm-wrap">
          <div className="fm-kicker">How it works</div>
          <h2 id="fm-steps-title">Three steps. About two minutes.</h2>
          <ol className="fm-steps">
            <li><span className="fm-step-n">01</span><b>Pick a programme</b><p>Choose by your child&apos;s age.</p></li>
            <li><span className="fm-step-n">02</span><b>Fill in one form</b><p>Your details and your child&apos;s. It takes about two minutes.</p></li>
            <li><span className="fm-step-n">03</span><b>Pay your way</b><p>The whole term or each session, in cash or by bank transfer.</p></li>
          </ol>
        </div>
      </section>

      {coaches.length > 0 && (
        <section className="fm-dark" aria-labelledby="fm-coaches-title">
          <div className="fm-wrap fm-dark-inner">
            <Photo url={photos.coaches} className="fm-dark-img" />
            <div>
              <div className="fm-kicker">The coaches</div>
              <h2 id="fm-coaches-title">Meet the Futprep coaches</h2>
              <p className="fm-coaches-lead">{LEAD_COACH_LINE}</p>
              <ul className="fm-coaches">
                {coaches.map((name) => <li key={name}>{name}</li>)}
              </ul>
              <Link className="fm-btn fm-btn-ghost" href="/futprep/coaches">Coaches &amp; private sessions</Link>
            </div>
          </div>
        </section>
      )}

      {photos.strip.length > 0 && (
        // One row of as many columns as photos (1 to 4), each cell a fixed
        // height with the photo cropped to it, so a photo of any shape never
        // hangs into the band below (HQ, 12 Dec, live at 1440 and 375).
        <div className="fm-strip" aria-hidden="true" style={{ "--fm-strip-n": photos.strip.length } as React.CSSProperties}>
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
