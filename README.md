# B.U.M.s

B.U.M.s (Budget, Understanding, and Management system) is a personal money app for a busy college student. It keeps one live balance across cash, bank accounts and e-wallets, logs everyday spending in one tap, protects savings goals with "jars", and runs a 60-second evening check-in so nothing slips through. All amounts are in Philippine pesos.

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

## Step 2: Know where your data is saved

There is no database to set up and no account to create. BUMs saves everything on the device you use it on, inside the browser. Your phone and laptop do not share data.

- **Keep it safe:** open **Settings > Backup** and tap **Export backup** to download a `.json` file. Clearing your browser's site data erases BUMs, so export now and then.
- **Move it to another device:** send that file to the other device, open **Settings > Backup** there and import it. Importing replaces all data on that device.

## Step 3: Start the frontend (the website)

```powershell
cd frontend
```

```powershell
pnpm install
```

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

