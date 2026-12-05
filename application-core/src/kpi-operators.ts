// Shared, exact operators. Histogram weights represent counted entities, not rounded averages.
export const ratio=(n:number|null,d:number|null)=>n===null||d===null||d===0?null:n/d*100;
export const distinct=<T>(values:Iterable<T>)=>new Set(values).size;
export const sum=(values:Iterable<number>)=>{let n=0;for(const v of values)n+=v;return n;};
export function quantile(hist:readonly (readonly [number,number])[],p:number){
  const sorted=[...hist].sort((a,b)=>a[0]-b[0]),total=sum(sorted.map(x=>x[1]));if(!total)return null;
  const index=(total-1)*p,lo=Math.floor(index),hi=Math.ceil(index);let count=0,a:number|undefined,b:number|undefined;
  for(const [v,n] of sorted){if(a===undefined&&count+n>lo)a=v;if(count+n>hi){b=v;break;}count+=n;}
  return a!+(b!-a!)*(index-lo);
}
export const mean=(hist:readonly (readonly [number,number])[])=>{const d=sum(hist.map(x=>x[1]));return d?sum(hist.map(([v,n])=>v*n))/d:null;};
