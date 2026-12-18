/** Versioned private LW administration. No arbitrary code and no changes to KA settings. */
import { fail, isRecord, hasKeys, newId, type FileWriter } from '../contracts';
import { lwProfiles } from '../export-contract';
import { readRef, refPattern } from './ref001';
import { seal, unseal } from './ledger';
import { lwWidgetReservations } from './lw-kpi-catalog';
export const lwSettingsPattern=/^ka-lw-settings-\d{13}-[a-f0-9]{32}\.json$/;
export const lwBoards=['management','clarification','process','acquisition','cancellation','staffing','geo'] as const;
export type LwPlacement={instanceId:string;widgetId:string;x:number;y:number;w:number;h:number;renderer:'number'|'table'|'bar'|'line'};
export type LwStatusRule={source:string;field:string;id:string;reference:string;class:'operative'|'technical'|'unclassified';priority:'A'|'B'|'C'|'';queue:string;errorClass:string};
export type LwAliasRule={source:string;field:string;raw:string;dimension:'product'|'generation'|'company'|'partner'|'role';code:string;label:string};
export type LwSettings={status:LwStatusRule[];aliases:LwAliasRule[];boards:Partial<Record<typeof lwBoards[number],LwPlacement[]>>};
export const emptyLwSettings=():LwSettings=>({status:[],aliases:[],boards:{}});
const text=(v:unknown,max=128,empty=false):v is string=>typeof v==='string'&&v.length<=max&&(empty||v.trim().length>0)&&v===v.trim()&&!/[\x00-\x1f<>]/.test(v);
const product=['TARIF','TARIF_LT_AUFTRAG','VERTRAGSVERSION'];
const company=['LIEFERANTCODENR','LIEFERANT','ABSENDER_ID','EMPFAENGER_ID'];
const partner=['LIEFERANTCODENR','VNBCODENR','ALTLIEFCODE','ABSENDER_ID','EMPFAENGER_ID','SENDER','EMPFAENGER'];
export function lwAliasFields(source:string,dimension:LwAliasRule['dimension']):string[]{const p=lwProfiles.find(p=>p.id===source);const allowed=dimension==='role'&&source==='LW_003'?['SENDER_ROLLE','EMPFAENGER_ROLLE']:dimension==='company'?company:dimension==='partner'?partner:dimension==='product'||dimension==='generation'?product:[];return p?allowed.filter(f=>p.revisions.some(r=>r.columns.includes(f))):[];}
export function checkedLwLayout(value:unknown):LwPlacement[]{if(!Array.isArray(value)||value.length>100)fail('Ungültige Anzahl LW-Widgets.');const result:LwPlacement[]=[];for(const x of value){if(!isRecord(x)||!hasKeys(x,['instanceId','widgetId','x','y','w','h','renderer'])||typeof x.instanceId!=='string'||!/^[a-zA-Z0-9_-]{1,64}$/.test(x.instanceId)||!lwWidgetReservations.some(w=>w.id===x.widgetId&&!w.disabled)||!['number','table','bar','line'].includes(String(x.renderer))||![x.x,x.y,x.w,x.h].every(Number.isSafeInteger)||Number(x.x)<0||Number(x.y)<0||Number(x.w)<2||Number(x.h)<2||Number(x.x)+Number(x.w)>12||Number(x.y)+Number(x.h)>200)fail('Ungültiges LW-Widget, Instanz oder Raster.');const p=x as LwPlacement;if(result.some(y=>y.instanceId===p.instanceId||y.x<p.x+p.w&&y.x+y.w>p.x&&y.y<p.y+p.h&&y.y+y.h>p.y))fail('Doppelte Instanz oder überlappendes LW-Layout.');result.push(p);}return result;}
export function checkedLwSettings(v:unknown):LwSettings{if(!isRecord(v)||!hasKeys(v,['status','aliases','boards'])||!Array.isArray(v.status)||!Array.isArray(v.aliases)||!isRecord(v.boards)||v.status.length>100000||v.aliases.length>100000)fail('Ungültiger LW-Regelentwurf.');const keys=new Set<string>();for(const r of v.status){const p=lwProfiles.find(p=>p.id===r?.source);if(!isRecord(r)||!hasKeys(r,['source','field','id','reference','class','priority','queue','errorClass'])||!p||typeof r.field!=='string'||!p.statusFields.includes(r.field)||typeof r.id!=='string'||!/^\d{1,64}$/.test(r.id)||typeof r.reference!=='string'||!refPattern.test(r.reference)||!['operative','technical','unclassified'].includes(String(r.class))||r.id==='11002361'&&r.class!=='technical'||!['A','B','C',''].includes(String(r.priority))||!text(r.queue,128,true)||!text(r.errorClass,128,true))fail('Ungültige Statusregel oder REF-Rollenbindung.');const k=JSON.stringify([r.source,r.field,r.id,r.reference]);if(keys.has(k))fail('Doppelte Statusregel.');keys.add(k);}
 keys.clear();for(const r of v.aliases){const p=lwProfiles.find(p=>p.id===r?.source);if(!isRecord(r)||!hasKeys(r,['source','field','raw','dimension','code','label'])||!p||typeof r.field!=='string'||!p.revisions.some(v=>v.columns.includes(r.field as string))||!['product','generation','company','partner','role'].includes(String(r.dimension))||!lwAliasFields(r.source as string,r.dimension as LwAliasRule['dimension']).includes(r.field)||r.dimension==='role'&&r.code!=='NB'&&r.code!=='LF'||!text(r.raw,512)||!text(r.code)||!text(r.label))fail('Ungültige exakte LW-Zuordnung.');const k=JSON.stringify([r.source,r.field,r.dimension,r.raw]);if(keys.has(k))fail('Widersprüchliche LW-Zuordnung.');keys.add(k);}
 for(const [board,items] of Object.entries(v.boards)){if(!lwBoards.includes(board as typeof lwBoards[number]))fail('Unbekanntes LW-Board.');checkedLwLayout(items);}return v as LwSettings;}
