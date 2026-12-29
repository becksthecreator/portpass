import type { ReactNode } from "react";
import { OwnerThemeFrame } from "@/app/_components/OwnerThemeFrame";
import { getOwnerLookBySlug } from "@/db/ownerLook";

// Every owner screen of a business (/business/<slug>/...) in that
// business's own look when it has one (lib/ownerTheme.ts: the classes
// layout, and Futprep). Only colours and type change: each screen still checks
// who may see it, and shows what it showed before. A business without its
// own look renders exactly as before, with nothing added.
export default async function BusinessOwnerLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <OwnerThemeFrame look={await getOwnerLookBySlug(slug)}>{children}</OwnerThemeFrame>;
}
