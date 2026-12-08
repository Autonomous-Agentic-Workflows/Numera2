import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LEGACY_DB_KEY,
  LEGACY_HISTORY_KEY,
  RESET_MARKER_KEY,
  WEB_DB_KEY,
  WEB_HISTORY_KEY,
  createEmptyBusinessData,
  isEmptyBusinessData,
  loadBusinessSnapshotFromStorage,
  loadHistoryFromStorage,
  markWebDataReset,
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

  it('prefers web db when present', () => {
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

  it('migrates legacy history when web history missing', () => {
    const s = new MemoryStorage();
    const records = [{ id: 'h1', date: '2024-01-01', bne: 1, assets: 2, liabilities: 3 }];
    s.setItem(LEGACY_HISTORY_KEY, JSON.stringify(records));
    assert.deepEqual(loadHistoryFromStorage(s), records);
  });
});