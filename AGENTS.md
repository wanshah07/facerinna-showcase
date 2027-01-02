# FACERINNA Showcase — project rules

Booth dashboard for the Persatuan Dermatologi Malaysia AGM. Live at
https://my.facerinna.com/ (GitHub Pages, `main` → deploy).

## Shape of the repo

Static HTML + vanilla JS. No build step, no bundler, no framework — a page you
can open is a page that ships.

The one exception is the **portal** (`/portal/`: sign-in, case studies, the member admin). Its source
is `app/` (Vite + React + TypeScript + Tailwind, Supabase for accounts and data); the Pages workflow
builds it into `portal/`, which is not committed. Its database rules live in
`app/supabase/migrations/` and every table, function and policy there is prefixed `fx_`. Patient data
is only ever in that database: never in this repository, a test, a screenshot or a commit message.

The **main page is built too, and `index.html` is not in the repository.** Its markup is
`app/home/page.html`, its styles are `app/src/home/home.css` (the four old inline blocks, in order, plus
Tailwind utilities under the prefix `tw-`), and its scripts are `app/src/home/*.ts`, one file per old
inline script, bundled into a single classic script so nothing runs earlier or later than it did.
`cd app && npm run build` writes `index.html` as one file with the built stylesheet and script inside it,
the way the page has always shipped; the Pages workflow does this on every deploy. Two parts that nothing
on first screen needs are the exception: the React islands (`islands.tsx`, with React and GSAP) and the
gallery's embedded covers (`gallery-covers.ts`) are built into `home-js/` beside the page (not in the
repository either), named by a hash of their contents, loaded by `src/home/chunks.ts` with a plain
`<script>` (so the page still works opened as a file), and kept offline by `sw.js`, which reads their names
out of the page. A new one goes in `LAZY` in `app/vite.home.config.ts` and must import nothing the page's
own script also imports. **To change the main
page, edit `app/home` and `app/src/home` and build. The tests in `tools/` that open the main page need
that build first.** The page this replaced is `app/home/legacy-index.html`. The move changed no
behaviour; `app/src/home/css/2-page.css` records the one place (MOVE NOTE) where the old stylesheet
had a stray brace that was silently cancelling a rule. Every page is self-contained: CSS and JS inline in
the `.html`, shared behaviour in small `fx-*.js` files that the pages include.

- `index.html` — the booth page: games wheel (`#gameRing`), publications, talks. Built from `app/home` and
  `app/src/home` (see below); not in the repository
- `admin.html` — booth admin (game toggles, gift targets, rankings). Talks to the
  Apps Script project; the game list is duplicated here on purpose (see below)
- `fx-gift.js` — gift desk client (`settings()`, `needFor()`, redeem panel)
- `fx-rank.js` — booth ranking + the name gate that covers the page until a
  visitor enters a name
- `fx-games.js` — turns a game off when the admin has switched it off
- `fx-ui-polish.js` / `fx-ui-polish.css` — Lenis, Motion, Lucide, `:focus-visible`
- `sw.js` — offline shell for the hall wifi; every page must be in its list
- `tools/*.test.mjs` — 50 Playwright checks
- `tools/qr-test.py` — decodes every embedded QR with zbar AND OpenCV

**The pages a search leads to** are built too and not in the repository: one a product (`/products/<name>/`), the list (`/products/`) and
the questions (`/questions/`), the same in Bahasa Malaysia (`/ms/`) and Chinese (`/zh/`), and `sitemap.xml`. `app/catalogue.ts` holds what is
written for them (who a product is for, one sentence, the questions); the results and ingredients come from `CLIN` and `INCI` in
`src/home/main.ts`; `app/seo-pages.plugin.ts` writes them. A new product needs an entry in all three, or the build stops. A product added or
taken off in the portal does not change these pages: change the catalogue. Their words follow the cosmetic claims rules and
`tools/steady.test.mjs` checks them in all three languages (no treat, heal, cure, safe; the sunscreen warning on every sunscreen).
Game pages say `noindex`; papers for healthcare professionals are named in `robots.txt`.

**The test reports and claims are read only inside the portal** (`app/src/pages/Reports.tsx`, rows from the
reports script at run time, never in a build). The folder `facerinna-test-reports-claims/` is still synced
here from another repository and is never edited here, but it is not what is published: the Pages workflow
runs `tools/reports-moved.mjs`, which replaces every page under it, in the published tree, with a small page
that sends the visitor to `/portal/#/reports`. Do not link to the old address and do not put it back in
`sw.js`; `tools/reports-moved.test.mjs` checks both. The page's comparison chart counts the rows the script
answers; its parameter glossary (`app/src/lib/reportGlossary.ts`) is general reference, never a result; both
load only when opened.

