/* PostHog in cookieless mode: counts visits for every visitor without setting cookies or storing anything in the browser. */
(function () {
  var ph = window.posthog;
  if (!ph || !ph.init) return;
  ph.init("phc_B4stNk65bPx9gaLtumYtHHyVKYr8n3WU2v3WvzgNbbcH", {
    api_host: "https://us.i.posthog.com",
    defaults: "2025-05-24",
    person_profiles: "identified_only",
    cookieless_mode: "always"
  });
})();
