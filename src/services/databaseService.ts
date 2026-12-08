
import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import {
  BudgetTargets,
  BusinessData,
  BusinessDocument,
  HistoryRecord,
  PricingItem,
  Transaction,
  BankAccount,
  AccountType,
} from '@/types';
import {
  DOCS_KEY,
  LEGACY_DB_KEY,
  LEGACY_HISTORY_KEY,
  SOLVENTLESS_DOCS_KEY,
  SOLVENTLESS_SETTING_BUSINESS_PROFILE_KEY,
  WEB_DB_KEY,
  WEB_HISTORY_KEY,
  appendWebHistoryRecord,
  copyLoadedSnapshotToWebKeys,
  loadHistoryFromStorage,
  markWebDataReset,
  readStorageItemWithSolventlessFallback,
  resolveBusinessSnapshotFromStorage,
  shouldSkipPersistEmptySnapshot,
  writeWebBusinessSnapshot,
} from '@/services/webSnapshotStorage';

let sqlite: SQLiteConnection;
let db: SQLiteDBConnection;

const webStorage = () => ({
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
  removeItem: (key: string) => localStorage.removeItem(key),
});

export const setupDatabase = async (): Promise<boolean> => {
  if (Capacitor.getPlatform() === 'web') {
    return true;
  }

  try {
    sqlite = new SQLiteConnection(CapacitorSQLite);
    db = await sqlite.createConnection('numera_db', false, 'no-encryption', 1, false);
    await db.open();

    const schema = `
      CREATE TABLE IF NOT EXISTS accounts (
        id TEXT PRIMARY KEY NOT NULL,
        bank_name TEXT NOT NULL,
        name TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        type TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS transactions (
        id TEXT PRIMARY KEY NOT NULL,
        amount_cents INTEGER NOT NULL,
        type TEXT CHECK(type IN ('INCOME', 'EXPENSE')) NOT NULL,
        name TEXT,
        date_occurred TEXT,
        linked_doc_id TEXT
      );

      CREATE TABLE IF NOT EXISTS recurring_expenses (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        amount_cents INTEGER NOT NULL,
        frequency TEXT DEFAULT 'MONTHLY'
      );
      
      CREATE TABLE IF NOT EXISTS pricing_sheet (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        supplier_cost_cents INTEGER NOT NULL,
        freight_cost_cents INTEGER NOT NULL,
        markup_percent REAL NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS history (
        id TEXT PRIMARY KEY NOT NULL,
        date_iso TEXT NOT NULL,
        bne_cents INTEGER NOT NULL,
        assets_cents INTEGER NOT NULL,
        liabilities_cents INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY NOT NULL,
        data_json TEXT NOT NULL
      );
    `;

    await db.execute(schema);
    return true;
  } catch (err) {
    console.error('DB Setup Error:', err);
    return false;
  }
};

export const saveSnapshot = async (data: BusinessData): Promise<void> => {
  if (Capacitor.getPlatform() === 'web') {
    const storage = webStorage();
    if (shouldSkipPersistEmptySnapshot(storage, data)) {
      return;
    }
    writeWebBusinessSnapshot(storage, data);
    return;
  }

  if (!db) throw new Error('DB not initialized');

  try {
    await db.execute('BEGIN TRANSACTION');
    await db.execute('DELETE FROM accounts');
    await db.execute('DELETE FROM transactions');
    await db.execute('DELETE FROM recurring_expenses');
    await db.execute('DELETE FROM pricing_sheet');

    for (const acc of data.accounts) {
      const cents = Math.round(acc.amount * 100);
      await db.run(
        'INSERT INTO accounts (id, bank_name, name, amount_cents, type) VALUES (?, ?, ?, ?, ?)',
        [acc.id, acc.bankName, acc.name, cents, acc.type],
      );
    }

    for (const tx of data.transactions) {
      const cents = Math.round(tx.amount * 100);
      await db.run(
        'INSERT INTO transactions (id, amount_cents, type, name, date_occurred, linked_doc_id) VALUES (?, ?, ?, ?, ?, ?)',
        [
          tx.id,
          cents,
          tx.type,
          tx.name,
          tx.date_occurred,
          tx.linkedDocId || null,
        ],
      );
    }

    for (const exp of data.monthlyOverhead) {
      const cents = Math.round(exp.amount * 100);
      await db.run(
        'INSERT INTO recurring_expenses (id, name, amount_cents, frequency) VALUES (?, ?, ?, ?)',
        [exp.id, exp.name, cents, 'MONTHLY'],
      );
    }

    for (const exp of data.annualOverhead) {
      const cents = Math.round(exp.amount * 100);
      await db.run(
        'INSERT INTO recurring_expenses (id, name, amount_cents, frequency) VALUES (?, ?, ?, ?)',
        [exp.id, exp.name, cents, 'ANNUAL'],
      );
    }

    for (const item of data.pricingSheet || []) {
      await db.run(
        'INSERT INTO pricing_sheet (id, name, supplier_cost_cents, freight_cost_cents, markup_percent) VALUES (?, ?, ?, ?, ?)',
        [
          item.id,
          item.name,
          Math.round(item.supplierCost * 100),
          Math.round(item.freightCost * 100),
          item.markupPercent,
        ],
      );
    }

    await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
      'budget_targets',
      JSON.stringify(data.targets),
    ]);
    await db.execute('COMMIT');
  } catch (error) {
    await db.execute('ROLLBACK');
    console.error('Save Snapshot Failed:', error);
    throw error;
  }
};

