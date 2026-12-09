import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  DOCS_KEY,
  SOLVENTLESS_DOCS_KEY,
  SOLVENTLESS_SETTING_BUSINESS_PROFILE_KEY,
  WEB_DB_KEY,
} from '@/services/webSnapshotStorage';
import { getDocuments, getSetting, saveSnapshot, setSetting } from '@/services/databaseService';
import {
  formatRecentDocumentRow,
  loadSalesBillingToolsBootstrap,
} from '@/services/salesBillingPortal';
import { createEmptyBusinessData } from '@/services/webSnapshotStorage';

function installWebLocalStorage(): Map<string, string> {
  const map = new Map<string, string>();
  const storage = {
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    get length() {
      return map.size;
    },
    key: (_index: number) => null,
  };
  (globalThis as typeof globalThis & { localStorage: typeof storage }).localStorage =
    storage;
  return map;
}

describe('sales billing portal storage', () => {
  let map: Map<string, string>;

  beforeEach(() => {
    map = installWebLocalStorage();
  });

  afterEach(() => {
    map.clear();
  });

  it('lists saved documents from numera_docs', async () => {
    map.set(
      DOCS_KEY,
      JSON.stringify([
        {
          id: 'doc-1',
          type: 'INVOICE',
          number: '1001',
          clientName: 'Acme Corp',
          items: [{ id: '1', description: 'Work', quantity: 1, rate: 100 }],
        },
      ]),
    );

    const { docs } = await loadSalesBillingToolsBootstrap();
    assert.equal(docs.length, 1);
    assert.equal(formatRecentDocumentRow(docs[0]), 'INVOICE #1001 - Acme Corp');
    assert.deepEqual(await getDocuments(), docs);
  });

  it('reads business profile from numera setting and Solventless fallback', async () => {
    map.set(
      'numera_setting_business_profile',
      JSON.stringify({
        name: 'Numera LLC',
        address: '1 Main',
        email: 'a@b.co',
        phone: '555',
      }),
    );
    let boot = await loadSalesBillingToolsBootstrap();
    assert.equal(boot.savedProfile?.name, 'Numera LLC');

    map.delete('numera_setting_business_profile');
    map.set(
      SOLVENTLESS_SETTING_BUSINESS_PROFILE_KEY,
      JSON.stringify({
        name: 'Solventless Co',
        address: '2 Oak',
        email: 'c@d.co',
        phone: '444',
      }),
    );
    boot = await loadSalesBillingToolsBootstrap();
    assert.equal(boot.savedProfile?.name, 'Solventless Co');
    assert.equal(await getSetting('business_profile'), map.get(SOLVENTLESS_SETTING_BUSINESS_PROFILE_KEY));
  });

  it('does not write default profile when none is saved', async () => {
    await loadSalesBillingToolsBootstrap();
    assert.equal(map.get('numera_setting_business_profile'), undefined);
    assert.equal(map.get(SOLVENTLESS_SETTING_BUSINESS_PROFILE_KEY), undefined);
  });

  it('persists budget targets through saveSnapshot autosave path', async () => {
    const data = createEmptyBusinessData();
    data.targets = { arTarget: 12000, apTarget: 4000, creditTarget: 2000 };
    await saveSnapshot(data);
    const raw = map.get(WEB_DB_KEY);
    assert.ok(raw);
    const parsed = JSON.parse(raw);
    assert.equal(parsed.targets.arTarget, 12000);
  });

  it('reads documents from Solventless_docs when numera_docs is absent', async () => {
    map.set(
      SOLVENTLESS_DOCS_KEY,
      JSON.stringify([{ id: 's1', type: 'ESTIMATE', number: '9', clientName: 'Beta' }]),
    );
    const docs = await getDocuments();
    assert.equal(docs[0].id, 's1');
  });

  it('setSetting writes only numera_setting keys', async () => {
    await setSetting('business_profile', JSON.stringify({ name: 'Saved', address: '', email: '', phone: '' }));
    assert.ok(map.get('numera_setting_business_profile'));
    assert.equal(map.get(SOLVENTLESS_SETTING_BUSINESS_PROFILE_KEY), undefined);
  });
});