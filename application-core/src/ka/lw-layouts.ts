import { checkedLwLayout, lwBoards, type LwPlacement } from './lw-settings';
import type { LwWidgetId } from './lw-kpi-catalog';

type Board=typeof lwBoards[number];
type Slot=[LwWidgetId,number,number,number,number,LwPlacement['renderer']];
// Revision 8 grid. A table is the explicit fallback for specialized visualizations.
const layouts:Record<Board,Slot[]>={
 management:[
  ['LW-W001',0,0,4,2,'number'],
  ['LW-W007',4,0,4,2,'number'],
  ['LW-W008',0,2,6,4,'bar'],
  ['LW-W009',6,2,6,4,'line'],
  ['LW-W015',0,6,4,2,'number'],
  ['LW-W021',4,6,6,4,'line'],
  ['LW-W026',0,10,4,2,'number'],
  ['LW-W027',0,12,12,4,'table'],
  ['LW-W032',0,16,12,4,'table'],
  ['LW-W033',0,20,6,4,'table'],
  ['LW-W038',6,20,4,2,'number'],
  ['LW-W039',0,24,6,4,'line']
 ],
 clarification:[
  ['LW-W001',0,0,4,2,'number'],
  ['LW-W002',6,2,6,4,'line'],
  ['LW-W003',0,6,6,4,'table'],
  ['LW-W004',6,6,6,4,'bar'],
  ['LW-W005',0,10,6,4,'bar'],
  ['LW-W006',8,0,4,2,'number'],
  ['LW-W007',4,0,4,2,'number'],
  ['LW-W008',0,2,6,4,'bar'],
  ['LW-W041',6,10,6,4,'bar']
 ],
 process:[
  ['LW-W009',0,0,6,4,'line'],
  ['LW-W010',0,4,6,4,'bar'],
  ['LW-W011',6,0,6,4,'bar'],
  ['LW-W012',0,8,6,4,'bar'],
  ['LW-W013',6,8,6,4,'bar'],
  ['LW-W014',0,12,6,4,'bar'],
  ['LW-W040',0,16,6,4,'line'],
  ['LW-W044',6,4,6,4,'bar'],
  ['LW-W045',6,12,4,2,'number']
 ],
 acquisition:[
  ['LW-W015',0,0,4,2,'number'],
  ['LW-W016',0,6,6,4,'table'],
  ['LW-W017',6,6,4,2,'number'],
  ['LW-W018',0,10,6,4,'bar'],
  ['LW-W019',6,10,6,4,'bar'],
  ['LW-W020',6,14,6,4,'bar'],
  ['LW-W042',0,2,12,4,'table'],
  ['LW-W043',0,14,6,4,'bar']
 ],
 cancellation:[
  ['LW-W021',0,0,6,4,'line'],
  ['LW-W022',6,4,6,4,'bar'],
  ['LW-W023',6,0,6,4,'bar'],
  ['LW-W024',0,4,6,4,'bar'],
  ['LW-W025',6,12,6,4,'bar'],
  ['LW-W026',0,8,4,2,'number'],
  ['LW-W033',4,8,6,4,'table'],
  ['LW-W047',0,12,6,4,'line']
 ],
 staffing:[
  ['LW-W028',0,7,6,4,'line'],
  ['LW-W029',0,15,6,4,'bar'],
  ['LW-W030',0,0,12,7,'table'],
  ['LW-W040',6,15,6,4,'line'],
  ['LW-W046',0,19,6,4,'line'],
  ['LW-W049',0,11,12,4,'table']
 ],
 geo:[
  ['LW-W034',0,0,12,7,'table'],
  ['LW-W035',0,11,12,7,'table'],
  ['LW-W036',0,18,12,7,'table'],
  ['LW-W037',0,7,4,2,'number'],
  ['LW-W048',4,7,6,4,'bar']
 ],
};
export function defaultLwLayout(board:Board):LwPlacement[]{
 return checkedLwLayout(layouts[board].map(([widgetId,x,y,w,h,renderer])=>({
  instanceId:board+'-'+widgetId,widgetId,x,y,w,h,renderer
 })));
}
