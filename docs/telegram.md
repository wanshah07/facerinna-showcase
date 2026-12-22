# Approving requests from Telegram

An admin can get a Telegram message when somebody asks for staff access, for the doctor workspace, for a new clinic to be
listed, or to open a case study, and answer it there with **Approve** or **Decline**. Testimonials and personal data requests are only
counted there, with a button to the portal, because they need to be read first.

## Before you switch it on

A message holds: the kind of request, the person's name, their e-mail address with only its first letter (`a***@example.com`), and the
clinic if there is one. It never holds a phone number, a note, a registration number, which study, or anything about health.

Even so, **a name passes through Telegram, a company outside Malaysia, and stays in the chat.** Under the PDPA that is for whoever is
responsible for FACERINNA's notice to decide: is it acceptable, and does the notice need to say it? That is why it is off until an admin
switches it on. This file is not legal advice.

## Setting it up (once)

The card **Admin > Scripts > Approve from Telegram** shows these steps and which are done.

1. **Make the bot.** In Telegram, open **BotFather** (the one with the blue tick) and send `/newbot`. Give it a name and a username that ends in
   `bot`. It answers with a token. Then send `/setjoingroups`, choose the bot, and press **Disable**: it is for private chats only.
2. **Two secrets.** Supabase > Edge Functions > Secrets: `TELEGRAM_BOT_TOKEN` is that token. `TELEGRAM_WEBHOOK_SECRET` is any 64 random
   letters and digits. Never paste either one into the portal, a chat or a file here.
3. **Set the webhook**: the button on the card. It tells Telegram to call the portal's function, with that secret.
4. **Connect my Telegram**: each admin, for themselves. The card gives a code that works once, for ten minutes, and a link that opens the bot.
   Press Start. Messages come in the language the portal was in when the code was made.
5. **Switch it on.** Whatever is already waiting is sent at once.

## How it behaves

- **Approve** does at once what the portal does: staff with *no areas open*, a doctor for the clinic already chosen (not verified: that stays on
  Members), the clinic listed, access to the study given. A doctor with no listed clinic can be decided in the portal only.
- **Decline** asks once more.
- A button works once, and for seven days. A request still waiting after that is sent again. If it was decided elsewhere, it says so. If the
  clinic was changed after the message went, it refuses and sends you to the portal.
- Every press checks again that the chat belongs to someone who is an active admin now. The activity log names that admin, with a second line
  saying it came by Telegram.
- When a request is filed, the page that filed it tells the function. If that fails, the daily call of `fx-mail` (tools/digest-trigger.gs) sends
  what was missed, within a day.

## If a phone is lost

Whoever holds an unlocked phone with the chat can decide these four kinds of request. Two-step login protects *connecting* a chat, not each press.
So: **Admin > Scripts > Disconnect** at once, from any browser (or `/stop` in the chat). Nothing else in the portal can be reached from Telegram.
To stop it for everybody, switch it off on the card. To end the bot, send `/revoke` to BotFather.
