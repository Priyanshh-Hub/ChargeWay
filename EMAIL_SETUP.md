# Email setup (10 minutes, free)

## What Formspree can and cannot do
Your two Formspree forms are wired in and working as a *safety net*:
- OTP form:      https://formspree.io/f/xyewazwg
- Updates form:  https://formspree.io/f/xzerqzrb

On Formspree's **free plan a form only emails the form owner (you)**. Emailing the person who filled it in
("Auto Response") is a paid Professional feature, and the free quota is 50 submissions a month.
So with Formspree alone, **your users will not receive their OTP or their update emails**.

## The free fix for Render: Brevo web API (Formspree stays as the fallback)

**Render's FREE plan blocks SMTP ports 25/465/587 (since Sept 2025), so Gmail/SMTP will NOT work there.** Use Brevo's HTTPS API instead:

1. brevo.com -> sign up (free) -> **Senders, Domains & Dedicated IPs -> Senders -> add your email and verify it** (click the link Brevo emails you).
2. **SMTP & API -> API keys -> Generate a new API key**; copy it.
3. On Render -> Environment add:
       BREVO_API_KEY=<the key>
       BREVO_SENDER_EMAIL=<your verified sender email>
       APP_URL=https://chargewayev.vercel.app
4. Save; Render restarts. Admin -> Email log -> Send test emails to me.

(SMTP variables below only work on a paid Render plan or on your own PC.)

## SMTP alternative (paid hosting / local only)
Pick one and set the 4-5 variables on Render (Environment tab). No domain is needed.

**Gmail (about 500/day)**: Google Account -> Security -> 2-Step Verification ON -> "App passwords" -> create one.
    SMTP_HOST=smtp.gmail.com   SMTP_PORT=587   SMTP_USER=you@gmail.com   SMTP_PASS=<16-char app password>
    EMAIL_FROM=ChargeWay <you@gmail.com>

**Brevo (300/day)**: sign up -> SMTP & API -> create an SMTP key, and verify your sender address.
    SMTP_HOST=smtp-relay.brevo.com   SMTP_PORT=587   SMTP_USER=<Brevo login>   SMTP_PASS=<SMTP key>
    EMAIL_FROM=ChargeWay <your verified sender>

Also set `APP_URL=https://<your-vercel-app>` so links in emails point to your site.

## Check it works
Sign in as Admin -> **Email log** -> **Send test emails to me**. A green banner means users now get emails.
If the banner is amber, SMTP is not set (or wrong); the log shows the exact error.

## How it behaves
- Sign-up: 6-digit code (10 min, 5 tries, 45 s resend, single use) before the account is created.
- Every admin action (enquiry stage change, station approve/reject, pause/restore a user, settlement approve/paid/void,
  agreement activate/end) opens a **draft email**; send it as is, edit it, or apply the action without emailing.
- Automatic notices: enquiry received, station application received, welcome after sign-up.
- Every email is recorded in Admin -> Email log (codes are never stored).
