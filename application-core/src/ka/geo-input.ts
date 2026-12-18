import {fail} from '../contracts';
const limit=32*1024*1024;
const decoder=new TextDecoder('utf-8',{fatal:true});
export async function geoText(bytes:Uint8Array){
 if(!bytes.length||bytes.length>limit)fail('GEO-Datei leer oder größer als 32 MiB.');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const u=(i:number)=>v.getUint16(i,true),d=(i:number)=>v.getUint32(i,true);
 if(bytes.length<4||d(0)!==0x04034b50)return decoder.decode(bytes);
 const end=bytes.length-22;
 if(end<76||d(end)!==0x06054b50||u(end+20)||d(end+4)||u(end+8)!==1||u(end+10)!==1)
  fail('Genau eine reguläre ZIP-Datei ohne Kommentar erforderlich.');
 const c=d(end+16),start=30+u(26)+u(28),size=d(22),method=u(8);
 if(c+46>end||d(c)!==0x02014b50||c+d(end+12)!==end||c+46+u(c+28)+u(c+30)+u(c+32)!==end||
  d(c+42)||u(c+34)||u(6)&~0x806||u(6)!==u(c+8)||method!==u(c+10)||![0,8].includes(method)||
  d(c+16)!==d(14)||d(c+20)!==d(18)||size!==d(c+24)||!size||size>limit||start+d(18)!==c||
  (u(c+40)&0xf000)===0xa000)fail('ZIP-Struktur, Größe oder Verfahren unzulässig.');
 const name=decoder.decode(bytes.subarray(30,30+u(26)));
 if(!/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(txt|csv|jsonld|json|geojson)$/i.test(name)||name.includes('..')||
  name!==decoder.decode(bytes.subarray(c+46,c+46+u(c+28))))fail('ZIP-Pfad unzulässig.');
 let data=bytes.subarray(start,c);
 if(method===8){
  const stream=new Blob([data.slice()]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out=new Uint8Array(size);let offset=0;
  while(true){
   const {value,done}=await stream.read();if(done)break;
   if(offset+value.length>size){await stream.cancel();fail('ZIP-Limit überschritten.');}
   out.set(value,offset);offset+=value.length;
  }
  data=out.subarray(0,offset);
 }
 let crc=-1;
 for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
 if(data.length!==size||(~crc>>>0)!==d(14))fail('ZIP-Prüfsumme oder Länge falsch.');
 return decoder.decode(data);
}
