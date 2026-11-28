import type { Session } from '@supabase/supabase-js';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  History,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  calculateLedgerSummary,
  formatCurrencyRs,
  formatDisplayDate,
  formatInterestRate,
  formatNicInput,
  formatWeight,
  normalizeNic,
} from '../lib/gold';
import {
  deleteCustomerById,
  deleteTransactionById,
  fetchAllCustomersWithSummary,
  fetchCustomerLedgerById,
  fetchRecentTransactions,
  searchCustomerByNic,
} from '../lib/ledgerService';
import { supabase } from '../lib/supabase';
import type {
  Customer,
  CustomerWithSummary,
  LedgerTransaction,
  ToastMessage,
} from '../types/ledger';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { CustomerEditModal } from './CustomerEditModal';
import { SetupGuideModal } from './SetupGuideModal';
import { TransactionModal } from './TransactionModal';

type ActiveTab = 'lookup' | 'customers' | 'recent';

interface DashboardProps {
  session: Session;
  onNotify: (toast: Omit<ToastMessage, 'id'>) => void;
  onLoggedOut: () => void;
}

export function Dashboard({ session, onNotify, onLoggedOut }: DashboardProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('lookup');

  // NIC Search State
  const [nicQuery, setNicQuery] = useState('');
  const [searchedNic, setSearchedNic] = useState('');
  const [searching, setSearching] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerTransactions, setCustomerTransactions] = useState<LedgerTransaction[]>([]);
  const [nicSuggestions, setNicSuggestions] = useState<Customer[]>([]);
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | 'gold_given' | 'gold_received'>('all');

  // Directory & Recent Feeds
  const [allCustomers, setAllCustomers] = useState<CustomerWithSummary[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [directoryFilter, setDirectoryFilter] = useState('');

  const [recentTransactions, setRecentTransactions] = useState<LedgerTransaction[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(false);

  // Modals
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalCustomer, setTxModalCustomer] = useState<Customer | null>(null);
  const [txModalInitialNic, setTxModalInitialNic] = useState('');
  const [editingTx, setEditingTx] = useState<LedgerTransaction | null>(null);

  const [editCustomerOpen, setEditCustomerOpen] = useState(false);
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'transaction'; tx: LedgerTransaction }
    | { kind: 'customer'; customer: Customer }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const loadDirectoryAndRecent = useCallback(async () => {
    setLoadingCustomers(true);
    setLoadingRecent(true);
    try {
      const [custList, recentList] = await Promise.all([
        fetchAllCustomersWithSummary(),
        fetchRecentTransactions(60),
      ]);
      setAllCustomers(custList);
      setRecentTransactions(recentList);
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Unable to load ledger data',
        description: err instanceof Error ? err.message : 'Check your Supabase tables and RLS policies.',
      });
    } finally {
      setLoadingCustomers(false);
      setLoadingRecent(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadDirectoryAndRecent();
  }, [loadDirectoryAndRecent]);

  const executeNicSearch = useCallback(
    async (rawInput: string, showNotFoundToast = false) => {
      const normalized = normalizeNic(rawInput);
      setSearchedNic(rawInput.trim());

      if (!normalized) {
        setSelectedCustomer(null);
        setCustomerTransactions([]);
        setNicSuggestions([]);
        return;
      }

      setSearching(true);
      try {
        const res = await searchCustomerByNic(rawInput);
        setSelectedCustomer(res.customer);
        setCustomerTransactions(res.transactions);
        setNicSuggestions(res.suggestions);

        if (!res.customer && res.suggestions.length === 0 && showNotFoundToast) {
          onNotify({
            type: 'info',
            title: 'No Customer Found with this NIC',
            description: `No profile matches "${rawInput.trim()}". You can create a new record below.`,
          });
        }
      } catch (err) {
        onNotify({
          type: 'error',
          title: 'Search failed',
          description: err instanceof Error ? err.message : 'Could not query Supabase.',
        });
      } finally {
        setSearching(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (activeTab !== 'lookup') return;
    const trimmed = nicQuery.trim();
    if (!trimmed) {
      setSearchedNic('');
      setSelectedCustomer(null);
      setCustomerTransactions([]);
      setNicSuggestions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      executeNicSearch(trimmed, false);
    }, 320);

    return () => window.clearTimeout(timer);
  }, [nicQuery, activeTab, executeNicSearch]);

  async function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nicQuery.trim()) return;
    await executeNicSearch(nicQuery, true);
  }

  async function openCustomerLedger(customer: Customer) {
    setActiveTab('lookup');
    setNicQuery(customer.nic_number);
    setSearchedNic(customer.nic_number);
    setTxTypeFilter('all');
    setSearching(true);
    try {
      const res = await fetchCustomerLedgerById(customer.id);
      setSelectedCustomer(res.customer);
      setCustomerTransactions(res.transactions);
      setNicSuggestions([]);
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Unable to load customer ledger',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSearching(false);
    }
  }

  function openNewEntryModal(presetCustomer: Customer | null = null, presetNic = '') {
    setEditingTx(null);
    setTxModalCustomer(presetCustomer);
    setTxModalInitialNic(presetNic);
    setTxModalOpen(true);
  }

  function openEditTransactionModal(tx: LedgerTransaction, customer?: Customer | null) {
    setEditingTx(tx);
    setTxModalCustomer(customer ?? null);
    setTxModalInitialNic('');
    setTxModalOpen(true);
  }

  async function handleTransactionSaved(result: {
    customer: Customer;
    transaction: LedgerTransaction;
    createdNewCustomer: boolean;
    isEdit: boolean;
  }) {
    onNotify({
      type: 'success',
      title: result.isEdit ? 'Transaction Updated' : 'Record Saved Securely',
      description: result.isEdit
        ? `Updated ledger entry for ${result.customer.full_name}.`
        : result.createdNewCustomer
          ? `Created profile for ${result.customer.full_name} and saved entry.`
          : `Added entry to ${result.customer.full_name}'s existing ledger.`,
    });

    await loadDirectoryAndRecent();

    if (
      activeTab === 'lookup' &&
      (!selectedCustomer || selectedCustomer.id === result.customer.id || !searchedNic)
    ) {
      await openCustomerLedger(result.customer);
    } else if (selectedCustomer && selectedCustomer.id === result.customer.id) {
      await openCustomerLedger(result.customer);
    }
  }

  async function handleCustomerProfileUpdated(updated: Customer) {
    setSelectedCustomer(updated);
    setNicQuery(updated.nic_number);
    setSearchedNic(updated.nic_number);
    onNotify({
      type: 'success',
      title: 'Customer Profile Updated',
      description: `${updated.full_name} (${updated.nic_number}) saved.`,
    });
    await loadDirectoryAndRecent();
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'transaction') {
        await deleteTransactionById(deleteTarget.tx.id);
        onNotify({
          type: 'success',
          title: 'Transaction Deleted',
          description: 'The ledger entry was permanently removed.',
        });
        if (selectedCustomer) {
          await openCustomerLedger(selectedCustomer);
        }
      } else {
        await deleteCustomerById(deleteTarget.customer.id);
        onNotify({
          type: 'success',
          title: 'Customer Deleted',
          description: `${deleteTarget.customer.full_name} and all linked entries were removed.`,
        });
        if (selectedCustomer?.id === deleteTarget.customer.id) {
          setSelectedCustomer(null);
          setCustomerTransactions([]);
          setNicQuery('');
          setSearchedNic('');
        }
      }
      await loadDirectoryAndRecent();
      setDeleteTarget(null);
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete record.',
      });
    } finally {
      setDeleting(false);
    }
  }

  async function handleLogout() {
    if (!supabase) return;
    setLoggingOut(true);
    try {
      await supabase.auth.signOut();
      onLoggedOut();
    } catch (err) {
      onNotify({
        type: 'error',
        title: 'Logout error',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setLoggingOut(false);
    }
  }

  const ledgerSummary = useMemo(
    () => calculateLedgerSummary(customerTransactions),
    [customerTransactions]
  );

  const filteredCustomerTransactions = useMemo(() => {
    if (txTypeFilter === 'all') return customerTransactions;
    return customerTransactions.filter((t) => t.transaction_type === txTypeFilter);
  }, [customerTransactions, txTypeFilter]);

  const filteredDirectory = useMemo(() => {
    const q = directoryFilter.trim().toLowerCase();
    if (!q) return allCustomers;
    const qNorm = normalizeNic(q);
    return allCustomers.filter(
      (c) =>
        c.full_name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.nic_number.toLowerCase().includes(q) ||
        (qNorm.length > 0 && c.nic_normalized.includes(qNorm))
    );
  }, [allCustomers, directoryFilter]);

  const portfolioStats = useMemo(() => {
    let totalGivenGrams = 0;
    let totalReceivedGrams = 0;
    let totalGivenRs = 0;
    let totalReceivedRs = 0;
    for (const c of allCustomers) {
      totalGivenGrams += c.summary.totalGivenGrams;
      totalReceivedGrams += c.summary.totalReceivedGrams;
      totalGivenRs += c.summary.totalGivenRs;
      totalReceivedRs += c.summary.totalReceivedRs;
    }
    return {
      customerCount: allCustomers.length,
      totalGivenRs,
      totalReceivedRs,
      outstandingGrams: totalGivenGrams - totalReceivedGrams,
      outstandingRs: totalGivenRs - totalReceivedRs,
    };
  }, [allCustomers]);

  const breadcrumbLabel =
    activeTab === 'lookup'
      ? 'Radhe Radhe Gold and Jewellery / NIC Lookup'
      : activeTab === 'customers'
        ? 'Radhe Radhe Gold and Jewellery / Customer Directory'
        : 'Radhe Radhe Gold and Jewellery / Recent Transactions';

  return (
    <div className="flex min-h-screen bg-[#070B14] text-slate-100">
      {/* Desktop Sidebar (264px) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-800/90 bg-[#0A101D] lg:flex">
        <div>
          <div className="border-b border-slate-800/90 px-6 py-5">
            <span className="block font-brand text-xl font-bold leading-snug tracking-wide text-amber-200">
              Radhe Radhe Gold and Jewellery
            </span>
          </div>

          <nav className="space-y-1 px-3 py-5" aria-label="Primary Sidebar">
            <button
              type="button"
              onClick={() => setActiveTab('lookup')}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'lookup'
                  ? 'border border-amber-400/25 bg-amber-400/10 text-amber-200'
                  : 'border border-transparent text-slate-400 hover:bg-[#131C2E] hover:text-slate-100'
              }`}
            >
              <Search className="h-4 w-4 shrink-0" />
              NIC Ledger Lookup
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('customers')}
              className={`flex w-full items-center justify-between rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'customers'
                  ? 'border border-amber-400/25 bg-amber-400/10 text-amber-200'
                  : 'border border-transparent text-slate-400 hover:bg-[#131C2E] hover:text-slate-100'
              }`}
            >
              <span className="flex items-center gap-3">
                <Users className="h-4 w-4 shrink-0" />
                Customer Directory
              </span>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {allCustomers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('recent')}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                activeTab === 'recent'
                  ? 'border border-amber-400/25 bg-amber-400/10 text-amber-200'
                  : 'border border-transparent text-slate-400 hover:bg-[#131C2E] hover:text-slate-100'
              }`}
            >
              <History className="h-4 w-4 shrink-0" />
              Recent Transactions
            </button>
          </nav>

          <div className="mx-4 mt-2 border-t border-slate-800/90 pt-5">
            <p className="px-2 text-xs font-medium text-slate-400">
              Vault Summary
            </p>
            <dl className="mt-3 space-y-2.5 px-2 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Customers</dt>
                <dd className="font-mono text-slate-200 tabular-nums">
                  {portfolioStats.customerCount}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-400">Net Gold</dt>
                <dd className="font-mono font-medium text-amber-300 tabular-nums">
                  {formatWeight(portfolioStats.outstandingGrams, 2)} g
                </dd>
              </div>
              <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                <dt className="text-slate-300">Net Rs</dt>
                <dd className="font-mono font-semibold text-amber-300 tabular-nums">
                  {formatCurrencyRs(portfolioStats.outstandingRs)}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-800/90 p-4">
          <button
            type="button"
            onClick={() => setSetupGuideOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-[#131C2E] hover:text-amber-200"
          >
            <BookOpen className="h-4 w-4 shrink-0 text-amber-300" />
            Setup &amp; SQL Guide
          </button>

          <div className="rounded-lg border border-slate-800 bg-[#070B14] px-3 py-2.5">
            <p className="truncate text-xs font-medium text-slate-200">
              {session.user.email}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-400">Authenticated Owner</p>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0A101D]/95 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-8 sm:py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="truncate font-brand text-lg font-bold tracking-wide text-amber-200 lg:hidden">
                Radhe Radhe Gold and Jewellery
              </span>
              <span className="hidden text-sm font-medium text-slate-400 lg:inline whitespace-nowrap truncate">
                {breadcrumbLabel}
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openNewEntryModal(
                    activeTab === 'lookup' ? selectedCustomer : null,
                    activeTab === 'lookup' && !selectedCustomer ? nicQuery : ''
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-3.5 py-2 text-xs font-semibold text-[#070B14] shadow-sm transition-all duration-150 hover:brightness-105 sm:px-4 sm:text-sm whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">Add Customer / Entry</span>
                <span className="sm:hidden">New Entry</span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-[#131C2E] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 sm:text-sm whitespace-nowrap shrink-0"
              >
                {loggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogOut className="h-4 w-4 shrink-0" />
                )}
                <span>Logout</span>
              </button>
            </div>
          </div>

          {/* Mobile Tab Bar */}
          <div className="flex items-center justify-between border-t border-slate-800/80 px-3 py-1.5 lg:hidden">
            <div className="flex items-center gap-1 overflow-x-auto">
              <button
                type="button"
                onClick={() => setActiveTab('lookup')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeTab === 'lookup'
                    ? 'bg-amber-400/15 text-amber-200'
                    : 'text-slate-400'
                }`}
              >
                CNIC Search
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeTab === 'customers'
                    ? 'bg-amber-400/15 text-amber-200'
                    : 'text-slate-400'
                }`}
              >
                Customers ({allCustomers.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('recent')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeTab === 'recent'
                    ? 'bg-amber-400/15 text-amber-200'
                    : 'text-slate-400'
                }`}
              >
                Recent
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSetupGuideOpen(true)}
              className="rounded-md px-2.5 py-1.5 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0"
            >
              SQL Guide
            </button>
          </div>
        </header>

        {/* Main Workspace Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {/* VIEW 1: NIC LEDGER LOOKUP */}
          {activeTab === 'lookup' && (
            <div className="space-y-6">
              {/* Prominent NIC Search Bar */}
              <section className="no-print rounded-xl border border-slate-800/90 bg-[#0D1422] p-5 sm:p-6">
                <div>
                  <h1 className="font-display text-lg font-semibold tracking-tight text-white sm:text-xl">
                    Search Customer Ledger by CNIC / NIC
                  </h1>
                  <p className="mt-1 text-xs text-slate-400 sm:text-sm">
                    Type a customer&apos;s CNIC number (e.g. 42101-1234567-1) to inspect their items, rupees, interest %, and gold balance.
                  </p>
                </div>

                <form onSubmit={handleSearchSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-amber-300/80" />
                    <input
                      type="text"
                      value={nicQuery}
                      onChange={(e) => setNicQuery(formatNicInput(e.target.value))}
                      placeholder="Type CNIC / NIC e.g. 42101-1234567-1"
                      aria-label="Search by CNIC or NIC number"
                      className="block w-full rounded-lg border border-slate-700/80 bg-[#070B14] py-3 pr-10 pl-10 font-mono text-sm text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400/80 focus:ring-2 focus:ring-amber-400/20 focus:outline-none sm:text-base"
                    />
                    {nicQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          setNicQuery('');
                          setSearchedNic('');
                          setSelectedCustomer(null);
                          setCustomerTransactions([]);
                          setNicSuggestions([]);
                        }}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                        aria-label="Clear search"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={searching || !nicQuery.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-6 py-3 text-sm font-semibold text-[#070B14] transition-all hover:brightness-105 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {searching ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Searching...
                      </>
                    ) : (
                      'Search Ledger'
                    )}
                  </button>
                </form>

                {/* Partial Suggestions */}
                {!selectedCustomer && nicSuggestions.length > 0 && (
                  <div className="mt-4 border-t border-slate-800 pt-4">
                    <p className="text-xs font-medium text-slate-400">
                      Matching CNIC records ({nicSuggestions.length})
                    </p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {nicSuggestions.map((cust) => (
                        <button
                          key={cust.id}
                          type="button"
                          onClick={() => openCustomerLedger(cust)}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#070B14] px-4 py-2.5 text-left transition-colors hover:border-amber-400/40 hover:bg-[#131C2E]"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-white">
                              {cust.full_name}
                            </p>
                            <p className="font-mono text-xs text-slate-400">
                              {cust.nic_number} · {cust.phone}
                            </p>
                          </div>
                          <span className="ml-3 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0">
                            Open Ledger
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Loading Skeleton */}
              {searching && (
                <div className="rounded-xl border border-slate-800/90 bg-[#0D1422] p-6">
                  <div className="animate-pulse space-y-4">
                    <div className="h-5 w-48 rounded bg-slate-800" />
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="h-24 rounded-lg bg-[#131C2E]" />
                      <div className="h-24 rounded-lg bg-[#131C2E]" />
                      <div className="h-24 rounded-lg bg-[#131C2E]" />
                    </div>
                    <div className="h-10 rounded bg-[#131C2E]" />
                    <div className="h-10 rounded bg-[#131C2E]" />
                  </div>
                </div>
              )}

              {/* Selected Customer Profile & Ledger */}
              {!searching && selectedCustomer && (
                <div className="space-y-6">
                  {/* Profile + Summary Strip */}
                  <section className="rounded-xl border border-slate-800/90 bg-[#0D1422]">
                    <div className="flex flex-col justify-between gap-4 border-b border-slate-800/90 px-6 py-5 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Verified Customer Profile</span>
                        </div>
                        <h2 className="mt-1 font-display text-xl font-semibold text-white sm:text-2xl">
                          {selectedCustomer.full_name}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-slate-400 sm:text-sm">
                          <span>CNIC: {selectedCustomer.nic_number}</span>
                          <span aria-hidden="true">·</span>
                          <span>Mobile: {selectedCustomer.phone}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ledgerSummary.transactionCount} entries</span>
                        </div>
                      </div>

                      <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openNewEntryModal(selectedCustomer)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-3.5 py-2 text-xs font-semibold text-[#070B14] transition-all hover:brightness-105 whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add Entry
                        </button>
                        <button
                          type="button"
                          onClick={() => window.print()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditCustomerOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#131C2E] px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit Profile
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              kind: 'customer',
                              customer: selectedCustomer,
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Customer
                        </button>
                      </div>
                    </div>

                    {/* 3-Column Financial Summary Strip (Gold + Rs) */}
                    <div className="grid grid-cols-1 divide-y divide-slate-800/90 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      <div className="px-6 py-5">
                        <p className="text-xs font-medium text-slate-400">
                          Total Given
                        </p>
                        <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums sm:text-2xl">
                          {formatCurrencyRs(ledgerSummary.totalGivenRs)}
                        </p>
                        <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                          {formatWeight(ledgerSummary.totalGivenGrams)} g ({formatWeight(ledgerSummary.totalGivenTola)} Tola)
                        </p>
                      </div>

                      <div className="px-6 py-5">
                        <p className="text-xs font-medium text-slate-400">
                          Total Returned / Settled
                        </p>
                        <p className="mt-1.5 font-mono text-xl font-semibold text-emerald-400 tabular-nums sm:text-2xl">
                          {formatCurrencyRs(ledgerSummary.totalReceivedRs)}
                        </p>
                        <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                          {formatWeight(ledgerSummary.totalReceivedGrams)} g ({formatWeight(ledgerSummary.totalReceivedTola)} Tola)
                        </p>
                      </div>

                      <div className="bg-[#111A2E]/70 px-6 py-5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-slate-300">
                            Remaining Balance
                          </p>
                          <span
                            className={`text-xs font-semibold ${
                              ledgerSummary.balanceRs > 0.01 || ledgerSummary.balanceGrams > 0.0005
                                ? 'text-amber-300'
                                : ledgerSummary.balanceRs < -0.01 || ledgerSummary.balanceGrams < -0.0005
                                  ? 'text-emerald-400'
                                  : 'text-slate-400'
                            }`}
                          >
                            {ledgerSummary.balanceRs > 0.01 || ledgerSummary.balanceGrams > 0.0005
                              ? 'Customer Owes'
                              : ledgerSummary.balanceRs < -0.01 || ledgerSummary.balanceGrams < -0.0005
                                ? 'Advance / Credit'
                                : 'Fully Settled'}
                          </span>
                        </div>
                        <p
                          className={`mt-1.5 font-mono text-xl font-semibold tabular-nums sm:text-2xl ${
                            ledgerSummary.balanceRs > 0.01
                              ? 'text-amber-300'
                              : ledgerSummary.balanceRs < -0.01
                                ? 'text-emerald-400'
                                : 'text-white'
                          }`}
                        >
                          {formatCurrencyRs(Math.abs(ledgerSummary.balanceRs))}
                        </p>
                        <p className="mt-1 font-mono text-xs text-slate-400 tabular-nums">
                          {formatWeight(Math.abs(ledgerSummary.balanceGrams))} g ({formatWeight(Math.abs(ledgerSummary.balanceTola))} Tola)
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* Transaction History Table */}
                  <section className="rounded-xl border border-slate-800/90 bg-[#0D1422]">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 px-6 py-4">
                      <h3 className="font-display text-base font-semibold text-white">
                        Transaction History
                      </h3>

                      <div className="no-print flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070B14] p-1">
                        <button
                          type="button"
                          onClick={() => setTxTypeFilter('all')}
                          className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            txTypeFilter === 'all'
                              ? 'bg-[#131C2E] text-amber-200'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          All ({customerTransactions.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setTxTypeFilter('gold_given')}
                          className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            txTypeFilter === 'gold_given'
                              ? 'bg-[#131C2E] text-amber-200'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Given
                        </button>
                        <button
                          type="button"
                          onClick={() => setTxTypeFilter('gold_received')}
                          className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            txTypeFilter === 'gold_received'
                              ? 'bg-[#131C2E] text-emerald-300'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Received
                        </button>
                      </div>
                    </div>

                    {filteredCustomerTransactions.length === 0 ? (
                      <div className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-white">
                          No entries match this filter.
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Record a new gold or rupee entry for {selectedCustomer.full_name}.
                        </p>
                        <button
                          type="button"
                          onClick={() => openNewEntryModal(selectedCustomer)}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-4 py-2 text-xs font-semibold text-[#070B14] hover:brightness-105"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Log First Entry
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Desktop Data Grid */}
                        <div className="hidden overflow-x-auto md:block">
                          <table className="w-full border-collapse text-left text-sm">
                            <thead>
                              <tr className="border-b border-slate-800 bg-[#0A101D] text-xs font-medium text-slate-400">
                                <th className="px-6 py-3">Date</th>
                                <th className="px-4 py-3">Item Name</th>
                                <th className="px-4 py-3">Type</th>
                                <th className="px-4 py-3 text-right">Gold (g / Tola)</th>
                                <th className="px-4 py-3 text-right">Rs</th>
                                <th className="px-4 py-3 text-right">Interest %</th>
                                <th className="px-4 py-3">Notes</th>
                                <th className="no-print px-6 py-3 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {filteredCustomerTransactions.map((tx) => {
                                const isGiven = tx.transaction_type === 'gold_given';
                                return (
                                  <tr key={tx.id} className="transition-colors hover:bg-[#131C2E]/70">
                                    <td className="px-6 py-3.5 font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">
                                      {formatDisplayDate(tx.transaction_date)}
                                    </td>
                                    <td className="px-4 py-3.5">
                                      <p className="font-medium text-white">
                                        {tx.item_name || 'Gold Entry'}
                                      </p>
                                      {tx.weight_grams > 0 && (
                                        <p className="text-[11px] text-slate-400">
                                          Purity: {tx.purity}
                                        </p>
                                      )}
                                    </td>
                                    <td className="px-4 py-3.5 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                          isGiven ? 'text-amber-300' : 'text-emerald-400'
                                        }`}
                                      >
                                        {isGiven ? (
                                          <ArrowUpRight className="h-3.5 w-3.5" />
                                        ) : (
                                          <ArrowDownLeft className="h-3.5 w-3.5" />
                                        )}
                                        {isGiven ? 'Given' : 'Received'}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">
                                      {tx.weight_grams > 0 ? (
                                        <>
                                          <div className="font-medium text-slate-100">
                                            {formatWeight(tx.weight_grams)} g
                                          </div>
                                          <div className="text-[11px] text-slate-400">
                                            {formatWeight(tx.weight_tola)} Tola
                                          </div>
                                        </>
                                      ) : (
                                        '—'
                                      )}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono text-sm font-medium text-white whitespace-nowrap tabular-nums">
                                      {tx.amount_rs > 0 ? formatCurrencyRs(tx.amount_rs) : '—'}
                                    </td>
                                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-amber-300 whitespace-nowrap tabular-nums">
                                      {tx.interest_rate > 0 ? formatInterestRate(tx.interest_rate) : '—'}
                                    </td>
                                    <td className="max-w-[180px] px-4 py-3.5 text-xs text-slate-400">
                                      <span className="line-clamp-2">{tx.notes || '—'}</span>
                                    </td>
                                    <td className="no-print px-6 py-3.5 text-right whitespace-nowrap">
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openEditTransactionModal(tx, selectedCustomer)
                                          }
                                          className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-amber-200"
                                          aria-label="Edit transaction"
                                          title="Edit transaction"
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setDeleteTarget({ kind: 'transaction', tx })
                                          }
                                          className="rounded p-1.5 text-slate-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300"
                                          aria-label="Delete transaction"
                                          title="Delete transaction"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Transaction List */}
                        <div className="divide-y divide-slate-800/80 md:hidden">
                          {filteredCustomerTransactions.map((tx) => {
                            const isGiven = tx.transaction_type === 'gold_given';
                            return (
                              <div key={tx.id} className="space-y-2 px-4 py-4">
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <p className="text-sm font-semibold text-white">
                                      {tx.item_name || 'Gold Entry'}
                                    </p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                                      <span
                                        className={`font-semibold ${
                                          isGiven ? 'text-amber-300' : 'text-emerald-400'
                                        }`}
                                      >
                                        {isGiven ? 'Given' : 'Received'}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono">
                                        {formatDisplayDate(tx.transaction_date)}
                                      </span>
                                      {tx.interest_rate > 0 && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono font-semibold text-amber-300">
                                            Interest {formatInterestRate(tx.interest_rate)}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    {tx.amount_rs > 0 && (
                                      <p className="font-mono text-sm font-semibold text-white tabular-nums">
                                        {formatCurrencyRs(tx.amount_rs)}
                                      </p>
                                    )}
                                    {tx.weight_grams > 0 && (
                                      <p className="font-mono text-xs text-slate-400 tabular-nums">
                                        {formatWeight(tx.weight_grams)} g ({tx.purity})
                                      </p>
                                    )}
                                  </div>
                                </div>

                                {tx.notes && (
                                  <p className="text-xs text-slate-400">{tx.notes}</p>
                                )}

                                <div className="no-print flex items-center justify-end gap-3 pt-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditTransactionModal(tx, selectedCustomer)
                                    }
                                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 hover:text-amber-200"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteTarget({ kind: 'transaction', tx })
                                    }
                                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-400 hover:text-rose-300"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Delete
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </section>
                </div>
              )}

              {/* Empty Search Result */}
              {!searching &&
                searchedNic &&
                !selectedCustomer &&
                nicSuggestions.length === 0 && (
                  <section className="rounded-xl border border-slate-800/90 bg-[#0D1422] px-6 py-12 text-center">
                    <h2 className="font-display text-base font-semibold text-white">
                      No Customer Found with this NIC
                    </h2>
                    <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
                      No customer profile matches{' '}
                      <span className="font-mono font-medium text-amber-200">
                        {searchedNic}
                      </span>
                      . Would you like to create a new customer ledger for this NIC?
                    </p>
                    <button
                      type="button"
                      onClick={() => openNewEntryModal(null, searchedNic)}
                      className="mt-5 inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-4 py-2.5 text-sm font-semibold text-[#070B14] transition-all hover:brightness-105"
                    >
                      <Plus className="h-4 w-4" />
                      Add Customer &amp; First Entry
                    </button>
                  </section>
                )}

              {/* Initial Idle State: Portfolio Strip + Quick Access */}
              {!searching && !searchedNic && !selectedCustomer && (
                <div className="space-y-6">
                  {/* Portfolio Overview Row */}
                  <section className="grid grid-cols-2 divide-y divide-slate-800/90 overflow-hidden rounded-xl border border-slate-800/90 bg-[#0D1422] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                    <div className="px-5 py-4">
                      <p className="text-xs font-medium text-slate-400">Total Customers</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                        {portfolioStats.customerCount}
                      </p>
                    </div>
                    <div className="border-l border-slate-800/90 px-5 py-4 sm:border-l-0">
                      <p className="text-xs font-medium text-slate-400">Total Given (Rs)</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-white tabular-nums">
                        {formatCurrencyRs(portfolioStats.totalGivenRs)}
                      </p>
                    </div>
                    <div className="px-5 py-4">
                      <p className="text-xs font-medium text-slate-400">Settled (Rs)</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                        {formatCurrencyRs(portfolioStats.totalReceivedRs)}
                      </p>
                    </div>
                    <div className="border-l border-slate-800/90 bg-[#111A2E]/70 px-5 py-4 sm:border-l-0">
                      <p className="text-xs font-medium text-slate-300">Net Outstanding</p>
                      <p className="mt-1 font-mono text-xl font-semibold text-amber-300 tabular-nums">
                        {formatCurrencyRs(portfolioStats.outstandingRs)}
                      </p>
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-800/90 bg-[#0D1422]">
                    <div className="flex items-center justify-between border-b border-slate-800/90 px-6 py-4">
                      <div>
                        <h2 className="font-display text-base font-semibold text-white">
                          Quick Customer Access
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Click any customer below to inspect their ledger, or search by CNIC above.
                        </p>
                      </div>
                      {allCustomers.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('customers')}
                          className="text-xs font-medium text-amber-300 hover:text-amber-200 hover:underline whitespace-nowrap shrink-0"
                        >
                          View All ({allCustomers.length})
                        </button>
                      )}
                    </div>

                    {loadingCustomers ? (
                      <div className="space-y-3 p-6">
                        <div className="h-11 animate-pulse rounded bg-[#131C2E]" />
                        <div className="h-11 animate-pulse rounded bg-[#131C2E]" />
                        <div className="h-11 animate-pulse rounded bg-[#131C2E]" />
                      </div>
                    ) : allCustomers.length === 0 ? (
                      <div className="px-6 py-12 text-center">
                        <p className="text-sm font-medium text-white">
                          Your ledger vault is ready.
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          Add your first customer entry with CNIC, item name, Rs, and interest % to start tracking balances.
                        </p>
                        <button
                          type="button"
                          onClick={() => openNewEntryModal()}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-4 py-2 text-xs font-semibold text-[#070B14] hover:brightness-105"
                        >
                          <Plus className="h-4 w-4" />
                          Add First Record
                        </button>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-800/70">
                        {allCustomers.slice(0, 6).map((cust) => (
                          <button
                            key={cust.id}
                            type="button"
                            onClick={() => openCustomerLedger(cust)}
                            className="flex w-full items-center justify-between gap-4 px-6 py-3.5 text-left transition-colors hover:bg-[#131C2E]/80"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-white">
                                {cust.full_name}
                              </p>
                              <p className="mt-0.5 font-mono text-xs text-slate-400">
                                {cust.nic_number} · {cust.phone}
                              </p>
                            </div>

                            <div className="text-right shrink-0">
                              <p
                                className={`font-mono text-sm font-semibold tabular-nums ${
                                  cust.summary.balanceRs > 0.01
                                    ? 'text-amber-300'
                                    : cust.summary.balanceRs < -0.01
                                      ? 'text-emerald-400'
                                      : 'text-slate-300'
                                }`}
                              >
                                {formatCurrencyRs(Math.abs(cust.summary.balanceRs))}
                              </p>
                              <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                                {formatWeight(Math.abs(cust.summary.balanceGrams))} g
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}

          {/* VIEW 2: CUSTOMER DIRECTORY */}
          {activeTab === 'customers' && (
            <section className="rounded-xl border border-slate-800/90 bg-[#0D1422]">
              <div className="flex flex-col justify-between gap-4 border-b border-slate-800/90 px-6 py-5 sm:flex-row sm:items-center">
                <div>
                  <h1 className="font-display text-lg font-semibold text-white">
                    Customer Directory
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Complete registry of all customers and their live rupee &amp; gold balances.
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={directoryFilter}
                    onChange={(e) => setDirectoryFilter(e.target.value)}
                    placeholder="Filter by name, CNIC, or mobile..."
                    className="block w-full rounded-lg border border-slate-700/80 bg-[#070B14] py-2 pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/80 focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              {loadingCustomers ? (
                <div className="space-y-3 p-6">
                  <div className="h-10 animate-pulse rounded bg-[#131C2E]" />
                  <div className="h-10 animate-pulse rounded bg-[#131C2E]" />
                  <div className="h-10 animate-pulse rounded bg-[#131C2E]" />
                </div>
              ) : filteredDirectory.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-white">
                    No customers match your filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => openNewEntryModal()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-4 py-2 text-xs font-semibold text-[#070B14] hover:brightness-105"
                  >
                    <Plus className="h-4 w-4" />
                    Add Customer
                  </button>
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#0A101D] text-xs font-medium text-slate-400">
                          <th className="px-6 py-3">Customer</th>
                          <th className="px-4 py-3">CNIC</th>
                          <th className="px-4 py-3">Mobile</th>
                          <th className="px-4 py-3 text-right">Gold Balance</th>
                          <th className="px-4 py-3 text-right">Rs Balance</th>
                          <th className="px-6 py-3 text-right">Ledger</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {filteredDirectory.map((cust) => (
                          <tr key={cust.id} className="transition-colors hover:bg-[#131C2E]/70">
                            <td className="px-6 py-3.5 font-medium text-white">
                              {cust.full_name}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-300 whitespace-nowrap">
                              {cust.nic_number}
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-400 whitespace-nowrap">
                              {cust.phone}
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">
                              {formatWeight(cust.summary.balanceGrams)} g
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold whitespace-nowrap tabular-nums">
                              <span
                                className={
                                  cust.summary.balanceRs > 0.01
                                    ? 'text-amber-300'
                                    : cust.summary.balanceRs < -0.01
                                      ? 'text-emerald-400'
                                      : 'text-slate-300'
                                }
                              >
                                {formatCurrencyRs(cust.summary.balanceRs)}
                              </span>
                            </td>
                            <td className="px-6 py-3.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openCustomerLedger(cust)}
                                className="text-xs font-semibold text-amber-300 hover:text-amber-200 hover:underline"
                              >
                                View Ledger
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Customer Cards */}
                  <div className="divide-y divide-slate-800/80 md:hidden">
                    {filteredDirectory.map((cust) => (
                      <button
                        key={cust.id}
                        type="button"
                        onClick={() => openCustomerLedger(cust)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left hover:bg-[#131C2E]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {cust.full_name}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-400">
                            {cust.nic_number}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-400">
                            {cust.phone}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono text-sm font-semibold tabular-nums ${
                              cust.summary.balanceRs > 0.01
                                ? 'text-amber-300'
                                : 'text-emerald-400'
                            }`}
                          >
                            {formatCurrencyRs(cust.summary.balanceRs)}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {formatWeight(cust.summary.balanceGrams)} g · {cust.summary.transactionCount} entries
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* VIEW 3: RECENT TRANSACTIONS */}
          {activeTab === 'recent' && (
            <section className="rounded-xl border border-slate-800/90 bg-[#0D1422]">
              <div className="border-b border-slate-800/90 px-6 py-5">
                <h1 className="font-display text-lg font-semibold text-white">
                  Recent Transactions
                </h1>
                <p className="mt-0.5 text-xs text-slate-400">
                  Latest entries across all customers with item name, rupees, interest %, and gold weight.
                </p>
              </div>

              {loadingRecent ? (
                <div className="space-y-3 p-6">
                  <div className="h-10 animate-pulse rounded bg-[#131C2E]" />
                  <div className="h-10 animate-pulse rounded bg-[#131C2E]" />
                  <div className="h-10 animate-pulse rounded bg-[#131C2E]" />
                </div>
              ) : recentTransactions.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-white">
                    No transactions recorded yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => openNewEntryModal()}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#F3D37A] to-[#C8962E] px-4 py-2 text-xs font-semibold text-[#070B14] hover:brightness-105"
                  >
                    <Plus className="h-4 w-4" />
                    Log First Entry
                  </button>
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#0A101D] text-xs font-medium text-slate-400">
                          <th className="px-6 py-3">Date</th>
                          <th className="px-4 py-3">Customer / CNIC</th>
                          <th className="px-4 py-3">Item Name</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3 text-right">Gold (g)</th>
                          <th className="px-4 py-3 text-right">Rs</th>
                          <th className="px-4 py-3 text-right">Interest %</th>
                          <th className="px-6 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {recentTransactions.map((tx) => {
                          const isGiven = tx.transaction_type === 'gold_given';
                          return (
                            <tr key={tx.id} className="transition-colors hover:bg-[#131C2E]/70">
                              <td className="px-6 py-3.5 font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">
                                {formatDisplayDate(tx.transaction_date)}
                              </td>
                              <td className="px-4 py-3.5">
                                {tx.customers ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openCustomerLedger({
                                        id: tx.customers!.id,
                                        full_name: tx.customers!.full_name,
                                        nic_number: tx.customers!.nic_number,
                                        nic_normalized: normalizeNic(tx.customers!.nic_number),
                                        phone: tx.customers!.phone,
                                        created_at: '',
                                        updated_at: '',
                                      })
                                    }
                                    className="text-left hover:underline"
                                  >
                                    <p className="text-sm font-medium text-white">
                                      {tx.customers.full_name}
                                    </p>
                                    <p className="font-mono text-xs text-slate-400">
                                      {tx.customers.nic_number}
                                    </p>
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-500">Unknown</span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-sm font-medium text-slate-200">
                                {tx.item_name || 'Gold Entry'}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                                    isGiven ? 'text-amber-300' : 'text-emerald-400'
                                  }`}
                                >
                                  {isGiven ? (
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                  ) : (
                                    <ArrowDownLeft className="h-3.5 w-3.5" />
                                  )}
                                  {isGiven ? 'Given' : 'Received'}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-300 whitespace-nowrap tabular-nums">
                                {tx.weight_grams > 0 ? `${formatWeight(tx.weight_grams)} g` : '—'}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-sm font-medium text-white whitespace-nowrap tabular-nums">
                                {tx.amount_rs > 0 ? formatCurrencyRs(tx.amount_rs) : '—'}
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-amber-300 whitespace-nowrap tabular-nums">
                                {tx.interest_rate > 0 ? formatInterestRate(tx.interest_rate) : '—'}
                              </td>
                              <td className="px-6 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditTransactionModal(tx)}
                                    className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-200"
                                    aria-label="Edit transaction"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget({ kind: 'transaction', tx })}
                                    className="rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                                    aria-label="Delete transaction"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Recent Cards */}
                  <div className="divide-y divide-slate-800/80 md:hidden">
                    {recentTransactions.map((tx) => {
                      const isGiven = tx.transaction_type === 'gold_given';
                      return (
                        <div key={tx.id} className="space-y-2 px-4 py-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-semibold text-white">
                                {tx.customers?.full_name ?? 'Customer'} · {tx.item_name || 'Gold Entry'}
                              </p>
                              <p className="font-mono text-xs text-slate-400">
                                {tx.customers?.nic_number} · {formatDisplayDate(tx.transaction_date)}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              {tx.amount_rs > 0 && (
                                <p className="font-mono text-sm font-semibold text-white tabular-nums">
                                  {formatCurrencyRs(tx.amount_rs)}
                                </p>
                              )}
                              <p
                                className={`text-xs font-semibold ${
                                  isGiven ? 'text-amber-300' : 'text-emerald-400'
                                }`}
                              >
                                {isGiven ? 'Given' : 'Received'}
                                {tx.interest_rate > 0 ? ` · ${formatInterestRate(tx.interest_rate)}` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-3">
                            <button
                              type="button"
                              onClick={() => openEditTransactionModal(tx)}
                              className="text-xs font-medium text-slate-300 hover:text-amber-200"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'transaction', tx })}
                              className="text-xs font-medium text-rose-400 hover:text-rose-300"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Modals */}
      <TransactionModal
        open={txModalOpen}
        initialCustomer={txModalCustomer}
        initialNic={txModalInitialNic}
        editingTransaction={editingTx}
        onClose={() => setTxModalOpen(false)}
        onSaved={handleTransactionSaved}
        onError={(msg) =>
          onNotify({
            type: 'error',
            title: 'Could not save record',
            description: msg,
          })
        }
      />

      <CustomerEditModal
        open={editCustomerOpen}
        customer={selectedCustomer}
        onClose={() => setEditCustomerOpen(false)}
        onSaved={handleCustomerProfileUpdated}
        onError={(msg) =>
          onNotify({
            type: 'error',
            title: 'Update failed',
            description: msg,
          })
        }
      />

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === 'customer'
            ? 'Delete Customer & All Entries?'
            : 'Delete Ledger Entry?'
        }
        description={
          deleteTarget?.kind === 'customer'
            ? `This will permanently delete ${deleteTarget.customer.full_name} (${deleteTarget.customer.nic_number}) and every entry linked to their ledger. This action cannot be undone.`
            : deleteTarget?.kind === 'transaction'
              ? `Delete "${deleteTarget.tx.item_name || 'Entry'}" (${
                  deleteTarget.tx.transaction_type === 'gold_given' ? 'Given' : 'Received'
                }${deleteTarget.tx.amount_rs > 0 ? `, ${formatCurrencyRs(deleteTarget.tx.amount_rs)}` : ''}${
                  deleteTarget.tx.weight_grams > 0 ? `, ${formatWeight(deleteTarget.tx.weight_grams)} g` : ''
                }) dated ${formatDisplayDate(deleteTarget.tx.transaction_date)}?`
              : ''
        }
        confirmLabel={
          deleteTarget?.kind === 'customer' ? 'Delete Customer' : 'Delete Entry'
        }
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <SetupGuideModal
        open={setupGuideOpen}
        onClose={() => setSetupGuideOpen(false)}
      />
    </div>
  );
}
