import { useEffect, useState, type CSSProperties } from "react";
import { DesignTypographyAdvanced } from "./DesignTypographyAdvanced";
import { readDesignTypography, typographySizingIssue, typographySize, type DesignTypography, type TypographyStyle } from "../domain/designTypography";
import type { SizingStudy } from "../domain/formStudies";
import type { SavedTypeface } from "../account/typefaceRepository";
import { typefaceFamily } from "../domain/typefaces";
import { loadSpecimenFont } from "../typography/fontLoading";
import { DesignIngredientDialog, type DesignIngredient } from "./DesignIngredientDialog";
import { DesignTypefaceCard } from "./types/DesignTypefaceCard";
import { Button } from "./Button";

type Role = "headings" | "body";
const familyStyle = (item?: SavedTypeface, style?: TypographyStyle, sizing?: SizingStudy): CSSProperties => ({
  ...(item ? { fontFamily: typefaceFamily(item.typeface), fontWeight: style?.weight ?? item.selection.fontWeight ?? item.typeface.loading.specimenWeight } : {}),
  fontSize: typographySize(style, sizing), lineHeight: style?.lineHeight,
  letterSpacing: style?.letterSpacing === undefined ? undefined : `${style.letterSpacing}em`, fontSynthesis: "none",
});

function PairingSample({ body, heading, typography, sizing }: { body?: SavedTypeface; heading?: SavedTypeface; typography: DesignTypography; sizing?: SizingStudy }) {
  useEffect(() => {
    for (const [item, style] of [[body, typography.body], [heading, typography.headings]] as const) {
      if (item) void loadSpecimenFont(item.typeface, style?.weight ?? item.selection.fontWeight ?? item.typeface.loading.specimenWeight);
    }
  }, [body?.typeface, body?.selection.fontWeight, heading?.typeface, heading?.selection.fontWeight, typography.body?.weight, typography.headings?.weight]);
  return <section className="design-type-sample" aria-label="Typography preview">
    <h3 style={familyStyle(heading, typography.headings, sizing)} data-font-role="headings">Good things start here.</h3>
    <p style={familyStyle(body, typography.body, sizing)} data-font-role="body">A little space for your next big idea.</p>
  </section>;
}

/** Pairing is a local draft; only Apply changes the design's two font roles. */
export function DesignTypefaceDialog({ ingredient, fonts, body, heading, pairing: initialPairing, typography: initialTypography, sizing, onApply, onClose }: {
  ingredient: DesignIngredient; fonts: readonly SavedTypeface[]; body?: SavedTypeface; heading?: SavedTypeface; pairing: boolean;
  typography?: DesignTypography; sizing?: SizingStudy;
  onApply: (bodyId: string, headingId: string | null, typography?: DesignTypography) => void; onClose: () => void;
}) {
  const [typography, setTypography] = useState<DesignTypography>(initialTypography ?? {});
  const [advanced, setAdvanced] = useState(false);
  const [pairing, setPairing] = useState(initialPairing);
  const [touched, setTouched] = useState(false);
  const [bodyId, setBodyId] = useState(body?.id ?? null);
  const [headingId, setHeadingId] = useState(heading?.id ?? null);
  const [role, setRole] = useState<Role>(initialPairing ? "headings" : "body");
  const transactional = initialPairing || pairing || touched || !!initialTypography || advanced;
  function fontFor(role: Role, id: string | null) {
    const applied = role === "body" ? body : heading;
    return applied?.id === id && fonts.some(font => font.id === id) ? applied : fonts.find(font => font.id === id);
  }
  const draftBody = fontFor("body", bodyId), draftHeading = pairing ? fontFor("headings", headingId) : draftBody;
  const activeRole = pairing ? role : "body";
  const value = activeRole === "body" ? bodyId : headingId;
  let issue = typographySizingIssue(typography, sizing);
  let validated: DesignTypography | undefined;
  try { if (draftBody) validated = readDesignTypography(typography, draftBody.selection, draftHeading?.selection); }
  catch { issue = "Use an available font weight, line height from 1 to 2.5, and letter spacing from −0.1 to 0.2em."; }
  const ready = !!draftBody && (!pairing || !!draftHeading) && !issue;
  const chooser: DesignIngredient = { ...ingredient, value,
    options: fonts.map(font => {
      const assignment = pairing ? [headingId === font.id && "Headings", bodyId === font.id && "Body & UI"].filter(Boolean).join(" · ") : undefined;
      return { value: font.id, label: font.typeface.family, description: assignment ? `Assigned to ${assignment}` : undefined,
        content: <DesignTypefaceCard item={fontFor(activeRole, font.id)!} active assignment={assignment} /> };
    }),
    onSelect: id => {
      if (!transactional) { onApply(id, null); return; }
      if (activeRole === "body") setBodyId(id); else setHeadingId(id);
      // A new font may not support the previous role's weight.
      setTypography(previous => {
        const next = { ...previous };
        for (const target of pairing ? [activeRole] : ["body", "headings"] as const) {
          if (next[target]?.weight !== undefined && !fonts.find(font => font.id === id)?.typeface.availableWeights.includes(next[target]!.weight!)) { next[target] = { ...next[target] }; delete next[target]!.weight; }
        }
        return next;
      });
    },
  };
  return <DesignIngredientDialog ingredient={chooser} onClose={onClose} closeOnSelect={!transactional} className="design-type-dialog"
    beforeChoices={<>
      <label className="design-type-toggle"><input type="checkbox" checked={pairing} onChange={event => {
        setTouched(true); setPairing(event.target.checked);
        if (!event.target.checked && typography.headings?.weight !== undefined && !draftBody?.typeface.availableWeights.includes(typography.headings.weight)) {
          setTypography(previous => { const headings = { ...previous.headings }; delete headings.weight; return { ...previous, headings }; });
        }
        if (event.target.checked) { setHeadingId(previous => previous ?? bodyId); setRole("headings"); }
      }} />Pair typefaces</label>
      {pairing && <div className="design-type-roles" role="group" aria-label="Font roles">
        <Button aria-pressed={role === "headings"} onClick={() => setRole("headings")}>
          <span>Headings</span><strong>{draftHeading?.typeface.family ?? "Choose a font"}</strong>
        </Button>
        <Button aria-pressed={role === "body"} onClick={() => setRole("body")}>
          <span>Body &amp; UI</span><strong>{draftBody?.typeface.family ?? "Choose a font"}</strong>
        </Button>
      </div>}
    </>}
    afterChoices={<>
      <Button aria-expanded={advanced} onClick={() => { setAdvanced(previous => !previous); setTouched(true); }}>Advanced</Button>
      {advanced && <DesignTypographyAdvanced value={typography} body={draftBody} heading={draftHeading} sizing={sizing} onChange={setTypography} />}
      {issue && <p role="alert">{issue}</p>}
      {transactional && <PairingSample body={draftBody} heading={draftHeading} typography={{ ...typography, headings: { ...typography.headings, weight: typography.headings?.weight ?? (!pairing ? typography.body?.weight : undefined) } }} sizing={sizing} />}
    </>}
    footerActions={transactional && <>
      <Button onClick={onClose}>Cancel</Button>
      <Button variant="primary" disabled={!ready} onClick={() => { if (draftBody) { onApply(draftBody.id, pairing ? draftHeading!.id : null, validated); onClose(); } }}>Apply</Button>
    </>} />;
}