**The two benchmark pages are for FACERINNA staff and admins only: not doctors, not members, not the public.**
They are not on the public site and not in this repository. Each is one row of `fx_private_pages`
(`app/supabase/migrations/0040_fx_private_pages.sql`: active staff and admins read, only an admin writes, a
visitor is refused), and the reports page shows it in its Benchmark tab (`app/src/pages/ReportsBenchmark.tsx`),
which is drawn only for staff and admins, inside a frame with `sandbox="allow-scripts"` and never
`allow-same-origin`, so the stored page cannot reach the portal's sign-in. An admin uploads or replaces a page
from that tab. Never commit either page, never put one in `sw.js`, a build or a test, and never open one in a
tab of its own from the portal. Their old addresses (`facerinna-efficacy-benchmark/`,
`facerinna-benchmark-anon/`) hold only a small notice, written by `staffPage()` in `tools/reports-moved.mjs`.
The publisher in the other repository used to copy the real pages into those two folders ("Refresh the moved
pages" commits): if it ever does again, the same publish step turns them back into the notice in the published
tree and `tools/reports-moved.test.mjs` fails on the checkout, but the page would be in this public repository's
history again, so the copy must be stopped in the other repository, not worked around here.

**The nightly backup** copies every `fx_` table and every stored file to the owner's Google Drive. `tools/backup.gs` is an
Apps Script project of its own (daily trigger, one dated folder a night, 30 nights kept plus a first-of-month for 12 months, mail
only on failure); it reads through the Edge Function `app/supabase/functions/fx-backup/`, which holds the service key in its own
environment and checks a key the script keeps in Script Properties. Migration `0045_fx_backup.sql` adds the two listings it
uses and `fx_backup_log`, which the Backups card on Admin > Scripts reads. `tools/restore.md` says how to put a table or file
back. The repository holds only the names of the secrets, never a value, and the log holds counts and dates, never data.
The list of stored files is read a thousand at a time and counted against the API's own total; a file that cannot be copied is named in that night's
`manifest.json` and counted on the card, and does not stop the night (more than ten do); a row taken away meanwhile is not a short table (`count`).
A whole night goes into a NEW, empty project with `tools/restore-all.mjs` (one SQL file: accounts, every row, counted; it refuses a project
with people in it). `tools/restore-rehearsal.mjs` practises that with invented rows on every pull request (the `restore` check): a new table
needs nothing, unless a rule on it wants a value the rehearsal cannot guess; then add it to `FIXED` there.

**Pages that fail.** `components/Guarded.tsx` stands round every page, so one that fails to draw says so in its own place and the menu stays; wrap
an extra the page can do without in `Spare`. What failed is told to `fx_fault()` (migration 0068) by the portal (`lib/faults.ts`) and the main page
(`src/home/faults.ts`): the page with every id taken out, the engine's own words, the place in the program. `lib/fault-words.ts` decides what may be
said and the table checks it again; never send a message an error got from a server or a form. Admin > Scripts lists them (`admin/WatchCards.tsx`),
Home and the daily mail count them.

**Visit reminders** go on the same daily call while an admin has `remind.daily` on (Admin > Scripts, OFF until switched on): `_shared/remind.ts` asks
`fx_remind_claim()` for one at a time, which marks it as sent in the same step. Somebody opening the portal still sends what is due, as before;
both ask `fx__due_reminders()`, so who is due is decided in one place.

**Found and shared.** `app/home/page.html` has the preview of a shared link (`docs/share-card.jpg`, 1200 x 630, under 300 KB) and the facts for
search engines, whose list of products the build reads from `PRODUCTS` in `src/home/main.ts`: no price, rating or claim there. `robots.txt` and
`sitemap.xml` are files at the root. A page that should not be found says `noindex` itself. `fx-visit.js` counts a page view and, as
`/product/<name>`, which product's window is opened; the Visitors tab of `admin.html` lists the two apart. `tools/steady.test.mjs` checks all of this.

**What the portal may run.** The built portal carries a content rule (`RULE` in `app/vite.config.ts`): scripts from its own files and Cloudflare Turnstile only, no inline script. Something new from outside needs its address there. The stored benchmark pages do have inline script, so they are shown through `app/public/frame.html`, an empty page in a sandboxed frame. The portal and `admin.html` show nothing to press inside another site's page. Signed out, only the `pdpa.*` rows of `fx_content` and two `auth.*` switches can be read (migration `0070_fx_public_settings.sql`): a setting a signed-out page needs has to be named there.

**The three web scripts and who is asking.** `tools/vault-access.gs`, `tools/booth-admin.gs` and `tools/case-photos.gs` answer anybody, and each question
to the portal counts against the day's allowance of the Google account they run as. So a sign-in is looked at first (`signInWorthAsking_`: written by our
portal, not run out, not refused a moment ago; forty refusals in ten minutes and only known ones are asked about). The lines are the same in all three and
`tools/signin-check.test.mjs` compares them. The reports script has no sign-in of its own any more. In the booth script whatever a person types goes into its
cell through `textCell_()` (a formula there could read any tab), "Admin sessions" holds a mark of each session and not the session, and a Lucky Wheel spin nobody
collects within 30 minutes puts its unit back (`giftSweep_`); its code still works while the product is in stock.

**The daily mail and the alerts.** Once a day `tools/digest-trigger.gs` (an Apps Script of its own, like the backup one) calls the
`digest` action of `fx-mail` with a key it keeps in Script Properties (function secret `FX_DIGEST_KEY`). If an admin has switched the
daily mail on (Admin > Scripts > Daily mail, `digest.on`, OFF until switched on) and something waits in Admin > Waiting for you, or
three or more mails failed in 24 hours (`fx_job_failures`), or no backup completed in 36 hours (`fx_backup_log`), one plain-text mail,
English then Bahasa Malaysia, goes to the admins: counts only, never a name or a request. `fx_digest_log` holds when and how many;
migration `0047_fx_digest_cleanup.sql` makes the tables, all admin-read only with no browser writes. `.github/workflows/uptime.yml`
fetches the main page and the portal sign-in every 30 minutes and fails (GitHub mails the owner) when either is not 200 or has lost
its marker. `.github/workflows/security.yml` runs `tools/audit-gate.mjs` (npm audit on production dependencies; the accepted ones
are in `tools/audit-accepted.json`, each with a reason and a date) and `tools/a11y-axe.mjs` (axe-core on three pages at two widths;
the known findings are in `tools/a11y-baseline.json`, each a problem to fix, and only a new one fails) weekly and on every pull request.

**Data subject rights (PDPA)** are admin tools, not a participant feature: an admin exports everything about a person, or erases
their case study data or their account, from a ticket (Admin > Case studies), a member (Admin > Members) or a request in Waiting
for you. A participant can only *ask* (Ask for a copy of my data / Ask us to delete my data, on My tickets and Account, in all
three languages). `docs/data-map.md` lists every table and bucket that holds a person's data and what each erase does and keeps;
when a table or bucket that holds personal data is added, add it there and to `fx_export_person` / `fx_erase_person` in the same
change. Retention periods are the owner's decision: nothing deletes on a timer, and the consent and PDPA wordings are not changed
by this code. Migration `0048_fx_data_rights.sql`, the function `app/supabase/functions/fx-erase/`.

