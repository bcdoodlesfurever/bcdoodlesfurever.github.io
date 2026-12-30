# Turning on shared sync (Kevin + Krista)

Right now the tracker keeps records in one browser on one device. After this
one-time setup (about 15 minutes), Kevin and Krista sign in on their own
phones and see the **same** records: dogs, litters, puppies, leads, deposits,
guardians — everything. Changes made on one phone show up on the other.

Cost: **free.** This uses Firebase's free "Spark" plan. A kennel tracker's
worth of records is far below the free limits, and no credit card is needed.
Do not upgrade to a paid plan if the console offers one — it isn't needed.

You need: a computer (easier than a phone for this), and the Google account
that will own the project (Kevin's is fine).

> **Use a new Firebase project for the dogs.** Kristally Klean already has
> its own Firebase project (`kristally-klean`). Keep them separate: if you
> paste the tracker rules into the cleaning project you would wipe out the
> cleaning site's security rules. A second free project costs nothing.

## Step 1 — Create the Firebase project

1. Go to <https://console.firebase.google.com> and sign in.
2. **Add project** → name it `bc-doodles-kennel` → Continue.
3. Google Analytics: turn it **off** (not needed) → **Create project**.
4. Wait for it to finish, then **Continue**.

## Step 2 — Register the web app and copy the config

1. On the project home page, click the **`</>`** (Web) icon.
2. Nickname: `kennel-tracker`. Do **not** tick Firebase Hosting. → **Register app**.
3. Firebase shows a block of code with values like `apiKey: "AIza…"`.
   You only need those six values. Keep this tab open.
4. Open `sync-config.js` in this tracker folder and paste each value between
   the quotes, replacing the `PASTE_…` placeholders:

   | In Firebase | Goes into |
   |---|---|
   | `apiKey` | `apiKey` |
   | `authDomain` | `authDomain` |
   | `projectId` | `projectId` |
   | `storageBucket` | `storageBucket` |
   | `messagingSenderId` | `messagingSenderId` |
   | `appId` | `appId` |

   These values are not a password — every visitor's browser sees them.
   Your records are protected by the security rules in Step 5, which only
   allow your two accounts in.
5. Click **Continue to console**.

## Step 3 — Turn on email/password sign-in

1. Left menu: **Build → Authentication** → **Get started**.
2. **Sign-in method** tab → **Email/Password** → turn on the first switch
   (Email/Password) → **Save**. Leave "Email link" off.

## Step 4 — Create your two accounts, then lock sign-up

1. Still in Authentication: **Users** tab → **Add user**.
   - Email: `kevinkelly18@gmail.com`, set a strong password → **Add user**.
   - Repeat for `krista0509@hotmail.com` with Krista's password.
   - These must match the emails in `firestore.rules` exactly. If either of
     you will sign in with a different email, change it in `firestore.rules`
     before Step 5.
2. **Settings** tab → **User actions** → **uncheck "Enable create (sign-up)"**
   → Save. This stops strangers from registering accounts. You two already
   have yours, so sign-in still works.

## Step 5 — Create the database and publish the security rules

1. Left menu: **Build → Firestore Database** → **Create database**.
2. Choose **Start in production mode** → Next. Location: pick the one closest
   to BC (for example `northamerica-northeast1` or `us-west1`) → **Enable**.
   (Production mode starts locked down — that's what we want. The rules in
   the next step open it to exactly two people.)
3. **Rules** tab → delete everything in the editor → paste in the entire
   contents of `firestore.rules` from this tracker folder → **Publish**.
4. Double-check the two emails in the published rules are yours. From now on,
   nobody else — signed in or not — can read buyer names, phone numbers, or
   deposits.

## Step 6 — Allow the tracker website to sign in

1. **Authentication → Settings → Authorized domains → Add domain**.
2. Add: `bcdoodlesfurever.github.io`

## Step 7 — Publish the updated tracker files

Upload these files to the `bc-doodles-kennel-tracker/` folder of the
`bcdoodlesfurever.github.io` GitHub repo (same way previous updates went up):

- `index.html` (updated)
- `app.js` (updated)
- `sync.js` (new)
- `sync-config.js` (new — with your pasted values from Step 2)

`firestore.rules` and this guide can go up too, for safekeeping; they don't
affect the live site. Wait a minute for GitHub Pages to refresh.

## Step 8 — First sign-in (order matters, once)

Do this on **the device that already has your real records first**:

1. Open the tracker → **Backup** page → under **Shared sync**, sign in.
   Your records upload to the shared copy automatically.
2. On the other phone (Krista's), open the tracker → **Backup** → sign in
   with her account. The shared records download automatically.
3. Test it: add a test lead on one phone; it should appear on the other
   within a few seconds. Then delete the test lead.

If a device already has records **and** the shared copy has records, the
tracker asks before combining them — choose **Merge** to combine (nothing is
deleted) or Cancel to change nothing and decide later. It never overwrites
silently.

## Day to day

- Stay signed in on both phones; sync is automatic. The bar at the top of
  the tracker shows **Synced**, **Syncing…**, or **Local only**.
- No signal? Keep working — records save on the phone and sync when you're
  back online.
- Still download a backup from the Backup page now and then. Sync protects
  against a lost phone; a backup file protects against everything else.
- Forgot a password? Use **Forgot password** on the Backup page sign-in form.
- To remove someone's access later: delete their user in
  **Authentication → Users**, and remove their email from the rules
  (Firestore → Rules → Publish).

## If something doesn't work

- **"Email/password sign-in is not turned on"** — Step 3 wasn't saved.
- **"This account is not on the allowlist"** — the sign-in email doesn't
  match `firestore.rules`, or the rules weren't published (Step 5).
- **Sign-in works but nothing syncs** — check `sync-config.js` values were
  pasted and the updated files were uploaded (Steps 2 and 7), and that
  `bcdoodlesfurever.github.io` is an authorized domain (Step 6).
- **Top bar still says "Local only"** — the live site is still serving the
  old files; wait a few minutes after uploading, then refresh.
