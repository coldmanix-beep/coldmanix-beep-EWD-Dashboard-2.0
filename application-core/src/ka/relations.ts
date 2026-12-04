import { cell, rowKey, type Partition, type Row } from './schema';
import type { Snapshot } from './snapshots';

export function orderRelation(orders: Snapshot, bookings: Snapshot) {
  const a = new Map(orders.rows.map(row => [rowKey('KA_003', row), cell('KA_003', row, 'VertragID')]));
  const b = new Map<string, Row[]>();
  let withoutOrder = 0;
  for (const row of bookings.rows) {
    const order = cell('KA_006', row, 'ABRAUFTRAGID');
    if (!order?.trim()) { withoutOrder++; continue; }
    const group = b.get(order) ?? [];
    group.push(row);
    b.set(order, group);
  }
  let intersection = 0, qualified = 0, conflicts = 0, missingContract = 0, multiple = 0;
  for (const [id, invoices] of b) {
    if (invoices.length > 1) multiple++;
    if (!a.has(id)) continue;
    intersection++;
    const expected = a.get(id);
    const contracts = invoices.map(row => cell('KA_006', row, 'VERTRAGSID'));
    if (!expected?.trim() || contracts.some(value => !value?.trim())) missingContract++;
    if (expected?.trim() && contracts.some(value => value?.trim() && value !== expected)) conflicts++;
    if (expected?.trim() && contracts.includes(expected)) qualified++;
  }
  return { orders: a.size, bookingOrders: b.size, intersection, union: a.size + b.size - intersection, withoutOrder,
    onlyOrders: a.size - intersection, onlyBookings: b.size - intersection, qualified, conflicts, missingContract, multiple };
}

export function removedBookings(previous: Partition, next: Partition) {
  const current = new Set(next.rows.map(row => rowKey('KA_006', row)));
  return new Map(previous.rows.filter(row => !current.has(rowKey('KA_006', row))).map(row => [
    rowKey('KA_006', row), { contract: cell('KA_006', row, 'VERTRAGSID'), order: cell('KA_006', row, 'ABRAUFTRAGID') },
  ]));
}