**Case study tools** (migration `0053_fx_study_tools.sql`). A study can be archived (`status = 'archived'`: out of every list, card and
reminder, tickets still readable) or, by an admin and only while it has no ticket, removed with `fx_remove_study()`; a browser cannot
delete one. A doctor or assessor may write a grade too (My patients > My grades, migration `0054_fx_doctor_grades.sql`): it is stored
switched off and waits in Admin > Waiting for you, and no study can use it before an admin lists it. An admin's own grades live in `fx_forms`, not in code: read forms with `useForms()` / `allForms()` (`app/src/lib/forms.ts`),
never `INSTRUMENTS` alone, or an own form goes missing. They are study-defined scales and every screen says so: never copy a licensed
questionnaire into one. `fx_studies.focus` and `.join_form` decide the join form (`app/src/lib/joinForm.ts`); a null focus is the form as
it always was. Answers are kept with the words that were asked and never change. A study with rows in `fx_study_clinics` offers only
those clinics. A clinic typed in by a participant is a note for the team and gives no doctor access.

**Safety alerts** (migration `0055_fx_safety.sql`, `app/src/lib/reactions.ts`). A saved form that says there is a reaction opens a row in
`fx_reactions` by itself; "Report a reaction" on a ticket or in a patient's record opens one between visits. The database applies the
same rules as `flag` in `lib/instruments.ts` (`fx__reaction_what`): change one, change the other. Rows are never deleted by an answer
changed later, only marked. Staff follow them up and close them under Case studies > Reactions; a clinic may grade and add a note. The
mail (`fx-mail`, `safety.alert`, words in `_shared/safety-text.ts`) is OFF until an admin switches on `safety.mail`, and holds a ticket
number and a visit: never a name, a symptom or a note. The page never says a mail went, and never states an NPRA deadline. The advice to
stop the product and call 999 stays on the form.

**Parts and choices** (`app/src/index.css`). A part of a ticket, a record or a long form is a `.seg` whose first child is its `h3` or
`legend`; a part of a page is a `.sect` with a `.sect-head`. Ready answers are `.pick` labels in a `.picks` grid, inside an `.ask` fieldset
(or use `Chips`): never a thin line between parts, never pills of different widths. A picture on a card sits in a box of fixed shape with
the image `absolute inset-0`, so a tall picture cannot stretch it. The next visit (`components/NextVisit.tsx`, `lib/visits.ts`) works itself
out from the study's visits and Day 0. A clinic's reactions are counted by `clinicTodo` (`lib/reactions.ts`) in the menu, Home and My patients.
Who comes today, whose forms are behind and who comes next is worked out in `lib/clinicWork.ts`, for both: Home shows today only
(`components/ClinicToDo.tsx`), and its figures open My patients narrowed to those people (`?show=today|forms|soon|reactions`).

**Photographs in Drive** (`tools/case-photos.gs`, migration `0057_fx_photo_folder.sql`): sorted by study, clinic, ticket and name, then day and
date. After an erase the ticket's folder goes to the bin (`erase`, allowed by `fx_photo_gone`). A folder is known by the mark in its description, never by its name, and a photograph is served only from under its own ticket's mark.

**The clinic's day** (migration `0058_fx_clinic_day.sql`, `lib/clinicDay.ts`). A visit falls on the day of its appointment, else on the
day counted from Day 0: ask `visitOn` / `nextVisit(..., times)`, never `visitDate`, for anything a person acts on. Times are always the clock
of Malaysia. A test ticket (`fx_enrolments.is_test`) is left out of every count, list of reactions, mail, digest, reminder, result and CSV:
a new count of tickets must leave it out too. Batches trace a reaction; the page never says that a batch was the cause.

**Study reports** (migration `0059_fx_doctor_reports.sql`, `pages/StudyReport.tsx`, `lib/studyReport.ts`). One report per study and clinic: a
draft anybody of that clinic or the study team may write, then a final version that a doctor or an assessor of that clinic signs and nothing changes. The forms it is
made from are in `lib/reportForms.ts` (the database lists the same keys; `when` there is `fx__form_at` here). Figures, tests and sentences
come from `lib/reportFigures.ts` and `lib/stats.ts`, never from the page: a sentence says "significant" only when the test does, a change for
the worse is named as one, and a measurement left out is named as left out. A person is a volunteer number, and the database refuses a name or a
ticket number in the text. A volunteer who is shown is shown at every visit of the study, uncropped (`people` in the body, checked by the
database again). Signing copies those photographs, eyes already covered, into the private bucket `fx-reports`; the owner decided on 22 Dec 2026
that a signed report keeps its figures and photographs after a withdrawal or an erase. So that nobody is surprised by it, a report of real
participants cannot be signed until `pdpa.keeps_reports` holds the version of the first notice that says so (the owner approves the wording,
then an admin sets it), and only shows people who agreed to that version or a later one. The copy for use outside the study still leaves out
everybody who does not allow it today.
The answers offered beside its fields are in `lib/reportSuggest.ts`: usual wordings, or made from the study's own figures; a statement of fact
(ethics, equipment, design) is never taken by the Tab key (`tab={false}`). A signature drawn on the screen goes in with `fx_report_final`
(migration `0061`), is kept in `signer.sign`, and never in the draft. The logo in the report is `app/src/assets/facerinna-logo.webp`.
A report has two templates (`body.template`, `TEMPLATES`): `clinical` and `lab`; content is written once and only the front and the look differ,
and a signed one may be read in either. Its words are those of a laboratory: "subject", short, no comment on the report itself. Text sizes are in
em from one line in `LOOK`; a chart is drawn at the size it is shown (`columns`, `shares`), and `fitReport` fits the page to the screen.
The report is an English document. Never put a laboratory's logo, a real report's figures or a real reading in the template or a test.

**Dashboards** (`components/ui/dash.tsx`, `admin/StudyDashboard.tsx`, `components/ClinicToDo.tsx`). The team's is the first part of Case studies:
one set of filters for every figure, test tickets only when asked for, reads by the thousand (`every`). The doctor's is five figures and four short
lists. Use the pieces of `dash.tsx` for a new one; one axis to a chart, never two. An improvement there is a running figure, and says so.
The workspace overview (`admin/Overview.tsx`) is laid out the same way and keeps its `data-widget` names: admins switch widgets off by them.
A question answered with a number is a row of circles, always in one line, with its meanings under it (`Rating` in `Assessments.tsx`), never a
drop-down. In a form of several questions an answered one folds into a line (`data-fold`) and the next opens; `fx.forms.all` = 1 shows them all, and the suite runs that way.

