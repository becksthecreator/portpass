import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPage, liveBusinessNames } from "@/app/_components/CategoryPage";
import { sectionDescription } from "@/lib/seo/titles";
import { listSections } from "@/db/categories";
import { hiddenRobots, SHOP_PUBLIC } from "@/lib/hiddenFeatures";

// /shop is the Shop Bahamian section (brief 15, §4). It needs its own file
// because /shop/<org> and /shop/<org>/drop/<slug> live under this folder,
// and Next serves a static segment before app/[category]; the page itself
// is the same data-driven section page every section gets.
export const revalidate = 300;

const SECTION = "shop";

async function shopSection() {
  try {
    return (await listSections()).find((s) => s.slug === SECTION) ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  if (!SHOP_PUBLIC) return { robots: hiddenRobots(SHOP_PUBLIC) };
  const section = await shopSection();
  if (!section) return {};
  const names = await liveBusinessNames(SECTION);
  const title = `${section.name} | PortPass Bahamas`;
  const description = names.length > 0 ? "Drops and pre-orders from Bahamian brands. Reserve your size, pay the brand directly." : sectionDescription(section.name, []);
  const url = "https://portpassbahamas.com/shop";
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: "PortPass Bahamas", title, description, url },
    robots: names.length === 0 ? { index: false, follow: true } : undefined,
  };
}

export default async function ShopSectionPage() {
  if (!SHOP_PUBLIC) notFound();
  const section = await shopSection();
  if (!section) notFound();
  return <CategoryPage section={section} />;
}
