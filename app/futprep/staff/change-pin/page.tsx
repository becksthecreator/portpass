import { BrandLogo } from "@/app/_components/BrandLogo";
import Link from "next/link";
import { requireFutprepStaff } from "../../staff-auth";
import { ChangePinForm } from "./ChangePinForm";
import { StaffLogoutButton } from "../StaffLogoutButton";
import { FUTPREP_PORTPASS_PAGE } from "@/lib/futprepOffSite";

export default async function FutprepChangePinPage() {
  await requireFutprepStaff(["admin", "coach", "ceo", "helper"], "/futprep/staff/change-pin");

  return (
    <main className="staff-workspace theme-night">
      <header className="staff-workspace-header">
        <div>
          <Link className="brand" href="/"><BrandLogo /></Link>
          <span className="staff-workspace-label">Futprep · Change password</span>
        </div>
        <nav>
          <a href={FUTPREP_PORTPASS_PAGE}>Parent view ↗</a>
          <StaffLogoutButton />
        </nav>
      </header>
      <section className="staff-workspace-content change-pin-page">
        <div className="staff-page-intro">
          <div><span className="section-kicker">Account security</span><h1>Change your password.</h1></div>
          <p>Choose a password only you know: at least 10 characters, and a short phrase is fine. You'll need your current password or PIN to confirm it's really you.</p>
        </div>
        <ChangePinForm />
      </section>
    </main>
  );
}
