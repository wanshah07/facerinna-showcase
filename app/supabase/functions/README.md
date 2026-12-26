# Server functions for the FACERINNA portal

Supabase Edge Functions (Deno) that take over jobs the portal used to hand to Google Apps Scripts pasted and
redeployed by hand. They deploy with the site, and **nothing moves until an admin switches a job over** on the
portal's Scripts page (Admin > Scripts > Server functions). Each job can be switched back the same way; the
scripts (`tools/*.gs`) are untouched and keep working meanwhile.

| Function | Replaces | Who may call |
|---|---|---|
| `fx-mail` | the three mails the booth script sent for the portal: visit reminders (`study.remind`), news to subscribers (`news.send`), the notice when a participant may stop (`study.stop`); plus `test`, and `doctor.invite` (the invitation to the doctor workspace, sent when an admin presses Invite or Send again under Doctors and clinics) | a signed-in person; the database decides what each one gets, as before (`fx_due_reminders`, `fx_news_due`, `fx_my_enrolments`); `test` and `doctor.invite` are admin only. `digest` (the daily "waiting for you" mail, see below) is called with the secret header `x-digest-key` by `tools/digest-trigger.gs`, or by an admin's own sign-in for Send a digest now. `safety.alert` (a reaction was reported, see below): anyone signed in, and it answers nothing about what it found; `safety.test`: admin |
| `fx-mmc-check` | `mmc.check` in the reports script: a doctor's number against the MMC register | admin |
| `fx-reader` | `ai.config` and `ai.read` in the reports script: the AI reader for uploaded test reports | admin |
| `fx-vault-access` | the "Vault requests" sheet of the reports script: requests to read the test reports and the approval mail; decided under Members > Access requests. Asking from outside (`request`, `status`) was taken out on 23 Dec 2026: no page used it and it had no limit | admin only |
| `fx-erase` | (new, no script before it) erasing a person: deletes their stored files and, for an account erase, the sign-in account, after `fx_erase_person` has erased their records (migration `0048_fx_data_rights.sql`, `docs/data-map.md`); `erase` and `retry` | admin only, and the portal's typed confirmation is checked again here |
| `fx-telegram` | (new) requests that wait, decided from an admin's own Telegram chat (`docs/telegram.md`, migration `0052_fx_telegram.sql`) | Telegram itself, with the secret header `X-Telegram-Bot-Api-Secret-Token`; `notify`: anyone signed in (it answers nothing about what waits); `status`, `webhook`, `test`: admin |

Shared code is in `_shared/` (CORS and JSON answers, the caller's sign-in and role checks through the portal's
own `fx_is_admin` / `fx_is_staff` / `fx_can`, Gmail over SMTP, the settings table). Every function answers
`{action:"ping"}` (or a plain GET) with `{ok:true, fn, version}`; the version is `_shared/version.ts` and the
portal expects at least `FUNCTION_VERSION` in `app/src/lib/jobs.ts`.

What stays on the scripts: everything that reads a Google Sheet or Drive (the reports rows, report editing,
the product list from MYRA, the daily registry update, the workbook script). A function has no Google account.

## Secrets (names only; values are entered in the Supabase dashboard, never in this repository)

Dashboard: Project > Edge Functions > Secrets (or `supabase secrets set NAME=value --project-ref hjnqcunyjfnpnunkiacw`).

