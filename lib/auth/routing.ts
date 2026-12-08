import type { OrgRole } from "@/db/accounts";
import type { Session } from "./session";
import { isSafeNext } from "./next";

export type Destination = {
  href: string;
  label: string;
  detail: string;
  kind: "admin" | "business" | "account";
};

const ROLE_LABEL: Record<OrgRole, string> = {
  org_owner: "Owner",
  org_admin: "Admin",
  org_staff: "Staff",
  org_viewer: "Viewer",
};

export function destinationsFor(session: Session): Destination[] {
  const out: Destination[] = [];
  if (session.platformRole) {
    out.push({ href: "/admin", label: "PortPass admin", detail: "Approvals, businesses, people", kind: "admin" });
  }
  for (const m of session.memberships) {
    if (!m.organizationSlug) continue;
    out.push({ href: `/business/${m.organizationSlug}`, label: m.organizationName, detail: ROLE_LABEL[m.role], kind: "business" });
  }
  out.push({ href: "/account", label: "My account", detail: "Your bookings and details", kind: "account" });
  return out;
}

// Where a freshly signed-in person lands. A safe ?next= wins (they were
// sent to sign in from somewhere specific). A business sign-up with no
// business yet goes to setup. One real place to be -> straight there.
// Several -> the "Where to?" chooser, unless they've chosen before and that
// choice still exists.
export function resolveDestination(
  session: Session,
  options: { next?: string | null; lastChoice?: string | null; intent?: string | null; firstArrival?: boolean },
): string {
  if (isSafeNext(options.next)) return options.next;
  const destinations = destinationsFor(session);
  const primary = destinations.filter((d) => d.kind !== "account");
  if (options.intent === "business" && primary.length === 0) return "/business/setup";
  // A brand-new account that didn't say what it's for (normal sign-in
  // brief): "Which one are you?" is asked now, after the account exists,
  // not before it.
  if (options.firstArrival && options.intent !== "customer" && primary.length === 0) return "/welcome";
  if (primary.length === 0) return "/account";
  if (primary.length === 1) return primary[0].href;
  if (options.lastChoice && destinations.some((d) => d.href === options.lastChoice)) return options.lastChoice;
  return "/where-to";
}

export const LAST_CHOICE_COOKIE = "pp_last_choice";

// Someone who signed up on the password form chooses the password only now,
// after the inbox is proven (normal sign-in, security review of #311): the
// first confirmation goes to "Choose a password for your account" and then
// on to where they'd have landed. A code or Google sign-up never had a
// password to choose.
export function afterFirstConfirmation(destination: string, options: { rotated: boolean; signupMethod: unknown }): string {
  if (!options.rotated || options.signupMethod !== "password") return destination;
  return `/reset-password?new=1&next=${encodeURIComponent(destination)}`;
}
