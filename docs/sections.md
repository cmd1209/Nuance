# Application destinations and creative-section state

Nuance opens on the ingredient welcome screen, followed by four creative destinations in its fixed bottom navigation: Color, Type, Form, and Design. Design is inactive until the signed-in user has at least one saved color composition, typeface and Form study. They share one `AppShell`, one main landmark, the existing global canvas, and the browser document scroll. The [application-shell contract](application-shell.md) still applies.

## Global and local responsibilities

`state/application.ts` owns only the active main section and global light/dark theme. Authentication, profile, and existing saved Color records remain in the application-level `useAccount` hook. The original section foundation added no persistence or routing dependencies. Types now has a private account-favorites table and repository, documented separately. The current configured save allowances are eight each for Color and Type, and two per Form component. Colors and Types have separate account persistence and quota counters; their migrations are documented in accounts.md.

`state/editor.ts` continues to own all Color-specific work: local Explore/Saved/Edit view, active composition, drafts, clean baselines, source attribution, selection, and unsaved-change confirmation. It no longer owns the application theme. Composition documents and algorithms are unchanged.

`NuanceApp` keeps these stores mounted above the section content. Every `SectionLayout` stays mounted; the native `hidden` attribute makes inactive sections absent from layout and keyboard navigation. This retains section UI state without adding viewport wrappers or scroll containers. The Color picker closes on global navigation; its underlying composition and selected color remain intact.

Switching main sections never dispatches Color reset/back/select actions and never prompts to discard work. Returning to Colors restores its previous local view and exact editing session. Explicit Designs links to Color Explore or Saved change only that local view, preserving the current editing context for the Edit tab.

The Color carousel ignores zero-width measurements while its containing section is hidden. It restores the remembered page when visible, including when the viewport breakpoint changes.

## Three creative destinations

Colors remains the complete palette exploration/editing/saving experience.

Types now has a functional [Google Fonts discovery gallery](types-discovery.md) and read-only contextual Edit preview. Its `TypesSection` keeps independent state in `state/types.ts`, with independent account favorites and no pairing yet. Form uses the `FoundationSection` component configured by `domain/sections.ts`. Form combines spacing, proportion, corners, borders, shadows, and effects and uses the former Details icon. Its local Explore/Saved state survives leaving and returning.

Each uses the established `SectionLayout`, `SectionNavigation`, `Button`, and shared `EmptyState` presentation. All provided contextual descriptions are kept in the section definitions, including the future Edit descriptions. Explore is initially active, Saved works, and Edit stays hidden because no valid selection exists yet. Do not enable Edit with a fabricated selection merely to fill out the navigation.

Types loads only its visible specimen faces, with its implementation documented separately. The remaining foundation does not generate scales, create grids/spacing systems, render detail generators, or persist new favorites. Typography pairing and advanced editing remain deferred; favorite typefaces now persist through the Types account repository. Future implementations may replace a section's content and add its own editing state without changing the shell. The shared structure does not assume palettes or a grid.

## Compact Form discovery

Form Explore arranges the four categories in two desktop columns, with three-column icon-and-title tile grids inside each category. Below 701px the categories stack, with two tiles per row at 420px and below. Saved studies use the same two-column category arrangement, with compact component-icon/name items and Edit/Delete actions, without curve previews. Each component allows two saves; existing third saves remain visible. Available tiles open the existing editors; unavailable tiles use focusable `aria-disabled` buttons with guarded activation so hover, keyboard focus and touch focus can reveal “Coming soon”. The hint replaces the tile contents visually, while the component name and unavailable state remain accessible.

## Welcome and Design availability

The initial application view is `welcome`, separate from the four creative destinations. It follows the new-user Figma screen (122:1091) structure: three exploration cards and an inactive Design card explaining the unlock requirement. Its typography uses the shared product `h1`/`h2`/`h3` hierarchy, with natural wrapping and the standard app header geometry rather than a separate display-title treatment. The bottom navigation is omitted on welcome. The logo returns to welcome without clearing editor state. All creative sections remain mounted and hidden while home is visible; choosing a card resumes its workspace. Signed-in users with saved work in any ingredient library see “Let’s pick up where you left off.”, supporting copy about saved ingredients and “Keep exploring your ingredients”. The same layout, exploration actions and Design gate apply. Guests and accounts without saved work retain the new-user introduction. No last-session recovery or separate visit-tracking flag is implied.

