import { useEffect, useReducer, useRef, useState } from "react";
import { Pencil, Plus, HeartPlus, Trash2 } from "lucide-react";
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
  const [storedSelection, dispatchSelection] = useReducer(designSelectionReducer, ownerId, createDesignSelection);
  const workspace = useRef<HTMLDivElement>(null);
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
      operation.current = null; setBusy(false); setEditing(null); setTemplate("landing"); setDialog(null); setError(""); setNotice("");
    }
    previousOwner.current = ownerId;
  }, [ownerId]);
  useEffect(() => { if (hidden) setDialog(null); }, [hidden]);
  function startNew() {
    if (dirty && !window.confirm("Start a new design and discard your unsaved changes?")) return;
    setEditing(null); setTemplate("landing"); dispatchSelection({ type: "reset", ownerId }); setNotice("");
  }
  function openDesign(item: SavedDesign) {
    if (!ownerId || busy || dirty && !window.confirm("Open this design and discard your unsaved changes?")) return;
    const document = item.document;
    setEditing({ owner: ownerId, id: document.id }); setTemplate(document.template);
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
  async function remove() {
    if (!activeDesign || !ownerId || operation.current || !window.confirm(`Delete “${activeDesign.document.name}”? This cannot be undone.`)) return;
    const owner = ownerId;
    const marker = Symbol(); operation.current = marker; setBusy(true); setNotice("");
    try {
      await designs.remove(activeDesign.document.id);
      if (currentOwner.current !== owner || operation.current !== marker) return;
      setEditing(null); setTemplate("landing"); dispatchSelection({ type: "reset", ownerId }); setNotice("Design deleted.");
    } catch (failure) { if (currentOwner.current === owner && operation.current === marker) setNotice(accountError(failure)); }
    finally { if (operation.current === marker) { operation.current = null; setBusy(false); } }
  }
  return <SectionLayout hidden={hidden} title="Design" headingId="designs-heading"
    description="Choose one color palette, one typeface, and one saved configuration for each Form component to shape your design.">
    <section className="design-library" aria-label="Saved designs">
      <div className="design-library__heading"><h2>Your designs</h2><span className="designs-ingredient__count">{designs.saved.length} / {MAX_SAVED_DESIGNS} saved</span></div>
      <div className="design-library__controls">
        <DesignSelect label="Saved design" placeholder="Choose a saved design" value={savedDocument?.id ?? null}
          options={designs.saved.map(item => ({ value: item.document.id, label: item.document.name, content: item.document.name }))}
          onChange={id => { const item = designs.saved.find(item => item.document.id === id); if (item) openDesign(item); }} />
        <div className="design-library__actions">
          <Button disabled={busy} onClick={startNew} leadingIcon={<Plus size={16} aria-hidden="true" />}>New design</Button>
          <Button variant="primary" disabled={!complete || busy || designs.loading || !!designs.error || !savedDocument && designs.saved.length >= MAX_SAVED_DESIGNS}
            onClick={() => { setError(""); setDialog("save"); }} leadingIcon={<HeartPlus size={16} aria-hidden="true" />}>Save design</Button>
          {savedDocument && <><Button disabled={busy} aria-label="Rename design" title="Rename design" onClick={() => { setError(""); setDialog("rename"); }} leadingIcon={<Pencil size={16} aria-hidden="true" />} />
            <Button disabled={busy} aria-label="Delete design" title="Delete design" onClick={() => { void remove(); }} leadingIcon={<Trash2 size={16} aria-hidden="true" />} /></>}
        </div>
      </div>
      {designs.loading && <p role="status">Loading saved designs…</p>}
      {designs.error && <div><p role="alert">{designs.error}</p><Button disabled={busy || designs.loading} onClick={() => { void designs.refresh(); }}>Try again</Button></div>}
      {designs.saved.length >= MAX_SAVED_DESIGNS && <p>All four slots are in use. Update a saved design or delete one to make room.</p>}
      {savedDocument && <p className="design-library__hint">Saved designs keep their ingredient settings.</p>}
      <p className="design-library__notice" role="status">{notice}</p>
    </section>
    {dialog && !hidden && <DesignSaveDialog current={savedDocument} count={designs.saved.length} mode={dialog} busy={busy} error={error}
      onCancel={() => { if (!busy) setDialog(null); }} onSave={(name, asNew) => { void save(name, asNew); }} />}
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
              content: <DesignTypefaceCard item={item} active={!hidden} />,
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
        <DesignPreview active={!hidden} template={template} onTemplateChange={setTemplate}
          composition={selectedColor} typeface={selectedTypeface} sizing={selectedForms.find(item => item.setting === "sizing")} />
      </div>
    </div>
  </SectionLayout>;
}
