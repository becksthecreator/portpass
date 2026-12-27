import { authEnv } from "./env";

// Whether passwords are safe to use at all (sign-up, sign-in, reset): Supabase must ask new
// accounts to confirm their email ("Confirm email" on, so mailer_autoconfirm
// is false) and must allow sign-ups at all. With "Confirm email" off,
// Supabase would sign a password account in before anyone proved the
// address was theirs, so the form offers the emailed code instead until
// Antonio switches it on. Read from Supabase's public settings address (no
// secret involved) and remembered for five minutes, like the Google check.
export async function passwordSignUpReady(fetcher: typeof fetch = fetch): Promise<boolean> {
  const env = authEnv();
  if (!env) return false;
  try {
    const response = await fetcher(`${env.url}/auth/v1/settings`, { headers: { apikey: env.key }, next: { revalidate: 300 } });
    if (!response.ok) return false;
    const settings = (await response.json()) as { mailer_autoconfirm?: unknown; disable_signup?: unknown; external?: Record<string, unknown> } | null;
    return settings?.mailer_autoconfirm === false && settings?.disable_signup !== true && settings?.external?.email !== false;
  } catch {
    return false;
  }
}
