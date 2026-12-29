import type { ReactNode } from "react";
import { ownerThemeVars, type OwnerTheme } from "@/lib/ownerTheme";
import "@/app/business/owner-theme.css";

// Wraps a screen in a business's own look (lib/ownerTheme.ts), or draws it
// exactly as before when there is none.
export function OwnerThemeFrame({ look, children }: { look: OwnerTheme | null; children: ReactNode }) {
  if (!look) return <>{children}</>;
  return (
    <div className="owner-theme" data-owner-theme="" style={ownerThemeVars(look) as React.CSSProperties}>
      {children}
    </div>
  );
}
