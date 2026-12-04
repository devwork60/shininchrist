# ShininChrist Website: Complete Project Document

Client: Georgia "Mercy" Morris · Scope: Milestone 1 ($200)
Repository: github.com/devwork60/shininchrist (branch `main`) · Live: https://shininchrist.vercel.app

---

## 1. What the project is

The website for the ShininChrist ministry. Visitors can read about the ministry, give, shop and join. Members get a private Library, Academy courses and a Daily page. Admins can edit most content themselves without touching code.

## 2. Technology

| Area | Used |
|---|---|
| Framework | Next.js 16.3.8 (App Router), React, TypeScript |
| Styling | Tailwind CSS v4 |
| Login, database, files | Supabase (Auth, Postgres, Storage) via `@supabase/ssr` |
| Database access | Prisma 7 (`@prisma/adapter-pg`) and direct SQL (`pg`) |
| Payments | Paystack (currently test keys) with a signed webhook |
| Email | nodemailer (SMTP) |
| QR codes | `qrcode.react` |
| Tooling | ESLint, clsx |

Scripts: `dev`, `build` (`prisma generate` then `next build`), `start`, `lint`.

Project rule (AGENTS.md): this Next.js version has breaking changes. Read `node_modules/next/dist/docs/` before writing code.

Settings (names only, values are never stored in this document): Supabase URL and keys, `DATABASE_URL`, `DIRECT_URL`, Paystack public and secret keys and webhook URL, `NEXT_PUBLIC_SITE_URL` (currently commented out), Google OAuth settings, SMTP settings, `MAIL_FROM`, `MAIL_REPLY_TO`, `ADMIN_NOTIFY_EMAIL`.

## 3. Pages

- **About:** /about, /about/founder, /about/invite-mercy
- **Chapters:** /chapters, /chapters/men, /chapters/women, /chapters/youth
- **Serve:** /serve, community-impact, donate-in-kind, field-missions, partner, prayer, prison-outreach, skills, volunteer
- **Give:** /give, /give/financially, /give/in-kind, /give/major-assets, /give/property-assets
- **Daily:** /daily, today, this-week, archive, /daily/entry/[id]
- **Academy:** /academy, assessments, courses, courses/[id], learner-support, teachers
- **Members:** /join (the only registration page), /login, /account, /library
- **Store:** /store, /store/[slug]
- **Other:** /payment/result, /search, /site-map, /support, /faqs, /contact, /media-press, /partnership-inquiries, /report-an-issue
- **Legal:** privacy-policy, terms-and-conditions, refund-policy, cookie-policy, accessibility
- **Admin:** /admin, academy, bank-accounts, content, daily, library, members, members/[userId], orders, payments, prices, sessions, submissions

## 4. Server routes (`src/app/api`)

- **Join:** profile, price, consent, proof, status
- **Payments:** uniform, uniform-manual (bank transfer), store, donation, verify; webhooks/paystack
- **Auth:** signin, signout, signout-all, callback, me
- **Academy and Library:** academy/assignments, library/[id]/download
- **Forms:** forms/submit
- **Admin:** bank-accounts, content, content/image, library (and upload-url), members (activate, chapter, review, roles, suspension), orders status, payments review, sessions, submissions, uniform-prices

## 5. Database (Supabase Postgres, migrations 0001 to 0009)

Tables:
- People: `profiles`, `user_roles`, `memberships`, `member_id_counters`
- Money: `payments`, `payment_events`, `uniform_prices`, `uniform_orders`, `bank_accounts`
- Content: `library_resources`, `resource_downloads`, `store_products`, `site_content`, `site_settings`
- Records: `form_submissions`, `audit_log`, `email_log`

Roles: pending, active_member, learner, teacher, admin, super_admin.
Chapters: men, women, youth.
Review status: not_submitted, pending, verified, rejected.
Social platforms: youtube, facebook, instagram, tiktok.
Payment status: created, pending, pending_verification, confirmed, failed, cancelled, refunded.
Order status: requested, payment_pending, paid, preparing, shipped, delivered, cancelled.

Security: row-level security so users see only their own data. Migration 0009 closed open insert rules on `submissions` and `uniform_orders`. Proofs and consent files go to a private storage bucket (4 MB limit per file).

