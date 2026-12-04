import { useEffect, useReducer, useRef, useState } from "react";
import { Pencil, Plus, HeartPlus, Trash2, PanelsTopLeft, LayoutDashboard } from "lucide-react";
import type { TypefaceFavorites } from "../account/useTypefaceFavorites";
import type { FormStudies } from "../account/useFormStudies";
import { accountError, type Account } from "../account/useAccount";
import type { SavedDesigns } from "../account/useSavedDesigns";
import { MAX_SAVED_DESIGNS, readDesign, type DesignTemplate, type SavedDesign } from "../domain/designs";
import { newId } from "../domain/composition";
import { typefaceById } from "../domain/typefaces";
import { DesignSaveDialog } from "./DesignSaveDialog";
import type { FoundationSectionId } from "../domain/categories";
import { paletteAttribution } from "../domain/composition";
import { createDesignSelection, designSelectionReducer, reconcileDesignSelection } from "../state/design";
import { DesignPreview } from "./DesignPreview";
import { DesignTabs } from "./DesignTabs";
import { DesignSelect } from "./DesignSelect";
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
  designs: SavedDesigns; favorites: Pick<TypefaceFavorites, "saved">; studies: Pick<FormStudies, "saved">; account: Account; hidden: boolean;
  onSavedColors: () => void; onExploreColors: () => void; onVisit: (section: FoundationSectionId) => void; onSignIn: () => void;
}) {
  const ownerId = account.user?.id ?? null;
  const [view, setView] = useState<CreativeView>("explore");
  const [hasDraft, setHasDraft] = useState(false);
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
  const typefaces = withSnapshot(favorites.saved, savedDocument ? { id: savedDocument.typeface.fontId, selection: savedDocument.typeface, typeface: typefaceById(savedDocument.typeface.fontId), updatedAt: activeDesign!.updatedAt } : undefined, item => item.id);
  const forms = savedDocument ? [...studies.saved.filter(item => !savedDocument.forms.some(form => form.id === item.document.id)), ...savedDocument.forms.map(document => ({ document, updatedAt: activeDesign!.updatedAt }))] : studies.saved;
  const libraries = { colors, typefaces, forms: forms.map(item => ({ id: item.document.id, setting: item.document.setting })) };
  const selection = reconcileDesignSelection(storedSelection, ownerId, libraries);
  const selectedColor = colors.find(item => item.id === selection.colorId)?.composition;
  const selectedTypeface = typefaces.find(item => item.id === selection.typefaceId);
  const selectedForms = forms.filter(item => selection.formIds[item.document.setting] === item.document.id).map(item => item.document);
  const complete = !!(selectedColor && selectedTypeface && selectedForms.length);
  const content = complete ? { color: selectedColor!, typeface: selectedTypeface!.selection, forms: selectedForms, template } : undefined;
  const dirty = savedDocument ? JSON.stringify(content) !== JSON.stringify({ color: savedDocument.color, typeface: savedDocument.typeface, forms: savedDocument.forms, template: savedDocument.template })
    : !!(selection.colorId || selection.typefaceId || Object.keys(selection.formIds).length || template !== "landing");
  useEffect(() => {
    dispatchSelection({ type: "sync", ownerId, libraries });
  }, [ownerId, account.saved, favorites.saved, studies.saved, savedDocument]);
  useEffect(() => {
    if (previousOwner.current !== ownerId) {
      operation.current = null; setBusy(false); setView("explore"); setHasDraft(false); setEditing(null); setTemplate("landing"); setDialog(null); setError(""); setNotice("");
    }
    previousOwner.current = ownerId;
  }, [ownerId]);
  useEffect(() => { if (hidden) setDialog(null); }, [hidden]);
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
    dispatchSelection({ type: "restore", selection: { ownerId, colorId: document.color.id, typefaceId: document.typeface.fontId,
      formIds: Object.fromEntries(document.forms.map(form => [form.setting, form.id])) } });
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
    finally { if (operation.current === marker) { operation.current = null; setBusy(false); } }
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
    finally { if (operation.current === marker) { operation.current = null; setBusy(false); } }
  }
  const templateOptions = [
    { id: "landing" as const, label: "Landing page", icon: <PanelsTopLeft size={20} aria-hidden="true" /> },
    { id: "dashboard" as const, label: "Dashboard", icon: <LayoutDashboard size={20} aria-hidden="true" /> },
  ];
  const descriptions: Record<CreativeView, string> = {
    explore: "Choose a starting layout, then bring your saved colors, typefaces, and Form components together.",
    saved: "Your saved designs, ready to revisit and refine. Select a design to continue editing.",
    edit: "Choose one color palette, one typeface, and one saved configuration for each Form component to shape your design.",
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
        renderItem={item => <IngredientCard icon={item.document.template === "dashboard" ? <LayoutDashboard size={20} aria-hidden="true" /> : <PanelsTopLeft size={20} aria-hidden="true" />} name={item.document.name}>
          <div className="design-saved-actions">
            <Button disabled={busy} aria-label={`Edit ${item.document.name}`} title="Edit design" onClick={() => openDesign(item)} leadingIcon={<Pencil size={16} aria-hidden="true" />} />
            <Button disabled={busy} aria-label={`Delete ${item.document.name}`} title="Delete design" onClick={() => { void remove(item); }} leadingIcon={<Trash2 size={16} aria-hidden="true" />} />
          </div>
        </IngredientCard>} />
    </section>
    {dialog && !hidden && <DesignSaveDialog current={savedDocument} count={designs.saved.length} mode={dialog} busy={busy} error={error}
      onCancel={() => { if (!busy) setDialog(null); }} onSave={(name, asNew) => { void save(name, asNew); }} />}
    <section id="designs-edit-panel" tabIndex={-1} role="tabpanel" aria-labelledby="designs-edit-tab" hidden={view !== "edit"}>
    <div ref={workspace} className="designs-workspace" data-mobile-view={mobileView}>
      <div className="designs-workspace__tabs">
        <DesignTabs label="Design workspace" prefix="design-workspace" value={mobileView}
          options={[{ value: "choose", label: "Choose" }, { value: "preview", label: "Preview" }]} onChange={changeMobileView} />
      </div>
      <div className="designs-ingredients" aria-label="Design ingredients" role="tabpanel" id="design-workspace-choose-panel" aria-labelledby="design-workspace-choose-tab">
        <section className="designs-ingredient" aria-labelledby="design-colors-heading">
          <header className="designs-ingredient__heading">
            <h2 id="design-colors-heading">Color</h2>
            <div className="designs-ingredient__actions">
              <span className="designs-ingredient__count">{account.saved.length} saved</span>
              <Button aria-label="Edit saved colors" title="Edit saved colors" onClick={account.saved.length ? onSavedColors : onExploreColors}
                leadingIcon={<Pencil size={16} aria-hidden="true" />} />
            </div>
          </header>
          {account.authLoading || account.user && account.dataLoading && !colors.length ? <p role="status">Loading saved colors…</p>
            : !account.user ? <EmptyState message="Sign in to access your saved palettes." action={<Button onClick={onSignIn}>Sign in</Button>} />
            : <>
              {account.error && <div><p role="alert">{account.error}</p><Button disabled={account.dataLoading} onClick={() => { void account.refresh(); }}>Try again</Button></div>}
              {colors.length > 0 ? <DesignSelect label="Color palette" placeholder="Choose a palette" value={selection.colorId}
                onChange={id => { if (ownerId) dispatchSelection({ type: "color", ownerId, id }); }}
                options={colors.map(item => ({ value: item.id,
                  label: `${paletteAttribution(item.composition)}: ${item.composition.colors.map(color => color.hex).join(", ")}`,
                  content: <div className="ingredient-card designs-color-swatches" aria-hidden="true">
                    {item.composition.colors.map(color => <span key={color.id} style={{ backgroundColor: color.hex }} />)}
                  </div>,
                }))} /> : !account.error && <p className="designs-ingredient__empty">No saved palettes yet.</p>}
            </>}
        </section>
        <section className="designs-ingredient" aria-labelledby="design-types-heading">
          <header className="designs-ingredient__heading">
            <h2 id="design-types-heading">Type</h2>
            <div className="designs-ingredient__actions">
              <span className="designs-ingredient__count">{favorites.saved.length} saved</span>
              <Button aria-label="Edit saved typefaces" title="Edit saved typefaces" onClick={() => onVisit("types")}
                leadingIcon={<Pencil size={16} aria-hidden="true" />} />
            </div>
          </header>
          {typefaces.length ? <DesignSelect label="Typeface" placeholder="Choose a typeface" value={selection.typefaceId}
            onChange={id => { if (ownerId) dispatchSelection({ type: "typeface", ownerId, id }); }}
            options={typefaces.map(item => ({ value: item.id, label: item.typeface.family,
              content: <DesignTypefaceCard item={item} active={!hidden && view === "edit"} />,
            }))} /> : <p className="designs-ingredient__empty">No saved typefaces yet.</p>}
        </section>
        <section className="designs-ingredient designs-ingredient--form" aria-labelledby="design-form-heading">
          <header className="designs-ingredient__heading">
            <h2 id="design-form-heading">Form</h2>
            <div className="designs-ingredient__actions">
              <span className="designs-ingredient__count">{studies.saved.length} saved</span>
              <Button aria-label="Edit saved Form components" title="Edit saved Form components" onClick={() => onVisit("form")}
                leadingIcon={<Pencil size={16} aria-hidden="true" />} />
            </div>
          </header>
          <div className="designs-form-groups">
            {FORM_GROUPS.flatMap(group => group.settings).map(setting => {
              const items = forms.filter(item => item.document.setting === setting);
              return items.length > 0 && <div key={setting} className="designs-form-group">
                <h3>{FORM_SETTING_LABELS[setting]}</h3>
                <DesignSelect label={`${FORM_SETTING_LABELS[setting]} configuration`} placeholder="Choose a saved configuration" value={selection.formIds[setting] ?? null}
                  onChange={id => { if (ownerId) dispatchSelection({ type: "form", ownerId, setting, id }); }}
                  options={items.map(item => ({ value: item.document.id, label: item.document.name,
                    content: <IngredientCard icon={<FormSettingIcon setting={setting} />} name={item.document.name} />,
                  }))} />
              </div>;
            })}
            {!forms.length && <p className="designs-ingredient__empty">No saved components yet.</p>}
          </div>
        </section>
      </div>
      <div className="designs-preview-panel" role="tabpanel" id="design-workspace-preview-panel" aria-labelledby="design-workspace-preview-tab">
        <DesignPreview active={!hidden && view === "edit"} template={template} onTemplateChange={setTemplate}
          composition={selectedColor} typeface={selectedTypeface} sizing={selectedForms.find(item => item.setting === "sizing")}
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
