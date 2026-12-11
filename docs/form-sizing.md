# Size & Space

Form → Size & Space combines the sizing curve and spacing assignments in one saved component. The editor shows the curve controls and generated token table directly, without an Advanced pane, spacing assignment controls or a separate sample. Spacing assignments remain part of the saved system and resolve automatically from the scale. Existing assignments are retained; reducing the step count moves references to removed steps onto the last available step. Design has one Size & Space selector; Buttons inherit its assignments, and radii, borders and typography reference its scale. Nuance's own interface remains on the shared product tokens.

## Continuous curve and resolved tokens

`domain/sizing.ts` owns generation independently of React. Each configuration contains `maxSize`, `precision`, `steps`, three normalized vertical `points`, and their three normalized horizontal `positions`. The default is 128px, 1px, and 10 positive steps. Both endpoints remain fixed at (0,0) and (1,1).

The existing monotone cubic interpolation now weights tangents by the distances between knots, allowing horizontal movement without changing the curve family. Horizontal knots stay ordered with at least 0.04 normalized separation. Vertical values cannot cross their neighbors. Pointer capture and the initial grab offset preserve smooth mouse/touch movement; arrows adjust both axes, Shift increases the increment, and Home/End move to the adjacent vertical limits.

Quantization operates after sampling the continuous curve. Values round to the nearest precision unit, then clamp between the previous token plus one increment and the maximum minus the increments reserved for the remaining steps. The last value is exactly the configured maximum. This resolves collisions predictably without increasing the maximum or reducing precision. Flat curves can still produce strictly ascending output.

A feasible maximum is an integer multiple of precision, at least `steps × precision`, and at most 4096px. Incompatible step and precision choices are disabled. Invalid maximum edits show an inline error, retain the last valid output, and disable saving until corrected. Step and precision changes resample the same curve. Graph dots show resolved values; fine connector lines indicate the difference from the continuous curve. Bars use those identical resolved values.

## Persistence

`domain/formStudies.ts` defines a generic, versioned Form study envelope. Sizing documents contain:

- `schemaVersion: 1`, UUID, setting, and study name (1–80 characters).
- `generatorVersion: "size-space-v1"` (legacy `monotone-cubic-v1` remains readable).
- Curve configuration and a `spacing` mapping object in `values`.
- The exact generated `resolvedTokens`.

Readers validate the source, supported versions, an exact reproduction of stored tokens, and that every spacing assignment belongs to the same scale. Loading creates independent arrays, so editing cannot mutate saved data. Other Form tools can reuse the envelope and account storage while adding their own generator readers.

`account/formStudyRepository.ts` and `useFormStudies.ts` load and mutate records independently of Color and Type. Owner and request-generation guards prevent late results from a previous account becoming visible. Failed writes refresh the library so a quota filled in another tab can offer replacement. Account changes clear the private draft. View and main-navigation changes retain working settings. Opening another saved study asks before replacing dirty work.

Saving opens a compact native dialog. An existing study updates its identity; “Save as a new study” allocates another slot. At two slots, the dialog requires an explicit replacement target and labels the action “Replace study.” Replacement updates the chosen record atomically. Saved components use two category columns with compact icon-and-name items and Edit/Delete controls. Clicking a saved component opens the study; change its name in the save dialog when updating it. Curve previews and empty placeholder slots are omitted. Reset restores the current study's loaded settings, or the initial curve for a new draft.

## Existing data

The combined document retains the `sizing` setting, UUID and two-slot quota. Updating an old sizing study saves its curve and spacing assignments together. Standalone spacing records remain intact for compatibility with historical design snapshots. No automatic pairing or deletion of old records occurs.

Legacy saved designs retain their separate scale and spacing snapshots and render exactly as before. Selecting a Size & Space system replaces both inputs; saved combined designs snapshot one document. New designs can use older sizing sources with default spacing assignments until those sources are updated in Form. Snapshot documents continue to take precedence over later library edits.

No new SQL migration is required for this combination; the existing Form document column stores the extended format.

## Database deployment

Apply `supabase/migrations/202611230001_form_studies.sql` to enable live account persistence. It creates only the shared `form_studies` and private `form_study_quotas` tables, policies, indexes, and triggers. It does not change Color, Type, profiles, or existing records.

RLS restricts each record to its owner. Authenticated clients can update only the document; identities and component categories remain stable. A server-maintained counter locks each owner/component quota, enforcing two slots even for simultaneous inserts after applying `202612030001_form_study_two_slots.sql`. Existing third saves are preserved and remain editable/deletable, but new inserts require the count to fall below two. Updates and replacements consume no additional slot. The migration is tested locally with PostgreSQL/PGlite; local tests do not deploy it remotely.

## Validation

`npm test` includes generation, collision/boundary constraints, nonuniform interpolation, step resampling, serialization, and database ownership/quota checks. Three unrelated existing palette discovery/reference tests currently fail.

For isolated browser checks, run a local Vite server on 127.0.0.1:5176, then:

```sh
NUANCE_PLAYWRIGHT_MODULE=/private/tmp/nuance-account-browser/node_modules/playwright/index.mjs node tests/sizing-browser.mjs
```

Use an installed Playwright module path if that temporary installation is absent. The suite intercepts every external account request and uses synthetic records. It verifies dragging, touch, keyboard, quantization, infeasible inputs, step counts, specimens, drafts, save/update/replacement/rename/delete/reload, failure recovery, themes, 1280/390/320px layouts, document scroll, bottom navigation, Color/Type draft preservation, and sign-out clearing. Screenshots are written to `/private/tmp/nuance-sizing-review`.


