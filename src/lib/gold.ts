import type { LedgerSummary, LedgerTransaction } from '../types/ledger';

// Standard South Asian bullion conversion: 1 Tola = 11.664 Grams
export const GRAMS_PER_TOLA = 11.664;

export function gramsToTola(grams: number): number {
  if (!Number.isFinite(grams) || grams <= 0) return 0;
  return Number((grams / GRAMS_PER_TOLA).toFixed(4));
}

export function tolaToGrams(tola: number): number {
  if (!Number.isFinite(tola) || tola <= 0) return 0;
  return Number((tola * GRAMS_PER_TOLA).toFixed(4));
}

export function formatWeight(value: number, decimals = 3): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatCurrencyRs(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `Rs ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatInterestRate(rate: number): string {
  const safe = Number.isFinite(rate) ? rate : 0;
  return `${safe.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}%`;
}

export function normalizeNic(input: string): string {
  return input.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
}

export function formatNicInput(input: string): string {
  const digitsOnly = input.replace(/\D/g, '');
  // Standard 13-digit CNIC formatting: 42101-1234567-1
  if (digitsOnly.length > 0 && /^[0-9-\s]+$/.test(input.trim()) && digitsOnly.length <= 13) {
    if (digitsOnly.length <= 5) return digitsOnly;
    if (digitsOnly.length <= 12) {
      return `${digitsOnly.slice(0, 5)}-${digitsOnly.slice(5)}`;
    }
    return `${digitsOnly.slice(0, 5)}-${digitsOnly.slice(5, 12)}-${digitsOnly.slice(12, 13)}`;
  }
  return input.trim();
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function calculateLedgerSummary(transactions: LedgerTransaction[]): LedgerSummary {
  let totalGivenGrams = 0;
  let totalGivenTola = 0;
  let totalReceivedGrams = 0;
  let totalReceivedTola = 0;
  let totalGivenRs = 0;
  let totalReceivedRs = 0;

  for (const tx of transactions) {
    const grams = Number(tx.weight_grams) || 0;
    const tola = Number(tx.weight_tola) || 0;
    const rs = Number(tx.amount_rs) || 0;

    if (tx.transaction_type === 'gold_given') {
      totalGivenGrams += grams;
      totalGivenTola += tola;
      totalGivenRs += rs;
    } else {
      totalReceivedGrams += grams;
      totalReceivedTola += tola;
      totalReceivedRs += rs;
    }
  }

  return {
    totalGivenGrams,
    totalGivenTola,
    totalReceivedGrams,
    totalReceivedTola,
    balanceGrams: totalGivenGrams - totalReceivedGrams,
    balanceTola: totalGivenTola - totalReceivedTola,
    totalGivenRs,
    totalReceivedRs,
    balanceRs: totalGivenRs - totalReceivedRs,
    transactionCount: transactions.length,
  };
}
