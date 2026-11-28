import { supabase } from './supabase';
import { calculateLedgerSummary, formatNicInput, normalizeNic } from './gold';
import type {
  Customer,
  CustomerWithSummary,
  LedgerTransaction,
  TransactionType,
} from '../types/ledger';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured. Paste SUPABASE_URL and SUPABASE_ANON_KEY in src/lib/supabase.ts.');
  }
  return supabase;
}

async function requireAuthenticatedUserId(): Promise<string> {
  const client = requireClient();
  const {
    data: { session },
    error,
  } = await client.auth.getSession();

  if (error) throw new Error(error.message);
  if (!session?.user) {
    throw new Error('Authentication required. Please sign in as admin.');
  }
  return session.user.id;
}

export interface NicSearchResult {
  customer: Customer | null;
  transactions: LedgerTransaction[];
  suggestions: Customer[];
}

export async function searchCustomerByNic(rawNic: string): Promise<NicSearchResult> {
  await requireAuthenticatedUserId();
  const client = requireClient();
  const normalized = normalizeNic(rawNic);

  if (!normalized) {
    return { customer: null, transactions: [], suggestions: [] };
  }

  const { data: exactCustomer, error: exactErr } = await client
    .from('customers')
    .select('*')
    .eq('nic_normalized', normalized)
    .maybeSingle();

  if (exactErr) throw new Error(exactErr.message);

  if (exactCustomer) {
    const { data: txData, error: txErr } = await client
      .from('transactions')
      .select('*')
      .eq('customer_id', exactCustomer.id)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (txErr) throw new Error(txErr.message);

    return {
      customer: exactCustomer as Customer,
      transactions: (txData ?? []).map(mapTransactionRow),
      suggestions: [],
    };
  }

  const { data: partialMatches, error: partialErr } = await client
    .from('customers')
    .select('*')
    .ilike('nic_normalized', `%${normalized}%`)
    .order('full_name', { ascending: true })
    .limit(8);

  if (partialErr) throw new Error(partialErr.message);

  return {
    customer: null,
    transactions: [],
    suggestions: (partialMatches ?? []) as Customer[],
  };
}

export async function findCustomerByNicExact(rawNic: string): Promise<Customer | null> {
  await requireAuthenticatedUserId();
  const client = requireClient();
  const normalized = normalizeNic(rawNic);
  if (!normalized) return null;

  const { data, error } = await client
    .from('customers')
    .select('*')
    .eq('nic_normalized', normalized)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data as Customer | null) ?? null;
}

export async function fetchCustomerLedgerById(customerId: string): Promise<{
  customer: Customer | null;
  transactions: LedgerTransaction[];
}> {
  await requireAuthenticatedUserId();
  const client = requireClient();

  const { data: customer, error: custErr } = await client
    .from('customers')
    .select('*')
    .eq('id', customerId)
    .maybeSingle();

  if (custErr) throw new Error(custErr.message);
  if (!customer) return { customer: null, transactions: [] };

  const { data: txData, error: txErr } = await client
    .from('transactions')
    .select('*')
    .eq('customer_id', customer.id)
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (txErr) throw new Error(txErr.message);

  return {
    customer: customer as Customer,
    transactions: (txData ?? []).map(mapTransactionRow),
  };
}

export async function fetchAllCustomersWithSummary(): Promise<CustomerWithSummary[]> {
  await requireAuthenticatedUserId();
  const client = requireClient();

  const [custRes, txRes] = await Promise.all([
    client.from('customers').select('*').order('full_name', { ascending: true }),
    client
      .from('transactions')
      .select('*')
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false }),
  ]);

  if (custRes.error) throw new Error(custRes.error.message);
  if (txRes.error) throw new Error(txRes.error.message);

  const customers = (custRes.data ?? []) as Customer[];
  const transactions = (txRes.data ?? []).map(mapTransactionRow);

  const txByCustomer = new Map<string, LedgerTransaction[]>();
  for (const tx of transactions) {
    const list = txByCustomer.get(tx.customer_id) ?? [];
    list.push(tx);
    txByCustomer.set(tx.customer_id, list);
  }

  return customers.map((customer) => {
    const custTx = txByCustomer.get(customer.id) ?? [];
    return {
      ...customer,
      summary: calculateLedgerSummary(custTx),
      lastTransactionDate: custTx.length > 0 ? custTx[0].transaction_date : null,
    };
  });
}

