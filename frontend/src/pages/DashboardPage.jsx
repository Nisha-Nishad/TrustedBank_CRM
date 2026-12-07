import React, { useEffect, useState } from 'react';
import { TrendingUp, Plus, RefreshCw, CheckCircle2, Activity } from 'lucide-react';
import { api } from '../services/api';

function formatCurrencyINR(amount) {
  const val = Number(amount || 0);
  if (val >= 10000000) {
    return `₹${(val / 10000000).toFixed(2)} Cr`;
  }
  if (val >= 100000) {
    return `₹${(val / 100000).toFixed(2)} L`;
  }
  return `₹${val.toLocaleString('en-IN')}`;
}

export default function DashboardPage({ user, setActivePage, onNotify }) {
  const currentUser = user || JSON.parse(localStorage.getItem('crm_user') || '{}');
  const firstName = (currentUser?.name || 'User').split(' ')[0];

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    totalLeads: 0,
    totalCustomers: 0,
    wonDealsCount: 0,
    wonDealsValue: 0,
    totalPipelineValue: 0,
    conversionRate: 0,
    pendingTodayTasksCount: 0,
  });
  const [stageBreakdown, setStageBreakdown] = useState({});
  const [recentActivities, setRecentActivities] = useState([]);
  const [tasks, setTasks] = useState([]);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const [dashRes, tasksRes] = await Promise.all([
        api.getDashboardSummary(),
        api.getTasks({ tab: 'today' }),
      ]);

      if (dashRes?.summary) {
        setSummary(dashRes.summary);
      }
      setStageBreakdown(dashRes?.stageBreakdown || {});
      setRecentActivities(dashRes?.recentActivities || []);
      setTasks(tasksRes?.tasks || []);
    } catch (err) {
      onNotify?.(err.message || 'Failed to load live dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleToggleTask = async (taskId) => {
    try {
      await api.toggleTaskComplete(taskId);
      onNotify?.('Task status updated!', 'success');
      fetchDashboardData();
    } catch (err) {
      onNotify?.(err.message || 'Could not update task', 'error');
    }
  };

  const STAGE_META = [
    { key: 'NEW', name: 'New' },
    { key: 'CONTACTED', name: 'Contacted' },
    { key: 'DOCUMENTS', name: 'Documents' },
    { key: 'VERIFICATION', name: 'Verification' },
    { key: 'APPROVED', name: 'Approved' },
    { key: 'WON', name: 'Won' },
    { key: 'LOST', name: 'Lost' },
  ];

  const maxStageCount = Math.max(
    1,
    ...STAGE_META.map((s) => stageBreakdown[s.key]?.count || 0)
  );

  const pipelineStages = STAGE_META.map((s) => {
    const count = stageBreakdown[s.key]?.count || 0;
    const heightPercent = count === 0 ? 0 : Math.max(10, Math.round((count / maxStageCount) * 100));
    return {
      key: s.key,
      name: s.name,
      count,
      amount: stageBreakdown[s.key]?.amount || 0,
      heightPercent,
    };
  });

  const typeBadgeStyles = {
    CALL: 'bg-[#DBEAFE] text-[#1E40AF] border border-[#BFDBFE]',
    MEETING: 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]',
    EMAIL: 'bg-[#EDE9FE] text-[#6D28D9] border border-[#DDD6FE]',
    FOLLOW_UP: 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]',
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6 bg-[#F8FAFC]">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight">
            Branch Performance Dashboard
          </h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Welcome back, <strong className="text-[#0F172A]">{firstName}</strong>. Here is your live database overview.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={fetchDashboardData}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#334155] text-xs font-semibold rounded-lg shadow-sm transition disabled:opacity-50"
            title="Refresh live metrics"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            onClick={() => setActivePage('leads')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0F357E] hover:bg-[#1E3A8A] text-white text-xs font-semibold rounded-lg shadow-sm transition flex-1 sm:flex-none"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Lead</span>
          </button>
        </div>
      </div>

      {/* Row of 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Leads */}
        <button
          onClick={() => setActivePage('leads')}
          className="text-left bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm hover:border-[#0F357E]/40 transition flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-[#64748B]">Total Leads</div>
          <div className="text-3xl font-bold text-[#0F172A] my-1">
            {loading ? '—' : summary.totalLeads.toLocaleString('en-IN')}
          </div>
          <div>
            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#EFF6FF] text-[#0F357E]">
              Live DB Count
            </span>
          </div>
        </button>

        {/* Card 2: Active Customers */}
        <button
          onClick={() => setActivePage('customers')}
          className="text-left bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm hover:border-[#0F357E]/40 transition flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-[#64748B]">Active Customers</div>
          <div className="text-3xl font-bold text-[#0F172A] my-1">
            {loading ? '—' : summary.totalCustomers.toLocaleString('en-IN')}
          </div>
          <div>
            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-[#DCFCE7] text-[#16A34A]">
              Registered Profiles
            </span>
          </div>
        </button>

        {/* Card 3: Won Deals */}
        <button
          onClick={() => setActivePage('deals')}
          className="text-left bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm hover:border-[#0F357E]/40 transition flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-[#64748B]">Won Deals Value</div>
          <div className="text-3xl font-bold text-[#0F172A] my-1">
            {loading ? '—' : formatCurrencyINR(summary.wonDealsValue)}
          </div>
          <div className="text-xs text-[#64748B]">
            {summary.wonDealsCount} won &bull; Pipeline: {formatCurrencyINR(summary.totalPipelineValue)}
          </div>
        </button>

        {/* Card 4: Conversion Rate */}
        <button
          onClick={() => setActivePage('reports')}
          className="text-left bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm hover:border-[#0F357E]/40 transition flex flex-col justify-between"
        >
          <div className="text-xs font-medium text-[#64748B]">Conversion Rate</div>
          <div className="flex items-center justify-between my-1">
            <span className="text-3xl font-bold text-[#0F172A]">
              {loading ? '—' : `${summary.conversionRate}%`}
            </span>
            <span className="w-7 h-7 rounded-full bg-[#EFF6FF] text-[#0F357E] flex items-center justify-center shadow-sm">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xs text-[#64748B]">
            {summary.pendingTodayTasksCount} task(s) due today
          </div>
        </button>
      </div>

      {/* Middle Grid: Deals by Pipeline Stage Bar Chart & Today Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left: Deals by Pipeline Stage */}
        <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Deals by Pipeline Stage (Live)
            </h2>
            <button
              onClick={() => setActivePage('deals')}
              className="text-xs font-semibold text-[#0F357E] hover:underline"
            >
              Open Pipeline &rarr;
            </button>
          </div>

          <div className="relative pt-6 pb-2 overflow-x-auto custom-scrollbar">
            <div className="min-w-[320px] relative">
              {/* Horizontal Gridlines */}
              <div className="absolute inset-x-0 top-0 bottom-8 flex flex-col justify-between pointer-events-none opacity-40">
                <div className="border-b border-[#E2E8F0]"></div>
                <div className="border-b border-[#E2E8F0]"></div>
                <div className="border-b border-[#E2E8F0]"></div>
                <div className="border-b border-[#E2E8F0]"></div>
              </div>

              {/* Vertical Bars Columns */}
              <div className="relative z-10 flex items-end justify-between gap-1.5 sm:gap-3 h-48 px-1 sm:px-2">
                {pipelineStages.map((stage) => (
                  <div
                    key={stage.key}
                    className="flex-1 flex flex-col items-center justify-end h-full group"
                    title={`${stage.name}: ${stage.count} deals (${formatCurrencyINR(stage.amount)})`}
                  >
                    <span className="text-[10px] sm:text-[11px] font-semibold text-[#0F172A] mb-1.5">
                      {stage.count}
                    </span>

                    <div
                      className="w-full max-w-[42px] bg-[#E2E8F0] rounded-t flex items-end overflow-hidden"
                      style={{ height: '100%' }}
                    >
                      <div
                        className="w-full bg-[#0F357E] rounded-t transition-all duration-500 group-hover:bg-[#1E3A8A]"
                        style={{ height: `${stage.heightPercent}%` }}
                      ></div>
                    </div>

                    <span
                      className="text-[10px] sm:text-[11px] text-[#475569] font-medium mt-2 text-center truncate max-w-[64px]"
                      title={stage.name}
                    >
                      {stage.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live Today Tasks */}
        <div className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-[#0F172A]">Today Tasks</h2>
              <button
                onClick={() => setActivePage('tasks')}
                className="text-xs font-semibold text-[#0F357E] hover:underline"
              >
                View All &rarr;
              </button>
            </div>

            {loading ? (
              <div className="text-xs text-[#64748B] py-6 text-center">Loading tasks...</div>
            ) : tasks.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-xs font-semibold text-[#0F172A]">No pending tasks for today!</p>
                <button
                  onClick={() => setActivePage('tasks')}
                  className="text-xs font-semibold text-[#0F357E] hover:underline"
                >
                  + Create a Task
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                {tasks.slice(0, 5).map((task) => {
                  const isDone = task.status === 'COMPLETED';
                  return (
                    <div key={task.id} className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={isDone}
                          onChange={() => handleToggleTask(task.id)}
                          className="w-4 h-4 rounded border-[#CBD5E1] text-[#0F357E] focus:ring-[#0F357E] cursor-pointer shrink-0"
                        />
                        <span
                          className={`truncate ${
                            isDone
                              ? 'text-[#94A3B8] line-through'
                              : 'text-[#0F172A] font-medium'
                          }`}
                        >
                          {task.title}
                        </span>
                      </label>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                          typeBadgeStyles[task.type] || typeBadgeStyles.FOLLOW_UP
                        }`}
                      >
                        {task.type}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Section: Live Recent Activity Timeline */}
      <div id="recent-activity-section" className="bg-white p-5 rounded-xl border border-[#E2E8F0] shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0F357E]" />
            Recent Activity Timeline (Live)
          </h2>
          {currentUser?.role === 'ADMIN' && (
            <button
              onClick={() => setActivePage('audit')}
              className="text-xs font-semibold text-[#0F357E] hover:underline"
            >
              Full Audit Trail &rarr;
            </button>
          )}
        </div>

        {loading ? (
          <div className="text-xs text-[#64748B] py-6 text-center">Loading activity timeline...</div>
        ) : recentActivities.length === 0 ? (
          <div className="text-xs text-[#64748B] py-6 text-center">
            No recent activity recorded yet. Start by adding a Lead, Customer, or Deal!
          </div>
        ) : (
          <div className="relative pl-2 space-y-4 text-xs">
            <div className="absolute left-[84px] top-2 bottom-2 w-px bg-[#CBD5E1] hidden sm:block"></div>

            {recentActivities.map((act) => {
              const timeStr = new Date(act.createdAt).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <div
                  key={act.id}
                  className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <span className="text-[#64748B] w-16 text-[11px] font-mono shrink-0">
                      {timeStr}
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#0F357E] ring-4 ring-white shrink-0 z-10"></span>
                    <span className="text-[#0F172A] truncate">
                      {act.details || `${act.action} on ${act.entityType}`}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#64748B] font-medium pl-20 sm:pl-0 shrink-0">
                    {act.user?.name || 'System'} ({act.action})
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
