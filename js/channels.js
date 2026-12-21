// GA4 default channel group rules, in the order GA4 applies them (first match wins).
// Source: Google Analytics Help, "Traffic-source dimensions" (answer 9756891), manual traffic.
// The site lists are a representative subset of Google's published source-category list.

export const SEARCH_SITES = [
  "google", "bing", "yahoo", "duckduckgo", "baidu", "yandex", "ecosia", "ask", "naver",
  "aol", "seznam", "qwant", "startpage", "brave", "search.yahoo.com", "msn",
];
export const SOCIAL_SITES = [
  "facebook", "fb", "m.facebook.com", "l.facebook.com", "instagram", "ig", "linkedin", "lnkd.in",
  "twitter", "t.co", "x", "x.com", "tiktok", "pinterest", "reddit", "snapchat", "threads",
  "whatsapp", "messenger", "quora", "tumblr", "discord", "mastodon", "bluesky", "meta",
];
export const VIDEO_SITES = ["youtube", "youtube.com", "m.youtube.com", "vimeo", "twitch", "dailymotion", "wistia"];
export const SHOPPING_SITES = [
  "google shopping", "shopping", "amazon", "ebay", "etsy", "shopify", "walmart",
  "shop.app", "igshopping", "zalando", "idealo",
];

export const PAID_MEDIUM = /^(.*cp.*|ppc|retargeting|paid.*)$/i;
export const SHOPPING_CAMPAIGN = /^(.*(([^a-df-z]|^)shop|shopping).*)$/i;
const SOCIAL_MEDIUM = /^(social|social-network|social-media|sm|social network|social media)$/i;
const VIDEO_MEDIUM = /^(.*video.*)$/i;
const EMAIL = /^(email|e-mail|e_mail|e mail)$/i;
const DISPLAY_MEDIUM = /^(display|banner|expandable|interstitial|cpm)$/i;

const inList = (list, v) => list.includes((v || "").toLowerCase());

/**
 * Predict the GA4 default channel group for a source / medium / campaign.
 * Returns the channel name, or "Unassigned" when no rule matches.
 */
export function ga4Channel({ source = "", medium = "", campaign = "" }) {
  const s = source.trim(), m = medium.trim(), c = campaign.trim();
  const paid = PAID_MEDIUM.test(m);
  if (s === "(direct)" && (m === "(none)" || m === "(not set)")) return "Direct";
  if (/cross-network/i.test(c)) return "Cross-network";
  if ((inList(SHOPPING_SITES, s) || SHOPPING_CAMPAIGN.test(c)) && paid) return "Paid Shopping";
  if (inList(SEARCH_SITES, s) && paid) return "Paid Search";
  if (inList(SOCIAL_SITES, s) && paid) return "Paid Social";
  if (inList(VIDEO_SITES, s) && paid) return "Paid Video";
  if (DISPLAY_MEDIUM.test(m)) return "Display";
  if (paid) return "Paid Other";
  if (inList(SHOPPING_SITES, s) || SHOPPING_CAMPAIGN.test(c)) return "Organic Shopping";
  if (inList(SOCIAL_SITES, s) || SOCIAL_MEDIUM.test(m)) return "Organic Social";
  if (inList(VIDEO_SITES, s) || VIDEO_MEDIUM.test(m)) return "Organic Video";
  if (inList(SEARCH_SITES, s) || m.toLowerCase() === "organic") return "Organic Search";
  if (/^(referral|app|link)$/i.test(m)) return "Referral";
  if (EMAIL.test(s) || EMAIL.test(m)) return "Email";
  if (m.toLowerCase() === "affiliate") return "Affiliates";
  if (m.toLowerCase() === "audio") return "Audio";
  if (s.toLowerCase() === "sms" || m.toLowerCase() === "sms") return "SMS";
  if (/push$/i.test(m) || /mobile|notification/i.test(m) || s.toLowerCase() === "firebase") {
    return "Mobile Push Notifications";
  }
  return "Unassigned";
}
