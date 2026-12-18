import { element } from '../ui';
import { month, number } from '../locale';
import { lwMetricDefinitions } from './lw-kpi-catalog';
import type { LwMetricValue } from './lw-kpis';
import type { LwPlacement } from './lw-settings';

// A missing binding must never fall back to another distribution of the same KPI.
const bindings: Record<string, [string,string]> = {
 'LW-W004':['groups','Alter'], 'LW-W005':['byStatus','Prozessstatus'],
 'LW-W009':['groups','Anlagemonat'], 'LW-W010':['byDay','Wochentag'],
 'LW-W011':['groups','Rohstatus'], 'LW-W012':['byPi','Prüfidentifikator'],
 'LW-W013':['byNetwork','Netzbetreiber nach Richtung'], 'LW-W014':['bySupplier','Lieferanten nach Richtung'],
 'LW-W018':['partners','Altlieferant'], 'LW-W019':['tariffs','Tarif / Produkt'],
 'LW-W021':['months','Anlagemonat'], 'LW-W022':['groups','CRM-Grund'],
 'LW-W024':['byReason','Transaktionsgrund'], 'LW-W032':['Lieferungen','Lieferungen je Quelle'],
 'LW-W043':['groups','Kündigungsmerkmal'], 'LW-W044':['groups','Rolle und Richtung'],
 'LW-W046':['groups','Lieferbeginn']
};
// Only widgets whose definition is the metric itself may use its scalar total.
const scalarSets=new Set(['LW-W003','LW-W008','LW-W016','LW-W023','LW-W033','LW-W042','LW-W049']);
const compact=new Set([1,6,7,15,17,26,37,38,45]);
export function minimum(widgetId:string,renderer:LwPlacement['renderer']){
 return renderer==='number'&&compact.has(Number(widgetId.slice(-3)))?{w:3,h:2}:{w:6,h:4};
}

function trend(rows:[string,number][],title:string){
 const ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 400 112');
 svg.setAttribute('role','img');
 svg.setAttribute('aria-label',title+' · fehlende Monate bleiben offen. Werte in der Tabelle.');
 svg.style.width='100%';
 const index=(key:string)=>Number(key.slice(0,4))*12+Number(key.slice(5));
 const start=index(rows[0][0]),span=index(rows[rows.length-1][0])-start;
 const max=rows.reduce((m,[,n])=>Math.max(m,n),1);
 let previous=-2,points='';
 for(const [key,n] of rows){
  const i=index(key),x=span?6+388*(i-start)/span:200,y=106-100*n/max;
  points+=(i===previous+1?'L':'M')+x+' '+y+' ';
  previous=i;
  const dot=document.createElementNS(ns,'circle');
  dot.setAttribute('cx',String(x));dot.setAttribute('cy',String(y));dot.setAttribute('r','3');
  dot.setAttribute('fill','#006649');svg.append(dot);
 }
 const path=document.createElementNS(ns,'path');
 path.setAttribute('d',points);path.setAttribute('fill','none');path.setAttribute('stroke','#006649');
 path.setAttribute('stroke-width','2');svg.prepend(path);
 return svg;
}

export function renderLwMetric(card:HTMLElement,p:LwPlacement,id:string,v?:LwMetricValue){
 const def=lwMetricDefinitions.find(d=>d.id===id);
 const title=def?.title??id;
 if(!v||v.state==='not-available'){
  card.append(element('p',title+' · '+(v?.detail?'Nicht verfügbar. '+v.detail:(def?.implementation==='unavailable'?def.rule:'Nicht berechnet oder nicht verfügbar.'))));
  return;
 }
 if(['LW-W034','LW-W048'].includes(p.widgetId)){
  card.append(element('p','Keine bestätigte Zuordnung für diese Auswertung.'));
  return;
 }
 if(p.renderer==='number'&&!['LW-W013','LW-W014'].includes(p.widgetId)){
  card.append(element('p',title+' · '+number(v.value)+(id==='LW-M019'&&v.value!==null?' %':'')));
  return;
 }
 if(scalarSets.has(p.widgetId)){
  const table=element('table'),row=element('tr'),heading=element('th',title);
  heading.scope='row';
  row.append(heading,element('td',number(v.value)));
  table.append(row);card.append(table);
  return;
 }
 const binding=bindings[p.widgetId];
 const data=binding?.[0]==='groups'?v.groups:v.dimensions?.[binding?.[0]];
 if(!binding||!data||!Object.keys(data).length){
  card.append(element('p',title+' · Keine belegte Verteilung für diese Ansicht.'));
  return;
 }
 const rows=Object.entries(data),temporal=['LW-W009','LW-W021','LW-W046'].includes(p.widgetId);
 if(temporal)rows.sort(([a],[b])=>a.localeCompare(b));
 else if(p.widgetId==='LW-W010'){
  const days=['Mo','Di','Mi','Do','Fr','Sa','So','Unbekannt'];
  rows.sort(([a],[b])=>days.indexOf(a)-days.indexOf(b));
 }
 if(p.renderer==='line'){
  const series=temporal?rows.filter(([key])=>/^\d{4}-(0[1-9]|1[012])$/.test(key)):[];
  if(series.length)card.append(trend(series,title));
  else card.append(element('p','Keine Zeitreihe belegt. Tabellenansicht.'));
 }
 const table=element('table'),body=element('tbody');
 table.append(element('caption',binding[1]),body);
 const max=rows.reduce((m,[,n])=>Math.max(m,n),1);
 const nav=element('div'),back=element('button','Zurück'),next=element('button','Weiter'),pos=element('span');
 back.type=next.type='button';
 let offset=0;
 function draw(){
  body.replaceChildren();
  for(const [key,n] of rows.slice(offset,offset+12)){
   const tr=element('tr'),label=element('th',temporal&&/^\d{4}-\d{2}$/.test(key)?month(key):p.widgetId==='LW-W019'&&/^\d{4}-\d{2} · /.test(key)?month(key.slice(0,7))+key.slice(7):key);
   label.scope='row';tr.append(label);
   const td=element('td',number(n));
   if(p.renderer==='bar'){
    const bar=element('div');
    bar.style.cssText='height:0.55rem;background:#006649;width:'+100*n/max+'%';
    td.style.width='45%';td.append(bar);
   }
   tr.append(td);body.append(tr);
  }
  back.disabled=!offset;next.disabled=offset+12>=rows.length;
  pos.textContent=' '+number(offset+1)+'–'+number(Math.min(offset+12,rows.length))+' von '+number(rows.length)+' ';
 }
 back.onclick=()=>{offset-=12;draw();};next.onclick=()=>{offset+=12;draw();};
 nav.append(back,pos,next);draw();card.append(table);
 if(rows.length>12)card.append(nav);
}
