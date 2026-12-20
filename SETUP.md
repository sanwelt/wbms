# Setup: 1 GitHub repo (2 websites) + 1 Firebase project + your Razorpay payment page

Flow
1. Sales website (website/index.html): all "Buy now" buttons open YOUR Razorpay payment page. Razorpay collects and keeps the
   customer details (name, email, company).
2. After payment, Razorpay redirects the customer to the download website (website/download/) and tells Firebase.
   Firebase saves the paid email as a license.
3. Download website: customer downloads the software and clicks "Generate activation key". Firebase checks the email,
   creates the key, stores it, and emails it to that address.
4. In the extension the customer enters email + key. Firebase checks both. Only that email can use it, on 1 computer.

Folders
  website/    upload its CONTENTS to GitHub (index.html = sales website, download/ = download website)
  firebase/   deployed to Firebase (database + server code)
  extension/  Chrome extension source

Steps
1. Razorpay payment page: set the price to exactly Rs 1999, make Email a required field, and set the redirect / after-payment
   link to https://YOURNAME.github.io/REPO/download/ . Copy the page's public link.
2. Sales website: open website/index.html, find  const PAY_URL = "..."  near the top and paste your payment page link.
   This one line feeds every Buy button.
3. Gmail app password (sends emails): Google Account > Security > 2-Step Verification on > App passwords > create.
4. Firebase: create a project, enable Firestore (production mode), upgrade to the Blaze plan.
5. Edit the CFG block at the top of firebase/functions/index.js (your name, download page URL).
6. In a terminal inside the firebase folder:
     npm install -g firebase-tools
     firebase login
     firebase use --add
     cd functions && npm install && cd ..
     firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET  (any long random text)
     firebase functions:secrets:set SMTP_USER                (your Gmail address)
     firebase functions:secrets:set SMTP_PASS                (the 16-letter app password)
     firebase deploy
   Copy the 2 URLs it prints: razorpayWebhook and license.
7. Razorpay > Settings > Webhooks > add the razorpayWebhook URL, the same secret text, event payment.captured.
8. Paste the license URL into:  website/download/index.html (LICENSE_URL)  and  extension/config.js (LICENSE_URL).
   In extension/config.js also set BUY_URL (sales page) and KEY_URL (download page).
9. Rebuild the extension zip: rename extension to bulk-wa-ext, zip it as bulk-whatsapp-sender-v2.1.zip,
   put it in website/download/ (replace the old one).
10. GitHub: one public repo, upload the CONTENTS of website/, Settings > Pages > Branch main > Save.
    Sales = https://YOURNAME.github.io/REPO/   Download = https://YOURNAME.github.io/REPO/download/
11. Test with Razorpay test mode, then go live.

Notes
- Any Razorpay payment of exactly Rs 1999 (INR) creates a license. Do not sell another product at Rs 1999 on the same account.
- Firestore > licenses holds paid customers (email, name, key, computer). Customer details also stay in your Razorpay dashboard.
- Block a customer: licenses > email > status = "revoked". Move computer: empty devices. Allow 2 computers: maxDevices = 2.
- Install the extension with Chrome > Load unpacked from an unzipped folder. Never open sender.html directly.
