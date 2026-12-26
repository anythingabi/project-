# Aurelia University — Management Platform

A premium university management platform with a signature interactive golden
pendulum lamp, student and administrator dashboards, a wallet, Paystack
payments (test mode by default), Supabase authentication/database and a
Progressive Web App (PWA) shell.

| Part | Technology | Hosting |
| --- | --- | --- |
| Frontend (`frontend/`) | React + Vite, installable PWA | Cloudflare Pages |
| Backend (`backend/`) | Cloudflare Workers (plain JS) | Cloudflare Workers |
| Database + Auth (`supabase/`) | Supabase PostgreSQL + Auth + Row Level Security | Supabase |
| Payments | Paystack (TEST MODE initially) | Paystack |
| Source code | GitHub | GitHub Actions deploy |

Freebuff is only the development environment. Nothing is published to a
Freebuff domain.

---

## 1. Project structure

```
frontend/                 React + Vite PWA (the website and mobile app shell)
  public/                 manifest, icons, service worker, _redirects, _headers
  src/lamp/               Golden pendulum lamp (SVG, physics, cord, drag)
  src/pages/              Home, auth pages, student pages, admin pages
  src/lib/                Supabase client, Worker API client, helpers
  src/components/         Shared UI (layout, tables, receipt, CRUD manager)
backend/                  Cloudflare Worker API
  src/index.js            Routes
  src/paystack.js         Paystack API + webhook signature check
  src/supabase.js         Service-role REST helpers + user verification
  wrangler.toml           Worker config
supabase/
  migrations/             Schema + RLS + secure money functions + seed catalog
  make-admin.sql          Promote a registered user to administrator
mobile/                   Capacitor notes for a future Android APK
.github/workflows/        CI (build) and deploy (Cloudflare Pages + Workers)
```

## 2. Prerequisites

- Node.js 20 or newer
- A GitHub repository that you own
- A Supabase project (free tier is enough to start)
- A Cloudflare account (Pages + Workers)
- A Paystack account in **test mode**

## 3. Supabase setup

1. Create a project at <https://supabase.com/dashboard>.
2. Open **Project Settings → API** and copy:
   - Project URL → `VITE_SUPABASE_URL` and Worker `SUPABASE_URL`
   - `anon` public key → `VITE_SUPABASE_ANON_KEY`
   - `service_role` secret key → Worker secret `SUPABASE_SERVICE_ROLE_KEY`
     (**backend only — never put this in the frontend**)
3. Run the migrations. Either paste the two files in `supabase/migrations/`
   into the Supabase SQL editor in order, or use the Supabase CLI:

   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

4. Open **Authentication → Providers → Email** and make sure Email is enabled.
   Keep **Confirm email** enabled so new students must verify their address.
5. Open **Authentication → URL Configuration** and add:
   - Site URL: `https://<your-pages-project>.pages.dev` (or your custom domain)
   - Redirect URLs: `https://<your-pages-project>.pages.dev/auth/callback`,
     `https://<your-pages-project>.pages.dev/reset-password`,
     and the same two URLs on `http://localhost:5173` for local work.

The migrations create all tables, foreign keys, indexes, Row Level Security
policies, the sign-up trigger (profile + student + wallet), the result grade
trigger, and the secure money functions (`pay_fee_with_wallet`,
`settle_paystack_payment`, `fail_payment`). Those money functions can only be
called with the service role — the Worker.

### First administrator

Every new account is a student. To create an administrator:

1. Register an account in the app and verify the email.
2. In the Supabase SQL editor run `supabase/make-admin.sql`, replacing the
   email address with your own:

   ```sql
   select public.make_first_admin('you@example.com');
   ```

   That helper is a one-time bootstrap defined in the file itself. After it
   succeeds, no further admin promotion needs to run. Additional admins can be
   added by inserting into `administrators` and setting `profiles.role='admin'`
   while signed in as an existing admin.

## 4. Paystack test mode

1. In the Paystack dashboard switch to **Test Mode** and open
   **Settings → API Keys & Webhooks**.
2. Copy the **Test Secret Key** (`sk_test_...`) and **Test Public Key**
   (`pk_test_...`).
3. Put the secret key in the Worker secret `PAYSTACK_SECRET_KEY`. The Worker
   refuses a live key (`sk_live_...`) while `PAYSTACK_MODE = "test"`.
4. The test public key is optional for the redirect checkout; it can be set as
   `VITE_PAYSTACK_PUBLIC_KEY` for future Paystack inline checkout.
5. Add the webhook URL in Paystack:
   `https://<your-worker>.workers.dev/api/webhooks/paystack`
6. Test cards: Paystack test mode accepts the test cards shown in its docs
   (for example `4084 0840 8408 4081`, any future expiry, CVV `408`, PIN
   `0000`, OTP `123456`). No real money is collected.

Payment flow:

