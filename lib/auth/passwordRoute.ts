import "server-only";
import { NextResponse } from "next/server";
import type { AuthFailure } from "./password";

// Small pieces the password routes (app/api/auth/password/*) share.

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function str(body: Record<string, unknown>, key: string, max: number): string {
  return typeof body[key] === "string" ? body[key].trim().slice(0, max) : "";
}

// The password exactly as typed (spaces count), refused when absurdly long.
export function rawPassword(body: Record<string, unknown>): string {
  return typeof body.password === "string" ? body.password.slice(0, 200) : "";
}

// Where Supabase's emailed links come back to: this site's confirm route.
export function confirmUrl(request: Request, flow?: "recovery"): string {
  const url = new URL("/api/auth/confirm", new URL(request.url).origin);
  if (flow) url.searchParams.set("flow", flow);
  return url.toString();
}

export function limited(scope: "ip" | "email", retryAfter: number, step: string) {
  console.warn("auth_password_limited", { step, scope, retryAfter });
  return NextResponse.json({ error: "Too many tries for now. Wait a few minutes and try again.", code: "rate_limited", retryAfter }, { status: 429 });
}

// Status and code only in the log: a provider message can quote the address.
export function failed(f: AuthFailure, step: string, provider?: { code?: string | null; status?: number | null } | null) {
  console.warn("auth_password_failed", { step, code: f.code, providerCode: provider?.code ?? null, providerStatus: provider?.status ?? null });
  return NextResponse.json({ error: f.error, code: f.code }, { status: f.status });
}

// While Supabase signs new accounts in without confirming their email,
// passwords aren't used at all (lib/auth/settings.ts).
export const NOT_SWITCHED_ON = () =>
  NextResponse.json({ error: "Passwords aren’t switched on yet. Use “Email me a code instead”.", code: "not_available" }, { status: 503 });

export const NOT_CONFIGURED = () => NextResponse.json({ error: "Sign-in isn't available right now." }, { status: 503 });