export const loadSnapshot = async (): Promise<BusinessData | null> => {
  if (Capacitor.getPlatform() === 'web') {
    const storage = webStorage();
    const { data, source } = resolveBusinessSnapshotFromStorage(storage);
    if (data && (source === 'legacy' || source === 'solventless')) {
      writeWebBusinessSnapshot(storage, data);
      copyLoadedSnapshotToWebKeys(storage);
    }
    return data;
  }

  if (!db) return null;

  const defaultTargets: BudgetTargets = { arTarget: 0, apTarget: 0, creditTarget: 0 };

  try {
    const accResult = await db.query('SELECT * FROM accounts');
    const accounts: BankAccount[] = (accResult.values || []).map((row) => ({
      id: row.id,
      bankName: row.bank_name,
      name: row.name,
      amount: row.amount_cents / 100,
      type: row.type as AccountType,
    }));

    const txResult = await db.query('SELECT * FROM transactions');
    const transactions: Transaction[] = (txResult.values || []).map((row) => ({
      id: row.id,
      amount: row.amount_cents / 100,
      type: row.type as Transaction['type'],
      name: row.name,
      date_occurred: row.date_occurred,
      linkedDocId: row.linked_doc_id || undefined,
    }));

    const recurResult = await db.query('SELECT * FROM recurring_expenses');
    const monthlyOverhead = (recurResult.values || [])
      .filter((row) => row.frequency === 'MONTHLY' || !row.frequency)
      .map((row) => ({
        id: row.id,
        name: row.name,
        amount: row.amount_cents / 100,
      }));

    const annualOverhead = (recurResult.values || [])
      .filter((row) => row.frequency === 'ANNUAL')
      .map((row) => ({
        id: row.id,
        name: row.name,
        amount: row.amount_cents / 100,
      }));

    const pricingResult = await db.query('SELECT * FROM pricing_sheet');
    const pricingSheet: PricingItem[] = (pricingResult.values || []).map((row) => ({
      id: row.id,
      name: row.name,
      supplierCost: row.supplier_cost_cents / 100,
      freightCost: row.freight_cost_cents / 100,
      markupPercent: row.markup_percent,
    }));

    const settingsResult = await db.query(
      'SELECT value FROM settings WHERE key = ?',
      ['budget_targets'],
    );
    let targets = defaultTargets;
    if (settingsResult.values && settingsResult.values.length > 0) {
      try {
        targets = JSON.parse(settingsResult.values[0].value);
      } catch {
        targets = defaultTargets;
      }
    }

    return {
      accounts,
      transactions,
      monthlyOverhead,
      annualOverhead,
      targets,
      pricingSheet,
    };
  } catch (err) {
    console.error('Load Snapshot Failed:', err);
    return null;
  }
};

export const resetAllLocalData = async (): Promise<void> => {
  if (Capacitor.getPlatform() === 'web') {
    markWebDataReset(webStorage());
    return;
  }

  if (!db) return;

  await db.execute('DELETE FROM accounts');
  await db.execute('DELETE FROM transactions');
  await db.execute('DELETE FROM recurring_expenses');
  await db.execute('DELETE FROM pricing_sheet');
  await db.execute('DELETE FROM history');
  await setSetting('skip_legacy_migration', '1');
};

export const saveHistoryRecord = async (record: HistoryRecord): Promise<void> => {
  if (Capacitor.getPlatform() === 'web') {
    appendWebHistoryRecord(webStorage(), record);
    return;
  }

  if (!db) throw new Error('DB not initialized');

  try {
    await db.run(
      'INSERT INTO history (id, date_iso, bne_cents, assets_cents, liabilities_cents) VALUES (?, ?, ?, ?, ?)',
      [
        record.id,
        record.date,
        Math.round(record.bne * 100),
        Math.round(record.assets * 100),
        Math.round(record.liabilities * 100),
      ],
    );
  } catch (err) {
    console.error('Failed to save history:', err);
    throw err;
  }
};

