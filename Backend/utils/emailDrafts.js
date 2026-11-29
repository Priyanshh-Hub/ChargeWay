/**
 * Ready-to-send email drafts for every admin action and every automatic notice.
 * Tone: warm, plain, professional. No promises about prices, timelines or hardware
 * (ChargeWay does not sell charging hardware; see models/FranchiseLead.js).
 *
 * buildDraft(event, ctx) -> { subject, body, cta? }
 *   body is PLAIN TEXT; blank line = new paragraph. The admin can edit it before it is sent.
 */
const appUrl = () => process.env.APP_URL || "http://localhost:5173";
const first = (name) => String(name || "there").trim().split(/\s+/)[0] || "there";
const sign = (ctx) => ctx.adminName ? `Warm regards,\n${ctx.adminName}\nChargeWay Partner Team` : "Warm regards,\nThe ChargeWay Partner Team";
const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const MODEL_LABEL = { franchise: "franchise", siteHost: "site-host", managed: "managed-charging", independent: "independent-partner", other: "partnership" };

// What each pipeline stage means to the person waiting, and what happens next.
const STAGES = {
  New: {
    subject: "We've received your ChargeWay enquiry",
    lines: (c) => [
      `Thank you for your interest in partnering with ChargeWay${c.city ? ` in ${c.city}` : ""}. Your enquiry has reached our team and we're glad you reached out.`,
      "Someone from the partner team will read your details and get in touch soon to introduce themselves and answer your questions. There's nothing you need to do right now.",
    ],
  },
  Contacted: {
    subject: "We've reached out about your ChargeWay enquiry",
    lines: () => [
      "Our team has now been in touch about your enquiry. If you haven't heard from us yet, please check your phone and your spam folder, or simply reply to this email and we'll call at a time that suits you.",
      "Next, we'll take a closer look at your site and goals to see how best we can work together.",
    ],
  },
  Qualified: {
    subject: "Good news: your enquiry has moved forward",
    lines: () => [
      "Good news: after our first conversation, your enquiry has moved to the next stage. Your site and plans look like a promising fit for ChargeWay.",
      "Our next step is a closer look at the location (space, power availability and access). We'll let you know what we need from you, so please keep your site details handy.",
    ],
  },
  "Site Evaluation": {
    subject: "Your site evaluation is under way",
    lines: () => [
      "We've started evaluating your site, looking at parking space, available electrical load, access for vehicles and the surrounding demand.",
      "We may ask for a few photos or documents (for example, your electricity load details). Sharing them early helps us move quickly. We'll update you as soon as the evaluation is complete.",
    ],
  },
  "Commercial Proposal": {
    subject: "Your ChargeWay commercial proposal",
    lines: () => [
      "Thank you for your patience. We're now at the stage of preparing, or sharing, a commercial proposal that sets out how the partnership would work, including revenue sharing and responsibilities on both sides.",
      "Please read it at your own pace and note any questions. We're happy to walk you through every line.",
    ],
  },
  Agreement: {
    subject: "Next step: your partnership agreement",
    lines: () => [
      "We're pleased to say your enquiry has reached the agreement stage. We'll share the partnership terms for your review, and we'll set up your ChargeWay partner account so you can follow everything in one place.",
      "Watch your inbox for an invitation to activate your account. If anything in the agreement is unclear, just ask and we'll explain it.",
    ],
  },
  Investment: {
    subject: "Update: moving into the investment stage",
    lines: () => [
      "Your project has moved into the investment and arrangements stage, where the commercial steps are finalised so that set-up can begin.",
      "We'll stay in touch on each step so you always know what's pending and from whom.",
    ],
  },
  Installation: {
    subject: "Your charging site is moving to installation",
    lines: () => [
      "Great progress: your site is now at the installation stage. Our team will coordinate with you on the practical details so the work is smooth and safe.",
      "If you have a preferred time for site visits, or anything we should know about access, please reply and let us know.",
    ],
  },
  Inspection: {
    subject: "Your charging site is at the inspection stage",
    lines: () => [
      "Installation is done, and your site is now being inspected to make sure everything is safe and ready for drivers.",
      "If anything needs attention we'll tell you straight away and agree the next steps together. Otherwise, you're close to launch.",
    ],
  },
  Launch: {
    subject: "Almost there: your station is preparing to launch",
    lines: (c) => [
      `Exciting news: ${c.stationName ? `"${c.stationName}"` : "your station"} is in the launch stage. We're completing the last set-up checks before drivers can find and book it on ChargeWay.`,
      "You can already sign in to your partner dashboard to review your station details, chargers and pricing.",
    ],
  },
  Operating: {
    subject: "Congratulations: you're live on ChargeWay",
    lines: (c) => [
      `Congratulations! ${c.stationName ? `"${c.stationName}"` : "Your station"} is live, and drivers can now find, book and charge with you.`,
      "Your dashboard shows bookings, earnings and station health in real time. If you ever need help, just reply to this email. We're glad to have you as a partner.",
    ],
  },
  Closed: {
    subject: "An update on your ChargeWay enquiry",
    lines: (c) => [
      "Thank you for the time and interest you put into your enquiry. We've closed it for now" + (c.reason ? `: ${c.reason}` : ", as we aren't able to take it further at the moment") + ".",
      "This isn't a final door. If your plans change or you have a new site in mind, you're always welcome to get in touch again, and we'll be happy to look at it afresh.",
    ],
  },
};

