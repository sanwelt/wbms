# Setup (about 15 minutes, no coding tools, all free)

**How it works:** customer opens your download page → downloads and installs the extension → types their email → the page creates a key like `AB2F-C56H-23TR-LO8K-SN3T`, saves email + key in Firebase and shows it with a **Copy** button → customer enters email + key in the extension → the extension checks Firebase → full access.

Everything uses free Firebase features (no paid plan, no Cloud Functions, no emails to send).

## 1. Firebase (console.firebase.google.com)
1. **Add project** (any name). Skip Google Analytics.
2. **Build > Firestore Database > Create database** > production mode > pick a location (e.g. asia-south1).
3. **Build > Authentication > Get started > Email/Password > Enable.** Then **Users > Add user**: your admin email + a strong password.
4. **Authentication > Settings > Authorized domains > Add domain**: the domain that hosts your pages (e.g. `sanwelt.github.io`).
5. **Project settings (gear) > Your apps > Web (`</>`)** > register app > copy `apiKey` and `projectId` (and the `firebaseConfig` block).

## 2. Database rules
Open `firestore.rules`, change `YOUR_ADMIN_EMAIL@gmail.com` to your admin email from step 3, then copy the whole file into **Firestore Database > Rules** and click **Publish**.

## 3. Edit the three files (find the "EDIT" comments)
- `download/index.html`: `firebaseConfig`, `SUPPORT_EMAIL`
- `admin/index.html`: `firebaseConfig`
- `extension/config.js`: `apiKey`, `projectId`, `supportEmail`
Then **zip the contents of the `extension` folder** (select everything inside it > Send to > Compressed folder) and name it `whatsapp-assistant-extension.zip`. Put that zip **next to** `download/index.html` (replacing the sample one).

## 4. Upload the pages
Upload the `download` and `admin` folders to your website (e.g. your GitHub Pages repo, same place as the current `download` folder). Open the download page, enter a test email, and check the key appears and **Copy key** works. In Firebase you will see it in **Firestore Database > customers**.

## 5. Test the extension
Unzip the extension, Chrome > `chrome://extensions` > Developer mode > Load unpacked. Open it, enter the test email + key > Activate > accept the notice. It should open the sender.

## Admin page (`/admin/`)
Log in with the admin email. You see every email and key, when it was created and activated. Buttons: **Suspend / Revoke / Activate** (the extension stops working at its next check: when opened, and every 30 minutes), **Reset computer** (customer changed PC), **Delete**, **Create a key for an email**, **Export CSV**. Click a key to copy it.

## What to know (honest limits)
- **Anyone who types an email on the download page gets a key.** There is no payment check in this simple version. If you sell the software, anyone who finds the page can get it free. When you want to restrict it, tell me and I will add a "registered emails only" check (admin adds paid emails; others are refused).
- The key for an email can be shown to anyone who types that email on the page. Treat the key as a convenience lock, not a secret.
- A key locks to the first computer that activates it (stored in Firebase). Someone can only move it if you press **Reset computer**. A technically skilled user could still edit their own copy of the extension; no browser extension can fully prevent that.
- Extension, page and admin were tested here with simulated Firebase responses (key format, activation, wrong key, suspend, second computer, reset). **Not tested against a live Firebase project**, so do step 4 and 5 once after setup. The database rules were reviewed but could not be run here; if the page shows "Could not save your key", check the Rules tab for errors and that `YOUR_ADMIN_EMAIL` was changed.
- Messages open as WhatsApp click-to-chat links and the customer presses Send (no automatic sending). Use only for people who agreed to receive messages.
