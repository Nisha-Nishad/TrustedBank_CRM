import React, { useEffect, useState } from 'react';
import {
  Trash2,
  RotateCcw,
  Search,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import { api } from '../services/api';
import Button from '../components/Button';
import Badge from '../components/Badge';

const ENTITY_TYPES = [
  { key: 'ALL', label: 'All Deleted' },
  { key: 'CUSTOMER', label: 'Customers' },
  { key: 'LEAD', label: 'Leads' },
  { key: 'DEAL', label: 'Deals' },
  { key: 'USER', label: 'Users' },
  { key: 'TASK', label: 'Tasks' },
  { key: 'TICKET', label: 'Tickets' },
  { key: 'KYC_DOCUMENT', label: 'KYC Docs' },
  { key: 'NOTE', label: 'Notes' },
];

const ENTITY_BADGE = {
  USER: 'danger',
  CUSTOMER: 'primary',
  LEAD: 'warning',
  DEAL: 'success',
  TASK: 'neutral',
  TICKET: 'purple',
  KYC_DOCUMENT: 'primary',
  NOTE: 'neutral',
};

const ROLE_BADGE = {
  ADMIN: 'danger',
  MANAGER: 'primary',
  SALES_REP: 'warning',
};

export default function DustbinPage({ user, onNotify }) {
  const currentUser = user || JSON.parse(localStorage.getItem('crm_user') || '{}');
  const isAdmin = currentUser?.role === 'ADMIN';

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState(null);

  const fetchTrash = async () => {
    setLoading(true);
    try {
      const params = {};
      if (entityFilter !== 'ALL') params.entityType = entityFilter;
      if (searchQuery.trim()) params.search = searchQuery.trim();
      const res = await api.getTrash(params);
      setItems(res.items || []);
    } catch (err) {
      onNotify?.(err.message || 'Failed to load Dustbin', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrash();
  }, [entityFilter]);

  const handleRestore = async (item) => {
    setBusyId(item.id);
    try {
      const res = await api.restoreTrashItem(item.id);
      onNotify?.(res.message || `"${item.title}" restored successfully!`, 'success');
      fetchTrash();
    } catch (err) {
      onNotify?.(err.message || 'Could not restore item', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (item) => {
    const ok = window.confirm(
      `PERMANENT DELETE WARNING!\n\nAre you sure you want to permanently erase "${item.title}" (${item.entityType}) from the Dustbin?\n\nThis action CANNOT be undone.`
    );
    if (!ok) return;

    setBusyId(item.id);
    try {
      await api.permanentDeleteTrashItem(item.id);
      onNotify?.(`"${item.title}" permanently deleted from database.`, 'success');
      fetchTrash();
    } catch (err) {
      onNotify?.(err.message || 'Permanent delete failed', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyDustbin = async () => {
    if (items.length === 0) return;
    const ok = window.confirm(
      `EMPTY ENTIRE DUSTBIN?\n\nThis will PERMANENTLY erase all ${items.length} item(s) in the Dustbin. None of them can be recovered afterwards.\n\nProceed?`
    );
    if (!ok) return;

    setLoading(true);
    try {
      const res = await api.emptyTrash();
      onNotify?.(res.message || 'Dustbin emptied permanently!', 'success');
      fetchTrash();
    } catch (err) {
      onNotify?.(err.message || 'Failed to empty Dustbin', 'error');
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = items.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.title?.toLowerCase().includes(q) ||
      item.subtitle?.toLowerCase().includes(q) ||
      item.deletedByName?.toLowerCase().includes(q) ||
      item.deletedByEmail?.toLowerCase().includes(q) ||
      item.entityType?.toLowerCase().includes(q)
    );
  });

  const userCustCount = items.filter((i) => i.entityType === 'USER' || i.entityType === 'CUSTOMER').length;
  const leadDealCount = items.filter((i) => i.entityType === 'LEAD' || i.entityType === 'DEAL').length;
  const opsCount = items.filter((i) => !['USER', 'CUSTOMER', 'LEAD', 'DEAL'].includes(i.entityType)).length;

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight flex items-center gap-2.5">
            <Trash2 className="w-6 h-6 text-[#DC2626]" />
            Dustbin (Recycle Bin)
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
            All deleted records are archived here with full &ldquo;Deleted By&rdquo; tracking. Restore anytime or permanently delete.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={fetchTrash} className="gap-1.5">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {isAdmin && items.length > 0 && (
            <Button variant="danger" size="sm" onClick={handleEmptyDustbin} className="gap-1.5">
              <Trash2 className="w-3.5 h-3.5" />
              Empty Dustbin
            </Button>
          )}
        </div>
      </div>

      {/* Policy Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 space-y-0.5">
          <p className="font-bold">Two-Stage Safe Deletion Policy Active</p>
          <p className="text-amber-800">
            Deleting any record from Leads, Customers, Deals, Users, Tasks, Tickets, Notes, or KYC moves it here first with the exact employee name, role, and timestamp.{' '}
            {isAdmin
              ? 'As Admin, you can Restore records or Permanently Delete them from the database.'
              : 'You can Restore records back into the CRM. Only System Administrators can permanently purge items.'}
          </p>
        </div>
      </div>

      {/* Metric Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-sm">
          <p className="text-xs font-medium text-[#64748B]">Total in Dustbin</p>
          <p className="text-2xl font-bold text-[#0F172A] mt-1">{items.length}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-sm">
          <p className="text-xs font-medium text-[#0F357E]">Customers &amp; Users</p>
          <p className="text-2xl font-bold text-[#0F357E] mt-1">{userCustCount}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-sm">
          <p className="text-xs font-medium text-emerald-700">Leads &amp; Deals</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{leadDealCount}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-sm">
          <p className="text-xs font-medium text-purple-700">Tasks, Tickets &amp; KYC</p>
          <p className="text-2xl font-bold text-purple-700 mt-1">{opsCount}</p>
        </div>
      </div>

      {/* Search & Filter Pills */}
      <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-sm space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            placeholder="Search deleted record name, details, or who deleted it..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm rounded-lg border border-[#CBD5E1] focus:outline-none focus:ring-2 focus:ring-[#0F357E]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
          {ENTITY_TYPES.map((t) => (
            <button
              key={t.key}
              onClick={() => setEntityFilter(t.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition shrink-0 ${
                entityFilter === t.key
                  ? 'bg-[#0F357E] text-white shadow-sm'
                  : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dustbin Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            <div className="w-7 h-7 border-2 border-[#0F357E] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            Loading Dustbin records...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center text-[#64748B]">
            <Trash2 className="w-12 h-12 mx-auto text-[#CBD5E1] mb-3" />
            <p className="text-base font-semibold text-[#0F172A]">Dustbin is empty</p>
            <p className="text-xs text-[#64748B] mt-1">
              Any record deleted across the CRM will safely appear here with full deletion history.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left text-xs min-w-[820px]">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-bold uppercase text-[11px]">
                <tr>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Deleted Record</th>
                  <th className="py-3 px-4">Deleted By (User &amp; Role)</th>
                  <th className="py-3 px-4">Deleted On (IST)</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredItems.map((item) => {
                  const isBusy = busyId === item.id;
                  const initials = (item.deletedByName || 'U')
                    .split(' ')
                    .map((p) => p[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();

                  return (
                    <tr key={item.id} className="hover:bg-[#F8FAFC] transition">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <Badge variant={ENTITY_BADGE[item.entityType] || 'neutral'}>
                          {item.entityType.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#0F172A]">{item.title}</div>
                        {item.subtitle && (
                          <div className="text-[11px] text-[#64748B] mt-0.5">{item.subtitle}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                          <div>
                            <div className="font-bold text-[#0F172A] flex items-center gap-1.5">
                              <span>{item.deletedByName}</span>
                              <Badge variant={ROLE_BADGE[item.deletedByRole] || 'neutral'}>
                                {item.deletedByRole}
                              </Badge>
                            </div>
                            {item.deletedByEmail && (
                              <div className="text-[10px] text-[#64748B]">{item.deletedByEmail}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-[#64748B] font-mono text-[11px]">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#94A3B8]" />
                          {new Date(item.deletedAt).toLocaleString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <Button
                            variant="success"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => handleRestore(item)}
                            className="gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </Button>
                          {isAdmin && (
                            <Button
                              variant="danger"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => handlePermanentDelete(item)}
                              className="gap-1"
                            >
                              <AlertTriangle className="w-3 h-3" /> Delete Forever
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
