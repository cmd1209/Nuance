# Nuance accounts

Email-and-password authentication, account names, private avatars, and explicit composition saving use Supabase. Browsing and editing work without an account. PNG download is deprecated and its control remains hidden. The header Log in button opens one native dialog with Log in and Create an account modes. Once signed in, a circular avatar or uppercase email initial opens a compact, viewport-constrained account panel. The existing email-based password recovery remains available. Saved compositions are available in the main Color Saved view.

## Connect the existing project

1. Inspect the existing project's schema before applying `supabase/migrations/202611020001_accounts.sql`. It adds `public.profiles` and `public.compositions`; if those names already exist, reconcile the schema first. The migration is transactional and does not drop or replace existing tables.
2. Apply the migrations in order: `202611020001_accounts.sql`, `202611030001_composition_limit_and_delete.sql`, then `202611090001_eight_saved_compositions.sql`, followed by `202611090002_typeface_favorites.sql` for private font favorites and `202611100001_typeface_specimen_settings.sql` for saved weight and alphabet mode. On a project already using the four-save limit, apply only the new **eight-save migration**. It raises the protected counter constraint and atomic quota trigger to eight without changing saved documents, IDs, profile names, ownership policies or counts. Updates at capacity remain allowed. The original four-save migration retains its original safety check for excess pre-migration saves; it is not rewritten. The new limit must be applied to the connected Supabase database as well as the application code.
3. Create `.env.local`, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the project's Connect/API settings, and restart Vite. Use the browser-safe publishable key. Never put a secret or service-role key in a `VITE_` variable. Local environment files are ignored by Git.
4. Enable Email authentication and new-user registration. Keep email confirmation enabled. In Authentication → Email Templates, use `supabase/templates/confirmation.html` for **Confirm signup** and `supabase/templates/recovery.html` for **Reset password**. These templates use confirmation links, replacing the earlier code-only template. Both must contain a link to `{{ .ConfirmationURL }}`:

   ```html
   <p><a href="{{ .ConfirmationURL }}">Continue to Nuance</a></p>
   ```

5. In Authentication → URL Configuration, set the Site URL to the actual app origin. Allow the app's callback URLs for both `?account=confirm` and `?account=recovery`, including your local development origin. For a root deployment at port 5173 these are `http://localhost:5173/?account=confirm` and `http://localhost:5173/?account=recovery`. Use the actual hostname, port, and path for your setup. Add the matching HTTPS production URLs before deploying. The app deliberately excludes unrelated query parameters and URL fragments from redirect targets. See [password-based auth](https://supabase.com/docs/guides/auth/passwords).
6. The app requires at least 12 characters for newly created/reset passwords. Only password recovery asks for matching confirmation. Set the project's password minimum to 12 as well so server-side enforcement matches the UI. Existing users can still sign in with their existing passwords. Supabase enforces any additional configured password rules; see [password security](https://supabase.com/docs/guides/auth/password-security).
7. Configure an email sender/SMTP suitable for your users. Supabase's default sender has delivery restrictions; see [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).

The app stays usable when environment configuration is absent. It explains that sign-in is being set up instead of simulating an authenticated session.

## Behavior and data

- Returning users sign in with email and password. New users supply a required first name, optional last name, email, and password. Blank and whitespace-only first names are rejected before signup. Mode changes retain names and email while clearing passwords and feedback. Fields and the mode switch are disabled during requests. If the project requires email confirmation, the app shows a confirmation notice and a resend action instead of assuming an authenticated session. Confirmation links automatically open the account dialog on return.
- Forgot password sends a reset link and displays a generic acknowledgement that does not reveal whether the email has an account. A valid Supabase `PASSWORD_RECOVERY` event opens the new-password form. Password mismatch, weak-password, and expired/invalid-link errors are handled without reporting success. The reset form can be restored after a refresh within the same tab; a session-only owner marker contains no password or authentication token and is cleared on completion, dismissal, sign-out, or account change.
- Passwords are passed directly to Supabase Auth. They are never stored in composition documents, profile rows, application logs, or custom browser storage. Password fields support password managers and accessible show/hide controls. See [Supabase password reset](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail).
- Existing accounts created through the earlier email-code flow use Forgot password, or Reset password in their profile, to establish a password for the same account. Saved composition ownership is unchanged. Resend/reset requests have a 60-second UI cooldown in addition to server-side limits.
- Auth sessions persist through the Supabase browser client. Profiles contain the user's ID, display name, update timestamp, and a database-managed saved-composition counter. Clients cannot insert or update the counter. A missing profile row is initialized after authentication, using the sign-up display name. Existing profile names are preserved as a fallback first-name field until the user explicitly saves names. Names are stored in auth user metadata (`first_name`, `last_name`); saving names does not require a new profile table or rewrite existing profile rows. Email remains managed by Supabase Auth and is shown in the account panel.
- Colors allows eight saved compositions, shared across all palette sources. Types has its own eight-item saved-typeface library, backed by private `typeface_favorites` rows and a separate atomic quota counter. Font pairing and advanced typography editing are not implemented yet. Form has a configured four-item allowance for future implementation, combining spacing and details. Design combines saved Color, Type, and Form ingredients. Profile controls remain global, and closing the dialog restores focus to its trigger.
- “Save to account” explicitly stores the current editable document. Repeated saves update the same document ID. Opening a saved composition preserves that ID. PNG download remains hidden.
- A ninth new composition is blocked in the UI and database; updating one of the eight existing saves remains allowed. Deleting a composition removes the saved copy, frees a slot, updates the library, and restores keyboard focus to the next delete control or the empty panel. It does not modify the historical palette collection. Failed deletes leave the card available for retry.
- Saved JSON is validated through the existing serialization boundary before saving and after loading. Layout, proportions, colors, provenance, and stable IDs are preserved.
- Row-level security restricts both tables to the authenticated owner. Anonymous roles receive no table privileges. No service-role client is used in the application.
- Sign-out/account changes clear in-memory editor drafts and private library state. Guest work is retained when signing in so it can be saved. Unsaved changes remain local to the current page session.
- Profile and library loads are guarded against responses from a previous account. Failed requests show retryable errors; failed saves do not report success.

