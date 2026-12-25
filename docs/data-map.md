# Where personal data is held, and what erasing a person does

This is the map behind the PDPA tools (Admin > Case studies > a ticket, Admin > Members, and Waiting for you). It was read
from the migrations `0001` to `0046`, `0053`, `0055` and `0056`, and the stored-file buckets, not from the live database: if a table has been added
since, add it here and to `fx_export_person` / `fx_erase_person` (migration `0048_fx_data_rights.sql`).

Malaysia's PDPA 2010 gives a person the right to ask for access to their data, to ask for it to be corrected, and to
withdraw consent and ask us to stop using or delete it. This repository holds no real data and no legal advice: **how long
a record must be kept is the owner's decision** and is marked **OWNER DECISION** below. Nothing here deletes anything on a
timer. The privacy notice's retention sentence is the `pdpa.retention` row of `fx_content`; this file does not change the
PDPA notice or any consent wording.

## How a person is found

- **By account**: `auth.users.id` = `fx_profiles.id` = `fx_enrolments.user_id` = `fx_testimonials.user_id` = `fx_doctors.id` = the folder name in the avatar and doctor-photo buckets.
- **By ticket**: `fx_enrolments.id` is the folder name in the `fx-case` bucket and the key of everything under a ticket; `fx_enrolments.ticket` (for example `FXA-26-0001`) is what the activity log names.
- **By e-mail address only** (no account): `fx_subscribers`, `fx_study_access`, `fx_invites`, `fx_doctor_invites`, `fx_vault_requests`, and `fx_people.contact` when the contact is that address. A contact row that holds only a name is not found by any tool: search People by hand.

## Tables

"Study erase" is the erase of the case study data; "Account erase" is that and the account. Both are admin only.

