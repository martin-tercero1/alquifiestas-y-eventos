import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { coupleNames } from "./content";
import { dottedDate, weddingDate } from "./format";
import type { PublicInvitation } from "./load";
import { themeOf, type Theme } from "./themes";

/**
 * The picture WhatsApp shows above an invitation link. For most guests this is
 * the invitation's first impression — before they tap anything — so it carries
 * the names and the date on its own, legible as a thumbnail, in the couple's
 * chosen design.
 *
 * Shared by /boda/[slug] and /boda/[slug]/[token]. A missing invitation still
 * gets a plain "Invitación" card rather than an error image.
 *
 * Satori (next/og) notes: no `inset` shorthand, and every multi-child box needs
 * an explicit `display: flex` — fragments do not lay out as columns.
 */

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 };

const NM = join(process.cwd(), "node_modules/@fontsource");

type Font = { name: string; data: Buffer; style: "normal" | "italic"; weight: 400 | 500 };

async function fontsFor(theme: Theme): Promise<{ serif: string; script: string; fonts: Font[] }> {
  if (theme.id === "rustico") {
    const [serif, serifItalic, script] = await Promise.all([
      readFile(join(NM, "fraunces/files/fraunces-latin-400-normal.woff")),
      readFile(join(NM, "fraunces/files/fraunces-latin-400-italic.woff")),
      readFile(join(NM, "caveat/files/caveat-latin-500-normal.woff")),
    ]);
    return {
      serif: "Fraunces",
      script: "Caveat",
      fonts: [
        { name: "Fraunces", data: serif, style: "normal", weight: 400 },
        { name: "Fraunces", data: serifItalic, style: "italic", weight: 400 },
        { name: "Caveat", data: script, style: "normal", weight: 500 },
      ],
    };
  }
  const [serif, serifItalic] = await Promise.all([
    readFile(join(NM, "cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff")),
    readFile(join(NM, "cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff")),
  ]);
  return {
    serif: "Cormorant",
    script: "Cormorant",
    fonts: [
      { name: "Cormorant", data: serif, style: "normal", weight: 500 },
      { name: "Cormorant", data: serifItalic, style: "italic", weight: 500 },
    ],
  };
}

export async function shareImage(inv: PublicInvitation | null): Promise<ImageResponse> {
  const theme = themeOf(inv?.theme);
  const p = theme.palette;
  const rustic = theme.id === "rustico";
  const { serif, script, fonts } = await fontsFor(theme);

  const a = inv?.content.partnerA ?? "";
  const b = inv?.content.partnerB ?? "";
  const names = inv ? coupleNames(inv.content) : "Invitación";
  // Long names ("María José & Juan Carlos") must still fit on one line.
  const len = a.length + b.length;
  const nameSize = len > 26 ? 84 : len > 18 ? 104 : 128;
  const kicker = inv?.content.kicker && inv.content.kicker.length <= 40 ? inv.content.kicker : "Nos casamos";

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
          background: p.paper,
          fontFamily: serif,
          color: p.ink,
        }}
      >
        {rustic ? (
          // One stitched edge, like twine around a kraft card.
          <div
            style={{
              position: "absolute",
              top: 30, left: 30, right: 30, bottom: 30,
              border: `3px dashed ${p.ruleStrong}`,
              borderRadius: 22,
              display: "flex",
            }}
          />
        ) : (
          <>
            {/* Inset double rule, like the border of a printed card. */}
            <div
              style={{
                position: "absolute",
                top: 28, left: 28, right: 28, bottom: 28,
                border: `1px solid ${p.ruleStrong}`,
                display: "flex",
              }}
            />
            <div
              style={{
                position: "absolute",
                top: 38, left: 38, right: 38, bottom: 38,
                border: `1px solid ${p.rule}`,
                display: "flex",
              }}
            />
          </>
        )}

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div
            style={
              rustic
                ? { fontFamily: script, fontSize: 46, color: p.accentText }
                : { fontSize: 28, letterSpacing: 10, color: p.accentText, textTransform: "uppercase" }
            }
          >
            {kicker}
          </div>

          {a && b ? (
            <div style={{ display: "flex", alignItems: "center", marginTop: rustic ? 14 : 26 }}>
              <span style={{ fontSize: nameSize, lineHeight: 1 }}>{a}</span>
              <span
                style={
                  rustic
                    ? { fontFamily: script, fontSize: nameSize * 0.75, color: p.accent, margin: "0 30px" }
                    : { fontSize: nameSize * 0.7, fontStyle: "italic", color: p.accent, margin: "0 34px" }
                }
              >
                &amp;
              </span>
              <span style={{ fontSize: nameSize, lineHeight: 1 }}>{b}</span>
            </div>
          ) : (
            <div style={{ fontSize: 112, marginTop: 26 }}>{names}</div>
          )}

          {inv ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              {rustic ? (
                <svg width="252" height="51" viewBox="0 0 168 34" fill="none" stroke={p.accent} strokeLinecap="round" style={{ marginTop: 24 }}>
                  <path d="M6 20c22-3 46-6 78-6s56 3 78 7" strokeWidth="1.4" />
                  {[
                    [22, 18, -1], [38, 16, 1], [54, 15, -1], [70, 14, 1],
                    [98, 14, -1], [114, 15, 1], [130, 16, -1], [146, 18, 1],
                  ].map(([x, y, s], i) => (
                    <path
                      key={i}
                      d={`M${x} ${y}c3 ${-7 * s} 9 ${-9 * s} 12 ${-9 * s}c-1 ${5 * s} -6 ${9 * s} -12 ${9 * s}Z`}
                      fill={p.accent}
                      fillOpacity={0.22}
                      strokeWidth="1.1"
                    />
                  ))}
                  <circle cx="84" cy="14" r="2.6" fill={p.accent} stroke="none" />
                </svg>
              ) : (
                <div style={{ display: "flex", alignItems: "center", marginTop: 34 }}>
                  <div style={{ width: 120, height: 1, background: p.rule }} />
                  <div
                    style={{
                      width: 12,
                      height: 12,
                      background: p.accent,
                      transform: "rotate(45deg)",
                      margin: "0 22px",
                    }}
                  />
                  <div style={{ width: 120, height: 1, background: p.rule }} />
                </div>
              )}
              <div style={{ fontSize: 50, letterSpacing: 6, marginTop: rustic ? 18 : 30 }}>
                {dottedDate(inv.eventDate)}
              </div>
              <div style={{ fontSize: 34, fontStyle: "italic", color: p.inkSoft, marginTop: 6 }}>
                {weddingDate(inv.eventDate)}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    ),
    { ...SHARE_IMAGE_SIZE, fonts },
  );
}