const DRAFTS = {
  "lead.stage": (c) => {
    const s = STAGES[c.stage] || STAGES.Contacted;
    return { subject: s.subject, body: [`Hi ${first(c.name)},`, ...s.lines(c), sign(c)].join("\n\n"), cta: c.stage === "Launch" || c.stage === "Operating" ? { label: "Open my dashboard", url: `${appUrl()}/login` } : undefined };
  },
  "lead.received": (c) => ({
    subject: "Thanks for your interest in ChargeWay",
    body: [`Hi ${first(c.name)},`,
      `Thank you for your ${MODEL_LABEL[c.interest] || "partnership"} enquiry${c.city ? ` for ${c.city}` : ""}. We've received your details, and our partner team will review them and be in touch.`,
      "Please note this is an enquiry, not a commitment on either side. We'll walk you through the options and answer every question before anything is decided. You'll hear from us by email as your enquiry moves forward.",
      "The ChargeWay Team"].join("\n\n"),
  }),
  "partner.application_received": (c) => ({
    subject: "We've received your station application",
    body: [`Hi ${first(c.name)},`,
      `Thank you for applying to list ${c.stationName ? `"${c.stationName}"` : "your station"} on ChargeWay. Your application is with our team for review.`,
      "Once it's reviewed we'll email you the outcome. Until then the station stays hidden from drivers, so there's nothing you need to do.",
      "The ChargeWay Team"].join("\n\n"),
  }),
  "station.approved": (c) => ({
    subject: `Approved: ${c.stationName || "your station"} is live on ChargeWay`,
    body: [`Hi ${first(c.name)},`,
      `Great news: ${c.stationName ? `"${c.stationName}"` : "your station"} has been approved and is now live on ChargeWay. Drivers can find it and book a charger straight away.`,
      "You can manage chargers, pricing and bookings from your partner dashboard. If you'd like help with anything, just reply to this email.",
      sign(c)].join("\n\n"),
    cta: { label: "Open my dashboard", url: `${appUrl()}/login` },
  }),
  "station.rejected": (c) => ({
    subject: `Changes needed for ${c.stationName || "your station"}`,
    body: [`Hi ${first(c.name)},`,
      `Thank you for applying to list ${c.stationName ? `"${c.stationName}"` : "your station"}. We've reviewed it and need a few changes before we can approve it.`,
      c.reason ? `What needs attention:\n${c.reason}` : "We'll share the details shortly.",
      "Once you've updated these, let us know and we'll review it again promptly. Thank you for your patience.",
      sign(c)].join("\n\n"),
  }),
  "user.suspended": (c) => ({
    subject: "Your ChargeWay account has been paused",
    body: [`Hi ${first(c.name)},`,
      "We've temporarily paused your ChargeWay account." + (c.reason ? ` Reason: ${c.reason}` : ""),
      "If you think this is a mistake, or you'd like to talk it through, please reply to this email and we'll look into it right away.",
      "The ChargeWay Support Team"].join("\n\n"),
  }),
  "user.restored": (c) => ({
    subject: "Your ChargeWay account is active again",
    body: [`Hi ${first(c.name)},`,
      "Good news: your ChargeWay account is active again, and you can sign in and use it as usual.",
      "Thanks for your patience. If you need anything, just reply to this email.",
      "The ChargeWay Support Team"].join("\n\n"),
    cta: { label: "Sign in", url: `${appUrl()}/login` },
  }),
  "settlement.approved": (c) => ({
    subject: `Statement ${c.number || ""} is ready`.trim(),
    body: [`Hi ${first(c.name)},`,
      `Your statement ${c.number || ""} for ${c.stationName || "your station"} is ready${c.summary ? `: ${c.summary}` : ""}.`,
      "You can review the full breakdown in your dashboard. If anything looks off, you can raise a query there and we'll look into it promptly.",
      sign(c)].join("\n\n"),
    cta: { label: "View statement", url: `${appUrl()}/dashboard` },
  }),
  "settlement.paid": (c) => ({
    subject: `Payment sent for statement ${c.number || ""}`.trim(),
    body: [`Hi ${first(c.name)},`,
      `We've settled statement ${c.number || ""} for ${c.stationName || "your station"}${c.reference ? ` (payment reference: ${c.reference})` : ""}${c.summary ? `: ${c.summary}` : ""}.`,
      "Please allow a little time for it to show in your account. Thank you for being a ChargeWay partner.",
      sign(c)].join("\n\n"),
  }),
  "settlement.void": (c) => ({
    subject: `Statement ${c.number || ""} has been withdrawn`.trim(),
    body: [`Hi ${first(c.name)},`,
      `We've withdrawn statement ${c.number || ""} for ${c.stationName || "your station"}${c.reason ? ` because: ${c.reason}` : ""}. A corrected statement will be issued, so you don't need to do anything.`,
      "Sorry for any confusion. Please reply if you have questions.",
      sign(c)].join("\n\n"),
  }),
  "agreement.activated": (c) => ({
    subject: `Your ChargeWay agreement for ${c.stationName || "your station"} is active`,
    body: [`Hi ${first(c.name)},`,
      `Your revenue-share agreement for ${c.stationName || "your station"} is now active${c.partnerPct != null ? `: you keep ${Math.round(c.partnerPct * 100)}% of energy revenue` : ""}.`,
      "You can see the terms and your earnings in your dashboard. Please get in touch if you'd like to go through anything.",
      sign(c)].join("\n\n"),
  }),
  "agreement.terminated": (c) => ({
    subject: `Your ChargeWay agreement for ${c.stationName || "your station"} has ended`,
    body: [`Hi ${first(c.name)},`,
      `Your agreement for ${c.stationName || "your station"} has been ended${c.reason ? `: ${c.reason}` : ""}.`,
      "We'll follow up separately about any final statement. If you'd like to talk this through, reply to this email and we'll find a time.",
      sign(c)].join("\n\n"),
  }),
  welcome: (c) => ({
    subject: "Welcome to ChargeWay",
    body: [`Hi ${first(c.name)},`,
      "Your email is verified and your ChargeWay account is ready. Find a charger, book a slot and pay for exactly the energy you use.",
      "The ChargeWay Team"].join("\n\n"),
    cta: { label: "Open ChargeWay", url: `${appUrl()}/login` },
  }),
};

const EVENTS = Object.keys(DRAFTS);
function buildDraft(event, ctx = {}) {
  const make = DRAFTS[event];
  if (!make) return null;
  return make(ctx);
}

module.exports = { buildDraft, EVENTS, STAGES, MODEL_LABEL, first, inr };
