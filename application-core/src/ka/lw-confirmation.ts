import { digest, fail, type FileWriter } from '../contracts';
import { seal, unseal } from './ledger';
import type { AcquisitionScope } from './lw-acquisition';
import type { lwBaseRegistry } from './lw-base';

export const confirmationPattern=/^ka-lw-confirmation-[a-f0-9]{64}\.json$/;

// Private evidence for one explicit query. Never reapply it as consent on a later query.
export async function confirmLwQuery(folder:FileWriter,scope:AcquisitionScope,rule:string,
 entries:Awaited<ReturnType<typeof lwBaseRegistry>>['entries'],source:'LW_002'|'LW_007'){
 const {knowledge='',from='',to='',sector='',company='',companyCode='',tariff=''}=scope;
 const selection={knowledge,from,to,sector,company,companyCode,tariff};
 const checked=source==='LW_002'?scope.snapshotPair:
  [...new Set(scope.infoPairs?.toUpperCase().split(','))].sort().join(',');
 if(!checked)return fail('Bestätigung fehlt.');
 const deliveries=entries.map(e=>e.manifest)
  .filter(m=>m.source===source&&(source!=='LW_002'||checked.split('/').includes(m.asOf)))
  .map(m=>({day:m.asOf,hash:m.sourceHash,reference:m.referenceVersion,revision:m.sourceRevision}))
  .sort((a,b)=>a.day.localeCompare(b.day)||a.hash.localeCompare(b.hash));
 if(!deliveries.length||source==='LW_002'&&deliveries.length!==2)return fail('Lieferbezug der Bestätigung fehlt.');
 const record={schema:'ewd-lw-confirmation-1',source,checked,selection,rule,deliveries};
 const text=await seal(record),name='ka-lw-confirmation-'+await digest(text)+'.json';
 if(!(await folder.names()).includes(name))await folder.create(name,text);
 const persisted=await folder.read(name);
 if(persisted!==text)fail('LW-Bestätigung konnte nicht verifiziert werden.');
 await unseal(persisted);
 return name;
}
