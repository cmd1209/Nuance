import { AlignmentEditor } from "./form/AlignmentEditor";
import { createAlignmentConfiguration } from "../domain/alignment";
import { createAlignmentStudy } from "../domain/formStudies";
import { GradientsEditor } from "./form/GradientsEditor";
import { createGradientsConfiguration } from "../domain/gradients";
import { createGradientsStudy } from "../domain/formStudies";
import { GridsEditor, ContainersEditor } from "./form/LayoutEditors";
import { createGridsConfiguration, createContainersConfiguration, missingLayoutTokens } from "../domain/layoutSchemes";
import { createGridsStudy, createContainersStudy } from "../domain/formStudies";
import { DensityEditor } from "./form/DensityEditor";
import { createDensityConfiguration } from "../domain/density";
import { createDensityStudy } from "../domain/formStudies";
import { ButtonsSetup } from "./form/ButtonsSetup";
import { SurfacesEditor } from "./form/SurfacesEditor";
import { createSurfacesConfiguration } from "../domain/surfaces";
import { createSurfacesStudy } from "../domain/formStudies";
import { createButtonsConfiguration, resolveButtons, tokenButtonConfiguration } from "../domain/buttons";
import { InteractionStatesEditor } from "./form/InteractionStatesEditor";
import { createInteractionConfiguration } from "../domain/interactions";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HeartPlus, RotateCcw } from "lucide-react";
import { FORM_GROUPS, FORM_SETTING_LABELS, INITIAL_FORM_SETTINGS, type FormSettingId } from "../domain/form";
import { FOUNDATION_SECTIONS, type CreativeView } from "../domain/sections";
import { Button } from "./Button";
import { CollectionGrid } from "./CollectionGrid";
import { SectionLayout } from "./SectionLayout";
import { SectionNavigation } from "./SectionNavigation";
import { SavedFormConfigurations } from "./form/SavedFormConfigurations";
import { FormSettingIcon } from "./form/FormSettingIcon";
import { BordersEditor } from "./form/BordersEditor";
import { createBordersConfiguration, resolveBorders } from "../domain/borders";
import { RadiiEditor } from "./form/RadiiEditor";
import { createRadiiConfiguration, resolveRadii } from "../domain/radii";
import { createSpacingConfiguration, resolveSpacing } from "../domain/spacing";
import { SizeSpaceEditor } from "./form/SizeSpaceEditor";
import { createSizingConfiguration } from "../domain/sizing";
import { newId } from "../domain/composition";
import { createSizeSpaceStudy, spacingForSizing, createRadiiStudy, createBordersStudy, createInteractionStudy, createButtonsStudy, type FormStudyDocument } from "../domain/formStudies";
import { type FormStudies } from "../account/useFormStudies";
import { accountError, type Account } from "../account/useAccount";
import { FormStudyDialog } from "./form/FormStudyDialog";
import { EmptyState } from "./EmptyState";
import "./form/form.css";

const GUEST_ACCOUNT = { user: null, authLoading: false };

export interface FormEditRequest { ownerId: string; id: string; revision: number; select?: boolean }

