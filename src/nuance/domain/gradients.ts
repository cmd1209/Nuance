import { MAX_COLORS } from "./composition";
import { mix, previewContrast } from "./designPreview";
import { SURFACE_SLOTS, type SurfaceSlot, type ResolvedSurface } from "./surfaces";

export const GRADIENTS_GENERATOR_VERSION = "gradients-v1";
export interface GradientStop { color: number; position: number; opacity: number }
export interface GradientsConfiguration {
  type: "linear" | "radial"; angle: number; x: number; y: number;
  stops: GradientStop[]; assignments: Record<SurfaceSlot, boolean>;
}
export const createGradientsConfiguration = (): GradientsConfiguration => ({ type: "linear", angle: 135, x: 50, y: 50,
  stops: [{ color: 1, position: 0, opacity: 100 }, { color: 2, position: 100, opacity: 100 }],
  assignments: Object.fromEntries(SURFACE_SLOTS.map(slot => [slot.id, slot.id === "hero" || slot.id === "cards"])) as GradientsConfiguration["assignments"] });
const object = (raw: unknown): raw is Record<string, unknown> => !!raw && typeof raw === "object" && !Array.isArray(raw);
const integer = (raw: unknown, min: number, max: number): raw is number => typeof raw === "number" && Number.isInteger(raw) && raw >= min && raw <= max;
export function readGradientsConfiguration(raw: unknown): GradientsConfiguration {
  const invalid = () => { throw new Error("Choose a linear or radial gradient with 2–5 ordered stops, palette color positions, and valid percentages."); };
  if (!object(raw) || Object.keys(raw).length !== 6 || (raw.type !== "linear" && raw.type !== "radial") || !integer(raw.angle, 0, 360)
    || !integer(raw.x, 0, 100) || !integer(raw.y, 0, 100) || !Array.isArray(raw.stops) || raw.stops.length < 2 || raw.stops.length > 5
    || !object(raw.assignments)) return invalid();
  let previous = -1;
  const stops: GradientStop[] = [];
  for (const stop of raw.stops) {
    if (!object(stop) || Object.keys(stop).length !== 3 || !integer(stop.color, 1, MAX_COLORS) || !integer(stop.position, 0, 100)
      || !integer(stop.opacity, 0, 100) || stop.position < previous) return invalid();
    previous = stop.position; stops.push({ color: stop.color, position: stop.position, opacity: stop.opacity });
  }
  if (Object.keys(raw.assignments).length !== SURFACE_SLOTS.length || SURFACE_SLOTS.some(slot => typeof (raw.assignments as Record<string, unknown>)[slot.id] !== "boolean")) return invalid();
  return { type: raw.type, angle: raw.angle, x: raw.x, y: raw.y, stops,
    assignments: Object.fromEntries(SURFACE_SLOTS.map(slot => [slot.id, (raw.assignments as Record<string, unknown>)[slot.id]])) as GradientsConfiguration["assignments"] };
}
export function resolveGradient(configuration: GradientsConfiguration, palette: readonly string[]) {
  const colors = palette.length ? palette : ["#F6F5F2", "#E7E5DF", "#343B36"];
  const stops = configuration.stops.map(stop => ({ ...stop, paletteIndex: (stop.color - 1) % colors.length, hex: colors[(stop.color - 1) % colors.length] }));
  const css = `${configuration.type === "linear" ? `linear-gradient(${configuration.angle}deg` : `radial-gradient(ellipse at ${configuration.x}% ${configuration.y}%`}, ${stops.map(stop => `${stop.hex}${Math.round(stop.opacity / 100 * 255).toString(16).padStart(2, "0")} ${stop.position}%`).join(", ")})`;
  return { ...configuration, stops, css };
}
export type ResolvedGradient = ReturnType<typeof resolveGradient>;

/** Sample the complete ramp, including transparency against the underlying surface. */
export function gradientSamples(gradient: ResolvedGradient, background: string): string[] {
  const stops = gradient.stops;
  const samples: string[] = [];
  for (let index = 0; index < stops.length - 1; index++) {
    const a = stops[index], b = stops[index + 1];
    for (let step = 0; step <= 32; step++) {
      const t = step / 32, alpha = (a.opacity + (b.opacity - a.opacity) * t) / 100;
      // Premultiplied interpolation matches CSS gradients when stop alpha differs.
      const weight = alpha ? b.opacity / 100 * t / alpha : 0;
      samples.push(mix(background, mix(a.hex, b.hex, weight), alpha));
    }
  }
  return samples;
}

/** Add a uniform text scrim only when no foreground reads across the whole ramp. */
export function gradientSurface(gradient: ResolvedGradient, base: ResolvedSurface) {
  const samples = gradientSamples(gradient, base.background);
  const score = (text: string, overlay: string, opacity: number) => Math.min(...samples.map(color => previewContrast(text, mix(color, overlay, opacity))));
  const text = score("#FFFFFF", "#000000", 0) > score("#000000", "#FFFFFF", 0) ? "#FFFFFF" : "#000000";
  const overlay = text === "#FFFFFF" ? "#000000" : "#FFFFFF";
  let scrim = 0;
  if (score(text, overlay, 0) < 4.6) {
    let low = 0, high = 1;
    for (let iteration = 0; iteration < 12; iteration++) { const middle = (low + high) / 2; if (score(text, overlay, middle) >= 4.6) high = middle; else low = middle; }
    scrim = Math.min(1, Math.ceil(high * 100) / 100);
  }
  const background = mix(samples[Math.floor(samples.length / 2)], overlay, scrim);
  const image = scrim ? `linear-gradient(${overlay}${Math.round(scrim * 255).toString(16).padStart(2, "0")}, ${overlay}${Math.round(scrim * 255).toString(16).padStart(2, "0")}), ${gradient.css}` : gradient.css;
  const surface: ResolvedSurface = { background, text, heading: text, muted: text, border: mix(background, text, 0.25) };
  return { surface, image, scrim, overlay };
}
