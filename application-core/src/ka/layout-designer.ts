import { byId, element, options } from '../ui';
import { overlaps, checkedLayout, registry, sections, standardLayouts, title, type Placement, type Section } from './widget-config';

type Edit = { x?: number; y?: number; w?: number; h?: number };
export function layoutDesigner(preview: (section: Section, items: Placement[]) => void) {
  const board = byId<HTMLSelectElement>('designer-board');
  const select = byId<HTMLSelectElement>('designer-widget');
  const available = byId<HTMLSelectElement>('designer-add-widget');
  const grid = byId('designer-grid'), notice = byId('designer-status');
  const section = () => board.value as Section;
  let all: Partial<Record<Section, Placement[]>> = {};
  let drag = '';
  let selected = '';
  const items = () => all[section()] ?? standardLayouts[section()];
  const note = (text: string) => { notice.textContent = text; };

  function show() {
    const rows = items();
    options(select, rows.map(item => [item.widgetId, title(item.widgetId)]), selected);
    selected = select.value;
    const unused = Object.keys(registry).filter(id => !rows.some(item => item.widgetId === id));
    options(available, unused.map(id => [id, title(id)]));
    grid.replaceChildren();
    for (const item of rows) {
      const node = element('button', title(item.widgetId), 'designer-widget');
      node.type = 'button';
      node.draggable = true;
      node.dataset.widget = item.widgetId;
      node.setAttribute('aria-pressed', String(item.widgetId === selected));
      node.style.gridColumn = (item.x + 1) + ' / span ' + item.w;
      node.style.gridRow = (item.y + 1) + ' / span ' + item.h;
      node.addEventListener('click', () => {
        selected = item.widgetId;
        select.value = selected;
        grid.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button === node)));
      });
      node.addEventListener('dragstart', event => {
        drag = item.widgetId;
        event.dataTransfer?.setData('text/plain', item.widgetId);
      });
      node.addEventListener('dragend', () => { drag = ''; });
      grid.append(node);
    }
    const current = rows.find(item => item.widgetId === selected);
    if (current) note('Position ' + (current.x + 1) + ', ' + (current.y + 1) + ' · Größe ' + current.w + ' × ' + current.h + '.');
    else note('Wählen Sie einen Baustein oder fügen Sie einen hinzu.');
  }
  function change(update: Placement[]) {
    try {
      all[section()] = checkedLayout(update);
      show();
    } catch (error) {
      note(error instanceof Error ? error.message : 'Änderung konnte nicht vorgenommen werden.');
    }
  }
  function edit(diff: Edit) {
    change(items().map(item => item.widgetId === selected ? { ...item, ...diff } : item));
  }
  options(board, Object.entries(sections) as [Section, string][]);
  board.addEventListener('change', () => { selected = ''; show(); });
  select.addEventListener('change', () => { selected = select.value; show(); });
  grid.addEventListener('dragover', event => { if (drag) event.preventDefault(); });
  grid.addEventListener('drop', event => {
    if (!drag) return;
    event.preventDefault();
    const box = grid.getBoundingClientRect();
    const item = items().find(row => row.widgetId === drag);
    if (!item) return;
    selected = item.widgetId;
    drag = '';
    edit({ x: Math.max(0, Math.min(12 - item.w, Math.floor((event.clientX - box.left) * 12 / box.width))),
      y: Math.max(0, Math.floor((event.clientY - box.top + grid.scrollTop) / 32)) });
  });

  byId('designer-add').addEventListener('click', () => {
    const id = available.value;
    if (!Object.hasOwn(registry, id)) return;
    const rows = items();
    const { w, h } = registry[id].defaultSize;
    for (let y = 0; y + h <= 200; y++) for (let x = 0; x + w <= 12; x++) {
      const item = { widgetId: id, x, y, w, h };
      if (rows.some(row => overlaps(row, item))) continue;
      selected = id;
      change([...rows, item]);
      return;
    }
    note('Für diesen Baustein ist kein freier Platz im Raster.');
  });
  byId('designer-remove').addEventListener('click', () => {
    if (selected) change(items().filter(item => item.widgetId !== selected));
  });
  byId('designer-reset').addEventListener('click', () => change(standardLayouts[section()]));
  byId('designer-preview').addEventListener('click', () => preview(section(), items()));
  const steps: Record<string, [keyof Edit, number]> = {
    left: ['x', -1], right: ['x', 1], up: ['y', -1], down: ['y', 1],
    narrower: ['w', -1], wider: ['w', 1], shorter: ['h', -1], taller: ['h', 1],
  };
  for (const [id, [key, increment]] of Object.entries(steps)) {
    byId('designer-' + id).addEventListener('click', () => {
      const item = items().find(row => row.widgetId === selected);
      if (item) edit({ [key]: item[key] + increment });
    });
  }
  show();
  return {
    load(boards: Partial<Record<Section, Placement[]>>) { all = structuredClone(boards); show(); },
    boards() { return structuredClone(all); },
  };
}
