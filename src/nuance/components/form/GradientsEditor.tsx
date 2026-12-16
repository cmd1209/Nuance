import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MAX_COLORS, paletteAttribution, type Composition } from "../../domain/composition";
import { resolveGradient, type GradientsConfiguration, type GradientStop } from "../../domain/gradients";
import { SURFACE_SLOTS } from "../../domain/surfaces";
import { Select } from "../Select";
import { Button } from "../Button";
import { StudyButton, StudyButtonProvider } from "./StudyButton";
import { StudySurface } from "./StudySurface";
import "./gradients.css";

export function GradientsEditor({ value, onChange, palettes, loading = false, error, onRetry }: {
  value: GradientsConfiguration; onChange: (value: GradientsConfiguration) => void; palettes: readonly Composition[];
  loading?: boolean; error?: string; onRetry?: () => void;
}) {
  const [paletteId, setPaletteId] = useState("");
  const palette = palettes.find(item => item.id === paletteId) ?? palettes[0];
  const resolved = resolveGradient(value, palette?.colors.map(color => color.hex) ?? []);
  function updateStop(index: number, patch: Partial<GradientStop>) {
    onChange({ ...value, stops: value.stops.map((stop, position) => position === index ? { ...stop, ...patch } : stop) });
  }
  function addStop() {
    if (value.stops.length >= 5) return;
    let at = 0;
    for (let index = 1; index < value.stops.length - 1; index++) if (value.stops[index + 1].position - value.stops[index].position > value.stops[at + 1].position - value.stops[at].position) at = index;
    const stops = [...value.stops];
    stops.splice(at + 1, 0, { color: value.stops.length % MAX_COLORS + 1, position: Math.round((stops[at].position + stops[at + 1].position) / 2), opacity: 100 });
    onChange({ ...value, stops });
  }
  return <div className="gradients-editor">
    <p>Build a gradient from your palette. Saved recipes remember color positions, so they adapt to whichever palette you select in Design.</p>
    {loading && <p role="status">Loading saved palettes…</p>}
    {error && <div><p role="alert">{error}</p>{onRetry && <Button onClick={onRetry}>Retry palettes</Button>}</div>}
    <label className="buttons-editor__field">Preview palette
      <Select aria-label="Gradient preview palette" value={palette?.id ?? ""} disabled={!palettes.length} onChange={event => setPaletteId(event.target.value)}>
        {!palettes.length && <option value="">Sample palette</option>}
        {palettes.map(item => <option key={item.id} value={item.id}>{paletteAttribution(item)} · {item.colors.map(color => color.hex).join(" ")}</option>)}
      </Select>
    </label>
    {!palette && !loading && <p className="interaction-editor__hint">Save a palette in Color to try your own colors. This preview uses a sample palette.</p>}
    <div className="gradients-editor__layout">
      <div className="gradients-editor__controls">
        <label className="buttons-editor__field">Type
          <Select aria-label="Gradient type" value={value.type} onChange={event => onChange({ ...value, type: event.target.value as GradientsConfiguration["type"] })}>
            <option value="linear">Linear</option><option value="radial">Radial</option>
          </Select>
        </label>
        {value.type === "linear" ? <label className="gradients-editor__range">Angle
          <input aria-label="Gradient angle" type="range" min="0" max="360" value={value.angle} onChange={event => onChange({ ...value, angle: Number(event.target.value) })} /><output>{value.angle}°</output>
        </label> : <>
          {(["x", "y"] as const).map(axis => <label key={axis} className="gradients-editor__range">{axis === "x" ? "Horizontal center" : "Vertical center"}
            <input aria-label={`Gradient ${axis} center`} type="range" min="0" max="100" value={value[axis]} onChange={event => onChange({ ...value, [axis]: Number(event.target.value) })} /><output>{value[axis]}%</output>
          </label>)}
        </>}
        <div className="gradients-editor__stops" role="group" aria-label="Gradient stops">
          {value.stops.map((stop, index) => <fieldset key={index} className="gradients-editor__stop">
            <legend>Stop {index + 1}</legend>
            <div className="gradients-editor__stop-heading"><span className="gradients-editor__color" style={{ backgroundColor: resolved.stops[index].hex }} aria-hidden="true" />
              <Select aria-label={`Stop ${index + 1} color`} value={stop.color} onChange={event => updateStop(index, { color: Number(event.target.value) })}>
                {Array.from({ length: MAX_COLORS }, (_, color) => <option key={color + 1} value={color + 1}>Color {color + 1}</option>)}
              </Select>
              <Button className="composition-action" aria-label={`Remove stop ${index + 1}`} title={`Remove stop ${index + 1}`} disabled={value.stops.length <= 2}
                onClick={() => onChange({ ...value, stops: value.stops.filter((_, position) => position !== index) })} leadingIcon={<Trash2 size={16} aria-hidden="true" />} />
            </div>
            <output className="gradients-editor__hex" aria-label={`Stop ${index + 1} resolved color`}>{resolved.stops[index].hex}</output>
            <label className="gradients-editor__range">Position
              <input aria-label={`Stop ${index + 1} position`} type="range" min={value.stops[index - 1]?.position ?? 0} max={value.stops[index + 1]?.position ?? 100} value={stop.position} onChange={event => updateStop(index, { position: Number(event.target.value) })} /><output>{stop.position}%</output>
            </label>
            <label className="gradients-editor__range">Opacity
              <input aria-label={`Stop ${index + 1} opacity`} type="range" min="0" max="100" value={stop.opacity} onChange={event => updateStop(index, { opacity: Number(event.target.value) })} /><output>{stop.opacity}%</output>
            </label>
          </fieldset>)}
          <Button disabled={value.stops.length >= 5} onClick={addStop} leadingIcon={<Plus size={16} aria-hidden="true" />}>Add stop</Button>
        </div>
      </div>
      <div className="gradients-editor__preview">
        <div className="gradients-editor__checker"><div className="gradients-editor__swatch" role="img" aria-label="Gradient color preview" style={{ backgroundImage: resolved.css }} /></div>
        <StudyButtonProvider composition={palette} gradients={{ values: { ...value, assignments: { ...value.assignments, hero: true } } }}>
          <StudySurface slot="hero" className="gradients-editor__sample">
            <span>A LITTLE COLOR, A NEW DIRECTION</span><h3>Good ideas deserve a brighter beginning.</h3><p>Your palette brings it all together.</p><StudyButton variant="outline" interactive={false}>Explore the possibilities →</StudyButton>
          </StudySurface>
        </StudyButtonProvider>
        <p className="interaction-editor__hint">The text sample adds an overlay when needed for readability. Colors repeat from the start when a palette has fewer positions.</p>
        <code className="gradients-editor__css">{resolved.css}</code>
      </div>
    </div>
    <fieldset className="gradients-editor__assignments"><legend>Apply in Design</legend>
      {SURFACE_SLOTS.map(slot => <label key={slot.id}><input type="checkbox" checked={value.assignments[slot.id]} onChange={event => onChange({ ...value, assignments: { ...value.assignments, [slot.id]: event.target.checked } })} />{slot.label}</label>)}
    </fieldset>
  </div>;
}
