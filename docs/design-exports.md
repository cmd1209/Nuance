# Design exports

Use the download icon beside Save, below the component grid in Design. On narrow screens, open the Choose tab. Export is available for a complete design, including an unsaved design, without consuming a saved slot. Apply pending inspector color changes before exporting.

The dialog contains a filename and a format choice. Changing the export name does not rename or save the design. Downloads are generated locally; no account or database writes occur.

| Format | Output | Purpose |
| --- | --- | --- |
| CSS | ZIP with `system.css`, `tokens.css`, `fonts.css`, optional `buttons.css`, and `README.md` | Framework independent custom properties and selected button styles |
| Tailwind v4 | ZIP with `tailwind.css` and the same companion files | Theme adapter for a consumer using Tailwind v4 |
| Tokens JSON | DTCG 2025.10 typed token document | Portable tokens preserving semantic and sizing references |
| Nuance JSON | Versioned Design document | Full snapshot of sources, curves, selections, mappings and overrides |

Nuance JSON round-trips the existing document reader. An import interface is not part of this release. These exports describe the system, rather than producing landing-page or dashboard HTML.

## Shared values

`export/designModel.ts` validates a cloned Design document and uses the same `resolveDesignSystem` function as the preview. Each adapter consumes that model. Export validates that aliases resolve to an existing token of the same type and match the resolved value; cycles and drift fail before download.

The model includes the original palette and its extended spectrum, semantic color mappings, size tokens, spacing aliases, radii, borders, interaction values and typography. A selected Buttons family adds every saved size and all five variants, with hover, pressed, focus, disabled and loading styles. Fixed pixel overrides remain fixed. Legacy sizing and spacing snapshots remain supported.

Unassigned typography sizes, line heights and tracking are omitted: responsive template defaults are not promoted to system tokens. No Buttons family means no generated button classes. The font family and weight remain available in either case.

CSS uses the `--nuance-` prefix; optional wrapper/heading classes avoid global body or heading resets. Tailwind uses `@theme inline` and namespaced utilities such as `bg-nuance-accent`, `p-nuance-size-1` and `font-nuance-body`. This adapter does not change Nuance's own Tailwind version.

Font binaries are not bundled. The packages declare selected fonts using versioned upstream WOFF2 URLs and include license/notice links. Consumers can self-host those assets and retain the font notices. Button loading markup and activation behavior are described in the generated README.

## Validation

`npm test` includes export model, alias/type/value integrity, DTCG serialization, old documents, fixed overrides, filenames and deterministic ZIP checks.

`tests/design-exports-browser.mjs` uses synthetic account data and intercepts external requests. It exercises all four downloads, archive CRC verification and extraction, standalone CSS rendering, focus restoration, mobile layout and zero account writes. It also compiles the actual downloaded Tailwind entry with an independently installed Tailwind v4 compiler. Set `NUANCE_PLAYWRIGHT_MODULE`, `NUANCE_BASE_URL`, `NUANCE_CHROME` and `NUANCE_TAILWIND_ROOT` as needed. The Tailwind root must contain an installation of `@tailwindcss/node@4`; it is intentionally separate from the app dependencies.

Format references: [DTCG 2025.10](https://www.designtokens.org/tr/2025.10/format/) and [Tailwind theme variables](https://tailwindcss.com/docs/theme).
