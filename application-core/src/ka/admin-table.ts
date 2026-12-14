import { element } from '../ui';
import { number } from '../locale';

type Value = string | number | null;
export type AdminCell = Value | HTMLElement | { text: string; value: Value };
type Row = readonly AdminCell[];
type Kind = 'text' | 'number' | 'date' | 'status';
type Column = string | { label: string; kind: Kind };
const collator = new Intl.Collator('de-DE', { numeric: true, sensitivity: 'base' });
const normalized = (value: string) => value.toLocaleLowerCase('de-DE').trim();
const missing = (value: Value) => value === null || typeof value === 'string' && ['', '—', 'unbekannt', 'keine daten', 'nicht gemessen'].includes(normalized(value));
function raw(cell: AdminCell): Value {
  if (cell instanceof HTMLInputElement) return cell.type==='number' ?
    Number.isFinite(cell.valueAsNumber)?cell.valueAsNumber:null : cell.value;
  if (cell instanceof HTMLSelectElement) return cell.selectedOptions[0]?.textContent??null;
  if (cell instanceof HTMLElement) return cell.textContent;
  return typeof cell === 'object' && cell ? cell.value : cell;
}
const display = (cell: AdminCell): string => cell instanceof HTMLElement ? cell.textContent ?? '' :
  typeof cell === 'object' && cell ? cell.text : String(cell ?? '—');
const tableStates = new WeakMap<HTMLElement, { columns: string; toolbar: HTMLElement; update(rows: readonly Row[], empty: string): void }>();
const pageSize = 50;

function numeric(value: Value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value === null) return null;
  const match = /^(-?[\d.]+(?:,\d+)?)\s*(B|KiB|MiB|GiB|KB|MB|GB|€|ms|s)?$/i.exec(value.trim());
  if (!match) return null;
  const units: Record<string, number> = {kib:1024,mib:1024**2,gib:1024**3,kb:1000,mb:1000**2,gb:1000**3,s:1000};
  return Number(match[1].replaceAll('.', '').replace(',', '.')) * (units[match[2]?.toLowerCase()] ?? 1);
}
function day(value: Value) {
  if (typeof value !== 'string') return null;
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(value);
  if (iso) return iso[0];
  const german = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(value);
  return german ? [german[3],german[2],german[1]].join('-') : null;
}
function infer(label: string): Kind {
  if (/Status|^Stufe$|^Ergebnis$|^Archiv$|^Veröffentlichung$/.test(label)) return 'status';
  if (/Stichtag|Erstellt|Importzeit|Ausgeführt am|Liefergrenze|Erfasst am|^Zeit$/.test(label)) return 'date';
  if (/Byte|Dauer|\bms\b|Zeilen|Dateigröße|^Anzahl$|^Version$|^Fälle$|Gewicht|^p95|^Median|^Messungen$|Partitionsgröße|^Neu$|^Geändert$|^Zugang$|^Abgang$/.test(label) && !label.includes(' / ')) return 'number';
  return 'text';
}

