/* Camilot site script: reader lens, countdowns, reader poll, search. No cookies; lens and poll ID live in local storage. */
(function () {
  "use strict";
  var root = document.documentElement;
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  // Lens: one choice, remembered across the site
  function setLens(l) {
    root.dataset.lens = l;
    store.set("lens", l);
    document.querySelectorAll(".lensbar button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.lens === l ? "true" : "false"); });
  }
  document.querySelectorAll(".lensbar").forEach(function (bar) {
    bar.addEventListener("click", function (e) { var b = e.target.closest("button[data-lens]"); if (b) setLens(b.dataset.lens); });
  });
  setLens(root.dataset.lens || "everyday");

  // Countdowns to a forecast's resolve date (end of that day, UTC)
  var now = Date.now();
  document.querySelectorAll(".cd[data-d]").forEach(function (el) {
    var end = Date.parse(el.dataset.d + "T23:59:59Z");
    if (isNaN(end)) return;
    var days = Math.ceil((end - now) / 864e5);
    if (days > 1) el.textContent = days + " days left";
    else if (days === 1) el.textContent = "Last day";
    else el.textContent = "Resolving now";
  });

  // Reader poll
  var polls = document.querySelectorAll(".poll[data-f]");
  if (polls.length) {
    var MIN = 10;
    var cid = store.get("pollId");
    if (!cid || !/^[a-f0-9]{32}$/.test(cid)) {
      var a = new Uint8Array(16); crypto.getRandomValues(a);
      cid = Array.prototype.map.call(a, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
      store.set("pollId", cid);
    }
    var mine = {};
    try { mine = JSON.parse(store.get("pollVotes") || "{}") || {}; } catch (e) { mine = {}; }
    var shown = Date.now();
    var show = function (id, c) {
      var total = (c && c.yes + c.no) || 0;
      var big = document.querySelector('[data-crowd="' + id + '"]');
      var p = document.querySelector('.poll[data-f="' + id + '"]');
      var pr = p && p.querySelector(".pr");
      if (total >= MIN) {
        var pct = Math.round(100 * c.yes / total);
        if (big) big.textContent = pct + "%";
        if (pr) pr.textContent = total + " votes. " + pct + "% of readers say yes; Camilot says " + p.dataset.p + "%.";
      } else {
        if (big) big.textContent = "–";
        if (pr) pr.textContent = "The readers' figure appears after " + MIN + " votes (" + total + " so far).";
      }
      if (p) p.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", mine[id] === b.dataset.v ? "true" : "false"); });
    };
    var closed = function (msg) {
      polls.forEach(function (p) { p.querySelector(".pr").textContent = msg; p.querySelectorAll("button").forEach(function (b) { b.disabled = true; }); });
    };
    var ids = Array.prototype.map.call(polls, function (p) { return p.dataset.f; });
    fetch("/api/poll?ids=" + ids.join(","), { headers: { accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) { ids.forEach(function (id) { show(id, d.counts[id]); }); })
      .catch(function () { closed("Reader voting opens soon."); });

    // Small proof of work so mass voting by scripts costs real computing time
    var hex = function (buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); };
    var work = function (seed) {
      var enc = new TextEncoder(), n = 0;
      var step = function () {
        return crypto.subtle.digest("SHA-256", enc.encode(seed + ":" + n)).then(function (h) {
          var x = hex(h);
          if (x.slice(0, 3) === "000" && x.charCodeAt(3) < 52) return n;
          n++; return step();
        });
      };
      return step();
    };
    polls.forEach(function (p) {
      p.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-v]");
        if (!b || b.disabled) return;
        var id = p.dataset.f, v = b.dataset.v, pr = p.querySelector(".pr");
        if (Date.now() - shown < 1500) { pr.textContent = "Take a second to read the question first."; return; }
        p.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
        pr.textContent = "Recording your vote";
        var day = new Date().toISOString().slice(0, 10);
        work(id + ":" + v + ":" + cid + ":" + day).then(function (nonce) {
          return fetch("/api/vote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: id, v: v, cid: cid, day: day, nonce: nonce, t: Date.now() - shown, website: "" }) });
        }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (res) {
            if (!res.ok) throw res.d && res.d.error;
            mine[id] = v; store.set("pollVotes", JSON.stringify(mine));
            show(id, res.d.counts);
            pr.textContent = "Vote saved. " + pr.textContent;
          })
          .catch(function (err) {
            pr.textContent = err === "limit" ? "Too many votes from your network. Try again later." : "Your vote did not go through. Try again in a moment.";
          })
          .then(function () { p.querySelectorAll("button").forEach(function (x) { x.disabled = false; }); });
      });
    });
  }

  // Search page
  var form = document.querySelector("form.sf");
  if (form) {
    var out = document.querySelector(".sr"), cnt = document.querySelector(".sr-c"), idx = null;
    var LN = { markets: "Markets", shipping: "Shipping and trade", business: "Business", travel: "Travel", everyday: "Everyday" };
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    var fdate = function (s) { var p = s.split("-"); return +p[2] + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][p[1] - 1] + " " + p[0]; };
    var run = function () {
      var q = form.q.value.trim().toLowerCase(), r = form.region.value, l = form.lens.value;
      var u = new URLSearchParams(); if (q) u.set("q", q); if (r) u.set("region", r); if (l) u.set("lens", l);
      history.replaceState(null, "", location.pathname + (u.toString() ? "?" + u : ""));
      if (l) { root.dataset.lens = l; store.set("lens", l); }
      var words = q.split(/\s+/).filter(Boolean);
      var res = idx.filter(function (it) {
        if (r && it.r !== r) return false;
        if (l && !(it.l && it.l[l])) return false;
        var hay = (it.t + " " + it.x + " " + it.rn + " " + it.k).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) !== -1; });
      }).sort(function (a, b) { return b.d.localeCompare(a.d); }).slice(0, 60);
      cnt.textContent = res.length ? res.length + (res.length === 60 ? "+" : "") + " results" : "No results. Try fewer words or another region.";
      out.innerHTML = res.map(function (it) {
        return '<a class="srow" href="' + esc(it.u) + '"><span class="sm">' + esc(it.k) + " · " + esc(it.rn) + " · " + fdate(it.d) + "</span><b>" + esc(it.t) + "</b><p>" + esc(it.x) + "</p>" + (l && it.l[l] ? '<p class="ll"><b>' + LN[l] + ":</b> " + esc(it.l[l]) + "</p>" : "") + "</a>";
      }).join("");
    };
    var p0 = new URLSearchParams(location.search);
    form.q.value = p0.get("q") || ""; form.region.value = p0.get("region") || ""; form.lens.value = p0.get("lens") || "";
    form.addEventListener("submit", function (e) { e.preventDefault(); if (idx) run(); });
    form.addEventListener("input", function () { if (idx) run(); });
    fetch("/search-index.json").then(function (r) { return r.json(); }).then(function (d) { idx = d; run(); }).catch(function () { cnt.textContent = "Search could not load. Refresh the page to try again."; });
  }
})();
