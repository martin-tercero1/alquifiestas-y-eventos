import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { coupleNames } from "./content";
import { dottedDate, weddingDate } from "./format";
import type { PublicInvitation } from "./load";

/**
 * The picture WhatsApp shows above an invitation link. For most guests this is
 * the invitation's first impression — before they tap anything — so it carries
 * the names and the date on its own, legible as a thumbnail.
 *
 * Shared by /boda/[slug] and /boda/[slug]/[token]. A missing invitation still
 * gets a plain "Invitación" card rather than an error image.
 */

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

const FONT_DIR = join(process.cwd(), "node_modules/@fontsource/cormorant-garamond/files");

export async function shareImage(inv: PublicInvitation | null): Promise<ImageResponse> {
  const size = SHARE_IMAGE_SIZE;
  const [serif, serifItalic] = await Promise.all([
    readFile(join(FONT_DIR, "cormorant-garamond-latin-500-normal.woff")),
    readFile(join(FONT_DIR, "cormorant-garamond-latin-500-italic.woff")),
  ]);

  const a = inv?.content.partnerA ?? "";
  const b = inv?.content.partnerB ?? "";
  const names = inv ? coupleNames(inv.content) : "Invitación";
  // Long names ("María José & Juan Carlos") must still fit on one line.
  const len = a.length + b.length;
  const nameSize = len > 26 ? 84 : len > 18 ? 104 : 128;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
          background: "#f6f1e7",
          fontFamily: "Cormorant",
          color: "#2d3327",
        }}
      >
        {/* Inset double rule, like the border of a printed card. */}
        <div
          style={{
            position: "absolute",
            top: 28, left: 28, right: 28, bottom: 28,
            border: "1px solid #c9b896",
            display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 38, left: 38, right: 38, bottom: 38,
            border: "1px solid #ddd3c1",
            display: "flex",
          }}
        />

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontSize: 28, letterSpacing: 10, color: "#7f6237", textTransform: "uppercase" }}>
            {inv?.content.kicker && inv.content.kicker.length <= 40 ? inv.content.kicker : "Nos casamos"}
          </div>

          {a && b ? (
            <div style={{ display: "flex", alignItems: "center", marginTop: 26 }}>
              <span style={{ fontSize: nameSize, lineHeight: 1 }}>{a}</span>
              <span style={{ fontSize: nameSize * 0.7, fontStyle: "italic", color: "#9a7b4f", margin: "0 34px" }}>&amp;</span>
              <span style={{ fontSize: nameSize, lineHeight: 1 }}>{b}</span>
            </div>
          ) : (
            <div style={{ fontSize: 112, marginTop: 26 }}>{names}</div>
          )}

          {inv ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", marginTop: 34, color: "#9a7b4f" }}>
                <div style={{ width: 120, height: 1, background: "#ddd3c1" }} />
                <div
                  style={{
                    width: 12,
                    height: 12,
                    background: "#9a7b4f",
                    transform: "rotate(45deg)",
                    margin: "0 22px",
                  }}
                />
                <div style={{ width: 120, height: 1, background: "#ddd3c1" }} />
              </div>
              <div style={{ fontSize: 50, letterSpacing: 6, marginTop: 30 }}>{dottedDate(inv.eventDate)}</div>
              <div style={{ fontSize: 34, fontStyle: "italic", color: "#545c4b", marginTop: 6 }}>
                {weddingDate(inv.eventDate)}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Cormorant", data: serif, style: "normal", weight: 500 },
        { name: "Cormorant", data: serifItalic, style: "italic", weight: 500 },
      ],
    },
  );
}
