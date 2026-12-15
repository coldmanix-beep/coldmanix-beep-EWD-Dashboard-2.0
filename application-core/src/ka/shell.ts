import { byId, element } from '../ui';
const icons: Record<string, string> = {
  statusgruppen:'≣',geo:'◎',catalog:'Σ',cockpit: '⌂', import: '↓', data: '▤', analysis: '▥', performance: '◴', logs: '≡',
  release: '→', layout: '▦',
};
export function initShell() {
  const button = byId<HTMLButtonElement>('nav-toggle');
  const nav = byId('admin-nav');
  for (const link of nav.querySelectorAll<HTMLAnchorElement>('.nav-links a')) {
    const label = link.textContent ?? '';
    link.setAttribute('aria-label', label);
    const icon = element('span', icons[link.hash.slice(1)] ?? '•', 'nav-icon');
    icon.setAttribute('aria-hidden', 'true');
    link.replaceChildren(icon, element('span', label, 'nav-text'));
  }
  button.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('nav-collapsed');
    button.setAttribute('aria-expanded', String(!collapsed));
    button.setAttribute('aria-label', collapsed ? 'Navigation ausklappen' : 'Navigation einklappen');
  });
}
