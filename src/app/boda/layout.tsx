import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond } from "next/font/google";
import "./invitacion.css";

/**
 * Wedding invitations (Brief 06) are a third product in this codebase, next to
 * the shop and the panel: no shop header, no la hoja, no WhatsApp button to the
 * business. The guest came to see the couple's invitation, nothing else.
 *
 * Never indexed. The metadata here covers the HTML; next.config.ts adds an
 * X-Robots-Tag header so the OG image and .ics are covered too.
 */

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#f6f1e7",
};

export default function BodaLayout({ children }: { children: React.ReactNode }) {
  return <div className={`invitacion ${cormorant.variable} flex-1`}>{children}</div>;
}
