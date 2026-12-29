import type { ReactNode } from "react";
import { OwnerThemeFrame } from "@/app/_components/OwnerThemeFrame";
import { futprepOwnerTheme } from "@/lib/ownerTheme";

// Futprep's staff screens (/futprep/staff/...) in the look of Futprep's own
// page (lib/ownerTheme.ts futprepOwnerTheme: its black, pink and bone).
// Only colours and type change: sign-in, roles and what each screen shows
// are exactly as before, and the staff bar keeps PortPass's colours
// (owner-theme.css).
export default function FutprepStaffLayout({ children }: { children: ReactNode }) {
  return <OwnerThemeFrame look={futprepOwnerTheme()}>{children}</OwnerThemeFrame>;
}
