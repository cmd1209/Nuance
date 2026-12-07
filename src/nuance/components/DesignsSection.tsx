import { createNoBordersStudy, NO_BORDERS_ID } from "../domain/designDefaults";
import { DesignColorDialog } from "./DesignColorDialog";
import { designColorSettingsIssue } from "../domain/designColors";
import { typographySizingIssue } from "../domain/designTypography";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { Pencil, Plus, HeartPlus, Trash2, PanelsTopLeft, LayoutDashboard, Check } from "lucide-react";
import type { SavedTypeface } from "../account/typefaceRepository";
import type { TypefaceSelection } from "../domain/typefaces";
import { DesignTypefaceDialog } from "./DesignTypefaceDialog";
import type { TypefaceFavorites } from "../account/useTypefaceFavorites";
import type { FormStudies } from "../account/useFormStudies";
import { accountError, type Account } from "../account/useAccount";
import type { SavedDesigns } from "../account/useSavedDesigns";
import { MAX_SAVED_DESIGNS, readDesign, type DesignTemplate, type SavedDesign } from "../domain/designs";
import { formSizingIssues } from "../domain/formStudies";
import { newId } from "../domain/composition";
import { typefaceById } from "../domain/typefaces";
import { DesignSaveDialog } from "./DesignSaveDialog";
import type { FoundationSectionId } from "../domain/categories";
import { paletteAttribution } from "../domain/composition";
import { createDesignSelection, designSelectionReducer, reconcileDesignSelection } from "../state/design";
import { SavedDesignCard } from "./SavedDesignCard";
import { DesignPreview } from "./DesignPreview";
import { DesignTabs } from "./DesignTabs";
import { DesignIngredientDialog, type DesignIngredient } from "./DesignIngredientDialog";
import { Icon } from "./Icon";
import { FORM_GROUPS, FORM_SETTING_LABELS } from "../domain/form";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { SectionNavigation } from "./SectionNavigation";
import { CollectionGrid } from "./CollectionGrid";
import type { CreativeView } from "../domain/sections";
import { SectionLayout } from "./SectionLayout";
import { IngredientCard } from "./IngredientCard";
import { DesignTypefaceCard } from "./types/DesignTypefaceCard";
import { FormSettingIcon } from "./form/FormSettingIcon";

