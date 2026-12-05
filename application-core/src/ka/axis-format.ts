import { number } from '../locale';
export function axisScale(values: (number|null)[], unit: string, ticks=5) {
 const finite=values.filter((v):v is number=>v!==null&&Number.isFinite(v)),max=Math.max(0,...finite.map(Math.abs)),money=unit==='EUR';
 const magnitude=money?max/100:max,scale=magnitude>=1e9?1e9:magnitude>=1e6?1e6:magnitude>=1e3?1e3:1;
 const prefix=scale===1e9?'Mrd. ':scale===1e6?'Mio. ':scale===1e3?'Tsd. ':'';
 const divisor=scale*(money?100:1),range=Math.max(max,1)/divisor,step=range/Math.max(2,ticks);
 const digits=Math.min(8,Math.max(0,-Math.floor(Math.log10(step))));
 return {name:prefix+(money?'€':unit||'Anzahl'),formatter:(value:number)=>new Intl.NumberFormat('de-DE',{maximumFractionDigits:digits}).format(value/divisor),divisor};
}
