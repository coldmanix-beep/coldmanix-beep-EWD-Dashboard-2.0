import { lwBoards, lwKpis, lwWidgets } from './lw/registry';
import { businessKpis, referenceKpis } from './ka/kpi-catalog';
import { fail } from './contracts';
import { definitionFor, type Definition } from './ka/definitions';
// Existing KA IDs and calculation definitions remain unchanged. Actual bindings
// in the modern views are registered separately from their responsive layout.
export const kpiRegistry={...referenceKpis,...businessKpis,...Object.fromEntries(lwKpis.map(k=>[k.id,k]))};
export const boardRegistry=[...['overview','output','booking','backlog','forecast','projection'].map(id=>({id,family:'KA',revision:1})),...lwBoards.map(b=>({...b,family:'LW',revision:1}))];
export type RenderedWidget={id:string;board:string;family:'KA'|'LW';label:string;binding:string;source:string;definition:Definition;minWidth:number;span:number;revision:1};
export const renderedWidgetRegistry=new Map<string,RenderedWidget>();
export function registerRenderedWidget(node:HTMLElement,board:string,family:'KA'|'LW',label:string,source:string,binding:string,definition?:Definition){
 const slug=label.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 const id=family+'-VIEW-'+board+'-'+slug;
 const value:RenderedWidget={id,board,family,label,binding,source,definition:definition??definitionFor(label,source),minWidth:240,span:6,revision:1};
 renderedWidgetRegistry.set(id,value);node.dataset.widget=id;node.dataset.binding=binding;node.dataset.source=source;
 return value;
}
export type LayoutBinding={widget:string;kpi:string;span:number;minWidth:number};
export type Layout={schema:'ewd-registered-layout-1';board:string;revision:number;widgets:LayoutBinding[]};
export const registeredLwLayouts:Layout[]=lwBoards.filter(b=>b.source).map(b=>({schema:'ewd-registered-layout-1',board:b.id,revision:1,widgets:lwWidgets.filter(w=>w.board===b.id).map(w=>({widget:w.id,kpi:w.kpi,span:w.span,minWidth:w.minWidth}))}));
export function checkedLayout(layout:Layout){
 if(layout.schema!=='ewd-registered-layout-1'||!boardRegistry.some(b=>b.id===layout.board)||!Number.isSafeInteger(layout.revision)||layout.revision<1||new Set(layout.widgets.map(w=>w.widget)).size!==layout.widgets.length)fail('Ungültiger registrierter Layoutvertrag.');
 for(const w of layout.widgets){const registered=lwWidgets.find(r=>r.id===w.widget);if(!registered||registered.kpi!==w.kpi||registered.board!==layout.board||!Number.isSafeInteger(w.span)||w.span<1||w.span>12||w.minWidth<registered.minWidth)fail('Widget und Layout sind nicht kompatibel.');}return layout;
}
