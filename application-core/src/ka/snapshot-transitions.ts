import { fail } from '../contracts';
import { week } from './analysis';
import { days, errorFields, type Measures, type SnapshotKind, type SnapshotPoint } from './snapshots';
import type { SnapshotMovementPosition } from './snapshot-entity-stream';

/** Fixed public aggregates of private entity histories. Raw texts and keys are never emitted. */
export function snapshotTransitions(kind:SnapshotKind, observed:readonly string[]) {
  const backlog=kind==='KA_003';
  const positionByDay=new Map(observed.map((date,index)=>[date,index]));
  const weeklyDates=[...new Map(observed.map(date=>[week(date),date])).values()];
  function makeSeries(dates:readonly string[]){
    const byPosition=new Map(dates.map((date,index)=>[positionByDay.get(date)!,index]));
    const points=dates.map((date,index):SnapshotPoint=>{
      const previous=dates[index-1],values:Measures={interval:previous?days(date,previous):null};
      const counters=(prefix:string,count:number,initial:number|null)=>{
        for(let i=0;i<count;i++)values[prefix+i]=initial;
      };
      const flows=(prefix:string,count:number)=>{
        for(let i=0;i<count;i++)for(const field of errorFields)
          values[prefix+i+field]=field==='after'||previous?0:null;
      };
      flows('error',2);
      if(backlog){
        counters('errorMove',4,previous?0:null);
        counters('risk',36,previous?0:null);
        counters('riskNow',36,0);
        counters('observedExit',36,previous?0:null);
      }else{
        counters('status',9,0);
        counters('statusMove',81,previous?0:null);
        flows('statusGroup',9);
      }
      return {date,week:week(date),previous,values};
    });
    return {byPosition,points};
  }
  const daily=makeSeries(observed),weekly=makeSeries(weeklyDates);
  const error=(position:SnapshotMovementPosition)=>backlog?Math.floor(position.movementClass/3)%2:position.movementClass%2;
  const status=(position:SnapshotMovementPosition)=>Math.floor(position.movementClass/2);
  function add(series:typeof daily,positions:readonly SnapshotMovementPosition[]){
    const active=new Map<number,SnapshotMovementPosition>();
    for(const position of positions){
      const index=series.byPosition.get(position.day);
      if(index!==undefined)active.set(index,position);
    }
    const increment=(i:number,field:string)=>{
      const values=series.points[i].values,count=(values[field]??0)+1;
      if(!Number.isSafeInteger(count))fail('KA-Bewegungszahl überschreitet die sichere Zahlengröße.');
      values[field]=count;
    };
    for(const [i,current] of active){
      const category=error(current),previous=active.get(i-1),next=active.get(i+1);
      const group='error'+category;
      increment(i,group+'after');
      if(backlog)increment(i,'riskNow'+current.movementClass);
      else {
        increment(i,'status'+status(current));
        increment(i,'statusGroup'+status(current)+'after');
      }
      if(i>0){
        if(!previous){
          increment(i,group+'incoming');
          if(!backlog)increment(i,'statusGroup'+status(current)+'incoming');
        }else{
          const earlierCategory=error(previous);
          if(previous.text!==current.text){
            if(backlog)increment(i,'errorMove'+(earlierCategory*2+category));
            if(earlierCategory!==category){
              increment(i,'error'+earlierCategory+'shiftOut');
              increment(i,group+'shiftIn');
            }
          }
          if(!backlog){
            const from=status(previous),to=status(current);
            if(from!==to){
              increment(i,'statusGroup'+from+'shiftOut');
              increment(i,'statusGroup'+to+'shiftIn');
            }
            increment(i,'statusMove'+(from<8&&to<8?from*8+to:from===8?72+to:64+from));
          }
        }
      }
      if(i+1<series.points.length){
        increment(i+1,group+'before');
        if(backlog)increment(i+1,'risk'+current.movementClass);
        else increment(i+1,'statusGroup'+status(current)+'before');
        if(!next){
          increment(i+1,group+'outgoing');
          if(backlog)increment(i+1,'observedExit'+current.movementClass);
          else increment(i+1,'statusGroup'+status(current)+'outgoing');
        }
      }
    }
  }
  function finish(series:typeof daily){
    for(const point of series.points){
      const values=point.values;
      const check=(prefix:string)=>{
        if(point.previous && values[prefix+'after']!==values[prefix+'before']!+values[prefix+'incoming']!+
          values[prefix+'shiftIn']!-values[prefix+'outgoing']!-values[prefix+'shiftOut']!)
          fail('Die KA-Bewegungsbilanz für Fehler oder Status widerspricht dem Bestand.');
      };
      for(let i=0;i<2;i++){
        check('error'+i);
        values['errorNet'+i]=point.previous?values['error'+i+'after']!-values['error'+i+'before']!:null;
      }
      if(!backlog)for(let i=0;i<9;i++)check('statusGroup'+i);
    }
    return series.points;
  }
  return {
    add(positions:readonly SnapshotMovementPosition[]){
      const limit=backlog?35:17;
      if(positions.some(position=>position.movementClass<0||position.movementClass>limit))
        fail('Ungültige private Fehler- oder Statusklasse.');
      add(daily,positions);
      add(weekly,positions);
    },
    finish(){return {daily:finish(daily),weekly:finish(weekly)};},
  };
}
