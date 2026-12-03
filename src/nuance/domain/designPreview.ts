import type { Composition } from "./composition";
import type { SizingStudy } from "./formStudies";

const channels = (hex: string) => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
const luminance = (hex: string) => channels(hex).map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
  .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
export function previewContrast(a: string, b: string): number {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
function readableOn(background: string, preferred?: string): string {
  if (preferred && previewContrast(background, preferred) >= 4.5) return preferred;
  return previewContrast(background, "#FFFFFF") > previewContrast(background, "#000000") ? "#FFFFFF" : "#000000";
}
function mix(a: string, b: string, amount: number): string {
  const second = channels(b);
  return "#" + channels(a).map((value, index) => Math.round(value * (1 - amount) + second[index] * amount).toString(16).padStart(2, "0")).join("");
}

/** Initial role assignment; saved palette colors and source documents remain untouched. */
export function previewColors(composition?: Composition) {
  const colors = composition?.colors.map(color => color.hex) ?? ["#F6F5F2", "#E7E5DF", "#343B36"];
  const sorted = [...colors].sort((a, b) => luminance(b) - luminance(a));
  const background = sorted[0];
  const ink = readableOn(background, sorted[sorted.length - 1]);
  const surfaceCandidate = mix(background, ink, 0.035);
  const surface = previewContrast(surfaceCandidate, ink) >= 4.5 ? surfaceCandidate : background;
  const accent = [...colors].sort((a, b) => {
    const chroma = (hex: string) => Math.max(...channels(hex)) - Math.min(...channels(hex));
    return chroma(b) - chroma(a) || previewContrast(background, b) - previewContrast(background, a);
  })[0];
  return { background, surface, ink, muted: readableOn(surface, mix(ink, background, 0.24)), accent, accentInk: readableOn(accent), border: mix(background, ink, 0.18), colors };
}

/** Map the selected resolved scale to bounded example dimensions for a small preview. */
export function previewSizing(study?: SizingStudy) {
  if (!study) return { gap: 12, padding: 20, section: 28, control: 36 };
  const tokens = study.resolvedTokens.filter(token => token.value > 0);
  const at = (fraction: number, min: number, max: number) => Math.max(min, Math.min(max,
    tokens[Math.min(tokens.length - 1, Math.floor((tokens.length - 1) * fraction))]?.value ?? min));
  return { gap: at(0.3, 6, 20), padding: at(0.45, 12, 32), section: at(0.6, 20, 40), control: at(0.75, 30, 48) };
}
