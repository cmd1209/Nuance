import { SlidersHorizontal } from "lucide-react";
import { INTERACTION_STATES, type InteractionState } from "../domain/interactions";
import type { ButtonSize } from "../domain/buttons";
import { DesignToolbarMenu } from "./DesignToolbarMenu";
import { Select } from "./Select";

export function DesignPreviewControls({ state, size, sizes, loading, onStateChange, onSizeChange }: {
  state: InteractionState | "loading"; size: ButtonSize; sizes: readonly ButtonSize[]; loading: boolean;
  onStateChange: (value: InteractionState | "loading") => void; onSizeChange: (value: ButtonSize) => void;
}) {
  return <DesignToolbarMenu label="Preview settings" title="Preview state and button size" icon={<SlidersHorizontal size={20} aria-hidden="true" />}>
    {() => <>
      <label className="buttons-editor__field">State
        <Select aria-label="Interaction preview state" value={state} onChange={event => onStateChange(event.target.value as InteractionState | "loading")}>
          {INTERACTION_STATES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}{loading && <option value="loading">Loading</option>}
        </Select>
      </label>
      {!!sizes.length && <label className="buttons-editor__field">Size
        <Select aria-label="Button preview size" value={size} onChange={event => onSizeChange(event.target.value as ButtonSize)}>
          {sizes.map(value => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </Select>
      </label>}
    </>}
  </DesignToolbarMenu>;
}
