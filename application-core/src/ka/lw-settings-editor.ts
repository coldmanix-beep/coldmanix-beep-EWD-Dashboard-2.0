import {geoCard} from './geo-map';
import type {GeoResult} from './geo-results';
/** Private LW form and layout editor; the existing sealed settings workflow is
 * the only persistence mechanism. All changes remain in memory until a draft is saved. */
import { fail, newId } from '../contracts';
import { lwProfiles } from '../export-contract';
import { byId, element, options, userError } from '../ui';
import { number } from '../locale';
import { defaultLwLayout } from './lw-layouts';
import { minimum, renderLwMetric } from './lw-renderer';
import { lwWidgetReservations } from './lw-kpi-catalog';
import { checkedLwSettings, checkedLwLayout, emptyLwSettings, lwBoards, lwAliasFields, type LwSettings, type LwStatusRule, type LwAliasRule, type LwPlacement } from './lw-settings';
import type { LwMetricValue } from './lw-kpis';

type Board=typeof lwBoards[number];
const boardNames:Record<Board,string>={management:'Management',clarification:'Klärfälle',process:'Prozessmonitor',acquisition:'Neukunden und Tarife',cancellation:'Kündigungen und Wettbewerb',staffing:'Einsatzplanung',geo:'Versorgungskarte'};
const dimensionNames:Record<LwAliasRule['dimension'],string>={product:'Produktfamilie',generation:'Generation',company:'Gesellschaft',partner:'Marktpartner',role:'LW003-Rolle (Zielcode NB oder LF)'};
const sourceOptions=lwProfiles.map(p=>[p.id,p.id] as [string,string]);
const select=(id:string)=>byId<HTMLSelectElement>(id);
const input=(id:string)=>byId<HTMLInputElement>(id);
const fields=(list:readonly string[])=>list.map(x=>[x,x] as [string,string]);
const widget=(id:string)=>lwWidgetReservations.find(w=>w.id===id);
export function lwSettingsEditor(){
 const host=byId('lw-editor'),notice=byId('lw-editor-notice'),grid=byId('lw-editor-grid'),preview=byId('lw-editor-preview');
 let current:LwSettings=emptyLwSettings(),expected:string|null=null,baseLabel='',dirty=false,refs:string[]=[],values:LwMetricValue[]=[];
 let geo:GeoResult|undefined;
 let statusIndex=-1,aliasIndex=-1,selected='',drag:{instance:string;mode:'move'|'resize'}|null=null;
 const note=(s:string)=>{notice.textContent=s;};
 const info=()=>{byId('lw-editor-base').textContent=baseLabel+(dirty?' · Nicht gespeicherte Änderungen':' · Keine ungespeicherten Änderungen');};
 const board=()=>select('lw-editor-board').value as Board;
 const items=()=>current.boards[board()]??[];
 function ready(){if(expected===null)fail('Zuerst einen privaten Regelstand verbinden.');}
 function edit(next:LwSettings){ready();current=checkedLwSettings(next);dirty=true;info();}
 function safe(f:()=>void){try{ready();f();}catch(e){note(userError(e));}}
 function on(id:string,f:()=>void,event='click'){byId(id).addEventListener(event,()=>safe(f));}
 function statusFields(preferred=''){options(select('lw-editor-status-field'),fields(lwProfiles.find(p=>p.id===select('lw-editor-status-source').value)?.statusFields??[]),preferred);}
 function aliasFields(preferred=''){options(select('lw-editor-alias-field'),fields(lwAliasFields(select('lw-editor-alias-source').value,select('lw-editor-alias-dimension').value as LwAliasRule['dimension'])),preferred);}
 function listRules(kind:'status'|'alias'){
  const list=kind==='status'?current.status:current.aliases,filter=input('lw-editor-'+kind+'-search').value.toLocaleLowerCase('de-DE'),s=select('lw-editor-'+kind+'-existing');
  const matched=list.map((r,i)=>({r,i})).filter(({r})=>JSON.stringify(r).toLocaleLowerCase('de-DE').includes(filter));
  const index=kind==='status'?statusIndex:aliasIndex,chosen=index>=0&&list[index]?{r:list[index],i:index}:undefined;
  const visible=matched.slice(0,200);if(chosen&&!visible.some(x=>x.i===chosen.i))visible.push(chosen);
  const choices:[string,string][]=[['-1','Neue Regel']];
  for(const {r,i} of visible)choices.push([String(i),kind==='status'?[r.source,r.field,(r as LwStatusRule).id,(r as LwStatusRule).class].join(' · '):[r.source,r.field,(r as LwAliasRule).raw,(r as LwAliasRule).label].join(' · ')]);
  options(s,choices,String(index));byId('lw-editor-'+kind+'-count').textContent=number(matched.length)+' Treffer / '+number(list.length)+' Regeln'+(matched.length>200?' · erste 200 angezeigt, Suche eingrenzen':'')+(chosen&&!matched.some(x=>x.i===chosen.i)?' · ausgewählte Regel außerhalb der Suche bleibt zur Bearbeitung sichtbar':'');
 }
 function showStatus(i=-1){
  statusIndex=i;const r=current.status[i];
  select('lw-editor-status-source').value=r?.source??'LW_002';statusFields(r?.field);
  options(select('lw-editor-status-ref'),fields(refs),r?.reference??refs[0]??'');
  input('lw-editor-status-id').value=r?.id??'';select('lw-editor-status-class').value=r?.class??'unclassified';
  select('lw-editor-status-priority').value=r?.priority??'';input('lw-editor-status-queue').value=r?.queue??'';input('lw-editor-status-error').value=r?.errorClass??'';
  listRules('status');
 }
 function showAlias(i=-1){
  aliasIndex=i;const r=current.aliases[i];
  select('lw-editor-alias-source').value=r?.source??'LW_005';select('lw-editor-alias-dimension').value=r?.dimension??'product';aliasFields(r?.field);
  input('lw-editor-alias-raw').value=r?.raw??'';input('lw-editor-alias-code').value=r?.code??'';input('lw-editor-alias-label').value=r?.label??'';
  listRules('alias');
 }
 function replaceRules(kind:'status'|'alias',remove=false){
  if(kind==='status'){
   const rules=[...current.status];
   if(remove){if(statusIndex<0)fail('Zuerst eine gespeicherte Regel auswählen.');rules.splice(statusIndex,1);}
   else{const r:LwStatusRule={source:select('lw-editor-status-source').value,field:select('lw-editor-status-field').value,id:input('lw-editor-status-id').value.trim(),reference:select('lw-editor-status-ref').value,class:select('lw-editor-status-class').value as LwStatusRule['class'],priority:select('lw-editor-status-priority').value as LwStatusRule['priority'],queue:input('lw-editor-status-queue').value.trim(),errorClass:input('lw-editor-status-error').value.trim()};if(statusIndex<0)rules.push(r);else rules[statusIndex]=r;}
   edit({...current,status:rules});showStatus();
  }else{
   const rules=[...current.aliases];
   if(remove){if(aliasIndex<0)fail('Zuerst eine gespeicherte Zuordnung auswählen.');rules.splice(aliasIndex,1);}
   else{const r:LwAliasRule={source:select('lw-editor-alias-source').value,field:select('lw-editor-alias-field').value,dimension:select('lw-editor-alias-dimension').value as LwAliasRule['dimension'],raw:input('lw-editor-alias-raw').value.trim(),code:input('lw-editor-alias-code').value.trim(),label:input('lw-editor-alias-label').value.trim()};if(aliasIndex<0)rules.push(r);else rules[aliasIndex]=r;}
   edit({...current,aliases:rules});showAlias();
  }note('Im Arbeitsentwurf geändert. Noch nicht gespeichert oder aktiv.');
 }
 function showPlacement(){
  const p=items().find(p=>p.instanceId===selected);
  if(p){for(const k of ['x','y','w','h'] as const)input('lw-editor-'+k).value=String(p[k]);select('lw-editor-renderer').value=p.renderer;}
 }
 function showGrid(){
  const rows=items();if(!rows.some(p=>p.instanceId===selected))selected=rows[0]?.instanceId??'';
  options(select('lw-editor-instance'),rows.map(p=>[p.instanceId,(widget(p.widgetId)?.title??p.widgetId)+' · '+p.instanceId.slice(0,8)]),selected);
  grid.replaceChildren();
  for(const p of rows){
   const tile=element('button',(widget(p.widgetId)?.title??p.widgetId)+' · '+p.w+' × '+p.h,'designer-widget');tile.type='button';tile.draggable=true;tile.dataset.instance=p.instanceId;
   tile.style.gridColumn=(p.x+1)+' / span '+p.w;tile.style.gridRow=(p.y+1)+' / span '+p.h;tile.setAttribute('aria-pressed',String(p.instanceId===selected));
   const handle=element('span',' ↘ Größe','small');handle.draggable=true;handle.setAttribute('aria-label','Größe ziehen');tile.append(handle);
   tile.addEventListener('click',()=>safe(()=>{selected=p.instanceId;showGrid();}));
   tile.addEventListener('dragstart',e=>{drag={instance:p.instanceId,mode:'move'};e.dataTransfer?.setData('text/plain',p.instanceId);});
   handle.addEventListener('dragstart',e=>{e.stopPropagation();drag={instance:p.instanceId,mode:'resize'};e.dataTransfer?.setData('text/plain',p.instanceId);});
   tile.addEventListener('dragend',()=>{drag=null;});
   tile.addEventListener('keydown',e=>{const step:Record<string,[keyof Pick<LwPlacement,'x'|'y'|'w'|'h'>,number]>={ArrowLeft:[e.shiftKey?'w':'x',-1],ArrowRight:[e.shiftKey?'w':'x',1],ArrowUp:[e.shiftKey?'h':'y',-1],ArrowDown:[e.shiftKey?'h':'y',1]};if(!step[e.key])return;e.preventDefault();safe(()=>{selected=p.instanceId;const [k,d]=step[e.key];adjust({[k]:p[k]+d});grid.querySelector<HTMLElement>('[data-instance="'+p.instanceId+'"]')?.focus();});});
   grid.append(tile);
  }
  showPlacement();showPreview();
 }
 function changeLayout(rows:LwPlacement[]){
  for(const p of rows){
   const min=minimum(p.widgetId,p.renderer);
   if(p.w<min.w||p.h<min.h)fail('Mindestgröße '+min.w+' × '+min.h+' für '+p.widgetId+'.');
  }
  edit({...current,boards:{...current.boards,[board()]:checkedLwLayout(rows)}});showGrid();note('Layout im Arbeitsentwurf geändert.');}
 function adjust(delta:Partial<Pick<LwPlacement,'x'|'y'|'w'|'h'|'renderer'>>){if(!selected)fail('Zuerst ein Widget auswählen.');changeLayout(items().map(p=>p.instanceId===selected?{...p,...delta}:p));}
 function appendWidget(copy?:LwPlacement){
  const widgetId=copy?.widgetId??select('lw-editor-widget').value;if(!widget(widgetId)||widget(widgetId)!.disabled)fail('Widget nicht zugelassen.');
  const min=minimum(widgetId,'number');
  const rows=items(),w=copy?.w??Math.max(4,min.w),h=copy?.h??Math.max(3,min.h);
  for(let y=0;y+h<=200;y++)for(let x=0;x+w<=12;x++){
   if(rows.some(p=>p.x<x+w&&p.x+p.w>x&&p.y<y+h&&p.y+p.h>y))continue;
   const p:LwPlacement={instanceId:'w'+newId(),widgetId,x,y,w,h,renderer:copy?.renderer??'number'};selected=p.instanceId;changeLayout([...rows,p]);return;
  }fail('Kein freier Platz im Raster.');
 }
 function showPreview(){
  preview.replaceChildren();
  const summary=element('p','Kennzahlenvorschau · Werte aus der zuletzt ausdrücklich berechneten aktiven Regelversion, nicht aus diesem Entwurf. Keine Anwenderfreigabe.','small');preview.append(summary);
  const cards=element('div');cards.style.display='grid';cards.style.gridTemplateColumns='repeat(12,minmax(0,1fr))';cards.style.gap='8px';preview.append(cards);
  for(const p of items()){
   const w=widget(p.widgetId)!;const card=element('div','','card');card.style.gridColumn=(p.x+1)+' / span '+p.w;card.style.gridRow=(p.y+1)+' / span '+p.h;card.style.minWidth='0';card.style.overflowWrap='anywhere';card.append(element('h3',w.title));
   card.dataset.widget=p.widgetId;
   if(['LW-W034','LW-W036','LW-W037','LW-W048'].includes(p.widgetId))geoCard(card,p.widgetId,geo,values.some(m=>m.id==='LW-M048'&&m.value!==null));
   else for(const id of w.metrics)renderLwMetric(card,p,id,values.find(v=>v.id===id));
   cards.append(card);
  }
 }
 options(select('lw-editor-status-source'),sourceOptions);options(select('lw-editor-alias-source'),sourceOptions);
 options(select('lw-editor-alias-dimension'),Object.entries(dimensionNames));options(select('lw-editor-board'),Object.entries(boardNames));
 options(select('lw-editor-widget'),lwWidgetReservations.filter(w=>!w.disabled).map(w=>[w.id,w.id+' · '+w.title]));
 on('lw-editor-status-source',()=>statusFields(),'change');on('lw-editor-alias-source',()=>aliasFields(),'change');on('lw-editor-alias-dimension',()=>aliasFields(),'change');
 on('lw-editor-status-existing',()=>showStatus(Number(select('lw-editor-status-existing').value)),'change');on('lw-editor-alias-existing',()=>showAlias(Number(select('lw-editor-alias-existing').value)),'change');
 on('lw-editor-status-search',()=>listRules('status'),'input');on('lw-editor-alias-search',()=>listRules('alias'),'input');
 on('lw-editor-status-set',()=>replaceRules('status'));on('lw-editor-status-remove',()=>replaceRules('status',true));
 on('lw-editor-alias-set',()=>replaceRules('alias'));on('lw-editor-alias-remove',()=>replaceRules('alias',true));
 on('lw-editor-board',()=>{selected='';showGrid();},'change');on('lw-editor-instance',()=>{selected=select('lw-editor-instance').value;showGrid();},'change');
 on('lw-editor-default',()=>{
  if(items().length)fail('Standardraster nur auf einem leeren Board laden. Vorhandene Instanzen bleiben erhalten.');
  changeLayout(defaultLwLayout(board()));
 });
 on('lw-editor-add',()=>appendWidget());on('lw-editor-duplicate',()=>{const p=items().find(p=>p.instanceId===selected);if(!p)fail('Kein Widget ausgewählt.');appendWidget(p);});
 on('lw-editor-remove',()=>{if(!selected)fail('Kein Widget ausgewählt.');changeLayout(items().filter(p=>p.instanceId!==selected));});
 on('lw-editor-position',()=>{const numberField=(k:string)=>{const v=input('lw-editor-'+k).value;if(v==='')fail('Rasterwert fehlt.');return Number(v);};adjust({x:numberField('x'),y:numberField('y'),w:numberField('w'),h:numberField('h'),renderer:select('lw-editor-renderer').value as LwPlacement['renderer']});});
 grid.addEventListener('dragover',e=>{if(drag)e.preventDefault();});
 grid.addEventListener('drop',e=>{if(!drag)return;e.preventDefault();const d=drag;drag=null;safe(()=>{const p=items().find(p=>p.instanceId===d.instance);if(!p)return;selected=p.instanceId;const rect=grid.getBoundingClientRect();const x=Math.max(0,Math.floor((e.clientX-rect.left)*12/rect.width)),y=Math.max(0,Math.floor((e.clientY-rect.top+grid.scrollTop)/32));adjust(d.mode==='move'?{x:Math.min(12-p.w,x),y}:{w:Math.max(2,x-p.x+1),h:Math.max(2,y-p.y+1)});});});
 host.hidden=true;
 return {
  clear(){geo=undefined;expected=null;current=emptyLwSettings();values=[];host.hidden=true;preview.replaceChildren();grid.replaceChildren();},
  load(value:LwSettings,versions:readonly string[],latest:string,label:string){current=structuredClone(value);refs=[...versions];expected=latest;baseLabel=label;dirty=false;values=[];host.hidden=false;input('lw-editor-status-search').value='';input('lw-editor-alias-search').value='';showStatus();showAlias();selected='';showGrid();info();note('Änderungen werden erst als geprüfter Entwurf gespeichert.');},
  value(){ready();if(!dirty)fail('Keine Änderungen im Arbeitsentwurf.');return {expected:expected!,settings:checkedLwSettings(structuredClone(current))};},
  setValues(next:LwMetricValue[],result?:GeoResult){geo=result;values=[...next];if(expected!==null)showPreview();}
 };
}
