import { hydrateCube, readPeriodGroups, queryCubeBlocks, queryCubeBlockHistogram, queryInvoiceGroups, queryInvoicePeriods, querySourceGroups, querySnapshotMovement, cubeBlockDates, cubeBlockDimensions, type CubeSourceIndex } from './cube-blocks';
import { completedPeriod, periodEnd as comparisonPeriodEnd } from './operational';
import { multiSelect } from './multi-select';
import { labels as cubeLabels,type Query } from './cube';
import { periodEnd, type OutputPeriod } from './output';
import { groupChart } from './charts';
import type { KaKind } from './schema';
import { renderLw, resetLwState } from '../lw/view';
import { errorCatalogVersion } from './error-catalog';
import { helpContext } from './help';
import './metric-fit';
import { renderCube, resetCubeState } from './cube-view';
import { week } from './analysis';
import { types, type Kind } from './schema';
import { projections } from './projection-view';
import { dimensionLabels, targets, type Dimension } from './mappings';
import { kpis, pointsFor, type Facet } from './kpi';
import { profileLabel, readScope } from './profiles';
import { permittedFolders, rememberFolders } from './handle-store';
import { renderGrid, renderWidget, type ChoosePeriod, type Granularity } from './kpi-view';
import { cubeWidgetGroups, defaultWidgets, outputDetails, outputLayout, primarySource, sections, standardLayouts, title, type Section } from './widget-config';
import { fail, type FileReader } from '../contracts';
import { asReader, directoryPicker, readText, roleFile, roleText, type Directory } from '../files';
import { byId, element, options, status, table, userError } from '../ui';
import { boards, widgets } from './boards';
import { openPackage, releaseIndex, type Release } from './publication';
import { date, euroCents, isoWeek, month, number, time } from '../locale';
import { plusDays, shiftMonth } from './planning';
import { calendarRange } from './calendar-filter';
import { dateField } from './date-field';
import { overview, preview, quality, tiles } from './visuals';

let reader: FileReader | undefined;
let folderHandle: Directory | undefined;
let readerPilot = false;
let lastNotice = 0;
let comparisonDay = '';
let current: Release | undefined;
let busy = false;
let cubeQueue=Promise.resolve(),cubeLoading:string|undefined;const cubeUnavailable=new Set<string>();
let periodsLoading: string | undefined;
let periodsSelection: string | undefined;
const periodsUnavailable = new Set<string>();
let invoiceBlockState: {id:string; filters:Record<string,string[]>; origin:string; year:string; day:string} | undefined;

