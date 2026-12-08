import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccountType } from '@/types';
import {
  LEGACY_DB_KEY,
  LEGACY_HISTORY_KEY,
  SOLVENTLESS_COGS_KEY,
  SOLVENTLESS_DB_KEY,
  SOLVENTLESS_HISTORY_KEY,
  SOLVENTLESS_TODOS_KEY,
  WEB_DB_KEY,
  WEB_HISTORY_KEY,
  appendWebHistoryRecord,
  COGS_KEY,
  createEmptyBusinessData,
  isEmptyBusinessData,
  isUntouchedDemoSnapshot,
  loadBusinessSnapshotFromStorage,
  normalizeBusinessSnapshot,
  loadHistoryFromStorage,
  markWebDataReset,
  readStorageItemWithSolventlessFallback,
  shouldSkipPersistEmptySnapshot,
  type StringStorage,
} from './webSnapshotStorage';

class MemoryStorage implements StringStorage {
  private map = new Map<string, string>();

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }
}

const legacySnapshot = {
  transactions: [{ id: 't1', name: 'AR', amount: 100, type: 'INCOME', date_occurred: '2024-01-01' }],
  accounts: [{ id: 'a1', name: 'Op', bankName: 'Chase', type: 'Checking', amount: 5000 }],
  monthlyOverhead: [{ id: 'm1', name: 'Rent', amount: 2200 }],
  annualOverhead: [{ id: 'y1', name: 'Tax', amount: 12000 }],
  targets: { arTarget: 15000, apTarget: 5000, creditTarget: 2500 },
  pricingSheet: [{ id: 'p1', name: 'Widget', supplierCost: 10, freightCost: 2, markupPercent: 20 }],
};

function demoWebSnapshotJson(): string {
  return JSON.stringify({
    transactions: [
      {
        id: 'ar1',
        name: 'Pending Invoice #1024',
        amount: 8500,
        type: 'INCOME',
        date_occurred: new Date().toISOString(),
      },
      {
        id: 'ar2',
        name: 'Consulting Retainer',
        amount: 3200,
        type: 'INCOME',
        date_occurred: new Date().toISOString(),
      },
      {
        id: 'ap1',
        name: 'Office Rent',
        amount: 2200,
        type: 'EXPENSE',
        date_occurred: new Date().toISOString(),
      },
      {
        id: 'ap2',
        name: 'SaaS Subscriptions',
        amount: 450,
        type: 'EXPENSE',
        date_occurred: new Date().toISOString(),
      },
    ],
    accounts: [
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
    ],
    monthlyOverhead: [],
    annualOverhead: [],
    targets: { arTarget: 0, apTarget: 0, creditTarget: 0 },
    pricingSheet: [],
  });
}

function rootDemoSnapshotJson(): string {
  return JSON.stringify({
    transactions: [
      {
        id: 'ar1',
        name: 'Pending Invoice #1024',
        amount: 8500,
        type: 'INCOME',
        date_occurred: '2020-01-01T00:00:00.000Z',
      },
      {
        id: 'ar2',
        name: 'Consulting Retainer',
        amount: 3200,
        type: 'INCOME',
        date_occurred: '2020-01-01T00:00:00.000Z',
      },
      {
        id: 'ap1',
        name: 'Raw Material Supplier',
        amount: 1200,
        type: 'EXPENSE',
        date_occurred: '2020-01-01T00:00:00.000Z',
      },
    ],
    monthlyOverhead: [
      { id: 're1', name: 'Office Rent', amount: 2200 },
      { id: 're2', name: 'Cloud Server Overhead', amount: 450 },
      { id: 're3', name: 'Professional Insurance', amount: 200 },
    ],
    annualOverhead: [
      { id: 'ao1', name: 'Federal Tax Estimate', amount: 12000 },
      { id: 'ao2', name: 'Legal Retainer (Yearly)', amount: 2400 },
    ],
    accounts: [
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
    ],
    targets: { arTarget: 15000, apTarget: 5000, creditTarget: 2500 },
    pricingSheet: [],
  });
}

