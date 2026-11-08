import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond } from "next/font/google";
import "../boda/invitacion.css";

/**
 * The couple's private page (Brief 06, slice 3). Same paper-and-olive theme as
 * the invitation, so editing it feels like working on the invitation itself
 * rather than on the shop's admin panel.
 *
 * The URL carries the admin token: never indexed, never cached by a crawler
 * (next.config.ts adds X-Robots-Tag for /mi-boda too).
 */
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { absolute: "Mi boda" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  themeColor: "#f6f1e7",
};

export default function MiBodaLayout({ children }: { children: React.ReactNode }) {
  return <div className={`invitacion ${cormorant.variable} flex-1`}>{children}</div>;
}
