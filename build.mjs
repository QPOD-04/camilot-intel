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
const B = fs.readdirSync("data/briefs").filter(f => f.endsWith(".json")).map(f => R("data/briefs/" + f)).sort((a, b) => b.id.localeCompare(a.id));

const esc = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const Mo = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fd = s => { const [y, m, d] = s.split("-"); return `${+d} ${Mo[m - 1]} ${y}`; };
const SL = { watch: "Watch", elevated: "Elevated", active: "Active" };
const th = id => T.find(x => x.id === id);
const num = id => T.findIndex(x => x.id === id) + 1;
const SO = { open: "Open", right: "Correct", wrong: "Incorrect" };

// track record
const resolved = C.filter(x => x.status !== "open");
const brier = resolved.length ? (resolved.reduce((a, x) => a + (x.p / 100 - (x.status === "right" ? 1 : 0)) ** 2, 0) / resolved.length).toFixed(2) : "–";
const record = `<div class="rec">${[[C.length, "Forecasts"], [C.length - resolved.length, "Open"], [resolved.length, "Resolved"], [brier, "Brier score"]].map(([n, l]) => `<div><span class="fn">${esc(n)}</span><small>${l}</small></div>`).join("")}</div>`;
const sampleNote = SITE.sample ? `<p class="note">Statuses, assessments and forecasts on this site are samples for layout and will be replaced before launch.</p>` : "";

const logo = `<svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="13" cy="13" r="4" fill="currentColor"/><path d="M13 0v6M13 20v6M0 13h6M20 13h6" stroke="currentColor" stroke-width="2"/></svg>`;
const NAV = [["/", "Overview"], ["/ledger", "Ledger"], ["/theaters", "Theaters"], ["/briefs", "Briefs"], ["/method", "Method"]];

function page({ url, title, desc, nav, body, script = "" }) {
  const full = title ? `${title} | Camilot` : "Camilot | Open-source intelligence on South Asia";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE.url}${url}">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#312e81">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
