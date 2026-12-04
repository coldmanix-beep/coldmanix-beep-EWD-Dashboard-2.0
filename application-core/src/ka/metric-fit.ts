// Shared typography for existing KA metrics and registered widgets. Values are
// never shortened or hidden: shrink within a readable floor, then wrap if needed.
const selector = '.ka-metric strong, .bi-tile .kpi-value, .metric > strong, .kpi-breakdown dd';
const watched = new Set<HTMLElement>();
let queued = false;
const resize = new ResizeObserver(() => schedule());
function fit(node: HTMLElement) {
  if (!node.isConnected || node.clientWidth < 1) return;
  node.style.removeProperty('font-size');
  node.style.whiteSpace = 'nowrap';
  const preferred = parseFloat(getComputedStyle(node).fontSize);
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const minimum = Math.min(preferred, Math.max(12, root * .75));
  if (node.scrollWidth > node.clientWidth) {
    node.style.fontSize = Math.max(minimum, Math.floor(preferred * node.clientWidth / node.scrollWidth * .98 * 100) / 100) + 'px';
  }
  if (node.scrollWidth > node.clientWidth) node.style.whiteSpace = 'normal';
}
function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    for (const node of watched) if (!node.isConnected) { resize.unobserve(node); watched.delete(node); }
    for (const node of document.querySelectorAll<HTMLElement>(selector)) {
      if (!watched.has(node)) { watched.add(node); resize.observe(node); }
      fit(node);
    }
  });
}
new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
schedule();
