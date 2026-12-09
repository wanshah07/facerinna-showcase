# FACERINNA portal

Sign-in, case studies and the member admin for my.facerinna.com, served at `/portal/`.
Vite + React + TypeScript + Tailwind; Supabase for accounts and data.

```bash
npm install
npm run dev        # http://localhost:5173/portal/
npm run build      # writes ../portal (what the Pages workflow publishes)
```

## Who can do what

| Category | Gets |
|---|---|
| Public user | Join an open case study, see and withdraw their own tickets |
| FACERINNA staff | Only the areas an admin ticks: Case studies, Content, Products |
| Admin | Everything, including Members (categories, areas, switching an account off, invites) |

Anyone can sign up; they start as a public user. Someone who says they are staff stays a public user
until an admin changes it under Members. An admin can also name an e-mail ahead of time (Members,
"Give access ahead of time"): that person is staff or admin as soon as they confirm their address.
The first admin is made the same way, by one row in `fx_invites`.

## The guard

Everything in the database is prefixed `fx_`, has row-level security, and is reached only through the
rules in `supabase/migrations/`. A login is a FACERINNA member only after `fx_join()`. The sign-in is
kept under its own storage key, and confirmation and reset e-mails can only return to
`https://my.facerinna.com/portal/` (Supabase Auth, URL configuration). `supabase/tests/access.sql`
checks the rules as each kind of person and rolls itself back.

## Case studies

A study starts as a draft. It can be opened to patients only when Content names who is responsible
for the data. A patient fills in their details, reads the PDPA notice, ticks the three required
consents, signs by typing their name, and receives a ticket such as `FCS-26-0001`. The ticket number
and the exact notice text and version are written by the database, not the page. Staff can move the
status and keep a note the patient never sees; they cannot change what the patient declared. A
patient can withdraw at any time, and staff cannot undo that.
