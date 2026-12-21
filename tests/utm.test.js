import { test } from "node:test";
import assert from "node:assert/strict";
import { ga4Channel } from "../js/channels.js";
import { normaliseValue, buildUrl, parseUtm, checkLink, checkList, findVariants, toCsv, DEFAULT_RULES } from "../js/utm.js";

test("GA4 channel rules, in order", () => {
  const cases = [
    [{ source: "google", medium: "cpc" }, "Paid Search"],
    [{ source: "bing", medium: "ppc" }, "Paid Search"],
    [{ source: "facebook", medium: "paid_social" }, "Paid Social"],
    [{ source: "facebook", medium: "cpc" }, "Paid Social"],
    [{ source: "youtube", medium: "cpv" }, "Paid Video"],
    [{ source: "amazon", medium: "cpc" }, "Paid Shopping"],
    [{ source: "google", medium: "cpc", campaign: "summer_shopping" }, "Paid Shopping"],
    [{ source: "criteo", medium: "display" }, "Display"],
    [{ source: "criteo", medium: "retargeting" }, "Paid Other"],
    [{ source: "facebook", medium: "social" }, "Organic Social"],
    [{ source: "newsletter", medium: "social" }, "Organic Social"],
    [{ source: "vimeo", medium: "referral" }, "Organic Video"],
    [{ source: "google", medium: "organic" }, "Organic Search"],
    [{ source: "partner_blog", medium: "referral" }, "Referral"],
    [{ source: "klaviyo", medium: "email" }, "Email"],
    [{ source: "email", medium: "newsletter" }, "Email"],
    [{ source: "awin", medium: "affiliate" }, "Affiliates"],
    [{ source: "spotify", medium: "audio" }, "Audio"],
    [{ source: "sms", medium: "text" }, "SMS"],
    [{ source: "firebase", medium: "app" }, "Referral"],          // referral rule comes first
    [{ source: "app", medium: "web_push" }, "Mobile Push Notifications"],
    [{ source: "(direct)", medium: "(none)" }, "Direct"],
    [{ source: "x", medium: "y", campaign: "q3-cross-network" }, "Cross-network"],
  ];
  for (const [input, want] of cases) assert.equal(ga4Channel(input), want, JSON.stringify(input));
});

test("common naming mistakes land in the wrong channel or Unassigned", () => {
  assert.equal(ga4Channel({ source: "mailchimp", medium: "newsletter" }), "Unassigned");
  assert.equal(ga4Channel({ source: "facebook", medium: "social_paid" }), "Organic Social"); // paid spend reported as organic
  assert.equal(ga4Channel({ source: "qr", medium: "print" }), "Unassigned");
});

test("normaliseValue", () => {
  assert.equal(normaliseValue("  Summer Sale 2026! "), "summer_sale_2026");
  assert.equal(normaliseValue("Black Friday & Cyber Monday", "-"), "black-friday-and-cyber-monday");
  assert.equal(normaliseValue("Café Launch"), "cafe_launch");
  assert.equal(normaliseValue("already_ok-value.1"), "already_ok-value.1");
});

test("buildUrl keeps existing query and fragment and replaces old UTMs", () => {
  const url = buildUrl("https://shop.test/sale?size=m&utm_source=old#reviews",
    { source: "Facebook", medium: "paid_social", campaign: "Summer Sale", content: "" });
  assert.equal(url, "https://shop.test/sale?size=m&utm_source=facebook&utm_medium=paid_social&utm_campaign=summer_sale#reviews");
  assert.throws(() => buildUrl("not a url", {}));
});

test("parseUtm reads values, flags unknown, upper-case and repeated keys", () => {
  const p = parseUtm("https://a.test/?utm_source=fb&UTM_Medium=cpc&utm_campain=x&utm_source=ig");
  assert.deepEqual(p.params, { source: "fb" });
  assert.deepEqual(p.unknownUtm, ["UTM_Medium", "utm_campain"]);
  assert.deepEqual(p.repeated, ["utm_source"]);
  assert.equal(parseUtm("nope"), null);
});

test("checkLink: a clean link has no issues", () => {
  const r = checkLink("https://shop.test/?utm_source=google&utm_medium=cpc&utm_campaign=brand_uk");
  assert.equal(r.channel, "Paid Search");
  assert.deepEqual(r.issues, []);
});

test("checkLink flags the usual problems", () => {
  const r = checkLink("https://shop.test/?utm_source=Mailchimp&utm_medium=Newsletter&utm_campain=Spring Sale");
  const text = r.issues.map((i) => i.text).join("\n");
  assert.match(text, /misspelt: use utm_campaign/);
  assert.match(text, /Missing utm_campaign/);
  assert.match(text, /utm_source has capitals/);
  assert.match(text, /not in your naming rules/);
  assert.match(text, /Unassigned/);
  assert.equal(r.channel, "Unassigned");
  assert.match(checkLink("https://a.test/?utm_medium=cpc").issues.map((i) => i.text).join(), /Missing utm_source/);
  assert.match(checkLink("https://a.test/?utm_source=google&utm_medium=cpc&utm_campaign=a%20b").issues[0].text, /spaces/);
});

test("findVariants groups spellings of the same thing", () => {
  const groups = findVariants(["facebook", "Facebook", "fb", "instagram", "summer-sale", "summer_sale", "google"]);
  assert.deepEqual(groups, [["facebook", "Facebook", "fb"], ["summer-sale", "summer_sale"]]);
});

test("checkList summarises a pasted list", () => {
  const text = [
    "https://shop.test/?utm_source=facebook&utm_medium=paid_social&utm_campaign=spring",
    "https://shop.test/?utm_source=fb&utm_medium=paid_social&utm_campaign=spring",
    "https://shop.test/?utm_source=google&utm_medium=cpc&utm_campaign=spring",
    "",
    "not a url",
  ].join("\n");
  const r = checkList(text, DEFAULT_RULES);
  assert.equal(r.results.length, 4);
  assert.equal(r.clean, 1);
  assert.equal(r.withErrors, 1);
  assert.deepEqual(r.channels, { "Paid Social": 2, "Paid Search": 1, "—": 1 });
  assert.deepEqual(r.variants.source, [["facebook", "fb"]]);
  const csv = toCsv(r).split("\n");
  assert.equal(csv.length, 5);
  assert.match(csv[1], /written 2 ways/);
});
