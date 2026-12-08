import "server-only";
import {
  createPerson,
  findPersonByEmail,
  findPersonByUser,
  getProfile,
  linkPersonToUser,
  linkRegistrationsToPerson,
  listMemberships,
  listPendingInvitesForEmail,
  markInviteAccepted,
  markOrganizationClaimed,
  ORG_ROLES,
  phoneTakenBy,
  recordLegalAcceptance,
  upsertMembership,
  upsertProfile,
} from "@/db/accounts";
import { logAudit } from "@/db/audit";
import { setSignupSource } from "@/db/memberPerks";
import { cleanSignupSource } from "@/lib/memberPerks";
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from "@/lib/legal";
import { platformOwnerEmails } from "./env";
import { isVerifiedUser } from "./password";

type AuthUser = {
  id: string;
  email?: string | null;
  phone?: string | null;
  email_confirmed_at?: string | null;
  phone_confirmed_at?: string | null;
  confirmed_at?: string | null;
  user_metadata?: Record<string, unknown> | null;
};

function metaString(meta: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = meta?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// Runs right after a code is verified, every time (idempotent): makes sure
// the profile exists, grants platform_owner to the configured founders,
// accepts any open invites for this email, and links the person record so
// earlier bookings show up. Nothing here trusts the browser -- the only
// inputs are the verified user and what they typed at sign-up (name, phone),
// which Supabase stored as user_metadata.
//
// `signupSource`: for a sign-up through Google, the tag the sign-up link
// carried (an email sign-up carries it in user_metadata instead). Kept
// only for a new account, only as a short tag, and never a reason to fail.
//
// Only a verified address counts (normal sign-in brief): an email + password
// account exists before its owner taps the confirmation link, so until
// Supabase has stamped email_confirmed_at the address is not trusted for
// anything -- not the founder role, not invites, not earlier bookings.
// An emailed code and Google both arrive verified.
//
// Says whether this call created the profile (a first arrival), so the
// caller can ask "Which one are you?" once the account exists.
export async function bootstrapUser(user: AuthUser, options: { signupSource?: string | null } = {}): Promise<{ created: boolean }> {
  const email = isVerifiedUser(user) ? (user.email?.trim().toLowerCase() || null) : null;
  const meta = user.user_metadata ?? null;
  const existing = await getProfile(user.id);

  const typedName = metaString(meta, "full_name");
  const fullName = typedName ?? existing?.fullName ?? (email ? email.split("@")[0] : "PortPass member");
  // A new account with no name typed: the name above is only a stand-in,
  // never shown to a business. A name typed at sign-up replaces it.
  const nameFromEmail = typedName ? false : existing ? undefined : true;
  const phoneFromSignup = metaString(meta, "phone_e164");
  const isFounder = email !== null && platformOwnerEmails().includes(email);
  const platformRole = existing?.platformRole ?? (isFounder ? "platform_owner" : null);

  // One phone per account: a number typed at sign-up that another account
  // already has is left off (sign-up refuses it before the code is sent;
  // this covers a race). Never a reason to fail the sign-in itself: if the
  // check can't run, the new number is left off too, and if the number is
  // taken between the check and the save (23505), it is saved without it.
  const keptPhone = existing?.phoneE164 ?? null;
  let phoneE164 = phoneFromSignup ?? existing?.phoneE164 ?? user.phone ?? null;
  if (phoneE164 && phoneE164 !== existing?.phoneE164) {
    const takenBy = await phoneTakenBy(phoneE164, { userId: user.id }).catch(() => "unknown");
    if (takenBy) phoneE164 = keptPhone;
  }

  const profile = { userId: user.id, fullName, nameFromEmail, platformRole };
  try {
    await upsertProfile({ ...profile, phoneE164 });
  } catch (error) {
    if ((error as { code?: string } | null)?.code !== "23505" || phoneE164 === keptPhone) throw error;
    await upsertProfile({ ...profile, phoneE164: keptPhone });
  }

  // A new account: note the Terms and Privacy versions they signed up under.
  // Never a reason to fail the sign-in itself: the one-time code is already
  // spent by now, so a hiccup here would lock a new person out.
  if (!existing) {
    await recordLegalAcceptance(user.id, { terms: TERMS_OF_SERVICE.version, privacy: PRIVACY_POLICY.version }).catch((error) => {
      console.error("bootstrap: legal acceptance not recorded", (error as { code?: string } | null)?.code ?? "");
    });
  }

  if (!existing) {
    const source = cleanSignupSource(options.signupSource) ?? cleanSignupSource(metaString(meta, "signup_source"));
    if (source) {
      await setSignupSource(user.id, source).catch((error) => {
        console.error("bootstrap: sign-up source not recorded", (error as { code?: string } | null)?.code ?? "");
      });
    }
  }

  if (!existing && isFounder) {
    await logAudit({ actorUserId: user.id, action: "profile.platform_owner_granted", targetTable: "profiles", targetId: user.id, after: { email } });
  }

  if (email) {
    const memberships = await listMemberships(user.id);
    for (const invite of await listPendingInvitesForEmail(email)) {
      // An invitation can add a person or raise their role, never lower
      // it: an old invitation that is sent again must not turn an owner
      // back into staff, or take away access they were given since.
      const held = memberships.find((m) => m.organizationId === invite.organizationId);
      const raises = !held || ORG_ROLES.indexOf(invite.role) > ORG_ROLES.indexOf(held.role);
      if (raises) {
        await upsertMembership({
          organizationId: invite.organizationId,
          userId: user.id,
          role: invite.role,
          canViewMedical: invite.canViewMedical || Boolean(held?.canViewMedical),
          invitedBy: invite.invitedBy,
        });
      }
      await markInviteAccepted(invite.id);
      if (raises && invite.role === "org_owner") await markOrganizationClaimed(invite.organizationId);
      await logAudit({
        actorUserId: user.id,
        organizationId: invite.organizationId,
        action: "invite.accepted",
        targetTable: "organization_invites",
        targetId: invite.id,
        after: { role: invite.role, can_view_medical: invite.canViewMedical },
      });
    }

    let person = await findPersonByUser(user.id);
    if (!person) {
      const byEmail = await findPersonByEmail(email);
      if (byEmail && !byEmail.authUserId) {
        await linkPersonToUser(byEmail.id, user.id);
        person = byEmail;
      } else if (!byEmail) {
        person = await createPerson({ name: fullName, email, phoneE164: phoneFromSignup ?? user.phone ?? null, authUserId: user.id });
      }
    }
    // Guest registrations made with this email now belong to the account
    // (speed & sign-in brief, 2.1). Idempotent: only unlinked rows move.
    if (person) {
      const linked = await linkRegistrationsToPerson(person.id, email).catch((error) => {
        console.error("bootstrap: linking registrations failed", error);
        return 0;
      });
      if (linked > 0) await logAudit({ actorUserId: user.id, action: "registrations.linked_to_account", targetTable: "registrations", targetId: person.id, after: { linked } });
    }
  }
  return { created: !existing };
}
