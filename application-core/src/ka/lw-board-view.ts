import {geoCard} from './geo-map';
import { element,options } from '../ui';
import { date,number,time,month } from '../locale';
import { lwMetricDefinitions,lwWidgetReservations } from './lw-kpi-catalog';
import { defaultLwLayout } from './lw-layouts';
import { renderLwMetric } from './lw-renderer';
import { lwScenario } from './lw-scenario';
import type { LwMetricValue } from './lw-kpis';
import type { LwRelease } from './lw-release';

const names={management:'Management Cockpit',clarification:'Klärfallmanagement',process:'Prozessmonitor',
 acquisition:'Neukundengewinnung und Tarife',cancellation:'Kündigungen und Wettbewerb',staffing:'Einsatzplanung',geo:'Versorgungskarte'};
type Board=keyof typeof names;
function button(label:string,run:()=>void){
 const b=element('button',label);b.type='button';b.onclick=run;return b;
}
function scenario(host:HTMLElement,stock:number|null,grid:HTMLElement){
 host.append(element('h3','Planung des operativen Bestands'));
 if(stock===null){host.append(element('p','Keine freigegebene operative Zuordnung. Technische und unklassifizierte Fälle bleiben ausgeschlossen.'));return;}
 host.append(element('p','Operative Fälle: '+number(stock)+' · Monatliche Annahmen, keine gemessene Leistung.'));
 const controls=element('div','','filters'),result=element('div','','table-scroll');
 const months=element('select');months.id='lw-months';
 options(months,[3,6,12].map(m=>[String(m),m+' Monate']));
 const range=element('label','Zeitraum');range.append(months);controls.append(range);
 const field=(title:string,value:number,step=1,max=1000000)=>{
  const label=element('label',title),input=element('input');
  input.type='number';input.min='0';input.max=String(max);input.step=String(step);input.value=String(value);input.required=true;
  label.append(input);controls.append(label);return input;
 };
 const fte=field('VZÄ',1,.01),days=field('Arbeitstage',20,1,31),hours=field('Stunden pro Tag',8,.01,24);
 const share=field('Produktiver Anteil in %',75,.01,100),minutes=field('Minuten pro Fall',30,.01);
 const inflow=field('Zufluss pro Monat',0),target=field('Zielabbau insgesamt',0,1,stock);
 const draw=()=>{
  result.replaceChildren();
  const related=(id:string)=>grid.querySelector<HTMLElement>('[data-widget="'+id+'"] .lw-plan-result');
  for(const id of ['LW-W028','LW-W029','LW-W049'])related(id)?.replaceChildren();
  if(!minutes.valueAsNumber||[...controls.querySelectorAll('input')].some(i=>!i.validity.valid)){
   result.append(element('p','Annahmen prüfen. Minuten müssen positiv sein und der Zielabbau darf den Bestand nicht überschreiten.'));return;
  }
  const plan=lwScenario({months:Number(months.value) as 3|6|12,stock,fte:+fte.value,days:+days.value,
   hoursPerDay:+hours.value,productiveShare:+share.value/100,minutesPerCase:+minutes.value,
   casesPerProductiveDay:60*Number(hours.value)/Number(minutes.value),inflow:+inflow.value});
  const perFte=+days.value*+hours.value*+share.value/100;
  const need=(+inflow.value+Number(target.value)/plan.periods.length)*Number(minutes.value)/60;
  result.append(element('p','Kapazität je Monat: '+number(plan.capacity)+' Stück · '+number(plan.productiveHours)+' produktive Stunden · Zielbedarf: '+number(need)+' Stunden · '+number(perFte?need/perFte:null)+' VZÄ'));
  const table=element('table'),h=element('tr');
  for(const label of ['Monat','Verfügbar','Kapazität genutzt','Rest','Stunden für Gesamtmenge','VZÄ für Gesamtmenge'])h.append(element('th',label));
  table.append(h);
  for(const p of plan.periods){
   const tr=element('tr');for(const n of [p.month,p.available,p.completed,p.stock,p.requiredHours,p.requiredFte])tr.append(element('td',number(n)));
   table.append(tr);
  }
  result.append(table);
  const backlog=related('LW-W028'),needCard=related('LW-W029'),capacity=related('LW-W049');
  if(backlog){
   const series=element('table'),max=Math.max(1,...plan.periods.map(p=>p.stock));
   for(const p of plan.periods){
    const tr=element('tr'),td=element('td',number(p.stock)),bar=element('div');
    bar.style.cssText='height:.6rem;background:#006649;width:'+100*p.stock/max+'%';
    td.append(bar);tr.append(element('th','Monat '+number(p.month)),td);series.append(tr);
   }
   backlog.append(element('p','Angenommener Zufluss: '+number(+inflow.value)+' pro Monat'),series);
  }
  needCard?.append(element('p','Für den Zielabbau: '+number(perFte?need/perFte:null)+' VZÄ · '+number(need)+' Stunden je Monat'));
  capacity?.append(element('p',number(plan.capacity)+' Stück'),element('p',number(plan.productiveHours)+' produktive Stunden'));

 };
 controls.oninput=draw;controls.onchange=draw;host.append(controls,result);draw();
}
export function displayLw(host:HTMLElement,releases:LwRelease[]){
 host.replaceChildren();
 const shell=element('div','','lw-boards');host.append(shell);
 if(!releases.length){shell.append(element('p','Noch keine geprüften LW-Aggregate in diesem Ergebnisordner.','card'));return;}
 let board:Board='management',selected=releases[0],detail='';
 const nav=element('nav','','actions'),filters=element('div','','filters'),content=element('div');
 nav.setAttribute('aria-label','Lieferantenwechsel');
 shell.append(nav,filters,content);
 const selection=element('select');selection.id='lw-view-selection';
 const label=element('label','Freigegebene Auswahl');label.append(selection);filters.append(label);
 const description=(r:LwRelease)=>{
  const f=r.filters;
  return [f.sector||'Alle Sparten',f.company||'Alle Gesellschaften',(f.from?date(f.from):'offen')+' bis '+(f.to?date(f.to):'offen'),
    'Wissen '+(f.knowledge?date(f.knowledge):'letzter Stand'),f.tariff?'Tarif eingegrenzt':'Alle Tarife',time(r.at)].join(' · ');
 };
 options(selection,releases.map((r,i)=>[String(i),description(r)]));
 const compare=element('select');compare.id='lw-view-compare';
 const compareLabel=element('label','Vergleichsauswahl');compareLabel.append(compare);filters.append(compareLabel);
 function choices(){
  const f=selected.filters;
  const choices:[string,string][]=[['','Ohne Vergleich']];
  releases.forEach((v,i)=>{
   const other=v.filters;
   if(v===selected||v.rule!==selected.rule||f.tariff||other.tariff||f.sector!==other.sector||f.company!==other.company)return;
   choices.push([String(i),description(v)]);
  });
  options(compare,choices,'');
 }
 choices();
 compare.onchange=()=>draw();
 selection.onchange=()=>{selected=releases[Number(selection.value)];detail='';choices();draw();};
 const tabs=new Map<Board,HTMLButtonElement>();
 for(const key of Object.keys(names) as Board[]){
  const b=button(names[key],()=>{board=key;detail='';draw();});
  b.dataset.lwBoard=key;nav.append(b);tabs.set(key,b);
 }
 function draw(){
  for(const [key,b] of tabs)b.setAttribute('aria-pressed',String(key===board));
  content.replaceChildren(element('h2',names[board]),element('p','Regelversion '+number(selected.rule)+' · Beobachtete Mengen. Zeitraumvollständigkeit nicht belegt. Vergleich nur bei gleicher fachlicher Basis.','small'));
  const previous=compare.value===''?undefined:releases[Number(compare.value)];
  const rows=selected.boards[board]??defaultLwLayout(board);
  const grid=element('div','','lw-view-grid');
  if(detail)content.append(button('Zurück zur Übersicht',()=>{const id=detail;detail='';draw();content.querySelector<HTMLButtonElement>('[data-slot="'+id+'"] button')?.focus();}));
  content.append(grid);
  if(!rows.length)grid.append(element('p','Keine Widgets in diesem freigegebenen Layout.'));
  let planner:HTMLElement|undefined;
  for(const p of rows){
   if(detail&&detail!==p.instanceId)continue;
   const widget=lwWidgetReservations.find(w=>w.id===p.widgetId&&!w.disabled)!;
   const card=element('section','','card');card.dataset.slot=p.instanceId;card.dataset.widget=p.widgetId;
   card.style.gridColumn=detail?'1 / -1':(p.x+1)+' / span '+p.w;
   card.style.gridRow=detail?'auto':(p.y+1)+' / span '+p.h;
   grid.append(card);
   if(p.widgetId==='LW-W030'){planner=card;continue;}
   if(['LW-W028','LW-W029','LW-W049'].includes(p.widgetId)){
    card.append(element('h3',widget.title),element('div','Planungsannahmen oder operativer Bestand fehlen.','lw-plan-result'));continue;
   }
   card.append(element('h3',widget.title));
   if(['LW-W034','LW-W036','LW-W037','LW-W048'].includes(p.widgetId)){
    geoCard(card,p.widgetId,selected.geo,selected.metrics.some(m=>m.id==='LW-M048'&&m.value!==null));
   }else for(const id of widget.metrics){
    const def=lwMetricDefinitions.find(d=>d.id===id)!;
    const a=selected.metrics.find(m=>m.id===id);
    const v:LwMetricValue|undefined=a?{id,value:a.value,source:def.sources.join(', '),asOf:a.day,coverage:'NOT_PROVEN',
     state:a.value===null&&id!=='LW-M040'?'not-available':'observed-incomplete',detail:def.rule,groups:id==='LW-M014'?a.dimensions.roles:a.groups,
     dimensions:{...a.dimensions,...(id==='LW-M022'?{months:a.groups}:id==='LW-M015'?{tariffs:a.dimensions.productMonths??a.dimensions.products,partners:a.dimensions.mappedSuppliers}:{})}}:undefined;
    if(p.widgetId==='LW-W027'||p.widgetId==='LW-W002'||p.widgetId==='LW-W020'){
     card.append(element('p',def.title+' · '+number(a?.value)));
     if(p.widgetId==='LW-W027'&&a&&a.value!==null){
      const monthly=id==='LW-M024'?a.dimensions.months:a.groups;
      const annual:Record<string,number>={};
      for(const [k,n] of Object.entries(monthly??{})){
       const year=k==='Unbekannt'?k:k.slice(0,4);annual[year]=(annual[year]??0)+n;
      }
      const series=[a.dimensions.weeks,monthly,annual];
      const unit=element('select'),chart=element('div');
      unit.setAttribute('aria-label','Zeitbasis '+def.title);
      options(unit,[['0','ISO-Woche'],['1','Monat'],['2','Jahr']],'1');
      function drawPeriods(){
       const values=Object.entries(series[+unit.value]??{}).sort(([a],[b])=>{
        const order=(s:string)=>s.startsWith('KW ')?s.slice(-4)+s.slice(3,5):s;
        return order(a).localeCompare(order(b));
       });
       const max=values.reduce((m,[,n])=>Math.max(m,n),1);
       chart.replaceChildren();chart.style.cssText='max-height:14rem;overflow:auto';
       if(!values.length)chart.append(element('p','Keine belegten Zeitgruppen.'));
       for(const [k,n] of values){
        const bar=element('div');bar.style.cssText='height:.5rem;background:#006548;width:'+100*n/max+'%';
        chart.append(element('p',(unit.value==='1'&&k!=='Unbekannt'?month(k):k)+' · '+number(n)),bar);
       }
      }
      unit.onchange=drawPeriods;drawPeriods();card.append(unit,chart);
     }
     if(!previous)card.append(element('p','Kein Vergleich ausgewählt.','small'));
    }else renderLwMetric(card,p,id,v);
    if(detail&&a)card.append(element('p','Wert: '+number(a.value)+(id==='LW-M019'?' %':'')));
    if(a?.day)card.append(element('p','Quelle '+def.sources.join(' / ')+' · '+date(a.day)+(a.unknown?' · Filter unklar: '+number(a.unknown):''),'small'));
    const before=previous?.metrics.find(m=>m.id===id);
    if(a?.value!=null&&before?.value!=null&&!['LW-M008','LW-M009','LW-M010','LW-M025'].includes(id))card.append(element('p','Vergleich: '+number(before.value)+' · Differenz: '+number(a.value-before.value)+(id==='LW-M019'?' Prozentpunkte':''),'small'));
    if(detail)card.append(element('p',id+' · '+def.grain+' · '+def.timeBasis),element('p',def.rule));
   }
   if(p.widgetId==='LW-W032'){
    const coverage=selected.metrics.find(m=>m.id==='LW-M040')?.dimensions['Letzte Zeilenzahl'];
    for(const source of ['LW_002','LW_003','LW_005','LW_006','LW_007']){
     const n=coverage?.[source];
     card.append(element('p',source+' · '+(n===undefined?'fehlt':n===0?'leere Lieferung':number(n)+' Zeilen')));
    }
   }
   if(!detail)card.append(button('Details',()=>{detail=p.instanceId;draw();content.querySelector('button')?.focus();}));
  }
  if(planner)scenario(planner,selected.metrics.find(v=>v.id==='LW-M004')?.value??null,grid);
  if(!detail){
   const extra=element('section','','card');
   const extras=board==='acquisition'?['LW-M051','LW-M052','LW-M053']:board==='cancellation'?['LW-M048','LW-M050']:[];
   for(const id of extras){
    const def=lwMetricDefinitions.find(d=>d.id===id)!,a=selected.metrics.find(m=>m.id===id);
    extra.append(element('h3',def.title));
    if(!a){extra.append(element('p','Nicht verfügbar. '+def.rule));continue;}
    if(a.value!==null)extra.append(element('p',number(a.value)));
    extra.append(element('p',def.rule,'small'));
    const table=element('table');
    for(const [key,n] of Object.entries(a.groups)){
     const tr=element('tr');tr.append(element('th',/^\d+$/.test(key)?number(+key)+' Tage':key),element('td',number(n)));table.append(tr);
    }
    if(table.childElementCount)extra.append(table);
   }
   if(extras.length)content.append(extra);
  }
 }
 draw();
}
