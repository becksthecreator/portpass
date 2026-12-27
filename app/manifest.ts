import type { MetadataRoute } from "next";
import { MEMBER_PASS } from "@/lib/hiddenFeatures";

// The installable app's manifest (round 5, §6). start_url carries
// ?source=pwa so opens from the home screen are counted (pwa_open in
// lib/analytics.ts). The icons are the Prow app icons from
// PortPass-Logo-Files.zip (Harbour Signal); the maskable one keeps the
// mark inside Android's safe zone so no shape clips it.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PortPass Bahamas",
    short_name: "PortPass",
    description: "Classes, tours, tables, appointments and events from businesses across The Bahamas. Book online, then pay the business directly by cash or bank transfer.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    background_color: "#F5F6F8",
    theme_color: "#0D1B3D",
    lang: "en",
    categories: ["sports", "travel", "lifestyle"],
    // Long-press the home-screen icon: straight to the Member Pass (brief 10),
    // while it is switched on (lib/hiddenFeatures.ts).
    // Futprep staff: straight to the coaching workspace (sign-in first if needed).
    shortcuts: [
      ...(MEMBER_PASS ? [{ name: "Member Pass", short_name: "Pass", url: "/pass?source=pwa", description: "Show your PortPass Member Pass at the counter" }] : []),
      { name: "Futprep staff", short_name: "Futprep staff", url: "/futprep/staff/coach?source=pwa", description: "Open your Futprep sessions and class lists" },
    ],
    icons: [
      { src: "/brand/icons/app-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icons/app-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icons/app-icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
