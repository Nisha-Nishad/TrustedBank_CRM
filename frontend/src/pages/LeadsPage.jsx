import React, { useEffect, useState } from 'react';
import { Upload, Download, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Modal from '../components/Modal';

export default function LeadsPage({ user, onNotify }) {
  const currentUser = user || JSON.parse(localStorage.getItem('crm_user') || '{}');
  const isSalesRep = currentUser?.role === 'SALES_REP';

  const [leads, setLeads] = useState([]);
  const [rms, setRms] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [search, setSearch] = useState('');

  // Bulk CSV Import Modal state
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [defaultImportRmId, setDefaultImportRmId] = useState('');
  const [importLoading, setImportLoading] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Add Lead Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    source: 'WEBSITE',
    productInterest: 'Home Loan (₹50 Lakh)',
    status: 'NEW',
    assignedToId: isSalesRep ? currentUser?.id || '' : '',
  });
  const [formLoading, setFormLoading] = useState(false);

  const fetchLeads = async () => {
    setIsLoading(true);
    try {
      const params = {};
      if (statusFilter) params.status = statusFilter;
      if (sourceFilter) params.source = sourceFilter;
      if (search) params.search = search;

      const res = await api.getLeads(params);
      setLeads(res.leads || []);
    } catch (err) {
      onNotify?.(err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchRms = async () => {
    try {
      const res = await api.getRms();
      setRms(res.rms || []);
    } catch (err) {
      // Non-blocking fallback
    }
  };

  useEffect(() => {
    fetchRms();
  }, []);

  useEffect(() => {
    fetchLeads();
  }, [statusFilter, sourceFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchLeads();
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    setFormLoading(true);
    try {
      await api.createLead({
        ...formData,
        assignedToId: formData.assignedToId || null,
      });
      onNotify?.('Lead created successfully!', 'success');
      setIsModalOpen(false);
      setFormData({
        name: '',
        phone: '',
        email: '',
        source: 'WEBSITE',
        productInterest: 'Home Loan (₹50 Lakh)',
        status: 'NEW',
        assignedToId: isSalesRep ? currentUser?.id || '' : '',
      });
      fetchLeads();
    } catch (err) {
      onNotify?.(err.message, 'error');
    } finally {
      setFormLoading(false);
    }
  };

  const handleStatusChange = async (leadId, newStatus) => {
    try {
      await api.updateLead(leadId, { status: newStatus });
      onNotify?.(`Lead status updated to ${newStatus}`, 'success');
      fetchLeads();
    } catch (err) {
      onNotify?.(err.message, 'error');
    }
  };

  const handleAssignRmChange = async (leadId, newRmId) => {
    try {
      await api.updateLead(leadId, { assignedToId: newRmId || null });
      onNotify?.('Assigned RM updated successfully!', 'success');
      fetchLeads();
    } catch (err) {
      onNotify?.(err.message, 'error');
    }
  };

  const handleConvertLead = async (leadId) => {
    if (!confirm('Are you sure you want to convert this lead to a registered Customer?')) return;
    try {
      await api.convertLead(leadId);
      onNotify?.('Lead converted to Customer successfully!', 'success');
      fetchLeads();
    } catch (err) {
      onNotify?.(err.message, 'error');
    }
  };

  const handleDeleteLead = async (lead) => {
    if (!confirm(`Move lead "${lead.name}" to Dustbin? You can restore it anytime from Dustbin.`)) return;
    try {
      await api.deleteLead(lead.id);
      onNotify?.(`Lead "${lead.name}" moved to Dustbin`, 'success');
      fetchLeads();
    } catch (err) {
      onNotify?.(err.message, 'error');
    }
  };

  const handleDownloadSampleCsv = () => {
    const sample =
      'Name,Phone,Email,Source,Product Interest,Status,Assigned RM Email\n' +
      'Aarav Kulkarni,+91 98201 55110,aarav.k@example.com,WEBSITE,Home Loan (₹60 Lakh),NEW,rep1@trustbank.in\n' +
      'Meera Deshpande,+91 98201 55111,meera.d@example.com,BRANCH,Personal Loan (₹8 Lakh),CONTACTED,rep2@trustbank.in\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TrustBank_Bulk_Leads_Template.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleBulkImportSubmit = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      onNotify?.('Please choose a CSV file to import', 'error');
      return;
    }

    setImportLoading(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append('file', csvFile);
      if (defaultImportRmId) fd.append('defaultAssignedToId', defaultImportRmId);
      const res = await api.bulkImportLeads(fd);
      setImportResult(res);
      onNotify?.(res.message || 'Bulk import completed!', 'success');
      fetchLeads();
    } catch (err) {
      onNotify?.(err.message, 'error');
    } finally {
      setImportLoading(false);
    }
  };

  const statusBadgeVariant = {
    NEW: 'primary',
    CONTACTED: 'warning',
    QUALIFIED: 'purple',
    CONVERTED: 'success',
    LOST: 'danger',
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#64748B]">Pipeline Management &bull; Phase 1 &amp; Sprint 2</div>
          <h2 className="text-lg sm:text-xl font-bold text-[#0F172A]">Leads Management</h2>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Button
            variant="secondary"
            onClick={() => {
              setImportResult(null);
              setCsvFile(null);
              setIsImportModalOpen(true);
            }}
            className="flex-1 sm:flex-none justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Import CSV
          </Button>
          <Button onClick={() => setIsModalOpen(true)} className="flex-1 sm:flex-none justify-center">
            + Add New Lead
          </Button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-3 sm:p-4 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 w-full sm:max-w-sm">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search lead by name, phone, email..."
            className="w-full border border-[#CBD5E1] rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
          />
          <Button type="submit" variant="secondary" size="sm">Search</Button>
        </form>

        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="flex-1 sm:flex-none border border-[#CBD5E1] rounded-lg px-3 py-1.5 bg-white text-[#0F172A]"
          >
            <option value="">All Sources</option>
            <option value="BRANCH">Branch Walk-in</option>
            <option value="WEBSITE">Website</option>
            <option value="REFERRAL">Referral</option>
            <option value="CALL">Inbound Call</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="flex-1 sm:flex-none border border-[#CBD5E1] rounded-lg px-3 py-1.5 bg-white text-[#0F172A]"
          >
            <option value="">All Statuses</option>
            <option value="NEW">New</option>
            <option value="CONTACTED">Contacted</option>
            <option value="QUALIFIED">Qualified</option>
            <option value="CONVERTED">Converted</option>
            <option value="LOST">Lost</option>
          </select>
        </div>
      </div>

      {/* Leads Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-x-auto custom-scrollbar">
        <table className="w-full text-left text-xs min-w-[820px]">
          <thead className="bg-[#F8FAFC] text-[#64748B] border-b border-[#E2E8F0]">
            <tr>
              <th className="py-3 px-4 font-semibold">Lead Name</th>
              <th className="py-3 px-4 font-semibold">Contact Info</th>
              <th className="py-3 px-4 font-semibold">Source</th>
              <th className="py-3 px-4 font-semibold">Product Interest</th>
              <th className="py-3 px-4 font-semibold">Assigned RM</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-[#0F172A]">
            {isLoading ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#64748B]">Loading leads...</td>
              </tr>
            ) : leads.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[#64748B]">No leads found matching criteria.</td>
              </tr>
            ) : (
              leads.map((lead) => (
                <tr key={lead.id} className="hover:bg-[#F8FAFC]">
                  <td className="py-3.5 px-4 font-bold">{lead.name}</td>
                  <td className="py-3.5 px-4 text-[#64748B]">
                    <div>{lead.email}</div>
                    <div className="text-[11px] text-[#0F172A]">{lead.phone}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge variant="neutral">{lead.source}</Badge>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#0F172A]">{lead.productInterest}</td>
                  <td className="py-3.5 px-4 text-[#64748B]">
                    {!isSalesRep && lead.status !== 'CONVERTED' ? (
                      <select
                        value={lead.assignedToId || ''}
                        onChange={(e) => handleAssignRmChange(lead.id, e.target.value)}
                        className="border border-[#CBD5E1] rounded-lg px-2 py-1 text-[11px] bg-white text-[#0F172A] max-w-[160px]"
                      >
                        <option value="">Unassigned</option>
                        {rms.map((rm) => (
                          <option key={rm.id} value={rm.id}>
                            {rm.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{lead.assignedTo?.name || 'Unassigned'}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge variant={statusBadgeVariant[lead.status] || 'neutral'}>{lead.status}</Badge>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {lead.status !== 'CONVERTED' ? (
                      <div className="inline-flex items-center justify-end gap-2">
                        <select
                          aria-label="Update Lead Status"
                          value={lead.status}
                          onChange={(e) => handleStatusChange(lead.id, e.target.value)}
                          className="border border-[#CBD5E1] rounded-lg px-2 py-1 text-[11px] font-semibold bg-white text-[#0F172A] focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
                        >
                          <option value="NEW">New</option>
                          <option value="CONTACTED">Contacted</option>
                          <option value="QUALIFIED">Qualified</option>
                          <option value="LOST">Lost</option>
                        </select>
                        <Button
                          size="sm"
                          onClick={() => handleConvertLead(lead.id)}
                          className="bg-[#16A34A] hover:bg-[#15803D]"
                        >
                          Convert &rarr;
                        </Button>
                        <button
                          onClick={() => handleDeleteLead(lead)}
                          title="Move Lead to Dustbin"
                          className="p-1.5 rounded-lg text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-2">
                        <Badge variant="success">Converted ✓</Badge>
                        <button
                          onClick={() => handleDeleteLead(lead)}
                          title="Move Lead to Dustbin"
                          className="p-1.5 rounded-lg text-[#94A3B8] hover:text-rose-600 hover:bg-rose-50 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add Lead Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Capture New Lead">
        <form onSubmit={handleCreateLead} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Full Name</label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs"
              placeholder="e.g. Vikram Malhotra"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Phone Number</label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs"
                placeholder="+91 98..."
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Email</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs"
                placeholder="email@domain.com"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Lead Source</label>
              <select
                value={formData.source}
                onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs bg-white"
              >
                <option value="BRANCH">Branch Walk-in</option>
                <option value="WEBSITE">Website Inquiry</option>
                <option value="REFERRAL">Referral</option>
                <option value="CALL">Inbound Call</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Product Interest</label>
              <input
                type="text"
                required
                value={formData.productInterest}
                onChange={(e) => setFormData({ ...formData, productInterest: e.target.value })}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs"
                placeholder="e.g. Home Loan (₹45 L)"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Lead Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs bg-white"
              >
                <option value="NEW">New</option>
                <option value="CONTACTED">Contacted</option>
                <option value="QUALIFIED">Qualified</option>
                <option value="LOST">Lost</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">Assigned RM</label>
              <select
                value={formData.assignedToId}
                onChange={(e) => setFormData({ ...formData, assignedToId: e.target.value })}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs bg-white"
              >
                <option value="">-- Unassigned --</option>
                {rms.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <Button variant="outline" size="sm" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" isLoading={formLoading}>Create Lead</Button>
          </div>
        </form>
      </Modal>

      {/* Bulk CSV Import Modal */}
      <Modal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        title="Bulk Lead CSV Import (Duplicate Protected)"
      >
        <form onSubmit={handleBulkImportSubmit} className="space-y-4">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-[#1E3A8A] flex items-center justify-between gap-3">
            <div>
              <div className="font-bold">Upload up to 500 leads in one click</div>
              <div className="text-[11px] text-blue-700">
                Duplicate emails and phone numbers are automatically detected and skipped.
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-blue-300 text-[#0F357E] rounded-lg font-semibold text-[11px] hover:bg-blue-100 shrink-0"
            >
              <Download className="w-3.5 h-3.5" /> Sample CSV
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1">Select CSV File *</label>
            <input
              type="file"
              accept=".csv,text/csv"
              required
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
              className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs bg-white"
            />
          </div>

          {!isSalesRep && (
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                Default Assigned RM (if not specified in CSV)
              </label>
              <select
                value={defaultImportRmId}
                onChange={(e) => setDefaultImportRmId(e.target.value)}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs bg-white"
              >
                <option value="">-- Leave Unassigned --</option>
                {rms.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {importResult && (
            <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2">
                  <div className="font-bold text-emerald-700 text-base">{importResult.importedCount}</div>
                  <div className="text-[10px] text-emerald-700">Imported</div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2">
                  <div className="font-bold text-amber-700 text-base">{importResult.duplicateCount}</div>
                  <div className="text-[10px] text-amber-700">Duplicates Skipped</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-2">
                  <div className="font-bold text-rose-700 text-base">{importResult.errorCount}</div>
                  <div className="text-[10px] text-rose-700">Invalid Rows</div>
                </div>
              </div>
              {importResult.skippedDuplicates?.length > 0 && (
                <div className="text-[11px] bg-amber-50/70 p-2 rounded border border-amber-200 max-h-24 overflow-y-auto">
                  <strong>Skipped Duplicates:</strong>{' '}
                  {importResult.skippedDuplicates.map((d) => `${d.name} (${d.reason})`).join(', ')}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <Button variant="outline" size="sm" onClick={() => setIsImportModalOpen(false)}>Close</Button>
            <Button type="submit" size="sm" isLoading={importLoading}>Run Bulk Import</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
