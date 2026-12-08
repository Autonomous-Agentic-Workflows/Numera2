import {
  AccountType,
  BankAccount,
  BudgetTargets,
  BusinessData,
  FinancialItem,
  HistoryRecord,
  PricingItem,
  Transaction,
} from '@/types';

export const WEB_DB_KEY = 'numera_web_db';
export const LEGACY_DB_KEY = 'numera_mock_db';
export const WEB_HISTORY_KEY = 'numera_web_history';
export const LEGACY_HISTORY_KEY = 'numera_mock_history';
export const SOLVENTLESS_DB_KEY = 'Solventless_mock_db';
export const SOLVENTLESS_HISTORY_KEY = 'Solventless_mock_history';
export const DOCS_KEY = 'numera_docs';
export const SOLVENTLESS_DOCS_KEY = 'Solventless_docs';
export const COGS_KEY = 'numera_cogs';
export const SOLVENTLESS_COGS_KEY = 'Solventless_cogs';
export const TODOS_KEY = 'numera_todos';
export const SOLVENTLESS_TODOS_KEY = 'Solventless_todos';
export const MATERIALS_SHEET_KEY = 'numera_materials_sheet';
export const SOLVENTLESS_MATERIALS_SHEET_KEY = 'Solventless_materials_sheet';
/** When set to "1", legacy mock_* keys are ignored on load (RESET DATA). */
export const RESET_MARKER_KEY = 'numera_web_reset_marker';

export interface StringStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Fingerprints for the pre-d9b87df demo auto-save; used only to detect shadowing, not as app data. */
const DEMO_TRANSACTION_FINGERPRINT: ReadonlyArray<{
  id: string;
  name: string;
  amount: number;
  type: Transaction['type'];
}> = [
  { id: 'ar1', name: 'Pending Invoice #1024', amount: 8500, type: 'INCOME' },
  { id: 'ar2', name: 'Consulting Retainer', amount: 3200, type: 'INCOME' },
  { id: 'ap1', name: 'Office Rent', amount: 2200, type: 'EXPENSE' },
  { id: 'ap2', name: 'SaaS Subscriptions', amount: 450, type: 'EXPENSE' },
];

const DEMO_ACCOUNT_FINGERPRINT: ReadonlyArray<{
  id: string;
  name: string;
  bankName: string;
  type: AccountType;
  amount: number;
}> = [
  {
    id: 'cc1',
    name: 'Business Amex',
    bankName: 'Amex',
    type: AccountType.CREDIT,
    amount: 1850,
  },
  {
    id: '1',
    name: 'Operating',
    bankName: 'Chase',
    type: AccountType.CHECKING,
    amount: 28000,
  },
  {
    id: '2',
    name: 'Tax Savings',
    bankName: 'Chase',
    type: AccountType.SAVINGS,
    amount: 12000,
  },
];

export const defaultBudgetTargets = (): BudgetTargets => ({
  arTarget: 0,
  apTarget: 0,
  creditTarget: 0,
});

export const createEmptyBusinessData = (): BusinessData => ({
  transactions: [],
  accounts: [],
  monthlyOverhead: [],
  annualOverhead: [],
  targets: defaultBudgetTargets(),
  pricingSheet: [],
});

export function safeParseJson(raw: string | null): unknown | null {
  if (raw === null) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function asFinancialItems(value: unknown): FinancialItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is FinancialItem =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as FinancialItem).id === 'string' &&
      typeof (item as FinancialItem).name === 'string' &&
      typeof (item as FinancialItem).amount === 'number',
  );
}

function asPricingItems(value: unknown): PricingItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item): item is PricingItem =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as PricingItem).id === 'string' &&
      typeof (item as PricingItem).name === 'string',
  );
}

/** Normalize persisted snapshot JSON (web or legacy mock_db). */
export function normalizeBusinessSnapshot(parsed: unknown): BusinessData | null {
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.accounts) || !Array.isArray(record.transactions)) {
    return null;
  }

  const accounts = record.accounts as BankAccount[];
  const transactions = record.transactions as Transaction[];

  const monthlyRaw = record.monthlyOverhead ?? record.recurringExpenses;
  const monthlyOverhead = asFinancialItems(monthlyRaw);
  const annualOverhead = asFinancialItems(record.annualOverhead);
  const pricingSheet = asPricingItems(record.pricingSheet);

  let targets = defaultBudgetTargets();
  if (record.targets && typeof record.targets === 'object') {
    const t = record.targets as BudgetTargets;
    targets = {
      arTarget: Number(t.arTarget) || 0,
      apTarget: Number(t.apTarget) || 0,
      creditTarget: Number(t.creditTarget) || 0,
    };
  }

  return {
    accounts,
    transactions,
    monthlyOverhead,
    annualOverhead,
    targets,
    pricingSheet,
  };
}

