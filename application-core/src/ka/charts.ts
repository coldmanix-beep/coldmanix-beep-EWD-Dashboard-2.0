import { init, use, type EChartsCoreOption, type EChartsType } from 'echarts/core';
import { BarChart, HeatmapChart, LineChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import { date, euroCents, isoWeek, number } from '../locale';
import { element, options } from '../ui';
import { week } from './analysis';
import type { Point } from './kpi';
import type { Kpi } from './kpi-catalog';

use([LineChart, BarChart, HeatmapChart, GridComponent, LegendComponent, TooltipComponent, DataZoomComponent,
  VisualMapComponent, CanvasRenderer]);
const colors = ['#548826', '#4084c5', '#bd6916', '#cb4737', '#655688', '#80756f'];
const base = { animation: false, color: colors, textStyle: { fontFamily: 'system-ui, sans-serif', color: '#315244' } };
let observer: MutationObserver | undefined;
const visibleCharts = new Map<HTMLElement, { chart: EChartsType; resize: ResizeObserver }>();

function activate(target: HTMLElement, config: EChartsCoreOption, action?: (index: number) => void) {
  requestAnimationFrame(() => {
    if (!target.isConnected || !target.getBoundingClientRect().width) return;
    const chart = init(target, undefined, { renderer: 'canvas' });
    chart.setOption({ ...base, ...config });
    if (action) chart.on('click', event => { if (typeof event.dataIndex === 'number') action(event.dataIndex); });
    const resize = new ResizeObserver(() => chart.resize());
    resize.observe(target);
    visibleCharts.set(target, { chart, resize });
    if (!observer) {
      observer = new MutationObserver(() => {
        for (const [node, mounted] of visibleCharts) if (!node.isConnected) {
          mounted.resize.disconnect();
          mounted.chart.dispose();
          visibleCharts.delete(node);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  });
}

const numeric = (value: number | null | undefined) => value == null ? null : value;
const months = (point: Point, definition: Kpi) =>
  definition.bucket === 'year' ? point.date.slice(0, 4) : definition.source === 'outputWeek' ? isoWeek(point.date) : date(point.date);
const sourceTitle = (source: string, unit: string) => [source, unit].filter(Boolean).join(' · ');
const textValue = (value: unknown) => typeof value === 'number' ? number(value) : 'Keine Daten';

export function trendChart(points: Point[], definition: Kpi, mode: string, source: string, choose?: (point: Point) => void) {
  const box = element('div', '', 'bi-plot');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', definition.fields.map(([, label]) => label).join(', ') + '. Einzelwerte stehen unter Werte und Berechnung.');
  const dates = points.map(point => months(point, definition));
  const tooltip = { trigger: 'axis', renderMode: 'richText', confine: true,
    formatter: (items: { axisValueLabel: string; seriesName: string; value: unknown }[]) =>
      [items[0]?.axisValueLabel, ...items.map(item => item.seriesName + ' · ' + textValue(item.value)),
        sourceTitle(source, definition.unit)].filter(Boolean).join('\n') };
  const zoom = points.length > 10;
  const isBar = ['groupedBar', 'stackedBar', 'divergingBar', 'divergingStackedBar', 'bar'].includes(mode);
  const stack = ['stackedBar', 'divergingStackedBar'].includes(mode);
  const details = element('div', '', 'bi-inspect');
  const label = element('label', 'Diagrammwert ');
  const inspector = element('select');
  const readout = element('output');
  const inspect = (index: number) => {
    if (!points[index]) return;
    inspector.value = String(index);
    readout.textContent = definition.fields.map(([field, text]) => text + ' ' + number(points[index].values[field])).join(' · ') +
      ' · ' + sourceTitle(source, definition.unit);
  };
  options(inspector, dates.map((day, index) => [String(index), day]), String(points.length - 1));
  inspector.addEventListener('change', () => inspect(Number(inspector.value)));
  label.append(inspector);
  details.append(label, readout);
  if (choose) {
    const apply = element('button', 'Zeitraum übernehmen');
    apply.type = 'button';
    apply.addEventListener('click', () => {
      const point = points[Number(inspector.value)];
      if (point) choose(point);
    });
    details.append(apply);
  }
  inspect(points.length - 1);

  const observed = points.flatMap((point, index) => {
    const weekly = definition.source === 'backlog' || definition.source === 'booking' || definition.source === 'outputWeek' || definition.bucket === 'week';
    if (weekly && index && Date.parse(week(point.date)) - Date.parse(week(points[index - 1].date)) > 7 * 86400000) {
      return [{ label: 'Lücke vor ' + dates[index], point: null }, { label: dates[index], point }];
    }
    return [{ label: dates[index], point }];
  });
  const series = definition.fields.map(([field, name]) => ({
    name, type: isBar ? 'bar' : 'line', connectNulls: false, showSymbol: observed.length < 24,
    stack: stack ? 'Menge' : undefined,
    data: observed.map(item => numeric(item.point?.values[field])),
    lineStyle: mode === 'scenarioLine' ? { type: 'dashed', width: 3 } : { width: 2 },
  }));
  activate(box, {
    grid: { left: 62, right: 22, top: 28, bottom: zoom ? 72 : 54 },
    legend: { show: series.length > 1, type: 'scroll', bottom: zoom ? 28 : 0 },
    tooltip, xAxis: { type: 'category', data: observed.map(item => item.label) },
    yAxis: { type: 'value', axisLabel: { formatter: number } },
    ...(zoom ? { dataZoom: [{ type: 'slider', bottom: 1, height: 18, filterMode: 'none' }] } : {}),
    series,
  }, index => {
    const point = observed[index]?.point;
    if (point) {
      inspect(points.indexOf(point));
      choose?.(point);
    }
  });
  return [box, details];
}

export function groupChart(rows: { label: string; values: (number | null)[] }[], fields: Kpi['fields'], unit: string, choose?: (index: number) => void) {
  const box = element('div', '', 'bi-plot');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Gruppenvergleich. Die einzelnen Werte stehen unter Werte und Berechnung.');
  const formatter = (value: unknown) =>
    typeof value === 'number' && unit === 'EUR' ? euroCents(value) : textValue(value);
  activate(box, {
    grid: { left: 100, right: 24, top: 24, bottom: 76 },
    legend: { type: 'scroll', bottom: 0 },
    tooltip: { renderMode: 'richText', trigger: 'axis', valueFormatter: formatter },
    ...(rows.length > 12 ? { dataZoom: [{ type: 'slider', bottom: 24, height: 14, startValue: 0, endValue: 11, filterMode: 'none' }] } : {}),
    xAxis: { type: 'category', data: rows.map(row => row.label), axisLabel: { width: 110, overflow: 'truncate' } },
    yAxis: { type: 'value', axisLabel: { formatter } },
    series: fields.map(([, name], index) => ({ type: 'bar', name, data: rows.map(row => row.values[index]) })),
  }, choose);
  return box;
}

export function categoricalChart(point: Point, definition: Kpi, mode: string, source: string) {
  const box = element('div', '', 'bi-plot');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'Gruppenvergleich. Die einzelnen Werte stehen unter Werte und Berechnung.');
  const entries = definition.fields.flatMap(([field, label]) => point.values[field] == null ? [] :
    [{ label, amount: point.values[field]! }]);
  if (mode === 'pareto') entries.sort((a, b) => b.amount - a.amount);
  const labels = entries.map(item => item.label);
  if (!entries.length) return box;
  if (mode === 'heatmap') {
    activate(box, { grid: { left: 85, right: 30, top: 20, bottom: 72 },
      xAxis: { type: 'category', data: labels.map((_, i) => String(i + 1)) },
      yAxis: { type: 'category', data: [date(point.date)] },
      visualMap: { min: 0, max: Math.max(1, ...entries.map(item => item.amount)), calculable: false, orient: 'horizontal',
        bottom: 5, inRange: { color: ['#f0f5df', '#548826'] } },
      tooltip: { renderMode: 'richText', formatter: (event: { dataIndex: number }) =>
        labels[event.dataIndex] + ' · ' + number(entries[event.dataIndex].amount) + ' · ' + definition.unit },
      series: [{ type: 'heatmap', data: entries.map((item, index) => [index, 0, item.amount]) }],
    });
    return box;
  }
  activate(box, {
    grid: { left: '28%', right: 60, top: 16, bottom: 32 },
    tooltip: { renderMode: 'richText', valueFormatter: textValue },
    xAxis: { type: 'value', axisLabel: { formatter: number } },
    yAxis: { type: 'category', data: labels, inverse: true, axisLabel: { width: 150, overflow: 'truncate' } },
    series: [{ type: 'bar', name: sourceTitle(source, definition.unit), data: entries.map(item => item.amount),
      itemStyle: { borderRadius: [0, 4, 4, 0] }, label: { show: true, position: 'right', formatter: (event: { value: unknown }) => textValue(event.value) } }],
  });
  return box;
}

export function waterfallChart(point: Point, definition: Kpi, source: string) {
  const start = point.values.retained == null || point.values.outgoing == null ? null :
    point.values.retained + point.values.outgoing;
  if (start === null || point.values.incoming == null || point.values.outgoing == null || point.values.stock == null) return null;
  const { incoming, outgoing, stock } = point.values;
  const plot = element('div', '', 'bi-plot');
  plot.setAttribute('role', 'img');
  plot.setAttribute('aria-label', 'Wasserfall: Anfangsbestand, Zugänge, Abgänge, Endbestand. Die Werte stehen in der Tabelle.');
  activate(plot, {
    grid: { left: 55, right: 20, top: 15, bottom: 38 },
    tooltip: { renderMode: 'richText', trigger: 'item', valueFormatter: textValue },
    xAxis: { type: 'category', data: ['Anfang', 'Zugang', 'Abgang', 'Ende'] }, yAxis: { type: 'value' },
    series: [
      { type: 'bar', stack: 'Bestand', silent: true, itemStyle: { color: 'transparent' }, data: [0, start, stock, 0],
        tooltip: { show: false } },
      { type: 'bar', stack: 'Bestand', name: sourceTitle(source, definition.unit), data: [
        { value: start, itemStyle: { color: colors[1] } }, { value: incoming, itemStyle: { color: colors[0] } },
        { value: outgoing, itemStyle: { color: colors[3] } }, { value: stock, itemStyle: { color: colors[1] } },
      ], label: { show: true } },
    ],
  });
  return plot;
}
