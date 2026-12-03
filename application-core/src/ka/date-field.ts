import { date, month, parseDate, parseMonth } from '../locale';
import { byId, element } from '../ui';

export function dateField(id: string, mode: 'date' | 'month') {
  const control = byId<HTMLInputElement>(id);
  const launch = byId<HTMLButtonElement>(id + '-picker');
  const dialog = element('dialog', '', 'calendar');
  const title = element('h2');
  title.id = id + '-calendar-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const nav = element('div', '', 'calendar-nav');
  const previous = element('button', '‹');
  const next = element('button', '›');
  previous.setAttribute('aria-label', mode === 'date' ? 'Vorheriger Monat' : 'Vorheriges Jahr');
  next.setAttribute('aria-label', mode === 'date' ? 'Nächster Monat' : 'Nächstes Jahr');
  const grid = element('div', '', mode === 'date' ? 'calendar-days' : 'calendar-months');
  const close = element('button', 'Schließen', 'quiet');
  nav.append(previous, title, next);
  dialog.append(nav, grid, close);
  document.body.append(dialog);

  const parse = mode === 'date' ? parseDate : parseMonth;
  const format = mode === 'date' ? date : month;
  let page = '';
  const validate = () => {
    const valid = !control.value || Boolean(parse(control.value));
    control.setAttribute('aria-invalid', String(!valid));
    control.setCustomValidity(valid ? '' : 'Bitte ' + (mode === 'date' ? 'TT.MM.JJJJ' : 'MM.JJJJ') + ' verwenden.');
    return valid;
  };
  control.addEventListener('input', validate);
  const choose = (iso: string) => {
    control.value = format(iso);
    validate();
    dialog.close();
    control.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const button = (label: string, full: string, value: string) => {
    const item = element('button', label);
    item.type = 'button';
    item.setAttribute('aria-label', full);
    if (parse(control.value) === value) item.setAttribute('aria-current', 'date');
    item.addEventListener('click', () => choose(value));
    return item;
  };
  function render() {
    grid.replaceChildren();
    title.textContent = mode === 'date' ? month(page, true) : page.slice(0, 4);
    if (mode === 'month') {
      for (let i = 1; i <= 12; i++) {
        const value = page.slice(0, 4) + '-' + String(i).padStart(2, '0');
        grid.append(button(month(value, true).split(' ')[0], month(value, true), value));
      }
      return;
    }
    for (const day of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) grid.append(element('span', day));
    const first = new Date(page + '-01T00:00:00Z');
    const offset = (first.getUTCDay() + 6) % 7;
    for (let i = 0; i < offset; i++) grid.append(element('span'));
    for (let day = 1; day <= 31; day++) {
      const value = page + '-' + String(day).padStart(2, '0');
      if (!parseDate(date(value))) break;
      grid.append(button(String(day), date(value), value));
    }
  }
  function changePage(delta: number) {
    const d = new Date(page + '-01T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + delta * (mode === 'date' ? 1 : 12));
    const next = d.toISOString().slice(0, 7);
    if (!/^\d{4}-/.test(next) || next.startsWith('0000')) return;
    page = next;
    render();
  }
  previous.addEventListener('click', () => changePage(-1));
  next.addEventListener('click', () => changePage(1));
  close.addEventListener('click', () => dialog.close());
  launch.addEventListener('click', () => {
    page = (parse(control.value) ?? new Date().toISOString()).slice(0, 7);
    render();
    dialog.showModal();
  });
  return {
    value() { return validate() ? parse(control.value) ?? '' : null; },
    set(value: string) { control.value = value ? format(value) : ''; validate(); },
  };
}