export function resolveLwClass(settings:LwSettings,source:string,field:string,id:string|null,reference:string|null,state:string){if(id==='11002361')return 'technical';if(!id||!reference||state!=='zugeordnet')return 'unclassified';return settings.status.find(r=>r.source===source&&r.field===field&&r.id===id&&r.reference===reference)?.class??'unclassified';}
export function resolveLwAlias(settings:LwSettings,source:string,field:string,dimension:LwAliasRule['dimension'],raw:string){return settings.aliases.find(r=>r.source===source&&r.field===field&&r.dimension===dimension&&r.raw===raw.trim())??null;}
/** Company selection is a confirmed target code, not an inferred identity from names.
 * Pre-index once per source. Ambiguous matches across roles cannot qualify a row. */
export function lwCompanyResolver(settings:LwSettings,source:string){
 const index=new Map<string,Map<string,string>>();
 for(const a of settings.aliases)if(a.source===source&&a.dimension==='company'){
  let field=index.get(a.field);if(!field){field=new Map();index.set(a.field,field);}field.set(a.raw,a.code);
 }
 return (at:(field:string)=>string|null):string|null=>{
  let code:string|null=null;
  for(const [field,values] of index){const raw=at(field);const matched=raw?values.get(raw):undefined;if(!matched)continue;if(code!==null&&code!==matched)return null;code=matched;}
  return code;
 };
}

type Event={schema:'ewd-lw-settings-1';previous:string;kind:'draft'|'approve'|'rollback';target:string;settings:LwSettings};
export async function readLwSettings(folder:FileWriter){const names=(await folder.names()).filter(n=>lwSettingsPattern.test(n)).sort(),events=new Map<string,Event>();let latest='',active='',draft='';for(const name of names){const v=await unseal(await folder.read(name));if(!isRecord(v)||!hasKeys(v,['schema','previous','kind','target','settings'])||v.schema!=='ewd-lw-settings-1'||v.previous!==latest||!['draft','approve','rollback'].includes(String(v.kind))||typeof v.target!=='string')fail('LW-Regelversionskette beschädigt.');const event=v as Event;checkedLwSettings(event.settings);if(event.kind==='draft'){if(event.target!=='')fail('LW-Entwurf enthält eine ungültige Referenz.');draft=name;}else{const t=events.get(event.target);if(!t||(event.kind==='approve'?(event.target!==draft||t.kind!=='draft'):t.kind==='draft')||JSON.stringify(t.settings)!==JSON.stringify(event.settings))fail('LW-Freigabe oder Rückfall stimmt nicht mit geprüftem Stand überein.');active=name;draft='';}events.set(name,event);latest=name;}const refs=new Map<string,Awaited<ReturnType<typeof readRef>>>();for(const event of events.values())for(const r of event.settings.status){let ref=refs.get(r.reference);if(!ref){ref=await readRef(folder,r.reference);refs.set(r.reference,ref);}if(!ref.index.has(r.id))fail('Status-ID fehlt in der gespeicherten REF-Version.');}return {names,latest,active,draft,events,settings:active?events.get(active)!.settings:emptyLwSettings()};}
export async function writeLwSettings(folder:FileWriter,expected:string,kind:Event['kind'],target:string,value?:unknown){const state=await readLwSettings(folder);if(state.latest!==expected)fail('LW-Regelstand geändert. Neu lesen.');const previous=state.events.get(target);let settings:LwSettings;if(kind==='draft'){if(target)fail('Entwurf darf keine Freigabereferenz haben.');settings=checkedLwSettings(value);}else{if(!previous||(kind==='approve'?(target!==state.draft||previous.kind!=='draft'):previous.kind==='draft'))fail('Nur geprüften Entwurf freigeben oder genehmigte Version zurückholen.');settings=previous.settings;}
 const refs=new Map<string,Awaited<ReturnType<typeof readRef>>>();for(const r of settings.status){let ref=refs.get(r.reference);if(!ref){ref=await readRef(folder,r.reference);refs.set(r.reference,ref);}if(!ref.index.has(r.id))fail('Status-ID fehlt in der gewählten REF-Version.');}
 if((await readLwSettings(folder)).latest!==expected)fail('LW-Regelstand während Prüfung geändert.');const name='ka-lw-settings-'+Math.max(Date.now(),Number(expected.slice(15,28)||0)+1)+'-'+newId()+'.json';const data=await seal({schema:'ewd-lw-settings-1',previous:expected,kind,target,settings});await folder.create(name,data);if(await folder.read(name)!==data)fail('LW-Regelversion nicht bestätigt.');return readLwSettings(folder);}


// Raw keys stay field-specific. Never equate two unmapped parties with the same caption.
export function lwAliasIndex(settings:LwSettings,source:string){
 const fields=new Map<string,Map<string,LwAliasRule>>();
 for(const rule of settings.aliases){
  if(rule.source!==source)continue;
  const key=rule.field+'/'+rule.dimension;
  const entries=fields.get(key)??new Map<string,LwAliasRule>();
  entries.set(rule.raw,rule);
  fields.set(key,entries);
 }
 return (field:string,dimension:LwAliasRule['dimension'],raw:string|null)=>
  raw?fields.get(field+'/'+dimension)?.get(raw):undefined;
}
