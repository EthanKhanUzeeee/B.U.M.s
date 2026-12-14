# BUMs

BUMs is a personal money app for a busy college student. It keeps one live balance across cash, bank accounts and e-wallets, logs everyday spending in one tap, protects savings goals with "jars", and runs a 60-second evening check-in so nothing slips through. All amounts are in Philippine pesos.

## Step 0: Install the tools (one time only)

Install Node.js 26 or newer from https://nodejs.org, then turn on pnpm:

```powershell
corepack enable
```

### Check everything installed

```powershell
node --version
```

```powershell
pnpm --version
```

## Step 1: Download this project

```powershell
git clone https://github.com/EthanKhanUzeeee/BUMs.git
```

```powershell
cd BUMs
```

## Step 2: Set up the database (Google Sheets)

BUMs saves data on your device first and syncs it to a Google Sheet called "BUMs Data" that the app creates in your Drive. You only set up the Google sign-in once:

1. Open https://console.cloud.google.com and create a project named `bums`.
2. Go to **APIs & Services → Library** and enable **Google Sheets API** and **Google Drive API**.
3. Go to **OAuth consent screen**: choose External, keep it in **Testing**, and add your own Google email as the only test user.
4. Go to **Credentials → Create credentials → OAuth client ID → Web application**.
5. Under **Authorized JavaScript origins** add `http://localhost:5173` (and your Render URL later).
6. Copy the client ID into `frontend/.env` (see Step 3).

## Step 3: Start the frontend (the website)

```powershell
cd frontend
```

```powershell
pnpm install
```

```powershell
Copy-Item .env.example .env
```

Open `.env` and paste your client ID after `VITE_GOOGLE_CLIENT_ID=`. Then:

```powershell
pnpm dev
```

## Step 4: Open the website 🎉

Go to http://localhost:5173. On your phone, open the deployed site and choose **Add to Home Screen** to install it like an app.

## Words you'll see

- **Free to spend:** your total balance minus the money reserved in jars.
- **Jar:** a savings goal. Money stays in your accounts; the jar only reserves it.
- **Preset:** a one-tap button for an expense you make often, like lunch or a jeep ride.
- **Ledger:** the list of every entry. Balances are calculated from it.
- **Check-in:** a short evening review of the day and one or two account balances.
- **Need / Want:** the tag on each category; trade-off alerts only fire for wants.

## Put it online

BUMs is live at **https://bums-kvfg.onrender.com** (Render static site `bums`, defined in `render.yaml`).

- **Redeploy:** push to `main`; Render rebuilds automatically.
- **Settings:** `VITE_GOOGLE_CLIENT_ID` is set in the Render dashboard (bums → Environment). Changing it needs a redeploy.
- **Google sign-in:** `https://bums-kvfg.onrender.com` must be in your OAuth client's Authorized JavaScript origins.
- **Phone:** open the URL in Chrome or Safari and choose **Add to Home Screen**.

## Using Claude Code?

Open the WebAgent folder and name the project, for example `projects/bums: add a dark mode toggle`. The plan lives in `.work/plan.md` and the data shapes in `.work/api-contract.md`.