/** Layout foundation, using the same account-owned ingredients as their editors. */
export function DesignsSection({ account, hidden, onSavedColors, onExploreColors, onVisit, onSignIn, favorites, studies, designs }: {
  designs: SavedDesigns; favorites: Pick<TypefaceFavorites, "saved" | "loading" | "error" | "refresh">; studies: Pick<FormStudies, "saved" | "loading" | "error" | "refresh">; account: Account; hidden: boolean;
  onSavedColors: () => void; onExploreColors: () => void; onVisit: (section: FoundationSectionId) => void; onSignIn: () => void;
}) {
  const ownerId = account.user?.id ?? null;
  const [view, setView] = useState<CreativeView>("edit");
  const [hasDraft, setHasDraft] = useState(true);
  function changeView(next: CreativeView) {
    setView(next); setNotice("");
    document.getElementById("designs-heading")?.closest("section")?.scrollIntoView({ block: "start", behavior: "instant" });
  }
  const [storedSelection, dispatchSelection] = useReducer(designSelectionReducer, ownerId, createDesignSelection);
  const workspace = useRef<HTMLDivElement>(null);
  const focusEditor = useRef(false);
  const [mobileView, setMobileView] = useState<"choose" | "preview">("choose");
  function changeMobileView(view: "choose" | "preview") {
    setMobileView(view);
    requestAnimationFrame(() => workspace.current?.scrollIntoView({ block: "start", behavior: "instant" }));
  }
  const [editing, setEditing] = useState<{ owner: string; id: string } | null>(null);
  const [template, setTemplate] = useState<DesignTemplate>("landing");
  const ingredientPrefix = useId();
  const [picker, setPicker] = useState<{ owner: string | null; id: string } | null>(null);
  const [dialog, setDialog] = useState<"save" | "rename" | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const operation = useRef<symbol | null>(null), currentOwner = useRef(ownerId), previousOwner = useRef(ownerId);
  currentOwner.current = ownerId;
  const activeDesign = editing?.owner === ownerId ? designs.saved.find(item => item.document.id === editing.id) : undefined;
  const savedDocument = activeDesign?.document;
  function withSnapshot<T>(items: readonly T[], snapshot: T | undefined, id: (item: T) => string): readonly T[] {
    return snapshot ? [...items.filter(item => id(item) !== id(snapshot)), snapshot] : items;
  }
  const colors = withSnapshot(account.saved, savedDocument ? { id: savedDocument.color.id, composition: savedDocument.color, updatedAt: activeDesign!.updatedAt } : undefined, item => item.id);
  function snapshotTypeface(snapshot?: TypefaceSelection): SavedTypeface | undefined {
    return snapshot && activeDesign ? { id: snapshot.fontId, selection: snapshot, typeface: typefaceById(snapshot.fontId), updatedAt: activeDesign.updatedAt } : undefined;
  }
  const bodySnapshot = snapshotTypeface(savedDocument?.typeface), headingSnapshot = snapshotTypeface(savedDocument?.headingTypeface);
  const typefaces = withSnapshot(withSnapshot(favorites.saved, headingSnapshot, item => item.id), bodySnapshot, item => item.id);
  const savedForms = savedDocument ? [...studies.saved.filter(item => !savedDocument.forms.some(form => form.id === item.document.id)), ...savedDocument.forms.map(document => ({ document, updatedAt: activeDesign!.updatedAt }))] : studies.saved;
  const forms = [...savedForms.filter(item => item.document.id !== NO_BORDERS_ID), { document: createNoBordersStudy(), updatedAt: "" }];
  const libraries = { colors, typefaces, forms: forms.map(item => ({ id: item.document.id, setting: item.document.setting })) };
  const selection = reconcileDesignSelection(storedSelection, ownerId, libraries);
  const selectedColor = colors.find(item => item.id === selection.colorId)?.composition;
  const selectedTypeface = bodySnapshot?.id === selection.typefaceId ? bodySnapshot : typefaces.find(item => item.id === selection.typefaceId);
  const selectedHeadingTypeface = selection.pairing ? headingSnapshot?.id === selection.headingTypefaceId ? headingSnapshot : typefaces.find(item => item.id === selection.headingTypefaceId) : undefined;
  const typeProblem = selection.pairing && (!selectedTypeface || !selectedHeadingTypeface) ? "Choose both a heading font and a body font in Type to complete the pairing." : "";
  const selectedForms = forms.filter(item => selection.formIds[item.document.setting] === item.document.id).map(item => item.document);
  const selectedSizing = selectedForms.find(item => item.setting === "sizing");
  const selectedSpacing = selectedForms.find(item => item.setting === "spacing");
  const selectedBorders = selectedForms.find(item => item.setting === "borders");
  const selectedButtons = selectedForms.find(item => item.setting === "buttons");
  const selectedInteractions = selectedForms.find(item => item.setting === "interaction-states");
  const selectedRadii = selectedForms.find(item => item.setting === "radii");
  const typographyIssue = typographySizingIssue(selection.typography, selectedSizing);
  const sizingIssues = formSizingIssues(selectedForms);
  const colorIssue = designColorSettingsIssue(selection.colorSettings, selectedColor);
  const complete = !!(selectedColor && selectedTypeface && selectedForms.length && !sizingIssues.length && !typeProblem && !typographyIssue && !colorIssue);
  const content = complete ? { color: selectedColor!, ...(selection.colorSettings ? { colorSettings: selection.colorSettings } : {}), typeface: selectedTypeface!.selection, ...(selection.pairing && selectedHeadingTypeface ? { headingTypeface: selectedHeadingTypeface.selection } : {}), ...(selection.typography ? { typography: selection.typography } : {}), forms: selectedForms, template } : undefined;
  const dirty = savedDocument ? JSON.stringify(content) !== JSON.stringify({ color: savedDocument.color, ...(savedDocument.colorSettings ? { colorSettings: savedDocument.colorSettings } : {}), typeface: savedDocument.typeface, ...(savedDocument.headingTypeface ? { headingTypeface: savedDocument.headingTypeface } : {}), ...(savedDocument.typography ? { typography: savedDocument.typography } : {}), forms: savedDocument.forms, template: savedDocument.template })
    : !!(selection.colorId || selection.typefaceId || selection.pairing || Object.keys(selection.formIds).length || template !== "landing");
  useEffect(() => {
    dispatchSelection({ type: "sync", ownerId, libraries });
  }, [ownerId, account.saved, favorites.saved, studies.saved, savedDocument]);
  useEffect(() => {
    if (previousOwner.current !== ownerId) {
      operation.current = null; setPicker(null); setBusy(false); setView("edit"); setHasDraft(true); setEditing(null); setTemplate("landing"); setDialog(null); setError(""); setNotice("");
    }
    previousOwner.current = ownerId;
  }, [ownerId]);
  useEffect(() => { if (hidden || view !== "edit") setPicker(null); if (hidden) setDialog(null); }, [hidden, view]);
  useEffect(() => {
    if (!hidden && view === "edit" && focusEditor.current) {
      document.getElementById("designs-edit-panel")?.focus({ preventScroll: true });
      focusEditor.current = false;
    }
  }, [hidden, view, savedDocument, hasDraft]);
  useEffect(() => {
    if (hidden) return;
    const heading = document.getElementById("designs-heading")?.parentElement;
    const section = heading?.parentElement;
    if (!heading || !section) return;
    // Match Form's measured offset when the shared title and tabs wrap.
    const measure = () => section.style.setProperty("--design-heading-height", `${heading.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(heading);
    return () => observer.disconnect();
  }, [hidden, hasDraft]);
  function startNew(nextTemplate: DesignTemplate = "landing") {
    if (dirty && !window.confirm("Start a new design and discard your unsaved changes?")) return;
    setEditing(null); setTemplate(nextTemplate); dispatchSelection({ type: "reset", ownerId }); setHasDraft(true); setMobileView("choose"); focusEditor.current = true; changeView("edit");
  }
  function openDesign(item: SavedDesign) {
    if (!ownerId || busy || dirty && !window.confirm("Open this design and discard your unsaved changes?")) return;
    const document = item.document;
    setEditing({ owner: ownerId, id: document.id }); setTemplate(document.template); setHasDraft(true); setMobileView("choose"); focusEditor.current = true; changeView("edit");
    dispatchSelection({ type: "restore", selection: { ownerId, colorId: document.color.id, ...(document.colorSettings ? { colorSettings: document.colorSettings } : {}), typefaceId: document.typeface.fontId, ...(document.headingTypeface ? { pairing: true, headingTypefaceId: document.headingTypeface.fontId } : {}),
      ...(document.typography ? { typography: document.typography } : {}), formIds: Object.fromEntries(document.forms.map(form => [form.setting, form.id])) } });
    setNotice("");
  }
  async function save(name: string, asNew: boolean) {
    if (!ownerId || operation.current || !content && dialog !== "rename") return;
    const owner = ownerId, mode = dialog;
    const marker = Symbol(); operation.current = marker; setBusy(true); setError("");
    try {
      const document = mode === "rename" && savedDocument ? { ...savedDocument, name }
        : readDesign({ schemaVersion: 1, id: !asNew && savedDocument ? savedDocument.id : newId(), name, ...content });
      const result = await designs.save(document);
      if (currentOwner.current !== owner || operation.current !== marker) return;
      setEditing({ owner, id: result.document.id }); setDialog(null); setNotice(mode === "rename" ? "Design renamed." : "Design saved to your account.");
    } catch (failure) { if (currentOwner.current === owner && operation.current === marker) setError(accountError(failure)); }
    finally { if (operation.current === marker) { operation.current = null; setPicker(null); setBusy(false); } }
  }
  async function remove(item = activeDesign) {
    if (!item || !ownerId || operation.current || !window.confirm(`Delete “${item.document.name}”? This cannot be undone.`)) return;
    const owner = ownerId;
    const marker = Symbol(); operation.current = marker; setBusy(true); setNotice("");
    try {
      await designs.remove(item.document.id);
      if (currentOwner.current !== owner || operation.current !== marker) return;
      if (item.document.id === savedDocument?.id) { setEditing(null); setTemplate("landing"); setHasDraft(false); dispatchSelection({ type: "reset", ownerId }); changeView("saved"); }
      setNotice("Design deleted.");
    } catch (failure) { if (currentOwner.current === owner && operation.current === marker) setNotice(accountError(failure)); }
    finally { if (operation.current === marker) { operation.current = null; setPicker(null); setBusy(false); } }
  }
  const ingredients: DesignIngredient[] = [
    { id: "color", title: "Color", label: "Color palette", icon: <Icon name="color" size={20} />, value: selection.colorId,
      options: colors.map(item => ({ value: item.id, label: `${paletteAttribution(item.composition)}: ${item.composition.colors.map(color => color.hex).join(", ")}`,
        content: <span className="ingredient-card designs-color-swatches" aria-hidden="true">{item.composition.colors.map(color => <span key={color.id} style={{ backgroundColor: color.hex }} />)}</span> })),
      onSelect: id => { if (ownerId) dispatchSelection({ type: "color", ownerId, id }); },
      onEdit: account.user ? onSavedColors : onSignIn, editLabel: account.user ? "Edit saved colors" : "Sign in",
      empty: account.user ? "No saved palettes yet." : "Sign in to access your saved palettes.", loading: account.authLoading || account.dataLoading, error: account.error,
      onRetry: () => { void account.refresh(); } },
    { id: "type", title: "Type", label: "Typeface", icon: <Icon name="type" size={20} />, value: selection.typefaceId,
      options: typefaces.map(item => ({ value: item.id, label: item.typeface.family, content: <DesignTypefaceCard item={item} active={!hidden} /> })),
      onSelect: id => { if (ownerId) dispatchSelection({ type: "typeface", ownerId, id }); },
      onEdit: () => onVisit("types"), editLabel: "Edit saved typefaces", empty: "No saved typefaces yet.", loading: favorites.loading, error: favorites.error,
      onRetry: () => { void favorites.refresh(); } },
    ...FORM_GROUPS.flatMap(group => group.settings).filter(setting => ["sizing", "spacing", "radii", "borders", "interaction-states", "buttons"].includes(setting) || forms.some(item => item.document.setting === setting)).map(setting => ({
      id: setting, title: setting === "interaction-states" ? "States" : FORM_SETTING_LABELS[setting], label: `${FORM_SETTING_LABELS[setting]} configuration`, icon: <FormSettingIcon setting={setting} />, value: selection.formIds[setting] ?? null,
      savedCount: forms.filter(item => item.document.setting === setting && item.document.id !== NO_BORDERS_ID).length,
      options: forms.filter(item => item.document.setting === setting).map(item => ({ value: item.document.id, label: item.document.name,
        content: <IngredientCard icon={<FormSettingIcon setting={setting} />} name={item.document.name} /> })),
      onSelect: (id: string) => { if (ownerId) dispatchSelection({ type: "form", ownerId, setting, id }); },
      onEdit: () => onVisit("form"), editLabel: "Edit saved Form components", empty: `No saved ${FORM_SETTING_LABELS[setting].toLowerCase()} configurations yet.`, loading: studies.loading, error: studies.error,
      onRetry: () => { void studies.refresh(); },
    })),
  ];
  const activeIngredient = picker?.owner === ownerId ? ingredients.find(item => item.id === picker.id) : undefined;
  const templateOptions = [
    { id: "landing" as const, label: "Landing page", icon: <PanelsTopLeft size={20} aria-hidden="true" /> },
    { id: "dashboard" as const, label: "Dashboard", icon: <LayoutDashboard size={20} aria-hidden="true" /> },
  ];
  const descriptions: Record<CreativeView, string> = {
    explore: "Choose a layout. Make it yours.",
    saved: "Your saved designs.",
    edit: "",
  };
  return <SectionLayout hidden={hidden} title="Design" headingId="designs-heading" notice={notice}
    description={descriptions[view]} navigation={<SectionNavigation prefix="designs" label="Design views" value={view} hasDraft={hasDraft} onChange={changeView} />}>
    {designs.loading && <p role="status">Loading saved designs…</p>}
    {designs.error && <div><p role="alert">{designs.error}</p><Button disabled={busy || designs.loading} onClick={() => { void designs.refresh(); }}>Try again</Button></div>}
    <section id="designs-explore-panel" role="tabpanel" aria-labelledby="designs-explore-tab" hidden={view !== "explore"}>
      <CollectionGrid className="designs-grid" items={templateOptions} label="Design layouts" renderItem={item =>
        <Button className="design-layout" disabled={busy} onClick={() => startNew(item.id)} leadingIcon={item.icon}>{item.label}</Button>} />
    </section>
    <section id="designs-saved-panel" role="tabpanel" aria-labelledby="designs-saved-tab" hidden={view !== "saved"} aria-busy={designs.loading || busy}>
      <p className="designs-ingredient__count">{designs.saved.length} / {MAX_SAVED_DESIGNS} saved</p>
      {!designs.loading && !designs.error && !designs.saved.length && <EmptyState message="No saved designs yet." action={<Button onClick={() => changeView("explore")}>Explore designs</Button>} />}
      <CollectionGrid className="designs-grid" items={designs.saved.map(item => ({ ...item, id: item.document.id }))} label="Saved designs"
        renderItem={item => <SavedDesignCard item={item} active={!hidden && view === "saved"} busy={busy}
          onOpen={() => openDesign(item)} onDelete={() => { void remove(item); }} />} />
    </section>
    {dialog && !hidden && <DesignSaveDialog current={savedDocument} count={designs.saved.length} mode={dialog} busy={busy} error={error}
      onCancel={() => { if (!busy) setDialog(null); }} onSave={(name, asNew) => { void save(name, asNew); }} />}
    {activeIngredient && !hidden && view === "edit" && (activeIngredient.id === "type"
      ? <DesignTypefaceDialog ingredient={activeIngredient} fonts={typefaces} body={selectedTypeface} heading={selectedHeadingTypeface} pairing={!!selection.pairing} typography={selection.typography} sizing={selectedSizing}
          onApply={(bodyId, headingId, typography) => { if (ownerId) dispatchSelection({ type: "typography", ownerId, bodyId, headingId, typography }); }} onClose={() => setPicker(null)} />
      : activeIngredient.id === "color" ? <DesignColorDialog buttons={!!selectedButtons} interactions={selectedInteractions} ingredient={activeIngredient} palettes={colors.map(item => item.composition)} selected={selectedColor} settings={selection.colorSettings}
          onApply={(id, settings) => { if (ownerId) dispatchSelection({ type: "colors", ownerId, id, settings }); }} onClose={() => setPicker(null)} />
      : <DesignIngredientDialog key={activeIngredient.id} ingredient={activeIngredient} onClose={() => setPicker(null)} />)}
    <section id="designs-edit-panel" tabIndex={-1} role="tabpanel" aria-labelledby="designs-edit-tab" hidden={view !== "edit"}>
    <div ref={workspace} className="designs-workspace" data-mobile-view={mobileView}>
      <div className="designs-workspace__tabs">
        <DesignTabs label="Design workspace" prefix="design-workspace" value={mobileView}
          options={[{ value: "choose", label: "Choose" }, { value: "preview", label: "Preview" }]} onChange={changeMobileView} />
      </div>
      <div className="designs-ingredients" aria-label="Design ingredients" role="tabpanel" id="design-workspace-choose-panel" aria-labelledby="design-workspace-choose-tab">
        <div className="design-ingredient-grid" aria-label="Choose ingredients">
          {ingredients.map(ingredient => {
            const selected = ingredient.id === "type" && typeProblem ? undefined : ingredient.options.find(option => option.value === ingredient.value);
            const summary = ingredient.id === "type" && selection.pairing
              ? `Headings: ${selectedHeadingTypeface?.typeface.family ?? "Not selected"}; Body & UI: ${selectedTypeface?.typeface.family ?? "Not selected"}`
              : selected ? `Selected: ${selected.label}` : "Not selected";
            return <div key={ingredient.id}>
              <Button className="design-ingredient-tile" disabled={busy} aria-label={ingredient.label} aria-describedby={`${ingredientPrefix}-${ingredient.id}-value`}
                aria-haspopup="dialog" title={`${ingredient.title} · ${summary}`} data-value={ingredient.value ?? ""} data-selected={!!selected} data-pairing={ingredient.id === "type" ? !!selection.pairing : undefined} data-heading-value={ingredient.id === "type" ? selection.headingTypefaceId ?? "" : undefined}
                onClick={() => setPicker({ owner: ownerId, id: ingredient.id })} leadingIcon={ingredient.icon}>
                {ingredient.title}
              </Button>
              {selected && <Check className="design-ingredient-tile__check" size={14} aria-hidden="true" />}
              <span className="design-ingredient-value" id={`${ingredientPrefix}-${ingredient.id}-value`}>{summary}</span>
            </div>;
          })}
        </div>
        {colorIssue && <p role="alert">{colorIssue}</p>}
        {typeProblem && <p role="alert">{typeProblem}</p>}
        {typographyIssue && <p role="alert">{typographyIssue}</p>}
        {sizingIssues.map(issue => <p role="alert" key={issue.setting}>{issue.message}</p>)}
      </div>
      <div className="designs-preview-panel" role="tabpanel" id="design-workspace-preview-panel" aria-labelledby="design-workspace-preview-tab">
        <DesignPreview buttons={selectedButtons} interactions={selectedInteractions} active={!hidden && view === "edit"} template={template} onTemplateChange={setTemplate}
          colorSettings={selection.colorSettings} typography={selection.typography} composition={selectedColor} typeface={selectedTypeface} headingTypeface={selectedHeadingTypeface} sizing={selectedSizing} spacing={selectedSpacing} radii={selectedRadii} borders={selectedBorders} sizingMessage={[typographyIssue, ...sizingIssues.map(issue => issue.message)].filter(Boolean).join(" ")}
          actions={<>
            <div className="composition-actions" role="group" aria-label="Design actions">
              <Button className="composition-action" disabled={busy} aria-label="New design" title="New design" onClick={() => startNew()} leadingIcon={<Plus size={20} aria-hidden="true" />} />
              {savedDocument && <>
                <Button className="composition-action" disabled={busy} aria-label="Rename design" title="Rename design" onClick={() => { setError(""); setDialog("rename"); }} leadingIcon={<Pencil size={20} aria-hidden="true" />} />
                <Button className="composition-action" disabled={busy} aria-label="Delete design" title="Delete design" onClick={() => { void remove(); }} leadingIcon={<Trash2 size={20} aria-hidden="true" />} />
              </>}
              <Button className="composition-action" aria-label="Save design" title={!savedDocument && designs.saved.length >= MAX_SAVED_DESIGNS ? "Delete a design in Saved to make room." : "Save design"}
                disabled={!complete || busy || designs.loading || !!designs.error || !savedDocument && designs.saved.length >= MAX_SAVED_DESIGNS} aria-busy={busy}
                onClick={() => { setError(""); setDialog("save"); }} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
            </div>
          </>} />
        {designs.saved.length >= MAX_SAVED_DESIGNS && <p className="design-preview__status">All four slots are in use. Update a saved design or delete one in Saved to make room.</p>}
      </div>
    </div>
    </section>
  </SectionLayout>;
}
