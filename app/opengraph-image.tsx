import { ImageResponse } from "next/og";
import { OgCard } from "@/lib/og/OgCard";
import { ogFonts } from "@/lib/og/PMark";

export const alt = "PortPass | Book local businesses across The Bahamas";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    <OgCard title="Book local businesses across The Bahamas." subtitle="Classes, tours, tables, appointments and events. Book online, then pay the business directly by cash or bank transfer." />,
    { ...size, fonts: await ogFonts() },
  );
}
