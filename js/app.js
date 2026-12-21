import { DEFAULT_RULES, normaliseValue, buildUrl, checkLink, checkList, toCsv } from "./utm.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const STORE = "utm-builder-rules";

let rules = loadRules();

function loadRules() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE));
    if (saved && saved.sources && saved.mediums) return saved;
  } catch { /* fall through */ }
  return structuredClone(DEFAULT_RULES);
}

// ------------------------------------------------------------------ tabs

function showTab() {
  const id = (location.hash || "#build").slice(1);
  for (const t of ["build", "check", "rules"]) {
    $(`#panel-${t}`).hidden = t !== id;
    $(`#tab-${t}`).setAttribute("aria-selected", t === id ? "true" : "false");
  }
}
window.addEventListener("hashchange", showTab);

// ------------------------------------------------------------------ build

function issuesHtml(issues) {
  if (!issues.length) return `<p class="ok">✓ No problems: this link follows your naming rules.</p>`;
  return `<ul class="issues">${issues.map((i) => `<li class="${i.level}">${esc(i.text)}</li>`).join("")}</ul>`;
}

function updateBuild() {
  const f = $("#build-form");
  const out = $("#build-url");
  let url;
  try {
    url = buildUrl(f.url.value, {
      source: f.source.value, medium: f.medium.value, campaign: f.campaign.value,
      content: f.content.value, term: f.term.value,
    }, { separator: rules.separator });
  } catch {
    out.textContent = "Enter a full page URL, starting with https://";
    $("#build-channel").textContent = "—";
    $("#build-issues").innerHTML = "";
    return;
  }
  out.textContent = url;
  const r = checkLink(url, rules);
  const ch = $("#build-channel");
  ch.textContent = r.channel;
  ch.classList.toggle("bad", r.channel === "Unassigned");
  $("#build-issues").innerHTML = issuesHtml(r.issues);
}

function fillDatalists() {
  $("#dl-sources").innerHTML = rules.sources.map((s) => `<option value="${esc(s)}">`).join("");
  $("#dl-mediums").innerHTML = rules.mediums.map((s) => `<option value="${esc(s)}">`).join("");
}

$("#build-form").addEventListener("input", updateBuild);
$("#copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("#build-url").textContent);
    $("#copied").textContent = "Copied";
  } catch {
    $("#copied").textContent = "Select the link and copy it";
  }
  setTimeout(() => { $("#copied").textContent = ""; }, 1800);
});

// ------------------------------------------------------------------ check

const SAMPLE = `https://www.example-shop.com/spring-sale?utm_source=facebook&utm_medium=paid_social&utm_campaign=spring_sale_2026&utm_content=carousel_v2
https://www.example-shop.com/spring-sale?utm_source=Facebook&utm_medium=paid_social&utm_campaign=spring_sale_2026&utm_content=video_v1
https://www.example-shop.com/spring-sale?utm_source=fb&utm_medium=social_paid&utm_campaign=spring-sale-2026
https://www.example-shop.com/spring-sale?utm_source=instagram&utm_medium=paid_social&utm_campaign=spring_sale_2026
https://www.example-shop.com/?utm_source=google&utm_medium=cpc&utm_campaign=brand_uk&utm_term=example+shop
https://www.example-shop.com/?utm_source=google&utm_medium=CPC&utm_campaign=generic_uk
https://www.example-shop.com/new-in?utm_source=mailchimp&utm_medium=newsletter&utm_campaign=april_newsletter
https://www.example-shop.com/new-in?utm_source=klaviyo&utm_medium=email&utm_campaign=april_newsletter
https://www.example-shop.com/new-in?utm_source=klaviyo&utm_medium=email&utm_campain=welcome_flow
https://www.example-shop.com/?utm_source=linkedin&utm_medium=social&utm_campaign=Spring Sale 2026
https://www.example-shop.com/?utm_source=qr&utm_medium=print&utm_campaign=shop_window
https://www.example-shop.com/?utm_source=awin&utm_medium=affiliate&utm_campaign=spring_sale_2026
https://www.example-shop.com/?utm_medium=display&utm_campaign=retargeting_q2
https://www.example-shop.com/?utm_source=tiktok&utm_medium=paid_social&utm_campaign=spring_sale_2026&utm_source=tiktok_ads`;

