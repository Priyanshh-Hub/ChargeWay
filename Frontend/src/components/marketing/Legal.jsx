import React from 'react';
import { Link } from 'react-router-dom';
import usePageMeta from '../../hooks/usePageMeta';
import { MarketingNav, MarketingFooter } from './MarketingChrome';
import { Wrap, BetaNote } from './Shared';
import { COMPANY, LEGAL_LINKS } from '../../config/siteConfig';

const who = () => COMPANY.legalName || "ChargeWay (legal entity name to be confirmed)";

// These describe how the ChargeWay beta actually behaves. They are DRAFTS for a
// lawyer to review, not legal advice. Fill the business details in config/siteConfig.js.
const PAGES = {
  privacy: { title: "Privacy policy", slug: "privacy", sections: [
    ["What we collect", ["Account details: name, email, phone number and password (stored hashed).", "Vehicle details you add: registration number, make and model, connector type.", "Booking and session records: station, charger, time, energy used, cost and payment method.", "Payment status. Card, UPI and bank details are handled by Razorpay and are not stored on ChargeWay servers.", "Technical data such as device type and error logs, used to keep the service running."]],
    ["How we use it", ["To run bookings, check-ins, charging sessions, invoices and refunds.", "To show station managers and partners the activity at their own stations.", "To prevent fraud and abuse, and to meet legal and tax obligations.", "To contact you about your bookings, faults you reported and your account."]],
    ["Who sees it", ["Station managers see the bookings and vehicle numbers at their own stations.", "Payment processor: Razorpay processes online payments under its own policy.", "We do not sell your personal data."]],
    ["Your choices", ["You can view and update your profile in the app.", `You can ask us to correct or delete your data by writing to ${COMPANY.supportEmail}. Some records, such as invoices, must be kept for the period the law requires.`]],
    ["Retention and security", ["We keep account and booking data while your account is active and for the period required by law afterwards.", "We use access controls, encrypted connections and hashed passwords. No system is perfectly secure, so please use a strong password."]],
  ]},
  terms: { title: "Terms of use", slug: "terms", sections: [
    ["The service", ["ChargeWay is a marketplace and software platform that lets you find, book and pay for EV charging at ChargeWay-owned and partner stations.", "This is a beta. Features, prices and availability can change, and the service may be interrupted."]],
    ["Your account", ["You must give accurate information and keep your login secure.", "You are responsible for activity under your account."]],
    ["Bookings and sessions", ["A booking holds a charger for a slot. Your session starts when station staff verify your check-in PIN.", "A held slot is released after a grace period if you do not arrive.", "Use chargers only with a compatible vehicle and follow the station's safety instructions."]],
    ["Fair use", ["Do not misuse chargers, tamper with equipment or attempt to bypass payment.", "We may suspend accounts that put people, equipment or other riders at risk."]],
    ["Liability", ["Charging happens at stations run by us or by partners. To the extent the law allows, we are not liable for indirect loss, and our total liability for a booking is limited to the amount you paid for it.", "Nothing here limits rights you have under Indian consumer law."]],
    ["Changes and contact", [`We may update these terms. Material changes will be shown in the app. Questions: ${COMPANY.supportEmail}.`]],
  ]},
  "refund-policy": { title: "Cancellation and refund policy", slug: "refund-policy", sections: [
    ["Cancelling a booking", ["You can cancel before charging starts.", "If you paid online, the amount you paid is refunded to the original payment method."]],
    ["If you don't show up", ["A booking you paid for online and did not use is refunded in full.", "The slot is released after a grace period so another rider can use the charger."]],
    ["Ending a session early", ["You pay only for the energy you used, plus any platform fee shown at booking.", "If you paid in advance, the unused part is refunded."]],
    ["No idle or late fees", ["ChargeWay does not charge idle or late fees in this beta."]],
    ["When refunds arrive", ["We start the refund straight away. The time it takes to reach your account depends on your bank or UPI app and is outside our control, but it commonly takes a few business days.", `If a refund hasn't arrived after 7 business days, write to ${COMPANY.supportEmail} with your booking ID.`]],
    ["Faulty chargers", ["If a charger fails during your session, report the fault from the station page. We will review the session and refund any amount you should not have paid."]],
  ]},
  "payment-terms": { title: "Payment terms", slug: "payment-terms", sections: [
    ["How you pay", ["Online by UPI, through Razorpay.", "Or in cash at the station, where the station offers it."]],
    ["What you see before you pay", ["Energy price per kWh, any platform fee and any time-of-use adjustment. Prices are calculated by our server, not your device."]],
    ["Online payments", ["Payments are processed by Razorpay. A successful payment is confirmed to you in the app. If money is debited but the booking is not confirmed, it is refunded automatically or after review.", "Payment details are handled by Razorpay. ChargeWay does not store your card or UPI credentials."]],
    ["Cash payments", ["Cash bookings are settled at the station at the end of the session."]],
    ["Taxes and invoices", ["You receive an invoice for each completed session. Tax is charged as the law requires."]],
  ]},
  "settlement-policy": { title: "Partner invoicing and settlement policy", slug: "settlement-policy", sections: [
    ["Who this covers", ["Franchise, site-host and managed-station partners with an active revenue-share agreement."]],
    ["How settlements work", ["A statement covers one period: weekly, monthly or quarterly as set in your agreement.", "It lists completed, paid sessions at your station in that period, the energy revenue, ChargeWay's share and what is owed to you or to us.", "Each session is included in exactly one statement."]],
    ["Timing", ["Statements are generated automatically after each period closes. An Admin reviews a statement before it is issued, and payment follows the terms of your agreement."]],
    ["Disputes", [`If you disagree with a statement, write to ${COMPANY.supportEmail} within the period set in your agreement. We will review it and correct any error in the next statement or an adjustment.`]],
  ]},
};

const Legal = ({ page }) => {
  const p = PAGES[page];
  usePageMeta(p.title, `${p.title} for the ChargeWay platform.`);
  return (
    <div className="min-h-screen bg-[#050807] text-white">
      <MarketingNav />
      <article className="max-w-3xl mx-auto px-6 pt-32 pb-20">
        <h1 style={{ fontSize: "clamp(2rem,4.5vw,3.2rem)" }} className="leading-[1.05]">{p.title}</h1>
        <p className="text-sm text-slate-500 mt-3 mb-6">Operated by {who()} · Last updated {COMPANY.lastUpdated}</p>
        <BetaNote>Beta draft. This text describes how the beta works and must be reviewed by a qualified lawyer before launch. Business details are filled in from <code>config/siteConfig.js</code>.</BetaNote>
        <div className="mt-10 space-y-9">
          {p.sections.map(([h, items]) => (
            <section key={h}><h2 className="text-white text-2xl mb-3">{h}</h2>
              <ul className="space-y-2 text-slate-300 leading-relaxed pl-5 list-disc marker:text-[#22E07A]">{items.map(i => <li key={i}>{i}</li>)}</ul></section>))}
        </div>
        <nav className="mt-14 pt-6 border-t border-white/10 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Other policies">
          {LEGAL_LINKS.filter(([, to]) => to !== `/${p.slug}`).map(([t, to]) => <Link key={to} to={to} className="text-slate-400 hover:text-white">{t}</Link>)}
        </nav>
      </article>
      <MarketingFooter />
    </div>
  );
};
export default Legal;
