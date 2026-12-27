"use client";

import { useSearchParams } from "next/navigation";
import { registerBrandName } from "@/lib/registerProgramUrl";

// The class name in the register page's header. It follows ?program, so
// it changes with the class picked, as the address and title do (the
// forms swap the address in place; lib/registerProgramUrl.ts).
export function ProgramBrandName({ names, fallback }: { names: Record<string, string>; fallback: string }) {
  const program = useSearchParams().get("program");
  return <b>{registerBrandName(program, names, fallback).toUpperCase()}</b>;
}
