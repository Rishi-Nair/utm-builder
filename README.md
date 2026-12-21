# UTM Builder and Checker

**Business question:** a marketing team runs ads, emails and social posts, and tags every link with UTM parameters so Google Analytics 4 can say which campaign brought each visitor. But one person writes `Facebook`, another `fb`, an agency writes `social_paid`, and a newsletter goes out tagged `newsletter`. How much of the team's reporting is already broken, and how do they stop it happening?

**Answer:** a free tool that builds links that follow one naming convention, shows **which GA4 channel each link will be reported in** before it goes live, and checks a whole list of existing links. In a typical messy campaign list of 14 links, it found only **1 fully clean link**, 3 values spelt several different ways, paid social spend that GA4 would report as *organic*, and a newsletter that would vanish into "Unassigned".

**▶ Live tool: https://rishi-nair.github.io/utm-builder/**

![Checking a list of links: summary, GA4 channel split and problems per link](docs/check.png)

## What it does

| Tool | Question it answers |
|---|---|
| **1. Build a link** | What is the correctly tagged link for this campaign, and which GA4 channel will it show up in? Values are cleaned as you type (lower case, no spaces or symbols). |
| **2. Check a list of links** | Paste links from a spreadsheet or ad platform export. For each link: the GA4 channel, plus every problem found. For the list: how many are clean, how many will be Unassigned, and which values are spelt more than one way. Download the results as CSV. |
| **3. Naming rules** | Set the sources and mediums your team has agreed on, and underscore or hyphen. The builder suggests them and the checker flags anything else. Saved in your browser. |

## Problems it catches

| Problem | Example | What goes wrong in GA4 |
|---|---|---|
| Medium matches no channel rule | `utm_source=mailchimp&utm_medium=newsletter` | Traffic shows as **Unassigned** and disappears from channel reports |
| Paid medium that doesn't look paid | `utm_medium=social_paid` | GA4's paid rule needs the medium to *start* with "paid" (or contain "cp"), so this spend is reported as **Organic Social** |
| A campaign name containing "shop" | `utm_campaign=shop_window` | GA4 files it under **Organic Shopping**, whatever the source |
| Same value, different spelling | `facebook`, `Facebook`, `fb` | Three separate rows in every report; totals are split |
| Capitals and spaces | `utm_medium=CPC`, `utm_campaign=Spring Sale 2026` | Separate rows again, and ugly `%20` in links |
| Misspelt parameter | `utm_campain=welcome_flow` | GA4 ignores it, so the campaign is `(not set)` |
| Upper-case parameter name | `UTM_Source=google` | GA4 only reads lower-case parameter names |
| Missing source or medium | `?utm_medium=display` | The visit can't be attributed properly |
| Parameter used twice | `utm_source=tiktok&utm_source=tiktok_ads` | Only one value is kept |
| Value not in your naming rules | `utm_source=fb` when the rule says `facebook` | Drift from the team's convention |

## How it decides the GA4 channel

GA4 puts every visit into a **default channel group** by applying a fixed list of rules, in order, to the source, medium and campaign name. The first rule that matches wins. This tool applies the same rules ([`js/channels.js`](js/channels.js)), following Google's documentation ([Traffic-source dimensions](https://support.google.com/analytics/answer/9756891)):

1. **Direct**, then **Cross-network** (campaign name contains "cross-network")
2. **Paid Shopping, Paid Search, Paid Social, Paid Video**: a shopping, search, social or video site as the source, *and* a paid medium (matching `^(.*cp.*|ppc|retargeting|paid.*)$`)
3. **Display** (medium is display, banner, expandable, interstitial or cpm), then **Paid Other** (any other paid medium)
4. **Organic Shopping, Organic Social, Organic Video, Organic Search**: the same site lists without a paid medium, or mediums like `social`, anything containing `video`, or `organic`
5. **Referral** (referral, app, link), **Email**, **Affiliates**, **Audio**, **SMS**, **Mobile Push Notifications**
6. Anything else: **Unassigned**

The search, social, video and shopping site lists are a representative subset of the full list Google publishes, covering the common platforms.

## How a marketing team would use it

1. **Agree the convention once** in the Naming rules tab: which sources and mediums exist and how campaigns are named.
2. **Build every link with the builder** and paste it into the ad platform or email tool. If the channel badge isn't what you expected, fix the link before launch, not after the report is wrong.
3. **Audit before each reporting cycle**: export live ad and email links, paste them into the checker, and send the CSV to whoever owns each broken link.

| Build | Naming rules |
|---|---|
| ![Link builder](docs/build.png) | ![Naming rules](docs/rules.png) |

## Run it yourself

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Plain HTML, CSS and JavaScript with no libraries or build step, so it can be hosted free on GitHub Pages. Nothing you paste is sent anywhere.

## Tests

```bash
npm test
```

9 tests (Node's built-in test runner, nothing to install) cover 23 channel-rule cases including rule order, the classic mistakes (`newsletter`, `social_paid`, `print`), value cleaning, building links that keep existing query strings and `#anchors`, parsing misspelt, upper-case and repeated parameters, spotting spelling variants (`facebook`, `Facebook`, `fb`), list summaries and CSV export.

## Tools

JavaScript (ES modules), HTML, CSS, Node test runner, GitHub Pages.
