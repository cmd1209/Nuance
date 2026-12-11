# Design studio foundation

Design resolves saved ingredients into a shared style system. Palette creation remains in Color; reusable geometry and interaction behavior remain in Form. Semantic color assignments belong to the design document, referencing its palette and spectrum. Components never store their own HEX copies.

## Shared resolution

`domain/designSystem.ts` owns `resolveDesignSystem`, which combines the selected palette and semantic mappings, Size & Space, Buttons, Radii, Borders and States. It returns resolved canvas colors, spacing, edges, corners, button dimensions and per-variant state colors. The canvas, Form button sample, saved thumbnails and contextual inspector use this resolver. `StudyButton` only renders resolved styles and interaction/inspection behavior.

Primary actions use Accent / Text on accent and the primary Hover / Pressed roles. Secondary actions default to Surface / Text and can override Secondary fill / Secondary text / Secondary hover / Secondary pressed. Outline, ghost and link share an optional Action text role, defaulting to page Text; changing it does not recolor the page text. Their states derive from their own container and action text colors. Focus uses the shared focus role. Explicit low-contrast mappings remain possible and receive contrast feedback; warnings do not silently replace chosen colors.

## Contextual inspection

With a saved Buttons family selected, Inspect buttons is enabled by default. Clicking or keyboard-activating a preview button opens its shared variant inspector in the ingredient column. Every instance of that variant shares its semantic roles. Variant and per-instance canvas overrides are not introduced by inspection.

The inspector exposes palette assignments, resolved token dimensions and source choosers. Size and state are shared preview controls and remain transient. Color changes stay local until Apply. Cancel discards them; saving the design is disabled while inspector colors remain unapplied. Closing inspection returns keyboard focus to a visible preview target. Disabled and loading appearances remain selectable in Inspect mode; turning inspection off restores real native button states.

Mobile keeps the two workspace panels: selecting a preview button opens Inspect, and returning to ingredients restores Preview and focus. Desktop retains the adjacent inspector and canvas. The role picker uses the same visual spectrum controls as Design's Color chooser.

## Persistence and compatibility

Action color roles extend the optional `colorSettings.roles` JSON object. Existing default primary and secondary colors remain unchanged. Primary Hover and Pressed mappings now apply to primary actions; secondary actions have independent roles. No SQL migration is required. Saved designs snapshot their palette, mappings and source studies; thumbnails use the same resolver and remain noninteractive.

The first contextual target is Buttons. Text, surfaces and containers can add inspectors against the same resolution boundary without introducing parallel style calculations.

## Validation

`tests/design-inspector-browser.mjs` uses synthetic account data and intercepted external requests. It covers click/keyboard selection, staged mappings, variant-specific states, source selection, sizes, disabled/loading appearances, mobile panel transitions, focus restoration and source-independent saved snapshots. Unit tests verify semantic-role isolation, legacy defaults, immutable inputs and shared thumbnail output. Existing color and token-button browser workflows cover regression behavior.

## Workspace controls

The Landing page / Dashboard switch sits in the section heading, aligned with the preview column on desktop. It stays available above both mobile workspace panels. Preview state, button size, inspection and design actions sit below the ingredient grid, separated by a subtle rule. On mobile these controls belong to Choose (or Inspect); Preview displays the canvas. Inspector-specific size and state controls replace the general selectors while a button is being inspected.
