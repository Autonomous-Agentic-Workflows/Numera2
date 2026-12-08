import {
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
/** When set to "1", legacy mock_* keys are ignored on load (RESET DATA). */
export const RESET_MARKER_KEY = 'numera_web_reset_marker';
export const DOCS_KEY = 'numera_docs';

export interface StringStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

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

export function loadBusinessSnapshotFromStorage(
  storage: StringStorage,
): BusinessData | null {
  const skipLegacy = storage.getItem(RESET_MARKER_KEY) === '1';

  const webRaw = storage.getItem(WEB_DB_KEY);
  if (webRaw !== null) {
    const webParsed = safeParseJson(webRaw);
    if (webParsed !== null) {
      const normalized = normalizeBusinessSnapshot(webParsed);
      if (normalized) {
        return normalized;
      }
    }
  }

  if (skipLegacy) {
    return null;
  }

  const legacyParsed = safeParseJson(storage.getItem(LEGACY_DB_KEY));
  if (legacyParsed !== null) {
    return normalizeBusinessSnapshot(legacyParsed);
  }

  return null;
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
  const hasWeb = storage.getItem(WEB_DB_KEY) !== null;
  const hasLegacy = storage.getItem(LEGACY_DB_KEY) !== null;
  return !hasWeb && hasLegacy;
}

export function loadHistoryFromStorage(storage: StringStorage): HistoryRecord[] {
  const skipLegacy = storage.getItem(RESET_MARKER_KEY) === '1';

  const webRaw = storage.getItem(WEB_HISTORY_KEY);
  if (webRaw !== null) {
    const webParsed = safeParseJson(webRaw);
    if (webParsed !== null && Array.isArray(webParsed)) {
      return webParsed as HistoryRecord[];
    }
  }

  if (skipLegacy) {
    return [];
  }

  const legacyParsed = safeParseJson(storage.getItem(LEGACY_HISTORY_KEY));
  if (legacyParsed !== null && Array.isArray(legacyParsed)) {
    return legacyParsed as HistoryRecord[];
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

export function markWebDataReset(storage: StringStorage): void {
  storage.setItem(RESET_MARKER_KEY, '1');
  writeWebBusinessSnapshot(storage, createEmptyBusinessData());
  storage.setItem(WEB_HISTORY_KEY, JSON.stringify([]));
}