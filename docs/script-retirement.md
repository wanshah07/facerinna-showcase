# Retiring the old Google Apps Scripts

Two scripts are still deployed: the reports script (`tools/vault-access.gs`) and the booth script
(`tools/booth-admin.gs`). Three of their jobs can run as Supabase functions instead (`fx-mail`, `fx-mmc-check`,
`fx-reader`), and a fourth function, `fx-vault-access`, took over the requests to read the test reports.
Which one answers a job is the admin setting `jobs.routes` (Admin > Scripts > Server functions). This note says,
action by action, what still calls a script, what a function now covers, and when a script action may go.

Nothing is switched off by this note. Admin > Scripts shows a read-only "Retirement checklist" for the three jobs.

State when this was written (20 Dec 2026): `mail` = functions, `mmc` = functions, `reader` = scripts.

## How the callers were found

Every tracked `.html`, `.js`, `.ts`, `.tsx` and `.mjs` file outside `tools/*.test.mjs`, the build output and the
synced folder `facerinna-test-reports-claims/` was searched for the action name (`app/src`, `app/home`, the pages
at the repository root, `fx-*.js`, `tools/`). The synced reports pages still call the reports script, but the
publish step replaces every page in that folder with a redirect to `/portal/#/reports`
(`tools/reports-moved.mjs`, checked by `tools/reports-moved.test.mjs`), so they are not callers of the site as it
is served. A search of the repository cannot see a bookmarked file, a printed QR code for an old address or the
owner's own sheet triggers: those are named in the last column where they matter.

## The reports script (`tools/vault-access.gs`)

| Action | Still called by | Replaced by | Safe to delete when |
|---|---|---|---|
| `request` | nothing. Only the retired page did. | `fx-vault-access` `request` | **Removed** in 2026-12-20b. |
| `status` | nothing. Only the retired page did. | `fx-vault-access` `status` | **Removed** in 2026-12-20b. |
| `data` | the portal: Test reports (`pages/Reports.tsx`), Edit reports (`admin/ReportsEdit.tsx`), Products (`pages/Products.tsx`), with a session from `portal` | nothing: it serves the report rows from the workbook | The report rows live in the database. Not planned. |
| `portal` | the portal, to open that session (`lib/vault.ts`) | nothing | Same as `data`. |
| `edit` | Edit reports (`admin/ReportsEdit.tsx`) | nothing | Same as `data`. |
| `code`, `redeem` | nothing in the portal or the main page. The booth script has its own `code` and `redeem` for the guide. | the portal sign-in (`portal`), not a function | When no device still holds a token minted through them, and the owner has no approved row in the "Vault requests" tab that still matters. Not removed: no function covers them, so this change does not prove them dead. |
| `products` | Products (`lib/products.ts`) | nothing | The MYRA product list is read by a function. Not planned. |
| `sync.enable`, `sync.off`, `sync.now`, `sync.status` | Products and Admin > Scripts (`lib/products.ts`) | nothing | The daily MYRA update is moved to a function. Not planned. |
| `ai.config`, `ai.read` | Test reports > Edit > AI settings and the report reader (`admin/ReportAI.tsx`, through `jobPost('reader')`). **Live route: scripts.** | `fx-reader` | The reader route has been `functions` for a week, the AI settings were entered again (address and model kept in the portal, key as the function secret `AI_API_KEY`), and the route switch no longer offers "Script" for this job. |
| `mmc.check` | Check with MMC beside a doctor (`admin/Doctors.tsx`, through `jobPost('mmc')`). Live route: functions. | `fx-mmc-check` | The route has been `functions` for a week with Try answering, and the route switch no longer offers "Script" for this job. |
| `ping` | Admin > Scripts, to read the version (`lib/scripts.ts`) | nothing | The script is retired. |
| (not an action) the Approve / Decline page opened from a notice already in the owner's mailbox (`doGet`), the edit trigger and the 5-minute timer that mail an approved row | the owner's mailbox and the sheet | `fx-vault-access` (decided under Members > Access requests) | The "Vault requests" tab holds no pending row and the owner has no notice mail left to act on. |

## The booth script (`tools/booth-admin.gs`)