describe('web snapshot migration', () => {
  it('loads legacy mock_db when web db is empty', () => {
    const s = new MemoryStorage();
    s.setItem(LEGACY_DB_KEY, JSON.stringify(legacySnapshot));
    const data = loadBusinessSnapshotFromStorage(s);
    assert.ok(data);
    assert.equal(data!.monthlyOverhead[0].amount, 2200);
    assert.equal(data!.targets.arTarget, 15000);
    assert.equal(s.getItem(LEGACY_DB_KEY), JSON.stringify(legacySnapshot));
  });

  it('prefers non-demo web db when present', () => {
    const s = new MemoryStorage();
    s.setItem(LEGACY_DB_KEY, JSON.stringify(legacySnapshot));
    s.setItem(
      WEB_DB_KEY,
      JSON.stringify({
        ...legacySnapshot,
        accounts: [{ id: 'a1', name: 'Op', bankName: 'Chase', type: 'Checking', amount: 99 }],
      }),
    );
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data!.accounts[0].amount, 99);
  });

  it('falls back to legacy on corrupt web json', () => {
    const s = new MemoryStorage();
    s.setItem(WEB_DB_KEY, '{not-json');
    s.setItem(LEGACY_DB_KEY, JSON.stringify(legacySnapshot));
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data!.accounts[0].amount, 5000);
  });

  it('prefers legacy when web holds untouched demo snapshot', () => {
    const s = new MemoryStorage();
    s.setItem(WEB_DB_KEY, demoWebSnapshotJson());
    s.setItem(LEGACY_DB_KEY, JSON.stringify(legacySnapshot));
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data!.targets.arTarget, 15000);
    const demo = normalizeBusinessSnapshot(JSON.parse(demoWebSnapshotJson()));
    assert.ok(demo && isUntouchedDemoSnapshot(demo));
  });

  it('returns null when only demo snapshots exist (never show demo as user data)', () => {
    const s = new MemoryStorage();
    s.setItem(WEB_DB_KEY, demoWebSnapshotJson());
    s.setItem(LEGACY_DB_KEY, demoWebSnapshotJson());
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data, null);
    assert.ok(s.getItem(WEB_DB_KEY));
    assert.ok(s.getItem(LEGACY_DB_KEY));
  });

  it('treats root App.tsx demo in legacy as empty (not real data)', () => {
    const s = new MemoryStorage();
    s.setItem(LEGACY_DB_KEY, rootDemoSnapshotJson());
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data, null);
    const demo = normalizeBusinessSnapshot(JSON.parse(rootDemoSnapshotJson()));
    assert.ok(demo && isUntouchedDemoSnapshot(demo));
  });

  it('prefers real Solventless data when web and legacy are src demos', () => {
    const s = new MemoryStorage();
    s.setItem(WEB_DB_KEY, demoWebSnapshotJson());
    s.setItem(LEGACY_DB_KEY, demoWebSnapshotJson());
    s.setItem(SOLVENTLESS_DB_KEY, JSON.stringify(legacySnapshot));
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data!.targets.arTarget, 15000);
    assert.equal(data!.transactions[0].id, 't1');
  });

  it('prefers Solventless when web is src demo and legacy is root demo', () => {
    const s = new MemoryStorage();
    s.setItem(WEB_DB_KEY, demoWebSnapshotJson());
    s.setItem(LEGACY_DB_KEY, rootDemoSnapshotJson());
    s.setItem(SOLVENTLESS_DB_KEY, JSON.stringify(legacySnapshot));
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data!.transactions[0].id, 't1');
    assert.ok(s.getItem(LEGACY_DB_KEY));
    assert.ok(s.getItem(SOLVENTLESS_DB_KEY));
  });

  it('after reset, does not resurrect legacy mock data', () => {
    const s = new MemoryStorage();
    s.setItem(LEGACY_DB_KEY, JSON.stringify(legacySnapshot));
    markWebDataReset(s);
    const afterReset = loadBusinessSnapshotFromStorage(s);
    assert.ok(afterReset && isEmptyBusinessData(afterReset));
    assert.equal(s.getItem(LEGACY_DB_KEY), JSON.stringify(legacySnapshot));
  });

  it('does not persist empty snapshot over unread legacy', () => {
    const s = new MemoryStorage();
    s.setItem(LEGACY_DB_KEY, JSON.stringify(legacySnapshot));
    assert.equal(shouldSkipPersistEmptySnapshot(s, createEmptyBusinessData()), true);
  });

  it('skips empty persist when web key exists but snapshot is invalid', () => {
    const s = new MemoryStorage();
    s.setItem(WEB_DB_KEY, '{not-json');
    s.setItem(LEGACY_DB_KEY, JSON.stringify(legacySnapshot));
    assert.equal(shouldSkipPersistEmptySnapshot(s, createEmptyBusinessData()), true);
  });

  it('migrates legacy history when web history missing', () => {
    const s = new MemoryStorage();
    const records = [{ id: 'h1', date: '2024-01-01', bne: 1, assets: 2, liabilities: 3 }];
    s.setItem(LEGACY_HISTORY_KEY, JSON.stringify(records));
    assert.deepEqual(loadHistoryFromStorage(s), records);
  });

  it('appendWebHistoryRecord preserves legacy history on first log', () => {
    const s = new MemoryStorage();
    const legacy = [
      { id: 'h1', date: '2024-01-01', bne: 1, assets: 2, liabilities: 3 },
      { id: 'h2', date: '2024-01-02', bne: 2, assets: 3, liabilities: 4 },
    ];
    s.setItem(LEGACY_HISTORY_KEY, JSON.stringify(legacy));
    appendWebHistoryRecord(s, {
      id: 'h3',
      date: '2024-01-03',
      bne: 3,
      assets: 4,
      liabilities: 5,
    });
    const loaded = loadHistoryFromStorage(s);
    assert.equal(loaded.length, 3);
    assert.equal(loaded[0].id, 'h3');
    assert.equal(loaded[1].id, 'h1');
    assert.ok(s.getItem(LEGACY_HISTORY_KEY));
  });

  it('loads Solventless_mock_db when numera keys are unavailable', () => {
    const s = new MemoryStorage();
    s.setItem(SOLVENTLESS_DB_KEY, JSON.stringify(legacySnapshot));
    const data = loadBusinessSnapshotFromStorage(s);
    assert.equal(data!.monthlyOverhead[0].amount, 2200);
  });

  it('loads Solventless_mock_history when numera history keys missing', () => {
    const s = new MemoryStorage();
    const records = [{ id: 'sh1', date: '2024-06-01', bne: 9, assets: 8, liabilities: 7 }];
    s.setItem(SOLVENTLESS_HISTORY_KEY, JSON.stringify(records));
    assert.deepEqual(loadHistoryFromStorage(s), records);
  });

  it('readStorageItemWithSolventlessFallback reads tool keys', () => {
    const s = new MemoryStorage();
    s.setItem(SOLVENTLESS_TODOS_KEY, JSON.stringify([{ id: 't1' }]));
    const raw = readStorageItemWithSolventlessFallback(s, COGS_KEY, SOLVENTLESS_COGS_KEY);
    assert.equal(raw, null);
    s.setItem(SOLVENTLESS_COGS_KEY, JSON.stringify([{ id: 'c1' }]));
    const cogs = readStorageItemWithSolventlessFallback(s, COGS_KEY, SOLVENTLESS_COGS_KEY);
    assert.ok(cogs);
  });
});