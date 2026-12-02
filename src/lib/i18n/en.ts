/**
 * English — canonical customer-facing copy.
 * Lines marked ORIGINAL are carried over verbatim (or near-verbatim) from
 * MK-Jewels-Feedback-FINAL.html. Placeholders use {curly} names.
 */
const en = {
  meta: { code: "en", name: "English", short: "EN", htmlLang: "en" },

  brand: {
    tagline: "Bold, modern, made to shine", // ORIGINAL top strip (brand line, kept in English)
    stripA: "Customer Feedback",
    stripB: "Your Opinion Matters",
    logoAlt: "MK Jewels",
    footer: "MK Jewels · Bandra · Lokhandwala · Zaveri Bazaar · Ahmedabad", // ORIGINAL footer branches
    since: "Since 1999",
    pageTitle: "Your Feedback | MK Jewels",
  },

  language: {
    label: "Language",
    switchTo: "Show this page in {language}",
  },

  intro: {
    greeting: "Dear {name},",
    titleA: "Rate Your", // ORIGINAL "Rate Your Experience"
    titleB: "Experience",
    subtitle: "Just a few taps, no typing!", // ORIGINAL
    founder: "Every response is personally read by our founder, {founder}.", // ORIGINAL (configurable)
  },

  nav: {
    back: "Back",
    progress: "Question {n} of {total}",
    progressRange: "Question {n} of {min}–{max}",
    progressShort: "{n} of {total}",
  },

  questions: {
    nps: "How likely are you to recommend MK Jewels to a friend or family member, based on your experience?",
    loved: "Wonderful! What did you love the most?",
    make10: "Thank you! What would make your experience a perfect 10?",
    issue: "We're sorry. What went wrong during your visit?",
    courtesy: "How would you rate the courtesy and professionalism of our team?",
    occasion: "Any special occasion coming up in the next 6 months?",
    occasionHint: "We will keep the right designs ready and give you early access to new collections", // ORIGINAL hint
    timing: "When is the occasion?",
    source: "How did you first hear about MK Jewels?",
    callback: "Would you like our store manager to call you and make it right?",
    notePromoter: "Would you like to share a few words about your experience?",
    notePassive: "Any remarks or suggestions for us?",
    noteDetractor: "Anything else you would like to tell us?",
    noteHint: "Optional — you can skip this",
    notePlaceholder: "Write in any language you like",
  },

  options: {
    loved: { designs: "Designs & collection", staff: "Staff & service", value: "Price & value", trust: "Trust & purity" },
    make10: { more_designs: "More design options", pricing: "Better pricing / offers", faster: "Faster service", attention: "More personal attention" },
    issue: {
      staff_behaviour: "Staff behaviour",
      design_not_found: "Didn't find the right design",
      pricing: "Pricing / making charges",
      waiting: "Long waiting time",
      billing: "Billing / exchange issue",
      quality: "Quality / purity concern",
    },
    courtesy: { poor: "Poor", fair: "Fair", good: "Good", very_good: "Very good", excellent: "Excellent" },
    occasion: { wedding: "Wedding in family", engagement: "Engagement", anniversary: "Anniversary", birthday: "Birthday", festival: "Festival", none: "Nothing planned" },
    timing: { within_1_month: "Within 1 month", "1_3_months": "1–3 months", "3_6_months": "3–6 months" },
    source: { friends_family: "Friends / family", instagram: "Instagram", google: "Google", walked_past: "Walked past store", ads: "Ads / hoardings", existing_customer: "Existing customer" },
    callback: { yes: "Yes, please call me", no: "No, thank you" },
  },

  scale: {
    low: "Not at all likely", // ORIGINAL anchor
    high: "Extremely likely", // ORIGINAL anchor
    groupLabel: "Rating from 0 (not at all likely) to 10 (extremely likely)",
    valueLabel: "{n} out of 10",
  },

  actions: {
    continue: "Continue",
    submit: "Submit feedback",
    skip: "Skip",
    skipSubmit: "Skip & submit",
    retry: "Try again",
    selected: "Selected",
  },

  consent: {
    label: "MK Jewels may share my words with my first name", // ORIGINAL wording; now unticked by default
    detail: "Optional. Your words stay private unless you tick this.",
  },

  status: {
    loading: "Preparing your feedback…",
    submitting: "Sending your feedback…",
    offlineTitle: "You seem to be offline",
    offlineBody: "Your answers are kept safely on this device. Please try again once you are connected.",
    failedTitle: "We couldn't save that just now",
    failedBody: "Nothing is lost — your answers are still here. Please try again in a moment.",
    unavailableTitle: "We're unable to connect right now",
    unavailableBody: "Please try again in a few minutes. Your answers are kept on this device.",
    invalidTitle: "This link isn't quite right",
    invalidBody: "We couldn't find the visit this feedback link belongs to. Please use the latest link from MK Jewels, or contact the store that sent it.",
    expiredTitle: "This feedback link has expired",
    expiredBody: "Thank you for thinking of us. If you'd still like to share feedback, please contact your MK Jewels store.",
    alreadyTitle: "Your feedback has been received",
    alreadyBody: "Thank you — we already have your response for this visit.",
    savingScore: "Saving your rating",
  },

  thanks: {
    titleA: "Thank",
    titleB: "You",
    promoter: "We're delighted you loved your experience! Customers like you are the heart of MK Jewels.", // ORIGINAL
    passive: "Thank you for your honest feedback. We'll work on making your next visit a perfect 10.", // ORIGINAL
    detractor: "We're truly sorry we didn't meet your expectations. Thank you for telling us — your feedback has been recorded and will be reviewed by our team.",
    detractorCallback: "We're truly sorry. Your request for a call has been recorded and shared with our store team.",
    detractorCallbackHours: "We're truly sorry. Your request has been recorded — our store manager will call you within {hours} hours to make it right.",
    detractorCallbackWalkin: "We're truly sorry. As this feedback was given without your contact details, please share your number with our store team so the manager can call you and make it right.",
    rating: "Your rating: {score} / 10", // ORIGINAL
    offerTitle: "A small thank-you",
    offer: "Show this message at any MK Jewels store for a FREE jewellery cleaning & polish.", // ORIGINAL (disabled by default)
    reviewCta: "Write a review on Google",
    reviewNote: "Optional. Honest reviews of every kind help others choose.",
    referralCta: "Recommend us to a friend on WhatsApp",
    referralOfferNote: "Your friend gets {offer}.", // ORIGINAL
    referralOffer: "a special welcome gift on their first purchase", // ORIGINAL (configurable)
    referralMessage: "I just had a wonderful experience at MK Jewels. Do visit them{site}",
    referralMessageOffer: "I just had a wonderful experience at MK Jewels. Visit them and mention my name{name} to get {offer}.", // ORIGINAL
    visitSite: "Visit mkjewels.in",
  },

  privacy: {
    link: "How we use your feedback",
    title: "Your feedback & privacy",
    p1: "MK Jewels uses your rating and answers to understand and improve your experience in our stores.",
    p2: "If you opened a personal link, your response is linked to your recent visit as recorded by the store (your name, phone number, and the team member who assisted you). Without a personal link, no name or number is collected.",
    p3: "Your written remarks are read by our team. They are shared publicly only if you tick the sharing box. Telling us about an upcoming occasion does not sign you up for marketing messages.",
    p4: "We don't sell your information or share it with advertisers. For any question about your data, please contact your MK Jewels store.",
    close: "Close",
  },

  a11y: {
    skipToQuestion: "Skip to question",
    externalLink: "(opens in a new tab)",
  },
};

export default en;

type Widen<T> = T extends string ? string : { [K in keyof T]: Widen<T[K]> };
export type Dictionary = Widen<typeof en>;