| Table | What it holds about a person | Keyed by | Export | Study erase | Account erase |
|---|---|---|---|---|---|
| `auth.users` (Supabase Auth) | e-mail, password hash, sign-up details (name, phone, role asked for, doctor request), two-step factors, last sign-in | `id` | sign-in dates, sign-up details, number of factors (never the password hash) | kept | **removed** by the `fx-erase` function (Auth admin API) |
| `fx_profiles` | e-mail, name, phone, role, status, the staff request and note, picture, settings, what they agreed to at sign-up, report and product access | `id` | all of it | kept | name, phone, e-mail, picture, settings, staff note **cleared** and switched off (the versions and date of the notices agreed to at sign-up stay, put back by the database's own guard); the row goes with the sign-in account. Refused for admin, staff and booth accounts (change them to a public user first) |
| `fx_enrolments` (the ticket) | everything declared on joining: name, e-mail, phone, birth year, gender, state, skin and health answers, allergies, pregnancy, the answers to the study's own questions (`answers`), the name and phone number of a clinic that is not on the list (`clinic_name`, `clinic_phone`), the signed notice and consents, user agent, staff note, products, withdrawal | `user_id`, `id` | all of it | **deleted** (a consent stub is kept, below) | same |
| `fx_assessments` | the visit forms the person filled in, and the assessor forms about them | `enrolment_id` | all rows (the assessor's id is taken out) | **deleted** with the ticket | same |
| `fx_assessment_history` (migration `0056`) | the values a visit form had before it was changed or removed, what the person who entered and changed them was (participant, doctor, assessor, staff, admin), when, and the reason given | `enrolment_id` | `fx_export_person()` through `fx_export_trail()`: all rows (ids of others taken out) | **deleted** with the ticket | same |
| `fx_record_views` (migration `0056`, the access log) | that the ticket's record was opened, printed or downloaded **through the portal**, when, and by which account. Nothing that was in the record. Reading the database in the Supabase dashboard, a backup, a printed page or a file already downloaded does not appear here. **OWNER DECISION:** how long it is kept | `enrolment_id` | `fx_export_trail()`: when, what was done, and what kind of person did it (no name) | **deleted** with the ticket | same; where the erased account had itself opened records, the row stays without a name, as "doctor" or "staff" |
| `fx_uploads` | the rows for photographs and written results: kind, caption, note, visit, file path or Google Drive id; from migration `0060` also whether the participant or the clinic added it, what a clinic photograph was taken with and its view | `enrolment_id` | all rows, plus the list of stored file paths | rows **deleted** with the ticket; the files are deleted by `fx-erase`; Drive photographs are **not** reachable (see below) | same |
| `fx_feedback` | the person's feedback notes | `enrolment_id` | all rows | **deleted** with the ticket | same |
| `fx_appointments` (migration `0058`) | the date and time of a visit and a short note for the participant | `enrolment_id` | all rows (who set it is taken out) | **deleted** with the ticket | same |
| `fx_product_batches` (migration `0058`) | which batch of a product the person was given, its expiry and the day | `enrolment_id` | all rows (who wrote it is taken out) | **deleted** with the ticket | same |
| `fx_reminders` | when a visit reminder was sent | `enrolment_id` | all rows | **deleted** with the ticket | same |
| `fx_enrolment_clinic` | which clinic and doctor the ticket goes through | `enrolment_id` | clinic name and doctor id | **deleted** with the ticket | same |
| `fx_journey_marks` | which gifts were handed over and when, and where a content shooting stands (a day, a short staff note, who marked it) | `enrolment_id` | all rows without who marked them, by `fx_export_journey` | **deleted** with the ticket | same |
| `fx_reactions` | reactions to the product, from the visit forms or reported between visits: what (from a list), the person's note, how bad, what was done, how it ended, the clinic's and the team's notes, who and when for each step | `enrolment_id` | all rows without the ids of the people who followed them up | counted, and **deleted** with the ticket | same |
| `fx_reports` (migration `0059`) | the study report of a clinic. A draft: the words, and the ids of chosen photographs and reactions. A final: also the figures by volunteer number (age, gender, skin type, readings, answers, reactions), without a name or a ticket number, and the name, qualifications, MMC number and, from migration `0061`, the drawn signature of the doctor or assessor who signed it. Its photographs are in the bucket `fx-reports` | none for a participant; `created_by`, `final_by` for the writer | not exported (a final holds no name; its photographs are copies of the ones in the export) | drafts lose the person at once; a **final keeps** their figures and covered photographs under the number (owner's decision, 22 Dec 2026) | same; the signature stays on what was signed |
| `fx_day_notes`, `fx_todos` (migration `0065`) | the notes a person pins to their own calendar and the tasks they write on Home. Nobody else reads them, an admin neither | `user_id` | all rows, as `day_notes` and `own_tasks` | kept | **removed** with the sign-in account |
| `fx_study_requests` | a request to open a case study: name, e-mail | `user_id` | all rows | **deleted** | same |
| `fx_study_access` | the invitation to a case study, by e-mail address | `email` | all rows | **deleted** | same |
| `fx_testimonials` | the star rating, words, how the name is shown, the moderator's note | `user_id` | all rows | kept | **deleted** (and the moderator's note is taken out of the log line the delete writes) |
| `fx_subscribers`, `fx_news_sent` | newsletter e-mail, language, when they agreed; which news was sent | `email` | row, and the news received | kept | **deleted** (the sent-news rows go with it) |
| `fx_doctors` | doctor or assessor record: name as registered, MMC number, qualifications, bio, photo, clinic, the register check | `id` | all of it | kept | **deleted**. Other people's tickets that named this doctor keep their clinic and lose only the doctor's name; the clinic and its other doctors are untouched |
| `fx_doctor_invites` | the invitation to be a doctor, by e-mail address | `email` | all rows | kept | **deleted** |
| `fx_invites` | the invitation to be staff or admin, by e-mail address | `email` | all rows | kept | **deleted** |
| `fx_vault_requests` | a request to read the test reports: name, e-mail, organisation | `email` | all rows | kept | **deleted** (the decision stays in the activity log as an id and a status) |
| `fx_people` | the booth and event contact list: name, contact, organisation, designation, address | `contact` equal to the e-mail address | rows found by e-mail | kept | **deleted** (rows found by e-mail only) |
| `fx_clinics` | clinic name, address, phone; `proposed_by` is the member who proposed it | `proposed_by` | not exported (it is the clinic's data) | kept | kept; the link to the person is cut |
| `fx_data_requests` | what a person asked for, and the answer | `user_id` | all rows | kept | kept as a record; the link to the person is cut |
| `fx_audit` (the activity log) | what happened, to which ticket number or id, when, by which admin | `target` (ticket number or id) | rows about the person's tickets, account, testimonials and report request (never the other people's, never the admin's id) | kept | kept; the notes that could carry a registration number or a moderator's remark are cleared |
| `fx_data_log` | every export and erase: when, which admin, kind, counts, a hashed reference | none (a hash) | not exported | written | written |
| `fx_consent_stubs` | see "What an erase keeps" | none (ticket number and a hash) | not exported | written | written |

The log out when idle (`security.idle_minutes`) keeps one entry in the browser, `fx.idle`: the last characters of the sign-in's id, times and
a number of minutes. It holds no name and nothing that was typed.

An answer on a visit form is written to the browser it is typed in (`fx.form.<person>.<ticket>.<visit>.<form>`, `app/src/lib/formKeep.ts`) just before
it is sent and removed when the database has it. Without a connection it stays there, in clear, until it is sent, the ticket ends or the person logs
out themselves. It is health data on that device: no erase here reaches it.

Tables with no personal data of a participant, and left alone: `fx_content` (settings and wordings), `fx_studies`, `fx_forms` (own assessment forms, by an admin or a doctor: wording only, and who added it, which is emptied when that account is erased), `fx_study_clinics` (which clinics run a study), `fx_ticket_counters`,
The Telegram tables hold admins only, never a participant (migration `0052`): `fx_telegram_links` (an admin's id and chat number),
`fx_telegram_codes` (a hash, ten minutes), `fx_telegram_tasks` (ids of the request a message was about, seven days). They are deleted
with the admin's profile, when the admin disconnects, or when that person stops being an admin.

Tables with no personal data of a participant, and left alone: `fx_content` (settings and wordings), `fx_studies`, `fx_ticket_counters`,
`fx_private_pages`, `fx_sync_keys`, `fx_backup_log` (counts), `fx_faults` (pages that failed: the page and the place in the program), `fx_news` (the text of a message). Staff work records (`fx_items`,
`fx_item_posts`: the author's name, their files in `fx-work`) belong to staff, not participants; an account erase is refused for staff.

## Stored files

| Bucket | Public? | Holds | Keyed by | Erase |
|---|---|---|---|---|
| `fx-case` | private | the photographs and PDFs a participant adds to a ticket, and the photographs their clinic takes | first folder = the ticket's id | deleted by `fx-erase`, for every erase |
| `fx-avatars` | public | a member's uploaded picture | first folder = the account id | deleted by `fx-erase`, account erase |
| `fx-doctors` | public | a doctor's or assessor's photograph | first folder = the account id | deleted by `fx-erase`, account erase |
| `fx-reports` (migration `0059`) | private; read by the clinic's approved doctors and assessors and case study staff | the photographs of a signed study report, with the bar over the eyes drawn into the picture | first folder = the report's id, then the photograph's id | **kept** with the signed report, also after an erase. The files of a draft or of a test report are removed with it |
| `fx-study` | private | a study's poster, protocol, ethics letter (staff upload them) | study id | not personal; untouched by an erase. Deleted when an admin removes a study nobody has joined |
| `fx-work` | private | staff attachments on work records | record id | not personal data of a participant; untouched |
| `fx-site` | public | pictures for the main page | none | untouched. Never put a participant's photograph here |

SQL cannot delete a stored file, so `fx_erase_person` lists the files and the `fx-erase` function deletes them. If it cannot
delete some, the list stays on the erase's log row (Admin > Members > Data rights log) with a "Try again" button.

## Outside this database

These are not reached by the tools. Each needs a person to look.

- **Google Drive photographs.** If `uploads.drive_url` is set, photographs are kept in a Drive folder by `tools/case-photos.gs` and only their Drive id is in `fx_uploads.drive_id`. The folders are study, clinic, ticket number and **name** (owner's decision, 2026-12-22), day and date; the names come from `fx_photo_folder` (migration `0057`), asked as the person signed in. Let only people who may read patient records open the main folder. An erase, and the removal of a test ticket, then ask the script to move the ticket's folder to the bin of that Drive, which Google empties after 30 days (`fx_photo_gone`, migration `0058`: an admin only, and only once no photograph of the ticket is on record). When the script cannot be reached the page says so and offers to try again; an older script needs the folder deleted by hand.
- **The nightly backup** (`tools/backup.gs`, migration `0045`) copies every table and file to Google Drive: 30 nights, plus the first of each month for 12 months. Photographs kept in Drive have a second copy there, named by ids only; the copy of one that was removed or erased goes after 30 days. **An erase does not reach the backups.** The erased person's data stays in them until those copies are rotated out (up to about 12 months). **OWNER DECISION:** accept that, or delete the copies on request, or shorten the monthly copies. `tools/restore.md` explains that a restore puts rows back: after restoring a table, run the erase again for anyone who was erased since that backup (the log has a hashed reference for each).
- **Supabase Auth** holds the sign-in account (above). A short-lived copy of requests may sit in Supabase's own logs.
- **Google Workspace scripts and sheets**: the booth script, the activation and events workbooks, the old report-request sheet. Anything a person typed there is outside the database.
- **Mail**: mail the portal or the scripts sent (reminders, invitations, news, and the reaction alerts, which hold a ticket number and a visit only) stays in the sender's mailbox and the recipient's.
- **Telegram**, if an admin switched it on (`docs/telegram.md`): the messages already sent (a name, an address with its first letter only) stay in the admins' chats and on Telegram's servers. No tool here reaches them: each admin deletes the chat by hand.
- **What was already published**: a testimonial or a photograph shown on the website, printed or posted before consent was withdrawn. The consent wording says this itself; take it down from FACERINNA's own pages by hand.
- **Results already used**: a person's data inside a report or a figure already issued cannot be taken back out of it.

## What an erase keeps, and why (OWNER: confirm each line)

1. **A consent stub per ticket** (`fx_consent_stubs`): the ticket number, the study code, the wording version, language and text of the notice that was agreed to, the three required consents, each optional consent with its wording version and date, the ticket's status when it was erased, when they withdrew if they did, and when it was erased and by which admin. It holds **no name, e-mail, phone, birth year, state, skin or health answer, note, signature, account id or photograph**. Why: so that, if a regulator or the person asks, FACERINNA can show that a ticket existed, that consent was given under which wording and when, and that it was erased when. The booleans say what was agreed at the time; every permission ended when the stub was written (`erased_at`). *This is a choice about proving consent, not a retention rule I know of.* **OWNER DECISION:** keep these or delete them, and for how long.
2. **The activity log** (`fx_audit`): rows that name a ticket number or an id, never a person. After the ticket's data is gone the number points at nobody. **OWNER DECISION:** how long the activity log is kept.
3. **The erase and export log** (`fx_data_log`): date, admin, kind, counts, hashed reference, never names. Why: an erase must itself be provable. **OWNER DECISION:** how long.
4. **Data request rows** (`fx_data_requests`): type, status, date, the admin's reason; after an account erase they no longer point at the person.
5. **The profile row** until the `fx-erase` function removes the sign-in account: cleared of name, phone, e-mail and settings, status "disabled". If the sign-in account could not be removed, the log says so and the erase can be run again.
6. **Aggregated results**: other people's tickets, a clinic, its other doctors, a study's totals are never touched. A study's results screen is computed from tickets that exist, so it simply no longer counts the erased person. Results already published are not changed.
7. **Signed study reports** (`fx_reports`, bucket `fx-reports`): the person's figures and, if they were chosen to be shown, their photographs with the eyes covered, under a volunteer number and without a name. Why: a signed report has to stay as it was signed. The owner decided this on 22 Dec 2026. A face can still be recognised by somebody who knows the person, so this is personal data: the notice has to say it before a person agrees, and the database refuses to sign a report of real participants until it does (`pdpa.keeps_reports`).

Not decided here: how long a ticket's data is kept while the study runs and after it (`pdpa.retention` is the owner's sentence); whether data may be kept in an anonymised form for the study record (this erase removes it entirely); correction (a participant can change their name and phone on Account; what they declared on the ticket is locked by the database as a record of what was declared, so a correction there is an admin's decision and is done by hand).

## The flow

1. A participant presses **Ask for a copy of my data** or **Ask us to delete my data** on My tickets or Account. It makes a row in `fx_data_requests` (`export`, `erase_study`, or `erase_account`; one waiting per kind). They see its status on the same page: waiting, done, or declined with the reason.
2. Admins see it in **Waiting for you** (group "Personal data requests"; it is in the menu count). **Complete** runs the export (a JSON file and a readable CSV are saved to the admin's computer; the admin passes them on, nothing is sent automatically), or the erase. **Decline with a reason** needs the reason the person will read.
3. The same tools are on a ticket (Admin > Case studies), on a member (Admin > Members), and for a person with no account by e-mail address (Admin > Members).
4. **Export**: `fx_export_person(p_user, p_email)`, admin only, one `jsonb` with every record above and the list of stored file paths. Logged (who, when, a reference, counts).
5. **Erase**, two steps: choose "case study data" or "case study data and account"; the portal asks the database what it would do (`fx_erase_person(..., p_dry := true)`: the same statements run and are rolled back) and shows what will be erased and kept; the admin types the person's e-mail address or a ticket number; only then does the `fx-erase` function run the erase as the admin (records), delete the stored files, remove the sign-in account, and report back to the log. The function checks the typed confirmation itself.
6. Already withdrawn, no account, doctor who is also a participant: an already withdrawn ticket is erased like any other; a person with no account is found and erased by e-mail address (only the e-mail-keyed rows exist); a doctor's own doctor record is removed only in the account erase, never in the study erase.

## To deploy

1. Apply `app/supabase/migrations/0048_fx_data_rights.sql`, then run its self-check block by hand in the SQL editor and read the RESULTS line.
2. Deploy the function with JWT verification off at the gateway (it checks the caller itself): `supabase functions deploy fx-erase --no-verify-jwt --project-ref hjnqcunyjfnpnunkiacw` from `app/`, sending `_shared/*.ts` with it.
3. No new secret: `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are set by Supabase.
