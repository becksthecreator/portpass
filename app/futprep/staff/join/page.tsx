import Link from "next/link";
import { BrandLogo } from "@/app/_components/BrandLogo";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";
import { JoinForm } from "./JoinForm";

export const metadata = {
  title: "Join the Futprep team | PortPass",
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

// Where a staff invite link opens: /futprep/staff/join#<token> (migration
// 202610280027). The token is after "#", so the server never sees it here;
// the form reads it, clears it from the address bar, and posts it.
export default function StaffJoinPage() {
  return (
    <main className="theme-night staff-login-page futprep-theme">
      <header className="site-header form-header registration-header">
        <Link className="brand" href="/"><BrandLogo /></Link>
        <div className="registration-header-right">
          <a className="header-link" href={FUTPREP_PORTPASS_PAGE}>Futprep home</a>
        </div>
      </header>
      <section className="staff-login-shell">
        <div className="eyebrow"><span className="eyebrow-dot" />Futprep staff · join the team</div>
        <JoinForm />
      </section>
    </main>
  );
}
