import React, { useState, useEffect } from 'react';
import {
  Download,
  TrendingUp,
  Award,
  ShieldCheck,
  PieChart,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { api } from '../services/api';

function formatCurrencyINR(amount) {
  const val = Number(amount || 0);
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
  return `₹${val.toLocaleString('en-IN')}`;
}

export default function ReportsPage({ onNotify }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  const fetchReports = async () => {
    try {
      setLoading(true);
      const res = await api.getReportsSummary();
      setData(res);
    } catch (err) {
      console.error(err);
      onNotify?.(err.message || 'Failed to load reports', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleExportCSV = async () => {
    try {
      const token = localStorage.getItem('crm_token');
      const baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');
      const response = await fetch(`${baseUrl}/reports/export`, {
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) throw new Error('Export failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TrustBank_CRM_Report_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      onNotify?.('Report CSV downloaded successfully', 'success');
    } catch (err) {
      onNotify?.(err.message || 'Failed to export CSV', 'error');
    }
  };

  if (loading && !data) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[400px]">
        <div className="flex items-center gap-3 text-sm text-[#0F357E] font-medium">
          <RefreshCw className="w-5 h-5 animate-spin" />
          <span>Generating Live Bank Performance Reports...</span>
        </div>
      </div>
    );
  }

  const summary = data?.summary || {
    totalDisbursedValue: 0,
    totalPipelineValue: 0,
    wonCount: 0,
    approvedCount: 0,
    totalDeals: 0,
    totalCustomers: 0,
    totalLeads: 0,
    activeRmCount: 0,
    conversionRate: 0,
    averageTATDays: 0,
    slaBreachRate: 0,
    totalTickets: 0,
    breachedTickets: 0,
  };

  const stageCounts = data?.stageCounts || {};
  const stageAmounts = data?.stageAmounts || {};
  const rmLeaderboard = data?.rmLeaderboard || [];
  const products = data?.productsDistribution || [];
  const kycSummary = data?.kycSummary || { verified: 0, pending: 0, rejected: 0, total: 0, compliancePercent: 0 };

  const funnelStages = [
    { key: 'NEW', label: '1. New Inquiry', count: stageCounts.NEW || 0, amount: stageAmounts.NEW || 0 },
    { key: 'CONTACTED', label: '2. Contacted', count: stageCounts.CONTACTED || 0, amount: stageAmounts.CONTACTED || 0 },
    { key: 'DOCUMENTS', label: '3. Documents', count: stageCounts.DOCUMENTS || 0, amount: stageAmounts.DOCUMENTS || 0 },
    { key: 'VERIFICATION', label: '4. Verification', count: stageCounts.VERIFICATION || 0, amount: stageAmounts.VERIFICATION || 0 },
    { key: 'APPROVED', label: '5. Approved', count: stageCounts.APPROVED || 0, amount: stageAmounts.APPROVED || 0 },
    { key: 'WON', label: '6. Disbursed (Won)', count: stageCounts.WON || 0, amount: stageAmounts.WON || 0 },
    { key: 'LOST', label: '7. Closed / Lost', count: stageCounts.LOST || 0, amount: stageAmounts.LOST || 0 },
  ];

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6 bg-[#F8FAFC]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight">
              Bank Analytics &amp; Management Reports
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0]">
              Live Database
            </span>
          </div>
          <p className="text-xs text-[#64748B] mt-0.5">
            Real-time disbursal metrics, pipeline conversion funnel, and Relationship Manager leaderboard.
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <button
            onClick={fetchReports}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#334155] text-xs font-semibold rounded-lg shadow-sm transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-[#0F357E] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg shadow-sm transition shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Top 4 Live KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div className="text-xs font-medium text-[#64748B]">Total Disbursed (Won)</div>
          <div className="text-2xl font-bold text-[#0F172A] my-1">
            {formatCurrencyINR(summary.totalDisbursedValue)}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#16A34A]">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>{summary.wonCount} deal(s) disbursed</span>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div className="text-xs font-medium text-[#64748B]">Total Active Pipeline</div>
          <div className="text-2xl font-bold text-[#0F172A] my-1">
            {formatCurrencyINR(summary.totalPipelineValue)}
          </div>
          <div className="text-xs text-[#64748B]">
            Across {summary.totalDeals} total deal(s)
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div className="text-xs font-medium text-[#64748B]">Conversion Efficiency</div>
          <div className="flex items-center justify-between my-1">
            <span className="text-2xl font-bold text-[#0F172A]">{summary.conversionRate}%</span>
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#EFF6FF] text-[#0F357E]">
              {summary.totalLeads} Leads
            </span>
          </div>
          <div className="text-xs text-[#64748B]">Won deals vs. total leads</div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div className="text-xs font-medium text-[#64748B]">Average Disbursal TAT</div>
          <div className="text-2xl font-bold text-[#0F172A] my-1">
            {summary.averageTATDays > 0 ? `${summary.averageTATDays} Days` : 'N/A'}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0F357E]">
            <Clock className="w-3.5 h-3.5" />
            <span>Target SLA: &le; 5 Days</span>
          </div>
        </div>
      </div>

      {/* Live Pipeline Funnel Visual Stage Card */}
      <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A]">
              Loan Application Pipeline &amp; Stage Funnel (Live)
            </h2>
            <p className="text-xs text-[#64748B]">
              Real-time count and value of deals across underwriting stages
            </p>
          </div>
          <span className="text-xs font-semibold text-[#0F357E]">
            Total Leads: {summary.totalLeads} &bull; Total Deals: {summary.totalDeals}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 pt-2">
          {funnelStages.map((item) => (
            <div key={item.key} className="p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex flex-col justify-between">
              <div>
                <span className="text-[11px] font-semibold text-[#475569]">{item.label}</span>
                <div className="text-lg font-bold text-[#0F172A] mt-1">{item.count}</div>
              </div>
              <div className="mt-2 pt-2 border-t border-[#E2E8F0] text-[10px] text-[#64748B]">
                <span>{formatCurrencyINR(item.amount)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live RM Performance Leaderboard */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="p-5 border-b border-[#E2E8F0] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#D97706]" />
              <span>Relationship Manager (RM) Performance Leaderboard</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Ranked by total loan disbursal value, target achievement, and task SLA score
            </p>
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 bg-[#EFF6FF] text-[#0F357E] rounded-md border border-[#BFDBFE]">
            {rmLeaderboard.length} Active RM{rmLeaderboard.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          {rmLeaderboard.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              No active Relationship Managers found yet. Add RMs from <strong>Users &amp; Roles</strong>.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs min-w-[680px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] font-semibold">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Relationship Manager</th>
                  <th className="py-3 px-4">Active Pipeline</th>
                  <th className="py-3 px-4">Deals Won</th>
                  <th className="py-3 px-4">Total Disbursed (₹)</th>
                  <th className="py-3 px-4">Target (₹50L)</th>
                  <th className="py-3 px-4">Conv. %</th>
                  <th className="py-3 px-4 text-center">Task SLA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {rmLeaderboard.map((rm, index) => (
                  <tr key={rm.id} className="hover:bg-[#F8FAFC] transition">
                    <td className="py-3 px-4 font-bold">
                      {index === 0 ? (
                        <span className="w-5 h-5 rounded-full bg-[#FEF3C7] text-[#D97706] inline-flex items-center justify-center text-[10px] font-bold">
                          1
                        </span>
                      ) : index === 1 ? (
                        <span className="w-5 h-5 rounded-full bg-[#F1F5F9] text-[#475569] inline-flex items-center justify-center text-[10px] font-bold">
                          2
                        </span>
                      ) : index === 2 ? (
                        <span className="w-5 h-5 rounded-full bg-[#FFEDD5] text-[#C2410C] inline-flex items-center justify-center text-[10px] font-bold">
                          3
                        </span>
                      ) : (
                        <span className="text-[#64748B] ml-1.5">{index + 1}</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#0F172A]">{rm.name}</div>
                      <div className="text-[11px] text-[#64748B]">{rm.email}</div>
                    </td>
                    <td className="py-3 px-4 text-[#334155]">
                      {formatCurrencyINR(rm.activePipelineValue)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F172A]">
                      {rm.wonDeals} Deals
                    </td>
                    <td className="py-3 px-4 font-bold text-[#16A34A]">
                      {formatCurrencyINR(rm.totalDisbursed)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="w-28 bg-[#E2E8F0] rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-[#0F357E] h-2 rounded-full"
                          style={{ width: `${Math.min(100, rm.targetAchievementPercent)}%` }}
                        ></div>
                      </div>
                      <span className="text-[10px] text-[#64748B] font-medium mt-0.5 inline-block">
                        {rm.targetAchievementPercent}% achieved
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#0F172A]">
                      {rm.conversionRate}%
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0]">
                        {rm.slaScore}% on-time
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Two Column Section: Products & Regulatory Compliance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Loan Product Portfolio Mix */}
        <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[#0F357E]" />
              <span>Loan Product Portfolio Distribution</span>
            </h2>
            <span className="text-xs text-[#64748B]">
              Pipeline: {formatCurrencyINR(summary.totalPipelineValue)}
            </span>
          </div>

          {products.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              No loan deals created yet. Add deals in <strong>Deals (Pipeline)</strong> to view live portfolio distribution.
            </div>
          ) : (
            <div className="space-y-3.5">
              {products.map((prod, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#334155]">
                    <span>{prod.name} ({prod.count} deal{prod.count === 1 ? '' : 's'})</span>
                    <span className="text-[#0F172A] font-bold">{prod.volume} ({prod.percentage}%)</span>
                  </div>
                  <div className="w-full bg-[#E2E8F0] rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-[#0F357E] h-2 rounded-full transition-all"
                      style={{ width: `${prod.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Regulatory & Risk Audit Summary (100% Live) */}
        <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                <span>Regulatory &amp; Risk Compliance Metrics</span>
              </h2>
              <span className="text-xs text-[#16A34A] font-semibold">Live Audit</span>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <div className="font-semibold text-[#0F172A]">KYC Compliance Status</div>
                  <div className="text-[11px] text-[#64748B]">
                    {kycSummary.verified} verified, {kycSummary.pending} pending, {kycSummary.rejected} rejected ({kycSummary.total} total)
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#DCFCE7] text-[#16A34A]">
                  {kycSummary.compliancePercent}% Verified
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <div className="font-semibold text-[#0F172A]">Maker-Checker Dual Approval</div>
                  <div className="text-[11px] text-[#64748B]">
                    {summary.approvedCount} deal(s) sanctioned under Maker ≠ Checker enforcement
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-[#EFF6FF] text-[#0F357E]">
                  100% Enforced
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <div className="font-semibold text-[#0F172A]">Support Ticket SLA Breach Rate</div>
                  <div className="text-[11px] text-[#64748B]">
                    {summary.breachedTickets} breached out of {summary.totalTickets} ticket(s)
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                    summary.slaBreachRate <= 5
                      ? 'bg-[#DCFCE7] text-[#16A34A]'
                      : 'bg-[#FEE2E2] text-[#DC2626]'
                  }`}
                >
                  {summary.slaBreachRate}%
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E2E8F0] text-[11px] text-[#64748B] flex items-center justify-between">
            <span>Database Engine: <strong>Cloud PostgreSQL</strong></span>
            <span>Audit Trail: <strong>Immutable</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
}
