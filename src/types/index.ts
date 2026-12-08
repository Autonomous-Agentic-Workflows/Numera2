
export interface FinancialItem {
  id: string;
  name: string;
  amount: number;
}

export enum AccountType {
  CHECKING = 'Checking',
  SAVINGS = 'Savings',
  CREDIT = 'Credit'
}

export interface BankAccount extends FinancialItem {
  bankName: string;
  type: AccountType;
}

export interface Transaction extends FinancialItem {
  type: 'INCOME' | 'EXPENSE';
  date_occurred: string;
  linkedDocId?: string;
}

export interface BudgetTargets {
  arTarget: number;
  apTarget: number;
  creditTarget: number;
}

export interface BusinessProfile {
  name: string;
  address: string;
  email: string;
  phone: string;
}

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
}

export interface PricingItem {
  id: string;
  name: string;
  supplierCost: number;
  freightCost: number;
  markupPercent: number;
}

export interface BusinessDocument {
  id: string;
  [key: string]: unknown;
}

export interface BusinessData {
  transactions: Transaction[];
  accounts: BankAccount[];
  monthlyOverhead: FinancialItem[];
  annualOverhead: FinancialItem[];
  targets: BudgetTargets;
  pricingSheet: PricingItem[];
}

export interface CalculationResult {
  totalAR: number;
  totalAP: number;
  totalCredit: number;
  totalBank: number;
  bankBreakdown: Record<string, number>;
  netReceivables: number;
  netBank: number;
  bne: number;
  bneFormulaStr: string;
}

export interface Category {
  id: string;
  name: string;
  icon_name?: string;
  budget_limit?: number;
  is_system_default: boolean;
}

export interface HistoryRecord {
  id: string;
  date: string;
  bne: number;
  assets: number;
  liabilities: number;
}

export type RecurringFrequency =
  | 'daily'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'annually';

export interface RecurringTransaction {
  id: string;
  name: string;
  amount: number;
  type: 'INCOME' | 'EXPENSE';
  frequency: RecurringFrequency;
  startDate: string;
  nextOccurrence: string;
  isActive: boolean;
  autoAdd: boolean;
  lastProcessed?: string;
}

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string;
}