import type { FormSettingId } from "./domain/form";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { HeartPlus, RotateCcw } from "lucide-react";
import { useAccount, accountError } from "./account/useAccount";
import { useTypefaceFavorites } from "./account/useTypefaceFavorites";
import { useSavedDesigns } from "./account/useSavedDesigns";
import { useFormStudies } from "./account/useFormStudies";
import { designIsReady } from "./domain/designReadiness";
import { WelcomeScreen } from "./components/WelcomeScreen";
import { authReturn } from "./account/client";
import { canSaveComposition, MAX_SAVED_COMPOSITIONS } from "./account/compositionLimit";
import { AccountDialog } from "./components/AccountDialog";
import { SavedCompositions } from "./components/SavedCompositions";
import { SwitchCompositionDialog } from "./components/SwitchCompositionDialog";
import { AppShell } from "./components/AppShell";
import { AppHeader } from "./components/AppHeader";
import { FormSection, type FormEditRequest } from "./components/FormSection";
import { TypesSection } from "./components/TypesSection";
import { DesignsSection } from "./components/DesignsSection";
import type { DesignCategoryId, FoundationSectionId } from "./domain/categories";
import { applicationReducer, createApplicationState } from "./state/application";
import { SectionLayout } from "./components/SectionLayout";
import { SectionNavigation } from "./components/SectionNavigation";
import { MAX_COLORS, paletteAttribution } from "./domain/composition";
import { nextColor } from "./domain/palettes";
import { activeComposition, createEditorState, editorReducer } from "./state/editor";
import { Artwork } from "./components/Artwork";
import { CollectionGrid } from "./components/CollectionGrid";
import { PaletteCard } from "./components/PaletteCard";
import { ColorSpectrum } from "./components/ColorSpectrum";
import { ColorEditor } from "./components/ColorEditor";
import { Navigation } from "./components/Navigation";
import { Button } from "./components/Button";
import { Icon } from "./components/Icon";
import "./nuance.css";

