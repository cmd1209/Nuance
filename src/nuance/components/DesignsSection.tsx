import type { FormEditRequest } from "./FormSection";
import { DENSITY_OPTIONS, type DesignDensity } from "../domain/density";
import { Select } from "./Select";
import { DesignExportDialog } from "./DesignExportDialog";
import { DesignButtonInspector } from "./DesignButtonInspector";
import { buttonOptions, type ButtonSize, type ButtonVariant } from "../domain/buttons";
import { INTERACTION_STATES, type InteractionState } from "../domain/interactions";
import { createSpacingConfiguration } from "../domain/spacing";
import { createNoBordersStudy, NO_BORDERS_ID } from "../domain/designDefaults";
import { DesignColorDialog } from "./DesignColorDialog";
import { designColorSettingsIssue } from "../domain/designColors";
import { typographySizingIssue } from "../domain/designTypography";
import { useEffect, useReducer, useRef, useState } from "react";
import { Pencil, Plus, HeartPlus, Trash2, PanelsTopLeft, LayoutDashboard, Download, MousePointer2, Ellipsis } from "lucide-react";
import type { SavedTypeface } from "../account/typefaceRepository";
import type { TypefaceSelection } from "../domain/typefaces";
import { DesignTypefaceDialog } from "./DesignTypefaceDialog";
import type { TypefaceFavorites } from "../account/useTypefaceFavorites";
import type { FormStudies } from "../account/useFormStudies";
import { accountError, type Account } from "../account/useAccount";
import type { SavedDesigns } from "../account/useSavedDesigns";
import { MAX_SAVED_DESIGNS, readDesign, type DesignTemplate, type DesignDocument, type SavedDesign } from "../domain/designs";
import { createSizeSpaceStudy, formSizingIssues } from "../domain/formStudies";
import { newId } from "../domain/composition";
import { typefaceById } from "../domain/typefaces";
import { DesignSaveDialog } from "./DesignSaveDialog";
import type { FoundationSectionId } from "../domain/categories";
import { paletteAttribution } from "../domain/composition";
import { createDesignSelection, designSelectionReducer, reconcileDesignSelection } from "../state/design";
import { SavedDesignCard } from "./SavedDesignCard";
import { DesignPreview } from "./DesignPreview";
import { DesignTabs } from "./DesignTabs";
import { DesignEditingBar, DesignIngredientControls } from "./DesignEditingBar";
import { DesignPreviewControls } from "./DesignPreviewControls";
import { DesignToolbarMenu } from "./DesignToolbarMenu";
import { DesignIngredientDialog, type DesignIngredient } from "./DesignIngredientDialog";
import { Icon } from "./Icon";
import { FORM_GROUPS, FORM_SETTING_LABELS, type FormSettingId } from "../domain/form";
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
export function DesignsSection({ account, hidden, onSavedColors, onExploreColors, onVisit, onEditForm, onCreateForm, openedFormSource, onSignIn, favorites, studies, designs }: {
  designs: SavedDesigns; favorites: Pick<TypefaceFavorites, "saved" | "loading" | "error" | "refresh">; studies: Pick<FormStudies, "saved" | "loading" | "error" | "refresh">; account: Account; hidden: boolean;
  onCreateForm?: (setting: FormSettingId) => void;
  onEditForm?: (id: string, select?: boolean) => void; openedFormSource?: FormEditRequest | null;
  onSavedColors: () => void; onExploreColors: () => void; onVisit: (section: FoundationSectionId) => void; onSignIn: () => void;
}) {
  const ownerId = account.user?.id ?? null;
  const [view, setView] = useState<CreativeView>("edit");
  const [hasDraft, setHasDraft] = useState(true);
  const initialDesignOwner = useRef<string | null>(null);
  function changeView(next: CreativeView) {
    initialDesignOwner.current = ownerId;
    setView(next); setNotice("");
    document.getElementById("designs-heading")?.closest("section")?.scrollIntoView({ block: "start", behavior: "instant" });
  }
  const [inspecting, setInspecting] = useState(true);
  const [inspectedVariant, setInspectedVariant] = useState<ButtonVariant | null>(null);
  const [inspectorDirty, setInspectorDirty] = useState(false);
  const [previewSize, setPreviewSize] = useState<ButtonSize>("medium");
  const [previewMode, setPreviewMode] = useState<InteractionState | "loading">("default");
  const inspectedTarget = useRef<HTMLElement | null>(null);
  function closeInspector() {
    setInspectedVariant(null); setInspectorDirty(false);
    const variant = inspectedVariant;
    requestAnimationFrame(() => {
      const previous = inspectedTarget.current;
      const target = previous?.isConnected && previous.getClientRects().length ? previous
        : [...(workspace.current?.querySelectorAll<HTMLElement>(`[aria-label="Inspect ${variant} button"]`) ?? [])].find(element => element.getClientRects().length);
      target?.focus({ preventScroll: true });
    });
  }
  const [storedSelection, dispatchSelection] = useReducer(designSelectionReducer, ownerId, createDesignSelection);
  const workspace = useRef<HTMLDivElement>(null);
  const focusEditor = useRef(false);
  const editingBar = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 1024px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 1024px)");
    const update = () => setMobile(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [editedSources, setEditedSources] = useState<{ owner: string | null; ids: string[] }>({ owner: ownerId, ids: [] });
  const [editing, setEditing] = useState<{ owner: string; id: string } | null>(null);
  const [densityOverride, setDensityOverride] = useState<DesignDensity>("comfortable");
  const [template, setTemplate] = useState<DesignTemplate>("landing");
  const [picker, setPicker] = useState<{ owner: string | null; id: string } | null>(null);
  const [exportDocument, setExportDocument] = useState<DesignDocument | null>(null);
  const [dialog, setDialog] = useState<"save" | "rename" | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const operation = useRef<symbol | null>(null), currentOwner = useRef(ownerId), previousOwner = useRef(ownerId);
  currentOwner.current = ownerId;
  useEffect(() => {
    if (!openedFormSource || openedFormSource.ownerId !== ownerId) return;
    const source = studies.saved.find(item => item.document.id === openedFormSource.id)?.document;
    if (!source) return;
    setEditedSources(previous => ({ owner: ownerId, ids: [...new Set([...(previous.owner === ownerId ? previous.ids : []), source.id])] }));
    if (openedFormSource.select && ownerId) dispatchSelection({ type: "form", ownerId, setting: source.setting, id: source.id });
  }, [openedFormSource, ownerId]);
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
  const editedIds = editedSources.owner === ownerId ? editedSources.ids : [];
  const snapshots = savedDocument?.forms.filter(form => !editedIds.includes(form.id) || !studies.saved.some(item => item.document.id === form.id)) ?? [];
  const savedForms = savedDocument ? [...studies.saved.filter(item => !snapshots.some(form => form.id === item.document.id)), ...snapshots.map(document => ({ document, updatedAt: activeDesign!.updatedAt }))] : studies.saved;
  const sourceForms = savedForms.map(item => item.document.setting === "sizing" && !item.document.values.spacing
    && !snapshots.some(snapshot => snapshot.id === item.document.id)
    ? { ...item, document: createSizeSpaceStudy(item.document.id, item.document.name, item.document.values, createSpacingConfiguration()) } : item);
  const forms = [...sourceForms.filter(item => item.document.id !== NO_BORDERS_ID), { document: createNoBordersStudy(), updatedAt: "" }];
  const libraries = { colors, typefaces, forms: forms.map(item => ({ id: item.document.id, setting: item.document.setting })) };
  const selection = reconcileDesignSelection(storedSelection, ownerId, libraries);
  const selectedColor = colors.find(item => item.id === selection.colorId)?.composition;
  const selectedTypeface = bodySnapshot?.id === selection.typefaceId ? bodySnapshot : typefaces.find(item => item.id === selection.typefaceId);
  const selectedHeadingTypeface = selection.pairing ? headingSnapshot?.id === selection.headingTypefaceId ? headingSnapshot : typefaces.find(item => item.id === selection.headingTypefaceId) : undefined;
  const typeProblem = selection.pairing && (!selectedTypeface || !selectedHeadingTypeface) ? "Choose both a heading font and a body font in Type to complete the pairing." : "";
  const selectedForms = forms.filter(item => selection.formIds[item.document.setting] === item.document.id).map(item => item.document);
  const density = selectedForms.find(item => item.setting === "density")?.values.preset ?? densityOverride;
  function setDensity(value: DesignDensity) {
    setDensityOverride(value);
    if (ownerId) dispatchSelection({ type: "remove-form", ownerId, setting: "density" });
  }
  const selectedGrids = selectedForms.find(item => item.setting === "grids");
  const selectedContainers = selectedForms.find(item => item.setting === "containers");
  const selectedSizing = selectedForms.find(item => item.setting === "sizing");
  const selectedSpacing = selectedForms.find(item => item.setting === "spacing");
  const selectedBorders = selectedForms.find(item => item.setting === "borders");
  const selectedButtons = selectedForms.find(item => item.setting === "buttons");
  const selectedAlignment = selectedForms.find(item => item.setting === "alignment");
  const selectedGradients = selectedForms.find(item => item.setting === "gradients");
  const selectedSurfaces = selectedForms.find(item => item.setting === "surface-treatment");
  const selectedInteractions = selectedForms.find(item => item.setting === "interaction-states");
  const selectedRadii = selectedForms.find(item => item.setting === "radii");
  const typographyIssue = typographySizingIssue(selection.typography, selectedSizing);
  const sizingIssues = formSizingIssues(selectedForms);
  const colorIssue = designColorSettingsIssue(selection.colorSettings, selectedColor);
  const complete = !!(selectedColor && selectedTypeface && selectedForms.length && !sizingIssues.length && !typeProblem && !typographyIssue && !colorIssue);
  const content = complete ? { color: selectedColor!, ...(selection.colorSettings ? { colorSettings: selection.colorSettings } : {}), typeface: selectedTypeface!.selection, ...(selection.pairing && selectedHeadingTypeface ? { headingTypeface: selectedHeadingTypeface.selection } : {}), ...(selection.typography ? { typography: selection.typography } : {}), forms: selectedForms, template, ...(density !== "comfortable" ? { density } : {}) } : undefined;
  const dirty = inspectorDirty || (savedDocument ? JSON.stringify(content) !== JSON.stringify({ color: savedDocument.color, ...(savedDocument.colorSettings ? { colorSettings: savedDocument.colorSettings } : {}), typeface: savedDocument.typeface, ...(savedDocument.headingTypeface ? { headingTypeface: savedDocument.headingTypeface } : {}), ...(savedDocument.typography ? { typography: savedDocument.typography } : {}), forms: savedDocument.forms, template: savedDocument.template, ...(savedDocument.density && savedDocument.density !== "comfortable" ? { density: savedDocument.density } : {}) })
    : !!(selection.colorId || selection.typefaceId || selection.pairing || Object.keys(selection.formIds).length || template !== "landing" || density !== "comfortable"));
  useEffect(() => {
    dispatchSelection({ type: "sync", ownerId, libraries });
  }, [ownerId, account.saved, favorites.saved, studies.saved, savedDocument]);
  useEffect(() => {
    if (mobile || !ownerId || account.authLoading || designs.loading || designs.error || busy
      || previousOwner.current !== ownerId || initialDesignOwner.current === ownerId) return;
    initialDesignOwner.current = ownerId;
    // Initial restoration must not replace a draft or an explicit navigation choice.
    if (editing || dirty || view !== "edit" || picker || dialog) return;
    const latest = designs.saved.reduce<SavedDesign | undefined>((latest, item) =>
      !latest || Date.parse(item.updatedAt) > Date.parse(latest.updatedAt) ? item : latest, undefined);
    if (latest) restoreDesign(latest);
  }, [mobile, ownerId, account.authLoading, designs.loading, designs.error, designs.saved, busy, editing, dirty, view, picker, dialog]);
  useEffect(() => {
    if (previousOwner.current !== ownerId) {
      initialDesignOwner.current = null;
      setInspectedVariant(null); setInspectorDirty(false); setInspecting(true); setPreviewMode("default"); setPreviewSize("medium");
      setExportDocument(null);
      operation.current = null; setPicker(null); setBusy(false); setView("edit"); setHasDraft(true); setEditing(null); setTemplate("landing"); setDensity("comfortable"); setDialog(null); setError(""); setNotice("");
    }
    previousOwner.current = ownerId;
  }, [ownerId]);
  useEffect(() => { if (hidden || view !== "edit") { setExportDocument(null); setPicker(null); setInspectedVariant(null); } if (hidden) setDialog(null); }, [hidden, view]);
  useEffect(() => {
    if (!hidden && view === "edit" && focusEditor.current) {
      document.getElementById("designs-edit-panel")?.focus({ preventScroll: true });
      focusEditor.current = false;
    }
  }, [hidden, view, savedDocument, hasDraft]);
  useEffect(() => {
    if (hidden) return;
    const heading = document.getElementById("designs-heading")?.closest<HTMLElement>(".section-layout__heading");
    const section = heading?.parentElement;
    if (!heading || !section) return;
    // Match Form's measured offset when the shared title and tabs wrap.
    const measure = () => {
      section.style.setProperty("--design-heading-height", `${heading.getBoundingClientRect().height}px`);
      section.style.setProperty("--design-editing-height", `${editingBar.current?.getBoundingClientRect().height ?? 0}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(heading);
    if (editingBar.current) observer.observe(editingBar.current);
    return () => observer.disconnect();
  }, [hidden, hasDraft, mobile]);
  function startNew(nextTemplate: DesignTemplate = "landing") {
    if (dirty && !window.confirm("Start a new design and discard your unsaved changes?")) return;
    setInspectedVariant(null); setInspectorDirty(false); setInspecting(true); setPreviewMode("default"); setPreviewSize("medium");
    setEditedSources({ owner: ownerId, ids: [] });
    setEditing(null); setTemplate(nextTemplate); setDensity("comfortable"); dispatchSelection({ type: "reset", ownerId }); setHasDraft(true); focusEditor.current = true; changeView("edit");
  }
  function openDesign(item: SavedDesign) {
    if (!ownerId || busy || dirty && !window.confirm("Open this design and discard your unsaved changes?")) return;
    restoreDesign(item);
    focusEditor.current = true; changeView("edit");
  }
  function restoreDesign(item: SavedDesign) {
    if (!ownerId) return;
    const document = item.document;
    setInspectedVariant(null); setInspectorDirty(false); setInspecting(true); setPreviewMode("default"); setPreviewSize("medium");
    setEditedSources({ owner: ownerId, ids: [] });
    setEditing({ owner: ownerId, id: document.id }); setTemplate(document.template); setDensity(document.density ?? "comfortable"); setHasDraft(true);
    dispatchSelection({ type: "restore", selection: { ownerId, colorId: document.color.id, ...(document.colorSettings ? { colorSettings: document.colorSettings } : {}), typefaceId: document.typeface.fontId, ...(document.headingTypeface ? { pairing: true, headingTypefaceId: document.headingTypeface.fontId } : {}),
      ...(document.typography ? { typography: document.typography } : {}), formIds: Object.fromEntries(document.forms.map(form => [form.setting, form.id])) } });
    setNotice("");
  }
  async function save(name: string, asNew: boolean) {
    if (!ownerId || operation.current || inspectorDirty && dialog !== "rename" || !content && dialog !== "rename") return;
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
      if (item.document.id === savedDocument?.id) { setEditing(null); setTemplate("landing"); setDensity("comfortable"); setHasDraft(false); dispatchSelection({ type: "reset", ownerId }); changeView("saved"); }
      setNotice("Design deleted.");
    } catch (failure) { if (currentOwner.current === owner && operation.current === marker) setNotice(accountError(failure)); }
    finally { if (operation.current === marker) { operation.current = null; setPicker(null); setBusy(false); } }
  }
  function editFormSource(id: string, select = false) {
    if (!onEditForm) return;
    if (inspectorDirty && !window.confirm("Edit this component and discard your unapplied inspector changes?")) return;
    onEditForm(id, select);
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
    ...FORM_GROUPS.flatMap(group => group.settings).filter(setting => setting !== "interaction-states" && (["sizing", "spacing", "density", "grids", "containers", "radii", "borders", "buttons", "surface-treatment", "gradients", "alignment"].includes(setting) || forms.some(item => item.document.setting === setting))).map(setting => ({
      id: setting, title: FORM_SETTING_LABELS[setting], label: `${FORM_SETTING_LABELS[setting]} configuration`, icon: <FormSettingIcon setting={setting} />, value: selection.formIds[setting] ?? null,
      savedCount: forms.filter(item => item.document.setting === setting && item.document.id !== NO_BORDERS_ID).length,
      options: forms.filter(item => item.document.setting === setting).map(item => ({ value: item.document.id, label: item.document.name,
        content: <IngredientCard icon={<FormSettingIcon setting={setting} />} name={item.document.name} />,
        onEdit: onEditForm && item.document.id !== NO_BORDERS_ID && studies.saved.some(source => source.document.id === item.document.id) ? () => editFormSource(item.document.id) : undefined })),
      onSelect: (id: string) => { if (ownerId) dispatchSelection({ type: "form", ownerId, setting, id }); },
      onEdit: () => { if (onCreateForm) onCreateForm(setting); else onVisit("form"); }, editLabel: `Open ${FORM_SETTING_LABELS[setting]} editor`, empty: `No saved ${FORM_SETTING_LABELS[setting].toLowerCase()} configurations yet.`, loading: studies.loading, error: studies.error,
      onRetry: () => { void studies.refresh(); },
    })),
  ];
  function chooseIngredient(id: string) {
    const ingredient = ingredients.find(item => item.id === id);
    if (!ingredient || busy) return;
    const only = ingredient.options.length === 1 ? ingredient.options[0] : undefined;
    if (!ingredient.loading && !ingredient.error && only?.onEdit) {
      editFormSource(only.value, true);
      return;
    }
    setPicker({ owner: ownerId, id });
  }
  const editingItems = ingredients.map(ingredient => {
    const selected = ingredient.id === "type" && typeProblem ? undefined : ingredient.options.find(option => option.value === ingredient.value);
    const summary = ingredient.id === "type" && selection.pairing
      ? `Headings: ${selectedHeadingTypeface?.typeface.family ?? "Not selected"}; Body & UI: ${selectedTypeface?.typeface.family ?? "Not selected"}`
      : selected ? `Selected: ${selected.label}` : "Not selected";
    return { ingredient, summary, selected: !!selected, pairing: ingredient.id === "type" ? !!selection.pairing : undefined,
      headingValue: ingredient.id === "type" ? selection.headingTypefaceId ?? "" : undefined };
  });
  const activeIngredient = picker?.owner === ownerId ? ingredients.find(item => item.id === picker.id) : undefined;
  const templateOptions = [
    { id: "landing" as const, label: "Landing page", icon: <PanelsTopLeft size={20} aria-hidden="true" /> },
    { id: "dashboard" as const, label: "Dashboard", icon: <LayoutDashboard size={20} aria-hidden="true" /> },
  ];
  const templateTabs = [{ value: "landing", label: "Landing page" }, { value: "dashboard", label: "Dashboard" }] as const;
  useEffect(() => { setPreviewMode("default"); setPreviewSize("medium"); }, [selectedInteractions?.id, selectedButtons?.id]);
  const descriptions: Record<CreativeView, string> = {
    explore: "Choose a layout. Make it yours.",
    saved: "Your saved designs.",
    edit: "",
  };
  const editingSettings = <div className="designs-settings" role="group" aria-label="Design settings">
          {!mobile && <label className="design-preview__state">Density
            <Select aria-label="Layout density" value={density} onChange={event => setDensity(event.target.value as DesignDensity)}>
              {DENSITY_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
            </Select>
          </label>}
          {!mobile && !inspectedVariant && (selectedInteractions || selectedButtons) && <label className="design-preview__state">State
            <Select aria-label="Interaction preview state" value={previewMode} onChange={event => setPreviewMode(event.target.value as InteractionState | "loading")}>
              {INTERACTION_STATES.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}{selectedButtons && <option value="loading">Loading</option>}
            </Select>
          </label>}
          {!mobile && !inspectedVariant && selectedButtons && <label className="design-preview__state">Size
            <Select aria-label="Button preview size" value={previewSize} onChange={event => setPreviewSize(event.target.value as ButtonSize)}>
              {buttonOptions(selectedButtons.values).sizes.map(size => <option key={size} value={size}>{size[0].toUpperCase() + size.slice(1)}</option>)}
            </Select>
          </label>}
          <div className="designs-settings__actions">
            {mobile && <DesignPreviewControls density={density} onDensityChange={setDensity} state={previewMode} size={previewSize}
              sizes={selectedButtons ? buttonOptions(selectedButtons.values).sizes : []} loading={!!selectedButtons}
              onStateChange={setPreviewMode} onSizeChange={setPreviewSize} />}
            <Button className="composition-action design-preview__inspect-toggle" aria-label="Inspect buttons" title={selectedButtons ? "Select a preview button to inspect its style" : "Choose a button family to inspect"}
              disabled={!selectedButtons} aria-pressed={inspecting} onClick={() => { setInspecting(!inspecting); if (inspecting) closeInspector(); }} leadingIcon={<MousePointer2 size={20} aria-hidden="true" />} />

            <div className="composition-actions" role="group" aria-label="Design actions">
              <Button className="composition-action" disabled={busy} aria-label="New design" title="New design" onClick={() => startNew()} leadingIcon={<Plus size={20} aria-hidden="true" />} />
              {savedDocument && mobile && <DesignToolbarMenu label="More design actions" icon={<Ellipsis size={20} aria-hidden="true" />}>
                {close => <>
                  <Button disabled={busy} onClick={() => { close(); setError(""); setDialog("rename"); }} leadingIcon={<Pencil size={16} aria-hidden="true" />}>Rename design</Button>
                  <Button disabled={busy} onClick={() => { close(); void remove(); }} leadingIcon={<Trash2 size={16} aria-hidden="true" />}>Delete design</Button>
                </>}
              </DesignToolbarMenu>}
              {savedDocument && !mobile && <>
                <Button className="composition-action" disabled={busy} aria-label="Rename design" title="Rename design" onClick={() => { setError(""); setDialog("rename"); }} leadingIcon={<Pencil size={20} aria-hidden="true" />} />
                <Button className="composition-action" disabled={busy} aria-label="Delete design" title="Delete design" onClick={() => { void remove(); }} leadingIcon={<Trash2 size={20} aria-hidden="true" />} />
              </>}
              <Button className="composition-action" aria-label="Save design" title={!savedDocument && designs.saved.length >= MAX_SAVED_DESIGNS ? "Delete a design in Saved to make room." : "Save design"}
                disabled={inspectorDirty || !complete || busy || designs.loading || !!designs.error || !savedDocument && designs.saved.length >= MAX_SAVED_DESIGNS} aria-busy={busy}
                onClick={() => { setError(""); setDialog("save"); }} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
              <Button className="composition-action" aria-label="Export design" title={inspectorDirty ? "Apply inspector colors before exporting" : "Export design"}
                disabled={inspectorDirty || !complete || busy} leadingIcon={<Download size={20} aria-hidden="true" />}
                onClick={() => {
                  if (content && !inspectorDirty) setExportDocument(readDesign({ schemaVersion: 1, id: savedDocument?.id ?? newId(), name: savedDocument?.name ?? "Untitled design", ...content }));
                }} />
            </div>

          </div>
        </div>;
  const buttonInspector = inspecting && inspectedVariant ? <DesignButtonInspector floating={mobile}
          key={`${ownerId}:${savedDocument?.id ?? "draft"}:${selectedColor?.id ?? "none"}:${JSON.stringify(selection.colorSettings)}`}
          variant={inspectedVariant} size={previewSize} state={previewMode} busy={busy}
          sources={{ composition: selectedColor, colorSettings: selection.colorSettings, sizing: selectedSizing, spacing: selectedSpacing, radii: selectedRadii, borders: selectedBorders, buttons: selectedButtons, interactions: selectedInteractions, surfaces: selectedSurfaces, gradients: selectedGradients, alignment: selectedAlignment }}
          sourceNames={{ ...Object.fromEntries(ingredients.map(ingredient => [ingredient.id, ingredient.options.find(option => option.value === ingredient.value)?.label ?? ""])), color: selectedColor ? paletteAttribution(selectedColor) : "" }}
          onSizeChange={setPreviewSize} onStateChange={setPreviewMode} onClose={closeInspector} onDirtyChange={setInspectorDirty}
          onChooseSource={chooseIngredient}
          onApply={settings => { if (ownerId && selectedColor) dispatchSelection({ type: "colors", ownerId, id: selectedColor.id, settings }); }} /> : null;
  const feedback = <div className="designs-feedback">
        {inspecting && selectedButtons && !inspectedVariant && <p className="design-preview__status">Select a button to inspect.</p>}
        {designs.saved.length >= MAX_SAVED_DESIGNS && <p className="design-preview__status">All four slots are in use. Update a saved design or delete one in Saved to make room.</p>}
        {colorIssue && <p role="alert">{colorIssue}</p>}
        {typeProblem && <p role="alert">{typeProblem}</p>}
        {typographyIssue && <p role="alert">{typographyIssue}</p>}
        {sizingIssues.map(issue => <p role="alert" key={issue.setting}>{issue.message}</p>)}
      </div>;
  return <SectionLayout className="designs-section" hidden={hidden} title="Design" headingId="designs-heading" notice={notice}
    description={descriptions[view]} headingActions={view === "edit" && !mobile && <div className="designs-template-controls">
      <h2 className="designs-template-controls__title" aria-live="polite">{savedDocument?.name ?? "Untitled design"}</h2>
      <DesignTabs label="Preview template" prefix="design-template" value={template}
        options={templateTabs} onChange={setTemplate} />
    </div>} navigation={<SectionNavigation prefix="designs" label="Design views" value={view} hasDraft={hasDraft} onChange={changeView} />}>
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
    {exportDocument && !hidden && <DesignExportDialog document={exportDocument} onClose={() => setExportDocument(null)} />}
    {dialog && !hidden && <DesignSaveDialog current={savedDocument} count={designs.saved.length} mode={dialog} busy={busy} error={error}
      onCancel={() => { if (!busy) setDialog(null); }} onSave={(name, asNew) => { void save(name, asNew); }} />}
    {activeIngredient && !hidden && view === "edit" && (activeIngredient.id === "type"
      ? <DesignTypefaceDialog ingredient={activeIngredient} fonts={typefaces} body={selectedTypeface} heading={selectedHeadingTypeface} pairing={!!selection.pairing} typography={selection.typography} sizing={selectedSizing}
          onApply={(bodyId, headingId, typography) => { if (ownerId) dispatchSelection({ type: "typography", ownerId, bodyId, headingId, typography }); }} onClose={() => setPicker(null)} />
      : activeIngredient.id === "color" ? <DesignColorDialog buttons={!!selectedButtons} buttonConfiguration={selectedButtons?.values} interactions={selectedInteractions} ingredient={activeIngredient} palettes={colors.map(item => item.composition)} selected={selectedColor} settings={selection.colorSettings}
          onApply={(id, settings) => { if (ownerId) dispatchSelection({ type: "colors", ownerId, id, settings }); }} onClose={() => setPicker(null)} />
      : <DesignIngredientDialog key={activeIngredient.id} ingredient={activeIngredient} onClose={() => setPicker(null)} />)}
    <section id="designs-edit-panel" tabIndex={-1} role="tabpanel" aria-labelledby="designs-edit-tab" hidden={view !== "edit"}>
    <div ref={workspace} className="designs-workspace">
      {mobile && <DesignEditingBar ref={editingBar} items={editingItems} busy={busy} onChoose={chooseIngredient}>
        {editingSettings}
      </DesignEditingBar>}
      <div className={`designs-ingredients${buttonInspector ? " is-inspecting" : ""}`} hidden={mobile && !buttonInspector}>
        {buttonInspector}
        {!mobile && !buttonInspector && <DesignIngredientControls items={editingItems} busy={busy} onChoose={chooseIngredient} />}
        {!mobile && editingSettings}
        {!mobile && feedback}
      </div>
      {mobile && feedback}
      <div className="designs-preview-panel">
        <DesignPreview grids={selectedGrids} containers={selectedContainers} density={density} inspecting={inspecting} inspectedVariant={inspectedVariant} previewSize={previewSize} previewMode={previewMode}
          onInspectButton={(variant, target) => {
            inspectedTarget.current = target; setInspectedVariant(variant);
          }}
          buttons={selectedButtons} interactions={selectedInteractions} surfaces={selectedSurfaces} gradients={selectedGradients} alignment={selectedAlignment} active={!hidden && view === "edit"} template={template}
          colorSettings={selection.colorSettings} typography={selection.typography} composition={selectedColor} typeface={selectedTypeface} headingTypeface={selectedHeadingTypeface} sizing={selectedSizing} spacing={selectedSpacing} radii={selectedRadii} borders={selectedBorders} sizingMessage={[typographyIssue, ...sizingIssues.map(issue => issue.message)].filter(Boolean).join(" ")}
        />
        {mobile && <div className="designs-template-controls designs-template-controls--bottom">
          <DesignTabs label="Preview template" prefix="design-template" value={template}
            options={templateTabs} onChange={setTemplate} />
        </div>}
      </div>
    </div>
    </section>
  </SectionLayout>;
}