</head>
<body>
<header class="mast"><div class="g">
<a class="word" href="/">${logo}Camilot</a>
<nav aria-label="Main">${NAV.map(([h, l]) => `<a href="${h}"${nav === h ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
</div></header>
<main>${body}</main>
<footer><div class="g"><span>Camilot. Open sources. Public forecasts. Every miss recorded.</span><span>${SITE.x ? `<a href="${esc(SITE.x)}">Follow on X</a>` : ""}</span></div></footer>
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

const rows = list => list.map(x => `<tr data-t="${x.theater}"><td class="n" data-l="No.">${esc(x.id)}</td><td class="f" data-l="Forecast">${esc(x.forecast)}</td><td class="d" data-l="Theater"><a href="/theaters/${x.theater}">${esc(th(x.theater).name)}</a></td><td data-l="Probability"><div class="pb"><i style="--w:${+x.p}%"></i><span>${+x.p}%</span></div></td><td class="d" data-l="Opened">${fd(x.opened)}</td><td class="d" data-l="Resolves by">${fd(x.resolves)}</td><td data-l="Status"><span class="so ${x.status}">${SO[x.status]}</span></td></tr>`).join("");
const table = list => `<div class="scroll"><table class="stack"><thead><tr><th>No.</th><th>Forecast</th><th>Theater</th><th>Probability</th><th>Opened</th><th>Resolves by</th><th>Status</th></tr></thead><tbody>${list.length ? rows(list) : `<tr><td colspan="7" class="empty">No forecasts yet.</td></tr>`}</tbody></table></div>`;

const mini = list => `<div class="scroll"><table class="stack"><thead><tr><th>No.</th><th>Forecast</th><th>Probability</th><th>Resolves by</th></tr></thead><tbody>${list.map(x => `<tr><td class="n" data-l="No.">${esc(x.id)}</td><td class="f" data-l="Forecast">${esc(x.forecast)} <a href="/theaters/${x.theater}" style="color:var(--mute);font-weight:400;font-size:13px;white-space:nowrap">${esc(th(x.theater).name)}</a></td><td data-l="Probability"><div class="pb"><i style="--w:${+x.p}%"></i><span>${+x.p}%</span></div></td><td class="d" data-l="Resolves by">${fd(x.resolves)}</td></tr>`).join("")}</tbody></table></div>`;
const index = T.map((x, i) => {
  const k = C.filter(c => c.theater === x.id && c.status === "open").length;
  return `<a class="row s-${x.status}" href="/theaters/${x.id}"><span class="num">${i + 1}</span><b>${esc(x.name)}</b><span class="st">${SL[x.status]}</span><small>${esc(x.sub)} · ${k} open</small></a>`;
}).join("");

const pages = {};

// Overview
const latest = B[0];
const soon = [...C].filter(x => x.status === "open").sort((a, b) => a.resolves.localeCompare(b.resolves)).slice(0, 4);
pages["index.html"] = page({
  url: "/", nav: "/", desc: SITE.description,
  body: `<section><div class="g">
<div class="hero"><div><h1>Open-source intelligence on South Asia and the Indian Ocean</h1><p class="dek">Six theaters, watched daily. Every judgement is published as a dated forecast with a probability, then scored when it resolves.</p></div>
<div><p class="lbl">Track record</p><div class="rule">${record}</div></div></div>
<div class="front"><div class="rule">${map()}</div><div class="idx rule"><p class="lbl" style="margin:10px 0 0">Theaters</p>${index}</div></div>
${sampleNote}
</div></section>
<section><div class="g"><div class="split">
<div><p class="lbl">Latest brief · ${fd(latest.date)}</p><h2><a href="/briefs/${latest.id}" style="color:inherit;text-decoration:none">${esc(latest.title)}</a></h2><p class="bl" style="margin-top:10px">${esc(latest.bottomLine)}</p><a class="more" href="/briefs/${latest.id}">Read Brief ${esc(latest.id)}</a></div>
<div><p class="lbl">Resolving soonest</p>${mini(soon)}<a class="more" href="/ledger">See the full Ledger</a></div>
</div></div></section>`
});

// Ledger
pages["ledger.html"] = page({
  url: "/ledger", nav: "/ledger", title: "Ledger", desc: "Every Camilot forecast, with its probability, deadline and result. Never edited.",
  body: `<section><div class="g">
<div class="hero"><div><h1>The Ledger</h1><p class="dek">Forecasts are logged the day they are made and never edited. Accuracy is the Brier score: 0 is perfect, 0.25 is a coin flip.</p></div><div><p class="lbl">Track record</p><div class="rule">${record}</div></div></div>
<div class="tabs" role="group" aria-label="Filter by theater"><button class="tab" data-t="all" aria-pressed="true">All</button>${T.map(x => `<button class="tab" data-t="${x.id}" aria-pressed="false">${esc(x.name)}</button>`).join("")}</div>
${table(C)}
${sampleNote}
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
  const fc = C.filter(c => c.theater === x.id);
  pages[`theaters/${x.id}.html`] = page({
    url: `/theaters/${x.id}`, nav: "/theaters", title: x.name, desc: `${x.name}: ${SL[x.status]}. ${x.sub}. Camilot theater file.`,
    body: `<section><div class="g">
<p class="crumb"><a href="/theaters">Theaters</a> / ${esc(x.name)}</p>
<h1>${esc(x.name)}</h1><p class="dek">${esc(x.sub)}</p>
<div class="file s-${x.status}">
<div class="rule">${map(x.id)}</div>
<div class="rule" style="padding-top:14px"><div class="status"><span class="num">${num(x.id)}</span><span class="st" style="font-size:15px">${SL[x.status]}</span></div>
<h4>Current assessment</h4><p class="assess">${esc(x.assessment)}</p>
<h4>What we watch</h4><ul>${x.watching.map(v => `<li>${esc(v)}</li>`).join("")}</ul>
<h4>Where the first signal shows up</h4><ul>${x.signals.map(v => `<li>${esc(v)}</li>`).join("")}</ul></div>
</div></div></section>
<section><div class="g"><h2>Forecasts on ${esc(x.name)}</h2>${table(fc)}<a class="more" href="/ledger#${x.id}">Open in the Ledger</a></div></section>`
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
  const fc = C.filter(c => (b.forecasts || []).includes(c.id));
  pages[`briefs/${b.id}.html`] = page({
    url: `/briefs/${b.id}`, nav: "/briefs", title: `Brief ${b.id}: ${b.title}`, desc: b.bottomLine,
    body: `<section><div class="g">
<p class="crumb"><a href="/briefs">Briefs</a> / Brief ${esc(b.id)}</p><h1>${esc(b.title)}</h1>
<div class="art"><div class="meta"><b>Brief ${esc(b.id)}</b>${fd(b.date)}<br>Confidence: ${esc(b.confidence)}</div>
<div><p class="bl">${esc(b.bottomLine)}</p>${b.sections.map(s => `<h4>${esc(s.h)}</h4>${(s.p || []).map(t => `<p>${esc(t)}</p>`).join("")}${s.list ? `<ul>${s.list.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}`).join("")}</div></div>
${sampleNote}</div></section>
${fc.length ? `<section><div class="g"><h2>Forecasts in this brief</h2>${table(fc)}</div></section>` : ""}`
  });
}

// Method
const WEP = [["Almost no chance", 1, 5], ["Very unlikely", 5, 20], ["Unlikely", 20, 45], ["Roughly even", 45, 55], ["Likely", 55, 80], ["Very likely", 80, 95], ["Almost certain", 95, 99]];
pages["method.html"] = page({
  url: "/method", nav: "/method", title: "Method", desc: "How Camilot grades sources, words its probabilities, scores forecasts and logs corrections.",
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
<h2 style="margin-top:28px">Standards</h2><ul><li>Every forecast has a probability, a deadline and a test anyone can check.</li><li>Published forecasts are never edited. Updates are new forecasts.</li><li>Open sources only.</li></ul></div>
</div></div></section>
<section id="corrections"><div class="g"><h2>Corrections</h2><p class="dek s">Every error is recorded with what was wrong, what changed and when. Nothing is deleted.</p>
${K.length ? `<div class="scroll"><table><thead><tr><th>Date</th><th>Page</th><th>What changed</th></tr></thead><tbody>${K.map(k => `<tr><td class="d">${fd(k.date)}</td><td>${esc(k.page)}</td><td>${esc(k.change)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="empty">No corrections to date.</div>`}
</div></section>`
});

pages["404.html"] = page({ url: "/404", title: "Not found", desc: SITE.description, body: `<section><div class="g"><h1>Page not found</h1><p class="dek">That page does not exist. Try the <a href="/">overview</a> or the <a href="/ledger">Ledger</a>.</p></div></section>` });

// write
fs.rmSync("dist", { recursive: true, force: true });
for (const [f, html] of Object.entries(pages)) {
  const p = path.join("dist", f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, html);
}
fs.cpSync("assets", "dist/assets", { recursive: true });
console.log(`Built ${Object.keys(pages).length} pages`);