function renderInvoiceBlocks(folder: FileReader, index: CubeSourceIndex, release: Release, start: string, end: string) {
  if (invoiceBlockState?.id !== release.id) invoiceBlockState = {id:release.id,filters:{},origin:'',year:'',day:''};
  const state = invoiceBlockState;
  const host = element('section','','card');
  const filter = element('details'); filter.id = 'ka-filter-panel';
  filter.append(element('summary','Filter und Gruppierung'));
  const dateLabel = element('label','Quellstand');
  const day = element('select'); day.setAttribute('aria-label','Quellstand');
  options(day,[['','Aktueller Stand'],...index.root.meta.observed.map(value=>[value,date(value)] as [string,string])],state.origin);
  dateLabel.append(day); filter.append(dateLabel);
  const yearLabel=element('label','Jahr'),year=element('select');year.id='ka-year';yearLabel.append(year);filter.append(yearLabel);
  const eventLabel=element('label','Rechnungstag'),eventDay=element('select');eventDay.id='ka-day';eventLabel.append(eventDay);filter.append(eventLabel);
  const reset=element('button','Filter zurücksetzen');reset.id='ka-reset';reset.type='button';
  reset.addEventListener('click',()=>{state.filters={};state.origin='';state.year='';state.day='';render();});filter.append(reset);
  const output = element('div','','ka-metrics'); host.append(filter,output);
  const grouping = element('details'); grouping.id='ka-block-grouping'; grouping.append(element('summary','Gruppierung'));
  const groupLabel=element('label','Merkmal'), groupSelect=element('select'), groupOutput=element('div','','table-scroll');
  const secondLabel=element('label','Zweites Merkmal'), secondGroup=element('select');
  const groupTitle=element('h3');
  groupSelect.id='ka-group';secondGroup.id='ka-group-2';
  groupLabel.append(groupSelect); secondLabel.append(secondGroup);
  filter.append(groupLabel,secondLabel);grouping.append(groupTitle,groupOutput); host.append(grouping);
  const latency = element('details');
  latency.id='ka-block-latency';
  latency.append(element('summary','Verteilung der Abrechnungslatenz'));
  const latencyValues=element('div');
  latency.append(latencyValues);host.append(latency);
  const quality = element('details');quality.id='ka-block-quality';
  quality.append(element('summary','Betragsabdeckung und Qualität'));
  const qualityValues=element('div','','table-scroll');quality.append(qualityValues);host.append(quality);
  const timeline=element('details');timeline.id='ka-block-timeline';
  timeline.append(element('summary','Rechnungsoutput und Latenz im Zeitverlauf'));
  const timelineLabel=element('label','Zeitabschnitt'),grain=element('select'),timelineValues=element('div');
  grain.setAttribute('aria-label','Zeitabschnitt');
  options(grain,[['week','Kalenderwochen'],['month','Monate'],['year','Jahre']],byId<HTMLSelectElement>('output-cadence').value);
  timelineLabel.append(grain);timeline.append(timelineLabel,timelineValues);host.append(timeline);
  const performanceComparison=element('details');performanceComparison.id='ka-block-period-comparison';
  performanceComparison.append(element('summary','Rechnungsleistung im Periodenvergleich'));
  const comparisonGrain=element('select'),comparisonPeriod=element('select'),comparisonBefore=element('select'),partial=element('input');
  options(comparisonGrain,[['week','Abgeschlossene Kalenderwochen'],['month','Abgeschlossene Monate']]);
  partial.type='checkbox';
  for(const [text,control] of [['Vergleichsart',comparisonGrain],['Berichtsperiode',comparisonPeriod],['Vergleichsperiode',comparisonBefore],['Teilperioden ausdrücklich zulassen',partial]] as const){
    const label=element('label',text);control.setAttribute('aria-label',text);label.append(control);performanceComparison.append(label);
  }
  performanceComparison.append(element('p','Die Kalenderperioden ersetzen für diesen Vergleich die Zeitfilter oben. Fachliche Filter und der gewählte Quellstand gelten für beide Perioden.','small'));
  const comparisonValues=element('div');performanceComparison.append(comparisonValues);host.append(performanceComparison);
  const financeChart=element('section','','card');financeChart.append(element('h2','Forderungs- und Guthabenvolumen je Gesellschaft (€)'));
  const financeChartValues=element('div');financeChart.append(financeChartValues);host.append(financeChart);
  const notice = element('p','Weitere Kennzahlen für diese kombinierte oder historische Auswahl sind noch nicht verfügbar.','notice');
  notice.hidden = true;
  host.append(notice);
  let generation = 0;
  let pending: AbortController | undefined;
  const draw = async () => {
    pending?.abort();
    pending = new AbortController();
    const signal = pending.signal;
    const turn = ++generation;
    const filtered = Boolean(state.origin || state.year || state.day || Object.values(state.filters).some(values=>values.length));
    notice.hidden = !filtered;
    for (const node of host.parentElement?.querySelectorAll<HTMLElement>('.kpi-grid, .output-detail, .bi-more') ?? []) node.hidden = filtered;
    output.replaceChildren(element('p','Geprüfte Ergebnisblöcke auswerten …'));
    groupOutput.replaceChildren();qualityValues.replaceChildren();
    timelineValues.replaceChildren();financeChartValues.replaceChildren();
    comparisonValues.replaceChildren();
    if(latency.open)latencyValues.replaceChildren(element('p','Latenzverteilung wird geprüft …'));
    try {
      const localFrom=state.day || (state.year?state.year+'-01-01':'');
      const localTo=state.day || (state.year?state.year+'-12-31':'');
      const fromDate=start&&localFrom?(start>localFrom?start:localFrom):start||localFrom;
      const toDate=end&&localTo?(end<localTo?end:localTo):end||localTo;
      const selection = {filters:{...state.filters},...(fromDate?{from:fromDate}:{}),...(toDate?{to:toDate}:{})};
      const value = await queryCubeBlocks(folder,index,{...selection,...(state.origin?{origin:state.origin}:{})},state.origin?'history':'current',signal);
      if (turn !== generation || !host.isConnected || !value) return;
      const labels = {count:'Gebuchte Rechnungen',contracts:'Eindeutige Verträge',volume:'Rechnungsvolumen',
        average:'Durchschnittlicher Rechnungsbetrag',receivable:'Forderung',credit:'Guthaben',
        mean:'Durchschnittliche Latenz',median:'Median der Latenz',p90:'90. Perzentil der Latenz'} as const;
      output.replaceChildren(...(Object.keys(labels) as (keyof typeof labels)[]).map(field=>{
        const box=element('div','','ka-metric'); box.dataset.measure=field;
        box.append(element('span',labels[field]),element('strong',
          ['volume','average','receivable','credit'].includes(field)?euroCents(value[field]):number(value[field])));
        return box;
      }));
      const qualityFields={volumeCount:'Rechnungen mit gültigem Gesamtbetrag',missingTotal:'Gesamtbetrag fehlt oder ist ungültig',
        receivableCount:'Forderungsrechnungen',creditCount:'Guthabenrechnungen',receivableValid:'Forderungen mit gültigem Restbetrag',
        creditValid:'Guthaben mit gültigem Restbetrag',missingRest:'Restbetrag fehlt oder ist ungültig',unexpectedSign:'Unerwartetes Vorzeichen',
        unclassified:'Ohne bestätigte Betragszuordnung',validLag:'Gültige Latenzwerte',invalidLag:'BIS fehlt oder ist ungültig',negativeLag:'Negative Latenz'} as const;
      table(qualityValues,['Prüfung','Rechnungen'],Object.entries(qualityFields).map(([field,label])=>
        [label,number(typeof Reflect.get(value,field)==='number'?Reflect.get(value,field):null)]),'Keine Prüfdaten.');
      const companies=await queryInvoiceGroups(folder,index,{...selection,...(state.origin?{origin:state.origin}:{})},['company'],state.origin?'history':'current',signal);
      if(turn!==generation||!host.isConnected)return;
      financeChartValues.replaceChildren(groupChart(companies.map(group=>({label:group.labels[0],values:[group.values.receivable,group.values.credit]})),[['receivable','Forderung'],['credit','Guthaben']],'EUR'));
      const currentDay = state.origin || index.root.meta.observed.at(-1);
      const previousDay = index.root.meta.observed.findLast(day=>currentDay && day<currentDay);
      if (previousDay && index.root.history) {
        const previous = await queryCubeBlocks(folder,index,{...selection,origin:previousDay},'history',signal);
        if (turn !== generation || !host.isConnected || !previous) return;
        const difference = element('div','','table-scroll');difference.style.gridColumn='1 / -1';
        table(difference,['Kennzahl',date(previousDay),date(currentDay),'Differenz'],[
          ['Rechnungen',number(previous.count),number(value.count),number(value.count-previous.count)],
          ['Verträge',number(previous.contracts),number(value.contracts),number(value.contracts-previous.contracts)],
          ['Rechnungsvolumen',euroCents(previous.volume),euroCents(value.volume),
            euroCents(previous.volume===null||value.volume===null?null:value.volume-previous.volume)],
        ],'Kein Vergleichsstand vorhanden.');
        output.append(difference);
      }
      if(latency.open){
        const histogram=await queryCubeBlockHistogram(folder,index,
          {...selection,...(state.origin?{origin:state.origin}:{})},'lag',state.origin?'history':'current',signal);
        if(turn!==generation||!host.isConnected)return;
        const total=histogram.reduce((sum,[,count])=>sum+count,0);
        const classes=[[0,30,'0–30 Tage'],[31,60,'31–60 Tage'],[61,90,'61–90 Tage'],[91,Infinity,'Über 90 Tage']] as const;
        const bins=classes.map(([lo,hi,label])=>({label,count:histogram.reduce((sum,[days,count])=>sum+(days>=lo&&days<=hi?count:0),0)}));
        const grouped=element('div','','table-scroll');grouped.dataset.kind='classes';
        table(grouped,['Latenzklasse','Rechnungen','Anteil an gültigen Latenzen (%)'],bins.map(bin=>[bin.label,number(bin.count),number(total?bin.count*100/total:null)]),'Keine gültigen Latenzwerte.');
        const raw=element('div','','table-scroll');raw.dataset.kind='raw';
        table(raw,['Latenz in Tagen','Rechnungen'],histogram.map(([days,count])=>[number(days),number(count)]),'Keine gültigen Latenzwerte.');
        latencyValues.replaceChildren(groupChart(bins.map(bin=>({label:bin.label,values:[bin.count]})),[['count','Rechnungen']],'Rechnungen'),grouped,raw);
      }
      if (grouping.open && groupSelect.value) {
        const dimensions = [groupSelect.value,...(secondGroup.value && secondGroup.value!==groupSelect.value?[secondGroup.value]:[])];
        const groups = await queryInvoiceGroups(folder,index,{...selection,...(state.origin?{origin:state.origin}:{})},dimensions,state.origin?'history':'current',signal);
        if (turn !== generation || !host.isConnected) return;
        groupOutput.replaceChildren();
        table(groupOutput,[...dimensions.map(dimension=>cubeLabels[dimension]??dimension),'Rechnungen','Verträge','Rechnungsvolumen','Forderung','Guthaben','Durchschnittliche Latenz','Median der Latenz','90. Perzentil der Latenz'],groups.map(group=>[...group.labels,number(group.values.count),number(group.values.contracts),euroCents(group.values.volume),euroCents(group.values.receivable),euroCents(group.values.credit),number(group.values.mean),number(group.values.median),number(group.values.p90)]),'Keine passenden Gruppen.');
      }
      if(timeline.open){
        const selectedGrain=grain.value;
        const groups=await queryInvoiceGroups(folder,index,{...selection,...(state.origin?{origin:state.origin}:{})},['@'+selectedGrain],state.origin?'history':'current',signal);
        if(turn!==generation||!host.isConnected)return;
        groups.sort((a,b)=>a.labels[0].localeCompare(b.labels[0]));
        const label=(value:string)=>selectedGrain==='year'?value.slice(0,4):selectedGrain==='month'?month(value.slice(0,7),true):isoWeek(value);
        const chart=element('div');
        chart.append(groupChart(groups.map(group=>({label:label(group.labels[0]),values:[group.values.count]})),[['count','Rechnungen']],'Rechnungen',undefined,{timeline:true}),
          groupChart(groups.map(group=>({label:label(group.labels[0]),values:[group.values.mean,group.values.median,group.values.p90]})),[['mean','Durchschnitt'],['median','Median'],['p90','P90']],'Tage',undefined,{timeline:true,lines:true}));
        timelineValues.append(chart);
        const rows=element('div','','table-scroll');timelineValues.append(rows);
        table(rows,['Zeitraum','Rechnungen','Verträge','Rechnungsvolumen','Forderung','Guthaben','Durchschnittliche Latenz','Median der Latenz','90. Perzentil der Latenz'],groups.map(group=>[
          label(group.labels[0]),number(group.values.count),number(group.values.contracts),euroCents(group.values.volume),euroCents(group.values.receivable),euroCents(group.values.credit),number(group.values.mean),number(group.values.median),number(group.values.p90)]),'Keine passenden Zeitabschnitte.');
      }
      if(performanceComparison.open){
        const cadence=comparisonGrain.value as 'week'|'month',cutoff=state.origin||index.root.meta.observed.at(-1)!;
        const groups=await queryInvoiceGroups(folder,index,state.origin?{origin:state.origin}:{},['@'+cadence],state.origin?'history':'current',signal);
        if(turn!==generation||!host.isConnected)return;
        const starts=groups.map(group=>group.labels[0]).filter(day=>comparisonPeriodEnd(day,cadence)<=cutoff||partial.checked);
        const standard=completedPeriod(cutoff,cadence);if(!starts.includes(standard))starts.push(standard);starts.sort().reverse();
        const choices=starts.map(day=>[day,(cadence==='week'?isoWeek(day):month(day.slice(0,7),true))+' · '+date(day)+'–'+date(comparisonPeriodEnd(day,cadence))] as [string,string]);
        options(comparisonPeriod,[['','Letzte abgeschlossene Kalenderperiode'],...choices],comparisonPeriod.value);
        options(comparisonBefore,[['','Direkt vorherige Kalenderperiode'],...choices],comparisonBefore.value);
        const result=await queryInvoicePeriods(folder,index,{filters:{...state.filters},...(state.origin?{origin:state.origin}:{})},cadence,comparisonPeriod.value,comparisonBefore.value,partial.checked,signal);
        if(turn!==generation||!host.isConnected)return;
        if(!result)comparisonValues.append(element('p','Keine gültige abgeschlossene Vergleichsperiode. Die Vergleichsperiode muss vor der Berichtsperiode liegen.'));
        else{
          comparisonValues.append(element('p',date(result.from)+'–'+date(result.to)+' gegenüber '+date(result.beforeFrom)+'–'+date(result.beforeTo)+' · bekannt bis '+date(result.cutoff)),element('p',result.coverage,'small'));
          const names={count:'Rechnungen',contracts:'Verträge',volume:'Rechnungsvolumen',average:'Durchschnittlicher Rechnungsbetrag',mean:'Durchschnittliche Latenz',median:'Median der Latenz',p90:'90. Perzentil der Latenz'} as const;
          const values=element('div','','table-scroll');comparisonValues.append(values);
          table(values,['Kennzahl','Vorperiode','Berichtsperiode','Veränderung','Veränderung (%)'],result.changes.map(row=>{
            const format=(value:number|null)=>['volume','average'].includes(row.field)?euroCents(value):number(value);
            return [names[row.field as keyof typeof names],format(row.before),format(row.after),format(row.net),number(row.percent)];
          }),'Keine Vergleichswerte.');
        }
      }
    } catch (error) { if(turn===generation) {output.replaceChildren(element('p',userError(error),'notice'));latencyValues.replaceChildren();qualityValues.replaceChildren();timelineValues.replaceChildren();} }
  };
  day.addEventListener('change',()=>{state.origin=day.value;void draw();});
  year.addEventListener('change',()=>{state.year=year.value;state.day='';eventDay.value='';void draw();});
  eventDay.addEventListener('change',()=>{state.day=eventDay.value;void draw();});
  latency.addEventListener('toggle',()=>{if(latency.open)void draw();});
  timeline.addEventListener('toggle',()=>{if(timeline.open)void draw();});
  grain.addEventListener('change',()=>{void draw();});
  performanceComparison.addEventListener('toggle',()=>{if(performanceComparison.open)void draw();});
  for(const control of [comparisonGrain,comparisonPeriod,comparisonBefore,partial])control.addEventListener('change',()=>{void draw();});
  grouping.addEventListener('toggle',()=>{if (grouping.open) void draw();});
  const updateGrouping=()=>{const dimensions=[groupSelect.value,...(secondGroup.value&&secondGroup.value!==groupSelect.value?[secondGroup.value]:[])].filter(Boolean);
    groupTitle.textContent=dimensions.length?'Gruppierung: '+dimensions.map(dimension=>cubeLabels[dimension]??dimension).join(' und '):'';};
  groupSelect.addEventListener('change',()=>{updateGrouping();void draw();});
  secondGroup.addEventListener('change',()=>{grouping.open=true;updateGrouping();void draw();});
  void (async()=>{
    try {
      const [dimensions,dates]=await Promise.all([cubeBlockDimensions(folder,index),cubeBlockDates(folder,index)]);
      if (!host.isConnected) return;
      options(year,[['','Alle verfügbaren'],...[...new Set(dates.map(value=>value.slice(0,4)))].map(value=>[value,value] as [string,string])],state.year);
      options(eventDay,[['','Alle verfügbaren'],...dates.map(value=>[value,date(value)] as [string,string])],state.day);
      options(groupSelect,Object.keys(dimensions).map(dimension=>[dimension,cubeLabels[dimension]??dimension] as [string,string]));
      options(secondGroup,[['','Keine zweite Gruppe'],...Object.keys(dimensions).map(dimension=>[dimension,cubeLabels[dimension]??dimension] as [string,string])]);
      for (const [dimension,values] of Object.entries(dimensions)) {
        const makeControl = (): HTMLDetailsElement => {
          const control = multiSelect(dimension,cubeLabels[dimension]??dimension,values,state.filters[dimension]??[],selected=>{
            state.filters[dimension] = selected;
            const replacement = makeControl();
            replacement.open = control.open;
            control.replaceWith(replacement);
            void draw();
          });
          return control;
        };
        filter.append(makeControl());
      }
      await draw();
    } catch(error) { output.replaceChildren(element('p',userError(error),'notice')); }
  })();
  return host;
}
/** Blockwise snapshot details. Evidence requiring other sources remains unavailable. */
function attachBlockGrouping(host:HTMLElement,folder:FileReader,index:CubeSourceIndex){
  const grouping=element('details','','card');grouping.append(element('summary','Fachliche Gruppierung'));
  const groupingLabel=element('label','Gruppenansicht'),groupChoice=element('select');
  groupChoice.id='ka-snapshot-group';
  groupingLabel.htmlFor=groupChoice.id;
  groupChoice.setAttribute('aria-label','Gruppenansicht');
  groupingLabel.append(groupChoice);
  const groupResults=element('div');
  grouping.append(groupingLabel,groupResults);host.append(grouping);
  let selection:{query:Query;date:string}|undefined;
  let groupTurn=0,groupPending:AbortController|undefined;
  async function drawGroups(){
    groupPending?.abort();
    const revision=++groupTurn,definition=cubeWidgetGroups[groupChoice.value];
    groupResults.replaceChildren();
    if(!grouping.open || !definition || !selection)return;
    groupPending=new AbortController();
    const signal=groupPending.signal;
    groupResults.append(element('p','Geprüfte Gruppenwerte werden gelesen …','small'));
    try {
      const rows=await querySourceGroups(folder,index,selection.query,definition.dimension,signal);
      if(groupTurn!==revision || !host.isConnected)return;
      const names:Record<string,string>={count:index.kind==='KA_003'?'Aufträge':index.kind==='KA_005'?'Termine':'Rechnungen',contracts:'Verträge',weights:'Gewichtete Verträge',weight:'Gewichtete Verträge',errorStatus:'Fehlerstatus'};
      const fields=definition.fields.map(field=>[field,names[field]??field] as [string,string]);
      const value=(row:typeof rows[number],field:string)=>{
        const metric=Reflect.get(row.values,field);
        return typeof metric==='number'?metric:null;
      };
      const card=element('section','','card');card.dataset.kpi=groupChoice.value;
      card.append(element('h2',title(groupChoice.value)),element('p',date(selection.date),'small'));
      if(rows.length)card.append(groupChart(rows.map(row=>({label:row.labels.join(' · '),values:fields.map(([field])=>value(row,field))})),fields,''));
      const grid=element('div','','table-scroll');
      table(grid,['Gruppe',...fields.map(([,label])=>label)],rows.map(row=>[row.labels.join(' · '),...fields.map(([field])=>number(value(row,field)))]),'Keine passenden Gruppen.');
      card.append(grid);groupResults.replaceChildren(card);
    } catch(error) {
      if(groupTurn===revision && !signal.aborted)groupResults.replaceChildren(element('p',userError(error),'notice'));
    }
  }
  grouping.addEventListener('toggle',()=>void drawGroups());
  groupChoice.addEventListener('change',()=>void drawGroups());
  return {
    configure(dimensions:Record<string,string[]>){
      const groups=Object.entries(cubeWidgetGroups).filter(([,definition])=>
        definition.source===index.kind && !definition.history && Object.hasOwn(dimensions,definition.dimension));
      options(groupChoice,groups.map(([id])=>[id,title(id)]));
      grouping.hidden=!groups.length;
    },
    draw(query:Query,day:string){
      selection={query,date:day};
      void drawGroups();
    },
  };
}
function renderPlanBlocks(folder:FileReader,index:CubeSourceIndex,release:Release){
  const host=element('section','','card'), output=element('div','','ka-metrics');
  const controls=element('details');controls.id='ka-filter-panel';controls.open=true;controls.append(element('summary','Planstand und Fachfilter'));
  const day=element('select');day.setAttribute('aria-label','Planstand');
  options(day,index.root.meta.observed.map(value=>[value,date(value)] as [string,string]),index.root.meta.observed.at(-1));
  const label=element('label','Planstand');label.append(day);controls.append(label);
  const reset=element('button','Filter zurücksetzen');reset.id='ka-reset';reset.type='button';reset.addEventListener('click',()=>render());controls.append(reset);
  host.append(controls,output,
    element('p','Dargestellt sind geprüfte Planungstermine für zwölf Monate ab dem Monat des Planstands. Weitere Forecast-, Vergleichs- und Kapazitätskennzahlen sind noch nicht verfügbar.','notice'));
  const details=element('details','','card');details.append(element('summary','Weitere geprüfte Planwerte'));
  const detailValues=element('div');details.append(detailValues);host.append(details);
  const grouping=attachBlockGrouping(host,folder,index);
  const filters:Record<string,string[]>={};let turn=0;
  function drawDetails(){
    detailValues.replaceChildren();if(!details.open)return;
    if(day.value!==index.root.meta.observed.at(-1)||Object.values(filters).some(values=>values.length)){
      detailValues.append(element('p','Diese zusätzlichen Planwerte sind für den gewählten älteren Stand oder Fachfilter noch nicht verfügbar.','notice'));return;
    }
    if(!release.kpi){detailValues.append(element('p','Keine geprüften Planwerte vorhanden.','notice'));return;}
    for(const id of ['KA-Q-FORECAST-TOTAL','KA-Q-FORECAST-TERMS','KA-Q-FORECAST-TREND',...(release.kpi.series.forecast?.length?['KA-W060','KA-W064','KA-W065','KA-W066','KA-W067','KA-W068','KA-W070','KA-W071','KA-W072','KA-W073','KA-W074']:[])])
      detailValues.append(renderWidget(id,release.kpi,'','',undefined,undefined,!release.pilot));
  }
  async function draw(){
    const revision=++turn;output.replaceChildren(element('p','Planergebnis wird geprüft …'));drawDetails();
    try{
      const month=day.value.slice(0,7),from=month+'-01',to=plusDays(shiftMonth(month,12)+'-01',-1);
      const query={origin:day.value,from,to,filters};
      grouping.draw(query,day.value);
      const value=await queryCubeBlocks(folder,index,query);
      if(revision!==turn || !host.isConnected || !value)return;
      output.replaceChildren(...[['count','Geplante Termine'],['weight','Gewichtete Verträge']].map(([field,title])=>{
        const box=element('div','','ka-metric');box.dataset.measure=field;const amount=Reflect.get(value,field);
        box.append(element('span',title),element('strong',number(typeof amount==='number'?amount:null)));return box;
      }));
    }catch(error){if(revision===turn)output.replaceChildren(element('p',userError(error),'notice'));}
  }
  details.addEventListener('toggle',drawDetails);
  day.addEventListener('change',()=>void draw());
  void (async()=>{try{
    const dimensions=await cubeBlockDimensions(folder,index);if(!host.isConnected)return;
    grouping.configure(dimensions);
    for(const [key,values] of Object.entries(dimensions)){
      const make=():HTMLDetailsElement=>{const control=multiSelect(key,cubeLabels[key]??key,values,filters[key]??[],selected=>{
        filters[key]=selected;const replacement=make();replacement.open=control.open;control.replaceWith(replacement);void draw();
      });return control;};
      controls.append(make());
    }
    await draw();
  }catch(error){output.replaceChildren(element('p',userError(error),'notice'));}})();
  return host;
}
function renderSnapshotBlocks(folder:FileReader,index:CubeSourceIndex,release:Release){
  const host=element('section','','card');
  const controls=element('details');controls.id='ka-filter-panel';controls.open=true;controls.append(element('summary','Filter und Vergleich'));
  const label=element('label','Stichtag'),day=element('select');day.setAttribute('aria-label','Stichtag');
  day.id='ka-day';
  const grainLabel=element('label','Bestandsfolge'),grain=element('select');grain.id='ka-grain';
  options(grain,[['day','Jeder beobachtete Stand'],['week','Letzter Stand je ISO-Woche'],['month','Letzter Stand je Monat']]);grainLabel.append(grain);
  const compareLabel=element('label','Vergleichsstichtag'),compare=element('select');compare.id='ka-compare';compareLabel.append(compare);
  label.append(day);controls.append(label,grainLabel,compareLabel);
  const reset=element('button','Filter zurücksetzen');reset.id='ka-reset';reset.type='button';reset.addEventListener('click',()=>render());controls.append(reset);host.append(controls);
  const output=element('div','','ka-metrics'),movement=element('div','','table-scroll');host.append(output,movement);
  const hasBookingEvidence=index.kind==='KA_006' && Boolean(release.kpi?.series.bookingLinks?.length);
  host.append(element('p',hasBookingEvidence
    ? 'Buchungsnachweise sind unter „Weitere geprüfte Bestandswerte“ für die belegten Stichtage verfügbar. Weitere Fachkennzahlen und Detailansichten fehlen noch.'
    : 'Diese Ansicht zeigt geprüfte Bestände und Bewegungen. Weitere Fachkennzahlen, bisherige Detailansichten und quellenübergreifende Buchungsnachweise sind hier noch nicht verfügbar.','notice'));
  const details=element('details','','card');details.append(element('summary','Weitere geprüfte Bestandswerte'));
  const detailValues=element('div');details.append(detailValues);host.append(details);
  const grouping=attachBlockGrouping(host,folder,index);
  const filters:Record<string,string[]>={};let turn=0;let pending:AbortController|undefined;
  function updateDates(){
    const dates=grain.value==='day'?index.root.meta.observed:[...new Map(index.root.meta.observed.map(value=>[grain.value==='week'?week(value):value.slice(0,7),value])).values()];
    const selected=dates.includes(day.value)?day.value:'';
    options(day,[['','Alle verfügbaren'],...dates.map(value=>[value,date(value)] as [string,string])],selected);
    const active=day.value||dates.at(-1)!;
    const before=dates.filter(value=>value<active),chosen=before.includes(compare.value)?compare.value:'';
    options(compare,[['','Vorheriger verfügbarer Stand'],...before.map(value=>[value,date(value)] as [string,string])],chosen);
    return {selected:active,before:compare.value||before.at(-1)};
  }
  function drawDetails(selected:string){
    detailValues.replaceChildren();if(!details.open)return;
    const dataset=index.kind==='KA_003'?'backlog':'booking';
    const filtered=Object.values(filters).some(values=>values.length);
    if(!filtered && hasBookingEvidence && release.kpi?.series.bookingLinks?.some(point=>point.date===selected))
      detailValues.append(renderWidget('KA-Q-BOOKED',release.kpi,selected,selected,undefined,undefined,!release.pilot,true));
    if(!filtered && index.kind==='KA_003' && release.kpi?.series.backlog?.some(point=>point.date===selected && point.values.bookedEvidence!=null))
      detailValues.append(renderWidget('KA-W038',release.kpi,selected,selected,undefined,undefined,!release.pilot,true));
    if(filtered||release.kpi?.series[dataset]?.at(-1)?.date!==selected){
      detailValues.append(element('p','Diese zusätzlichen Bestandswerte sind für den gewählten älteren Stand oder Fachfilter noch nicht verfügbar.','notice'));return;
    }
    if(!release.kpi)return;
    const ids=index.kind==='KA_003'?['KA-W020','KA-W025','KA-W029','KA-W030','KA-W032','KA-W036','KA-W037','KA-W075','KA-Q-ALTER',...(release.kpi.series.scenario?.length?['KA-W033']:[]),...(release.kpi.series.outlook?.length?['KA-Q-FORECAST-RISK']:[])]:
      ['KA-W040','KA-W041','KA-W042','KA-W043','KA-W044','KA-W046','KA-W051','KA-Q-BOOKING-STATUS-MOVES'];
    if(release.kpi.series.orderLinks?.at(-1)?.date===selected)ids.push('KA-Q-ORDER-LINKS','KA-Q-JOIN');
    for(const id of ids)detailValues.append(renderWidget(id,release.kpi,'','',undefined,undefined,!release.pilot));
  }
  async function draw(){
    pending?.abort();pending=new AbortController();const signal=pending.signal,revision=++turn;
    const {selected,before}=updateDates();
    drawDetails(selected);
    grouping.draw({filters,from:selected,to:selected},selected);
    output.replaceChildren(element('p','Geprüfte Ergebnisblöcke werden ausgewertet …'));movement.replaceChildren();
    if(before)movement.append(element('p','Neue Quellschlüssel werden geprüft …','small'));
    try{
      const q={filters,from:selected,to:selected};
      const result=await queryCubeBlocks(folder,index,q,'current',signal);
      if(!result||turn!==revision||!host.isConnected)return;
      const fields=index.kind==='KA_003'?[['count','Überfällige Aufträge'],['contracts','Verträge'],['age','Durchschnittliches Alter'],['overdue','Durchschnittlich überfällig'],['locked','Abrechnungssperre']]:[['count','Nicht gebuchte Rechnungen'],['contracts','Verträge'],['age','Durchschnittliches Alter'],['errorStatus','Fehlerstatus']];
      output.replaceChildren(...fields.map(([field,title])=>{const box=element('div','','ka-metric');box.dataset.measure=field;const value=Reflect.get(result,field);box.append(element('span',title),element('strong',number(typeof value==='number'?value:null)));return box;}));
      if(before){const m=await querySnapshotMovement(folder,index,{filters},before,selected,signal);
        if(turn!==revision||!host.isConnected||!m)return;
        table(movement,['Bestandsbewegung',date(before),date(selected)],[['Bestand',number(m.before),number(m.after)],['Zugänge','—',number(m.incoming)],['Neue Quellschlüssel','—',number(m.newIds)],['Abgänge','—',number(m.outgoing)],['Wiederkehrer','—',number(m.reentry)],['Fehleränderungen','—',number(m.errorChanges)],['Statusänderungen','—',number(m.statusChanges)],['Textänderungen','—',number(m.rawTextChanges)]],'Keine Vergleichsdaten.');
      }
    }catch(error){if(turn===revision)output.replaceChildren(element('p',userError(error),'notice'));}
  }
  day.addEventListener('change',()=>void draw());compare.addEventListener('change',()=>void draw());
  grain.addEventListener('change',()=>{day.value='';compare.value='';void draw();});updateDates();
  details.addEventListener('toggle',()=>drawDetails(updateDates().selected));
  void (async()=>{try{
    const dimensions=await cubeBlockDimensions(folder,index);if(!host.isConnected)return;
    grouping.configure(dimensions);
    for(const [key,values] of Object.entries(dimensions)){
      const make=():HTMLDetailsElement=>{const control=multiSelect(key,cubeLabels[key]??key,values,filters[key]??[],selected=>{filters[key]=selected;const replacement=make();replacement.open=control.open;control.replaceWith(replacement);void draw();});return control;};
      controls.append(make());
    }
    await draw();
  }catch(error){output.replaceChildren(element('p',userError(error),'notice'));}})();
  return host;
}
const select = byId<HTMLSelectElement>('versions');
const from = dateField('from', 'date'), to = dateField('to', 'date');
const calendar = ['calendar-year', 'calendar-month', 'calendar-week'].map(id => byId<HTMLSelectElement>(id));

