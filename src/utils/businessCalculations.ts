import { Decimal } from 'decimal.js';
import {
  AccountType,
  BankAccount,
  BusinessData,
  CalculationResult,
  FinancialItem,
  Transaction,
} from '@/types';

function sumItems(items: { amount: number }[]): Decimal {
  return items.reduce(
    (acc, item) => acc.plus(new Decimal(item.amount || 0)),
    new Decimal(0),
  );
}

/**
 * Matches legacy root App.tsx AP / BNE logic: one-off AP + monthly + annual overhead.
 */
export function calculateBusinessMetrics(
  data: BusinessData,
  useStrictFormula: boolean,
): CalculationResult {
  const accountsReceivable = data.transactions.filter((t) => t.type === 'INCOME');
  const accountsPayable = data.transactions.filter((t) => t.type === 'EXPENSE');
  const bankAccounts = data.accounts.filter((a) => a.type !== AccountType.CREDIT);
  const creditCards = data.accounts.filter((a) => a.type === AccountType.CREDIT);

  const totalAR = sumItems(accountsReceivable);
  const totalOneOffAP = sumItems(accountsPayable);
  const totalMonthlyAP = sumItems(data.monthlyOverhead || []);
  const totalAnnualAP = sumItems(data.annualOverhead || []);
  const totalAP = totalOneOffAP.plus(totalMonthlyAP).plus(totalAnnualAP);

  const totalCredit = sumItems(creditCards);
  const totalBank = sumItems(bankAccounts);

  const bankBreakdown: Record<string, number> = {};
  bankAccounts.forEach((acc) => {
    const name = acc.bankName || 'Other';
    const current = new Decimal(bankBreakdown[name] || 0);
    bankBreakdown[name] = current.plus(acc.amount || 0).toNumber();
  });

  const netReceivables = totalAR.minus(totalAP);
  const netBank = totalBank.minus(totalCredit);

  const bneStrict = netReceivables.minus(netBank);
  const bneEquity = netReceivables.plus(netBank);
  const bne = useStrictFormula ? bneStrict : bneEquity;
  const operator = useStrictFormula ? '-' : '+';

  return {
    totalAR: totalAR.toNumber(),
    totalAP: totalAP.toNumber(),
    totalCredit: totalCredit.toNumber(),
    totalBank: totalBank.toNumber(),
    bankBreakdown,
    netReceivables: netReceivables.toNumber(),
    netBank: netBank.toNumber(),
    bne: bne.toNumber(),
    bneFormulaStr: `(AR - AP) ${operator} (B - C)`,
  };
}

export function splitBusinessLists(data: BusinessData): {
  accountsReceivable: Transaction[];
  accountsPayable: Transaction[];
  bankAccounts: BankAccount[];
  creditCards: BankAccount[];
  monthlyOverhead: FinancialItem[];
  annualOverhead: FinancialItem[];
} {
  return {
    accountsReceivable: data.transactions.filter((t) => t.type === 'INCOME'),
    accountsPayable: data.transactions.filter((t) => t.type === 'EXPENSE'),
    bankAccounts: data.accounts.filter((a) => a.type !== AccountType.CREDIT),
    creditCards: data.accounts.filter((a) => a.type === AccountType.CREDIT),
    monthlyOverhead: data.monthlyOverhead || [],
    annualOverhead: data.annualOverhead || [],
  };
}