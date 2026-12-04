import { fail, hasKeys, isRecord, json, newId, type FileWriter } from '../contracts';
import { seal, unseal } from './ledger';

export type Finance = {
  version: 1 | 2;
  status: 'draft' | 'approved' | 'withdrawn';
  currency: 'EUR';
  basis: 'GESAMTRECHNUNG' | 'GESAMTSUMME';
  receivable: string;
  credit: string;
  receivableSign: 'positive' | 'negative';
  creditSign: 'positive' | 'negative';
  includeZero: boolean;
};

const pattern = /^ka-finance-[0-9]{13}-[a-f0-9]{32}\.json$/;

function checkedFinance(value: unknown): Finance {
  const validLabel = (label: unknown): label is string =>
    typeof label === 'string' && label.trim() === label && label.length > 0 && label.length <= 128;
  if (!isRecord(value) || !hasKeys(value, ['version', 'status', 'currency', 'basis', 'receivable',
    'credit', 'receivableSign', 'creditSign', 'includeZero']) || (value.version !== 1 && value.version !== 2) ||
    !['draft', 'approved', 'withdrawn'].includes(String(value.status)) || value.currency !== 'EUR' ||
    !['GESAMTRECHNUNG', 'GESAMTSUMME'].includes(String(value.basis)) ||
    !validLabel(value.receivable) || !validLabel(value.credit) || value.receivable === value.credit ||
    !['positive', 'negative'].includes(String(value.receivableSign)) || !['positive', 'negative'].includes(String(value.creditSign)) ||
    typeof value.includeZero !== 'boolean') return fail('Prüfen Sie die Betragsdefinition und die zwei unterschiedlichen Originalbezeichnungen.');
  return value as Finance;
}

export async function financeSettings(folder: FileWriter) {
  const names = (await folder.names()).filter(name => pattern.test(name)).sort();
  const last = names.at(-1);
  const latest = last ? checkedFinance(await unseal(await folder.read(last))) : undefined;
  return { names, latest, approved: latest?.status === 'approved' ? latest : undefined, effective: kaFinanceV2 };
}

export async function saveFinance(folder: FileWriter, value: Finance, expected: string[]) {
  const current = await financeSettings(folder);
  if (json(current.names) !== json(expected)) fail('Die Betragsdefinition wurde geändert. Verbinden Sie den Ordner erneut.');
  const checked = checkedFinance(value);
  const timestamp = Math.max(Date.now(), Number(current.names.at(-1)?.slice(11, 24) ?? 0) + 1);
  const name = 'ka-finance-' + timestamp + '-' + newId() + '.json';
  const content = await seal(checked);
  await folder.create(name, content);
  if (await folder.read(name) !== content) fail('Die Betragsdefinition konnte nicht bestätigt werden.');
  return financeSettings(folder);
}

export function minorUnits(amount: string | null) {
  const match = /^(-?)([0-9]+)(?:\.([0-9]+))?$/.exec(amount ?? '');
  if (!match || /[1-9]/.test((match[3] ?? '').slice(2))) return null;
  const unsigned = BigInt(match[2]) * 100n + BigInt((match[3] ?? '').padEnd(2, '0').slice(0, 2));
  return match[1] ? -unsigned : unsigned;
}

export function amountFor(rule: Finance, raw: string | null, amount: string | null) {
  if (rule.status !== 'approved') return { state: 'pending' } as const;
  const category = raw?.trim() === rule.receivable ? 'receivable' : raw?.trim() === rule.credit ? 'credit' : null;
  if (!category) return { state: 'unclassified' } as const;
  const cents = minorUnits(amount);
  const sign = category === 'receivable' ? rule.receivableSign : rule.creditSign;
  if (cents === null || cents === 0n && !rule.includeZero || cents !== 0n && (cents > 0n) !== (sign === 'positive')) {
    return { state: 'excluded' } as const;
  }
  return { state: 'included', category, cents: sign === 'negative' ? -cents : cents } as const;
}

// Issue #23 confirms these field roles for all new KA calculations.
export const kaFinanceV2: Finance = {
  version: 2, status: 'approved', currency: 'EUR', basis: 'GESAMTRECHNUNG',
  receivable: 'Forderung', credit: 'Guthaben', receivableSign: 'negative', creditSign: 'positive', includeZero: true,
};

export function financeV2(raw: string | null, total: string | null, remainder: string | null) {
  const category = raw?.trim() === 'Forderung' ? 'receivable' : raw?.trim() === 'Guthaben' ? 'credit' : null;
  const volume = minorUnits(total), rest = minorUnits(remainder);
  return { category, volume, rest,
    unexpectedSign: rest !== null && (category === 'receivable' && rest > 0n || category === 'credit' && rest < 0n) };
}

// Separate immutable migration receipt: never rewrites local v1 rule files.
export async function ensureKaProfile(folder: FileWriter) {
  const name = 'ka-domain-047.json';
  if ((await folder.names()).includes(name)) {
    const old = await unseal(await folder.read(name));
    if (!isRecord(old) || old.profile !== 'ka-0.4.7-finance-v2') fail('Der Fachprofilbeleg ist ungültig.');
    return false;
  }
  const previous = await financeSettings(folder);
  const content = await seal({ profile: 'ka-0.4.7-finance-v2', at: new Date().toISOString(),
    previous: previous.names, previousStatus: previous.latest?.status ?? null,
    effect: 'Neue Berechnungen verwenden die in Issue #23 bestätigte Definition. Lokale Altregeln und alte Freigaben bleiben unverändert und schreibgeschützt.',
    finance: kaFinanceV2, openEnd: true });
  await folder.create(name, content);
  if (await folder.read(name) !== content) fail('Die Übernahme des Fachprofils konnte nicht bestätigt werden.');
  return true;
}