| Name | For | Notes |
|---|---|---|
| `GMAIL_USER` | fx-mail, fx-vault-access | the Gmail address the mail is sent from |
| `GMAIL_APP_PASSWORD` | fx-mail, fx-vault-access | an app password for that account (Google Account > Security > 2-Step Verification > App passwords), not the account password; the account needs 2-step verification on |
| `MAIL_NOTIFY_TO` | fx-mail, fx-vault-access | optional: where team notices go (a participant may stop, somebody asked for the reports); unset means `GMAIL_USER` itself |
| `FX_DIGEST_KEY` | fx-mail (`digest`) | 64 random hex characters (`openssl rand -hex 32`); the same value goes in the Script Properties of `tools/digest-trigger.gs` as `FX_DIGEST_KEY`. Compared in constant time; unset or shorter than 32 characters it opens nothing |
| `TELEGRAM_BOT_TOKEN` | fx-telegram, and fx-mail's daily call | what BotFather gives when the bot is made; unset, nothing about Telegram happens |
| `TELEGRAM_WEBHOOK_SECRET` | fx-telegram | 64 random letters and digits (`openssl rand -hex 32`); Telegram sends it back with every call, compared in constant time; shorter than 32 it opens nothing |
| `AI_API_KEY` | fx-reader | the AI service's key; the service address and model are set in the portal (AI settings) and kept in `fx_content` |

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are set on every function by Supabase itself.
The service role key is used only by `fx-vault-access`, to write request rows after its own checks, by `fx-erase`, to delete stored files and the sign-in account of a person an admin has erased (after the admin's own typed confirmation), and by `fx-mail` to
stamp when an invitation e-mail went (`fx_doctor_invites.mailed_at`, migration 0046), after checking the caller is an admin
and reading the invite row as them; and, by every function that sends mail, to note a failed send (`fx_job_failures`), and by
`fx-mail` `digest` to count and log (counts only, migration 0047).

## The daily mail and the failure record

`fx-mail` action `digest` (code in `_shared/digest.ts`, words in `_shared/digest-text.ts`) counts, with the service role and
through `fx_digest_counts()` (migration 0047), what waits in Admin > Waiting for you (staff access, doctor and assessor requests,
proposed clinics, testimonials, case study access, test report access, from migration 0055 the reactions nobody has started on, and from 0064 new participants to accept and requests about personal data) and sends ONE plain-text mail, English then Bahasa
Malaysia, counts only, to `MAIL_NOTIFY_TO` (one address or several separated by commas) or, when that is unset, to every
active admin, with the link to the inbox. The same mail carries two alerts when they apply: three or more mails that could
not be sent in 24 hours (`fx_job_failures`, filled by `sendMail` in `_shared/mail.ts` with the reason stripped of any address),
and no completed backup in 36 hours (`fx_backup_log`). Nothing is sent when nothing waits and nothing is wrong.

- On the timer (header `x-digest-key`): does nothing while the admin's switch `digest.on` (Admin > Scripts > Daily mail, off to
  begin with) is off, and nothing within 20 hours of a mail that went. One mail a day at most.
- By an admin (Send a digest now, sign-in only, no key): sends at once, whatever the switch says.
- Each mail that went, or could not go, is one row in `fx_digest_log` (date, counts, how many addresses); Scripts shows the last.

Deploy again after migration 0047: `supabase functions deploy fx-mail --project-ref hjnqcunyjfnpnunkiacw --no-verify-jwt`
(`fx-vault-access` too, its mails now note a failure). The daily call is made by `tools/digest-trigger.gs`, an Apps Script on
its own timer, because it needs nothing from the database (no extension, no key stored in it): its header says how to set it up.
The same call then sends the visit reminders that are due (`_shared/remind.ts`), whatever the daily mail's switch says, while an admin has
`remind.daily` on (Admin > Scripts > Visit reminders, off to begin with): thirty at most, forty seconds at most, one at a time through
`fx_remind_claim()` (migration 0068, service role only), which marks each as sent before it is mailed.
`node tools/digest.test.mjs` runs the whole decision against stand-ins, with no network.

After the mail, the timer's call also runs the Telegram sweep (`_shared/telegram.ts`), so a request nobody announced is announced within a
day. Its own switch decides (`telegram.on`); the daily mail's switch does not matter to it.

## The reaction mail

`fx-mail` action `safety.alert` (code in `_shared/safety.ts`, words in `_shared/safety-text.ts`, migration `0055_fx_safety.sql`) tells the
admins, the case study staff, and the approved doctors and assessors of the ticket's clinic that a reaction was reported. The portal
calls it after a report or a form that says there is one; the timer's `digest` call runs it first, for what was missed (whatever the
daily mail's own switch says). `safety.mail` (Admin > Case studies > Reactions) is OFF until an admin switches it on, and while it is off
nothing is handed over. `fx_reactions_claim()` gives each alert to one run; `fx_reactions_told()` records what was sent and puts the rest
back, so a failed send is tried again. A run that died is given up on after an hour. The mail has ticket numbers, visits and a link, in
English and Bahasa Malaysia: no name, symptom or note. No new secret. `node tools/digest.test.mjs` runs it against stand-ins.

