import { element } from '../ui';
import { definitionFor, type Definition } from './definitions';
let context = 'Freigegebene KA-Auswahl', legacy = false, historicalErrors = false;
export const renderedDefinitions = new Map<string, Definition>();
export function helpContext(value: string, financeV1 = false, oldErrors = false) { context = value; legacy = financeV1; historicalErrors = oldErrors; }
export function help(title: string, specific?: Partial<Definition>) {
  const definition = { ...definitionFor(title, context, legacy), ...specific };
  if (historicalErrors && /Fehler/i.test(title)) { definition.source = 'Historischer gespeicherter Zuordnungsstand'; definition.calculation = 'Unveränderte Fehlerklassen dieser alten Freigabe. Der neue Mehrfachfehlerkatalog wird erst bei ausdrücklicher Neuberechnung aus dem privaten Bestand wirksam. Kein CSV-Reimport nötig.'; } renderedDefinitions.set(title, definition);
  const details = element('details', '', 'definition-help');
  const summary = element('summary', 'ⓘ Erklärung'); summary.setAttribute('aria-label', 'Erklärung: ' + title);
  const box = element('div', '', 'definition-content'); box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Definition: ' + title);
  box.append(element('b', title), element('p', definition.purpose), element('p', definition.object + ' · ' + definition.calculation), element('p', definition.time), element('p', definition.filters), element('p', definition.limitation));
  const technical = element('details'); technical.append(element('summary', 'Technische Definition'), element('p', definition.source + ' · ' + definition.revision)); box.append(technical);
  const close = element('button', 'Erklärung schließen'); close.type = 'button'; close.addEventListener('click', () => { details.open = false; summary.focus(); }); box.append(close);
  summary.addEventListener('pointerenter', () => { details.open = true; });
  details.addEventListener('keydown', event => { if (event.key === 'Escape') { details.open = false; summary.focus(); } });
  details.append(summary, box); return details;
}
let queued = false;
new MutationObserver(() => {
  if (queued) return; queued = true;
  requestAnimationFrame(() => {
    queued = false;
    for (const node of document.querySelectorAll<HTMLElement>('.ka-analysis>h2,.ka-metric, .kpi-card>h2, #board section>h2, #board th, #kpi-catalog th, #reference-preview th')) {
      if (node.dataset.helpReady === 'yes' || node.closest('.definition-help')) continue;
      const text = node.matches('.ka-metric') ? node.querySelector('span')?.textContent : node.textContent;
      if (!text) continue; node.dataset.helpReady = 'yes'; node.append(help(text));
    }
  });
}).observe(document.body, { childList: true, subtree: true });
