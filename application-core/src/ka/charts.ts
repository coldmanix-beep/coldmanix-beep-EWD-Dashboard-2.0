import { axisScale } from './axis-format';
import { wrapLabel, invoiceColor } from './categories';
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

const pendingCharts = new Map<HTMLElement,()=>void>();
const intersection = new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){intersection.unobserve(entry.target);const mount=pendingCharts.get(entry.target as HTMLElement);pendingCharts.delete(entry.target as HTMLElement);mount?.();}},{rootMargin:'120px'});
new MutationObserver(()=>{for(const node of pendingCharts.keys())if(!node.isConnected){intersection.unobserve(node);pendingCharts.delete(node);}}).observe(document.body,{childList:true,subtree:true});
function activate(target: HTMLElement, config: EChartsCoreOption, action?: (index: number) => void) {
  const mount = () => {
    if (!target.isConnected || !target.getBoundingClientRect().width) return;
    const chart = init(target, undefined, { renderer: 'canvas' });
    chart.setOption({ ...base, ...config });
    if (action) chart.on('click', event => { if (typeof event.dataIndex === 'number') action(event.dataIndex); });
    const resize = new ResizeObserver(() => {chart.resize();const width=target.clientWidth;const quantityTicks=Math.max(2,Math.min(7,Math.floor(width/130)));const horizontal=Boolean((config.yAxis as {type?:string})?.type==='category');chart.setOption({[horizontal?'xAxis':'yAxis']:{splitNumber:quantityTicks},grid:{...config.grid as object,...(horizontal?{left:Math.min(230,Math.max(120,width*.28))}:{})}});});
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
  };
  requestAnimationFrame(()=>{if(!target.isConnected)return;const rect=target.getBoundingClientRect();if(rect.width>0&&rect.bottom>=-120&&rect.top<=innerHeight+120)mount();else{pendingCharts.set(target,mount);intersection.observe(target);}});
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
  points = [...points].sort((a, b) => a.date.localeCompare(b.date));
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
  const scale=axisScale(points.flatMap(p=>definition.fields.map(([f])=>p.values[f]??null)),definition.unit);
  activate(box, {
    grid: { left: 62, right: 22, top: 28, bottom: zoom ? 72 : 54 },
    legend: { show: series.length > 1, type: 'scroll', bottom: zoom ? 28 : 0 },
    tooltip, xAxis: { type: 'category', data: observed.map(item => item.label), name: 'Zeit', axisLabel: { interval: observed.length < 13 ? 0 : 'auto', hideOverlap:true, rotate:0 } },
    yAxis: { type: 'value', name: scale.name,nameLocation:'middle',nameGap:45, splitNumber:4,axisLabel: { formatter: scale.formatter } },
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

export type GroupOptions = { timeline?: boolean; lines?: boolean; stacked?: boolean; keys?: string[]; colors?: string[]; signed?: boolean; dataColors?: string[]; annotations?: string[]; valueColors?: string[][] };
export function groupChart(rows: { label: string; values: (number | null)[] }[], fields: Kpi['fields'], unit: string, choose?: (index: number) => void, config: GroupOptions = {}) {
  const box = element('div', '', 'bi-plot'); box.setAttribute('role', 'img');
  box.setAttribute('aria-label', (config.lines ? 'Liniendiagramm' : 'Gruppenvergleich') + ' · ' + (unit || 'Anzahl') + '. Vollständige Werte und Kategorien in Tabelle und Diagrammauswahl.');
  const formatter = (value: unknown) => typeof value === 'number' && unit === 'EUR' ? euroCents(value) : textValue(value);
  const horizontal = !config.timeline, zoom = rows.length > 16;
  if (horizontal) box.style.height = Math.max(300, Math.min(16, rows.length) * Math.max(30, ...rows.map(row => wrapLabel(row.label).split('\n').length * 17 + 10)) + 110) + 'px';
  else box.style.height = '340px';
  const wrapped = rows.map(row => wrapLabel(row.label, horizontal ? 25 : 14));
  const series = fields.map(([field, name], i) => ({ type: config.lines ? 'line' : 'bar', name, connectNulls: false, showSymbol: true,
    stack: config.stacked ? 'Rechnungsarten' : undefined,
    itemStyle: { color: config.colors?.[i] ?? (/^credit/.test(field) ? '#548826' : /^receivable/.test(field) ? '#ea543c' : colors[i % colors.length]) },
    data: rows.map((row, index) => config.valueColors||config.dataColors ? { value: row.values[i], itemStyle: { color: config.valueColors?.[index]?.[i]??config.dataColors?.[index] } } : row.values[i]),
  }));
  const category = { type: 'category', data: wrapped, inverse: horizontal, axisLabel: { interval: rows.length < 17 ? 0 : 'auto', fontSize: 11, lineHeight: 16, ...(horizontal ? { width: 190, overflow: 'break' } : { hideOverlap:true, rotate:0 }) } };
  const scale=axisScale(rows.flatMap(r=>r.values),unit);
  const quantity = { type: 'value', name: scale.name,nameLocation:'middle',nameGap:horizontal?32:50, splitNumber:4,axisLabel: { formatter:scale.formatter }, splitLine: { lineStyle: { color: '#e5eadf' } } };
  activate(box, { grid: { left: horizontal ? 205 : 78, right: zoom && horizontal ? 48 : 25, top: 28, bottom: config.timeline ? 110 : 70, containLabel: !horizontal },
    legend: { type: 'scroll', bottom: config.timeline && zoom ? 28 : 0 },
    tooltip: { renderMode: 'richText', confine: true, trigger: 'axis', formatter: (items: { dataIndex: number; seriesName: string; value: unknown }[]) => [rows[items[0]?.dataIndex]?.label ?? '', ...items.map(item => item.seriesName + ': ' + formatter(item.value)), unit || 'Anzahl', config.annotations?.[items[0]?.dataIndex] ?? ''].filter(Boolean).join('\n') },
    ...(zoom ? { dataZoom: [{ type: 'slider', ...(horizontal ? { yAxisIndex: 0, right: 3, width: 16, orient: 'vertical' } : { xAxisIndex: 0, bottom: 1, height: 16 }), startValue: 0, endValue: 15, filterMode: 'none' }] } : {}),
    xAxis: horizontal ? quantity : category, yAxis: horizontal ? category : quantity, series,
  } as EChartsCoreOption, choose);
  const inspector = element('details', '', 'chart-inspector'); inspector.append(element('summary', 'Diagrammwerte und Tastaturauswahl'));
  const label = element('label', 'Vollständige Kategorie'), selector = element('select'), readout = element('output');
  options(selector, rows.map((row, i) => [String(i), row.label])); label.append(selector);
  const inspect = () => { const row = rows[Number(selector.value)]; readout.textContent = row ? row.label + ' · ' + fields.map(([, title], i) => title + ': ' + formatter(row.values[i])).join(' · ') : 'Keine Werte'; };
  selector.addEventListener('change', inspect); inspector.append(label, readout);
  if (choose) { const apply = element('button', 'Sichtbare Kategorie übernehmen'); apply.type = 'button'; apply.addEventListener('click', () => choose(Number(selector.value))); inspector.append(apply); }
  inspect(); box.append(inspector); // inspector is moved outside the canvas target below
  const holder = element('div', '', 'chart-with-inspector'); holder.append(box, inspector); return holder;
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
      xAxis: { type: 'category', data: labels.map(label => wrapLabel(label, 15)), axisLabel: { interval: 0 } },
      yAxis: { type: 'category', data: [date(point.date)] },
      visualMap: { min: 0, max: Math.max(1, ...entries.map(item => item.amount)), calculable: false, orient: 'horizontal',
        bottom: 5, inRange: { color: ['#f0f5df', '#548826'] } },
      tooltip: { renderMode: 'richText', formatter: (event: { dataIndex: number }) =>
        labels[event.dataIndex] + ' · ' + number(entries[event.dataIndex].amount) + ' · ' + definition.unit },
      series: [{ type: 'heatmap', data: entries.map((item, index) => [index, 0, item.amount]) }],
    });
    return box;
  }
  return groupChart(entries.map(item => ({ label: item.label, values: [item.amount] })), [['amount', source]], definition.unit, undefined, { dataColors: entries.map(item => invoiceColor(item.label)) });
  return box;
}

export function waterfallChart(point: Point, definition: Kpi, source: string, neutral=false) {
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
        { value: start, itemStyle: { color: colors[1] } }, { value: incoming, label:{formatter:()=> '+'+number(incoming)}, itemStyle: { color: neutral?'#80756f':'#ea543c' } },
        { value: outgoing, label:{formatter:()=> '−'+number(outgoing)}, itemStyle: { color: neutral?'#80756f':'#548826' } }, { value: stock, itemStyle: { color: colors[1] } },
      ], label: { show: true } },
    ],
  });
  return plot;
}