**Forms save by themselves** (`Form` in `components/Assessments.tsx`, migration `0063_fx_form_drafts.sql`). There is no Save and no Cancel. Until every
question is answered, what there is goes to `fx_assessment_drafts`: the writer's own, read by nobody else, never counted anywhere. Once complete it goes
to `fx_assessments` three seconds after the last touch (ten while something is being typed), with Done, or when the form or page is left; a trigger takes
the draft away. A changed grade of an assessor waits for its reason. Never write a half-filled form to `fx_assessments`: reports and figures read it.
An answer is written to the device first (`lib/formKeep.ts`, keys `fx.form.<person>.<ticket>.<visit>.<form>`) and taken away the moment the database
has it: without a connection the form says "Not sent yet" and goes by itself later, and a deliberate log out clears it. Say "saved" only when the database
has it. A form that reports a reaction shows `Advice` in its own card and the page stays there: never let a save move the emergency words off the screen
(`bring` in `lib/inView.ts`). A visit whose day has not come can be filled in, after a question; it is never offered as the thing to do now. A grade a colleague
of the clinic saved cannot be changed by a doctor (`fx_assessments_doctor_change`, 0035): the page says whose it is. What a page shows about which forms are in
comes from `useMarks` (`lib/formMarks.ts`), which reads again when a form is saved; a visit is ticked only when every form of it is in.
A list of people is a `DataTable` (`components/ui/table-2.tsx`, TanStack Table 9, pinned). `CaseTracking.tsx` is where one ticket stands, for the clinic and the team; a visit whose
day has passed without all its forms is marked "!", not ticked. The common questions are in `pages/Faq.tsx`, open without an account: like the guides,
an answer changes with the page it describes. On the main page, full screen and the language are the two icons of `.nav-tools` in the header.

**Nothing runs off the side.** A `grid` with no columns named is one column as wide as its box (`index.css`, base layer); a column is written
`minmax(0,1fr)`, not `1fr`; a row of a name and its buttons has `min-w-0` and `flex-wrap`. `spillOf` in `tools/site-editor.test.mjs` looks inside open
windows and boxes, not only at the page: use it for a new screen, with long words, at 320 and 390 pixels, in Bahasa Malaysia. A strip meant to be
swiped says so with `overflow-x-auto`.

**Clinical data sheets** (section `sheets` of the main page editor, `siteSheets` in `home/site.ts`, migration `0062_fx_lab_reports.sql`). `CLIN` and
`INCI` in `home/main.ts` are the page's own; once an admin saves the section and shows it, the saved list replaces both. Every figure comes from a
laboratory's report. Its PDF goes to the private bucket `fx-lab-reports` under a random name; a PDF for visitors is a second upload, on purpose.

**Photographs a clinic takes** (migration `0060_fx_clinic_photos.sql`, `components/ClinicPhotos.tsx`). An approved doctor or assessor adds
pictures of a patient of their clinic, each with a visit, what it was taken with and a view. `fx_uploads.source` is decided by the database from
who is signed in, never sent as a fact. The row belongs to the participant (`user_id`), so it goes with their data; who added or removed it is in
the activity log. The participant sees these and cannot remove them; the clinic cannot remove a participant's. Only photographs of one source,
equipment and view are set side by side: use `photoSetsOf` / `bestOf` (`lib/photoSets.ts`) wherever visits are compared. With a Drive folder, the
script `tools/case-photos.gs` has to be version 2026-12-23 or later.

**What a phone downloads.** A page of the team, an admin or a doctor is `later(() => import(...))` in `App.tsx` (`lib/later.tsx`), and the
Chinese table is fetched only for a reader of Chinese (`main.tsx`). Do not import such a page, `motion` or `gsap` from anything a participant opens.

**Record trail and login protection** (migration `0056_fx_record_trail.sql`). A trigger on `fx_assessments` keeps the values a form had
before a real change in `fx_assessment_history`; send the reason as `change_reason` in the same write. Any page that shows, prints or
downloads a participant's record calls `noteView()` (`app/src/lib/recordTrail.ts`): the log holds only what goes through the portal. With two-step login set up, `fx_is_admin`, `fx_is_staff`,
`fx_can` and `fx_my_clinic` need a session at aal2: build new rules on these four, never on `fx_profiles.role` or `fx_doctors` directly. Since 0064 `fx_can_vault`,
`fx_can_products` and `fx_booth_pass` (what `tools/booth-admin.gs` asks) do too. A script or function outside the database asks one of these with the person's own sign-in, and never reads the profile row.

The review of 23 December 2026 (migration `0064_fx_review_fixes.sql`): a study report is signed with `fx_doctors.published`, the copy an admin verified, never with what the
credentials say at that moment, and nobody unverified signs. A form is dated by the database (`fx_guard_assessment`): `done_on` is the day it was first filled in, and a correction is in the history with its own time.
`pdpa.*` and `consent.*` cannot be deleted. A decision on somebody's words (testimonial, credentials) is sent with the `updated_at` that was on the screen; no row back means they changed it: show the new words, decide nothing.
A name from saved words is never put inside an inline handler: `data-…` and a listener. A public request that writes a row or sends a mail needs its own limit first. New tables and functions start closed to visitors:
the migration that adds one says who may use it.

**A person's own day** (migration `0065_fx_my_day.sql`, `lib/myDay.ts`). `fx_day_notes` and `fx_todos` belong to the one who wrote them: no admin, count or export of somebody else reads them. The dates on the
Calendar (`pages/Calendar.tsx`) and in Tasks for today (`components/Today.tsx`) are read where they are kept, never copied. What waits for a person is gathered by Home into `links`; a line leaves the list by being
done where it leads, never by being ticked. The checklist (`components/GetStarted.tsx`) ticks a step only when the record says so. The tour (`components/PortalTour.tsx`) starts when somebody presses for it, never by
itself, and points at `data-tour` marks and test ids. The reminder (`components/DayReminder.tsx`) comes once a day on a device; red (`tone="alert"`) is only for a reaction that cannot wait. `toast()` / `saidSaved()`
(`lib/toast.tsx`) say what has just happened; something a person must act on also stays where the work is. `ProgressiveFluxLoader` follows a real count or is not used. The password rules are in `lib/password.ts` and
are the ones the log in service checks: change both together. A page that is not in the menu gets a line in `UNDER` (`components/Shell.tsx`), so that the path above it is right.

