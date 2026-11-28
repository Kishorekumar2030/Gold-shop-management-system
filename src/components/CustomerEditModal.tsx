import { Loader2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { formatNicInput } from '../lib/gold';
import { updateCustomerProfile } from '../lib/ledgerService';
import type { Customer } from '../types/ledger';

interface CustomerEditModalProps {
  open: boolean;
  customer: Customer | null;
  onClose: () => void;
  onSaved: (updated: Customer) => void;
  onError: (msg: string) => void;
}

export function CustomerEditModal({
  open,
  customer,
  onClose,
  onSaved,
  onError,
}: CustomerEditModalProps) {
  const [fullName, setFullName] = useState('');
  const [nicNumber, setNicNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && customer) {
      setFullName(customer.full_name);
      setNicNumber(customer.nic_number);
      setPhone(customer.phone);
    }
  }, [open, customer]);

  if (!open || !customer) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!customer) return;

    if (!fullName.trim() || !nicNumber.trim() || !phone.trim()) {
      onError('Full name, CNIC number, and mobile number are required.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateCustomerProfile(customer.id, {
        full_name: fullName,
        nic_number: nicNumber,
        phone,
      });
      onSaved(updated);
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update customer profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-customer-title"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0D1422] text-slate-200 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0A101D] px-6 py-4">
          <h2 id="edit-customer-title" className="font-display text-base font-semibold text-white">
            Edit Customer Profile
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close edit customer modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div>
            <label htmlFor="edit-cust-name" className="block text-xs font-medium text-slate-300">
              Customer Name
            </label>
            <input
              id="edit-cust-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2 text-sm text-white focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-cust-nic" className="block text-xs font-medium text-slate-300">
              CNIC Number
            </label>
            <input
              id="edit-cust-nic"
              type="text"
              required
              value={nicNumber}
              onChange={(e) => setNicNumber(formatNicInput(e.target.value))}
              className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2 font-mono text-sm text-white focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="edit-cust-phone" className="block text-xs font-medium text-slate-300">
              Mobile Number
            </label>
            <input
              id="edit-cust-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-700/80 bg-[#070B14] px-3.5 py-2 font-mono text-sm text-white focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-[#131C2E] px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-4 py-2 text-sm font-semibold text-[#070B14] hover:brightness-105 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