let lastList = null;

function bars(channels) {
  const entries = Object.entries(channels).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...entries.map((e) => e[1]));
  return `<div class="bars">${entries.map(([name, n]) =>
    `<span>${esc(name === "—" ? "Not a valid link" : name)}</span>` +
    `<div class="bar${name === "Unassigned" || name === "—" ? " bad" : ""}" style="width:${(n / max) * 100}%"></div><span>${n}</span>`
  ).join("")}</div>`;
}

function runCheck() {
  const list = checkList($("#check-input").value, rules);
  lastList = list;
  const n = list.results.length;
  $("#check-csv").disabled = n === 0;
  if (!n) {
    $("#check-summary").innerHTML = `<p class="note">Paste some links first.</p>`;
    $("#check-table-card").hidden = true;
    return;
  }
  const unassigned = list.channels.Unassigned || 0;
  const variantCount = Object.values(list.variants).reduce((s, g) => s + g.length, 0);
  $("#check-summary").innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="label">Links checked</div><div class="value">${n}</div></div>
      <div class="kpi"><div class="label">Clean</div><div class="value">${list.clean} <small class="note">(${Math.round(list.clean / n * 100)}%)</small></div></div>
      <div class="kpi"><div class="label">With errors</div><div class="value">${list.withErrors}</div></div>
      <div class="kpi"><div class="label">Will show as Unassigned</div><div class="value">${unassigned}</div></div>
      <div class="kpi"><div class="label">Values spelt more than one way</div><div class="value">${variantCount}</div></div>
    </div>
    <h2>Where GA4 will report these links</h2>
    ${bars(list.channels)}`;
  $("#check-table tbody").innerHTML = list.results.map((r) => {
    const p = r.parsed?.params || {};
    return `<tr><td class="url">${esc(r.parsed?.url ?? "")}</td><td>${esc(p.source)}</td><td>${esc(p.medium)}</td>` +
      `<td>${esc(p.campaign)}</td><td><span class="channel${r.channel === "Unassigned" ? " bad" : ""}">${esc(r.channel)}</span></td>` +
      `<td>${r.issues.length ? issuesHtml(r.issues) : '<span class="ok">✓ OK</span>'}</td></tr>`;
  }).join("");
  $("#check-table-card").hidden = false;
}

$("#check-run").addEventListener("click", runCheck);
$("#check-sample").addEventListener("click", () => { $("#check-input").value = SAMPLE; runCheck(); });
$("#check-csv").addEventListener("click", () => {
  if (!lastList) return;
  const blob = new Blob([toCsv(lastList)], { type: "text/csv" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "utm-link-check.csv" });
  a.click();
  URL.revokeObjectURL(a.href);
});

// ------------------------------------------------------------------ rules

function fillRulesForm() {
  const f = $("#rules-form");
  f.sources.value = rules.sources.join("\n");
  f.mediums.value = rules.mediums.join("\n");
  f.separator.value = rules.separator;
}

function saveRules() {
  const f = $("#rules-form");
  const sep = f.separator.value;
  const list = (t) => [...new Set(t.split(/\r?\n/).map((v) => normaliseValue(v, sep)).filter(Boolean))];
  rules = { separator: sep, sources: list(f.sources.value), mediums: list(f.mediums.value) };
  localStorage.setItem(STORE, JSON.stringify(rules));
  $("#rules-saved").textContent = "Saved";
  setTimeout(() => { $("#rules-saved").textContent = ""; }, 1200);
  fillDatalists();
  updateBuild();
}

$("#rules-form").addEventListener("change", saveRules);
$("#rules-reset").addEventListener("click", () => {
  rules = structuredClone(DEFAULT_RULES);
  localStorage.removeItem(STORE);
  fillRulesForm();
  fillDatalists();
  updateBuild();
});

// ------------------------------------------------------------------ start

showTab();
fillDatalists();
fillRulesForm();
updateBuild();
if (location.hash === "#check" && !$("#check-input").value) { $("#check-input").value = SAMPLE; runCheck(); }
