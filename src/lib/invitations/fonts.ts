import { Caveat, Cormorant_Garamond, Fraunces } from "next/font/google";

/**
 * Faces for the invitation themes, shared by /boda and /mi-boda.
 *
 * Cormorant (clasico, the default) is preloaded. Fraunces and Caveat belong to
 * "rustico" only, so they are NOT preloaded: the browser fetches them when a
 * rustic invitation actually uses them, and a classic one never pays for them.
 */
export const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

export const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  // Variable font: weight plus the SOFT / WONK axes the rustic theme sets.
  axes: ["SOFT", "WONK"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

export const caveat = Caveat({
  variable: "--font-caveat",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
  preload: false,
});

export const invitationFontVars = `${cormorant.variable} ${fraunces.variable} ${caveat.variable}`;
