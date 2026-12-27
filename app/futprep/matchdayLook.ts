import type { CSSProperties } from "react";
import { MATCHDAY, tokenStyle } from "@/lib/futprepTheme";
import "./matchday-look.css";

// Look B "Matchday" on Futprep's own pages (Bex, 12 Dec 2026): a page puts
// these on its <main> (id and style), and matchday-look.css does the rest.
export const MATCHDAY_ID = "fm-look";
export const matchdayStyle = tokenStyle(MATCHDAY) as CSSProperties;