export function tryNormalizeSnapshotAtKey(
  storage: StringStorage,
  key: string,
): BusinessData | null {
  const raw = storage.getItem(key);
  if (raw === null) {
    return null;
  }
  const parsed = safeParseJson(raw);
  if (parsed === null) {
    return null;
  }
  return normalizeBusinessSnapshot(parsed);
}

export function hasValidWebSnapshot(storage: StringStorage): boolean {
  return tryNormalizeSnapshotAtKey(storage, WEB_DB_KEY) !== null;
}

function transactionFingerprint(tx: Transaction): string {
  return `${tx.id}\0${tx.name}\0${tx.amount}\0${tx.type}`;
}

function accountFingerprint(acc: BankAccount): string {
  return `${acc.id}\0${acc.name}\0${acc.bankName}\0${acc.type}\0${acc.amount}`;
}

function setsMatch<T>(
  items: T[],
  expected: ReadonlyArray<T>,
  fingerprint: (item: T) => string,
): boolean {
  if (items.length !== expected.length) {
    return false;
  }
  const left = items.map(fingerprint).sort();
  const right = expected.map(fingerprint).sort();
  return left.every((value, index) => value === right[index]);
}

/** True when snapshot matches the old INITIAL_DATA demo that was auto-saved into numera_web_db. */
export function isUntouchedDemoSnapshot(data: BusinessData): boolean {
  if (
    data.monthlyOverhead.length > 0 ||
    data.annualOverhead.length > 0 ||
    data.pricingSheet.length > 0
  ) {
    return false;
  }
  if (
    data.targets.arTarget !== 0 ||
    data.targets.apTarget !== 0 ||
    data.targets.creditTarget !== 0
  ) {
    return false;
  }
  if (
    !setsMatch(data.transactions, DEMO_TRANSACTION_FINGERPRINT, (tx) =>
      transactionFingerprint(tx as Transaction),
    )
  ) {
    return false;
  }
  return setsMatch(data.accounts, DEMO_ACCOUNT_FINGERPRINT, (acc) =>
    accountFingerprint(acc as BankAccount),
  );
}

export function isEmptyBusinessData(data: BusinessData): boolean {
  return (
    data.transactions.length === 0 &&
    data.accounts.length === 0 &&
    data.monthlyOverhead.length === 0 &&
    data.annualOverhead.length === 0 &&
    data.pricingSheet.length === 0 &&
    data.targets.arTarget === 0 &&
    data.targets.apTarget === 0 &&
    data.targets.creditTarget === 0
  );
}

export type BusinessSnapshotSource = 'web' | 'legacy' | 'solventless' | 'none';

export function resolveBusinessSnapshotFromStorage(storage: StringStorage): {
  data: BusinessData | null;
  source: BusinessSnapshotSource;
} {
  const skipLegacy = storage.getItem(RESET_MARKER_KEY) === '1';

  const webSnapshot = tryNormalizeSnapshotAtKey(storage, WEB_DB_KEY);
  const legacySnapshot = skipLegacy
    ? null
    : tryNormalizeSnapshotAtKey(storage, LEGACY_DB_KEY);
  const solventlessSnapshot = skipLegacy
    ? null
    : tryNormalizeSnapshotAtKey(storage, SOLVENTLESS_DB_KEY);

  if (webSnapshot && isUntouchedDemoSnapshot(webSnapshot)) {
    if (legacySnapshot && !isUntouchedDemoSnapshot(legacySnapshot)) {
      return { data: legacySnapshot, source: 'legacy' };
    }
    return { data: null, source: 'none' };
  }

  if (webSnapshot) {
    return { data: webSnapshot, source: 'web' };
  }

  if (legacySnapshot) {
    if (isUntouchedDemoSnapshot(legacySnapshot)) {
      return { data: null, source: 'none' };
    }
    return { data: legacySnapshot, source: 'legacy' };
  }

  if (solventlessSnapshot) {
    if (isUntouchedDemoSnapshot(solventlessSnapshot)) {
      return { data: null, source: 'none' };
    }
    return { data: solventlessSnapshot, source: 'solventless' };
  }

  return { data: null, source: 'none' };
}

