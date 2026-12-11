/**
 * Invitation designs (Brief 06).
 *
 * A theme is pure presentation: CSS custom properties under
 * `[data-tema="<id>"]` in src/app/boda/invitacion.css, an ornament, and a
 * palette for the WhatsApp share image. Content and layout are shared, so a
 * couple can switch designs at any time without rewriting anything.
 *
 * "clasico" is the básico/default: what staff create and what any unknown
 * value falls back to.
 */

export type ThemeId = "clasico" | "rustico";

export type Theme = {
  id: ThemeId;
  label: string;
  /** One line for the couple's picker. */
  description: string;
  /** Colours for the picker swatch and the share image. Mirrors the CSS. */
  palette: {
    paper: string;
    card: string;
    ink: string;
    inkSoft: string;
    accent: string;
    accentText: string;
    rule: string;
    ruleStrong: string;
    primary: string;
  };
};

export const THEMES: Record<ThemeId, Theme> = {
  clasico: {
    id: "clasico",
    label: "Clásico",
    description: "Marfil y oliva, letra elegante. Sobrio y atemporal.",
    palette: {
      paper: "#f6f1e7",
      card: "#fbf8f2",
      ink: "#2d3327",
      inkSoft: "#545c4b",
      accent: "#9a7b4f",
      accentText: "#7f6237",
      rule: "#ddd3c1",
      ruleStrong: "#c9b896",
      primary: "#4a5a3c",
    },
  },
  rustico: {
    id: "rustico",
    label: "Rústico",
    description: "Papel kraft, terracota y ramas. De hacienda y campo.",
    palette: {
      paper: "#f1e6d3",
      card: "#f8f1e4",
      ink: "#3b2a1e",
      inkSoft: "#65503f",
      accent: "#b5532c",
      accentText: "#9a4423",
      rule: "#d8c4a5",
      ruleStrong: "#c9b28c",
      primary: "#56653f",
    },
  },
};

export const DEFAULT_THEME: ThemeId = "clasico";

export function themeOf(id: string | null | undefined): Theme {
  return THEMES[(id as ThemeId) in THEMES ? (id as ThemeId) : DEFAULT_THEME];
}

export const THEME_LIST: Theme[] = [THEMES.clasico, THEMES.rustico];
