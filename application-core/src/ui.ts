export const byId = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function status(text: string, error = false) {
  byId('status').textContent = text;
  byId('status').dataset.error = String(error);
}
export function userError(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'AbortError': return 'Die Auswahl oder der Vorgang wurde abgebrochen.';
      case 'NotAllowedError':
      case 'SecurityError': return 'Der Browser hat den Dateizugriff nicht erlaubt. Verwenden Sie einen freigegebenen Ordner oder die Paketdatei.';
      case 'NotFoundError': return 'Eine benötigte Datei fehlt. Prüfen Sie den ausgewählten Ordner.';
      case 'QuotaExceededError': return 'Der verfügbare Speicher reicht nicht aus.';
      default: return 'Der Dateizugriff ist fehlgeschlagen. Prüfen Sie die Verbindung und die Berechtigung.';
    }
  }
  if (error instanceof SyntaxError) return 'Die Datei enthält kein gültiges Datenpaket.';
  return error instanceof Error ? error.message : 'Die Aktion hat nicht funktioniert.';
}
export function options(select: HTMLSelectElement, values: readonly [string, string][], preferred = select.value) {
  select.replaceChildren(...values.map(([value, label]) => {
    const option = element('option', label);
    option.value = value;
    return option;
  }));
  if (values.some(([value]) => value === preferred)) select.value = preferred;
}
export function table(container: HTMLElement, headers: string[], rows: (string | number)[][], empty: string) {
  if (!rows.length) {
    container.replaceChildren(element('p', empty, 'small'));
    return;
  }
  const node = element('table');
  const head = node.createTHead().insertRow();
  for (const header of headers) {
    const th = element('th', header);
    th.scope = 'col';
    head.append(th);
  }
  const body = node.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = String(value);
  }
  container.replaceChildren(node);
}
export function download(name: string, text: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const number = (value: number | null) => value === null ? 'Keine Daten' : value.toLocaleString('de-DE', { maximumFractionDigits: 2 });
