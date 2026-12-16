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

  // Sign-in (Supabase Auth, called directly; no extra library)
  var SBU = root.dataset.sbu, SBK = root.dataset.sbk;
  var b64u = function (buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  var rand = function (n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return b64u(a); };
  var sbFetch = function (path, body, token) {
    var h = { apikey: SBK, "content-type": "application/json" };
    if (token) h.authorization = "Bearer " + token;
    return fetch(SBU + "/auth/v1/" + path, { method: "POST", headers: h, body: JSON.stringify(body || {}) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) throw d; return d; }); });
  };
  var saveSession = function (d) {
    if (!d || !d.access_token) throw { msg: "no session" };
    var s = { at: d.access_token, rt: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, uid: d.user && d.user.id, email: (d.user && d.user.email) || "" };
    store.set("camAuth", JSON.stringify(s));
    return s;
  };
  var session = function () {
    var s = null;
    try { s = JSON.parse(store.get("camAuth") || "null"); } catch (e) {}
    if (!s || !SBU) return Promise.resolve(null);
    if (s.exp - Date.now() > 60000) return Promise.resolve(s);
    return sbFetch("token?grant_type=refresh_token", { refresh_token: s.rt }).then(saveSession).catch(function () { store.set("camAuth", ""); return null; });
  };
  var signOut = function () {
    return session().then(function (s) { if (s) return sbFetch("logout", {}, s.at).catch(function () {}); }).then(function () { store.set("camAuth", ""); });
  };
  var goSignIn = function () {
    try { sessionStorage.setItem("camBack", location.pathname + location.hash); } catch (e) {}
    location.href = "/account";
  };
  var USERDOM = "@users.camilot.app";
  var nice = function (s) { return s && s.email ? (s.email.slice(-USERDOM.length) === USERDOM ? s.email.slice(0, -USERDOM.length) : s.email) : ""; };
  session().then(function (s) { var a = document.querySelector(".acct"); if (a && s) a.textContent = "My record"; });

  // Reader poll: signed-in readers vote; everyone sees totals
  var polls = document.querySelectorAll(".poll[data-f]");
  if (polls.length) {
    var MIN = 10;
    var mine = {};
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
    var counts = {};
    fetch("/api/poll?ids=" + ids.join(","), { headers: { accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw r.status; return r.json(); })
      .then(function (d) { counts = d.counts; return session(); })
      .then(function (s) {
        if (!s) return;
        return fetch("/api/me", { headers: { authorization: "Bearer " + s.at } }).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (me) { if (me) me.votes.forEach(function (x) { mine[x.id] = x.v; }); });
      })
      .then(function () { ids.forEach(function (id) { show(id, counts[id]); }); })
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
        session().then(function (s) {
          if (!s) { pr.innerHTML = 'Sign in to vote. <a href="/account">Sign in or create an account</a>'; pr.querySelector("a").addEventListener("click", function (ev) { ev.preventDefault(); goSignIn(); }); return; }
          if (Date.now() - shown < 1500) { pr.textContent = "Take a second to read the question first."; return; }
          p.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
          pr.textContent = "Recording your vote";
          var day = new Date().toISOString().slice(0, 10);
          return work(id + ":" + v + ":" + s.uid + ":" + day).then(function (nonce) {
            return fetch("/api/vote", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + s.at }, body: JSON.stringify({ id: id, v: v, day: day, nonce: nonce, t: Date.now() - shown, website: "" }) });
          }).then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
            .then(function (res) {
              if (!res.ok) throw res.d && res.d.error;
              mine[id] = v;
              show(id, res.d.counts);
              pr.textContent = "Vote saved. " + pr.textContent;
            })
            .catch(function (err) {
              pr.textContent = err === "limit" ? "Too many votes from your network. Try again later." : err === "signin" ? "Your sign-in has expired. Sign in again to vote." : "Your vote did not go through. Try again in a moment.";
            })
            .then(function () { p.querySelectorAll("button").forEach(function (x) { x.disabled = false; }); });
        });
      });
    });
  }

  // Account page
  var acc = document.querySelector(".acc");
  if (acc && SBU) {
    var out = acc.querySelector(".acc-out"), inn = acc.querySelector(".acc-in"), msg = acc.querySelector(".amsg"), msg2 = acc.querySelector(".amsg2");
    var FC = JSON.parse(document.getElementById("fcdata").textContent);
    var escA = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    var back = function () { var b = null; try { b = sessionStorage.getItem("camBack"); sessionStorage.removeItem("camBack"); } catch (e) {} if (b && /^\/[a-z0-9\/#._-]*$/i.test(b) && b.indexOf("/account") !== 0) location.href = b; else render(); };
    var errText = function (e) {
      var m = (e && (e.msg || e.error_description || e.message || e.error_code)) || "";
      if (/invalid login credentials/i.test(m)) return "That username and password do not match.";
      if (/already registered|already exists/i.test(m)) return "That username is taken. Pick another, or sign in.";
      if (/rate limit/i.test(m)) return "Too many attempts. Wait a few minutes and try again.";
      if (/password/i.test(m)) return "Use a password of at least 8 characters.";
      return "Something went wrong. Try again in a moment.";
    };
    var render = function () {
      session().then(function (s) {
        out.hidden = !!s; inn.hidden = !s;
        if (!s) return;
        acc.querySelector(".em").textContent = "Signed in as " + nice(s);
        fetch("/api/me", { headers: { authorization: "Bearer " + s.at } }).then(function (r) { if (!r.ok) throw r.status; return r.json(); }).then(function (me) {
          acc.querySelector(".who").textContent = me.name || nice(s);
          acc.querySelector(".nf").n.value = me.name || "";
          var votes = me.votes || [], right = 0, camRight = 0, done = 0;
          acc.querySelector(".mine").innerHTML = votes.length ? votes.map(function (x) {
            var f = FC.filter(function (y) { return y.id === x.id; })[0];
            if (!f) return "";
            var res = "Open", you = x.v === "yes" ? "Yes" : "No";
            if (f.st !== "open") { done++; var happened = f.st === "right"; var ok = (x.v === "yes") === happened; if (ok) right++; if ((f.p > 50) === happened) camRight++; res = ok ? "You called it" : "You missed"; }
            return '<a class="srow" href="' + (f.s ? "/stories/" + f.s + "#f-" + f.id : "/ledger#f-" + f.id) + '"><span class="sm">Forecast ' + f.id + " · You said " + you + " · Camilot " + f.now + "% · " + res + "</span><b>" + escA(f.f) + "</b></a>";
          }).join("") : '<div class="empty">No votes yet. Vote on any open forecast from its story page.</div>';
          acc.querySelector(".rec2").innerHTML = '<div class="rec"><div><span class="fn">' + votes.length + '</span><small>Your votes</small></div><div><span class="fn">' + done + '</span><small>Resolved</small></div><div><span class="fn">' + (done ? right : "–") + '</span><small>You called right</small></div><div><span class="fn">' + (done ? camRight : "–") + '</span><small>Camilot called right</small></div></div>';
        }).catch(function () { msg2.textContent = "Could not load your record. Refresh to try again."; });
      });
    };
    var tabs = acc.querySelector(".tabs");
    if (tabs) tabs.addEventListener("click", function (e) {
      var b = e.target.closest(".tab"); if (!b) return;
      tabs.querySelectorAll(".tab").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      acc.querySelectorAll(".am").forEach(function (m) { m.hidden = m.dataset.m !== b.dataset.m; });
      msg.textContent = "";
    });
    var pkceStart = function () {
      var ver = rand(48);
      try { sessionStorage.setItem("camPkce", ver); } catch (e) {}
      return crypto.subtle.digest("SHA-256", new TextEncoder().encode(ver)).then(b64u);
    };
    acc.querySelector(".g-in").addEventListener("click", function () {
      pkceStart().then(function (ch) {
        location.href = SBU + "/auth/v1/authorize?provider=google&redirect_to=" + encodeURIComponent(location.origin + "/account") + "&code_challenge=" + ch + "&code_challenge_method=s256";
      });
    });
    var uf = acc.querySelector(".uf"), act = "in";
    uf.addEventListener("click", function (e) { var b = e.target.closest("button[data-a]"); if (b) act = b.dataset.a; });
    uf.addEventListener("submit", function (e) {
      e.preventDefault();
      var u = uf.u.value.trim().toLowerCase(), pw = uf.pw.value;
      if (!/^[a-z0-9_]{3,24}$/.test(u)) { msg.textContent = "Usernames are 3 to 24 letters, numbers or underscores."; return; }
      if (pw.length < 8) { msg.textContent = "Use a password of at least 8 characters."; return; }
      msg.textContent = act === "up" ? "Creating your account" : "Signing in";
      var call = act === "up" ? sbFetch("signup", { email: u + USERDOM, password: pw }) : sbFetch("token?grant_type=password", { email: u + USERDOM, password: pw });
      call.then(saveSession).then(function (s) {
        uf.pw.value = "";
        if (act === "up") return fetch("/api/me", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + s.at }, body: JSON.stringify({ name: u }) });
      }).then(function () { msg.textContent = ""; back(); }).catch(function (err) { msg.textContent = errText(err); });
    });
    var ef = acc.querySelector(".ef");
    if (ef) ef.addEventListener("submit", function (e) {
      e.preventDefault();
      pkceStart().then(function (ch) {
        return sbFetch("otp?redirect_to=" + encodeURIComponent(location.origin + "/account"), { email: ef.e.value.trim(), create_user: true, code_challenge: ch, code_challenge_method: "s256" });
      }).then(function () { msg.textContent = "Check your inbox for a sign-in link. Open it in this browser."; }).catch(function (err) { msg.textContent = errText(err); });
    });
    acc.querySelector(".nf").addEventListener("submit", function (e) {
      e.preventDefault();
      var n = e.target.n.value.trim();
      session().then(function (s) {
        if (!s) return render();
        return fetch("/api/me", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + s.at }, body: JSON.stringify({ name: n }) })
          .then(function (r) { msg2.textContent = r.ok ? "Name saved." : "Names are 2 to 40 characters."; if (r.ok) acc.querySelector(".who").textContent = n; });
      });
    });
    acc.querySelector(".so-out").addEventListener("click", function () { signOut().then(render); });
    acc.querySelector(".del").addEventListener("click", function () {
      var t = prompt("This deletes your account and all your votes for good. Type DELETE to confirm.");
      if (t !== "DELETE") return;
      session().then(function (s) {
        if (!s) return render();
        return fetch("/api/me", { method: "DELETE", headers: { "content-type": "application/json", authorization: "Bearer " + s.at }, body: JSON.stringify({ confirm: "DELETE" }) })
          .then(function (r) { if (!r.ok) throw r.status; store.set("camAuth", ""); msg.textContent = "Your account and votes are deleted."; render(); })
          .catch(function () { msg2.textContent = "Could not delete your account. Try again, or write to contact@camilot.app."; });
      });
    });
    // Coming back from Google or an email link
    var q = new URLSearchParams(location.search), code = q.get("code"), ver = null;
    try { ver = sessionStorage.getItem("camPkce"); } catch (e) {}
    if (q.get("error_description")) msg.textContent = "Sign-in was cancelled or failed. Try again.";
    if (code && ver) {
      history.replaceState(null, "", "/account");
      sbFetch("token?grant_type=pkce", { auth_code: code, code_verifier: ver }).then(saveSession)
        .then(function () { try { sessionStorage.removeItem("camPkce"); } catch (e) {} back(); })
        .catch(function () { msg.textContent = "Sign-in did not finish. Try again."; render(); });
    } else render();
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
      var words = q.split(/\s+/).filter(Boolean).map(function (w) { return w.length > 4 ? w.replace(/(es|s)$/, "") : w; });
      var res = idx.filter(function (it) {
        if (r && it.r !== r) return false;
        if (l && !(it.l && it.l[l])) return false;
        var hay = (it.t + " " + it.x + " " + (it.y || "") + " " + it.rn + " " + it.k + " " + Object.keys(it.l || {}).map(function (k) { return it.l[k]; }).join(" ")).toLowerCase();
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
