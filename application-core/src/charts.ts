import { date } from './locale';
import type { BoardLayout, WidgetDefinition } from './contracts';
import type { Series } from './kpi';
import { element, number, table } from './ui';

function drawSeries(series: Series) {
  const canvas = element('canvas');
  canvas.width = 700;
  canvas.height = 240;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Linie für Bestandszahlen über die Stichtage. Die genauen Werte stehen in der Tabelle.');
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const left = 60, right = 665, top = 24, bottom = 194;
  const scaleMax = Math.max(1, ...series.map(point => point.stock ?? 0));
  const x = (index: number) => series.length === 1 ? (left + right) / 2 : left + index * (right - left) / Math.max(1, series.length - 1);
  const y = (value: number) => bottom - value * (bottom - top) / scaleMax;
  context.font = '15px system-ui';
  context.fillStyle = '#46564b';
  context.strokeStyle = '#d3ddce';
  for (const value of [...new Set([0, Math.round(scaleMax / 2), scaleMax])]) {
    const height = y(value);
    context.fillText(number(value), 4, height + 4);
    context.beginPath();
    context.moveTo(left, height);
    context.lineTo(right, height);
    context.stroke();
  }
  context.strokeStyle = '#548826';
  context.lineWidth = 3;
  context.beginPath();
  let penDown = false;
  series.forEach((point, index) => {
    if (point.stock === null) { penDown = false; return; }
    if (penDown) context.lineTo(x(index), y(point.stock));
    else context.moveTo(x(index), y(point.stock));
    penDown = true;
  });
  context.stroke();
  series.forEach((point, index) => {
    if (point.stock !== null) {
      context.fillStyle = '#2a5023';
      context.beginPath();
      context.arc(x(index), y(point.stock), 4, 0, Math.PI * 2);
      context.fill();
    }
    const show = series.length <= 6 || index === 0 || index === series.length - 1;
    if (show) {
      context.fillStyle = '#46564b';
      context.textAlign = index === 0 ? 'left' : index === series.length - 1 ? 'right' : 'center';
      context.fillText(date(point.date), x(index), 221);
    }
  });
  return canvas;
}

function bars(series: Series, key: 'stock' | 'arrivals' | 'departures', color = '') {
  const wrapper = element('div');
  const max = Math.max(1, ...series.map(point => point[key] ?? 0));
  for (const point of series) {
    const value = point[key];
    const label = element('p', date(point.date) + ' · ' + number(value), 'small');
    if (value !== null) {
      const bar = element('span', '', 'bar ' + color);
      bar.setAttribute('aria-hidden', 'true');
      bar.style.width = (100 * value / max) + '%';
      label.append(bar);
    }
    wrapper.append(label);
  }
  return wrapper;
}

export function renderWidgets(container: HTMLElement, definitions: readonly WidgetDefinition[], series: Series, layout: BoardLayout) {
  const grid = element('div', '', 'grid ' + (layout === 'wide' ? 'wide' : ''));
  const current = series.at(-1);
  for (const widget of definitions) {
    const card = element('section', '', 'card' + (widget.id === 'series' || widget.id === 'table' ? ' wide-card' : ''));
    card.dataset.widget = widget.id;
    card.append(element('h2', widget.title));
    if (widget.id === 'stock') {
      card.append(element('p', number(current?.stock ?? null), 'big'), element('p',
        current ? 'Letzter gewählter Stichtag ' + date(current.date) : 'Wählen Sie einen Zeitraum mit Testdaten.', 'small'));
    } else if (widget.id === 'series') {
      card.append(drawSeries(series));
    } else if (widget.id === 'bars') {
      card.append(bars(series, 'stock'));
    } else if (widget.id === 'movement') {
      card.append(element('p', 'Vergleich zum vorherigen erfassten Stichtag.', 'small'),
        element('h3', 'Zugänge'), bars(series, 'arrivals', 'blue'), element('h3', 'Abgänge'), bars(series, 'departures', 'orange'));
    } else {
      const scroll = element('div', '', 'table-scroll');
      table(scroll, ['Stichtag', 'Vergleichsstichtag', 'Bestand', 'Zugänge', 'Abgänge'],
        series.map(point => [date(point.date), date(point.previous), number(point.stock),
          number(point.arrivals), number(point.departures)]), 'Für diese Auswahl liegen keine Testdaten vor.');
      card.append(scroll);
    }
    grid.append(card);
  }
  container.replaceChildren(grid);
}