**Nothing typed is lost, nothing unread looks empty** (the same review). A window (`ui/window.tsx`) and a dialog (`ui/dialog.tsx`) share `components/ui/guard.ts`: it asks before typed work is lost and is one step in the
browser's history. A page with a form calls `useUnsaved(dirty)` from `admin/unsaved.ts`. A list is read whole with `every` / `everyOf` (`lib/every.ts`; the database answers at most 1,000 rows at a time), and a read that
failed is shown with `Unread` (`admin/words.tsx`), never as 0 or as an empty list; `notThere` is only a table that does not exist yet. Withdrawn and declined tickets are in no result, file or chart. A legal text under
Content cannot change without a new version.
`security.idle_minutes` (0 = off) logs idle staff, doctors and admins out (`app/src/components/IdleGuard.tsx`); a new long upload that does
not go through the Supabase client is wrapped in `during()` (`app/src/lib/idle.ts`). A lost phone: Supabase dashboard, Authentication,
Users, the person, "Remove MFA factors".

**The gift journey** (migration `0051_fx_journey.sql`, `app/src/lib/journey.ts`). A study may have a gift at chosen visits, a gift
on completion and a content shooting after it (`fx_studies.journey`, empty until staff tick them). What happened is in
`fx_journey_marks`, which nobody reads or writes directly: `fx_journey_mine / _clinic / _study` answer the steps and
`fx_journey_mark` decides who may mark what. Two rules must hold in any change: a gift depends only on the visit and the ticket's
status, never on an optional permission, a testimonial or a result, and the page says so; a shooting can be recorded only while
the participant's content shooting permission stands under the wording in force.

**Deciding a request away from the desk.** Admin > Waiting for you approves or declines staff, doctor, clinic and study requests, a
doctor's grade and a new ticket on the row (`InboxDecide.tsx`), by the same writes the other pages make. A reaction that needs care at
once (`URGENT`, `lib/reactions.ts`) comes first and is red. The first four can go to an admin's own Telegram chat
(migration `0052_fx_telegram.sql`, function `fx-telegram`, `docs/telegram.md`): `telegram.on` is OFF until an admin switches it on,
because names then pass through a company outside Malaysia. A message holds the kind, a name, an address with only its first letter,
and the clinic: never a phone number, a note, a registration number, a study or anything about health. The bot's token and the webhook
secret are function secrets, named here and never written anywhere. `node tools/telegram.test.mjs` runs it against stand-ins.

**Doctors and assessors are a category, not a role.** `fx_profiles.role` stays `public` for them on purpose, so every rule for
staff, admins and booth crew keeps refusing them; what they are is their row in `fx_doctors`. Never print the stored role to a
person: use `categoryOf()` and `CATEGORY_WORDS` (`app/src/lib/doctor.ts`). An admin sets the category on Members through
`fx_set_category` (migration `0049_fx_doctor_category.sql`). A doctor's menu has no Case studies and no My tickets. The Guide page
shows the reader's own guide only. A required field is marked with a star by CSS from its own `required` attribute
(`index.css`, `.label:has`): never type a star into a label; a field the page checks itself carries `data-required`.

## Private content: in the database, never in this repository

This repository is public, and so is its history. **Private content lives only in the database.** That means:
the benchmark pages, vault report data, workbook ids (Google Sheets or Drive), patient or client data, tokens
and keys, decision keys, claim codes. None of it goes in a file here, a test, a test fixture, a screenshot, a
log kept as an artifact, or a commit message. A test uses made-up people and made-up values that say so
(`test`, `example`, `.invalid`). A script reads its workbook id and its keys from its own Script Properties.

`node tools/private-guard.mjs` runs on every pull request (job `private` in `.github/workflows/verify.yml`) and
fails when: either benchmark folder holds anything but the small moved notice; a tracked file has the name or
the shape of a key (a Supabase service-role key, an `sk-` key, a Google app password, a private key, a GitHub
token, a `.env` or `.pem` file); or a Google Sheets or Drive id appears outside the short list in that script
of places where a public one already is. It prints the file and the line, never what it matched. It is a net,
not the rule: it cannot recognise a patient's name or a claim code, so the rule above is what is followed. If
something private was pushed, taking it out in a later commit does not take it out of the history: say so to
the owner at once, and a key must be replaced where it was issued.

## Phone, tablet, desk and TV

- **Fill the width.** No page of the portal keeps a narrow column with an empty half beside it. Tiles and slots go in `.fill` (they share
  the row, however many there are; `--least` is the narrowest one), cards of different heights in `.flow` columns, a form beside its
  preview. Long lines are kept short by columns, never by leaving a gap.
- **Sizes.** Write text sizes in rem, never `text-[13px]`, and widths, heights and columns too (`w-[9.5rem]`, not `w-[152px]`): the
  root is larger from 1800 px (TV) and again from 2300 and 3400 px, unless the browser is zoomed out, and a box in px would stay small
  around it (the log in card once did). Under
  "Fingers" in `index.css`, what is pressed is at least 44 px high and what is typed in at least 16 px on a phone, a tablet or a touch
  screen (an iPhone zooms the page into anything smaller).
- **A record over the page is a `Window`** (`components/ui/window.tsx`): Esc, the phone's Back and a press outside close it, and it asks
  first when a field touched in it is still there. A control that only changes what is shown carries `data-nosave`; close it with the
  `close` it hands its children, never with the parent's own function.
- **The jump menu** (`components/ui/jump.tsx`) lists the parts that carry `data-jump="Short name"`, in the reader's language. Nothing else to keep in step.
- **A participant's ticket** (`pages/MyTickets.tsx`) is a line of visits from joining to the end of the study: `Assessments` draws it when it is
  given `line`, and the clinic and the team keep the row of visits. Everything else on the ticket is a part behind a button
  (`components/TicketParts.tsx`): it stays mounted while it is closed, and a part that draws nothing has no button. To lead to one from
  elsewhere on the page call `openPart` (`lib/ticketParts.ts`), never scroll to it: it may be closed. "Report a reaction" is never put behind
  a button. In the suite `part(page, 'photos')` opens one.
