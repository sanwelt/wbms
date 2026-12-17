# Setup: 1 GitHub repo (2 websites) + 1 Firebase project

Flow (as in your diagram)
1. Sales website: customer enters name, company, email -> saved in Firebase (orders) -> Razorpay payment (Rs 999).
2. After payment Razorpay confirms to Firebase -> that email becomes a paid license. Customer goes to the download website.
3. Download website: download the software, then click "Generate activation key". Firebase checks the email is a paid
   customer, creates the key, stores it with the customer, and emails it to that email.
4. In the software the customer enters email + key. Firebase checks both. Only that email can use it, on 1 computer.

Folders
  website/            -> upload CONTENTS to your GitHub repo.  index.html = sales website,  download/ = download website
  firebase/           -> deployed to Firebase (the database and the server code)
  extension/          -> Chrome extension source

Setup steps
1. Gmail app password (sends the emails): Google Account > Security > 2-Step Verification on > App passwords > create. Copy the 16 letters.
2. Firebase: create a project, enable Firestore (production mode), upgrade to the Blaze plan.
3. Razorpay: Settings > API Keys > generate TEST keys (Key Id + Key Secret).
4. Edit the CFG block at the top of firebase/functions/index.js (Key Id, your name, download page URL).
5. In a terminal inside the firebase folder:
     npm install -g firebase-tools
     firebase login
     firebase use --add
     cd functions && npm install && cd ..
     firebase functions:secrets:set RAZORPAY_KEY_SECRET      (Razorpay Key Secret)
     firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET  (any long random text)
     firebase functions:secrets:set SMTP_USER                (your Gmail address)
     firebase functions:secrets:set SMTP_PASS                (the 16-letter app password)
     firebase deploy
   Copy the 3 URLs it prints: createOrder, razorpayWebhook, license.
6. Razorpay > Settings > Webhooks > add the razorpayWebhook URL, the same secret text, event payment.captured.
7. Paste URLs:
     website/index.html            CREATE_ORDER_URL = createOrder URL
     website/download/index.html   LICENSE_URL      = license URL
     extension/config.js           LICENSE_URL = license URL, BUY_URL = sales page, KEY_URL = download page
8. Rebuild the extension zip: rename extension to bulk-wa-ext, zip it as bulk-whatsapp-sender-v2.1.zip,
   put it in website/download/ (replace the old one).
9. GitHub: create one public repo, upload the CONTENTS of website/, Settings > Pages > Branch main > Save.
   Sales website = https://YOURNAME.github.io/REPO/    Download website = https://YOURNAME.github.io/REPO/download/
10. Test in Razorpay test mode (card 4111 1111 1111 1111), then switch to live keys, redeploy, and update the webhook.

Installing the extension (customers and you): unzip to a permanent folder, chrome://extensions, Developer mode,
Load unpacked, choose bulk-wa-ext. Never open sender.html directly.

Firebase console > Firestore
  orders     every form submission (name, company, email) with status created / paid
  licenses   paid customers: name, company, email, key, devices
Block a customer: licenses > email > status = "revoked" (software locks within 6 hours).
Move to a new computer: empty devices.  Allow 2 computers: maxDevices = 2.