export async function fetchRecentTransactions(limit = 60): Promise<LedgerTransaction[]> {
  await requireAuthenticatedUserId();
  const client = requireClient();

  const { data, error } = await client
    .from('transactions')
    .select('*, customers(id, full_name, nic_number, phone)')
    .order('transaction_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapTransactionRow);
}

export interface SaveTransactionInput {
  transactionId?: string;
  full_name: string;
  nic_number: string;
  phone: string;
  item_name: string;
  transaction_type: TransactionType;
  weight_grams: number;
  weight_tola: number;
  purity: string;
  amount_rs: number;
  interest_rate: number;
  transaction_date: string;
  notes: string;
}

export async function saveTransactionEntry(
  input: SaveTransactionInput
): Promise<{ customer: Customer; transaction: LedgerTransaction; createdNewCustomer: boolean }> {
  const userId = await requireAuthenticatedUserId();
  const client = requireClient();

  const trimmedName = input.full_name.trim();
  const formattedNic = formatNicInput(input.nic_number);
  const normalized = normalizeNic(formattedNic);
  const trimmedPhone = input.phone.trim();
  const trimmedItem = input.item_name.trim();

  if (!trimmedName || !normalized || !trimmedPhone) {
    throw new Error('Customer name, CNIC number, and mobile number are required.');
  }

  const grams = Number.isFinite(input.weight_grams) && input.weight_grams > 0 ? input.weight_grams : 0;
  const tola = Number.isFinite(input.weight_tola) && input.weight_tola > 0 ? input.weight_tola : 0;
  const amountRs = Number.isFinite(input.amount_rs) && input.amount_rs > 0 ? input.amount_rs : 0;
  const interestRate =
    Number.isFinite(input.interest_rate) && input.interest_rate >= 0 ? input.interest_rate : 0;

  if (grams <= 0 && amountRs <= 0) {
    throw new Error('Please enter either a Gold Weight (Grams/Tola) or an Amount in Rs.');
  }

  if (input.transactionId) {
    const { data: updatedTx, error: txUpdateErr } = await client
      .from('transactions')
      .update({
        item_name: trimmedItem,
        transaction_type: input.transaction_type,
        weight_grams: Number(grams.toFixed(4)),
        weight_tola: Number(tola.toFixed(4)),
        purity: input.purity.trim() || '22K',
        amount_rs: Number(amountRs.toFixed(2)),
        interest_rate: Number(interestRate.toFixed(2)),
        transaction_date: input.transaction_date,
        notes: input.notes.trim(),
      })
      .eq('id', input.transactionId)
      .select('*, customers(*)')
      .single();

    if (txUpdateErr) throw new Error(txUpdateErr.message);

    const cust = updatedTx.customers as Customer;
    return {
      customer: cust,
      transaction: mapTransactionRow(updatedTx),
      createdNewCustomer: false,
    };
  }

  const existingCustomer = await findCustomerByNicExact(formattedNic);
  let targetCustomer: Customer;
  let createdNewCustomer = false;

  if (existingCustomer) {
    targetCustomer = existingCustomer;
  } else {
    const { data: insertedCust, error: custInsertErr } = await client
      .from('customers')
      .insert({
        full_name: trimmedName,
        nic_number: formattedNic,
        nic_normalized: normalized,
        phone: trimmedPhone,
      })
      .select('*')
      .single();

    if (custInsertErr) throw new Error(custInsertErr.message);
    targetCustomer = insertedCust as Customer;
    createdNewCustomer = true;
  }

  const { data: insertedTx, error: txInsertErr } = await client
    .from('transactions')
    .insert({
      customer_id: targetCustomer.id,
      item_name: trimmedItem,
      transaction_type: input.transaction_type,
      weight_grams: Number(grams.toFixed(4)),
      weight_tola: Number(tola.toFixed(4)),
      purity: input.purity.trim() || '22K',
      amount_rs: Number(amountRs.toFixed(2)),
      interest_rate: Number(interestRate.toFixed(2)),
      transaction_date: input.transaction_date,
      notes: input.notes.trim(),
      created_by: userId,
    })
    .select('*')
    .single();

  if (txInsertErr) throw new Error(txInsertErr.message);

  return {
    customer: targetCustomer,
    transaction: mapTransactionRow(insertedTx),
    createdNewCustomer,
  };
}

export async function updateCustomerProfile(
  customerId: string,
  payload: { full_name: string; nic_number: string; phone: string }
): Promise<Customer> {
  await requireAuthenticatedUserId();
  const client = requireClient();

  const formattedNic = formatNicInput(payload.nic_number);
  const normalized = normalizeNic(formattedNic);

  const { data, error } = await client
    .from('customers')
    .update({
      full_name: payload.full_name.trim(),
      nic_number: formattedNic,
      nic_normalized: normalized,
      phone: payload.phone.trim(),
    })
    .eq('id', customerId)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as Customer;
}

export async function deleteTransactionById(transactionId: string): Promise<void> {
  await requireAuthenticatedUserId();
  const client = requireClient();

  const { error } = await client.from('transactions').delete().eq('id', transactionId);
  if (error) throw new Error(error.message);
}

export async function deleteCustomerById(customerId: string): Promise<void> {
  await requireAuthenticatedUserId();
  const client = requireClient();

  const { error } = await client.from('customers').delete().eq('id', customerId);
  if (error) throw new Error(error.message);
}

function mapTransactionRow(row: Record<string, unknown>): LedgerTransaction {
  return {
    id: String(row.id),
    customer_id: String(row.customer_id),
    transaction_type: row.transaction_type as TransactionType,
    item_name: typeof row.item_name === 'string' ? row.item_name : '',
    weight_grams: Number(row.weight_grams ?? 0),
    weight_tola: Number(row.weight_tola ?? 0),
    purity: typeof row.purity === 'string' && row.purity ? row.purity : '22K',
    amount_rs: Number(row.amount_rs ?? 0),
    interest_rate: Number(row.interest_rate ?? 0),
    transaction_date: String(row.transaction_date),
    notes: typeof row.notes === 'string' ? row.notes : '',
    created_by: typeof row.created_by === 'string' ? row.created_by : null,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    customers: row.customers as LedgerTransaction['customers'],
  };
}
