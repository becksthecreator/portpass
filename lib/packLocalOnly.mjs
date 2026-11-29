// The Futprep shareholder pack's own guard (Security on #309), on top of
// lib/localStackOnly.mjs. The pack seed renames and deletes Futprep rows
// with the secret key, so before any client is made it refuses anything
// that is not the throwaway local Supabase stack. A refusal names the check
// that failed and never repeats a URL or a key.
// Plain JavaScript, so the .mjs capture script and the .ts seed can share it.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
// Production's Supabase project ref.
const PRODUCTION_REF = "cdckqdftrhkwkhvomqwg";

/** @param {string | undefined} url */
function isLocalUrl(url) {
  try {
    const parsed = new URL(url ?? "");
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && LOCAL_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/** @param {string} jwt */
function jwtPayload(jwt) {
  try {
    return JSON.parse(Buffer.from(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  } catch {
    return null;
  }
}

/**
 * What is wrong with this environment for the pack, or null when it is the
 * local stack. Pure: reads only the object it is given.
 * @param {Record<string, string | undefined>} env
 * @returns {string | null}
 */
export function packLocalOnlyProblem(env) {
  const url = env.SUPABASE_URL ?? "";
  if (!url) return "SUPABASE_URL is not set.";
  if (url.toLowerCase().includes("supabase.co")) return "SUPABASE_URL is a hosted Supabase address.";
  if (url.toLowerCase().includes(PRODUCTION_REF)) return "SUPABASE_URL names the production project.";
  if (!isLocalUrl(url)) return "SUPABASE_URL is not http(s) on localhost, 127.0.0.1 or ::1.";

  if (env.NEXT_PUBLIC_SUPABASE_URL && !isLocalUrl(env.NEXT_PUBLIC_SUPABASE_URL)) return "NEXT_PUBLIC_SUPABASE_URL is set to a non-local address.";
  if (env.SUPABASE_PROJECT_REF) return "SUPABASE_PROJECT_REF is set (a hosted project).";
  if (env.VERCEL_ENV === "production") return "VERCEL_ENV is production.";
  if (env.VERCEL === "1") return "VERCEL is 1 (running on Vercel).";

  // The keys. A JWT from the local stack is issued by "supabase-demo" and
  // names no project; a hosted project's names its ref. An opaque key
  // (sb_secret_…, sb_publishable_…) can't be told apart by its shape, so
  // for those the address checks above are the guard.
  for (const name of ["SUPABASE_SECRET_KEY", "SUPABASE_PUBLISHABLE_KEY"]) {
    const key = env[name];
    if (!key) continue;
    if (key.includes(PRODUCTION_REF)) return `${name} names the production project.`;
    if (key.split(".").length === 3) {
      const payload = jwtPayload(key);
      if (!payload) return `${name} is not a readable key.`;
      if (payload.ref) return `${name} belongs to a hosted project.`;
      if (payload.iss !== "supabase-demo") return `${name} was not issued by a local Supabase stack.`;
    }
  }
  return null;
}

/**
 * Throws (so the script exits non-zero) unless this is the local stack.
 * @param {Record<string, string | undefined>} [env]
 */
export function assertPackLocalOnly(env = process.env) {
  const problem = packLocalOnlyProblem(env);
  if (problem) throw new Error(`Refusing to run the Futprep shareholder pack: ${problem} It runs only against a throwaway local Supabase stack.`);
}