export function FormSection({ hidden, onViewChange, account = GUEST_ACCOUNT, onSignIn = () => {}, studies, savedViewRequest = 0, editRequest, onEditRequestHandled }: {
  editRequest?: FormEditRequest | null; onEditRequestHandled?: (opened: boolean) => void;
  savedViewRequest?: number; studies: FormStudies; hidden: boolean; onViewChange: () => void;
  account?: Pick<Account, "user" | "authLoading"> & Partial<Pick<Account, "saved" | "dataLoading" | "error" | "refresh">>; onSignIn?: () => void;
}) {
  const [view, setView] = useState<CreativeView>("explore");
  const [selection, setSelection] = useState<FormSettingId | null>(null);
  const [alignment, setAlignment] = useState(createAlignmentConfiguration);
  const [resetAlignment, setResetAlignment] = useState(createAlignmentConfiguration);
  const [gradients, setGradients] = useState(createGradientsConfiguration);
  const [resetGradients, setResetGradients] = useState(createGradientsConfiguration);
  const [grids, setGrids] = useState(createGridsConfiguration);
  const [resetGrids, setResetGrids] = useState(createGridsConfiguration);
  const [containers, setContainers] = useState(createContainersConfiguration);
  const [resetContainers, setResetContainers] = useState(createContainersConfiguration);
  const [layoutSizingId, setLayoutSizingId] = useState("");
  const [density, setDensity] = useState(createDensityConfiguration);
  const [resetDensity, setResetDensity] = useState(createDensityConfiguration);
  const [densitySizingId, setDensitySizingId] = useState("");
  const [surfaces, setSurfaces] = useState(createSurfacesConfiguration);
  const [resetSurfaces, setResetSurfaces] = useState(createSurfacesConfiguration);
  const [sizing, setSizing] = useState(createSizingConfiguration);
  const [resetSizing, setResetSizing] = useState(createSizingConfiguration);
  const [spacing, setSpacing] = useState(createSpacingConfiguration);
  const [resetSpacing, setResetSpacing] = useState(createSpacingConfiguration);
  const [radii, setRadii] = useState(createRadiiConfiguration);
  const [resetRadii, setResetRadii] = useState(createRadiiConfiguration);
  const [buttons, setButtons] = useState(createButtonsConfiguration);
  const [buttonInputValid, setButtonInputValid] = useState(true);
  const [resetButtons, setResetButtons] = useState(createButtonsConfiguration);
  const [buttonsSizingId, setButtonsSizingId] = useState("");
  const [interactions, setInteractions] = useState(createInteractionConfiguration);
  const [resetInteractions, setResetInteractions] = useState(createInteractionConfiguration);
  const [borders, setBorders] = useState(createBordersConfiguration);
  const [resetBorders, setResetBorders] = useState(createBordersConfiguration);
  const [bordersSizingId, setBordersSizingId] = useState("");
  const [radiiSizingId, setRadiiSizingId] = useState("");
  const [editingIds, setEditingIds] = useState<Partial<Record<FormSettingId, string>>>({});
  const editingId = selection ? editingIds[selection] : undefined;
  function setEditingId(id: string | null, setting = selection) {
    if (setting) setEditingIds(previous => ({ ...previous, [setting]: id ?? undefined }));
  }
  const [valid, setValid] = useState(true);
  const [editorRevision, setEditorRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState<{ study?: FormStudyDocument } | null>(null);
  const [busy, setBusy] = useState(false), [dialogError, setDialogError] = useState("");
  const owner = useRef(account.user?.id), previousOwner = useRef(account.user?.id), mutating = useRef(false);
  owner.current = account.user?.id;
  const documents = studies.saved.map(item => item.document);
  const activeStudy = documents.find(item => item.id === editingId && item.setting === selection);
  const sizingStudies = documents.filter(item => item.setting === "sizing");
  const radiiSource = sizingStudies.find(item => item.id === radiiSizingId);
  const radiiValid = !!radiiSource && !resolveRadii(radii, radiiSource.resolvedTokens).missing.length;
  const bordersSource = sizingStudies.find(item => item.id === bordersSizingId);
  const bordersValid = !resolveBorders(borders, bordersSource?.resolvedTokens ?? []).missing.length;
  const buttonsSource = sizingStudies.find(item => item.id === buttonsSizingId);
  const sizeSpaceSystems = sizingStudies.filter(item => !!item.values.spacing);
  const buttonsSpacing = spacingForSizing(buttonsSource);
  const buttonsValid = buttonInputValid && !resolveButtons(buttons, buttonsSource?.resolvedTokens ?? [], buttonsSpacing?.values).missing.length;
  const layoutSource = sizingStudies.find(study => study.id === layoutSizingId);
  const layoutValid = !missingLayoutTokens(selection === "grids" ? grids.gutter : containers.padding, layoutSource?.resolvedTokens ?? []).length;
  const aliasValid = selection === "grids" || selection === "containers" ? layoutValid : selection === "buttons" ? buttonsValid : selection === "interaction-states" ? true : selection === "borders" ? bordersValid : selection === "radii" ? radiiValid : true;
  const aliasLabel = selection === "alignment" ? "Alignment" : selection === "gradients" ? "Gradients" : selection === "grids" ? "Grids" : selection === "containers" ? "Containers" : selection === "density" ? "Density" : selection === "surface-treatment" ? "Surface treatment" : selection === "buttons" ? "Buttons" : selection === "interaction-states" ? "Interaction states" : selection === "borders" ? "Borders" : selection === "radii" ? "Radii" : "Spacing";
  const focusSaved = useRef(false);
  const focusEditor = useRef(false);
  useLayoutEffect(() => {
    if (!savedViewRequest) return;
    setView("saved"); setDialog(null); setNotice("");
  }, [savedViewRequest]);
  useEffect(() => {
    if (previousOwner.current && previousOwner.current !== account.user?.id) {
      setAlignment(createAlignmentConfiguration()); setResetAlignment(createAlignmentConfiguration());
      setGradients(createGradientsConfiguration()); setResetGradients(createGradientsConfiguration());
      setGrids(createGridsConfiguration()); setResetGrids(createGridsConfiguration()); setContainers(createContainersConfiguration()); setResetContainers(createContainersConfiguration()); setLayoutSizingId("");
      setDensity(createDensityConfiguration()); setResetDensity(createDensityConfiguration()); setDensitySizingId("");
      setSurfaces(createSurfacesConfiguration()); setResetSurfaces(createSurfacesConfiguration());
      setButtons(createButtonsConfiguration()); setResetButtons(createButtonsConfiguration()); setButtonsSizingId("");
      setInteractions(createInteractionConfiguration()); setResetInteractions(createInteractionConfiguration());
      setSizing(createSizingConfiguration()); setResetSizing(createSizingConfiguration());
      setBorders(createBordersConfiguration()); setResetBorders(createBordersConfiguration()); setBordersSizingId("");
      setRadii(createRadiiConfiguration()); setResetRadii(createRadiiConfiguration()); setRadiiSizingId("");
      setEditingIds({}); setSpacing(createSpacingConfiguration()); setResetSpacing(createSpacingConfiguration()); setSelection(null); setView("explore"); setDialog(null); setNotice(""); setValid(true);
    }
    previousOwner.current = account.user?.id;
  }, [account.user?.id]);
  useEffect(() => { if (hidden) setDialog(null); }, [hidden]);
  useLayoutEffect(() => {
    if (focusSaved.current && !busy && !hidden && view === "saved") {
      document.getElementById("form-saved-panel")?.focus({ preventScroll: true });
      focusSaved.current = false;
    }
  }, [studies.saved, busy, hidden, view]);

  function openStudy(item: FormStudyDocument) {
    const dirty = item.setting === "alignment" ? JSON.stringify(alignment) !== JSON.stringify(resetAlignment) : item.setting === "gradients" ? JSON.stringify(gradients) !== JSON.stringify(resetGradients) : item.setting === "grids" ? JSON.stringify(grids) !== JSON.stringify(resetGrids) : item.setting === "containers" ? JSON.stringify(containers) !== JSON.stringify(resetContainers) : item.setting === "density" ? JSON.stringify(density) !== JSON.stringify(resetDensity) : item.setting === "surface-treatment" ? JSON.stringify(surfaces) !== JSON.stringify(resetSurfaces) : item.setting === "buttons" ? JSON.stringify(buttons) !== JSON.stringify(resetButtons) : item.setting === "interaction-states" ? JSON.stringify(interactions) !== JSON.stringify(resetInteractions) : item.setting === "borders" ? JSON.stringify(borders) !== JSON.stringify(resetBorders) : item.setting === "radii" ? JSON.stringify(radii) !== JSON.stringify(resetRadii) : item.setting === "spacing" ? JSON.stringify(spacing) !== JSON.stringify(resetSpacing) : JSON.stringify(sizing) !== JSON.stringify(resetSizing);
    if (dirty && !window.confirm("Open this study and discard your unsaved Form changes?")) return false;
    if (item.setting === "sizing") {
      setSizing(item.values); setResetSizing(item.values);
      setSpacing(item.values.spacing ?? createSpacingConfiguration()); setResetSpacing(item.values.spacing ?? createSpacingConfiguration());
    } else if (item.setting === "grids" || item.setting === "containers") {
      if (item.setting === "grids") { setGrids(item.values); setResetGrids(item.values); }
      else { setContainers(item.values); setResetContainers(item.values); }
      const reference = item.setting === "grids" ? item.values.gutter : item.values.padding;
      setLayoutSizingId(previous => sizingStudies.some(study => study.id === previous && !missingLayoutTokens(reference, study.resolvedTokens).length) ? previous
        : sizingStudies.find(study => !missingLayoutTokens(reference, study.resolvedTokens).length)?.id ?? "");
    } else if (item.setting === "density") {
      setDensity(item.values); setResetDensity(item.values);
    } else if (item.setting === "alignment") {
      setAlignment(item.values); setResetAlignment(item.values);
    } else if (item.setting === "gradients") {
      setGradients(item.values); setResetGradients(item.values);
    } else if (item.setting === "surface-treatment") {
      setSurfaces(item.values); setResetSurfaces(item.values);
    } else if (item.setting === "buttons") {
      setButtons(item.values); setResetButtons(item.values);
      const system = sizingStudies.find(study => !resolveButtons(item.values, study.resolvedTokens, spacingForSizing(study)?.values).missing.length);
      setButtonsSizingId(system?.id ?? "");
    } else if (item.setting === "interaction-states") {
      setInteractions(item.values); setResetInteractions(item.values);
    } else if (item.setting === "borders") {
      setBorders(item.values); setResetBorders(item.values);
      setBordersSizingId(previous => sizingStudies.some(study => study.id === previous) ? previous : resolveBorders(item.values, []).missing.length ? sizingStudies.find(study => !resolveBorders(item.values, study.resolvedTokens).missing.length)?.id ?? "" : "");
    } else if (item.setting === "radii") {
      setRadii(item.values); setResetRadii(item.values);
      setRadiiSizingId(previous => sizingStudies.some(study => study.id === previous) ? previous : sizingStudies[0]?.id ?? "");
    } else {
      const source = sizingStudies.find(study => !resolveSpacing(item.values, study.resolvedTokens).missing.length);
      setSizing(source?.values ?? createSizingConfiguration()); setResetSizing(source?.values ?? createSizingConfiguration());
      setSpacing(item.values); setResetSpacing(item.values);
      setEditingId(source?.id ?? null, "sizing"); setEditorRevision(previous => previous + 1); select("sizing", true);
      return true;
    }
    setEditingId(item.id, item.setting);
    setEditorRevision(previous => previous + 1); setValid(true); select(item.setting, true);
    return true;
  }
  const handledEditRequest = useRef<FormEditRequest | null>(null);
  useLayoutEffect(() => {
    if (!editRequest || hidden || studies.loading || busy || editRequest.ownerId !== account.user?.id || handledEditRequest.current === editRequest) return;
    handledEditRequest.current = editRequest;
    const item = studies.saved.find(item => item.document.id === editRequest.id)?.document;
    onEditRequestHandled?.(!!item && openStudy(item));
  }, [editRequest, hidden, studies.loading, studies.saved, busy, account.user?.id]);
  function openSave() {
    if (!account.user) { onSignIn(); return; }
    setDialogError(""); setDialog({ study: activeStudy });
  }
  async function saveStudy(name: string, targetId?: string) {
    if (mutating.current) return;
    const operationOwner = owner.current;
    mutating.current = true; setBusy(true); setDialogError("");
    try {
      if (selection !== "alignment" && selection !== "gradients" && selection !== "grids" && selection !== "containers" && selection !== "density" && selection !== "surface-treatment" && selection !== "sizing" && selection !== "radii" && selection !== "borders" && selection !== "interaction-states" && selection !== "buttons") throw new Error("Choose a Form component first.");
      if (selection !== "sizing" && !aliasValid) throw new Error("Choose a Size & Space system containing every mapped token.");
      const document = selection === "alignment" ? createAlignmentStudy(targetId ?? newId(), name, alignment) : selection === "gradients" ? createGradientsStudy(targetId ?? newId(), name, gradients) : selection === "grids" ? createGridsStudy(targetId ?? newId(), name, grids) : selection === "containers" ? createContainersStudy(targetId ?? newId(), name, containers) : selection === "density" ? createDensityStudy(targetId ?? newId(), name, density) : selection === "surface-treatment" ? createSurfacesStudy(targetId ?? newId(), name, surfaces) : selection === "buttons" ? createButtonsStudy(targetId ?? newId(), name, buttons) : selection === "interaction-states" ? createInteractionStudy(targetId ?? newId(), name, interactions) : selection === "borders" ? createBordersStudy(targetId ?? newId(), name, borders) : selection === "radii" ? createRadiiStudy(targetId ?? newId(), name, radii) : createSizeSpaceStudy(targetId ?? newId(), name, sizing, spacing);
      const result = await studies.save(document);
      if (owner.current !== operationOwner) return;
      setEditingId(result.document.id, result.document.setting);
      if (result.document.setting === "alignment") setResetAlignment(result.document.values);
      else if (result.document.setting === "gradients") setResetGradients(result.document.values);
      else if (result.document.setting === "grids") setResetGrids(result.document.values);
      else if (result.document.setting === "containers") setResetContainers(result.document.values);
      else if (result.document.setting === "density") setResetDensity(result.document.values);
      else if (result.document.setting === "surface-treatment") setResetSurfaces(result.document.values);
      else if (result.document.setting === "sizing") { setResetSizing(result.document.values); setResetSpacing(result.document.values.spacing ?? createSpacingConfiguration()); }
      else if (result.document.setting === "spacing") setResetSpacing(result.document.values);
      else if (result.document.setting === "radii") setResetRadii(result.document.values);
      else if (result.document.setting === "buttons") {
        const savedButtons = result.document.values;
        setButtons(current => JSON.stringify(current) === JSON.stringify(buttons) ? savedButtons : current);
        setResetButtons(savedButtons);
      }
      else if (result.document.setting === "interaction-states") setResetInteractions(result.document.values);
      else setResetBorders(result.document.values);
      setDialog(null); setNotice(selection === "sizing" ? "Size & Space saved." : `${aliasLabel} scheme saved.`);
    } catch (error) { if (owner.current === operationOwner) setDialogError(accountError(error)); }
    finally { mutating.current = false; setBusy(false); }
  }
  async function deleteStudy(item: FormStudyDocument) {
    if (mutating.current || !window.confirm(`Delete “${item.name}” from your saved studies?`)) return;
    const operationOwner = owner.current;
    mutating.current = true; setBusy(true); setNotice("");
    try {
      await studies.remove(item.id);
      if (owner.current !== operationOwner) return;
      setEditingIds(previous => previous[item.setting] === item.id ? { ...previous, [item.setting]: undefined } : previous);
      setNotice("Study deleted."); focusSaved.current = true;
    } catch (error) { if (owner.current === operationOwner) setNotice(accountError(error)); }
    finally { mutating.current = false; setBusy(false); }
  }
  useLayoutEffect(() => {
    if (hidden) return;
    const heading = document.getElementById("form-heading")?.parentElement;
    const section = heading?.parentElement;
    if (!heading || !section) return;
    // The title and tabs can wrap or grow with text size and safe-area padding.
    const measure = () => section.style.setProperty("--form-sticky-offset", `${heading.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(heading);
    return () => observer.disconnect();
  }, [hidden]);
  function changeView(next: CreativeView) { setView(next); setNotice(""); onViewChange(); }
  function select(setting: FormSettingId, existing = false) {
    if ((setting === "grids" || setting === "containers") && !layoutSizingId) setLayoutSizingId(sizingStudies[0]?.id ?? "");
    if (setting === "density" && !densitySizingId) setDensitySizingId(sizingStudies[0]?.id ?? "");
    if (setting === "radii" && !radiiSizingId) setRadiiSizingId(sizingStudies[0]?.id ?? "");
    if (setting === "buttons" && !existing && !editingIds.buttons && !buttonsSizingId && sizeSpaceSystems.length) {
      const scheme = sizeSpaceSystems[0];
      setButtonsSizingId(scheme.id);
      setButtons(previous => tokenButtonConfiguration(previous, scheme.resolvedTokens));
      setResetButtons(previous => tokenButtonConfiguration(previous, scheme.resolvedTokens));
    }
    setSelection(setting);
    focusEditor.current = true;
    changeView("edit");
  }
  useLayoutEffect(() => {
    if (!hidden && view === "edit" && focusEditor.current) {
      document.getElementById("form-editor-heading")?.focus({ preventScroll: true });
      focusEditor.current = false;
    }
  }, [hidden, view, selection]);
  const definition = FOUNDATION_SECTIONS.form;
  return <SectionLayout hidden={hidden} title={definition.title} headingId="form-heading" notice={notice} description={definition.descriptions[view]}
    navigation={<SectionNavigation prefix="form" label="Form views" value={view} hasDraft={!!selection} onChange={changeView} />}>
    <section id="form-explore-panel" role="tabpanel" aria-labelledby="form-explore-tab" hidden={view !== "explore"}>
      <div className="form-groups form-groups--explore">
        {FORM_GROUPS.map(group => <section key={group.id} className="form-group" aria-labelledby={`form-explore-${group.id}`}>
          <header className="form-group__heading">
            <h2 id={`form-explore-${group.id}`}>{group.title}</h2>
          </header>
          <CollectionGrid items={group.settings.filter(id => id !== "interaction-states").sort((a, b) => a.localeCompare(b )).map(id => ({ id }))} className="form-grid form-grid--explore" label={`${group.title} settings`}
            renderItem={({ id }) => {
              const available = INITIAL_FORM_SETTINGS.includes(id);
              return <button type="button" className="form-setting form-setting--tile" aria-disabled={!available || undefined}
                aria-label={FORM_SETTING_LABELS[id]} aria-describedby={!available ? `form-${id}-status` : undefined}
                onClick={() => { if (available) select(id); }}>
                <FormSettingIcon setting={id} />
                <span className="form-setting__name">{FORM_SETTING_LABELS[id]}</span>
                {!available && <span id={`form-${id}-status`} className="form-setting__status" role="tooltip">Coming soon</span>}
              </button>;
            }} />
        </section>)}
      </div>
    </section>
    <section id="form-saved-panel" role="tabpanel" tabIndex={-1} aria-labelledby="form-saved-tab" hidden={view !== "saved"} aria-busy={studies.loading || busy}>
      {account.authLoading ? <p role="status">Loading your account…</p> : !account.user
        ? <EmptyState message="Sign in to see your saved Form studies." action={<Button onClick={onSignIn}>Sign in</Button>} />
        : <>
          {studies.loading && <p role="status">Loading Form studies…</p>}
          {studies.error && <div><p role="alert">{studies.error}</p><Button disabled={busy || studies.loading} onClick={() => { void studies.refresh(); }}>Try again</Button></div>}
          {(!studies.loading && !studies.error || documents.length > 0) && <SavedFormConfigurations items={documents} busy={busy || studies.loading}
            onOpen={openStudy} onDelete={item => { void deleteStudy(item); }} />}
        </>}
    </section>
    {selection && <section id="form-edit-panel" role="tabpanel" aria-labelledby="form-edit-tab" hidden={view !== "edit"}>
      <div className="nuance-stage form-editor-shell">
        <h2 id="form-editor-heading" className="form-setting__identity" tabIndex={-1}><FormSettingIcon setting={selection} />{FORM_SETTING_LABELS[selection]}</h2>
        {selection === "alignment" ? <>
          {activeStudy && <span className="composition-source__name">{activeStudy.name}</span>}
          <AlignmentEditor value={alignment} onChange={setAlignment} />
          <div className="composition-actions" role="group" aria-label="Alignment actions">
            <Button className="composition-action" aria-label="Reset alignment" title="Reset alignment" disabled={busy}
              onClick={() => { setAlignment({ ...resetAlignment }); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label="Save alignment" title="Save alignment"
              disabled={busy || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : selection === "gradients" ? <>
          {activeStudy && <span className="composition-source__name">{activeStudy.name}</span>}
          <GradientsEditor value={gradients} onChange={setGradients} palettes={(account.saved ?? []).map(item => item.composition)} loading={account.dataLoading} error={account.error}
            onRetry={account.refresh ? () => { void account.refresh?.(); } : undefined} />
          <div className="composition-actions" role="group" aria-label="Gradients actions">
            <Button className="composition-action" aria-label="Reset gradients" title="Reset gradients" disabled={busy}
              onClick={() => { setGradients(structuredClone(resetGradients)); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label="Save gradients" title="Save gradients"
              disabled={busy || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : selection === "grids" || selection === "containers" ? <>
          {activeStudy && <span className="composition-source__name">{activeStudy.name}</span>}
          {studies.error && <div><p role="alert">{studies.error}</p><Button onClick={() => { void studies.refresh(); }}>Try again</Button></div>}
          {selection === "grids" ? <GridsEditor value={grids} onChange={setGrids} studies={sizingStudies} sourceId={layoutSizingId} onSourceChange={setLayoutSizingId} />
            : <ContainersEditor value={containers} onChange={setContainers} studies={sizingStudies} sourceId={layoutSizingId} onSourceChange={setLayoutSizingId} />}
          {!layoutValid && <p role="alert">Choose a Size & Space system containing the selected token, or use a spacing role.</p>}
          <div className="composition-actions" role="group" aria-label={`${aliasLabel} actions`}>
            <Button className="composition-action" aria-label={`Reset ${selection}`} title={`Reset ${selection}`} disabled={busy}
              onClick={() => { if (selection === "grids") setGrids({ ...resetGrids }); else setContainers({ ...resetContainers }); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label={`Save ${selection}`} title={`Save ${selection}`}
              disabled={busy || !layoutValid || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : selection === "density" ? <>
          {activeStudy && <span className="composition-source__name">{activeStudy.name}</span>}
          <DensityEditor value={density} onChange={setDensity} studies={sizingStudies} sourceId={densitySizingId} onSourceChange={setDensitySizingId} />
          <div className="composition-actions" role="group" aria-label="Density actions">
            <Button className="composition-action" aria-label="Reset density" title="Reset density" disabled={busy}
              onClick={() => { setDensity({ ...resetDensity }); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label="Save density" title="Save density"
              disabled={busy || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : selection === "surface-treatment" ? <>
          {activeStudy && <span className="composition-source__name">{activeStudy.name}</span>}
          <SurfacesEditor value={surfaces} onChange={setSurfaces} />
          <div className="composition-actions" role="group" aria-label="Surface treatment actions">
            <Button className="composition-action" aria-label="Reset surface treatment" title="Reset surface treatment" disabled={busy}
              onClick={() => { setSurfaces(structuredClone(resetSurfaces)); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label="Save surface treatment" title="Save surface treatment"
              disabled={busy || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : selection === "buttons" ? <>
          {activeStudy && <span className="composition-source__name">{activeStudy.name}</span>}
          {studies.error && <div><p role="alert">{studies.error}</p><Button onClick={() => { void studies.refresh(); }}>Try again</Button></div>}
          <ButtonsSetup key={`${editingId ?? "draft"}:${editorRevision}`} existing={!!activeStudy} value={buttons} onChange={setButtons} studies={sizingStudies}
            sourceId={buttonsSizingId} onSourceChange={setButtonsSizingId} onValidityChange={setButtonInputValid} />
          <div className="composition-actions" role="group" aria-label="Buttons actions">
            <Button className="composition-action" aria-label="Reset buttons" title="Reset buttons" disabled={busy}
              onClick={() => { setButtons(structuredClone(resetButtons)); setEditorRevision(previous => previous + 1); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label="Save buttons" title="Save buttons"
              disabled={busy || !buttonsValid || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : selection === "interaction-states" ? <>
          {activeStudy && <span className="composition-source__name">{activeStudy.name}</span>}
          <InteractionStatesEditor key={`${editingId ?? "draft"}:${editorRevision}`} value={interactions} onChange={setInteractions} />
          <div className="composition-actions" role="group" aria-label="Interaction states actions">
            <Button className="composition-action" aria-label="Reset interaction states" title="Reset interaction states" disabled={busy}
              onClick={() => { setInteractions({ ...resetInteractions }); setEditorRevision(previous => previous + 1); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label="Save interaction states" title="Save interaction states"
              disabled={busy || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : selection === "sizing" ? <>
          {activeStudy && <div className="palette-card__header"><span className="palette-card__label composition-source__name">{activeStudy.name}</span></div>}
          <SizeSpaceEditor key={`${editingId ?? "draft"}:${editorRevision}`} value={sizing} spacing={spacing} onChange={setSizing} onSpacingChange={setSpacing} onValidityChange={setValid} />
          <div className="composition-actions" role="group" aria-label="Size & Space actions">
            <Button className="composition-action" aria-label="Reset Size & Space" title="Reset to the selected study or initial curve"
              disabled={busy} onClick={() => { setSpacing({ ...resetSpacing }); setSizing({ ...resetSizing, points: [...resetSizing.points], positions: [...resetSizing.positions] }); setEditorRevision(previous => previous + 1); setValid(true); setNotice(""); }}
              leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label="Save Size & Space" title="Save Size & Space"
              disabled={busy || !valid || account.authLoading || !!account.user && (studies.loading || !!studies.error)}
              onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : (selection === "radii" || selection === "borders") ? <>
          {activeStudy && <div className="palette-card__header"><span className="palette-card__label composition-source__name">{activeStudy.name}</span></div>}
          {studies.loading && <p role="status">Loading Size & Space…</p>}
          {studies.error && <div><p role="alert">{studies.error}</p><Button onClick={() => { void studies.refresh(); }}>Try again</Button></div>}
          {selection === "borders" ? <BordersEditor value={borders} onChange={setBorders} studies={sizingStudies} sourceId={bordersSizingId} onSourceChange={setBordersSizingId} onCreateSizing={() => select("sizing")} />
            : <RadiiEditor value={radii} onChange={setRadii} studies={sizingStudies} sourceId={radiiSizingId} onSourceChange={setRadiiSizingId} onCreateSizing={() => select("sizing")} />}
          <div className="composition-actions" role="group" aria-label={`${aliasLabel} scheme actions`}>
            <Button className="composition-action" aria-label={`Reset ${selection} scheme`} title={`Reset ${selection} scheme`} disabled={busy}
              onClick={() => { if (selection === "borders") setBorders({ ...resetBorders, widths: { ...resetBorders.widths } }); else if (selection === "radii") setRadii({ ...resetRadii }); else setSpacing({ ...resetSpacing }); setNotice(""); }} leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />
            <Button className="composition-action" aria-label={`Save ${selection} scheme`} title={`Save ${selection} scheme`}
              disabled={busy || !aliasValid || account.authLoading || !!account.user && (studies.loading || !!studies.error)} onClick={openSave} leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </div>
        </> : <>
          <p>The {FORM_SETTING_LABELS[selection].toLowerCase()} editor is coming next.</p>
          <Button onClick={() => {
            changeView("explore");
            document.getElementById("form-explore-tab")?.focus({ preventScroll: true });
          }}>Back to Explore</Button>
        </>}
      </div>
    </section>}
    {dialog && !hidden && <FormStudyDialog key={dialog.study?.id ?? "new"} study={dialog.study}
      setting={selection === "alignment" ? "alignment" : selection === "gradients" ? "gradients" : selection === "grids" ? "grids" : selection === "containers" ? "containers" : selection === "density" ? "density" : selection === "surface-treatment" ? "surface-treatment" : selection === "buttons" ? "buttons" : selection === "interaction-states" ? "interaction-states" : selection === "borders" ? "borders" : selection === "radii" ? "radii" : "sizing"} saved={documents.filter(item => item.setting === selection)} busy={busy} error={dialogError} onCancel={() => { if (!busy) setDialog(null); }}
      onSave={(name, targetId) => { void saveStudy(name, targetId); }} />}
  </SectionLayout>;
}
