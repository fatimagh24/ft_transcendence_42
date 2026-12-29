/**
 * Sidebar width, shared between the sidebar itself and every page's left
 * margin.
 *
 * The margin lives in seven different files as `md:ml-[var(--sidebar-w)]`, so
 * the collapse state is published as a CSS custom property on <html> rather
 * than threaded through props: one write here moves the sidebar and every
 * page's content together, and the transition is pure CSS.
 */

const STORAGE_KEY = 'halaqa_sidebar_collapsed';
const EXPANDED = '16rem'; // w-64
const COLLAPSED = '4.5rem'; // icon rail

let collapsed = false;
const listeners = new Set();

function apply() {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--sidebar-w', collapsed ? COLLAPSED : EXPANDED);
}

// Restore before first paint so the page does not jump on reload.
if (typeof window !== 'undefined') {
  try {
    collapsed = localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    collapsed = false;
  }
  apply();
}

export function isSidebarCollapsed() {
  return collapsed;
}

export function setSidebarCollapsed(value) {
  collapsed = Boolean(value);
  apply();
  try {
    localStorage.setItem(STORAGE_KEY, String(collapsed));
  } catch {
    // A private window can refuse storage; the session still works.
  }
  listeners.forEach((fn) => {
    try {
      fn(collapsed);
    } catch {
      // one bad listener must not stop the others
    }
  });
  return collapsed;
}

export function toggleSidebarCollapsed() {
  return setSidebarCollapsed(!collapsed);
}

export function subscribeSidebarCollapsed(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
