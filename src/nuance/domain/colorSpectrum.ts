import { hexToOklab, oklchToHex } from "./extension";
import { normalizeHex } from "./composition";

export const COLOR_SPECTRUM_VERSION = "oklch-tones-v1";
const tones = [
  [50, 0.96], [100, 0.92], [200, 0.86], [300, 0.78], [400, 0.70], [500, 0.62],
  [600, 0.53], [700, 0.44], [800, 0.35], [900, 0.26], [950, 0.16],
] as const;

/** Derived tones never replace the source. Reduce chroma toward either end and fit sRGB at fixed hue. */
export function colorSpectrum(source: string) {
  const original = normalizeHex(source);
  if (!original) throw new Error("A color spectrum needs a valid HEX color.");
  const lab = hexToOklab(original), chroma = Math.hypot(lab.a, lab.b);
  const hue = Math.atan2(lab.b, lab.a) * 180 / Math.PI;
  return { original, shades: tones.map(([step, lightness]) => ({ step,
    hex: oklchToHex(lightness, chroma < 0.0001 ? 0 : chroma * Math.min(1, lightness / 0.62, (1 - lightness) / 0.38), hue),
  })) };
}
