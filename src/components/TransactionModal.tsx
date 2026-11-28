import { CheckCircle2, Loader2, UserPlus, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  formatCurrencyRs,
  formatNicInput,
  GRAMS_PER_TOLA,
  gramsToTola,
  normalizeNic,
  tolaToGrams,
} from '../lib/gold';
import { findCustomerByNicExact, saveTransactionEntry } from '../lib/ledgerService';
import type { Customer, LedgerTransaction, TransactionType } from '../types/ledger';

interface TransactionModalProps {
  open: boolean;
  initialCustomer?: Customer | null;
  initialNic?: string;
  editingTransaction?: LedgerTransaction | null;
  onClose: () => void;
  onSaved: (result: {
    customer: Customer;
    transaction: LedgerTransaction;
    createdNewCustomer: boolean;
    isEdit: boolean;
  }) => void;
  onError: (message: string) => void;
}

const PURITY_OPTIONS = ['24K', '22K', '21K', '18K', '14K'];

export function TransactionModal({
  open,
  initialCustomer = null,
  initialNic = '',
  editingTransaction = null,
  onClose,
  onSaved,
  onError,
}: TransactionModalProps) {
  const isEditing = Boolean(editingTransaction);

  const [nicNumber, setNicNumber] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [itemName, setItemName] = useState('');
  const [transactionType, setTransactionType] = useState<TransactionType>('gold_given');
  const [amountRsInput, setAmountRsInput] = useState('');
  const [interestRateInput, setInterestRateInput] = useState('');
  const [gramsInput, setGramsInput] = useState('');
  const [tolaInput, setTolaInput] = useState('');
  const [purity, setPurity] = useState('22K');
  const [customPurity, setCustomPurity] = useState('');
  const [transactionDate, setTransactionDate] = useState('');
  const [notes, setNotes] = useState('');

  const [matchedCustomer, setMatchedCustomer] = useState<Customer | null>(null);
  const [checkingNic, setCheckingNic] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    const today = new Date().toISOString().slice(0, 10);

    if (editingTransaction) {
      const cust = initialCustomer ?? editingTransaction.customers;
      setNicNumber(cust?.nic_number ?? '');
      setFullName(cust?.full_name ?? '');
      setPhone(cust?.phone ?? '');
      setMatchedCustomer((cust as Customer) ?? null);
      setItemName(editingTransaction.item_name ?? '');
      setTransactionType(editingTransaction.transaction_type);
      setAmountRsInput(
        editingTransaction.amount_rs > 0 ? String(editingTransaction.amount_rs) : ''
      );
      setInterestRateInput(
        editingTransaction.interest_rate > 0 ? String(editingTransaction.interest_rate) : ''
      );
      setGramsInput(
        editingTransaction.weight_grams > 0 ? String(editingTransaction.weight_grams) : ''
      );
      setTolaInput(
        editingTransaction.weight_tola > 0 ? String(editingTransaction.weight_tola) : ''
      );
      if (PURITY_OPTIONS.includes(editingTransaction.purity)) {
        setPurity(editingTransaction.purity);
        setCustomPurity('');
      } else {
        setPurity('Other');
        setCustomPurity(editingTransaction.purity);
      }
      setTransactionDate(editingTransaction.transaction_date);
      setNotes(editingTransaction.notes ?? '');
      return;
    }

    if (initialCustomer) {
      setNicNumber(initialCustomer.nic_number);
      setFullName(initialCustomer.full_name);
      setPhone(initialCustomer.phone);
      setMatchedCustomer(initialCustomer);
    } else {
      setNicNumber(initialNic ? formatNicInput(initialNic) : '');
      setFullName('');
      setPhone('');
      setMatchedCustomer(null);
    }

    setItemName('');
    setTransactionType('gold_given');
    setAmountRsInput('');
    setInterestRateInput('');
    setGramsInput('');
    setTolaInput('');
    setPurity('22K');
    setCustomPurity('');
    setTransactionDate(today);
    setNotes('');
  }, [open, initialCustomer, initialNic, editingTransaction]);

  useEffect(() => {
    if (!open || isEditing) return;

    const normalized = normalizeNic(nicNumber);
    if (normalized.length < 5) {
      setMatchedCustomer(null);
      return;
    }

    if (initialCustomer && normalizeNic(initialCustomer.nic_number) === normalized) {
      setMatchedCustomer(initialCustomer);
      return;
    }

    let cancelled = false;
    setCheckingNic(true);
    const timer = window.setTimeout(async () => {
      try {
        const existing = await findCustomerByNicExact(nicNumber);
        if (cancelled) return;
        setMatchedCustomer(existing);
        if (existing) {
          setFullName(existing.full_name);
          setPhone(existing.phone);
        }
      } catch {
        // Ignore lookup error silently while typing
      } finally {
        if (!cancelled) setCheckingNic(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [nicNumber, open, isEditing, initialCustomer]);

  if (!open) return null;

  function handleGramsChange(val: string) {
    setGramsInput(val);
    const num = Number.parseFloat(val);
    if (!val.trim()) {
      setTolaInput('');
      return;
    }
    if (Number.isFinite(num) && num >= 0) {
      setTolaInput(String(gramsToTola(num)));
    }
  }

  function handleTolaChange(val: string) {
    setTolaInput(val);
    const num = Number.parseFloat(val);
    if (!val.trim()) {
      setGramsInput('');
      return;
    }
    if (Number.isFinite(num) && num >= 0) {
      setGramsInput(String(tolaToGrams(num)));
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    const parsedGrams = gramsInput.trim() ? Number.parseFloat(gramsInput) : 0;
    const parsedTola = tolaInput.trim() ? Number.parseFloat(tolaInput) : 0;
    const parsedRs = amountRsInput.trim() ? Number.parseFloat(amountRsInput) : 0;
    const parsedInterest = interestRateInput.trim() ? Number.parseFloat(interestRateInput) : 0;
    const finalPurity = purity === 'Other' ? customPurity.trim() : purity;

    if (!fullName.trim() || !nicNumber.trim() || !phone.trim()) {
      onError('Please enter Customer Name, CNIC, and Mobile Number.');
      return;
    }
    if (!itemName.trim()) {
      onError('Please enter the Item Name (e.g., Gold Ring, Bangles, Chain).');
      return;
    }
    if (
      (!Number.isFinite(parsedGrams) || parsedGrams <= 0) &&
      (!Number.isFinite(parsedRs) || parsedRs <= 0)
    ) {
      onError('Please enter either an Amount (Rs) or a Gold Weight (Grams / Tola).');
      return;
    }
    if (!Number.isFinite(parsedInterest) || parsedInterest < 0) {
      onError('Interest % cannot be negative.');
      return;
    }
    if (!transactionDate) {
      onError('Please select a date.');
      return;
    }

    setSaving(true);
    try {
      const result = await saveTransactionEntry({
        transactionId: editingTransaction?.id,
        full_name: fullName,
        nic_number: nicNumber,
        phone,
        item_name: itemName,
        transaction_type: transactionType,
        weight_grams: Number.isFinite(parsedGrams) && parsedGrams > 0 ? parsedGrams : 0,
        weight_tola:
          Number.isFinite(parsedTola) && parsedTola > 0
            ? parsedTola
            : parsedGrams > 0
              ? gramsToTola(parsedGrams)
              : 0,
        purity: finalPurity || '22K',
        amount_rs: Number.isFinite(parsedRs) && parsedRs > 0 ? parsedRs : 0,
        interest_rate: Number.isFinite(parsedInterest) && parsedInterest >= 0 ? parsedInterest : 0,
        transaction_date: transactionDate,
        notes,
      });

      onSaved({ ...result, isEdit: isEditing });
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save record.');
    } finally {
      setSaving(false);
    }
  }

  const customerLocked = isEditing || Boolean(matchedCustomer);
  const parsedRsPreview = Number.parseFloat(amountRsInput);
  const parsedInterestPreview = Number.parseFloat(interestRateInput);
  const monthlyInterestPreview =
    Number.isFinite(parsedRsPreview) &&
    parsedRsPreview > 0 &&
    Number.isFinite(parsedInterestPreview) &&
    parsedInterestPreview > 0
      ? (parsedRsPreview * parsedInterestPreview) / 100
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0D1422] text-slate-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A101D] px-6 py-4">
          <div>
            <h2 id="tx-modal-title" className="font-display text-base font-semibold text-white">
              {isEditing ? 'Edit Ledger Entry' : 'New Customer / Ledger Entry'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              {isEditing
                ? 'Update item, rupees, interest %, gold weight, date, or notes.'
                : 'Enter an existing CNIC to add under the same customer without duplicating their profile.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* CNIC & Customer Profile */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="tx-nic" className="block text-xs font-medium text-slate-300">
                  CNIC Number
                </label>
                {checkingNic && (
                  <span className="inline-flex items-center gap-1 text-xs text-amber-300">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Checking registry...
                  </span>
                )}
              </div>
              <input
                id="tx-nic"
                type="text"
                required
                disabled={isEditing}
                value={nicNumber}
                onChange={(e) => setNicNumber(formatNicInput(e.target.value))}
                placeholder="42101-1234567-1"
                className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none disabled:bg-slate-900 disabled:text-slate-400"
              />
            </div>

            {!isEditing && normalizeNic(nicNumber).length >= 5 && !checkingNic && (
              <div
                className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs ${
                  matchedCustomer
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-700/80 bg-[#131C2E] text-slate-300'
                }`}
              >
                {matchedCustomer ? (
                  <>
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <div>
                      <span className="font-semibold text-emerald-300">Existing Customer Matched:</span>{' '}
                      {matchedCustomer.full_name} ({matchedCustomer.phone}). Entry will be added to their ledger.
                    </div>
                  </>
                ) : (
                  <>
                    <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                    <div>
                      New customer profile will be created under this CNIC number.
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tx-fullname" className="block text-xs font-medium text-slate-300">
                  Customer Name
                </label>
                <input
                  id="tx-fullname"
                  type="text"
                  required
                  disabled={customerLocked}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rajesh Kumar"
                  className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none disabled:bg-slate-900 disabled:text-slate-400"
                />
              </div>

              <div>
                <label htmlFor="tx-phone" className="block text-xs font-medium text-slate-300">
                  Mobile Number
                </label>
                <input
                  id="tx-phone"
                  type="tel"
                  required
                  disabled={customerLocked}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none disabled:bg-slate-900 disabled:text-slate-400"
                />
              </div>
            </div>
          </div>

          {/* Item Name & Date */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-800 pt-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-item" className="block text-xs font-medium text-slate-300">
                Item Name
              </label>
              <input
                id="tx-item"
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Gold Ring, Bangles, Chain"
                className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium text-slate-300">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
              />
            </div>
          </div>

          {/* Transaction Type Segmented Control */}
          <div>
            <span className="block text-xs font-medium text-slate-300">
              Transaction Type
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-[#070B14] p-1">
              <button
                type="button"
                onClick={() => setTransactionType('gold_given')}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  transactionType === 'gold_given'
                    ? 'bg-gradient-to-b from-[#F3D37A] to-[#C8962E] text-[#070B14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Given (Debit)
              </button>
              <button
                type="button"
                onClick={() => setTransactionType('gold_received')}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  transactionType === 'gold_received'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Received / Settled
              </button>
            </div>
          </div>

          {/* Rs & Interest % */}
          <div className="space-y-2 border-t border-slate-800 pt-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="tx-rs" className="block text-xs font-medium text-slate-300">
                  Amount (Rs)
                </label>
                <input
                  id="tx-rs"
                  type="number"
                  step="any"
                  min="0"
                  value={amountRsInput}
                  onChange={(e) => setAmountRsInput(e.target.value)}
                  placeholder="e.g. 50000"
                  className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="tx-interest" className="block text-xs font-medium text-slate-300">
                  Interest %
                </label>
                <input
                  id="tx-interest"
                  type="number"
                  step="any"
                  min="0"
                  value={interestRateInput}
                  onChange={(e) => setInterestRateInput(e.target.value)}
                  placeholder="e.g. 2.5"
                  className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2.5 font-mono text-sm text-white tabular-nums placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
                />
              </div>
            </div>

            {monthlyInterestPreview > 0 && (
              <p className="font-mono text-xs text-amber-300 tabular-nums">
                Interest preview at {parsedInterestPreview}%: {formatCurrencyRs(monthlyInterestPreview)}
              </p>
            )}
          </div>

          {/* Gold Weight (Grams & Tola synced) & Purity */}
          <div className="space-y-2 border-t border-slate-800 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Gold Weight (Grams / Tola) &amp; Purity
              </span>
              <span className="font-mono text-[11px] text-slate-400">
                1 Tola = {GRAMS_PER_TOLA} g
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="tx-grams" className="block text-[11px] text-slate-400">
                  Weight (Grams)
                </label>
                <input
                  id="tx-grams"
                  type="number"
                  step="any"
                  min="0"
                  value={gramsInput}
                  onChange={(e) => handleGramsChange(e.target.value)}
                  placeholder="0.000"
                  className="mt-1 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3 py-2.5 font-mono text-sm text-white tabular-nums placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tx-tola" className="block text-[11px] text-slate-400">
                  Weight (Tola)
                </label>
                <input
                  id="tx-tola"
                  type="number"
                  step="any"
                  min="0"
                  value={tolaInput}
                  onChange={(e) => handleTolaChange(e.target.value)}
                  placeholder="0.000"
                  className="mt-1 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3 py-2.5 font-mono text-sm text-white tabular-nums placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="tx-purity" className="block text-[11px] text-slate-400">
                  Purity
                </label>
                <select
                  id="tx-purity"
                  value={purity}
                  onChange={(e) => setPurity(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3 py-2.5 text-sm text-white focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
                >
                  {PURITY_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {purity === 'Other' && (
              <input
                type="text"
                required
                value={customPurity}
                onChange={(e) => setCustomPurity(e.target.value)}
                placeholder="Specify custom purity (e.g. 995 Fine / 20K)"
                className="mt-2 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3 py-2 text-xs text-white focus:border-amber-400/80 focus:outline-none"
              />
            )}
          </div>

          {/* Notes / Remarks */}
          <div>
            <label htmlFor="tx-notes" className="block text-xs font-medium text-slate-300">
              Notes / Remarks
            </label>
            <textarea
              id="tx-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional remarks or invoice details"
              className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-slate-700 bg-[#131C2E] px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-5 py-2 text-sm font-semibold text-[#070B14] transition-all hover:brightness-105 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? 'Update Record' : 'Save Record Securely'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