export const getHistoryRecords = async (): Promise<HistoryRecord[]> => {
  if (Capacitor.getPlatform() === 'web') {
    return loadHistoryFromStorage(webStorage());
  }

  if (!db) return [];

  try {
    const result = await db.query('SELECT * FROM history ORDER BY date_iso DESC');
    return (result.values || []).map((row) => ({
      id: row.id,
      date: row.date_iso,
      bne: row.bne_cents / 100,
      assets: row.assets_cents / 100,
      liabilities: row.liabilities_cents / 100,
    }));
  } catch (err) {
    console.error('Failed to get history:', err);
    return [];
  }
};

export const saveDocument = async (doc: BusinessDocument): Promise<void> => {
  if (Capacitor.getPlatform() === 'web') {
    const storage = webStorage();
    const raw =
      readStorageItemWithSolventlessFallback(storage, DOCS_KEY, SOLVENTLESS_DOCS_KEY) ||
      '[]';
    let docs: BusinessDocument[];
    try {
      docs = JSON.parse(raw);
    } catch {
      docs = [];
    }
    if (!Array.isArray(docs)) {
      docs = [];
    }
    const index = docs.findIndex((d) => d.id === doc.id);
    if (index >= 0) {
      docs[index] = doc;
    } else {
      docs.unshift(doc);
    }
    // codeql[js/clear-text-storage-of-sensitive-data]: Local-first invoices/estimates on device by design.
    localStorage.setItem(DOCS_KEY, JSON.stringify(docs));
    return;
  }

  if (!db) return;
  await db.run('INSERT OR REPLACE INTO documents (id, data_json) VALUES (?, ?)', [
    doc.id,
    JSON.stringify(doc),
  ]);
};

export const deleteDocument = async (id: string): Promise<void> => {
  if (Capacitor.getPlatform() === 'web') {
    const storage = webStorage();
    const raw =
      readStorageItemWithSolventlessFallback(storage, DOCS_KEY, SOLVENTLESS_DOCS_KEY) ||
      '[]';
    let docs: BusinessDocument[];
    try {
      docs = JSON.parse(raw);
    } catch {
      docs = [];
    }
    if (!Array.isArray(docs)) {
      docs = [];
    }
    const filtered = docs.filter((d) => d.id !== id);
    localStorage.setItem(DOCS_KEY, JSON.stringify(filtered));
    return;
  }

  if (!db) return;
  await db.run('DELETE FROM documents WHERE id = ?', [id]);
};

export const getDocuments = async (): Promise<BusinessDocument[]> => {
  if (Capacitor.getPlatform() === 'web') {
    const storage = webStorage();
    const raw =
      readStorageItemWithSolventlessFallback(storage, DOCS_KEY, SOLVENTLESS_DOCS_KEY) ||
      '[]';
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as BusinessDocument[]) : [];
    } catch {
      return [];
    }
  }

  if (!db) return [];
  const result = await db.query('SELECT data_json FROM documents');
  return (result.values || []).map((row) => JSON.parse(row.data_json));
};

export const getSetting = async (key: string): Promise<string | null> => {
  if (Capacitor.getPlatform() === 'web') {
    const storage = webStorage();
    const primary = storage.getItem(`numera_setting_${key}`);
    if (primary !== null) {
      return primary;
    }
    if (key === 'business_profile') {
      return storage.getItem(SOLVENTLESS_SETTING_BUSINESS_PROFILE_KEY);
    }
    return null;
  }

  if (!db) return null;

  try {
    const result = await db.query('SELECT value FROM settings WHERE key = ?', [key]);
    if (result.values && result.values.length > 0) {
      return result.values[0].value;
    }
    return null;
  } catch (err) {
    console.error(`Failed to get setting ${key}:`, err);
    return null;
  }
};

export const setSetting = async (key: string, value: string): Promise<void> => {
  if (Capacitor.getPlatform() === 'web') {
    localStorage.setItem(`numera_setting_${key}`, value);
    return;
  }

  if (!db) throw new Error('DB not initialized');

  try {
    await db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
  } catch (err) {
    console.error(`Failed to set setting ${key}:`, err);
    throw err;
  }
};

/** @internal Expose legacy key names for tests and migration docs. */
export const storageKeys = {
  webDb: WEB_DB_KEY,
  legacyDb: LEGACY_DB_KEY,
  webHistory: WEB_HISTORY_KEY,
  legacyHistory: LEGACY_HISTORY_KEY,
  docs: DOCS_KEY,
} as const;