export default function NuanceApp() {
  const [application, dispatchApplication] = useReducer(applicationReducer, undefined, createApplicationState);
  const [state, dispatch] = useReducer(editorReducer, undefined, createEditorState);
  const [savedViewRequests, setSavedViewRequests] = useState({ types: 0, form: 0 });
  const [formEditRequest, setFormEditRequest] = useState<FormEditRequest | null>(null);
  const [openedFormSource, setOpenedFormSource] = useState<FormEditRequest | null>(null);
  const formEditRevision = useRef(0);
  const account = useAccount();
  const favorites = useTypefaceFavorites(account.user?.id);
  const studies = useFormStudies(account.user?.id);
  const designs = useSavedDesigns(account.user?.id);
  const designReady = (!!account.user && !designs.loading && !designs.error && designs.saved.length > 0) || designIsReady({
    signedIn: !!account.user,
    loading: account.authLoading || account.dataLoading || favorites.loading || studies.loading,
    error: !!(account.error || favorites.error || studies.error),
    colors: account.saved.length, fonts: favorites.saved.length, forms: studies.saved.length,
  });
  const returning = !!account.user && (account.saved.length > 0 || favorites.saved.length > 0 || studies.saved.length > 0 || designs.saved.length > 0);
  const welcome = application.activeSection === "welcome";
  useEffect(() => {
    if (application.activeSection === "designs" && !designReady) dispatchApplication({ type: "navigate", section: "welcome" });
  }, [application.activeSection, designReady]);
  const [accountOpen, setAccountOpen] = useState(!!authReturn.kind || authReturn.hasError), [saving, setSaving] = useState(false);
  useEffect(() => { if (account.recovery !== "none") setAccountOpen(true); }, [account.recovery]);
  const [adjusting, setAdjusting] = useState(false), [notice, setNotice] = useState("");
  const previousOwner = useRef<string | null>(null);
  useEffect(() => {
    const next = account.user?.id ?? null;
    if (previousOwner.current && previousOwner.current !== next) {
      setFormEditRequest(null); setOpenedFormSource(null);
      dispatch({ type: "clear-account" }); dispatchApplication({ type: "navigate", section: "welcome" }); setAccountOpen(!next); setAdjusting(false); setNotice("");
    }
    previousOwner.current = next;
  }, [account.user?.id]);
  const destinationOwner = useRef<string | null>(null);
  useEffect(() => {
    if (!account.user) { destinationOwner.current = null; return; }
    if (account.authLoading || account.dataLoading || !account.profile || account.error || destinationOwner.current === account.user.id) return;
    destinationOwner.current = account.user.id;
    if (account.recovery !== "none") return;
    // Signing in to save ongoing work must keep that workspace available.
    if (!state.activeCompositionId && application.activeSection === "colors") {
      dispatch({ type: "section", view: account.saved.length ? "saved" : "explore" });
    }
    setAccountOpen(false);
  }, [account.user?.id, account.authLoading, account.dataLoading, account.profile, account.error, account.saved.length, account.recovery]);
  const main = useRef<HTMLElement>(null);
  const requestMorePalettes = useCallback(() => dispatch({ type: "more-palettes" }), []);
  const editorTrigger = useRef<HTMLElement | null>(null);
  const selectionTrigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (state.activeCompositionId) editorTrigger.current = selectionTrigger.current;
  }, [state.activeCompositionId, state.editorOrigin]);
  const wasEditing = useRef(false);
  const composition = activeComposition(state), editing = state.view === "editor" && !!composition;
  useEffect(() => {
    if (editing === wasEditing.current) return;
    wasEditing.current = editing;
    if (application.activeSection !== "colors") return;
    if (main.current?.contains(document.activeElement) && document.activeElement?.getAttribute("role") === "tab") return;
    const colorSection = main.current?.querySelector<HTMLElement>('.section-layout[aria-labelledby="color-heading"]');
    if (editing) colorSection?.querySelector<HTMLElement>("#color-heading")?.focus({ preventScroll: true });
    else {
      const previous = editorTrigger.current;
      const cards = colorSection?.querySelectorAll<HTMLButtonElement>("[data-composition-id]");
      const target = previous?.isConnected ? previous : Array.from(cards ?? []).find(card => card.dataset.compositionId === previous?.dataset.compositionId && card.dataset.paletteIndex === previous?.dataset.paletteIndex)
        ?? colorSection?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      target?.focus({ preventScroll: true });
    }
  }, [editing, application.activeSection]);
  const viewKey = editing ? "edit" : state.sectionView;
  const previousView = useRef(viewKey);
  useLayoutEffect(() => {
    if (application.activeSection === "colors" && previousView.current !== viewKey) main.current?.scrollIntoView({ block: "start", behavior: "instant" });
    previousView.current = viewKey;
  }, [viewKey, application.activeSection]);
  const previousSection = useRef(application.activeSection);
  useLayoutEffect(() => {
    if (previousSection.current === application.activeSection) return;
    previousSection.current = application.activeSection;
    window.scrollTo({ top: 0, behavior: "instant" });
    const headingId = application.activeSection === "colors" ? "color-heading" : `${application.activeSection}-heading`;
    document.getElementById(headingId)?.focus({ preventScroll: true });
  }, [application.activeSection]);
  function navigate(section: DesignCategoryId) {
    if (section === "designs" && !designReady) return;
    setAdjusting(false);
    if (section === application.activeSection) main.current?.scrollIntoView({ block: "start", behavior: "instant" });
    else dispatchApplication({ type: "navigate", section });
  }
  function openColorView(view: "explore" | "saved") {
    dispatch({ type: "section", view });
    navigate("colors");
  }
  function openSavedFoundation(section: FoundationSectionId) {
    setSavedViewRequests(previous => ({ ...previous, [section]: previous[section] + 1 }));
    navigate(section);
  }
  function openFormComponent(id: string, select = false) {
    if (!account.user || !studies.saved.some(item => item.document.id === id)) return;
    setFormEditRequest({ ownerId: account.user.id, id, revision: ++formEditRevision.current, select });
    navigate("form");
  }
  function openFormEditor(setting: FormSettingId) {
    if (!account.user) { navigate("form"); return; }
    setFormEditRequest({ ownerId: account.user.id, setting, revision: ++formEditRevision.current });
    navigate("form");
  }
  function rememberEditorTrigger() {
    selectionTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  const selected = composition?.colors.find(c => c.id === state.selectedColorId);
  const libraryFull = !!(account.user && composition && !account.dataLoading && !canSaveComposition(account.saved, composition.id));
  const closeEditor = useCallback(() => setAdjusting(false), []);
  async function saveToAccount() {
    if (!composition || saving) return;
    if (!account.user) { setAccountOpen(true); return; }
    setSaving(true); setNotice("");
    try { await account.save(composition); dispatch({ type: "save-succeeded", composition }); setNotice("Composition saved to your account."); }
    catch (error) { setNotice(accountError(error)); }
    finally { setSaving(false); }
  }
  return <AppShell theme={application.theme} mainRef={main}
    header={<AppHeader welcome={welcome} theme={application.theme} displayName={account.displayName} email={account.user?.email} avatarUrl={account.avatar.url}
      signedIn={!!account.user} loading={account.authLoading} onAccount={() => setAccountOpen(true)}
      onTheme={() => dispatchApplication({ type: "theme" })}
      onHome={() => { closeEditor(); dispatchApplication({ type: "navigate", section: "welcome" }); window.scrollTo({ top: 0, behavior: "instant" }); }} />}
    welcome={welcome}
    navigation={!welcome && <Navigation activeSection={application.activeSection === "welcome" ? undefined : application.activeSection} onSelect={navigate} designReady={designReady} />}
    overlays={<>
      {state.pendingSelection && <SwitchCompositionDialog onCancel={() => dispatch({ type: "cancel-switch" })}
        onDiscard={() => { dispatch({ type: "discard-and-switch" }); closeEditor(); setNotice(""); }} />}
      {accountOpen && <AccountDialog key={account.user?.id ?? "guest"} account={account} onClose={() => { account.dismissRecovery(); setAccountOpen(false); }} />}
    </>}>
    {account.authLoading && <p className="account-restoring" role="status">Restoring your session...</p>}
    <WelcomeScreen hidden={!welcome} returning={returning} designReady={designReady} onVisit={navigate} />
    <SectionLayout hidden={application.activeSection !== "colors"} title="Color" headingId="color-heading" notice={notice}
      navigation={<SectionNavigation prefix="color" label="Color views" value={editing ? "edit" : state.sectionView} hasDraft={!!composition}
        onChange={view => { dispatch(view === "edit" ? { type: "resume-editor" } : { type: "section", view }); closeEditor(); setNotice(""); }} />}
      description={editing ? "Drag the borders to adjust color proportions or use the advanced editor to see derived shades."
        : state.sectionView === "saved" ? "Your saved palettes."
        : "Explore color and proportion."}>
      {editing ? <section id="color-edit-panel" role="tabpanel" aria-labelledby="color-edit-tab" className="nuance-workspace">
        <div className="nuance-stage">
          <div className="artwork-anchor">
            <p className="composition-source__name">{paletteAttribution(composition)}</p>
            <Artwork composition={composition} selectedColorId={state.selectedColorId}
              onSelect={id => { dispatch({ type: "select-color", colorId: id }); setAdjusting(true); }}
              onAdjust={id => { dispatch({ type: "select-color", colorId: id }); setAdjusting(true); }}
              onRemove={colorId => { dispatch({ type: "remove", colorId }); closeEditor(); }}
              onResize={(splitId, ratio) => dispatch({ type: "resize", splitId, ratio })} />
            {adjusting && selected && <ColorEditor color={selected} onChange={hex => dispatch({ type: "color", colorId: selected.id, hex })} onClose={closeEditor} />}
          </div>
          <ColorSpectrum key={composition.id} composition={composition}>
            {(composition.historical || composition.curated) && <Button className="composition-action" aria-label="Reset composition"
              title="Reset composition to its original colors and proportions"
              onClick={() => { dispatch({ type: "reset" }); closeEditor(); setNotice((composition.historical ?? composition.curated)?.originalColorCount === 2 ? "Original pair restored with a Nuance-generated third color for the editor." : composition.curated ? "Original Werner · Nuance combination restored." : "Original Wada combination restored."); }}
              leadingIcon={<RotateCcw size={20} aria-hidden="true" />} />}
            <Button className="composition-action composition-add" disabled={composition.colors.length >= MAX_COLORS}
              aria-label={composition.colors.length >= MAX_COLORS ? "Add color — maximum of six colors reached" : "Add color"}
              title={composition.colors.length >= MAX_COLORS ? "Maximum of six colors reached" : "Add a harmonizing color"}
              onClick={() => { dispatch({ type: "add", hex: nextColor(composition) }); closeEditor(); }}><Icon name="plus" size={20} /></Button>
            <Button className="composition-action" onClick={saveToAccount}
              disabled={saving || account.authLoading || !!account.user && account.dataLoading || libraryFull}
              aria-label={saving ? "Saving composition…" : libraryFull ? `Save composition — limit reached (${MAX_SAVED_COMPOSITIONS}/${MAX_SAVED_COMPOSITIONS})` : "Save composition"}
              aria-busy={saving}
              title={libraryFull ? "Delete a composition in Saved to make room. Existing saves can still be updated." : saving ? "Saving composition…" : "Save composition"}
              leadingIcon={<HeartPlus size={20} aria-hidden="true" />} />
          </ColorSpectrum>
        </div>
      </section> : <>
      <section id="color-explore-panel" role="tabpanel" aria-labelledby="color-explore-tab" hidden={state.sectionView !== "explore"} className="nuance-palettes">
        {state.sectionView === "explore" &&
        <>
          <CollectionGrid items={state.suggestions} label="Color palettes"
            renderItem={(palette, index) => <PaletteCard composition={palette} occurrence={index} showName
              onSelect={() => { rememberEditorTrigger(); dispatch({ type: "select-palette", palette }); closeEditor(); setNotice(""); }} />} />
          <Button className="collection-grid__more" onClick={requestMorePalettes}>Explore more palettes</Button>
        </>}
      </section>
      <section id="color-saved-panel" role="tabpanel" aria-labelledby="color-saved-tab" hidden={state.sectionView !== "saved"}>
        {state.sectionView === "saved" && <SavedCompositions key={account.user?.id ?? "guest"} account={account}
          onOpen={composition => { rememberEditorTrigger(); dispatch({ type: "open-saved", composition }); closeEditor(); setNotice(""); }}
          onExplore={() => { dispatch({ type: "section", view: "explore" }); document.getElementById("color-explore-tab")?.focus(); }}
          onSignIn={() => setAccountOpen(true)} />}
      </section>
      </>}
    </SectionLayout>
    <TypesSection savedViewRequest={savedViewRequests.types} favorites={favorites} hidden={application.activeSection !== "types"} account={account} onSignIn={() => setAccountOpen(true)} onViewChange={() => main.current?.scrollIntoView({ block: "start", behavior: "instant" })} />
    <FormSection editRequest={formEditRequest} onEditRequestHandled={opened => { if (opened) setOpenedFormSource(formEditRequest); setFormEditRequest(null); if (!opened) navigate("designs"); }} savedViewRequest={savedViewRequests.form} studies={studies} hidden={application.activeSection !== "form"} account={account} onSignIn={() => setAccountOpen(true)}
      onViewChange={() => main.current?.scrollIntoView({ block: "start", behavior: "instant" })} />
    <DesignsSection designs={designs} favorites={favorites} studies={studies} hidden={application.activeSection !== "designs" || !designReady} account={account} onEditForm={openFormComponent} onCreateForm={openFormEditor} openedFormSource={openedFormSource} onVisit={openSavedFoundation}
      onSavedColors={() => openColorView("saved")} onExploreColors={() => openColorView("explore")} onSignIn={() => setAccountOpen(true)} />
  </AppShell>;
}
