import { element } from '../ui';
import { definitionFor, type Definition } from './definitions';
let context = 'Freigegebene KA-Auswahl', legacy = false, historicalErrors = false;
export const renderedDefinitions = new Map<string, Definition>();
export function helpContext(value: string, financeV1 = false, oldErrors = false) { context = value; legacy = financeV1; historicalErrors = oldErrors; }
export function help(title: string, specific?: Partial<Definition>) {
  const definition = { ...definitionFor(title, context, legacy), ...specific };
  if (historicalErrors && /Fehler/i.test(title)) { definition.source = 'Historischer gespeicherter Zuordnungsstand'; definition.calculation = 'Unveränderte Fehlerklassen dieser alten Freigabe. Der neue Mehrfachfehlerkatalog wird erst bei ausdrücklicher Neuberechnung aus dem privaten Bestand wirksam. Kein CSV-Reimport nötig.'; } renderedDefinitions.set(title, definition);
  const holder = element('span', '', 'definition-help'), trigger = element('button','ⓘ');trigger.type='button';trigger.setAttribute('aria-label','Erklärung: '+title);trigger.setAttribute('aria-expanded','false');
  let timer: ReturnType<typeof setTimeout>|undefined, pinned=false;
  const close=()=>{clearTimeout(timer);if(activeTrigger===trigger){overlay?.remove();overlay=undefined;activeTrigger=undefined;dismissActive=undefined;activePosition=undefined;}pinned=false;trigger.setAttribute('aria-expanded','false');};
  const open=(pin=false)=>{clearTimeout(timer);if(activeTrigger!==trigger) dismissActive?.();pinned=pin||pinned;activeTrigger=trigger;dismissActive=close;overlay=element('aside','','definition-popover');overlay.dataset.pinned=String(pinned);overlay.setAttribute('role',pinned?'dialog':'tooltip');overlay.setAttribute('aria-label','Definition: '+title);
    overlay.append(element('b',title),element('p',definition.object+'. '+definition.calculation));
    const technical=element('details');technical.append(element('summary','Ausführliche Definition'),element('p',definition.source+' · '+definition.time+' · '+definition.filters+' · '+definition.limitation+' · '+definition.revision));overlay.append(technical);
    const dismiss=element('button','Erklärung schließen');dismiss.type='button';dismiss.addEventListener('click',()=>{close();trigger.focus();});overlay.append(dismiss);document.body.append(overlay);trigger.setAttribute('aria-expanded','true');
    const align=()=>{if(!overlay||activeTrigger!==trigger)return;overlay.style.width=Math.min(520,innerWidth-24)+'px';const initial=overlay.getBoundingClientRect(),scale=initial.width/Math.min(520,innerWidth-24)||1;overlay.style.width=Math.min(520,(innerWidth-24)/scale)+'px';overlay.style.maxHeight=(innerHeight-24)/scale+'px';const rect=trigger.getBoundingClientRect(),box=overlay.getBoundingClientRect();overlay.style.left=Math.max(12,Math.min(innerWidth-box.width-12,rect.left))/scale+'px';overlay.style.top=Math.max(12,Math.min(innerHeight-box.height-12,rect.bottom+8))/scale+'px';};activePosition=align;align();if(pin)dismiss.focus({preventScroll:true});
    overlay.addEventListener('pointerenter',()=>clearTimeout(timer));overlay.addEventListener('pointerleave',()=>{if(!pinned)close();});
  };
  trigger.addEventListener('pointerenter',()=>{timer=setTimeout(()=>open(),450);});trigger.addEventListener('pointerleave',()=>{clearTimeout(timer);if(!pinned)timer=setTimeout(close,120);});
  trigger.addEventListener('click',()=>{if(pinned)close();else{overlay?.remove();open(true);}});trigger.addEventListener('keydown',event=>{if(event.key==='Escape')close();});holder.append(trigger);return holder;
}
let overlay:HTMLElement|undefined,activeTrigger:HTMLButtonElement|undefined,dismissActive:(()=>void)|undefined,activePosition:(()=>void)|undefined;
document.addEventListener('keydown',event=>{if(event.key==='Escape'){const trigger=activeTrigger;dismissActive?.();trigger?.focus();}});
window.addEventListener('scroll',event=>{if(overlay?.contains(event.target as Node))return;if(overlay?.dataset.pinned==='true')activePosition?.();else dismissActive?.();},true);window.addEventListener('resize',()=>{if(overlay?.dataset.pinned==='true')activePosition?.();else dismissActive?.();});
let queued = false;
new MutationObserver(() => {
  if (queued) return; queued = true;
  requestAnimationFrame(() => {
    queued = false;if(activeTrigger&&!activeTrigger.isConnected)dismissActive?.();
    for (const node of document.querySelectorAll<HTMLElement>('.ka-analysis>h2,.ka-metric, .kpi-card>h2, #board section>h2, #board th, #kpi-catalog th, #reference-preview th')) {
      if (node.dataset.helpReady === 'yes' || node.closest('.definition-help')) continue;
      const text = node.matches('.ka-metric') ? node.querySelector('span')?.textContent : node.textContent;
      if (!text) continue; node.dataset.helpReady = 'yes'; node.append(help(text));
    }
  });
}).observe(document.body, { childList: true, subtree: true });
