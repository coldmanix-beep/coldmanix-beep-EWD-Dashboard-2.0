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
export { number } from './locale';

// Shared bounded table used by data-heavy specialist/reference views.
export function smartTable(container:HTMLElement,headers:string[],rows:(string|number)[][],empty:string){
 if(rows.length<=50){table(container,headers,rows,empty);return;}
 const toolbar=element('div','','filters table-tools'),search=element('input'),label=element('label','Tabelle durchsuchen'),previous=element('button','Zurück'),next=element('button','Weiter'),status=element('span');label.append(search);search.type='search';search.setAttribute('aria-label','Tabelle durchsuchen');toolbar.append(label,previous,status,next);const area=element('div','','table-scroll');container.replaceChildren(toolbar,area);let page=0,sort=-1,descending=false;
 const draw=()=>{const collator=new Intl.Collator('de-DE',{numeric:true}),filtered=rows.filter(row=>row.some(v=>String(v).toLocaleLowerCase('de-DE').includes(search.value.toLocaleLowerCase('de-DE'))));if(sort>=0)filtered.sort((a,b)=>(descending?-1:1)*collator.compare(String(a[sort]),String(b[sort])));page=Math.min(page,Math.max(0,Math.ceil(filtered.length/50)-1));table(area,headers,filtered.slice(page*50,page*50+50),empty);status.textContent='Seite '+(page+1)+' · '+filtered.length.toLocaleString('de-DE')+' Zeilen · höchstens 50 Zeilen gleichzeitig';previous.disabled=page===0;next.disabled=(page+1)*50>=filtered.length;area.querySelectorAll('th').forEach((th,i)=>{const button=element('button',headers[i]+(sort===i?descending?' ↓':' ↑':''));button.onclick=()=>{descending=sort===i?!descending:false;sort=i;page=0;draw();};th.replaceChildren(button);th.setAttribute('aria-sort',sort===i?descending?'descending':'ascending':'none');});};search.oninput=()=>{page=0;draw();};previous.onclick=()=>{page--;draw();};next.onclick=()=>{page++;draw();};draw();
}
