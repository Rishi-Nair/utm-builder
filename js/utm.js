// Build, parse and check UTM-tagged links. Pure functions, no DOM, so they can be tested.

import { ga4Channel } from "./channels.js";

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id"];

export const DEFAULT_RULES = {
  separator: "_",
  sources: ["google", "bing", "facebook", "instagram", "linkedin", "tiktok", "youtube",
            "newsletter", "klaviyo", "mailchimp", "partner", "qr"],
  mediums: ["cpc", "paid_social", "display", "email", "social", "affiliate", "referral",
            "video", "qr", "sms", "organic"],
};

/** Lower-case, trim, and replace spaces and odd characters with the separator. */
export function normaliseValue(value, separator = "_") {
  return (value || "")
    .trim()
    .toLowerCase()
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")   // café -> cafe
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9._-]+/g, separator)
    .replace(new RegExp(`\\${separator}{2,}`, "g"), separator)
    .replace(new RegExp(`^\\${separator}|\\${separator}$`, "g"), "");
}

/**
 * Add UTM parameters to a URL, keeping its existing query string and #fragment.
 * Existing utm_* parameters are replaced. Empty values are left out.
 */
export function buildUrl(base, params, { normalise = true, separator = "_" } = {}) {
  const url = new URL(base.trim());
  for (const key of UTM_KEYS) url.searchParams.delete(key);
  for (const key of UTM_KEYS) {
    const raw = params[key.replace("utm_", "")] ?? params[key] ?? "";
    const value = normalise ? normaliseValue(raw, separator) : raw.trim();
    if (value) url.searchParams.set(key, value);
  }
  return url.toString();
}

/** Read the utm_* values (raw, as written) from a URL string. */
export function parseUtm(link) {
  let url;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  const out = { url: link.trim(), host: url.host, path: url.pathname, params: {}, unknownUtm: [], repeated: [] };
  const seen = new Set();
  for (const [k, v] of url.searchParams) {
    const key = k.toLowerCase();
    if (!key.startsWith("utm_")) continue;
    // Parameter names are case-sensitive: "UTM_Source" is not read as utm_source.
    if (k !== key || !UTM_KEYS.includes(key)) out.unknownUtm.push(k);
    else if (seen.has(key)) out.repeated.push(key);
    else { out.params[key.replace("utm_", "")] = v; seen.add(key); }
  }
  return out;
}

const SUGGEST = {
  utm_campain: "utm_campaign", utm_campagin: "utm_campaign", utm_compaign: "utm_campaign",
  utm_souce: "utm_source", utm_sorce: "utm_source", utm_meduim: "utm_medium", utm_medim: "utm_medium",
  utm_contnet: "utm_content",
};

/**
 * Check one link against GA4 and the naming rules.
 * Returns { parsed, channel, issues: [{level, text}] } where level is "error" or "warning".
 */
export function checkLink(link, rules = DEFAULT_RULES) {
  const parsed = parseUtm(link);
  if (!parsed) return { parsed: null, channel: "—", issues: [{ level: "error", text: "Not a valid URL" }] };
  const p = parsed.params;
  const issues = [];
  const add = (level, text) => issues.push({ level, text });

  for (const k of new Set(parsed.unknownUtm)) {
    const fix = SUGGEST[k.toLowerCase()];
    const lower = k.toLowerCase();
    if (fix) add("error", `"${k}" is misspelt: use ${fix}`);
    else if (k !== lower && UTM_KEYS.includes(lower)) add("error", `"${k}" must be written in lower case (${lower}) or GA4 ignores it`);
    else add("error", `"${k}" is not a UTM parameter GA4 reads`);
  }
  for (const k of parsed.repeated) add("warning", `${k} appears twice: GA4 uses the first`);
  if (!p.source) add("error", "Missing utm_source");
  if (!p.medium) add("error", "Missing utm_medium");
  if (!p.campaign) add("warning", "Missing utm_campaign");

  for (const [k, v] of Object.entries(p)) {
    if (!v) continue;
    if (/\s|\+|%20/.test(v)) add("warning", `utm_${k} contains spaces ("${v}")`);
    if (v !== v.toLowerCase()) add("warning", `utm_${k} has capitals ("${v}"): GA4 reports "${v}" and "${v.toLowerCase()}" as different rows`);
  }
  const source = (p.source || "").toLowerCase();
  const medium = (p.medium || "").toLowerCase();
  if (p.source && !rules.sources.includes(normaliseValue(source, rules.separator))) {
    add("warning", `Source "${p.source}" is not in your naming rules`);
  }
  if (p.medium && !rules.mediums.includes(normaliseValue(medium, rules.separator))) {
    add("warning", `Medium "${p.medium}" is not in your naming rules`);
  }
  const channel = p.source || p.medium ? ga4Channel({ source, medium, campaign: p.campaign || "" }) : "—";
  if (channel === "Unassigned") {
    add("error", `GA4 can't place source "${p.source}" / medium "${p.medium}" in any channel: it will show as Unassigned`);
  }
  return { parsed, channel, issues };
}

/** Values of one field that look like the same thing written different ways (Facebook, facebook, fb ...). */
export function findVariants(values) {
  const ALIASES = { fb: "facebook", ig: "instagram", li: "linkedin", yt: "youtube", tw: "twitter", "e-mail": "email" };
  const groups = new Map();
  for (const v of values) {
    if (!v) continue;
    const base = normaliseValue(v, "_").replace(/[-_.]/g, "");
    const key = ALIASES[base] || base;
    if (!groups.has(key)) groups.set(key, new Set());
    groups.get(key).add(v);
  }
  return [...groups.values()].filter((s) => s.size > 1).map((s) => [...s]);
}

/** Check a list of links, adding list-level problems (inconsistent spellings). */
export function checkList(text, rules = DEFAULT_RULES) {
  const links = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results = links.map((l) => checkLink(l, rules));
  const ok = results.filter((r) => r.parsed);
  const variants = {
    source: findVariants(ok.map((r) => r.parsed.params.source)),
    medium: findVariants(ok.map((r) => r.parsed.params.medium)),
    campaign: findVariants(ok.map((r) => r.parsed.params.campaign)),
  };
  for (const [field, groups] of Object.entries(variants)) {
    for (const g of groups) {
      for (const r of ok) {
        if (g.includes(r.parsed.params[field])) {
          r.issues.push({ level: "warning", text: `utm_${field} is written ${g.length} ways in this list (${g.join(", ")}): GA4 splits them into separate rows` });
        }
      }
    }
  }
  const channels = {};
  for (const r of results) channels[r.channel] = (channels[r.channel] || 0) + 1;
  return {
    results,
    variants,
    channels,
    clean: results.filter((r) => r.issues.length === 0).length,
    withErrors: results.filter((r) => r.issues.some((i) => i.level === "error")).length,
  };
}

export function toCsv(list) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["url", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ga4_channel", "issues"]];
  for (const r of list.results) {
    const p = r.parsed?.params || {};
    rows.push([r.parsed?.url ?? "", p.source, p.medium, p.campaign, p.content, p.term, r.channel,
      r.issues.map((i) => `${i.level}: ${i.text}`).join(" | ")]);
  }
  return rows.map((row) => row.map(esc).join(",")).join("\n");
}
