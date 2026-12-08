(() => {
  const endpoint = "/api/analytics";
  let sessionId;
  try {
    sessionId = sessionStorage.getItem("et_analytics_session");
    if (!sessionId) {
      sessionId = crypto.randomUUID();
      sessionStorage.setItem("et_analytics_session", sessionId);
    }
  } catch {
    sessionId = crypto.randomUUID();
  }

  const path = () => `${location.pathname}`.slice(0, 180);
  const destinationFromPath = (value) => {
    const match = value.match(/^\/destination\/([^/]+)/);
    return match ? decodeURIComponent(match[1]).slice(0, 100) : null;
  };
  const track = (eventName, extra = {}) => {
    const payload = { sessionId, eventName, pagePath: path(), ...extra };
    try {
      fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), keepalive: true, credentials: "same-origin" }).catch(() => {});
    } catch {}
  };
  window.ETAnalytics = { track };
  track("page_view", { destinationSlug: destinationFromPath(location.pathname) });
  if (destinationFromPath(location.pathname)) track("destination_view", { destinationSlug: destinationFromPath(location.pathname) });

  document.addEventListener("click", (event) => {
    const link = event.target.closest?.('a[href^="/destination/"]');
    if (!link) return;
    const slug = destinationFromPath(new URL(link.href, location.origin).pathname);
    if (slug) track("destination_click", { destinationSlug: slug });
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === "searchForm" || form.id === "search") {
      const text = [...form.querySelectorAll('input[type="search"], input[type="text"], input:not([type])')]
        .map((input) => input.value.trim()).filter(Boolean).join(" ");
      if (text) track("search_submitted", { queryLength: Math.min(text.length, 200) });
    }
    if (form.id === "booking") {
      const current = destinationFromPath(location.pathname);
      track("checkout_started", { destinationSlug: current });
    }
  }, true);
})();

;document.addEventListener('DOMContentLoaded',()=>{let path;try{path=localStorage.getItem('et_last_checkout')}catch{}if(!/^\/checkout\/[A-Z0-9]{8,40}\/$/.test(path||'')||location.pathname!=='/')return;const a=document.createElement('a');a.href=path;a.textContent='Status pesanan';a.style.cssText='position:fixed;bottom:20px;right:20px;z-index:999;background:#7040d1;color:white;padding:13px 18px;border-radius:24px;text-decoration:none;font:600 14px Arial;box-shadow:0 4px 16px #30274433';document.body.append(a)});
