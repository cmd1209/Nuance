import { hexToOklab, oklchToHex } from "./extension";
import { normalizeHex } from "./composition";

export const COLOR_SPECTRUM_VERSION = "oklch-anchored-tones-v2";
const tones = [
  [50, 0.96], [100, 0.92], [200, 0.86], [300, 0.78], [400, 0.70], [500, 0.62],
  [600, 0.53], [700, 0.44], [800, 0.35], [900, 0.26], [950, 0.16],
] as const;

/** Assign the exact source to its nearest 300–700 lightness, then shape both sides around it. */
export function colorSpectrum(source: string) {
  const original = normalizeHex(source);
  if (!original) throw new Error("A color spectrum needs a valid HEX color.");
  const lab = hexToOklab(original), chroma = Math.hypot(lab.a, lab.b);
  const sourceLightness = Math.max(0, Math.min(1, lab.l));
  const hue = Math.atan2(lab.b, lab.a) * 180 / Math.PI;
  const anchor = tones.filter(([step]) => step >= 300 && step <= 700)
    .reduce((nearest, tone) => Math.abs(tone[1] - sourceLightness) < Math.abs(nearest[1] - sourceLightness) ? tone : nearest);
  const [originalStep, anchorLightness] = anchor;
  const lightEnd = Math.max(0.98, sourceLightness), darkEnd = Math.min(0.12, sourceLightness);
  return { original, originalStep, shades: tones.map(([step, target]) => {
    if (step === originalStep) return { step, hex: original, original: true };
    const lighter = step < originalStep;
    const fraction = lighter ? (target - anchorLightness) / (tones[0][1] - anchorLightness)
      : (anchorLightness - target) / (anchorLightness - tones[tones.length - 1][1]);
    const lightness = sourceLightness + fraction * ((lighter ? lightEnd : darkEnd) - sourceLightness);
    const taper = lighter ? (1 - lightness) / Math.max(1e-8, 1 - sourceLightness) : lightness / Math.max(1e-8, sourceLightness);
    return { step, original: false, hex: oklchToHex(lightness, chroma < 0.0001 ? 0 : chroma * Math.max(0, Math.min(1, taper)), hue, [0, 1]) };
  }) };
}