const chooseChartPeriod: ChoosePeriod = (day, duration) => {
  const end = duration === 'week' ? plusDays(day, 6) :
    duration === 'month' || duration === 'quarter' ? plusDays(shiftMonth(day.slice(0, 7), duration === 'month' ? 1 : 3) + '-01', -1) :
      duration === 'year' ? day.slice(0, 4) + '-12-31' : day;
  calendar.forEach(control => { control.value = ''; });
  from.set(day);
  to.set(end);
  renderDates();
};
function calendarChoices(release: Release) {
  const source = location.hash.slice(1).replace(/^registry-/, '');
  const related = source === 'output' ? ['output'] : source === 'forecast' ? ['terms'] : source === 'booking' ? ['booking'] : source === 'backlog' ? ['backlog'] : [];
  const points = related.flatMap(key => release.kpi?.series[key as keyof NonNullable<Release['kpi']>['series']] ?? []);
  const keys = new Set(points.map(point => point.date));
  const distinct = (items: string[]) => [...new Set(items)].sort().reverse();
  const dates = [...keys];
  const years = distinct(dates.map(day => day.slice(0, 4)));
  const months = distinct(dates.map(day => day.slice(0, 7)));
  const weeks = distinct(dates.map(day => {
    const match = /^KW (\d{2}) \/ (\d{4})$/.exec(isoWeek(day))!;
    return match[2] + '-W' + match[1];
  }));
  options(calendar[0], [['', 'Alle Jahre'], ...years.map(value => [value, value] as [string, string])], calendar[0].value);
  options(calendar[1], [['', 'Alle Monate'], ...months.map(value => [value, month(value, true)] as [string, string])], calendar[1].value);
  options(calendar[2], [['', 'Alle Wochen'], ...weeks.map(value => [value, 'KW ' + value.slice(6) + ' / ' + value.slice(0, 4)] as [string, string])],
    calendar[2].value);
}


