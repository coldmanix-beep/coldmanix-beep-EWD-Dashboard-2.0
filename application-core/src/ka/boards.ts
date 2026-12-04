export const widgets = {
  overview: 'Erfasste Exportmengen',
  quality: 'Zuordnung und Datenqualität',
  preview: 'Gewichtete Monatsvorschau',
} as const;
export type Widget = keyof typeof widgets;
export const boards: { id: string; label: string; widgets: Widget[] }[] = [
  { id: 'main', label: 'Mainboard', widgets: ['overview', 'quality'] },
  { id: 'ka', label: 'Kundenabrechnung', widgets: ['overview', 'quality', 'preview'] },
  ...[
    ['mako', 'Marktkommunikation'], ['wechsel', 'Lieferantenwechsel'], ['stamm', 'Stammdatenklärung'],
    ['forderung', 'Forderungsmanagement'], ['netz', 'Netzabrechnung'], ['dezentral', 'Dezentrale Abrechnung'],
  ].map(([id, label]) => ({ id, label, widgets: [] })),
];
