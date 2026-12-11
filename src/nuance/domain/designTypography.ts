import type { SizingStudy } from "./formStudies";
import { typefaceById, type TypefaceSelection } from "./typefaces";

export type TypographyRole = "headings" | "body";
export interface TypographyStyle {
  weight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  sizeToken?: string;
}
export type DesignTypography = Partial<Record<TypographyRole, TypographyStyle>>;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);

/** Optional overrides preserve the original template typography when absent. */
export function readDesignTypography(raw: unknown, body: TypefaceSelection, heading?: TypefaceSelection): DesignTypography | undefined {
  if (raw === undefined) return undefined;
  if (!object(raw) || Object.keys(raw).some(key => !["body", "headings"].includes(key))) throw new Error("Unsupported advanced typography settings.");
  const result: DesignTypography = {};
  for (const role of ["body", "headings"] as const) {
    const value = raw[role];
    if (value === undefined) continue;
    if (!object(value) || Object.keys(value).some(key => !["weight", "lineHeight", "letterSpacing", "sizeToken"].includes(key))) throw new Error("Unsupported advanced typography settings.");
    const font = typefaceById((role === "headings" ? heading ?? body : body).fontId);
    if (value.weight !== undefined && (typeof value.weight !== "number" || !font.availableWeights.includes(value.weight))
      || value.lineHeight !== undefined && (typeof value.lineHeight !== "number" || !Number.isFinite(value.lineHeight) || value.lineHeight < 1 || value.lineHeight > 2.5)
      || value.letterSpacing !== undefined && (typeof value.letterSpacing !== "number" || !Number.isFinite(value.letterSpacing) || value.letterSpacing < -0.1 || value.letterSpacing > 0.2)
      || value.sizeToken !== undefined && (typeof value.sizeToken !== "string" || !/^size-([1-9]|1[0-2])$/.test(value.sizeToken))) {
      throw new Error("Unsupported advanced typography settings.");
    }
    if (Object.keys(value).length) result[role] = { ...value } as TypographyStyle;
  }
  return Object.keys(result).length ? result : undefined;
}

export function typographySizingIssue(typography?: DesignTypography, sizing?: SizingStudy): string {
  const missing = [...new Set(Object.values(typography ?? {}).flatMap(style => style.sizeToken && !sizing?.resolvedTokens.some(token => token.name === style.sizeToken && token.value > 0) ? [style.sizeToken] : []))];
  return !missing.length ? "" : !sizing ? "Choose a Size & Space system to apply the font-size mappings in Type."
    : `The selected Size & Space system has no ${missing.join(", ")} used by Type. Choose another study or edit the font-size mappings.`;
}

export function typographySize(style?: TypographyStyle, sizing?: SizingStudy): number | undefined {
  return sizing?.resolvedTokens.find(token => token.name === style?.sizeToken && token.value > 0)?.value;
}
