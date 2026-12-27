import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFutprepPendingRegistration } from "@/db/registrations";
import { CompleteRegistrationForm } from "./CompleteRegistrationForm";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";
import { MATCHDAY_ID, matchdayStyle } from "@/app/futprep/matchdayLook";

// force-dynamic: reads the registration from the database at request time.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const registration = await getFutprepPendingRegistration(decodeURIComponent(code));
  // The address carries a family's reference code: keep it out of search.
  return { title: registration ? `Complete registration | ${registration.programName}` : "Complete registration | Futprep", robots: { index: false, follow: false } };
}

export default async function CompleteRegistrationPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const registration = await getFutprepPendingRegistration(decodeURIComponent(code));
  if (!registration) notFound();

  return (
    <main id={MATCHDAY_ID} className="registration-page futprep-theme" style={matchdayStyle}>
      <header className="site-header form-header registration-header">
        <Link className="brand" href="/"><BrandLogo /></Link>
        <div className="registration-header-right">
          <a className="header-link" href={FUTPREP_PORTPASS_PAGE}>Futprep home</a>
        </div>
      </header>
      <section className="registration-shell">
        <div className="registration-intro">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" />Futprep · Finish registration</div>
            <h1>Finish {registration.childName}&rsquo;s registration.</h1>
            <p>Futprep already has {registration.childName} down for <strong>{registration.programName}</strong>. A few more details and they&rsquo;re fully registered.</p>
          </div>
        </div>
        <CompleteRegistrationForm referenceCode={registration.referenceCode} childName={registration.childName} programName={registration.programName} />
      </section>
    </main>
  );
}
