// Builds the Camilot site into dist/ from the files in data/.
// Run: node build.mjs   (Vercel runs this automatically on every push)
import fs from "fs";
import path from "path";

const R = p => JSON.parse(fs.readFileSync(p, "utf8"));
const SITE = R("data/site.json");
const T = R("data/theaters.json");
const C = R("data/forecasts.json");
const K = R("data/corrections.json");
const MAP = R("data/map.json");
const PRIV = R("data/privacy.json");
const TERMS = R("data/terms.json");
// Drafts (new stories, timeline entries, odds moves, theater rewrites) show on previews only, never on camilot.app.
const SHOW = process.env.VERCEL_ENV !== "production";
const vis = x => SHOW || !x.draft;
const S = fs.readdirSync("data/stories").filter(f => f.endsWith(".json")).map(f => R("data/stories/" + f)).filter(vis).map(s => ({ ...s, timeline: s.timeline.filter(vis) }));
for (const t of T) { if (SHOW && t.assessmentDraft) { t.assessment = t.assessmentDraft; t.draft = true } if (SHOW && t.statusDraft) t.status = t.statusDraft }
C.splice(0, C.length, ...C.filter(vis));
for (const c of C) { c.updates = (c.updates || []).filter(vis); c.now = c.updates.length ? c.updates[c.updates.length - 1].p : c.p }
const B = fs.readdirSync("data/briefs").filter(f => f.endsWith(".json")).map(f => R("data/briefs/" + f)).sort((a, b) => b.id.localeCompare(a.id));

const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const Mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fd = s => { const [y, m, d] = s.split("-"); return `${+d} ${Mo[m - 1]} ${y}`; };
const SL = { watch: "Watch", elevated: "Elevated", active: "Active" };
const th = id => T.find(x => x.id === id);
const num = id => T.findIndex(x => x.id === id) + 1;
const SO = { open: "Open", right: "Correct", wrong: "Incorrect" };

// Living stories: one page per situation
const LENSES = [["markets", "Markets"], ["shipping", "Shipping and trade"], ["business", "Business"], ["travel", "Travel"], ["everyday", "Everyday"]];
const STL = { active: "Active", cooling: "Cooling", resolved: "Resolved" };
const fc = id => C.find(c => c.id === id);
const storyOf = c => S.find(s => s.slug === c.story);
const sfc = s => (s.forecasts || []).map(fc).filter(Boolean);
const updatedOf = s => [...s.timeline.map(e => e.date), ...sfc(s).flatMap(c => c.updates.map(u => u.date))].sort().pop() || "2026-12-03";
for (const s of S) s.updated = updatedOf(s);
const feed = [...S].sort((a, b) => b.updated.localeCompare(a.updated) || a.title.localeCompare(b.title));
const live = feed.filter(s => s.status !== "resolved");
const draftTag = x => x && x.draft ? ` <span class="dft" title="Shown on previews only until approved">Draft</span>` : "";
const stTag = s => `<span class="sst ${esc(s.status)}">${STL[s.status] || esc(s.status)}</span>`;
const lensBar = `<div class="lensbar" role="group" aria-label="Read as"><span>Read as</span>${LENSES.map(([k, l]) => `<button type="button" data-lens="${k}" aria-pressed="false">${l}</button>`).join("")}</div>`;
const lensLines = (obj, pre = "What it means for you") => obj ? LENSES.filter(([k]) => obj[k]).map(([k, l]) => `<p class="ll" data-ll="${k}"><b>${pre === "" ? l : esc(pre)}:</b> ${esc(obj[k])}</p>`).join("") : "";
const srcs = list => list && list.length ? `<p class="src">Sources: ${list.map(x => `<a href="${esc(x.url)}" rel="noopener nofollow" target="_blank">${esc(x.name)}</a>`).join(", ")}</p>` : "";
const odds = c => c.now !== c.p ? `${+c.now}%<small class="was"> ${c.now > c.p ? "up" : "down"} from ${+c.p}%</small>` : `${+c.now}%`;
const cd = d => `<span class="cd" data-d="${esc(d)}">by ${fd(d)}</span>`;
const poll = c => c.status === "open" ? `<div class="poll" data-f="${esc(c.id)}" data-p="${+c.now}"><p class="pq">Do you think this will happen?</p><div class="pv"><button type="button" data-v="yes">Yes</button><button type="button" data-v="no">No</button></div><p class="pr" aria-live="polite">Loading what readers think</p></div>` : "";

// track record
const resolved = C.filter(x => x.status !== "open");
const brier = resolved.length ? (resolved.reduce((a, x) => a + (x.p / 100 - (x.status === "right" ? 1 : 0)) ** 2, 0) / resolved.length).toFixed(2) : "–";
const record = `<div class="rec">${[[C.length, "Forecasts"], [C.length - resolved.length, "Open"], [resolved.length, "Resolved"], [brier, "Brier score"]].map(([n, l]) => `<div><span class="fn">${esc(n)}</span><small>${l}</small></div>`).join("")}</div>`;
const sampleNote = SITE.sample ? `<p class="note">Statuses, assessments and forecasts on this site are samples for layout and will be replaced before launch.</p>` : "";