Every piece of work that sends more than one mail has a connection of its own (`postbox()` in `_shared/mail.ts`); one mail alone is `sendMail()`.
One instance answers several requests at once, and a connection they shared was closed by the first to finish.

Mail goes out over SMTP to `smtp.gmail.com` port 465 with TLS (the platform blocks 25 and 587, not 465). A
consumer Gmail account sends a few hundred mails a day at most; the functions cap one call at 30 reminders and
80 news mails, as the script did, and say how many are left.

## Deploy

1. Apply migration `app/supabase/migrations/0044_fx_server_functions.sql` (the settings rows, the
   `fx_vault_requests` table). Then run its self-check block by hand in the SQL editor and read the RESULTS line.
2. Set the secrets above.
3. Deploy the four functions **with JWT verification off at the gateway**: the functions verify the caller's
   sign-in themselves (the portal's publishable key is not a JWT, so the gateway check would refuse every call).

   With the Supabase CLI, from `app/`:

   ```sh
   supabase functions deploy fx-mail         --project-ref hjnqcunyjfnpnunkiacw --no-verify-jwt
   supabase functions deploy fx-mmc-check    --project-ref hjnqcunyjfnpnunkiacw --no-verify-jwt
   supabase functions deploy fx-reader       --project-ref hjnqcunyjfnpnunkiacw --no-verify-jwt
   supabase functions deploy fx-vault-access --project-ref hjnqcunyjfnpnunkiacw --no-verify-jwt
   supabase functions deploy fx-telegram     --project-ref hjnqcunyjfnpnunkiacw --no-verify-jwt   # after migration 0052
   supabase functions deploy fx-erase        --project-ref hjnqcunyjfnpnunkiacw --no-verify-jwt   # after migration 0048
   ```

   (The CLI looks for `supabase/functions/<name>/index.ts` under the working directory, which is why `app/` is the
   place to run it from. With the Supabase MCP `deploy_edge_function` tool, send `index.ts` together with the
   `_shared/*.ts` files it imports, keeping the `../_shared/` paths, and set `verify_jwt` to false.)
4. On the portal's Scripts page, press **Try** beside each function: it should answer with today's version. Press
   **Send me a test mail** beside `fx-mail`: a plain mail arrives at your own address if the Gmail secrets are right.
5. Switch a job over: Scripts page > Server functions > the job's **Route** > *Function ...*. The change is saved
   for everyone at once (`jobs.routes` in `fx_content`: readable by every page, since a participant's own page sends mail too, and changed by an admin only). To go back, choose *Script (as before)*.

   - **Portal mail** (`fx-mail`): reminders, news and the stop notice start going out from the Gmail account.
   - **MMC register check** (`fx-mmc-check`): "Check with MMC" beside a doctor request asks the function.
   - **AI reader** (`fx-reader`): open Test reports > Edit > AI settings once, enter the address and model again
     (they are now kept in the portal's settings, not in the script) and leave the key field, which now says the
     key is the secret `AI_API_KEY`.

   `fx-vault-access` has no switch: the portal's Access requests panel (Members) always speaks to the function,
   and appears once the table holds a request; the admin inbox (Waiting for you) lists the waiting ones and counts
   them on the menu. The sheet's request tab is not read by the portal at all. The portal has no form of its own
   for a visitor to ask, and since 23 Dec 2026 the function does not take requests from outside either (its header says
   what a form has to bring before it does again).

## Local check

`deno check fx-mail/index.ts` (and the other three) from this folder type-checks each function. Without Deno on the
machine, `node tools/fn-check.mjs` from the repository root runs the TypeScript compiler over the same files with a
small stand-in for the Deno globals and the SMTP library (it catches a typo or a wrong call between these files, not
a wrong use of the runtime). No network is
needed beyond fetching the pinned SMTP library (`https://deno.land/x/denomailer@1.6.0`). `supabase functions serve`
runs them locally with `--env-file` for the secrets; the portal's `jobs.ts` points at `SUPABASE_URL/functions/v1`,
so a local run needs `VITE_SUPABASE_URL` set to the local gateway.
