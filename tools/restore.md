# Restoring from the nightly backup

The portal is backed up every night to your Google Drive by `tools/backup.gs`, in the folder you chose, under
`FACERINNA backup/`. Each night has its own dated folder; the stored files (uploads, photographs, site pictures)
are in `files/` next to those folders, one copy per file. `README.txt` inside each dated folder says the same in
short. This page is the long form, in plain words.

Before anything else: **a backup holds personal data of members and participants.** Restore on a computer you
trust, delete the downloaded files when you are done, and never paste a service key into a chat or a document.

## What is in a nightly folder

| File | What it is |
| --- | --- |
| `fx_profiles.jsonl.gz`, `fx_items.jsonl.gz`, ... | one file per table: every row as one JSON object on its own line, gzipped |
| `manifest.json` | the list of tables (rows, primary key) and of stored files (bucket, path, size, the Drive copy); `files_not_copied` names any that could not be copied that night |
| `README.txt` | the short version of this page |

`index.json` beside the dated folders is the script's own record of what has been copied; `_state.json` appears
only while a run is paused between two 6-minute slices.

## Restore one table

You need: Node 18 or newer, the portal address `https://hjnqcunyjfnpnunkiacw.supabase.co`, and the service role
key from Supabase > Project Settings > API (the one marked "secret"; it bypasses every rule, so treat it as a key
to the whole database).

1. Download `<table>.jsonl.gz` from the dated folder in Drive.
2. See what it holds without writing anything:

       node tools/restore-table.mjs --url https://hjnqcunyjfnpnunkiacw.supabase.co --table fx_items --file fx_items.jsonl.gz --dry-run

3. Write it back. The script asks for the key and does not show it as you type:

       node tools/restore-table.mjs --url https://hjnqcunyjfnpnunkiacw.supabase.co --table fx_items --file fx_items.jsonl.gz

   (If you are running it from a script, `--key-file path` reads the key from a file you then delete; `--key ...`
   also works but stays in your shell history.)

What it does: an **upsert**, 500 rows at a time. A row with the same primary key is overwritten with the backup's
version; a row that exists only in the database is left alone. Nothing is deleted. To get a table back exactly as
it was that night, empty it first (SQL editor: `delete from public.<table>;`) and then run the script.

Order matters when a table points at another: restore the one pointed at first (for example `fx_studies` before
`fx_enrolments`, `fx_profiles` before anything with a `user_id`). Restore `fx_reactions` before `fx_assessments`:
a form that says there is a reaction opens a row there by itself when none is found. If the API answers 409 or 23503, that is why.

Eight tables number their own rows (`fx_audit`, `fx_backup_log`, `fx_data_log`, `fx_digest_log`, `fx_job_failures`, `fx_assessment_history`,
`fx_record_views`, `fx_reminders`): this script is refused on them, and none of them is needed for the portal to work. `tools/restore-all.mjs` puts them back.

A column the table no longer has stops the whole batch with a 400; leave it out with `--skip column_name`.

### Without Node: the SQL editor

For a small table, the SQL editor works too. Unzip the file, then:

    insert into public.fx_content (key, value)
    select x.key, x.value
    from jsonb_to_recordset($$ [ PASTE THE LINES HERE, WITH A COMMA BETWEEN THEM ] $$::jsonb) as x(key text, value jsonb)
    on conflict (key) do update set value = excluded.value;

List the columns as they are in the table. This is fine for a few hundred rows; above that, use the script.

## Restore one stored file

1. Open `manifest.json` of the night you want and find the file by `bucket` and `path`.
2. `drive_name` is where its copy is in Drive, under `files/`; `drive_file_id` opens it directly
   (`https://drive.google.com/file/d/<id>/view`). If the file changed after that night, the copy named there is in
   `files/_previous/<bucket>/`, with the date of the night that replaced it after a `~`.
3. Download it. The Drive name has `__` where the storage path had `/`: `hero__cover.jpg` was `hero/cover.jpg`.
4. Supabase > Storage > the bucket > the same folder > Upload. Keep the same name, or the row that points at it
   (a `fx_uploads` row, a site picture, a doctor's photograph) will not find it.

## Restore a case study photograph kept in Google Drive

When the portal keeps photographs in Drive, a second copy of each is in `files/drive-photos/`, named
`<ticket id>__<entry id>.jpg`. `drive_photos` in `manifest.json` says which is which.

1. If the original is only in the bin of Drive, take it out of the bin: nothing else is needed.
2. Otherwise open the ticket's folder in the photograph folder (or make it again by opening the ticket in the portal), and
   make a copy of the second copy in it.
3. Put the new file's id in the row: SQL editor, `update public.fx_uploads set drive_id = '<new id>' where id = '<entry id>';`.
   The portal shows a photograph only from inside its own ticket's folder.

A photograph the participant removed, or that was erased, must not be put back.

## Restore everything

For the day the project itself is gone or beyond repair. It is done into a NEW, EMPTY project, never over the portal in use: the file made in
step 3 refuses a project that has anybody in it.

1. Make a new Supabase project. Run the migrations in `app/supabase/migrations/` in order (`supabase db push`, or each file in the SQL editor).
   They make every table, rule and bucket.
2. Download the whole dated folder of the night you want from Drive, `manifest.json` and all. A folder without `manifest.json` is a night that
   did not finish: take the one before.
3. Make one file of it. Nothing is sent anywhere and no key is asked for:

       node tools/restore-all.mjs --folder "2026-12-26" --out restore.sql

   It stops when a file is missing, damaged or cut short, and says which.
4. Put it in, with the connection string of the NEW project (Supabase > Connect):

       psql "postgresql://postgres...@...:5432/postgres" -v ON_ERROR_STOP=1 -f restore.sql

   All of it goes in, or nothing does. The last line says how many tables, rows and accounts there are. Then delete `restore.sql` and the folder.
5. Accounts. They come back with the same ids and addresses, so everybody finds their own tickets and work. Passwords are not in the backup:
   people use "Forgot password?" once. Two-step log in has to be set up again by each person who had it.
6. Files: every row of `files` in `manifest.json`, uploaded to its `bucket` and `path` (Restore one stored file, above).
7. What is not in the backup, because it is not data: the function secrets, the functions (`app/supabase/functions/README.md`), the settings
   under Authentication (addresses, e-mail templates, Google), and the project's address and key, which the portal, the main page and the scripts carry
   (`hjnqcunyjfnpnunkiacw` finds every place). The nightly product update is switched on again under Products.

### It is practised

`tools/restore-rehearsal.mjs` does steps 1 to 5 from beginning to end with invented rows in every table, on two empty databases, and compares
every row. It runs on every pull request, so a new migration that would break the way back is found before it is merged. First practised
26 December 2026: it found that the steps written here until then stopped at the first table (accounts were missing) and that eight tables
would have been refused.

## When the backup itself fails

You get one mail, to the address in Script Property `FX_BACKUP_MAIL` (or your own), with the reason. Admin >
Scripts in the portal shows the last completed backup and the last failure. Usual causes: the function secret
and `FX_BACKUP_KEY` no longer match ("wrong key"); a table has grown past 50 MB as JSON (Apps Script's limit on
one answer); the Drive folder was moved or the script lost access. Fix the cause, then run `runBackup` by hand
from the Apps Script editor; the next night continues as usual.
