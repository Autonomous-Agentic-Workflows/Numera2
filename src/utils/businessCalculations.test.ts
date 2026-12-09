import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AccountType } from '../types';
import { createEmptyBusinessData } from '../services/webSnapshotStorage';
import { calculateBusinessMetrics } from './businessCalculations';

describe('calculateBusinessMetrics overhead', () => {
  it('includes monthly and annual overhead in totalAP and BNE', () => {
    const data = {
      ...createEmptyBusinessData(),
      transactions: [
        { id: 'ar', name: 'AR', amount: 1000, type: 'INCOME' as const, date_occurred: '' },
        { id: 'ap', name: 'AP', amount: 100, type: 'EXPENSE' as const, date_occurred: '' },
      ],
      monthlyOverhead: [{ id: 'm', name: 'Rent', amount: 200 }],
      annualOverhead: [{ id: 'y', name: 'Tax', amount: 1200 }],
      accounts: [
        { id: 'b', name: 'Bank', bankName: 'Chase', type: AccountType.CHECKING, amount: 5000 },
      ],
    };

    const metrics = calculateBusinessMetrics(data, false);
    assert.equal(metrics.totalAP, 100 + 200 + 1200);
    assert.equal(metrics.totalAR, 1000);
    assert.equal(metrics.netReceivables, 1000 - metrics.totalAP);
    assert.equal(
      metrics.bne,
      metrics.netReceivables + metrics.totalBank - metrics.totalCredit,
    );
  });
});