- **Home** says what waits for the person (`Today`) and, for staff, the team's work in four figures (`admin/HomeWork.tsx`), each leading to the
  Overview with that work picked (`?state=`). Charts and lists belong on the Overview only. What counts as open, late or done is in
  `lib/workFigures.ts`, for both. While "Do this now" is there, Home does not count the same forms again.
- **The main page** has one `<main>` around its sections. The deck lays them out as if they stood in `<body>` (`display:contents`, and
  `:where(main)` in `2-page.css`): add a section inside `<main>`, or it is no slide.
- **Home is a dashboard** (`components/ui/fernly-dashboard.tsx`, from a pasted component): figures, pill bars, a half ring, rows, a dark card. The pieces
  hold no sample data; `admin/HomeWork.tsx` counts the team's work and `components/ClinicToDo.tsx` a clinic's visits, from the same helpers as the
  Overview and My patients. What an admin switches off on the Overview is off on Home. A bar is pressed to open. The greeting is
  `lib/greeting.ts` (Malaysian time); there is no welcome line to edit any more, only the welcome screen under Content.
- **Study cards** (`components/ui/notched-project-card.tsx`): the cover shows the packs a study's own words name (`packsFor`), and none when it names
  none; never a guessed product and never a picture from elsewhere.
- **Every Home ends the same way**: the month (`components/HomeCalendar.tsx`, the same dates as the Calendar page through `useMyDates`), the
  tiles, then the products as a carousel (`components/ProductShelf.tsx`, `ui/3-d-coverflow-carousel.tsx`). The carousel reads the main page's own
  list (`useAllProducts`) and writes nothing about a product itself. A participant's Home has the clinic's layout too (`components/MyStudyDay.tsx`):
  four figures and every visit with its day, all from their own tickets; "to do now" is the count "Do this now" hands up, never a second count.
- **A form line of a visit** (`components/Assessments.tsx`) is one line: name over one truncated line, the result, then the buttons. "Change" is a
  pencil with the word kept for screen readers (`data-testid="form-open"`). Answers of a filled form hang over the page while a mouse rests on the
  line (`form-peek`, never for touch, never opens a form to fill) and are pinned by a press. Bars of `PillBars` open the same way.
- **An empty page says the first step**: `Empty` takes `title`, `icon` and `action` (the round `InteractiveHoverButton`/`Link`); `Note` is the
  pasted alert (`ui/alert-1.tsx`) with a mark per tone. The main action of a page uses the hover button, one per page.
- **The menu of a phone** (`Drawer` in `components/Shell.tsx`) is a dialog: `useHeld` (`ui/window.tsx`) keeps the keyboard in and the page still, `useStep`
  makes it one step of the browser's history, and its links use `replace`, so Back after choosing a page goes to the page before.
- **White in dark mode**: `bg-white` and `bg-white/60` and up become the dark surface; `/10` to `/30` stay a white veil. A chip or button that has to be
  white in both is `bg-[#fff]`, never `bg-white` with a fixed dark text colour. A field's `pattern` must be valid with the `v` flag (escape `/` and `-`).
- **The nightly registry update** (`myraSteady_` in `tools/vault-access.gs`) reads the tab FACERINNA's products are typed in, not the registry's tab of all
  brands, which is rebuilt now and then: half of it looks like products taken out, and twelve were lost that way on 26 Dec 2026. It reads until two readings
  agree, and sends nothing when they never do (`moving`).
- **An update never takes a product out** (`fx__products_apply`, migration `0069_fx_products_kept.sql`): what the registry no longer lists gets
  `fx_items.missing_since`, is said on Home, on Products (`?missing=1`) and in the daily mail, and stays with its report codes until an admin removes it. A
  product filed under its SKU keeps its record when its notification number comes. Do not bring a delete back into that function; it checks itself when applied.
- **"Added" in Activity** is written after a record was added (`fx_log_item_new`), never before: an insert that turns into an update must not count.
- **What could not be read is said** (`Failed` in `components/ui.tsx`): what it was, a plain sentence, "Try again". Never an empty list, a nought or a spinner
  that stays. `message()` (`lib/supabase.ts`) turns the server's own words into ours and keeps only the short code; a sentence from our own functions (`P0001`)
  is shown as it is. A participant's Home says that the study could not be read (`useStudySeen`), and a calendar never says "nothing is planned" on a failed read.
- **Long words**: text a person typed sits in something with `min-w-0 break-words`, also in a flex or grid cell.
- **Testimonials are written in a dialog** (`pages/Testimonials.tsx`, `ui/rating-dialog.tsx`): a joined 1 to 5 scale (`[data-star]`, arrow keys),
  the same fields, agreement and moderation as before. Nothing about the table changed.
- **Google** (`lib/google.ts`, `auth/AuthPages.tsx`): the button is drawn only when Supabase's own public settings say Google is on
  (`GET /auth/v1/settings`), so switching it on there is all it takes and no button leads nowhere. Google gives a name, so `AuthProvider`
  makes the account by itself only for a login the portal's own form started (`user_metadata.app === 'facerinna'`); everybody else gets
  `FinishJoin`, which asks for the phone number, who they are and the three notices, and keeps the agreements with their time first.
