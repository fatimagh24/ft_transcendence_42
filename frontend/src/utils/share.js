/**
 * Copy an app link to the clipboard. Resolves true on success.
 *
 * `navigator.clipboard` only exists on secure origins, so on a LAN phone
 * (http://192.168.x.x) it is undefined; the textarea + execCommand path
 * covers that. Callers show the toast — the button styling differs per page.
 *
 * @param {string} path e.g. '/user/<userId>' or '/groups/<groupId>'
 */
export async function copyLink(path) {
  if (typeof window === 'undefined') return false;
  const url = new URL(path, window.location.origin).href;
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
