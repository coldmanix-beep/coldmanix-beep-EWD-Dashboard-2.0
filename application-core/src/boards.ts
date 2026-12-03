import type { BoardDefinition, WidgetDefinition } from './contracts';

export const widgets: readonly WidgetDefinition[] = [
  { id: 'stock', title: 'Testaufträge im Bestand' },
  { id: 'series', title: 'Bestand im Zeitverlauf' },
  { id: 'bars', title: 'Bestand je Stichtag' },
  { id: 'movement', title: 'Zugänge und Abgänge' },
  { id: 'table', title: 'Werte im Überblick' },
];

export const boards: readonly BoardDefinition[] = [
  { id: 'main', title: 'Mainboard', widgets: ['stock', 'series', 'bars', 'movement', 'table'] },
  { id: 'ka', title: 'Kundenabrechnung', widgets: ['stock', 'movement', 'series', 'bars', 'table'] },
  { id: 'fach1', title: 'Fachboard 2', widgets: [] },
  { id: 'fach2', title: 'Fachboard 3', widgets: [] },
  { id: 'fach3', title: 'Fachboard 4', widgets: [] },
  { id: 'fach4', title: 'Fachboard 5', widgets: [] },
  { id: 'fach5', title: 'Fachboard 6', widgets: [] },
  { id: 'fach6', title: 'Fachboard 7', widgets: [] },
];