- **Wallet funding**: frontend calls the Worker → Worker creates a `pending`
  payment and a Paystack transaction → student pays on Paystack → Paystack
  redirects to `/payment/callback?reference=...` → frontend calls the Worker
  verify endpoint → Worker calls Paystack verify, checks the amount, then calls
  `settle_paystack_payment` which locks the payment row, credits the wallet and
  writes the ledger entry once.
- **Paystack webhook**: `POST /api/webhooks/paystack` checks the
  `x-paystack-signature` HMAC-SHA512, then settles the same payment
  idempotently. A duplicate callback or webhook never credits twice.
- **School fee**: paid from the wallet (atomic debit in
  `pay_fee_with_wallet`) or through Paystack. A second successful payment for
  the same fee is blocked by a function check and a partial unique index.

## 5. Local development

```bash
# Frontend
cd frontend
cp .env.example .env.local        # fill in your Supabase URL, anon key, API URL
npm install
npm run dev                       # http://localhost:5173

# Backend Worker (second terminal)
cd backend
cp .dev.vars.example .dev.vars    # fill in Supabase service key + Paystack test key
npm install
npm run dev                       # http://localhost:8787
```

Set `VITE_API_BASE_URL=http://localhost:8787` in `frontend/.env.local` while
developing locally. Add `http://localhost:5173` to `ALLOWED_ORIGINS` in
`backend/.dev.vars`.

## 6. Deploying

### Backend — Cloudflare Workers

```bash
cd backend
npx wrangler login
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put PAYSTACK_SECRET_KEY
# Edit wrangler.toml [vars]: APP_URL, ALLOWED_ORIGINS, PAYSTACK_MODE
npm run deploy
```

### Frontend — Cloudflare Pages

Option A (dashboard, automatic from GitHub):
- Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**
- Pick your GitHub repository
- Build command: `npm run build`
- Build output directory: `frontend/dist`
- Root directory: `frontend`
- Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
  `VITE_API_BASE_URL`, `VITE_PAYSTACK_PUBLIC_KEY` (optional),
  `VITE_PAYSTACK_MODE=test`

Option B (GitHub Actions): create the Pages project once (dashboard → Workers
& Pages → Create → Pages → Direct Upload, name it `aurelia-university`, or run
`npx wrangler pages project create aurelia-university --production-branch main`),
then add the repository secrets below and push to `main`. The workflow
`.github/workflows/deploy.yml` builds the frontend, deploys it with
`wrangler pages deploy --project-name=aurelia-university` and deploys the Worker.
The project name in `backend/wrangler.toml` and the workflow can be changed if
you pick a different name.

| GitHub secret | Where to get it |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens → Edit Cloudflare Workers template (add Cloudflare Pages: Edit) |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID |
| `VITE_SUPABASE_URL` | Supabase project settings |
| `VITE_SUPABASE_ANON_KEY` | Supabase project settings |
| `VITE_API_BASE_URL` | Your Worker URL, e.g. `https://aurelia-university-api.<subdomain>.workers.dev` |
| `VITE_PAYSTACK_PUBLIC_KEY` | Paystack test public key (optional) |
| `PAYSTACK_SECRET_KEY` | Paystack test secret key (Worker secret, not in code) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (Worker secret) |
| `SUPABASE_URL` | Supabase project URL |

`ALLOWED_ORIGINS` in `backend/wrangler.toml` must list your Pages URL and any
custom domain. `APP_URL` must be your Pages URL so Paystack returns students to
`/payment/callback`.

Never commit `.env`, `.dev.vars` or real keys. The included `.gitignore` blocks
them.

### Custom domain

In Cloudflare Pages → your project → **Custom domains**, add your domain and
follow the DNS instructions. Then update the Supabase redirect URLs, the
Worker `APP_URL`/`ALLOWED_ORIGINS`, and the Paystack callback/webhook settings.

## 7. PWA and Android

The frontend is an installable PWA: `public/manifest.webmanifest`, icons under
`public/icons/`, a splash/theme screen and an offline service worker. On
Android Chrome use **Add to Home screen / Install app**.

`mobile/README.md` describes packaging the same build as an Android APK with
Capacitor. The APK build is not done here — it needs Android Studio on your
machine.

## 8. Testing checklist

- Lamp: starts OFF, shows "Switch on the light to enter.", pull cord or tap
  toggles ON/OFF, drag the lamp head or pull the cord to swing, works with
  touch and mouse.
- Sign up with a new email → verification email arrives → link opens the app →
  sign in → student dashboard.
- Wallet: fund with a Paystack test card → redirected back → balance updates
  once → receipt available.
- Duplicate protection: reload the callback URL or resend the webhook → no
  second credit.
- School fee: pay from wallet (balance must cover it) and with Paystack test
  card; a paid fee shows a receipt and cannot be paid twice.
- Courses: register courses for the current semester; duplicates are ignored;
  registered list prints.
- Results: sign in as admin, upload a result and publish it; the student sees
  only published results and the correct GPA/CGPA.
- Admin access: a student account that opens `/admin` is redirected away, and
  Row Level Security blocks cross-student reads.
