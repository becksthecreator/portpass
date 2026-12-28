import type { OrganizationListing, Offering } from "@/db/organizations";
import { classesTheme, classesThemeVars, classSteps, closingLine, cornerLabels, factTiles, heroHeadline, shortDate, statementTiles, weekday, type ClassFacts } from "@/lib/classesLayout";
import { FAQ_MINIMUM } from "@/lib/seo/jsonLd";
import { MessageOnWhatsApp } from "./WhatsAppActions";
import { QuestionsBlock } from "./QuestionsBlock";
import { aboutParagraphs } from "./about";
import { formatAgeRange, formatPrice } from "./format";
import "./brand-theme.css";
import "./classes-template.css";
import { ClassesReveal } from "./ClassesReveal";

// The "classes" layout (identity_layout = 'classes'; Bex via HQ, 28 Dec
// 2026): an editorial poster page in the business's own colours
// (lib/classesLayout.ts). A giant statement on the dark ground, fact tiles,
// what's included as stacked folder tabs, how it works in big numerals, the
// term's class days as a timetable, about as statement tiles and a poster
// close. Everything comes from the business's data; a part with no data
// isn't drawn, and no part needs a photo. Futprep's own page is
// FutprepMatchday and doesn't use this.
//
// `facts`: each class's term, days, seats and who it's for, by slug, from
// the business's open classes; empty on a page that doesn't read them.
// `registerHref`: the business has a class open for registration.
export function ClassesTemplate({ listing, facts = {}, registerHref = null, badge }: { listing: OrganizationListing; facts?: Record<string, ClassFacts>; registerHref?: string | null; badge?: string | null }) {
  const { organization: org, offerings, faqs } = listing;
  const classes = offerings.filter((offering) => offering.priceCents !== null);
  const theme = classesTheme(org.brandColor, org.theme);
  const headline = heroHeadline(org.name, org.theme);
  // The page's facts come from its first class with an open term.
  const lead = classes.find((offering) => facts[offering.slug]) ?? classes[0];
  const leadFacts = lead ? facts[lead.slug] : undefined;
  const online = classes.length > 0 && classes.every((offering) => facts[offering.slug]?.online);
  const steps = classSteps(org.name, online);
  const tiles = lead ? factTiles({ cents: lead.priceCents, unit: lead.priceUnit }, leadFacts) : [];
  const corners = cornerLabels(leadFacts);
  const included = classes.filter((offering) => offering.inclusions.length > 0);
  const statements = statementTiles(aboutParagraphs(org.description));
  // The lead class's own form first (it opens on that class), else the
  // business's register page.
  const mainHref = lead?.actionUrl ?? registerHref ?? classes.find((offering) => offering.actionUrl)?.actionUrl ?? null;
  const priceOf = (offering: Offering) => offering.priceLabel ?? formatPrice(offering.priceCents as number, offering.priceUnit);
  const agesOf = (offering: Offering) => facts[offering.slug]?.ages ?? formatAgeRange(offering.ageMin, offering.ageMax, offering.ageLabel);
  const tones = ["paper", "accent", "deep"] as const;

  return (
    <main className="cl" style={classesThemeVars(theme) as React.CSSProperties}>
      <section className={`cl-hero${org.heroImageUrl ? " has-photo" : ""}`} aria-labelledby="cl-hero-title">
        {org.heroImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- the business's own hero photo, any size
          <img className="cl-hero-photo" src={org.heroImageUrl} alt="" fetchPriority="high" />
        )}
        <div className="cl-wrap cl-hero-inner">
          <div className="cl-hero-top">
            <div className="cl-hero-brand">
              {org.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- the business's own mark, on a white tile
                <img className="cl-hero-mark" src={org.logoUrl} alt="" />
              )}
              <span>{org.name}</span>
            </div>
            {corners.length > 0 && (
              <ul className="cl-corners" aria-label="At a glance">
                {corners.map((label) => <li key={label}>{label}</li>)}
              </ul>
            )}
          </div>
          {badge && <span className="cl-chip cl-rise">{badge}</span>}
          <h1 id="cl-hero-title" className="cl-poster cl-rise">
            {headline.parts.map((part, index) => (part.accent ? <em key={index}>{part.text}</em> : <span key={index}>{part.text}</span>))}
          </h1>
          <div className="cl-hero-foot cl-rise">
            {org.oneLiner && <p>{org.oneLiner}</p>}
            {mainHref && <a className="cl-btn" href={mainHref}>Register <span aria-hidden="true">→</span></a>}
          </div>
        </div>
      </section>

      {tiles.length > 0 && (
        <section className="cl-tiles-sec" aria-label="The class at a glance">
          <div className="cl-wrap">
            <ul className="cl-tiles" data-count={tiles.length}>
              {tiles.map((tile) => (
                <li key={`${tile.big}-${tile.label}`} className={`cl-tile is-${tile.tone} cl-in`}>
                  <b data-long={tile.big.length > 8 ? "" : undefined}>{tile.big}</b>
                  <span>{tile.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {classes.length > 0 && (
        <section className="cl-sec cl-paper" id="classes" aria-labelledby="cl-classes-title">
          <div className="cl-wrap">
            {classes.length === 1 ? (
              // One class: a short label, not a second giant headline; its
              // facts and price lead the section.
              <h2 id="cl-classes-title" className="cl-label cl-label-lead">The class · {classes[0].name}</h2>
            ) : (
              <>
                <p className="cl-label">Classes</p>
                <h2 id="cl-classes-title" className="cl-display">Find your class</h2>
              </>
            )}
            <div className="cl-classes">
              {classes.map((offering) => {
                const fact = facts[offering.slug];
                const ages = agesOf(offering);
                const href = offering.actionUrl ?? registerHref;
                return (
                  <article className="cl-class cl-in" key={offering.slug}>
                    {offering.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- the business's own photo for this class
                      <img className="cl-class-img" src={offering.imageUrl} alt="" loading="lazy" decoding="async" />
                    )}
                    {classes.length > 1 && <h3>{offering.name}</h3>}
                    <dl>
                      {ages && <div><dt>Who</dt><dd>{ages}</dd></div>}
                      {offering.scheduleText && <div><dt>When</dt><dd>{offering.scheduleText}</dd></div>}
                      {fact?.online && <div><dt>Where</dt><dd>Online</dd></div>}
                      {offering.capacity !== null && offering.capacity > 0 && <div><dt>Group</dt><dd>Up to {offering.capacity}</dd></div>}
                    </dl>
                    <div className="cl-class-foot">
                      <b>{priceOf(offering)}</b>
                      {href && <a className="cl-btn" href={href}>Register <span aria-hidden="true">→</span></a>}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {included.map((offering) => (
        <section className="cl-sec cl-paper cl-included" key={`inc-${offering.slug}`} aria-labelledby={`cl-inc-${offering.slug}`}>
          <div className="cl-wrap">
            <p className="cl-label">What&apos;s included</p>
            <h2 id={`cl-inc-${offering.slug}`} className="cl-display">{included.length === 1 ? "In every class" : offering.name}</h2>
            <ol className="cl-folders">
              {offering.inclusions.map((item, index) => (
                <li key={item} className={`cl-folder is-${tones[index % tones.length]} cl-in`}>
                  <span className="cl-folder-n">{String(index + 1).padStart(2, "0")}</span>
                  <span className="cl-folder-text">{item}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>
      ))}

      <section className="cl-sec cl-dark" aria-labelledby="cl-steps-title">
        <div className="cl-wrap">
          <p className="cl-label">How it works</p>
          <h2 id="cl-steps-title" className="cl-display">Three steps<em>.</em></h2>
          <ol className="cl-steps">
            {steps.map((step, index) => (
              <li key={step.title} className="cl-in"><span className="cl-step-n" aria-hidden="true">{index + 1}.</span><b>{step.title}</b><p>{step.text}</p></li>
            ))}
          </ol>
        </div>
      </section>

      {leadFacts && leadFacts.schedule.length > 0 && (
        <section className="cl-sec cl-paper" aria-labelledby="cl-term-title">
          <div className="cl-wrap">
            <p className="cl-label">The term</p>
            <h2 id="cl-term-title" className="cl-display">{leadFacts.classCount} {leadFacts.classCount === 1 ? "class" : "classes"}<em>,</em> {shortDate(leadFacts.startDate)} → {shortDate(leadFacts.endDate)}</h2>
            <div className="cl-timetable cl-in">
              <div className="cl-timetable-head"><span>{leadFacts.day ? `${leadFacts.day}s` : "Class days"}</span><span>{leadFacts.time}</span></div>
              <ol>
                {numbered(leadFacts.schedule).map((day) => (
                  <li key={day.date} className={day.off ? "is-off" : undefined}>
                    <span className="cl-tt-n">{day.n === null ? "—" : String(day.n).padStart(2, "0")}</span>
                    <span className="cl-tt-date">{weekday(day.date)} {shortDate(day.date)}</span>
                    {day.off && <span className="cl-tt-off">No class</span>}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      )}

      {(statements.length > 0 || org.ownerBio) && (
        <section className="cl-sec cl-paper cl-about" aria-labelledby="cl-about-title">
          <div className="cl-wrap">
            <p className="cl-label">About</p>
            <h2 id="cl-about-title" className="cl-display">{org.name}</h2>
            <div className="cl-statements" data-count={statements.length + (org.ownerBio ? 1 : 0)}>
              {statements.map((text, index) => <p key={text} className={`cl-statement is-${(["deep", "accent", "paper"] as const)[index % 3]} cl-in`}>{text}</p>)}
              {org.ownerBio && (
                <div className="cl-statement is-paper cl-in">
                  {org.ownerName && <h3>{org.ownerName}</h3>}
                  <p>{org.ownerBio}</p>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {faqs.length >= FAQ_MINIMUM && (
        <div className="cl-faqs tpl-themed">
          <div className="cl-wrap"><QuestionsBlock faqs={faqs} /></div>
        </div>
      )}

      <section className="cl-last" aria-labelledby="cl-last-title">
        <div className="cl-wrap cl-last-inner">
          <h2 id="cl-last-title" className="cl-poster cl-in">{closingLine(org.theme)}</h2>
          <div className="cl-last-side">
            {leadFacts && (leadFacts.capacity > 0 || leadFacts.closesAt) && (
              <ul>
                {leadFacts.capacity > 0 && <li><b>{leadFacts.capacity}</b> seats</li>}
                {leadFacts.closesAt && <li>Registration closes <b>{shortDate(leadFacts.closesAt)}</b></li>}
              </ul>
            )}
            <div className="cl-cta">
              {mainHref ? <a className="cl-btn" href={mainHref}>Register <span aria-hidden="true">→</span></a> : classes.length > 0 && <a className="cl-btn" href="#classes">See the classes</a>}
              {org.whatsappE164 && <MessageOnWhatsApp e164={org.whatsappE164} businessName={org.name} org={org.slug} label="Ask on WhatsApp" className="cl-btn cl-btn-ghost" />}
            </div>
          </div>
        </div>
      </section>
      <ClassesReveal />
    </main>
  );
}

// Class days numbered 01, 02, … with the days off unnumbered.
function numbered(schedule: ClassFacts["schedule"]): Array<ClassFacts["schedule"][number] & { n: number | null }> {
  let count = 0;
  return schedule.map((day) => (day.off ? { ...day, n: null } : { ...day, n: (count += 1) }));
}
