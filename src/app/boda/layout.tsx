import type { Metadata, Viewport } from "next";
import { invitationFontVars } from "@/lib/invitations/fonts";
import "./invitacion.css";

/**
 * Wedding invitations (Brief 06) are a third product in this codebase, next to
 * the shop and the panel: no shop header, no la hoja, no WhatsApp button to the
 * business. The guest came to see the couple's invitation, nothing else.
 *
 * Never indexed. The metadata here covers the HTML; next.config.ts adds an
 * X-Robots-Tag header so the OG image and .ics are covered too.
 */


export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  themeColor: "#f6f1e7",
};

export default function BodaLayout({ children }: { children: React.ReactNode }) {
  return <div className={`invitacion ${invitationFontVars} flex-1`}>{children}</div>;
}