const logo = `<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="13" cy="13" r="4" fill="currentColor"/><path d="M13 0v6M13 20v6M0 13h6M20 13h6" stroke="currentColor" stroke-width="2"/></svg>`;
const NAV = [["/", "Today"], ["/stories", "Stories"], ["/ledger", "Ledger"], ["/theaters", "Theaters"], ["/briefs", "Briefs"], ["/method", "Method"], ["/search", "Search"]];

const OG = [];
const ogSlug = url => url === "/" ? "home" : url.slice(1).replace(/\//g, "-");
function page({ url, title, desc, nav, body, script = "", og = {}, ogImage }) {
  const slug = ogSlug(url);
  if (url !== "/404" && !ogImage) OG.push({ slug, kicker: og.kicker || "Camilot", title: og.title || title || "Open-source intelligence on South Asia and the Indian Ocean", sub: og.sub || desc, status: og.status || "" });
  const ogImg = `${SITE.url}/assets/og/${ogImage || (url === "/404" ? "home" : slug)}.png`;
  const full = title ? `${title} | Camilot` : "Camilot | Open-source intelligence on South Asia";
  return `<!DOCTYPE html>
<html lang="en"${SITE.supabaseUrl ? ` data-sbu="${esc(SITE.supabaseUrl)}" data-sbk="${esc(SITE.supabaseKey)}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE.url}${url}">
<meta property="og:site_name" content="Camilot">
<meta property="og:image" content="${ogImg}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${ogImg}">
<link rel="canonical" href="${SITE.url}${url}">
<meta name="theme-color" content="#312e81">
<link rel="icon" href="/assets/icon.png" type="image/png">
<link rel="apple-touch-icon" href="/assets/apple-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
${SITE.posthog ? `<script defer src="/assets/ph.js"></script>
<script defer src="/assets/ph-init.js"></script>` : ""}
<script>try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}try{var l=localStorage.getItem("lens");document.documentElement.dataset.lens=/^(markets|shipping|business|travel|everyday)$/.test(l)?l:"everyday"}catch(e){document.documentElement.dataset.lens="everyday"}</script>
<script defer src="/assets/app.js"></script>
${SITE.googleVerification ? `<meta name="google-site-verification" content="${esc(SITE.googleVerification)}">` : ""}
${SITE.gtm ? `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:"denied",wait_for_update:500});try{if(localStorage.getItem("consent")==="granted")gtag("consent","update",{ad_storage:"granted",ad_user_data:"granted",ad_personalization:"granted",analytics_storage:"granted"})}catch(e){}</script>
<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({"gtm.start":new Date().getTime(),event:"gtm.js"});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!="dataLayer"?"&l="+l:"";j.async=true;j.src="https://www.googletagmanager.com/gtm.js?id="+i+dl;f.parentNode.insertBefore(j,f)})(window,document,"script","dataLayer","${esc(SITE.gtm)}");</script>` : ""}
</head>
<body>
<header class="mast"><div class="g">
<a class="word" href="/" aria-label="Camilot home"><img class="lg-d" src="/assets/camilot-logo.png" alt="Camilot" width="127" height="32"><img class="lg-l" src="/assets/camilot-logo-light.png" alt="Camilot" width="127" height="32"></a>
<nav aria-label="Main">${NAV.map(([h, l]) => `<a href="${h}"${nav === h ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
<a class="acct" href="/account"${nav === "/account" ? ' aria-current="page"' : ""}>Sign in</a>
<button class="tt" type="button" aria-label="Switch between light and dark mode" title="Light / dark mode"><svg class="moon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor"/></svg><svg class="sun" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
</div></header>
<main>${body}</main>
<footer><div class="g"><span>Camilot. Open sources. Public forecasts. Every miss recorded.</span><span class="fl"><a href="/privacy">Privacy</a><a href="/terms">Terms</a>${SITE.gtm ? `<button type="button" class="cs-open">Cookie settings</button>` : ""}<a href="mailto:${esc(SITE.contact)}">${esc(SITE.contact)}</a>${SITE.x ? `<a href="${esc(SITE.x)}">Follow on X</a>` : ""}</span></div></footer>
${SITE.gtm ? `<div class="cs" id="cs" role="dialog" aria-labelledby="cs-h" hidden><div class="g"><div><p id="cs-h"><b>Cookies</b></p><p>We use Google Analytics and Google Ads cookies to understand readers and measure our ads, only if you accept. <a href="/privacy">Privacy Policy</a></p></div><div class="cs-b"><button type="button" data-c="denied">Reject</button><button type="button" data-c="granted" class="pri">Accept</button></div></div></div>
<script>{const c=document.getElementById("cs"),get=()=>{try{return localStorage.getItem("consent")}catch(e){return null}};if(!get())c.hidden=false;c.addEventListener("click",e=>{const b=e.target.closest("button[data-c]");if(!b)return;const v=b.dataset.c;try{localStorage.setItem("consent",v)}catch(e){}if(window.gtag)gtag("consent","update",{ad_storage:v,ad_user_data:v,ad_personalization:v,analytics_storage:v});c.hidden=true});for(const o of document.querySelectorAll(".cs-open"))o.addEventListener("click",()=>{c.hidden=false;c.querySelector(".pri").focus()})}</script>` : ""}
<script>{const r=document.documentElement,b=document.querySelector(".tt"),cur=()=>r.dataset.theme||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");b.addEventListener("click",()=>{const n=cur()==="dark"?"light":"dark";r.dataset.theme=n;try{localStorage.setItem("theme",n)}catch(e){}})}</script>
${script}
</body>
</html>`;
}

function map(focus) {
  const lab = MAP.labels.map(([n, x, y, s]) => `<text class="${s ? "sea" : "lb"}" x="${x}" y="${y}" text-anchor="middle">${esc(n)}</text>`).join("");
  const mk = T.map((x, i) => {
    const [px, py] = MAP.pts[x.map];
    const cls = focus ? (focus === x.id ? " on" : " off") : "";
    return `<a class="mk s-${x.status}${cls}" href="/theaters/${x.id}" aria-label="${esc(x.name)}, ${SL[x.status]}"><circle class="halo" cx="${px}" cy="${py}" r="28"/><circle class="dot" cx="${px}" cy="${py}" r="19"/><text x="${px}" y="${py}">${i + 1}</text></a>`;
  }).join("");
  return `<div class="map"><svg viewBox="0 0 ${MAP.W} ${MAP.H}" role="img" aria-label="Map of South Asia and the Indian Ocean"><path class="land" d="${MAP.land}"/><path class="bord" d="${MAP.borders}"/>${lab}${mk}</svg></div>`;
}

const rows = list => list.map(x => `<tr id="f-${esc(x.id)}" data-t="${x.theater}"><td class="n" data-l="No.">${esc(x.id)}</td><td class="f" data-l="Forecast">${storyOf(x) ? `<a href="/stories/${storyOf(x).slug}#f-${esc(x.id)}">${esc(x.forecast)}</a>` : esc(x.forecast)}${x.criteria ? `<small class="cr">${esc(x.criteria)}</small>` : ""}</td><td class="d" data-l="Theater"><a href="/theaters/${x.theater}">${esc(th(x.theater).name)}</a></td><td data-l="Probability"><div class="pb"><i style="--w:${+x.now}%"></i><span>${+x.now}%</span></div>${x.now !== x.p ? `<small class="was">Opened at ${+x.p}%</small>` : ""}</td><td class="d" data-l="Opened">${fd(x.opened)}</td><td class="d" data-l="Resolves by">${fd(x.resolves)}</td><td data-l="Status"><span class="so ${x.status}">${SO[x.status]}</span></td></tr>`).join("");
const table = list => `<div class="scroll"><table class="stack"><thead><tr><th>No.</th><th>Forecast</th><th>Theater</th><th>Probability</th><th>Opened</th><th>Resolves by</th><th>Status</th></tr></thead><tbody>${list.length ? rows(list) : `<tr><td colspan="7" class="empty">No forecasts yet.</td></tr>`}</tbody></table></div>`;

const mini = list => `<div class="scroll"><table class="stack"><thead><tr><th>No.</th><th>Forecast</th><th>Probability</th><th>Resolves by</th></tr></thead><tbody>${list.map(x => `<tr><td class="n" data-l="No.">${esc(x.id)}</td><td class="f" data-l="Forecast">${esc(x.forecast)} <a href="/theaters/${x.theater}" style="color:var(--mute);font-weight:400;font-size:13px;white-space:nowrap">${esc(th(x.theater).name)}</a></td><td data-l="Probability"><div class="pb"><i style="--w:${+x.now}%"></i><span>${+x.now}%</span></div></td><td class="d" data-l="Resolves by">${fd(x.resolves)}</td></tr>`).join("")}</tbody></table></div>`;
const index = T.map((x, i) => {
  const k = C.filter(c => c.theater === x.id && c.status === "open").length;
  return `<a class="row s-${x.status}" href="/theaters/${x.id}"><span class="num">${i + 1}</span><b>${esc(x.name)}</b><span class="st">${SL[x.status]}</span><small>${esc(x.sub)} · ${k} open</small></a>`;
}).join("");

const pages = {};

// Today: feed of stories that moved, resolving-soon strip
const latest = B[0];
const soon = [...C].filter(x => x.status === "open").sort((a, b) => a.resolves.localeCompare(b.resolves) || a.id.localeCompare(b.id)).slice(0, 5);
const fcLine = c => `<li><a href="/stories/${c.story}#f-${esc(c.id)}">${esc(c.forecast)}</a> <span class="od">${odds(c)}</span></li>`;
const card = s => {
  const e = s.timeline[0], th0 = th(s.theater);
  return `<article class="sc s-${th0.status}"><p class="sm">${stTag(s)}<a href="/theaters/${th0.id}">${esc(th0.name)}</a><span>Updated ${fd(s.updated)}</span>${draftTag(s)}</p>
<h3><a href="/stories/${s.slug}">${esc(s.title)}</a></h3><p class="s1">${esc(s.summary[0])}</p>
${e ? `<p class="le"><b>${fd(e.date)}:</b> ${esc(e.headline)}</p>` : ""}${lensLines(s.lenses)}
${sfc(s).length ? `<ul class="fl2">${sfc(s).map(fcLine).join("")}</ul>` : ""}</article>`;
};
const soonStrip = `<div class="soon">${soon.map(c => `<a class="sn" href="${storyOf(c) ? `/stories/${c.story}#f-${esc(c.id)}` : `/ledger#f-${esc(c.id)}`}"><span class="cdl">${cd(c.resolves)}</span><b>${esc(c.forecast)}</b><span class="od">Camilot: ${odds(c)}</span></a>`).join("")}</div>`;
pages["index.html"] = page({
  url: "/", nav: "/", desc: SITE.description, og: { kicker: "Open-source intelligence", title: "South Asia and the Indian Ocean, forecast in public", sub: "Every judgement published as a dated forecast with a probability, then scored." },
  body: `<section class="top"><div class="g">
<div class="hero"><div><h1>What moved in South Asia and the Indian Ocean</h1><p class="dek">Each situation has one living page: the latest state, what it sets off, a dated record that is never deleted, and our odds, scored in public.</p></div>
<div><p class="lbl">Track record</p><div class="rule">${record}</div></div></div>
${lensBar}
<p class="lbl" style="margin-top:28px">Resolving soon</p>${soonStrip}
</div></section>
<section><div class="g"><div class="fh"><h2>Latest</h2><a class="more" href="/stories">All stories</a></div>
<div class="feed">${live.length ? live.map(card).join("") : `<div class="empty">No stories yet.</div>`}</div>
${sampleNote}</div></section>
<section><div class="g">
<div class="front" style="margin-top:0"><div class="rule">${map()}</div><div class="idx rule"><p class="lbl" style="margin:10px 0 0">Theaters</p>${index}</div></div>
</div></section>
<section><div class="g"><div class="split">
<div><p class="lbl">Latest brief · ${fd(latest.date)}</p><h2><a href="/briefs/${latest.id}" style="color:inherit;text-decoration:none">${esc(latest.title)}</a></h2><p class="bl" style="margin-top:10px">${esc(latest.bottomLine)}</p><a class="more" href="/briefs/${latest.id}">Read Brief ${esc(latest.id)}</a></div>
<div><p class="lbl">How it works</p><p>Every story page keeps its full record: new developments go on top, nothing is removed. When news moves one of our forecasts, the change is logged with the date and the reason.</p><p>Pick a lens above to see what each story means for markets, shipping, business, travel or everyday life. Your choice is remembered across the site.</p><a class="more" href="/method">Read the method</a></div>
</div></div></section>`
});

// Stories index and one living page per situation
const storyRow = s => `<a class="srow" href="/stories/${s.slug}"><span class="sm">${stTag(s)}${esc(th(s.theater).name)} · Updated ${fd(s.updated)}${draftTag(s)}</span><b>${esc(s.title)}</b><p>${esc(s.summary[0])}</p></a>`;
pages["stories.html"] = page({
  url: "/stories", nav: "/stories", title: "Stories", desc: "Every situation Camilot follows, each on one living page with a dated timeline and odds history.", ogImage: "home",
  body: `<section><div class="g"><h1>Stories</h1><p class="dek">One living page per situation. Active stories are moving now, cooling ones have gone quiet, and resolved ones stay here for the record.</p>
${["active", "cooling", "resolved"].map(st => { const l = feed.filter(s => s.status === st); return `<h2 style="margin-top:36px">${STL[st]}</h2><div class="list2 rule">${l.length ? l.map(storyRow).join("") : `<div class="empty">None right now.</div>`}</div>`; }).join("")}
</div></section>`
});
for (const s of S) {
  const t0 = th(s.theater), fcs = sfc(s);
  const items = [...s.timeline.map(e => ({ ...e, k: "news" })), ...fcs.flatMap(c => { let prev = c.p; return c.updates.map(u => { const r = { ...u, k: "odds", c, from: prev }; prev = u.p; return r; }); })]
    .sort((a, b) => b.date.localeCompare(a.date) || (a.k === "odds" ? -1 : 1));
  const tl = items.map(e => e.k === "odds"
    ? `<li class="od-e"><time datetime="${e.date}">${fd(e.date)}</time><div><h3>Odds moved: ${esc(e.c.forecast)}</h3><p class="mv"><b>${+e.from}% to ${+e.p}%.</b> ${esc(e.why.replace(/^./, m => m.toUpperCase()))}</p>${srcs(e.sources)}${draftTag(e)}</div></li>`
    : `<li><time datetime="${e.date}">${fd(e.date)}</time><div><h3>${esc(e.headline)}${draftTag(e)}</h3><p>${esc(e.text)}</p>${lensLines(e.lenses)}${srcs(e.sources)}</div></li>`).join("");
  const fcBlock = c => {
    let prev = c.p;
    const hist = [`<li><time datetime="${c.opened}">${fd(c.opened)}</time> Opened at <b>${+c.p}%</b></li>`, ...c.updates.map(u => { const r = `<li><time datetime="${u.date}">${fd(u.date)}</time> ${+prev}% to <b>${+u.p}%</b>${draftTag(u)}</li>`; prev = u.p; return r; })].reverse().join("");
    return `<div class="fcard" id="f-${esc(c.id)}"><p class="sm">Forecast ${esc(c.id)} · ${cd(c.resolves)}</p><h3>${esc(c.forecast)}</h3><small class="cr">${esc(c.criteria)}</small>
<div class="vs"><div><span class="lbl">Camilot</span><span class="big">${+c.now}%</span></div><div class="crowd"><span class="lbl">Readers</span><span class="big" data-crowd="${esc(c.id)}">–</span></div></div>
${poll(c)}<details class="hist"><summary>Odds history</summary><ul>${hist}</ul></details></div>`;
  };
  pages[`stories/${s.slug}.html`] = page({
    url: `/stories/${s.slug}`, nav: "/stories", title: s.title, desc: s.summary.join(" "), ogImage: `theaters-${s.theater}`,
    body: `<section><div class="g">
<p class="crumb"><a href="/stories">Stories</a> / <a href="/theaters/${t0.id}">${esc(t0.name)}</a></p>
<p class="sm big-sm">${stTag(s)}<span>Updated ${fd(s.updated)}</span>${draftTag(s)}</p>
<h1>${esc(s.title)}</h1>
<div class="story">
<div class="lead">${s.summary.map(l => `<p>${esc(l)}</p>`).join("")}
${lensBar}<div class="lensbox">${lensLines(s.lenses)}${LENSES.filter(([k]) => !(s.lenses || {})[k]).map(([k, l]) => `<p class="ll none" data-ll="${k}">Nothing in this story changes much for ${l.toLowerCase()} readers right now.</p>`).join("")}</div></div>
<div><p class="lbl">Chain of effects</p><ol class="chain">${s.chain.map(x => `<li><p><b>What happens:</b> ${esc(x.event)}</p><p><b>What it moves:</b> ${esc(x.moves)}</p><p><b>What it means:</b> ${esc(x.means)}</p></li>`).join("")}</ol></div>
</div></div></section>
${fcs.length ? `<section><div class="g"><h2>Forecasts in this story</h2><p class="dek s">Our odds next to what readers think. Vote once per forecast; you can change your answer until it resolves.</p><div class="fcards">${fcs.map(fcBlock).join("")}</div></div></section>` : ""}
<section><div class="g"><h2>Timeline</h2><p class="dek s">Newest first. Entries are added as the story develops and never removed.</p><ol class="tl">${tl}</ol></div></section>`
  });
}

// Ledger
pages["ledger.html"] = page({
  url: "/ledger", nav: "/ledger", title: "Ledger", desc: "Every Camilot forecast, with its probability, deadline and result. Never edited.", og: { kicker: "The Ledger", title: "Every forecast, dated and scored in public", sub: `${C.length} forecasts · ${C.length - resolved.length} open · Brier score ${brier}` },
  body: `<section><div class="g">
<div class="hero"><div><h1>The Ledger</h1><p class="dek">Forecasts are logged the day they are made. The question and deadline never change, and every move in the odds is dated with its reason. Accuracy is the Brier score on the opening odds: 0 is perfect, 0.25 is a coin flip.</p></div><div><p class="lbl">Track record</p><div class="rule">${record}</div></div></div>
<div class="tabs" role="group" aria-label="Filter by theater"><button class="tab" data-t="all" aria-pressed="true">All</button>${T.map(x => `<button class="tab" data-t="${x.id}" aria-pressed="false">${esc(x.name)}</button>`).join("")}</div>
${table(C)}
${sampleNote}
</div></section>
<section id="scorecard"><div class="g"><h2>Camilot against the crowd</h2><p class="dek s">Readers vote on every open forecast. When a forecast resolves, we score our odds and the crowd's share of yes votes the same way, with the Brier score.</p>
${C.filter(x => x.status !== "open" && x.crowd != null).length ? `<div class="scroll"><table><thead><tr><th>No.</th><th>Forecast</th><th>Result</th><th>Camilot</th><th>Crowd</th></tr></thead><tbody>${C.filter(x => x.status !== "open" && x.crowd != null).map(x => { const o = x.status === "right" ? 1 : 0, bc = ((x.p / 100 - o) ** 2).toFixed(2), bp = ((x.crowd / 100 - o) ** 2).toFixed(2); return `<tr><td class="n">${esc(x.id)}</td><td>${esc(x.forecast)}</td><td>${SO[x.status]}</td><td>${+x.p}% (${bc})</td><td>${+x.crowd}% (${bp})</td></tr>`; }).join("")}</tbody></table></div>` : `<div class="empty">No forecast has resolved yet. The first one closes on ${fd([...C].filter(x => x.status === "open").sort((a, b) => a.resolves.localeCompare(b.resolves))[0]?.resolves || "2027-01-31")}.</div>`}
</div></section>`,
  script: `<script>{const tabs=document.querySelector(".tabs"),rs=[...document.querySelectorAll("tbody tr[data-t]")];const set=t=>{for(const b of tabs.children)b.setAttribute("aria-pressed",b.dataset.t===t);for(const r of rs)r.hidden=!(t==="all"||r.dataset.t===t)};tabs.addEventListener("click",e=>{const b=e.target.closest(".tab");if(b){set(b.dataset.t);history.replaceState(null,"",b.dataset.t==="all"?location.pathname:"#"+b.dataset.t)}});const h=location.hash.slice(1);if(h&&[...tabs.children].some(b=>b.dataset.t===h))set(h)}</script>`
});

// Theaters index + one page per theater
pages["theaters.html"] = page({
  url: "/theaters", nav: "/theaters", title: "Theaters", desc: "The six theaters Camilot watches across South Asia and the Indian Ocean.",
  body: `<section><div class="g"><h1>Theaters</h1><p class="dek">Six hotspots, each with its own file: current status, what is watched, where the first signal shows up, and open forecasts.</p>
<div class="cards">${T.map((x, i) => `<a class="th s-${x.status}" href="/theaters/${x.id}"><div class="hd"><span class="num">${i + 1}</span><h3>${esc(x.name)}</h3></div><p><span class="st">${SL[x.status]}</span> · ${esc(x.sub)} · ${C.filter(c => c.theater === x.id && c.status === "open").length} open</p></a>`).join("")}</div>
${sampleNote}</div></section>`
});
for (const x of T) {
  const tfc = C.filter(c => c.theater === x.id);
  pages[`theaters/${x.id}.html`] = page({
    url: `/theaters/${x.id}`, nav: "/theaters", title: x.name, desc: `${x.name}: ${SL[x.status]}. ${x.sub}. Camilot theater file.`, og: { kicker: "Theater file", title: x.name, sub: x.sub, status: x.status },
    body: `<section><div class="g">
<p class="crumb"><a href="/theaters">Theaters</a> / ${esc(x.name)}</p>
<h1>${esc(x.name)}</h1><p class="dek">${esc(x.sub)}</p>
<div class="file s-${x.status}">
<div class="rule">${map(x.id)}</div>
<div class="rule" style="padding-top:14px"><div class="status"><span class="num">${num(x.id)}</span><span class="st" style="font-size:15px">${SL[x.status]}</span></div>
<h4>Current assessment${draftTag(x)}</h4><p class="assess">${esc(x.assessment)}</p>
<h4>What we watch</h4><ul>${x.watching.map(v => `<li>${esc(v)}</li>`).join("")}</ul>
<h4>Where the first signal shows up</h4><ul>${x.signals.map(v => `<li>${esc(v)}</li>`).join("")}</ul></div>
</div></div></section>
${S.filter(st => st.theater === x.id).length ? `<section><div class="g"><h2>Stories in ${esc(x.name)}</h2><div class="list2 rule">${feed.filter(st => st.theater === x.id).map(storyRow).join("")}</div></div></section>` : ""}
<section><div class="g"><h2>Forecasts on ${esc(x.name)}</h2>${table(tfc)}<a class="more" href="/ledger#${x.id}">Open in the Ledger</a></div></section>`
  });
}

// Briefs
pages["briefs.html"] = page({
  url: "/briefs", nav: "/briefs", title: "Briefs", desc: "Camilot's weekly briefs: what changed, why it matters, what to watch.",
  body: `<section><div class="g"><h1>Weekly briefs</h1><p class="dek">One page every Sunday: the bottom line, what changed, why it matters and what to watch next.</p>
<div class="list rule" style="margin-top:24px">${B.map(b => `<a href="/briefs/${b.id}"><span>Brief ${esc(b.id)}<br>${fd(b.date)}</span><div><b>${esc(b.title)}</b><p>${esc(b.bottomLine)}</p></div></a>`).join("")}</div>
${sampleNote}</div></section>`
});
for (const b of B) {
  const bfc = C.filter(c => (b.forecasts || []).includes(c.id));
  pages[`briefs/${b.id}.html`] = page({
    url: `/briefs/${b.id}`, nav: "/briefs", title: `Brief ${b.id}: ${b.title}`, desc: b.bottomLine, og: { kicker: `Brief ${b.id} · ${fd(b.date)}`, title: b.title, sub: b.bottomLine },
    body: `<section><div class="g">
<p class="crumb"><a href="/briefs">Briefs</a> / Brief ${esc(b.id)}</p><h1>${esc(b.title)}</h1>
<div class="art"><div class="meta"><b>Brief ${esc(b.id)}</b>${fd(b.date)}<br>Confidence: ${esc(b.confidence)}</div>
<div><p class="bl">${esc(b.bottomLine)}</p>${b.sections.map(s => `<h4>${esc(s.h)}</h4>${(s.p || []).map(t => `<p>${esc(t)}</p>`).join("")}${s.list ? `<ul>${s.list.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}`).join("")}</div></div>
${sampleNote}</div></section>
${bfc.length ? `<section><div class="g"><h2>Forecasts in this brief</h2>${table(bfc)}</div></section>` : ""}`
  });
}

// Search: region or topic, combined with a lens
const IDX = [];
for (const s of S) {
  const t0 = th(s.theater);
  IDX.push({ u: `/stories/${s.slug}`, t: s.title, x: s.summary.join(" "), y: s.chain.map(c => [c.event, c.moves, c.means].join(" ")).join(" "), r: t0.id, rn: t0.name, d: s.updated, k: "Story", l: s.lenses || {}, st: s.status });
  for (const e of s.timeline) IDX.push({ u: `/stories/${s.slug}`, t: e.headline, x: e.text, r: t0.id, rn: t0.name, d: e.date, k: s.title, l: { ...(s.lenses || {}), ...(e.lenses || {}) }, st: s.status });
}
for (const c of C) IDX.push({ u: storyOf(c) ? `/stories/${c.story}#f-${c.id}` : `/ledger#f-${c.id}`, t: c.forecast, x: c.criteria, r: c.theater, rn: th(c.theater).name, d: c.opened, k: `Forecast ${c.id} · ${c.now}%`, l: (storyOf(c) || {}).lenses || {}, st: c.status });
pages["search.html"] = page({
  url: "/search", nav: "/search", title: "Search", desc: "Search Camilot's stories, timeline entries and forecasts by region, topic and lens.", ogImage: "home",
  body: `<section><div class="g"><h1>Search</h1><p class="dek">Find stories, timeline entries and forecasts. Pick a region and a lens to see only what matters to you.</p>
<form class="sf" role="search" action="/search"><label><span>Words</span><input type="search" name="q" placeholder="Hormuz, Hasina, Agni, refugees" autocomplete="off"></label>
<label><span>Region</span><select name="region"><option value="">All regions</option>${T.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select></label>
<label><span>Lens</span><select name="lens"><option value="">Any</option>${LENSES.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label></form>
<p class="sr-c lbl" aria-live="polite"></p><div class="sr list2 rule"></div></div></section>`
});

// Account: sign in to vote, personal track record, delete account
const FCDATA = C.map(c => ({ id: c.id, f: c.forecast, p: c.p, now: c.now, st: c.status, r: c.resolves, s: storyOf(c) ? c.story : null }));
pages["account.html"] = page({
  url: "/account", nav: "/account", title: "Your account", desc: "Sign in to vote on Camilot's forecasts and keep a private record of your calls against ours.", ogImage: "home",
  body: `<section><div class="g acc">
<div class="acc-out" hidden><h1>Sign in to vote</h1><p class="dek">Reading stays free and open. An account lets you vote on forecasts and keeps your own record of calls next to Camilot's.</p>
<div class="tabs" role="tablist" aria-label="Ways to sign in"><button class="tab" role="tab" data-m="google" aria-pressed="true">Google</button><button class="tab" role="tab" data-m="user" aria-pressed="false">Username and password</button>${SITE.emailLink ? `<button class="tab" role="tab" data-m="email" aria-pressed="false">Email link</button>` : ""}</div>
<div class="am" data-m="google"><button type="button" class="btn pri g-in">Continue with Google</button><p class="fine">We receive your email address from Google. Nothing is posted anywhere.</p></div>
<div class="am" data-m="user" hidden><form class="uf" autocomplete="on"><label><span>Username</span><input name="u" autocomplete="username" required minlength="3" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" title="3 to 24 letters, numbers or underscores"></label><label><span>Password</span><input name="pw" type="password" autocomplete="current-password" required minlength="8" maxlength="72"></label><div class="ub"><button type="submit" class="btn pri" data-a="in">Sign in</button><button type="submit" class="btn" data-a="up">Create account</button></div></form>
<p class="fine">Usernames need no email. That also means there is no way to reset a forgotten password, so keep it somewhere safe.</p></div>
${SITE.emailLink ? `<div class="am" data-m="email" hidden><form class="ef"><label><span>Email</span><input name="e" type="email" autocomplete="email" required></label><button type="submit" class="btn pri">Email me a sign-in link</button></form></div>` : ""}
<p class="amsg" aria-live="polite"></p>
<h2 style="margin-top:36px">What we keep</h2><ul class="keep"><li>Your sign-in: your email from Google or email link, or your username. Passwords are stored scrambled by our sign-in provider, Supabase.</li><li>A display name, if you choose one.</li><li>Your votes, with a scrambled code of your network address to stop vote-stuffing.</li></ul><p class="fine">You can delete your account and every vote at any time from this page. <a href="/privacy">Privacy Policy</a></p></div>
<div class="acc-in" hidden><p class="lbl">Your account</p><h1 class="who"></h1><p class="dek s em"></p>
<form class="nf"><label><span>Display name</span><input name="n" maxlength="40" minlength="2" required></label><button type="submit" class="btn">Save name</button></form>
<h2 style="margin-top:36px">Your record</h2><p class="dek s">Your calls next to Camilot's. A call counts as yes when you voted yes, and Camilot's when our opening odds were above 50%.</p>
<div class="rec2"></div><div class="mine list2 rule"></div>
<div class="ab"><button type="button" class="btn so-out">Sign out</button><button type="button" class="btn danger del">Delete my account</button></div><p class="amsg2" aria-live="polite"></p></div>
<noscript><p>Signing in needs JavaScript.</p></noscript>
</div></section>
<script type="application/json" id="fcdata">${JSON.stringify(FCDATA).replace(/</g, "\\u003c")}</script>`
});

// Method
const WEP = [["Almost no chance", 1, 5], ["Very unlikely", 5, 20], ["Unlikely", 20, 45], ["Roughly even", 45, 55], ["Likely", 55, 80], ["Very likely", 80, 95], ["Almost certain", 95, 99]];
pages["method.html"] = page({
  url: "/method", nav: "/method", title: "Method", desc: "How Camilot grades sources, words its probabilities, scores forecasts and logs corrections.", og: { kicker: "Method", title: "How Camilot grades sources and scores forecasts" },
  body: `<section><div class="g"><h1>Method</h1><p class="dek">How sources are graded, what the probability words mean, how forecasts are scored, and every correction ever made.</p></div></section>
<section><div class="g"><h2>Probability words</h2><p class="dek s">Each word is fixed to a range, so "likely" means the same thing every time.</p>
<div class="ruler">${WEP.map(([w, a, b]) => `<div style="left:${a}%;width:${b - a}%" title="${esc(w)}">${b - a >= 10 ? esc(w) : ""}</div>`).join("")}</div>
<div class="ticks"><span style="left:0;transform:none">0%</span><span style="left:25%">25%</span><span style="left:50%">50%</span><span style="left:75%">75%</span><span style="right:0;transform:none">100%</span></div>
<div class="wep">${WEP.map(([w, a, b]) => `<div><b>${a}–${b}%</b>${esc(w)}</div>`).join("")}</div></div></section>
<section><div class="g"><div class="split">
<div><h2>Source grading</h2><p class="dek s">Each source gets two marks under the NATO Admiralty system: the source's reliability and the item's credibility.</p>
<div class="scroll"><table><thead><tr><th>Source</th><th>Information</th></tr></thead><tbody>
<tr><td>A Reliable</td><td>1 Confirmed by other sources</td></tr><tr><td>B Usually reliable</td><td>2 Probably true</td></tr><tr><td>C Fairly reliable</td><td>3 Possibly true</td></tr><tr><td>D Not usually reliable</td><td>4 Doubtful</td></tr><tr><td>E Unreliable</td><td>5 Improbable</td></tr><tr><td>F Cannot be judged</td><td>6 Cannot be judged</td></tr></tbody></table></div></div>
<div><h2>Scoring</h2><p class="dek s">Every resolved forecast gets a Brier score: the squared gap between the probability given and what happened.</p>
<p>A 70% forecast that comes true scores 0.09. The same forecast proven wrong scores 0.49. Always saying 50% scores 0.25, so anything lower than that beats a coin flip.</p>
<h2 style="margin-top:28px">When the odds move</h2><p>News can change what we think. When it does, we log the new probability on the forecast with the date and the reason, and show it on the story page. The question, the deadline and the test never change.</p><p>The Brier score uses the probability we published on the day the forecast opened, so a late change can never hide a bad first call.</p>
<h2 style="margin-top:28px">Reader poll</h2><p>Readers can vote yes or no on every open forecast. The crowd's figure is the share of yes votes and appears once ten people have voted. When a forecast resolves we score the crowd the same way as Camilot, on the Ledger.</p>
<h2 style="margin-top:28px">Standards</h2><ul><li>Every forecast has a probability, a deadline and a test anyone can check.</li><li>The question, deadline and test of a published forecast are never edited. Probability changes are logged with a date and a reason.</li><li>Story timelines only grow: entries are added, never removed. Mistakes are fixed in the open and listed under Corrections.</li><li>Open sources only, and every timeline entry links to them.</li></ul></div>
</div></div></section>
<section id="corrections"><div class="g"><h2>Corrections</h2><p class="dek s">Every error is recorded with what was wrong, what changed and when. Nothing is deleted.</p>
${K.length ? `<div class="scroll"><table><thead><tr><th>Date</th><th>Page</th><th>What changed</th></tr></thead><tbody>${K.map(k => `<tr><td class="d">${fd(k.date)}</td><td>${esc(k.page)}</td><td>${esc(k.change)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No corrections to date.</div>`}
</div></section>`
});

// Legal pages
const legal = (doc, url) => page({ url, title: doc.title, desc: doc.intro, body: `<section><div class="g legal"><h1>${esc(doc.title)}</h1><p class="crumb" style="margin-top:12px">Last updated ${fd(doc.updated)}</p><p class="dek">${esc(doc.intro)}</p>
${doc.sections.map(s => `<h2>${esc(s.h)}</h2>${(s.p || []).map(t => `<p>${link(t)}</p>`).join("")}${s.list ? `<ul>${s.list.map(t => `<li>${link(t)}</li>`).join("")}</ul>` : ""}${(s.after || []).map(t => `<p>${link(t)}</p>`).join("")}`).join("")}
</div></section>` });
const link = t => esc(t).replace(/contact@camilot\.app/g, '<a href="mailto:contact@camilot.app">contact@camilot.app</a>').replace(/\b((?:policies|adssettings|tools)\.google\.com(?:\/[\w/.-]*[\w/])?)/g, '<a href="https://$1">$1</a>').replace("Privacy Policy.", '<a href="/privacy">Privacy Policy</a>.').replace("Method page", '<a href="/method">Method page</a>');
pages["privacy.html"] = legal(PRIV, "/privacy");
pages["terms.html"] = legal(TERMS, "/terms");

pages["404.html"] = page({ url: "/404", title: "Not found", desc: SITE.description, body: `<section><div class="g"><h1>Page not found</h1><p class="dek">That page does not exist. Try the <a href="/">overview</a> or the <a href="/ledger">Ledger</a>.</p></div></section>` });

// write
fs.rmSync("dist", { recursive: true, force: true });
for (const [f, html] of Object.entries(pages)) {
  const p = path.join("dist", f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, html);
}
fs.cpSync("assets", "dist/assets", { recursive: true });
fs.writeFileSync("dist/search-index.json", JSON.stringify(IDX));
// sitemap, robots, preview-image list
const today = new Date().toISOString().slice(0, 10);
const urls = Object.keys(pages).filter(f => f !== "404.html").map(f => f === "index.html" ? "/" : "/" + f.replace(/\.html$/, ""));
fs.writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE.url}${u}</loc><lastmod>${today}</lastmod></url>`).join("\n")}\n</urlset>\n`);
fs.writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`);
fs.writeFileSync("og-cards.json", JSON.stringify(OG, null, 1));
const missing = OG.filter(o => !fs.existsSync(`assets/og/${o.slug}.png`)).map(o => o.slug);
if (missing.length) console.log("Preview images missing for: " + missing.join(", ") + "  (run: python3 og.py)");
console.log(`Built ${Object.keys(pages).length} pages`);