## Account panel and avatar storage

Apply `supabase/migrations/202611190001_private_avatars.sql` once to the connected project to enable avatar uploads. It creates a private `avatars` bucket with a 2 MB maximum and JPEG/PNG/WebP MIME restrictions. Storage policies allow authenticated reads, inserts, replacements and deletes only at the exact `<auth.uid()>/avatar` path. Existing accounts, profiles and saved documents are unchanged. Do not make this bucket public. No service-role key is used.

The account overview shows the avatar, name, email and **Edit picture**, followed by a **Security** row with a diagonal arrow and a bottom **Log out** action. The pencil opens name fields (first name required, last name optional); **Edit picture** reveals upload/remove controls; **Security** reveals the existing email password-reset action. Names save only with **Save name**. Avatar selection validates size, MIME type and image decoding before uploading, then saves immediately. Failed replacements and removals preserve the previous image. Authenticated downloads restore avatars after login or refresh; loading failures provide **Retry avatar**. Removal restores the email initial. Blob URLs are revoked when replaced or unmounted and results are scoped to the current owner.

During session restoration the header announces **Restoring your session...** and does not show an active login control. With no ongoing guest workspace, accounts with saved color compositions open Color Saved; empty accounts open Color Explore to choose their first palette. Signing in during creative work preserves that workspace. Logout returns to the login card and clears editor drafts and account libraries, including when another tab signs out.

## Validation

`npm test` runs the editor/document tests and tests the account, color-quota and typeface-favorite migrations in a local PostgreSQL runtime (PGlite, development-only). The database tests exercise owner upserts, cross-account read/write/delete denial, owner-transfer denial, anonymous denial, document/profile constraints, ninth-save rejection, updates at capacity, slot reuse after deletion, counter tampering prevention, per-user quotas, and preservation of excess pre-migration data. They do not connect to a remote project or send email.

Local Chrome checks with mocked Supabase responses cover sign-up/confirmation notices, password mismatch and show/hide, invalid-login retry, guest-draft preservation, save/library access, recovery callbacks, recovery-form restoration after refresh, password updates, sign-in with the new password, expired-link rejection/retry, and confirmation callbacks on desktop/mobile. These checks do not send real emails or change the remote project's Auth configuration.

Library checks additionally cover profile-only account controls, the universal Color library, eight-save limit, updating at capacity, deletion failure/retry, replacement after deleting a save, delete-to-empty state, keyboard focus restoration, and mobile layout.

After configuring the real project, verify confirmation and reset email delivery, password sign-in, refresh/session restoration, profile updates, save/reopen/edit/resave, and account isolation. Live email delivery and redirect allowlists still require verification against the project's settings.

## Enable saved typefaces

If the existing account and eight-color migrations are already installed, run `supabase/migrations/202611090002_typeface_favorites.sql`, then `supabase/migrations/202611100001_typeface_specimen_settings.sql` in the Supabase SQL Editor. If favorites are already enabled, run only the specimen-settings migration. It adds owner-only font favorites and an independent eight-font limit without changing color saves. Run it once, then refresh the app. The application code alone cannot create the remote table. See [Types discovery and favorites](types-discovery.md) for data references, loading and account-isolation behavior.


### Account journey verification (2026-11-19)

`tests/avatar-database.test.mjs` runs the avatar policies in local PostgreSQL with two identities and an anonymous role. It checks exact-path ownership for reads, inserts, updates, deletes and attempted owner transfers, plus bucket privacy and configured file restrictions. The Storage service itself enforces the configured MIME/size limits; local PostgreSQL does not simulate that service.

`tests/account-browser.mjs` uses isolated headless Chrome with all Supabase requests mocked. Run after starting Vite with Supabase browser configuration:

```sh
NUANCE_PLAYWRIGHT_MODULE=/private/tmp/nuance-account-browser/node_modules/playwright/index.mjs node tests/account-browser.mjs
```

This covers mode retention and password clearing, confirmation notices and callback targets, request disabling, optional and legacy names, save failures, invalid avatar rejection before network requests, automatic upload/replacement/removal, failure preservation, refresh restoration, loading retry, first-use/returning destinations, narrow screens, logout errors, two-account isolation, cross-tab sign-out and Escape/focus return. Artifacts are written to `/private/tmp/nuance-account-review`. It does not verify live email delivery, remote URL configuration or an applied remote storage migration.

## Form study slots

Apply `202611230001_form_studies.sql`, then `202612030001_form_study_two_slots.sql` for the two-save limit per Form component. The follow-up migration changes only the insert quota trigger. Existing third saves remain available to edit, replace or delete; it does not delete records or alter ownership rules. The client also blocks a new save at two records. Deploy the follow-up migration with this client change to enforce the same limit for concurrent requests.