## Spacing schemes

Form → Spacing maps `gap-size-01`, `gap-size-02`, `gap-size-03`, `padding-card` and `padding-section` to named Sizing steps. Its editor uses one saved sizing study to display token values and a live card/group example. That source is for the editor preview; the saved scheme contains references, not a second numeric scale or a dependency on the source record. Each scheme has `setting: "spacing"`, generator `sizing-aliases-v1`, canonical role-to-token `values`, and an empty `resolvedTokens` array. The existing Form envelope, owner policies and two-slot per-component quota apply, so no migration is needed. The shared save dialog lists replacements from the active component only. Each tool retains its own draft and editing identity.

Design selects Sizing once and resolves a Spacing scheme against that scale in both Landing page and Dashboard previews. Small/item/layout gaps, card padding and section padding use the exact referenced pixel values; control height retains its existing sizing behavior. Selecting a scale with fewer steps produces a clear missing-token message and disables saving until the user chooses a compatible scale or remaps the scheme. Existing Sizing-only designs retain their original default spacing. Saved designs snapshot both documents and remain usable after source records change or disappear.

`tests/spacing-browser.mjs` verifies empty-source guidance, alias editing and exact output, missing-step handling, save failure recovery, independent two-slot libraries, reload, both design templates and reopening a saved design after deleting its source Form library. It intercepts all account requests with synthetic records. Run against Vite with `NUANCE_BASE_URL=http://127.0.0.1:5178 NUANCE_PLAYWRIGHT_MODULE=/private/tmp/nuance-welcome-browser/node_modules/playwright/index.mjs node tests/spacing-browser.mjs`. Review artifacts are written to `/private/tmp/nuance-spacing-review`.


## Radii schemes

Form → Radii uses the same source picker and mapping editor as Spacing. `radius-size-01`, `radius-size-02` and `radius-size-03` map control, card and panel corners to saved Sizing tokens. Selecting `size-0` makes those corners square. Each mapping also offers `Pill`, a fixed 999px radius stored as `pill`, independent of the selected sizing scale. The preview shows nested panels/cards and a sample control using the exact resolved values; the browser handles the natural geometric limit for large radii.

Radii documents use `setting: "radii"`, generator `sizing-aliases-v1`, canonical token references in `values`, and empty `resolvedTokens`. Existing Form storage, owner policies and two-slot quotas apply without a migration. Sizing, Spacing and Radii retain independent drafts, editing identities and preview-source choices. Saving a design that selects Radii requires a compatible Sizing study, with missing steps reported explicitly. Landing page and Dashboard examples apply control/card/panel radii to their corresponding elements. Saved designs snapshot all three Form documents and work independently of their original records.

Run the shared browser workflow with `NUANCE_ALIAS_TOOL=radii NUANCE_BASE_URL=http://127.0.0.1:5178 NUANCE_PLAYWRIGHT_MODULE=/private/tmp/nuance-welcome-browser/node_modules/playwright/index.mjs node tests/spacing-browser.mjs`. It verifies square corners/reset, independent tool drafts and source selections, per-component quotas, source errors, exact CSS output, combined Sizing/Spacing/Radii snapshots and reopening after source deletion. Artifacts are written to `/private/tmp/nuance-radii-review`.


## Borders schemes

Form → Borders defines `border-size-01`, `border-size-02` and `border-size-03` for control, card and panel widths. Each maps to a Sizing token or a fixed `none` (0px), `1px` or `2px` value. Fixed widths are usable and saveable without a Sizing study. Schemes also choose one line style (solid, dashed or dotted) and a palette color role (subtle border, text or accent). The Form editor previews those roles using the app's neutral colors; Design resolves them from its selected color composition.

Border documents use `setting: "borders"`, generator `sizing-borders-v1`, `values: { widths, style, colorRole }` and empty `resolvedTokens`. Readers validate widths and whitelist style/color roles. Existing Form tables, owner policies and two-slot quotas already support Borders, so no migration is required. Border drafts, reset baselines, editing IDs and preview sizing sources are independent of the other Form tools. Design snapshots border settings and restores them in full previews and saved-card miniatures. Referenced sizing steps must exist in the design's selected Sizing study; the application reports missing steps and prevents saving incomplete combinations.

Run `NUANCE_ALIAS_TOOL=borders NUANCE_BASE_URL=http://127.0.0.1:5178 NUANCE_PLAYWRIGHT_MODULE=/private/tmp/nuance-welcome-browser/node_modules/playwright/index.mjs node tests/spacing-browser.mjs` to check fixed-width schemes without Sizing, line styles, token widths, missing steps, independent quotas, persistence, palette roles, both templates and combined saved snapshots after source deletion. Artifacts are written to `/private/tmp/nuance-borders-review`.


## Button token fields

New button families start with token references from the selected Size & Space system. Padding and gaps keep semantic spacing references; each metric offers token choices followed by Override, which opens a whole-pixel input (0–4096px, or at least 1px for labels). The adjacent reset action returns that field to a token. Overrides are independent per size and metric, so one pixel value does not detach the remaining fields from spacing. Existing pixel-based families retain their values.

New button documents use `buttons-v2`; readers still accept `buttons-v1` and its family-wide spacing link. Editing a legacy linked field expands it into equivalent independent spacing references. Saved designs snapshot those references and resolve them against their own saved Size & Space document. No SQL change is required. `tests/button-tokens-browser.mjs` verifies the token menus, input validation, focus, independent overrides, size/source changes and saved snapshots.