Migrations: 0001 init, 0002 storage policies, 0003 manual payments, 0004 open transfer index, 0005 email log, 0006 admin content access, 0007 library downloads, 0008 assignment submissions, 0009 close direct inserts.

## 6. Main flows

**Joining** (`/join`): create account, about you, parental consent (minors only), subscribe on YouTube, Facebook, Instagram or TikTok, upload proof screenshot or send it on WhatsApp (+234 706 718 0270), uniform request, payment, review, welcome with a Member ID such as SC-NG-0000007.

**Payments:** prices are set on the server. Paystack payments are confirmed by a signature-checked webhook and verified again. Bank transfers: the member uploads a receipt, and an admin approves or rejects it in the Members area.

**Admin editing:** page text and images are stored in `site_content` and edited in the admin area. Defaults live in `src/constant`. Admins can also manage the Library, Academy courses, lessons and assignments, members, orders, prices and bank accounts. Student assignment submissions are visible to admins. See `docs/ADMIN-EDITING-GUIDE.md`.

**Member access:** the gate allows active members and admins.

**QR codes:** Give page "Scan to Give" (/give/financially), Serve page "Scan to Volunteer" (/serve/volunteer), and a separate Join QR for https://shininchrist.vercel.app/join (files `public/images/join/join-qr-code.png` 2400x2700 with label, and `join-qr-code-only.png` 2000x2000).

## 7. Code layout

- `src/app/` pages and server routes
- `src/components/pages/…` section components; `src/components/common-components` shared pieces
- `src/constant/` page text and settings (for example `joinData.ts`, `contactInfo.ts`, `navData.ts`)
- `src/lib/` shared server code (auth, join, payments, email, supabase, prisma, uploads, members, library, site content)
- `supabase/migrations/` database history
- `public/images/` pictures
- `client-docs/` client PDFs and mockups · `docs/` guides

## 8. Accounts

Admins: Imran Nasir (in.sultan60@gmail.com) and Georgia Mercy Morris (earthymercy@gmail.com), both super_admin. Mercy's account was created by a seed script with a temporary password to be changed on first login; her profile is missing gender, date of birth, WhatsApp, state and area of interest.

## 9. Work completed in this period

- Git: forged remote commit resolved with merge commit 4735918 and a normal push (no force push, local work preserved).
- Admin: add and remove admin roles; Academy course admin; student assignment submissions; Daily editor with one "Save all changes"; admin guide.
- Images: Women and Youth chapter heroes, Academy hero, Daily images stored in Supabase, registration image, Store-specific hero.
- Client corrections: "Literacy and Life Skills" wording; social links centralised; Join Step 4 with four platform buttons; upload limit, preview and validation; read-only country on Uniform step; courses page and login redirect fixes.
- Bank-payment screenshots now go to admin for approval.
- Daily: four "Watch on" buttons; "Share This Daily" (WhatsApp, Email, Facebook, Instagram, TikTok copy link, Copy Link, More apps).
- WhatsApp proof box on the registration page.
- Navigation: top-bar person icon replaced by the text "Login" (same route, /login).
- QA: about 300 checks passed; database insert hole closed (0009).
- Join QR code generated and decoded successfully (exact URL match).

## 10. Open items and known gaps

- Nothing from the latest work is committed or deployed (about 36 files).
- The Join QR has not been scanned with a real phone.
- Join-links audit unfinished: 8 desktop clicks unconfirmed; tablet and mobile not run.
- Member IDs 0000004 to 0000006 were consumed by test runs and not renumbered.
- Paystack is on test keys; USD payments fail (NGN account only).
- Store: fixed x1500 NGN rate, no orders table, placeholder checkout details.
- hello@shininchrist.com has no mailbox (no MX records).
- Library locked screen has a low-contrast Join button.
- Dummy Pakistan price row, Test Bank accounts and the placeholder "Learning Good Habits" course need cleaning.
- No analytics or rate limiting.
- Not supplied by the client: original community-image source, Store-specific assets, final live domain (the printed QR depends on it).

## 11. Decisions needed

1. Approve commit and deploy.
2. Provide Mercy's profile details.
3. Confirm the final website domain before printing the QR.
4. Decide on renumbering Member IDs.
5. Finish or drop the Join-links audit.
