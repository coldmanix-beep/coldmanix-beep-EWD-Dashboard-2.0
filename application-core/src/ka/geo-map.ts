import {element,options} from '../ui';
import {number,date} from '../locale';
import type {Point} from './geo';
import type {Layers,GeoResult} from './geo-results';
type Cell={point:Point;n:number};
const label=(p:Point)=>p.zip+' '+p.town;
export function geoMap(host:HTMLElement,layers:[string,Cell[]][]){
 if(!layers.length){host.append(element('p','Keine anzeigbaren Referenzpunkte.'));return;}
 const controls=element('div','','actions'),canvas=element('canvas'),status=element('p'),hits=element('div','','actions');
 const mode=element('select'),search=element('input'),source=element('select');
 mode.setAttribute('aria-label','Kartenmodus');source.setAttribute('aria-label','Kartenebene');
 options(mode,[['point','Punkte'],['cluster','Cluster'],['heat','Dichte']]);
 options(source,layers.map(([name],i)=>[String(i),name]));
 search.placeholder='PLZ oder Ort';search.type='search';search.setAttribute('aria-label','Kartensuche');
 controls.append(source,mode,search);
 const action=(title:string,fn:()=>void,parent=controls)=>{
  const button=element('button',title);button.type='button';button.onclick=fn;parent.append(button);
 };
 canvas.width=720;canvas.height=600;canvas.tabIndex=0;
 canvas.style.cssText='display:block;width:100%;max-width:720px;margin:auto;touch-action:none;cursor:grab';
 canvas.setAttribute('aria-label','Offline-Karte. Pfeiltasten zum Verschieben, Plus und Minus zum Zoomen.');
 status.setAttribute('aria-live','polite');
 host.append(controls,hits,canvas,status,element('p','WGS84 · Nord oben · Referenzpunkte, keine Adressen oder Flächen. Kreisgröße nach Betrag. Grün positiv, Rot negativ, Grau ausgeglichen. Dichte je Bildraster.','small'));
 const ctx=canvas.getContext('2d')!;
 let x=10.5,y=51.5,z=1;
 const cells=()=>layers[+source.value][1];
 let targets:{u:number;v:number;name:string}[]=[];
 function draw(){
  targets=[];ctx.fillStyle='#eef5f1';ctx.fillRect(0,0,720,600);
  const sx=40*z,sy=64*z;
  const px=(v:number)=>360+(v-x)*sx,py=(v:number)=>300-(v-y)*sy;
  ctx.fillStyle='#45685d';ctx.font='13px sans-serif';ctx.strokeStyle='#c9dbd2';
  for(let i=5;i<=16;i++){ctx.beginPath();ctx.moveTo(px(i),0);ctx.lineTo(px(i),600);ctx.stroke();ctx.fillText(i+'° O',px(i)+4,18);}
  for(let i=47;i<=56;i++){ctx.beginPath();ctx.moveTo(0,py(i));ctx.lineTo(720,py(i));ctx.stroke();ctx.fillText(i+'° N',4,Math.max(14,py(i)-4));}
  const groups=new Map<string,{u:number;v:number;n:number;size:number;name:string}>();
  const step=mode.value==='point'?0:mode.value==='cluster'?44:24;
  for(const {point:p,n} of cells()){
   const u=px(p.x),v=py(p.y);
   if(u<0||u>720||v<0||v>600)continue;
   const key=step?Math.floor(u/step)+'/'+Math.floor(v/step):u+'/'+v;
   const g=groups.get(key)??{u:0,v:0,n:0,size:0,name:label(p)};
   g.u+=u;g.v+=v;g.n+=n;g.size++;groups.set(key,g);
  }
  let max=1;for(const g of groups.values())max=Math.max(max,Math.abs(g.n));
  const occupied=Array.from(groups.values(),g=>[g.u/g.size-16,g.v/g.size-16,32,32]);
  for(const g of groups.values()){
   const u=g.u/g.size,v=g.v/g.size,t=Math.sqrt(Math.abs(g.n)/max);
   const name=(g.size===1?g.name:number(g.size)+' Orte')+' · '+number(g.n);
   targets.push({u,v,name});
   ctx.fillStyle=g.n<0?'#ab3436':g.n?'#006548':'#536663';
   if(mode.value==='heat'){
    ctx.globalAlpha=.18+.82*t;
    ctx.fillRect(Math.floor(u/step)*step,Math.floor(v/step)*step,step-1,step-1);ctx.globalAlpha=1;
   }else{
    ctx.beginPath();ctx.arc(u,v,4+12*t,0,2*Math.PI);ctx.fill();
    if(groups.size<25){
     const w=ctx.measureText(name).width+8;
     for(const [a,b] of [[u+18,v-10],[u-w-18,v-10],[u-w/2,v-40],[u-w/2,v+20]]){
      if(a<0||b<0||a+w>720||b+20>600||occupied.some(([x,y,width,height])=>a<x+width&&a+w>x&&b<y+height&&b+20>y))continue;
      occupied.push([a,b,w,20]);ctx.fillStyle='#ffffff';ctx.fillRect(a,b,w,20);
      ctx.fillStyle='#173e33';ctx.fillText(name,a+4,b+14);break;
     }
    }
   }
  }
  status.textContent=number(groups.size)+' sichtbare Positionen · Zoom '+number(z)+'×';
 }
 function find(){
  hits.replaceChildren();
  const s=search.value.trim().toLocaleLowerCase('de');
  if(!s)return;
  const places=cells().filter(c=>label(c.point).toLocaleLowerCase('de').includes(s));
  hits.append(element('span',number(places.length)+' Treffer · bis zu 20 angezeigt'));
  for(const {point:p,n} of places.slice(0,20))action(label(p)+' · '+number(n),()=>{x=p.x;y=p.y;z=16;draw();status.textContent=label(p)+' · '+number(n);},hits);
 }
 const zoom=(factor:number)=>{z=Math.min(128,Math.max(1,z*factor));draw();};
 const home=()=>{x=10.5;y=51.5;z=1;draw();};
 action('Vergrößern',()=>zoom(2));action('Verkleinern',()=>zoom(.5));action('Gesamtansicht',home);
 action('Karte zurücksetzen',()=>{search.value='';mode.selectedIndex=source.selectedIndex=0;find();home();});
 source.onchange=()=>{find();home();};mode.onchange=draw;search.oninput=find;
 canvas.onkeydown=e=>{
  if(e.key==='+'||e.key==='-')zoom(e.key==='+'?2:.5);
  else if(e.key==='Home')home();
  else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
   x+=Number(e.key==='ArrowRight')/z-Number(e.key==='ArrowLeft')/z;
   y+=Number(e.key==='ArrowUp')/z-Number(e.key==='ArrowDown')/z;draw();
  }else return;
  e.preventDefault();
 };
 let drag:number[]|undefined;
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,x,y];};
 canvas.onlostpointercapture=()=>{drag=undefined;};
 canvas.onpointermove=e=>{
  const scale=720/canvas.getBoundingClientRect().width;
  if(drag){x=drag[2]-(e.clientX-drag[0])*scale/(40*z);y=drag[3]+(e.clientY-drag[1])*scale/(64*z);draw();return;}
  const hit=targets.find(t=>Math.hypot(t.u-e.offsetX*scale,t.v-e.offsetY*scale)<18);
  canvas.title=hit?.name??'';if(hit)status.textContent=hit.name;
 };
 draw();
}
export function quality(host:HTMLElement,layers:Layers){
 for(const [title,layer] of [['LW005',layers.orders],['LW006 · M049 E02',layers.ends]] as const){
  const q=layer?.quality;
  host.append(element('p',title+' · M039 '+(q&&layer?.total?number(100*(q.exact+q.postal)/layer.total)+' % von '+number(layer.total)+' · exakt '+number(q.exact)+' · nur PLZ '+number(q.postal)+' · mehrdeutig '+number(q.ambiguous)+' · ohne Referenz '+number(q.missing)+' · ungültig oder leer '+number(q.invalid)+' · Konflikt '+number(q.conflict):'nicht verfügbar oder geschützt')));
 }
}
export function geoCard(host:HTMLElement,id:string,g:GeoResult|undefined,balance:boolean){
 if(!g){host.append(element('p','Keine freigegebene GEO-Referenz mit bestätigter Schutzregel.'));return;}
 host.append(element('p',g.slot+' · '+g.format+' · '+date(g.day)+' · Version '+number(g.revision)+' · '+g.credit+' · '+g.license+' · '+g.policy+' ab '+number(g.minimum)+' je Zelle. Geschützte und unklare Orte fehlen auf der Karte.','small'));
 if(id==='LW-W037'){quality(host,g);return;}
 if(id==='LW-W048'){
  const rows=g.orders?.cells.slice().sort((a,b)=>b.n-a.n).slice(0,10)??[];
  if(!rows.length)host.append(element('p','Keine ausweisbaren Orte.'));
  for(const {point,n} of rows){
   const bar=element('div');bar.style.cssText='background:#006548;height:.6rem;width:'+100*n/rows[0].n+'%';
   host.append(element('p',label(point)+' · '+number(n)),bar);
  }
  return;
 }
 const list:[string,Cell[]][]=[];
 if(id==='LW-W034'&&g.orders)list.push(['Neukundenaufträge',g.orders.cells]);
 if(id==='LW-W036'){
  if(g.starts)list.push(['Bestätigte Lieferbeginne',g.starts.cells]);
  if(g.ends)list.push(['M049 · E02-Abmeldeaufträge',g.ends.cells]);
  if(balance&&g.orders&&g.ends){
   const ends=new Map(g.ends.cells.map(c=>[JSON.stringify(c.point),c.n]));
   list.push(['Auftragssaldo',g.orders.cells.flatMap(({point,n})=>{
    const b=ends.get(JSON.stringify(point));return b===undefined?[]:[{point,n:n-b}];
   })]);
  }
  host.append(element('p','Nur bestätigte Termine und Aufträge. Saldo nur für beidseitig freigegebene Orte bei gleicher Zeitbasis. Keine tatsächlichen Abgänge oder Bestände.'));
 }
 geoMap(host,list);
}