- **What nobody was told** (migration `0067_fx_watch.sql`): a night the product list did not come in (`fx_sync_keys.last_ok`, 26 hours; a
  refused update leaves no row, so what is watched is the last good one), and product notifications that end (read from "Notification
  expiry: DD/MM/YYYY"; Home and Products show 180 days, the daily mail counts 90 and is sent on its own only at 90, 60, 30, 14, 7, 1 and 0 days).
- **Newsletter**: an address counts once its owner has pressed Confirm (`/confirm/`, `fx_subscribe_confirm`). The page asks `fx-mail`
  (`news.ask`, nobody signed in); the database decides if a mail is due (`fx_subscribe_claim`: three at most, ten minutes apart, a hundred a day)
  and the answer is the same either way. The page confirms on a press, never on opening: mail scanners open links.
- **Many at once** (`work/BulkEdit.tsx`): only what is on the page counts as selected; what was changed can be put back.
- **People in the search** (`QuickSearch.tsx`): for an admin only, asked of the database as it is typed, never kept on the device.
- **Row rules**: write `(select auth.uid())` and `(select public.fx_can('...'))`, so that it is asked once and not for every row, and one rule for
  one action with "or" in it. The self-test of 0067 checks both.
- **Resetting a password** (`auth/AuthPages.tsx`, `ui/reset-password-form.tsx`, migration `0066_fx_reset_code.sql`): the link always works. The code
  boxes (six, and up to eight for a longer code) show only when `auth.reset_code` is true (Admin > Content, admin only, public yes/no), which an admin switches on after adding
  `{{ .Token }}` to the reset e-mail in Supabase. The code is checked with `verifyOtp(type: 'recovery')`, which leads to the same new-password page.
- **The newsletter in the footer** is a banner (`app/home/page.html` `#subscribe`, `css/2-page.css`, `site.ts` `subscribeForm`): a button (`#subOpen`,
  the editor's "Button" text) opens the e-mail capsule and the consent tick; the envelopes are decoration and are sealed (`.done`) once the address
  is on the list. Ids, the honeypot, the consent rule and `fx_subscribe` are unchanged, and it still fits the TV footer slide.
- **The line of a form opens** (`components/Assessments.tsx`): a filled one shows its answers, one to do opens to be filled in. Its buttons lie above it.
- **Waiting for Google.** The two Apps Scripts need 1.5 to 4.5 seconds to answer, so no page waits for one. The main page starts from the last
  booth settings the browser had, or from the ones it was published with (`tools/booth-seed.mjs`, run by the Pages workflow; only what hides a
  part, never the page lock), and the live answer corrects it. The test reports go through `readRows` and `keptRows` (`lib/vault.ts`): kept for
  the tab, drawn at once, asked again behind the page after five minutes, and gone at log out. `ReportsEdit` always reads the workbook itself.
  Both scripts keep what they read in their own cache and drop it on a save from the portal. A cell typed by hand in a sheet shows within ten
  minutes (reports) or five (booth).
- **One question at a time** (`lib/oneAsk.ts`): the same read asked twice at once goes to the database once. A read done with a POST has to be
  named there. In the suite "on Home nothing is asked of the database twice" holds it.
- **Quick search** (Ctrl+K, `components/QuickSearch.tsx`) is made of the menu (`useItems` in `components/menu.ts`), so a new page is in it by itself.
  Add what a page can start, or a part of a long page, to `useCommands`, behind the same permission as the page. A link that opens a form
  is `?do=...` read by `useAskedTo` (`lib/addressTab.ts`), with `?tab=` beside it where the page has parts. It never searches patients,
  participants or members. Its results are real links, so a page with unsaved changes asks first. The bar over the page is full: whatever is
  added there has to pass the widths in the suite, with five colleagues online.
- **The main page on a phone** (640px and below, never the slides) is `home/phone.ts` and `home/css/5-phone.css`: one row of products with a
  button for each series and the hero products first, the tests as lines that open, the posters in the row of documents, the message form on
  request. `#heroes` and `#publications` are inside `#range` and `#gallery` there; links to them still land. What is drawn on a phone only has
  the class `ph-only`. A wider screen keeps the full page. `tools/phone-page.test.mjs` holds it to six screens: a new section needs its phone shape.
- **Members** opens on the people, one line each; pressing one opens what can be changed. Its other parts are behind `?tab=` (`people`, `clinics`,
  `access`), all of them mounted (`lib/addressTab.ts`, shared with Case studies). In the suite use `openMember` and `openInvite`.
- **Case studies** shows one part at a time (`admin/CaseTabs.tsx`). The address always names it (`?tab=`), so a link and Back both work.
  Every part stays mounted, so a half-filled form is not lost. The suite opens it on "All on one page" (`ALLPARTS`).
  A study is one line until it is pressed (`openStudy` in the suite); archiving and removing it stand behind a line of their own at its end.
- **Do this now** (`components/DoNow.tsx`) names one job of the latest visit that is due and opens it through `/my?do=...`, which is taken
  out of the address once it is used. Stopping and withdrawing are the last part of a ticket.
- **Home screen:** `/portal.webmanifest` belongs to the portal; the main page and the booth keep their own.

## Three languages: English, Bahasa Malaysia, Chinese

A visitor chooses EN, BM or 中文 (Simplified, as Malaysia uses) in the header of the main page or of the portal. The
choice is one browser key, `fx.portal.lang` (`en`, `ms`, `zh`), shared by both, and `<html lang>` follows it (`zh-Hans`).
Chinese is drawn with the reader's system font (a CJK stack after the page's own faces): never add a Chinese web font.

- **Portal.** English and Bahasa Malaysia are written side by side where a word is shown: `t('key')`, `tt('English', 'Melayu')`
  or `ms ? 'Melayu' : z('English')`. Chinese is not a third copy at each place: it is ONE table, `app/src/lib/zh.ts`, keyed by
  the English sentence, and `z()` (`app/src/lib/i18n.tsx`) looks it up. In a key a number is `#`, any other piece that changes
  (a name, a title) is `{}`; a link or bold words inside a sentence are `{a}`, `{b}`, put in by `fill()`. Where one English word
  is two different words in Chinese ("Open" the button, "Open" the status), say all three in place with `pick(en, ms, zh)`.
- **Every page is in all three languages, staff and admin pages included.** The sentences only staff, admins, booth crew and the
  readers of the test reports and the product list see are in `app/src/lib/zh-staff.ts`: a file of its own that is fetched only for
  one of them, reading in Chinese, so a patient's phone never downloads it (`AuthProvider` waits for it before it hands out the
  profile, so no page is first drawn in English). A sentence anyone else can see goes in `zh.ts`.
- **A new or changed sentence brings its Bahasa Malaysia and its Chinese in the same change.** `node tools/zh-missing.mjs` fails on a
  sentence with no Chinese, on one a patient sees that is only in the staff file, and on English written straight into a page; it
  runs on every pull request (job `private` in `verify.yml`). Its short list of words that are the same in every language is in
  the script. What is stored stays in English (statuses, categories, roles, form keys, the headings of the spreadsheet
  templates and the words to choose from in them): only what is shown is translated. In English on purpose: the printed record of
  a participant, the study report, the readable copy of a data export, and every CSV.
