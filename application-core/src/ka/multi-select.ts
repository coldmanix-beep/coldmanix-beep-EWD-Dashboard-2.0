import { element, options } from '../ui';
import { categoryLabel } from './categories';
export function multiSelect(dimension: string, label: string, values: string[], selected: string[], change: (values: string[]) => void) {
  const box = element('details', '', 'multi-filter'); box.dataset.dimension = dimension;
  box.append(element('summary', label + ' · ' + (selected.length ? selected.length + ' ausgewählt' : 'alle')));
  const searchLabel = element('label', label + ' durchsuchen'), search = element('input'); search.type = 'search'; search.id = 'search-' + dimension; searchLabel.append(search);
  const all = element('button', 'Auswahl löschen'); all.type = 'button'; all.addEventListener('click', () => change([]));
  const list = element('div', '', 'multi-options');
  const native = element('select'); native.id = 'ka-filter-' + dimension; native.multiple = true; native.hidden = true;
  options(native, values.map(v => [v, v])); [...native.options].forEach(o => o.selected = selected.includes(o.value));
  native.addEventListener('change', () => change([...native.selectedOptions].map(o => o.value)));
  for (const [index, value] of values.entries()) {
    const row = element('label', '', 'multi-option'), check = element('input'); check.type = 'checkbox'; check.value = value; check.checked = selected.includes(value); check.id = 'choose-' + dimension + '-' + index;
    check.addEventListener('change', () => change(check.checked ? [...new Set([...selected, value])] : selected.filter(v => v !== value)));
    row.append(check, element('span', categoryLabel(dimension, value))); row.dataset.search = value.toLocaleLowerCase('de'); list.append(row);
  }
  search.addEventListener('input', () => list.querySelectorAll<HTMLElement>('.multi-option').forEach(row => row.hidden = !row.dataset.search?.includes(search.value.toLocaleLowerCase('de'))));
  box.append(searchLabel, all, list, native); return box;
}