| Action | Still called by | Replaced by | Safe to delete when |
|---|---|---|---|
| `study.stop` | My tickets (`pages/MyTickets.tsx`, through `jobPost('mail')`). Live route: functions. | `fx-mail` `study.stop` | The route has been `functions` for a week and the route switch no longer offers "Script" for mail. |
| `study.remind` | Visit reminders (`lib/reminders.ts`, through `jobPost('mail')`) | `fx-mail` `study.remind` | Same. |
| `news.send` | News (`admin/News.tsx`, through `jobPost('mail')`) | `fx-mail` `news.send` | Same. |
| `ping` | Admin > Scripts | nothing | The script is retired. |
| `config` | the main page and every booth page and game (`app/src/home/booth.ts`, `fx-games.js`, `fx-gift.js`, `facy-run.html`, `tournament.html`, `privacy.html`) | nothing | Booth settings move to the database. Not planned. |
| `unlock` | the main page's passcode doors (`app/src/home/booth.ts`) | nothing | Same. |
| `portal`, `whoami`, `logout`, `exchange` | the booth admin page (`admin.html`); `whoami` also the main page and `scan.html` | nothing | Same. |
| `login` | nothing found. `admin.html` now sends people to the portal to sign in. | the portal sign-in | After the owner confirms no one signs in to `admin.html` by an e-mailed link, and no link already mailed (`exchange`) is still wanted. Not removed: no function covers it. |
| `code`, `redeem` | the booth guide sign-in (`app/src/home/guide.ts`) | nothing | The guide moves to the portal sign-in. Not planned. |
| `gift.claim`, `gift.spin`, `gift.wheel` | games and the gift desk (`fx-gift.js`, `facy-run.html`, `lucky-wheel.html`) | nothing | Gifts move to the database. Not planned. |
| `doc.get`, `doc.sign` | the signing page (`sign.html`) | nothing | Signing moves to the database. Not planned. |
| `admin.get`, `admin.settings`, `admin.section.set`, `admin.media.*`, `admin.doc.*` (save, delete, button, order, file, signed.delete), `admin.stock.*`, `admin.claims.reset`, `admin.visitors`, `admin.visitors.csv` | the booth admin page (`admin.html`) | nothing | The booth admin moves into the portal. Not planned. |
| `admin.guide` | the booth guide (`app/src/home/guide.ts`) | nothing | Same as the guide. |
| `admin.gift.redeem` | the gift desk pages (`redeem.html`, `scan.html`) | nothing | Same as gifts. |
| `admin.segment.save`, `admin.segment.delete`, `admin.segment.order`, `admin.team.save`, `admin.team.remove`, `admin.doc.signed` | nothing found in the repository (only `tools/booth-admin*.test.mjs`) | nothing (people are managed under Members in the portal) | The owner confirms the extra segments and the People tab are no longer used. Not removed: no function covers them, so this change does not prove them dead. |

## What this change removed, and why only that

Removed from `tools/vault-access.gs` (version 2026-12-20b): the actions `request` and `status`, and the code that
only they used (the notice mail with its Approve and Decline buttons, the guard that kept a typed `=...` from
becoming a formula in the sheet, the status check). They meet all three conditions: nothing calls them, a function
(`fx-vault-access`) already answers the same bodies and files the requests in the database, and no route switch
can send them back to the script. The script's own "Vault requests" rows, the Approve page, `code` and `redeem`
are untouched.

Kept on purpose:

* every action a route still reaches (`ai.*` while the reader is on scripts, `mmc.check`, `study.stop`,
  `study.remind`, `news.send`: an admin can still choose "Script" for any job), and the route switch itself;
* every action nothing in the repository calls but no function covers either (`login`, `admin.segment.*`,
  `admin.team.*`, `admin.doc.signed`, vault `code` / `redeem`): the function that would replace them does not
  exist, so they are listed above as candidates for the owner, not removed.

One gap to know about: the portal has no form of its own for a visitor to ask to read the reports. `request` is
ready on `fx-vault-access`, but nothing posts to it. Before this change a request could not arrive at the script
either (the page that sent it is a redirect now), so no behaviour is lost.

## Order for switching the scripts off

1. Admin > Scripts: each function shows "answers" when Try is pressed, and the checklist shows the three jobs on
   functions. For the reader this means entering the AI address and model once more and setting `AI_API_KEY`.
2. Leave it a week. Watch the Inbox and the mail the functions send.
3. Only then remove, in one change per script, the actions in the "Safe to delete when" column, and remove "Script"
   from that job's route choices in `app/src/lib/jobs.ts` and the Scripts page in the same change. Bump
   `SCRIPT_VERSION` in the `.gs` file and `app/src/lib/scripts.ts` together.
4. Last of all, take the script's web-app deployment down in Apps Script (Deploy > Manage deployments). Keep the
   project and its sheet.

## Should the default for `jobs.routes` in a new setup be `functions`?

Recommendation: **not yet for all three, and not by a migration now.**

* The default exists in two places: the client fallback `DEFAULT` in `app/src/lib/jobs.ts` (used when the setting
  cannot be read) and the row seeded by `0044_fx_server_functions.sql` (all `scripts`, `on conflict do nothing`, so
  a change to it would not touch the live row).
* `mail` and `mmc` are live on functions, but a new setup has none of the function secrets (`GMAIL_USER`,
  `GMAIL_APP_PASSWORD`, the deploys themselves). A default of `functions` would send its first reminder or MMC check
  into a function that is not deployed, where `scripts` at least stays as it has always behaved. The fallback also
  runs when the database cannot be read; falling back to a function that may not answer is the worse failure.
* `reader` is `scripts` live, and its function needs the AI address and model re-entered and the key set as a
  secret, so it must stay `scripts` until that is done.

So: keep `DEFAULT` and the seeded row on `scripts` today. After the owner has run all three on functions for a
week (the checklist's rule), change both to `functions` in one change together with removing the "Script" choice,
and let a new migration seed `functions` for new databases only (the existing row is changed by an admin save, never
by a migration). Until then, a new setup switches each
job over on the Scripts page after deploying its function, as `app/supabase/functions/README.md` describes.
