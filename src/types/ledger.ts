export type TransactionType = 'gold_given' | 'gold_received';

export interface Customer {
  id: string;
  full_name: string;
  nic_number: string;
  nic_normalized: string;
  phone: string;
  created_at: string;
  updated_at: string;
}

export interface LedgerTransaction {
  id: string;
  customer_id: string;
  transaction_type: TransactionType;
  item_name: string;
  weight_grams: number;
  weight_tola: number;
  purity: string;
  amount_rs: number;
  interest_rate: number;
  transaction_date: string;
  notes: string;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  customers?: Pick<Customer, 'id' | 'full_name' | 'nic_number' | 'phone'>;
}

export interface LedgerSummary {
  totalGivenGrams: number;
  totalGivenTola: number;
  totalReceivedGrams: number;
  totalReceivedTola: number;
  balanceGrams: number;
  balanceTola: number;
  totalGivenRs: number;
  totalReceivedRs: number;
  balanceRs: number;
  transactionCount: number;
}

export interface CustomerWithSummary extends Customer {
  summary: LedgerSummary;
  lastTransactionDate: string | null;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
