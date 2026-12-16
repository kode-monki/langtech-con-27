// Shared Google sign-in. The Apps Script verifies the ID token on every request.
window.LTCAuth = (() => {
  const KEY = "ltc27-idtoken";
  const payload = t => { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { return null; } };
  const token = () => { const t = sessionStorage.getItem(KEY), p = t && payload(t); return p && p.exp * 1000 > Date.now() ? t : null; };
  const email = () => (token() ? payload(token()).email : "");
  const configured = () => !!(LTC.googleClientId && LTC.registrationEndpoint);
  let onChange = () => {}, loading = false;
  function signOut() { sessionStorage.removeItem(KEY); if (window.google && google.accounts) google.accounts.id.disableAutoSelect(); onChange(); }
  async function api(action, extra) {
    const r = await fetch(LTC.registrationEndpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, idToken: token(), ...extra }) });
    const j = await r.json();
    if (j.error === "auth") { signOut(); throw new Error("Your sign-in expired. Please sign in again."); }
    return j;
  }
  function renderButton(el) {
    if (loading) return; loading = true;
    const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
    s.onload = () => {
      google.accounts.id.initialize({ client_id: LTC.googleClientId, callback: r => { sessionStorage.setItem(KEY, r.credential); onChange(); } });
      google.accounts.id.renderButton(el, { theme: "filled_blue", size: "large", text: "signin_with" });
    };
    s.onerror = () => { loading = false; el.textContent = "Couldn't reach Google. Check your connection and reload."; };
    document.head.appendChild(s);
  }
  return { token, email, configured, signOut, api, renderButton, onChange: f => { onChange = f; } };
})();