- **Main page.** Its words are English in `app/home/page.html` and `app/src/home/*.ts`. `app/src/home/words.ts` maps each
  English sentence to `[Bahasa Malaysia, Chinese]`, and `app/src/home/lang.ts` swaps every piece of text, and whatever is drawn
  later, when one of those languages is chosen (English does nothing). Changing the language reloads the page. Words an admin
  typed in the Main page editor are not in the table, so they stay as typed, unless the admin filled in that field's Bahasa
  Malaysia or Chinese version (`data.tr.ms` / `data.tr.zh`, only for a section's own headings and lines, not for list rows).
- **Legal texts are never translated in code.** The PDPA notice and the three optional consent wordings (testimonial, photos and results without the name, content shooting) live in `fx_content`
  (`pdpa.notice_en/_ms/_zh`, `consent.*_en/_ms/_zh`). A `_zh` row is filled only with an approved Chinese version, by an admin,
  under Content. While it is empty, a person reading in Chinese is shown the English wording with one line in Chinese saying
  so, and `fx_enrol` records `consent_lang = 'en'` (migration `0041_fx_lang_zh.sql`).
- Product names, FACERINNA, the company name, laboratory names and report numbers stay untranslated. No claim or figure in a
  translation that the English does not make. No em dash. Bahasa Malaysia, never Bahasa Indonesia.

## Rules that are not negotiable

1. **Nothing goes live before the admin turns it on.** A new game ships with an
   admin switch that is OFF. Do not flip it, do not announce it as live.
2. **The gift desk contract is the same in every game.** `fxGift.settings()`
   returns `{gift_active, gift_needs}`; the target comes from
   `gift_needs['<game-id>']`, never hard-coded. A gift run **stops the instant it
   reaches the target** and shows the winner screen. Normal play never stops.
   A game with no target set must disable the gift button and say so — not fall
   back to a default number.
3. **`textContent`, not `innerHTML`,** for anything drawn from a name a visitor
   typed. The ranking shows names.
4. **A page that is a dead link is worse than no page.** Adding a game means
   updating: `index.html` card + `ART[]` entry + `cg-num` sequence, `admin.html`
   `GAMES` and `GIFT_GAMES`, `lucky-wheel.html` label map, and `sw.js` shell list.
   Miss one and the card either 404s or shows a blank tile.
5. **Two writers to one thing is a bug.** The booth script owns gift targets;
   the page only reads them.

## Performance: measure, do not guess

This is the lesson that cost two PRs on Pack Drop.

- **The background blobs were the lag, not the game loop.** Three animated
  `70vmax` radial gradients re-composited every frame: 10 fps → 47 fps with that
  animation alone removed. The gradients stay; the animation is gone.
- **A DOM write per frame is expensive.** Writing `textContent` on the score
  counter every frame took the page from 55 fps to 13. Write only when the
  printed number changes, and park the `requestAnimationFrame` loop when nothing
  is moving.
- **Never force a device-pixel-ratio the screen does not have.** A floor of `2`
  on a `dpr: 1` monitor quadruples the pixels for no visible gain.
- **`contain:paint` + `translateZ(0)`** on the canvas promotes it to its own
  layer; it helps only once the blobs are gone.
- Loop cost is measured by timing the RAF callback, not by eyeballing FPS.

The main page on a phone (390 wide) loads about 2 MB before it is scrolled (3.8 MB in December 2026). What is far down the page is asked for when it comes near
(`whenNear` in `src/home/main.ts`), a phone gets the small copy of a picture (`docs/slide-N-1000.webp`, `publications/*-800.webp`), and no
library is added for one effect. A page of the portal is a file of its own (`later()` in `App.tsx`), the participant's pages too.

## Verification

```sh
npm ci && npx playwright install --with-deps chromium
node tools/booth-board.test.mjs      # and the rest of tools/*.test.mjs
python tools/qr-test.py              # needs libzbar0 + tools/requirements.txt
```

On every pull request and every push to `main`, `.github/workflows/verify.yml` builds the site and runs, in
Chromium: `tools/site-editor.test.mjs` (the portal, against a stand-in database), `tools/layout-sweep.test.mjs`,
and the lighter page suites (mobile-render, overflow-layout, booth-config, contact, sw-fresh, reports-moved,
vault-access). Any failed check fails the pull request, and each job keeps its log as an artifact. The same
commands run here: `cd app && npm run build`, then `TEST_PORT=8341 node tools/site-editor.test.mjs`. On a runner
the portal suite goes in two halves (`tools/suite-part.mjs site-editor 1/2`). The other
suites in `tools/` are still run by hand.

Browser tests resolve files relative to the checkout, so they run from any cwd.
On this machine the shared Chromium lives at `/opt/data/lib/playwright-browsers`
(Python) and `/opt/data/lib/playwright-lemo` (Node, for the Lemo renderer);
set `PLAYWRIGHT_BROWSERS_PATH` to the right one.

`test-game-perf.mjs` compares a new game against the **shipped** game on the same
machine rather than asserting an absolute frame rate — this container has no GPU
and runs Chromium on SwiftShader, where even the live game sits near 13 fps at
1920. A fixed number here would fail on a busy box without anything having
changed.

## Traps already paid for

- **Falsy index zero.** `if (!firstPick)` rejected card 0; the top-left tile
  could never open a matter. Compare against `null`.
- **A deck built for the wrong grid.** Six pairs for an eight-pair board lets a
  product repeat, and two identical packs match each other. Build the deck from
  the grid size, and assert every pair appears exactly twice.
- **Text sized by string length.** "Niacinamide + TXA" is short but wide and ran
  off a 90 px card. Measure with `measureText` and fit.
- **`--allowedTools`/variadic flags swallow the next token** — relevant when
  driving Claude Code from here.
- **The service worker hides a missing page.** An added page that is not in
  `sw.js` works on the dev box and 404s offline at the booth.

## Style

Malay for anything a visitor reads on the Malaysian pages; English for code,
comments and commit messages. No em dash in visitor-facing copy. No invented
number, name or claim — a formulation claim on a pack is a regulatory statement,
not marketing.