`NuanceApp` owns one instance each of `useAccount`, `useTypefaceFavorites` and `useFormStudies`, and passes those libraries to the editors and Design. This avoids duplicate requests and stale eligibility after a save or deletion. `designIsReady` derives access from the current owner's loaded, error-free libraries. It requires a signed-in user and at least one saved item in all three libraries. Unsaved drafts do not count, and deleting the last required item locks Design again. No unlock flag is persisted. Navigation callbacks guard Design as well as disabling its visible controls. Account changes return home; if access becomes unavailable while in Design, the app returns home.

Form currently persists Sizing studies only; one saved Sizing study satisfies the Form requirement. The existing Form migrations are required, with no new database schema for welcome. A loading or failed library never grants access; the corresponding Saved view provides retry controls.

Design remains an assembly foundation. Saved Color and Type occupy the first two columns, followed by Form across the full width with its categories in a two-column grid. All ingredients use the shared compact `IngredientCard`, also used by Saved Form. Color cards display full-width color strips, with palette attribution in tooltips and accessible labels; Type and Form use their existing icons and saved names. On phones the columns stack in Color → Type → Form order. Header edit icons open the corresponding Saved views. Type and Form receive explicit view requests so repeated library links reopen Saved while ordinary navigation retains each workspace and its draft. There is no ingredient-selection state, drag interaction, generated preview or export in this layout phase.

## Navigation, focus, and persistence

Global destinations are in-session application state, matching the existing local-view model. No URL/deep-link router or browser-history protocol is added. Reloading starts on welcome; existing authentication sessions and saved Color compositions retain their existing persistence behavior.

Selecting a different main destination uses native document scrolling to return to the top and focuses that section's heading. Selecting the current destination scrolls to main. Local view switching retains the existing section-start scroll policy and keyboard tab behavior. The main navigation uses one `aria-current="page"` item; Design is enabled only when the shared readiness rule passes; each creative tablist has section-specific IDs.

Profile and theme controls remain global and available from every destination. Unsaved-change confirmation is still limited to explicitly replacing a Color composition, not leaving its section temporarily.

## Validation

The optional `tests/shell-browser.mjs` suite now includes the new sections, exact descriptions, independent local navigation, hidden Edit states, main navigation, real saved-color availability in Designs, Color editing/carousel retention across all destinations, and cross-section theme changes. It also retains the existing layout, responsive, editing, profile, quota, deletion, and mocked persistence checks. Screenshot colors are compared to the current computed canvas token so legitimate token adjustments do not invalidate the background test.

Run `npm test`, `npm run build`, and the optional browser command documented in [application-shell.md](application-shell.md). No separate lint command is configured. Tests use synthetic account data and intercept external requests; they do not write to a real user account.

## Welcome validation

`npm test` includes all eight ingredient-presence combinations, sign-out/loading/error states, and welcome/navigation rendering. `tests/welcome-browser.mjs` verifies five viewport sizes, both themes, asset loading, no horizontal overflow, the three exploration actions, home/editor continuity, all eight loaded library combinations, live save/delete eligibility, delayed loading and error retry. All account requests are intercepted with synthetic data; no real user records are changed.

Run against Vite configured with Supabase using `NUANCE_BASE_URL=http://127.0.0.1:5178 NUANCE_PLAYWRIGHT_MODULE=/private/tmp/nuance-welcome-browser/node_modules/playwright/index.mjs node tests/welcome-browser.mjs`. The script defaults to installed macOS Chrome and writes screenshots and its report to `/private/tmp/nuance-welcome-review`. Browser tooling can be installed outside the repository. Older optional browser suites that assume an initial Color view must enter it through the welcome card; the former unrestricted Design expectation is obsolete.
