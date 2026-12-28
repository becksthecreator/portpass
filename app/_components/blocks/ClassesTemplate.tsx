import type { OrganizationListing, Offering } from "@/db/organizations";
import { classesTheme, classesThemeVars, classSteps, heroTitle, type ClassFacts } from "@/lib/classesLayout";
import { MessageOnWhatsApp } from "./WhatsAppActions";
import { QuestionsBlock } from "./QuestionsBlock";
import { aboutParagraphs } from "./about";
import { formatAgeRange, formatPrice } from "./format";
import { FAQ_MINIMUM } from "@/lib/seo/jsonLd";
import "./brand-theme.css";
import "./classes-template.css";

// The "classes" layout (identity_layout = 'classes'; Bex via HQ, 28 Dec
// 2026): laid out like Futprep's page (a dark first screen with the logo
// and name, class cards, how it works, a closing call to action), in the
// business's own colours (lib/classesLayout.ts). Everything comes from the
// business's data, and a part with no data isn't drawn: no empty photo
// frames, no placeholder copy. Futprep's own page is FutprepMatchday and
// doesn't use this.
//
// `facts`: who each class is for and whether it's online, by slug, from
// the business's open classes; empty on a page that doesn't read them.
// `registerHref`: the business has a class open for registration.
export function ClassesTemplate({ listing, facts = {}, registerHref = null, badge }: { listing: OrganizationListing; facts?: Record<string, ClassFacts>; registerHref?: string | null; badge?: string | null }) {
  const { organization: org, offerings, faqs } = listing;
  const classes = offerings.filter((offering) => offering.priceCents !== null);
  const theme = classesTheme(org.brandColor, org.theme);
  const hero = heroTitle(org.name, org.theme);
  const online = classes.length > 0 && classes.every((offering) => facts[offering.slug]?.online);
  const steps = classSteps(org.name, online);
  const included = classes.filter((offering) => offering.inclusions.length > 0);
  const about = aboutParagraphs(org.description);
  const mainHref = registerHref ?? classes.find((offering) => offering.actionUrl)?.actionUrl ?? null;
  const priceOf = (offering: Offering) => offering.priceLabel ?? formatPrice(offering.priceCents as number, offering.priceUnit);
  const agesOf = (offering: Offering) => facts[offering.slug]?.ages ?? formatAgeRange(offering.ageMin, offering.ageMax, offering.ageLabel);

  return (
    <main className="cl" style={classesThemeVars(theme) as React.CSSProperties}>
      <section className={`cl-hero${org.heroImageUrl ? " has-photo" : ""}`} aria-labelledby="cl-hero-title">
        {org.heroImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- the business's own hero photo, any size
          <img className="cl-hero-photo" src={org.heroImageUrl} alt="" fetchPriority="high" />
        )}
        <div className="cl-wrap cl-hero-inner">
          {(org.logoUrl || !hero.isName) && (
            <div className="cl-hero-brand cl-rise">
              {org.logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- the business's own mark, on a white tile
                <img className="cl-hero-mark" src={org.logoUrl} alt={hero.isName ? "" : `${org.name} logo`} />
              )}
              {!hero.isName && <span className="cl-hero-name">{org.name}</span>}
            </div>
          )}
          {badge && <span className="cl-chip cl-rise">{badge}</span>}
          <h1 id="cl-hero-title" className="cl-rise">{hero.title}</h1>
          {org.oneLiner && <p className="cl-rise">{org.oneLiner}</p>}
          <div className="cl-cta cl-rise">
            {mainHref && <a className="cl-btn" href={mainHref}>Register</a>}
            {classes.length > 0 && <a className="cl-btn cl-btn-ghost" href="#classes">{classes.length === 1 ? "See the class" : "See the classes"}</a>}
          </div>
        </div>
      </section>

      {classes.length > 0 && (
        <section className="cl-sec" id="classes" aria-labelledby="cl-classes-title">
          <div className="cl-wrap">
            <div className="cl-kicker">{classes.length === 1 ? "The class" : "Classes"}</div>
            <h2 id="cl-classes-title">{classes.length === 1 ? classes[0].name : "Find the right class"}</h2>
            <div className={`cl-grid${classes.length === 1 ? " is-single" : ""}`}>
              {classes.map((offering) => {
                const ages = agesOf(offering);
                const where = facts[offering.slug]?.online ? "Online" : null;
                const href = offering.actionUrl ?? registerHref;
                return (
                  <article className="cl-card" key={offering.slug}>
                    {offering.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element -- the business's own photo for this class
                      <img className="cl-card-img" src={offering.imageUrl} alt="" loading="lazy" decoding="async" />
                    )}
                    <div className="cl-card-body">
                      <div className="cl-card-head">
                        {/* One class: the section's heading already names it. */}
                        {classes.length > 1 && <h3>{offering.name}</h3>}
                        {ages && <span className="cl-tag">{ages}</span>}
                      </div>
                      <dl>
                        {offering.scheduleText && <><dt>When</dt><dd>{offering.scheduleText}</dd></>}
                        {where && <><dt>Where</dt><dd>{where}</dd></>}
                        {offering.capacity !== null && offering.capacity > 0 && <><dt>Group</dt><dd>Up to {offering.capacity}</dd></>}
                      </dl>
                      <div className="cl-card-foot">
                        <b>{priceOf(offering)}</b>
                        {href && <a className="cl-btn" href={href}>Register</a>}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {included.map((offering) => (
        <section className="cl-sec cl-included" key={`inc-${offering.slug}`} aria-labelledby={`cl-inc-${offering.slug}`}>
          <div className="cl-wrap">
            <div className="cl-kicker">What&apos;s included</div>
            <h2 id={`cl-inc-${offering.slug}`}>{included.length === 1 ? "Everything in the class" : offering.name}</h2>
            <ul className="cl-list">
              {offering.inclusions.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        </section>
      ))}

      <section className="cl-dark" aria-labelledby="cl-steps-title">
        <div className="cl-wrap">
          <div className="cl-kicker">How it works</div>
          <h2 id="cl-steps-title">Three steps</h2>
          <ol className="cl-steps">
            {steps.map((step, index) => (
              <li key={step.title}><span className="cl-step-n">{String(index + 1).padStart(2, "0")}</span><b>{step.title}</b><p>{step.text}</p></li>
            ))}
          </ol>
        </div>
      </section>

      {(about.length > 0 || org.ownerBio) && (
        <section className="cl-sec" aria-labelledby="cl-about-title">
          <div className="cl-wrap cl-about">
            <div className="cl-kicker">About</div>
            <h2 id="cl-about-title">{org.name}</h2>
            {about.map((text) => <p key={text}>{text}</p>)}
            {org.ownerBio && (
              <div className="cl-owner">
                {org.ownerName && <h3>{org.ownerName}</h3>}
                <p>{org.ownerBio}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {faqs.length >= FAQ_MINIMUM && (
        <div className="cl-faqs tpl-themed">
          <div className="cl-wrap"><QuestionsBlock faqs={faqs} /></div>
        </div>
      )}

      <section className="cl-last" aria-labelledby="cl-last-title">
        <h2 id="cl-last-title">{classes.length === 1 ? "Save your place" : "Find your class"}</h2>
        <div className="cl-cta">
          {mainHref ? <a className="cl-btn" href={mainHref}>Register now</a> : classes.length > 0 && <a className="cl-btn" href="#classes">See the classes</a>}
          {org.whatsappE164 && <MessageOnWhatsApp e164={org.whatsappE164} businessName={org.name} org={org.slug} label="Ask on WhatsApp" className="cl-btn cl-btn-ghost" />}
        </div>
      </section>
    </main>
  );
}
