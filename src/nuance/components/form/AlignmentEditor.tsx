import { HORIZONTAL_ALIGNMENTS, VERTICAL_ALIGNMENTS, alignmentLabel, resolveAlignment, type AlignmentConfiguration } from "../../domain/alignment";
import { DesignPreviewSurface } from "../DesignPreview";
import { StudyButton } from "./StudyButton";
import "./alignment.css";

export function AlignmentEditor({ value, onChange }: { value: AlignmentConfiguration; onChange: (value: AlignmentConfiguration) => void }) {
  return <div className="alignment-editor">
    <p>Position content inside sections and cards. Text and actions follow the horizontal choice; vertical alignment places the content where there is room.</p>
    <div className="alignment-editor__layout">
      <div className="alignment-editor__controls">
        <div className="alignment-editor__positions" role="group" aria-label="Content position">
          {VERTICAL_ALIGNMENTS.flatMap(vertical => HORIZONTAL_ALIGNMENTS.map(horizontal => {
            const position = { horizontal, vertical }, resolved = resolveAlignment(position);
            return <button key={`${vertical}-${horizontal}`} type="button" title={alignmentLabel(position)} aria-label={alignmentLabel(position)}
              aria-pressed={value.horizontal === horizontal && value.vertical === vertical} onClick={() => onChange(position)}>
              <span className="alignment-editor__position" style={{ alignItems: resolved.items, justifyContent: resolved.content }} aria-hidden="true"><span /></span>
            </button>;
          }))}
        </div>
        <output className="alignment-editor__current" aria-live="polite">{alignmentLabel(value)}</output>
        <p className="interaction-editor__hint">Start and end follow the content’s writing direction. Container width and frame placement are set in Containers.</p>
      </div>
      <DesignPreviewSurface alignment={{ values: value }} active template="landing">
        <section className="alignment-editor__sample" aria-label="Alignment preview">
          <div className="alignment-editor__content">
            <span>A PLACE FOR YOUR IDEAS</span><h3>Everything in its place.</h3>
            <p>Give your content a clear position, with room for what comes next.</p>
            <StudyButton variant="primary" interactive={false}>Explore the possibilities →</StudyButton>
          </div>
        </section>
      </DesignPreviewSurface>
    </div>
  </div>;
}
