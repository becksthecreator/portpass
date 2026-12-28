import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { hasPlatformRole } from "@/lib/auth/guards";
import { hasAnyStaffAccount } from "../../staff-auth";
import { StaffLoginForm } from "./StaffLoginForm";
import { BootstrapAdminForm } from "./BootstrapAdminForm";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";

export default async function StaffLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string }>;
}) {
  const { returnTo } = await searchParams;
  const safeReturnTo =
    returnTo?.startsWith("/futprep/staff/") && !returnTo.startsWith("//")
      ? returnTo
      : "/futprep/staff/admin";

  const hasAccount = await hasAnyStaffAccount();
  // No login yet: the setup form is for a signed-in PortPass platform owner
  // only; anyone else is sent to sign in or gets a 404, never the form
  // (audit finding 9).
  if (!hasAccount) {
    const session = await requireAdmin("/futprep/staff/login");
    if (!hasPlatformRole(session, "platform_owner")) notFound();
  }

  return (
    <main className="theme-night staff-login-page futprep-theme">
      <header className="site-header form-header registration-header">
        <Link className="brand" href="/"><BrandLogo /></Link>
        <div className="registration-header-right">
          <a className="header-link" href={FUTPREP_PORTPASS_PAGE}>Futprep home</a>
          <a className="header-link" href={FUTPREP_PORTPASS_PAGE}>Parent view</a>
        </div>
      </header>
      <section className="staff-login-shell">
        {hasAccount ? (
          <>
            <div className="eyebrow"><span className="eyebrow-dot" />Futprep staff</div>
            <h1>Your staff area.</h1>
            <p>Enter your account name and password (or your old PIN), and PortPass will open the workspace assigned to your role.</p>
            <StaffLoginForm returnTo={safeReturnTo} />
          </>
        ) : (
          <>
            <div className="eyebrow"><span className="eyebrow-dot" />Futprep staff · first-time setup</div>
            <h1>Create the CEO account.</h1>
            <p>No staff account exists yet. The first account is Futprep&rsquo;s CEO, with every part of the staff area. Once signed in, the CEO creates accounts for admins, coaches and everyone else.</p>
            <BootstrapAdminForm />
          </>
        )}
      </section>
    </main>
  );
}