/** Keep controls and scroll container mounted while replacing a bounded page of result rows. */
export function adminTable(target: HTMLElement, columns: readonly Column[], rows: readonly Row[], empty: string) {
  const schema = columns.map(col => typeof col === 'string' ? {label:col,kind:infer(col)} : col);
  const key = JSON.stringify(schema);
  const previous = tableStates.get(target);
  if (previous?.columns === key && previous.toolbar.parentElement === target) { previous.update(rows, empty); return; }

  const toolbar = element('div', '', 'filters table-tools');
  const reset = element('button', 'Filter zurücksetzen'), back = element('button', 'Zurück'), next = element('button', 'Weiter');
  const count = element('span');
  toolbar.append(reset, back, count, next);
  const scroll = element('div', '', 'table-scroll');
  const node = element('table'), head = node.createTHead(), sortRow = head.insertRow(), filterRow = head.insertRow();
  const body = node.createTBody(), message = element('p', '', 'small'), parked = element('div');
  parked.hidden = true;
  target.classList.remove('table-scroll');
  scroll.classList.add('admin-table-scroll');
  scroll.append(node);
  target.replaceChildren(toolbar, scroll, message, parked);

  let page = 0, order = -1, descending = false, rendered: Row[] = [];
  let data = rows, emptyMessage = empty;
  const filters = schema.map(({label,kind}, index) => {
    const th = element('th'), button = element('button', label);
    th.scope = 'col';
    button.setAttribute('aria-label',label);
    th.append(button);
    sortRow.append(th);
    button.onclick = () => { descending = order === index && !descending; order = index; page = 0; draw(); };
    const cell = filterRow.insertCell();
    const mode = element('select');
    for (const [value,text] of [['','Alle'],['known','Mit Wert'],['missing','Leer / unbekannt']]) {
      const option = element('option', text); option.value = value; mode.append(option);
    }
    mode.setAttribute('aria-label', label + ' Wertstatus');
    mode.onchange = change;
    th.dataset.column = String(index);
    cell.append(mode);
    const from = element('input');
    const range = kind === 'number' || kind === 'date';
    from.type = kind === 'date' ? 'date' : kind === 'number' ? 'number' : 'search';
    from.step = 'any';
    from.setAttribute('aria-label', label + (range ? ' von' : ' filtern'));
    if (!range) from.placeholder = kind === 'status' ? 'Status (| trennt Werte)' : 'Text (| trennt Werte)';
    from.oninput = change;
    cell.append(from);
    const to = range ? element('input') : undefined;
    if (to) {
      to.type = from.type; to.step = 'any'; to.setAttribute('aria-label', label + ' bis'); to.oninput = change; cell.append(to);
    }
    return {th,button,mode,from,to,kind};
  });
  function change() { page = 0; draw(); }
  function draw() {
    const filtering = filters.map(({mode,from,to,kind}) => {
      const min = from.value, max = to?.value ?? '', parts = min.split('|').map(normalized).filter(Boolean);
      return (value: Value) => {
        if (mode.value === 'missing') return missing(value);
        if (mode.value === 'known' && missing(value)) return false;
        if (!min && !max) return true;
        if (missing(value)) return false;
        if (kind === 'number') {
          const n = numeric(value); return n !== null && (!min || n >= Number(min)) && (!max || n <= Number(max));
        }
        if (kind === 'date') {
          const d = day(value); return d !== null && (!min || d >= min) && (!max || d <= max);
        }
        const text = normalized(String(value));
        return parts.some(part => kind === 'status' ? text === part : text.includes(part));
      };
    });
    const filtered = data.filter(row => filtering.every((accept,index) => accept(raw(row[index] ?? null))));
    if (order >= 0) filtered.sort((a,b) => {
      const x = raw(a[order] ?? null), y = raw(b[order] ?? null);
      if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
      const kind = schema[order].kind;
      const left = kind === 'number' ? numeric(x) : kind === 'date' ? day(x) : x;
      const right = kind === 'number' ? numeric(y) : kind === 'date' ? day(y) : y;
      if (left === null || right === null) return Number(left === null)-Number(right === null);
      const cmp = typeof left === 'number' && typeof right === 'number' ? left-right :
        collator.compare(String(left),String(right)) || (kind === 'date' ?
          (Date.parse(String(x))-Date.parse(String(y))) || collator.compare(String(x),String(y)) : 0);
      return descending ? -cmp : cmp;
    });
    page = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
    const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);
    if (visible.length !== rendered.length || visible.some((row,i) => row.some((value,j) =>
      value instanceof HTMLElement ? value !== rendered[i][j] : display(value) !== display(rendered[i][j])))) {
      const focused = document.activeElement;
      for (const control of body.querySelectorAll('input[id],select[id]')) parked.append(control);
      body.replaceChildren();
      for (const values of visible) {
        const row = body.insertRow();
        for (const value of values) {
          const cell = row.insertCell();
          if (value instanceof HTMLElement) cell.append(value);
          else cell.textContent = display(value);
        }
      }
      rendered = visible;
      if (focused instanceof HTMLElement && body.contains(focused)) focused.focus({preventScroll:true});
    }
    filters.forEach(({th,button},i) => {
      const direction = order !== i ? 'none' : descending ? 'descending' : 'ascending';
      th.setAttribute('aria-sort', direction);
      button.textContent = schema[i].label + (direction === 'none' ? '' : descending ? ' ↓' : ' ↑');
    });
    const first = visible.length ? page * pageSize + 1 : 0;
    count.textContent = number(first) + '–' + number(page * pageSize + visible.length) + ' von ' +
      number(filtered.length) + ' Treffern · ' + number(data.length) + ' gesamt';
    back.disabled = page === 0;
    next.disabled = (page + 1) * pageSize >= filtered.length;
    message.hidden = visible.length > 0;
    message.textContent = data.length ? 'Keine Treffer für diese Filter.' : emptyMessage;
  }
  body.addEventListener('change', event => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) draw();
  });
  reset.onclick = () => {
    filters.forEach(({mode,from,to}) => {mode.value = ''; from.value = ''; if (to) to.value = '';});
    order = -1; change();
  };
  back.onclick = () => { page--; draw(); };
  next.onclick = () => { page++; draw(); };
  tableStates.set(target, { columns:key, toolbar, update(newRows, newEmpty) {
    data = newRows; emptyMessage = newEmpty; draw();
  }});
  draw();
}