export function loadBusinessSnapshotFromStorage(
  storage: StringStorage,
): BusinessData | null {
  return resolveBusinessSnapshotFromStorage(storage).data;
}

function hasReadableHistoryAtKey(storage: StringStorage, key: string): boolean {
  const raw = storage.getItem(key);
  if (raw === null) {
    return false;
  }
  const parsed = safeParseJson(raw);
  return parsed !== null && Array.isArray(parsed);
}

export function shouldSkipPersistEmptySnapshot(
  storage: StringStorage,
  data: BusinessData,
): boolean {
  if (!isEmptyBusinessData(data)) {
    return false;
  }
  if (storage.getItem(RESET_MARKER_KEY) === '1') {
    return false;
  }
  if (hasValidWebSnapshot(storage)) {
    return false;
  }
  const hasLegacy = storage.getItem(LEGACY_DB_KEY) !== null;
  const hasSolventless = storage.getItem(SOLVENTLESS_DB_KEY) !== null;
  return hasLegacy || hasSolventless;
}

function loadHistoryArrayAtKey(
  storage: StringStorage,
  key: string,
): HistoryRecord[] | null {
  const raw = storage.getItem(key);
  if (raw === null) {
    return null;
  }
  const parsed = safeParseJson(raw);
  if (parsed !== null && Array.isArray(parsed)) {
    return parsed as HistoryRecord[];
  }
  return null;
}

export function loadHistoryFromStorage(storage: StringStorage): HistoryRecord[] {
  const skipLegacy = storage.getItem(RESET_MARKER_KEY) === '1';

  const webHistory = loadHistoryArrayAtKey(storage, WEB_HISTORY_KEY);
  if (webHistory !== null) {
    return webHistory;
  }

  if (skipLegacy) {
    return [];
  }

  const legacyHistory = loadHistoryArrayAtKey(storage, LEGACY_HISTORY_KEY);
  if (legacyHistory !== null) {
    return legacyHistory;
  }

  const solventlessHistory = loadHistoryArrayAtKey(storage, SOLVENTLESS_HISTORY_KEY);
  if (solventlessHistory !== null) {
    return solventlessHistory;
  }

  return [];
}

export function writeWebBusinessSnapshot(
  storage: StringStorage,
  data: BusinessData,
): void {
  // codeql[js/clear-text-storage-of-sensitive-data]: Local-first web client; device-bound browser storage by design.
  storage.setItem(WEB_DB_KEY, JSON.stringify(data));
}

export function writeWebHistorySnapshot(
  storage: StringStorage,
  records: HistoryRecord[],
): void {
  storage.setItem(WEB_HISTORY_KEY, JSON.stringify(records));
}

export function appendWebHistoryRecord(
  storage: StringStorage,
  record: HistoryRecord,
): void {
  const existing = loadHistoryFromStorage(storage);
  writeWebHistorySnapshot(storage, [record, ...existing]);
}

/** Read primary localStorage key, then optional Solventless fallback (never deletes fallback). */
export function readStorageItemWithSolventlessFallback(
  storage: StringStorage,
  primaryKey: string,
  solventlessKey: string,
): string | null {
  const primary = storage.getItem(primaryKey);
  if (primary !== null) {
    return primary;
  }
  return storage.getItem(solventlessKey);
}

export function copyLoadedSnapshotToWebKeys(storage: StringStorage): void {
  const webHistoryMissing = !hasReadableHistoryAtKey(storage, WEB_HISTORY_KEY);
  if (webHistoryMissing) {
    const history = loadHistoryFromStorage(storage);
    if (history.length > 0) {
      writeWebHistorySnapshot(storage, history);
    }
  }
}

export function markWebDataReset(storage: StringStorage): void {
  storage.setItem(RESET_MARKER_KEY, '1');
  writeWebBusinessSnapshot(storage, createEmptyBusinessData());
  storage.setItem(WEB_HISTORY_KEY, JSON.stringify([]));
}