for (const item of boards) {
  const link = element('a', item.label);
  link.href = '#' + item.id;
  byId('boards').append(link);
}
function observedComparison(report: NonNullable<Release['kpi']>, section: Section, start: string, end: string,
  strictStart: boolean, facet?: Facet) {
  const selector = byId<HTMLSelectElement>('stock-compare');
  const controls = byId('stock-compare-field');
  if (section !== 'backlog' && section !== 'booking') { controls.hidden = true; return null; }
  const definition = kpis[section === 'backlog' ? 'KA-W020' : 'KA-W040'];
  controls.hidden = false;
  const dates = report.series[section]?.map(point => point.date).reverse() ?? [];
  const choices = dates.map(day => [day, date(day)] as [string, string]);
  if (comparisonDay && !dates.includes(comparisonDay)) choices.unshift([comparisonDay, date(comparisonDay) + ' · hier ohne Stand']);
  options(selector, [['', 'Kein Vergleich'], ...choices], comparisonDay);
  if (!selector.value) return null;
  const current = pointsFor(report, definition, start, end, undefined, facet, strictStart).at(-1);
  const former = pointsFor(report, definition, selector.value, selector.value, undefined, facet, true).at(-1);
  const card = element('section', '', 'card stock-comparison');
  card.append(element('h2', 'Bestandsvergleich'));
  if (!current || !former) card.append(element('p', 'Für mindestens einen Stichtag fehlt ein passender erfasster Stand.'));
  else if (former.date >= current.date) card.append(element('p', 'Wählen Sie einen Stichtag vor dem aktuellen Bestandsstand.'));
  else {
    const difference = current.values.stock! - former.values.stock!;
    card.append(element('p', date(former.date) + ' · ' + number(former.values.stock) + ' → ' + date(current.date) +
      ' · ' + number(current.values.stock) + ' · Veränderung ' + (difference > 0 ? '+' : '') + number(difference)),
      element('p', 'Die Differenz vergleicht Bestandsgrößen. Zugänge und Abgänge über dieses Intervall sind hier unverrechnet.', 'small'));
  }
  return card;
}
let openProjection = false;
function render() {
  helpContext('Freigabe ' + (current?.generation ?? '') + ' · Fachprofil ' + (current?.kpi?.profile ?? 'historisch'), current?.kpi?.version === 1, (current?.kpi?.cube?.version ?? 2) < 4 || Object.values(current?.kpi?.cube?.sources??{}).some(s=>s.catalog&&s.catalog!==errorCatalogVersion));
  document.body.classList.remove('ka-population-view');
  const requested = location.hash.slice(1);
  const code = requested.replace(/^registry-/, '');
  const section = Object.hasOwn(sections, code) ? code as Section : code === 'ka' && current?.kpi ? 'overview' : undefined;
  const underKa = code === 'projection' || code === 'ka' || code === 'ka-basis' || section !== undefined;
  const board = boards.find(item => item.id === (underKa ? 'ka' : code.startsWith('lw-') ? 'wechsel' : code)) ?? boards[0];
  for (const link of byId('boards').querySelectorAll('a')) {
    if (link.hash === '#' + board.id) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  byId('ka-navigation').hidden = !underKa;
  byId('ka-nav').querySelectorAll('a').forEach(link => {
    const active = link.hash === '#' + (code === 'ka' && section ? 'overview' : code);
    if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  byId('title').textContent = section ? sections[section] : board.label;
  byId('board-context').textContent = section ? 'Kundenabrechnung · ' + primarySource[section] : 'Freigegebene Ergebnisse';
  const container = byId('board');
  const kaNotices = () => [...(Object.values(current?.kpi?.cubeBlocks??{}).some(index=>index?.format==='ka-plan-segments-1'||index?.format==='ka-snapshot-segments-1') ?
    [element('p','Diese Kundenabrechnung ist noch unvollständig. Einzelne Fachkennzahlen, Vergleiche und Beziehungen stehen noch nicht zur Verfügung.','notice')] : []),
    ...Object.entries(current?.kaStatus ?? {}).map(([source,state]) =>
    element('p',source + (state === 'stale' ?
      ' · Letzter geprüfter Quellstand. Die neuere Berechnung oder Freigabe ist fehlgeschlagen.' :
      ' · Kein geprüfter Quellstand verfügbar. Die Berechnung oder Freigabe ist fehlgeschlagen.'),'notice'))];
  if(code==='wechsel'||code.startsWith('lw-')){ byId('ka-navigation').hidden=true;byId('category-filter').hidden=true;byId('ka-calendar-filters').hidden=true;if (renderLw(current?.kpi?.lw, code, container, reader && current?.slicedLw ? { reader, sources: current.slicedLw } : undefined)) {
    for (const [source, state] of Object.entries(current?.lwStatus ?? {})) {
      if (code !== 'wechsel' && code !== 'lw-' + source.slice(-3)) continue;
      container.prepend(element('p', source + (state === 'stale' ?
        ' · Letzter geprüfter Quellstand. Die neuere Berechnung oder Freigabe ist fehlgeschlagen.' :
        ' · Die Berechnung oder Freigabe ist fehlgeschlagen. Kein gültiger Quellstand verfügbar.'), 'notice'));
    }
    return;
  } }
  const cubes=current?.kpi?.cubeBlocks;
  const wanted=(section?primarySource[section]:'') as KaKind;
  if(cubes?.[wanted]?.format==='ka-plan-segments-1' && reader && current){container.replaceChildren(...kaNotices(),renderPlanBlocks(reader,cubes[wanted]!,current));return;}
  if(cubes?.[wanted]?.format==='ka-snapshot-segments-1' && reader && current){container.replaceChildren(...kaNotices(),renderSnapshotBlocks(reader,cubes[wanted]!,current));return;}
  const streamedInvoice = wanted === 'KA_001' && Boolean(current?.kpi?.periodBlocks && cubes?.KA_001);
  if(current?.kpi?.cube&&cubes){
    for(const kind of Object.keys(cubes) as KaKind[])if(kind!==wanted)delete current.kpi.cube.sources[kind];
    const index=cubes[wanted],key=current.id+'/'+wanted;
    if(index&&!streamedInvoice&&!current.kpi.cube.sources[wanted]&&reader&&!cubeUnavailable.has(key)){
      container.replaceChildren(element('p','Geprüfte KA-Ergebnisblöcke für diese Ansicht laden …','card'));
      if(cubeLoading!==key){const selected=current,folder=reader;cubeLoading=key;cubeQueue=cubeQueue.catch(()=>{}).then(async()=>{try{if(current?.id!==selected.id)return;const source=await hydrateCube(folder,index);if(current?.id===selected.id){for(const kind of Object.keys(cubes) as KaKind[])delete current.kpi!.cube!.sources[kind];current.kpi!.cube!.sources[wanted]=source;}}catch(error){cubeUnavailable.add(key);status(userError(error),true);}finally{if(cubeLoading===key)cubeLoading=undefined;render();}});}return;
    }
    if(index&&cubeUnavailable.has(key))container.replaceChildren(element('p','KA-Details konnten nicht innerhalb des geprüften Arbeitsbudgets geladen werden. Die exakten KPI-Zeitreihen bleiben verfügbar.','notice'));
  }
  const stockView = section === 'backlog' || section === 'booking';
  byId('stock-grain-field').hidden = !stockView || !current;
  byId('stock-compare-field').hidden = true;
  byId('filters').hidden = !current || !board.widgets.length;
  byId('output-granularity').hidden = section !== 'output';
  byId('category-filter').hidden = !section || !current?.kpi || streamedInvoice;
  if (streamedInvoice) byId<HTMLSelectElement>('category-choice').value = '';
  byId('ka-calendar-filters').hidden = !section || !current?.kpi;
  if (!board.widgets.length) { container.replaceChildren(element('p', 'Dieses Fachboard ist für eine spätere Ausbaustufe vorgesehen.', 'card')); return; }
  if (!current) { container.replaceChildren(element('p', 'Nach dem Öffnen einer Freigabe erscheinen hier die geprüften Ergebnisse.', 'card')); return; }
  const periodFacet = byId<HTMLSelectElement>('category-choice').value;
  const periodKey = current.id + '/' + periodFacet;
  if (section === 'output' && current.kpi?.periodBlocks && periodsSelection !== periodKey && reader && !periodsUnavailable.has(periodKey)) {
    container.replaceChildren(element('p','Geprüfte Periodenblöcke werden gelesen …','card'));
    if (periodsLoading !== periodKey) {
      const selected = current, folder = reader;
      periodsLoading = periodKey;
      void (async () => {
        try {
          const periods = new Map<string, Map<string, Record<string,number|null>>>();
          let fields = 0;
          const [dimension,code] = periodFacet.split('/');
          const selectedPrefix = periodFacet ? 'm_' + dimension + '_' + code + '_' : '';
          for await (const group of readPeriodGroups(folder,selected.kpi!.periodBlocks!)) {
            if (group.prefix !== '' && group.prefix !== selectedPrefix) continue;
            let dates = periods.get(group.period);
            if (!dates) { dates = new Map(); periods.set(group.period,dates); }
            let values = dates.get(group.date);
            if (!values) {
              const end = periodEnd(group.period as OutputPeriod,group.date);
              const cutoff = selected.kpi!.series.invoiceStats?.at(-1)?.date;
              values = { windowEnd: Number((cutoff && cutoff < end ? cutoff : end).replaceAll('-','')) };
              dates.set(group.date,values);
            }
            for (const [field,amount] of Object.entries(group.values)) {
              const name = group.prefix + field;
              if (!Object.hasOwn(values,name) && ++fields > 200000) throw new Error('Die Periodenauswahl überschreitet das begrenzte Anzeigebudget.');
              if (Object.hasOwn(values,name)) throw new Error('Eine Periodengruppe ist doppelt vorhanden.');
              values[name] = amount;
            }
          }
          if (current?.id === selected.id && byId<HTMLSelectElement>('category-choice').value === periodFacet) {
            for (const [period,dates] of periods) {
              selected.kpi!.series[period as 'outputWeek'|'outputMonth'|'outputYear'] = [...dates].sort(([a],[b])=>a.localeCompare(b)).map(([date,values])=>({date,values}));
            }
            periodsSelection = periodKey;
          }
        } catch (error) { periodsUnavailable.add(periodKey); status(userError(error),true); }
        finally { if (periodsLoading === periodKey) periodsLoading = undefined; render(); }
      })();
    }
    return;
  }
  if (underKa && !requested.startsWith('registry-') && !(current.kpi?.cubeBlocks&&(section==='overview'||streamedInvoice||cubeUnavailable.has(current.id+'/'+wanted))) && current.kpi?.cube && renderCube(current, code || 'overview', container)) { container.prepend(...kaNotices()); return; }
  calendarChoices(current);
  const manualStart = from.value(), manualEnd = to.value();
  if (manualStart === null || manualEnd === null || manualStart && manualEnd && manualStart > manualEnd) {
    byId('filter-note').textContent = 'Geben Sie einen gültigen Zeitraum im Format TT.MM.JJJJ ein.';
    container.replaceChildren(element('p', 'Die Ansicht wartet auf einen gültigen Zeitraum.', 'card'));
    return;
  }
  const [year, selectedMonth, selectedWeek] = section ? calendar.map(control => control.value) : ['', '', ''];
  const range = calendarRange(manualStart, manualEnd, year, selectedMonth, selectedWeek);
  if (!range || range.start && range.end && range.start > range.end) {
    byId('filter-note').textContent = 'Die gewählten Zeitfilter haben keinen gemeinsamen Zeitraum.';
    container.replaceChildren();
    return;
  }
  const reportCutoff = section === 'output' ? current.kpi?.series.invoiceStats?.at(-1)?.date : undefined;
  const outputYear = reportCutoff && !range.start && !range.end && current.kpi?.series.outputYear?.length ?
    current.kpi.series.outputYear.at(-1)?.date : undefined;
  const start = outputYear ?? range.start;
  const end = reportCutoff && (!range.end || range.end > reportCutoff) ? reportCutoff : range.end;
  const strictStart = Boolean(year || selectedMonth || selectedWeek);
  if (current.kpi && section) {
    byId('filter-note').textContent = (reportCutoff ? 'Rechnungsdatum bis ' + date(reportCutoff) + '. ' +
      (outputYear ? 'Standardansicht für ' + outputYear.slice(0, 4) + '. ' : '') +
      (reportCutoff.slice(5) === '12-31' ? 'Die Jahressummen zeigen den beobachteten Umfang. ' :
        'Das jüngste Berichtsjahr ist nur bis zum Stichtag berücksichtigt. ') : '') + 'Zeitrollen je Kennzahl stehen unter „Werte und Berechnung“. ' + (strictStart ?
      'Bestandskacheln zeigen den letzten Stand im gewählten Zeitraum. ' : 'Bestandskacheln zeigen den letzten Stand bis zum Enddatum. ') +
      'Der Gruppenfilter verwendet freigegebene Einzelaggregate. Fehlende Unterstützung steht an der jeweiligen Kennzahl.';
    const sources = current.weekly?.sources;
    const sourceKinds = (section === 'overview' ? types : [primarySource[section]]) as readonly Kind[];
    const relevant = sourceKinds.map(kind => {
      const known = sources?.[kind] ?? current!.rows.findLast(row => (row.totals as Partial<Record<typeof kind,number|null>>)[kind] !== null)?.date;
      const snapshot = kind === 'KA_003' || kind === 'KA_006';
      const day = snapshot && end ? current!.rows.findLast(row => (row.totals as Partial<Record<typeof kind,number|null>>)[kind] !== null && row.date <= end)?.date : known;
      const coverage = current!.weekly && current!.weekly.rule !== 1 ? current!.weekly.coverage[kind] : undefined;
      const label = kind + ' · ' + (day ? date(day) : known ? 'Kein Stand bis zur Auswahl' : 'Keine Quelle verfügbar');
      return { label: label + (day && coverage ? ' · Historie ab ' + date(coverage.first) + ' (' + number(coverage.count) + (coverage.count === 1 ? ' Stand)' : ' Stände)') : '') +
        (day && current!.weekly && day < current!.weekly.cutoff ? ' · älter als letzter Quelltag der Freigabe' : ''), day };
    });
    byId('board-context').textContent = 'Kundenabrechnung · ' + relevant.map(item => item.label).join(' | ');
    if (relevant.every(item => !item.day)) {
      container.replaceChildren(element('p', 'Keine für diese Ansicht verfügbare Quelle im gewählten Stand.', 'card'));
      return;
    }
    const report = current.kpi;
    if (section === 'output' && report.series.invoiceStats?.at(-1)?.values.baseFiles === 0) {
      byId('filter-note').textContent += ' Kein BASE im Rechnungsbestand. Die Jahresabdeckung ist offen.';
    }
    const grain = byId<HTMLSelectElement>('stock-grain').value;
    let plotReport = report;
    if (stockView && grain === 'week') {
      const days = report.series[section] ?? [];
      const weeks = (report.series[section === 'backlog' ? 'backlogWeekly' : 'bookingWeekly'] ?? days)
        .filter(point => !end || point.date <= end);
      const interim = days.findLast(point => !end || point.date <= end);
      const showed = weeks.at(-1);
      const appendInterim = Boolean(interim && interim !== showed && interim.date !== showed?.date &&
        (!showed || week(interim.date) > week(showed.date)));
      const snapshot = appendInterim ? [...weeks, {
        date: interim!.date, values: { ...interim!.values, incoming: null, outgoing: null, retained: null, interval: null },
      }] : weeks;
      plotReport = { ...report, series: { ...report.series, [section]: snapshot,
        bookingLinks: report.series.bookingLinksWeekly ?? report.series.bookingLinks } };
      byId('filter-note').textContent += ' Wochenansicht zeigt den letzten erfassten Stand je Woche. Bewegungen vergleichen diese Wochenstände.';
      if (appendInterim) byId('filter-note').textContent += ' Die letzte angezeigte Woche enthält einen Zwischenstand. Wochenbewegungen stehen dort noch aus.';
    }
    const custom = current.design?.boards[section];
    const advancedOutput = section === 'output' && Boolean(report.series.outputYear?.length);
    const items = custom ?? (advancedOutput ? outputLayout : defaultWidgets(section));
    const bucket = (byId<HTMLSelectElement>('output-cadence').value || (advancedOutput ? 'week' : '')) as Granularity;
    const chosen = byId<HTMLSelectElement>('category-choice').value;
    const [dimension, key] = chosen.split('/');
    const facet: Facet | undefined = chosen ? { dimension: dimension as Dimension, code: key } : undefined;
    const exportAllowed = !current.pilot;
    const projection = section === 'backlog' ? projections(current.frozen ?? [], report, start, end, Boolean(facet)) : undefined;
    const jump = section === 'forecast' ? element('a', 'Zur Bestandsprognose', 'button-link') : undefined;
    if (jump) {
      jump.href = '#backlog';
      jump.addEventListener('click', () => { openProjection = true; });
    }
    const comparison = observedComparison(report, section, start, end, strictStart, facet);
    const grid = renderGrid(items, plotReport, start, end, bucket, facet, exportAllowed, strictStart, chooseChartPeriod);
    const supplement = {
      overview: ['KA-Q-JOIN'], output: advancedOutput ? [] : ['KA-Q-CREATED', 'KA-Q-LAG', 'KA-Q-BOOKED'], backlog: ['KA-Q-BACKLOG-CONTRACTS', 'KA-Q-BACKLOG-OVERDUE', 'KA-Q-BACKLOG-LOCKED', 'KA-Q-BACKLOG-QUALITY',
        'KA-Q-BACKLOG-ERROR-MOVES', 'KA-Q-ORDER-LINKS', 'KA-Q-ALTER'],
      forecast: ['KA-Q-FORECAST-TOTAL', 'KA-Q-FORECAST-TREND', 'KA-Q-FORECAST-TERMS', 'KA-Q-LAG'], booking: ['KA-Q-BOOKING-CONTRACTS', 'KA-Q-BOOKING-STATUS-MOVES', 'KA-Q-BOOKING-ERROR-MOVES', 'KA-Q-ORDER-LINKS', 'KA-Q-BOOKED'],
    };
    const relationships = element('div', '', 'bi-context' +
      (section === 'backlog' || section === 'booking' || section === 'forecast' ? ' snapshot-context' : ''));
    relationships.append(...supplement[section].filter(id => !items.some(item => item.widgetId === id)).map(id => renderWidget(id, plotReport, start, end, undefined, facet, exportAllowed, strictStart, chooseChartPeriod)));
    const additional = section === 'backlog' ? [
      { title: 'Gesellschaften, Vertragsversionen und Rechnungsarten', ids: ['KA-Q-BACKLOG-COMPANY', 'KA-Q-BACKLOG-VERSION', 'KA-Q-BACKLOG-INVOICE'] },
      { title: 'Planmonate und Planvergleich', ids: ['KA-Q-BACKLOG-PLAN-PERIODS'] },
      { title: 'Vergleichbare Wochen und beobachtete Abgänge', ids: ['KA-Q-FORECAST-RISK', 'KA-W075'] },
    ] : section === 'booking' ? [
      { title: 'Gesellschaften, Vertragsversionen und Rechnungsarten', ids: ['KA-Q-BOOKING-COMPANY', 'KA-Q-BOOKING-VERSION', 'KA-Q-BOOKING-INVOICE'] },
    ] : section === 'forecast' ? [
      { title: 'Sparte, Vertragsversion und Ableseart', ids: ['KA-Q-FORECAST-SECTOR', 'KA-Q-FORECAST-VERSION', 'KA-Q-FORECAST-METER'] },
    ] : advancedOutput ? outputDetails : [];
    const secondary = additional.map(section => {
      const detail = element('details', '', 'card output-detail');
      detail.append(element('summary', section.title));
      detail.addEventListener('toggle', () => {
        if (!detail.open || detail.querySelector('.kpi-card')) return;
        const stack = element('div', '', 'output-detail-stack');
        stack.append(...section.ids.filter(id => !items.some(item => item.widgetId === id))
          .map(id => renderWidget(id, report, start, end, undefined, facet, exportAllowed, strictStart, chooseChartPeriod)));
        detail.append(stack);
      });
      return detail;
    });
    const extras = standardLayouts[section].filter(item => !items.some(existing => existing.widgetId === item.widgetId))
      .map((item, index) => ({ ...item, x: (index % 2) * 6, y: Math.floor(index / 2) * 4, w: 6, h: 4 }));
    const more = element('details', '', 'card bi-more');
    more.append(element('summary', 'Weitere Kennzahlen (' + extras.length + ')'));
    more.addEventListener('toggle', () => {
      if (more.open && !more.querySelector('.kpi-grid')) more.append(renderGrid(extras, plotReport, start, end, bucket, facet, exportAllowed, strictStart, chooseChartPeriod));
    });
    container.replaceChildren(...kaNotices(), ...(section==='output' && reader && report.cubeBlocks?.KA_001 ? [renderInvoiceBlocks(reader,report.cubeBlocks.KA_001,current,start,end)] : []), ...(comparison ? [comparison] : []), ...(jump ? [jump] : []), grid, ...(projection ? [projection] : []), ...(relationships.childElementCount ? [relationships] : []), ...secondary, ...(extras.length ? [more] : []));
    if (projection && openProjection) {
      openProjection = false;
      projection.tabIndex = -1;
      projection.focus();
      projection.scrollIntoView();
    }
    return;
  }
  if (board.id === 'main' && current.weekly) {
    byId('filters').hidden = true;
    const card = element('section', '', 'card');
    const link = element('a', 'Kundenabrechnung öffnen', 'button-link');
    link.href = '#ka';
    card.append(element('h2', 'Verfügbare Fachboards'), element('p', 'Kundenabrechnung · Geprüfte Daten bis ' +
      date(current.weekly.cutoff)), link);
    container.replaceChildren(card);
    return;
  }
  const visible = current.rows.filter(row => (!start || row.date >= start) && (!end || row.date <= end));
  byId('filter-note').textContent = start || end ? 'Zeitraum ' + (start ? date(start) : 'ab Beginn') + ' bis ' + (end ? date(end) : 'zuletzt') :
    'Alle freigegebenen Ausführungsdaten.';
  if (!visible.length) { container.replaceChildren(element('p', 'Für diesen Zeitraum liegen keine erfassten Stände vor.', 'card')); return; }
  const grid = element('div', '', 'grid columns-12');
  for (const widget of board.widgets) {
    const span = widget === 'overview' ? current.layout === 'wide' ? 'span-12' : 'span-8' :
      widget === 'preview' ? 'span-12' : current.layout === 'wide' ? 'span-12' : 'span-4';
    const card = element('section', '', 'card widget ' + span);
    card.dataset.widget = widget;
    card.append(element('h2', widgets[widget]));
    if (widget === 'overview') overview(card, visible);
    if (widget === 'quality') quality(card, visible);
    if (widget === 'preview') preview(card, visible, current.month);
    grid.append(card);
  }
  container.replaceChildren(tiles(visible.at(-1)!), grid);
}

function show(release: Release) {
  if (current?.id !== release.id) resetCubeState();resetLwState();
  if (!location.hash || location.hash === '#main') location.hash = '#ka';
  current = release;cubeUnavailable.clear();cubeLoading=undefined;
  calendarChoices(release);
  const releases = new Set(Object.values(release.kpi?.series ?? {}).flatMap(points => points.flatMap(point =>
    Object.keys(point.values).filter(field => field.startsWith('m_')).map(field => field.split('_').slice(1, 3).join('/')))));
  options(byId<HTMLSelectElement>('category-choice'), [['', 'Alle freigegebenen Ergebnisse'],
    ...Object.entries(targets).flatMap(([dimension, codes]) => Object.entries(codes)
      .filter(([code]) => releases.has(dimension + '/' + code)).map(([code, label]): [string, string] =>
        [dimension + '/' + code, dimensionLabels[dimension as Dimension] + ' · ' + label]))]);
  byId('new-release').textContent = '';
  byId('view-profile').textContent = profileLabel(release.pilot ? 'pilot' : 'synthetic');
  const nav = byId('ka-nav');
  nav.replaceChildren();
  if (release.kpi) for (const [id, label] of Object.entries(sections)) {
    const link = element('a', label);
    link.href = '#' + id;
    nav.append(link);
  }
  if (release.kpi?.cube) { const projection = element('a', 'Bestandsprognose'); projection.href = '#projection'; nav.append(projection); }
  const legacy = element('a', 'Technische Übersicht');
  legacy.href = '#ka-basis';
  nav.append(legacy);
  byId('active').textContent = 'Geöffnet: Version ' + release.generation + ' · Daten bis ' + date(release.rows.at(-1)!.date) +
    ' · Freigegeben ' + time(release.at) + (release.design ? ' · Layout ' + release.design.revision : '') + (release.rollbackOf ? ' · Rückfall auf einen früheren Stand' : '');
  byId('view-sources').textContent = release.weekly ? types.map(kind => {
    const day = release.weekly?.sources[kind];
    return kind + ' · ' + (day ? date(day) : 'Keine Quelle verfügbar');
  }).join('  |  ') : '';
  render();
}

function fill(result: Awaited<ReturnType<typeof releaseIndex>>) {
  options(select, result.versions.map(release => [release.id, 'Version ' + release.generation]), current?.id ?? '');
}
function notices(scan: Awaited<ReturnType<typeof releaseIndex>>) {
  return (scan.quarantined ? ' Geprüfte fehlerhafte Marker wurden übersprungen.' : '') + (scan.incomplete ? ' Eine unterbrochene Freigabe wurde übersprungen.' : '') + (scan.rejected ? ' Beschädigte Versionen wurden übersprungen.' : '') +
    (scan.conflict ? ' Die Versionsnummern sind widersprüchlich.' : '');
}
function bind(id: string, operation: () => Promise<string>, event = 'click') {
  byId(id).addEventListener(event, async () => {
    if (busy) return;
    busy = true;
    const controls = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('button,input,select')];
    controls.forEach(control => { control.disabled = true; });
    status('Freigaben werden geprüft …');
    try { status(await operation()); }
    catch (error) { status(userError(error) + (current ? ' Die geöffnete Version bleibt sichtbar.' : ''), true); }
    finally {
      controls.forEach(control => { control.disabled = false; });
      byId<HTMLButtonElement>('refresh').disabled = !reader;
      select.disabled = !reader || !select.options.length;
      byId<HTMLButtonElement>('switch').disabled = select.disabled;
      busy = false;
    }
  });
}
async function connectResults(directory: Directory) {
  if (!folderHandle || !await folderHandle.isSameEntry(directory)) clearReader();
  const folder = asReader(directory, 64 * 1024 * 1024);
  // Probe only the exact role marker first. A wrong/private folder must never
  // be enumerated merely to discover its role.
  let role: string;
  try { role = await folder.read(roleFile); }
  catch { return fail('Der Ergebnis-Rollenmarker ist nicht lesbar. Wählen Sie den freigegebenen Ergebnisordner; private Ordner werden nicht gelesen.'); }
  if (role !== roleText('results')) return fail('Wählen Sie den freigegebenen Ergebnisordner. Der private Datenordner darf nicht geöffnet werden.');
  const scope = await readScope(folder);
  const scan = await releaseIndex(folder, current ? undefined : 'latest');
  if (scan.versions.some(version => Boolean(version.pilot) !== Boolean(scope))) return fail('Der Ergebnisordner enthält Freigaben eines anderen Betriebsprofils.');
  if (current && Boolean(current.pilot) !== Boolean(scope)) { current = undefined; byId('active').textContent = 'Noch keine Freigabe geöffnet.'; }
  reader = folder;
  readerPilot = Boolean(scope);
  folderHandle = directory;
  if (!current && !scan.conflict && scan.selected) show(scan.selected);
  fill(scan);
  return (scan.versions.length ? 'Freigaben geprüft.' : 'Noch keine gültige KA-Freigabe gefunden.') + notices(scan);
}
function clearReader() {
 current = undefined; reader = undefined; folderHandle = undefined; resetCubeState();resetLwState(); select.replaceChildren();
 byId('active').textContent = 'Noch keine Freigabe geöffnet.'; byId('view-sources').textContent = ''; byId('new-release').textContent = ''; render();
}
bind('dashboard-root-read', async () => {
 const root = await directoryPicker('read');
 clearReader();
 let results: Directory;
 try { results = await root.getDirectoryHandle('04_RELEASE') as Directory; }
 catch { return fail('Im gewählten Stammordner ist 04_RELEASE nicht lesbar. Wählen Sie den richtigen Stammordner oder nutzen Sie den direkten Ergebnisordner im Ausnahmebereich. Private Ordner werden nicht gelesen.'); }
 return connectResults(results);
});
bind('folder', async () => connectResults(await directoryPicker('read')));
bind('remember-view', async () => {
  if (!folderHandle || !byId<HTMLInputElement>('remember-view-consent').checked) return fail('Öffnen Sie einen Ergebnisordner und bestätigen Sie die erlaubte Browser-Freigabe.');
  await rememberFolders('viewer', { results: folderHandle });
  return 'Ergebnisordner für das nächste Öffnen hinterlegt.';
});
bind('forget-view', async () => { await rememberFolders('viewer', null); return 'Gespeicherter Browserzugriff entfernt.'; });
bind('refresh', async () => {
  const scan = await releaseIndex(reader!);
  fill(scan);
  const newest = scan.versions[0];
  return (newest && newest.id !== current?.id && !scan.conflict ?
    'Versionsliste aktualisiert. Neue Freigabe verfügbar. Wählen Sie Version ' + newest.generation + ', wenn Sie wechseln möchten.' :
    'Versionsliste aktualisiert. Die geöffnete Version bleibt sichtbar.') + notices(scan);
});
bind('switch', async () => {
  const id = select.value;
  const scan = await releaseIndex(reader!, { id });
  const chosen = scan.selected;
  fill(scan);
  if (!chosen || scan.conflict || Boolean(chosen.pilot) !== readerPilot) return fail('Die gewählte Version ist nicht eindeutig verfügbar.' + notices(scan));
  show(chosen);
  return 'Gewählte Version angezeigt.';
});
bind('package', async () => {
  const input = byId<HTMLInputElement>('package');
  const file = input.files?.[0];
  input.value = '';
  if (!file) return 'Keine Datei ausgewählt.';
  const released = await openPackage(await readText(file, 64 * 1024 * 1024));
  if (released.pilot) return fail('Pilot-Ergebnisse werden aus dem geschützten Ergebnisordner geöffnet.');
  show(released);
  return 'Geprüftes Ergebnispaket geöffnet.';
}, 'change');

async function restoreViewer() {
  try {
    const folders = await permittedFolders('viewer');
    if (!folders?.results || reader || busy) return;
    status(await connectResults(folders.results));
    byId<HTMLButtonElement>('refresh').disabled = false;
    select.disabled = !select.options.length;
    byId<HTMLButtonElement>('switch').disabled = select.disabled;
  } catch { /* The explicit picker remains available when the browser no longer grants access. */ }
}
window.addEventListener('focus', async () => {
  if (!reader || !current || busy || performance.now() - lastNotice < 3000) return;
  lastNotice = performance.now();
  try {
    const scan = await releaseIndex(reader);
    const newest = scan.versions[0];
    if (newest && !scan.conflict && newest.id !== current.id && Boolean(newest.pilot) === readerPilot) {
      fill(scan);
      byId('new-release').textContent = 'Version ' + newest.generation + ' verfügbar. Wechsel unter „Versionen und Paketdatei“.';
    }
  } catch { /* Keep the opened version. The refresh button offers a deliberate retry. */ }
});
calendar.forEach(control => control.addEventListener('change', render));
byId<HTMLSelectElement>('stock-compare').addEventListener('change', event => {
  comparisonDay = (event.currentTarget as HTMLSelectElement).value;
  render();
});
byId('category-choice').addEventListener('change', render);
byId('output-cadence').addEventListener('change', render);
void restoreViewer();
window.addEventListener('hashchange', render);
function renderDates() {
  const values = [byId<HTMLInputElement>('from').value, byId<HTMLInputElement>('to').value].join('/');
  if (values === renderedDates) return;
  renderedDates = values;
  render();
}
let renderedDates = '/';
for (const id of ['from', 'to']) {
  byId(id).addEventListener('input', renderDates);
  byId(id).addEventListener('change', renderDates);
}
byId('stock-grain').addEventListener('change', render);
byId('reset-filters').addEventListener('click', () => { from.set(''); to.set(''); comparisonDay = ''; calendar.forEach(control => { control.value = ''; }); byId<HTMLSelectElement>('category-choice').value = ''; renderedDates = '/reset'; renderDates(); });
render();
