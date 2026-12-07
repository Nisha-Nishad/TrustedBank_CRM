import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bell,
  X,
  Users,
  User,
  MessageSquare,
  ArrowRight,
  Building,
  Loader2,
  Menu,
  CheckCheck,
  CheckCircle2,
  XCircle,
  FileCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';

export default function Navbar({ user, onNavigate, onToggleMobileMenu }) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState({ customers: [], leads: [], deals: [] });
  const searchContainerRef = useRef(null);

  // Live In-App Notifications State
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifContainerRef = useRef(null);

  const fetchNotifications = async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // Non-blocking background poll
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleMarkNotifRead = async (notif) => {
    try {
      if (!notif.isRead) {
        await api.markNotificationRead(notif.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      setIsNotifOpen(false);
      if (notif.entityType === 'CUSTOMER' && notif.entityId) {
        onNavigate?.('customer-detail', notif.entityId);
      } else if (notif.entityType === 'DEAL') {
        onNavigate?.('deals');
      } else if (notif.entityType === 'LEAD') {
        onNavigate?.('leads');
      } else if (notif.entityType === 'TICKET') {
        onNavigate?.('tickets');
      }
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const roleName = user?.role === 'ADMIN' ? 'Admin' : user?.role === 'SALES_REP' ? 'Sales RM' : 'Manager';
  const displayName = user?.name || 'Rahul Sharma';
  const roleSubtitle = user?.role === 'ADMIN' ? 'System Administrator' : user?.role === 'SALES_REP' ? 'Relationship Manager' : 'Branch Manager';

  // Debounced search effect
  useEffect(() => {
    if (!query || query.trim().length < 2) {
      setResults({ customers: [], leads: [], deals: [] });
      setLoading(false);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const data = await api.search(query.trim());
        setResults({
          customers: data.customers || [],
          leads: data.leads || [],
          deals: data.deals || [],
        });
      } catch (err) {
        console.error('Search error:', err);
      } finally {
        setLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query]);

  // Click outside listener to close dropdowns
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const totalResults = results.customers.length + results.leads.length + results.deals.length;

  const handleSelectCustomer = (customerId) => {
    setIsOpen(false);
    setQuery('');
    onNavigate?.('customer-detail', customerId);
  };

  const handleSelectLead = () => {
    setIsOpen(false);
    setQuery('');
    onNavigate?.('leads');
  };

  const handleSelectDeal = () => {
    setIsOpen(false);
    setQuery('');
    onNavigate?.('deals');
  };

  return (
    <header className="h-16 bg-white border-b border-[#E2E8F0] px-3 sm:px-6 md:px-8 flex items-center justify-between shrink-0 relative z-30 gap-2 sm:gap-4">
      {/* Left Area: Mobile Hamburger + Omnisearch */}
      <div className="flex items-center gap-2 flex-1 max-w-[440px]">
        {/* Mobile Hamburger Menu Toggle */}
        <button
          onClick={onToggleMobileMenu}
          className="md:hidden p-2 rounded-lg text-[#334155] hover:bg-[#F1F5F9] transition shrink-0"
          aria-label="Open Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Global Omnisearch Container */}
        <div ref={searchContainerRef} className="relative flex-1 min-w-0">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#94A3B8]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsOpen(true);
              }}
              onFocus={() => setIsOpen(true)}
              placeholder="Search leads, customers, deals..."
              className="w-full bg-white border border-[#E2E8F0] text-xs rounded-lg pl-9 pr-8 py-2 text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-1 focus:ring-[#0F357E] shadow-sm"
            />
            {query ? (
              <button
                onClick={() => {
                  setQuery('');
                  setResults({ customers: [], leads: [], deals: [] });
                }}
                className="absolute right-2.5 top-2.5 text-[#94A3B8] hover:text-[#0F172A]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          {/* Search Results Dropdown */}
          {isOpen && (
            <div className="absolute left-0 top-11 bg-white border border-[#CBD5E1] rounded-xl shadow-xl overflow-hidden text-xs z-50 max-h-[460px] overflow-y-auto custom-scrollbar w-[calc(100vw-24px)] max-w-[420px]">
            {/* Quick Search Guide when no query or query < 2 */}
            {query.length < 2 && (
              <div className="p-4 bg-[#F8FAFC]">
                <div className="text-[11px] font-bold text-[#475569] uppercase tracking-wider mb-2">
                  🔍 What you can search:
                </div>
                <div className="space-y-1.5 text-xs text-[#334155]">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#0F357E]">Customer Name:</span>
                    <span>Rohit Mehta, Priya Patel, Sneha Joshi</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#0F357E]">Phone Number:</span>
                    <span className="font-mono text-[11px]">98201, 98202, 98203</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#0F357E]">Loan Product:</span>
                    <span>Home Loan, Business Loan, Car Loan</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#0F357E]">City / Stage:</span>
                    <span>Mumbai, Ahmedabad, Approved, Won</span>
                  </div>
                </div>
              </div>
            )}

            {/* Loading Indicator */}
            {loading && (
              <div className="p-4 flex items-center justify-center gap-2 text-xs text-[#0F357E]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Searching banking records across database...</span>
              </div>
            )}

            {/* Results Display */}
            {!loading && query.length >= 2 && (
              <div>
                {totalResults === 0 ? (
                  <div className="p-6 text-center text-[#64748B]">
                    <div className="font-semibold text-[#0F172A]">No banking records found</div>
                    <div className="text-[11px] mt-1">
                      No customer, lead, or deal matched "{query}"
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {/* Matching Customers */}
                    {results.customers.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                          <Users className="w-3 h-3 text-[#0F357E]" />
                          <span>Customers ({results.customers.length})</span>
                        </div>
                        {results.customers.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => handleSelectCustomer(c.id)}
                            className="w-full px-2.5 py-2 hover:bg-[#EFF6FF] rounded-lg text-left flex items-center justify-between transition group"
                          >
                            <div>
                              <div className="font-semibold text-[#0F172A] group-hover:text-[#0F357E]">
                                {c.name}
                              </div>
                              <div className="text-[11px] text-[#64748B]">
                                {c.phone} &bull; {c.city || 'India'} &bull; <span className="font-medium text-[#0F357E]">{c.type}</span>
                              </div>
                            </div>
                            <span className="text-[10px] font-semibold text-[#0F357E] flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                              <span>Customer 360</span>
                              <ArrowRight className="w-3 h-3" />
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Matching Leads */}
                    {results.leads.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                          <User className="w-3 h-3 text-[#2563EB]" />
                          <span>Leads / Inquiries ({results.leads.length})</span>
                        </div>
                        {results.leads.map((l) => (
                          <button
                            key={l.id}
                            onClick={handleSelectLead}
                            className="w-full px-2.5 py-2 hover:bg-[#EFF6FF] rounded-lg text-left flex items-center justify-between transition group"
                          >
                            <div>
                              <div className="font-semibold text-[#0F172A] group-hover:text-[#0F357E]">
                                {l.name}
                              </div>
                              <div className="text-[11px] text-[#64748B]">
                                Interest: <span className="font-semibold text-[#0F172A]">{l.productInterest}</span> &bull; {l.phone}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F1F5F9] text-[#475569]">
                              {l.status}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Matching Deals */}
                    {results.deals.length > 0 && (
                      <div className="p-2">
                        <div className="px-2 py-1 text-[10px] font-bold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                          <MessageSquare className="w-3 h-3 text-[#16A34A]" />
                          <span>Deals & Loan Pipeline ({results.deals.length})</span>
                        </div>
                        {results.deals.map((d) => (
                          <button
                            key={d.id}
                            onClick={handleSelectDeal}
                            className="w-full px-2.5 py-2 hover:bg-[#EFF6FF] rounded-lg text-left flex items-center justify-between transition group"
                          >
                            <div>
                              <div className="font-semibold text-[#0F172A] group-hover:text-[#0F357E]">
                                {d.title}
                              </div>
                              <div className="text-[11px] text-[#64748B]">
                                Customer: {d.customer?.name} &bull; <strong className="text-[#16A34A]">₹{(d.amount / 100000).toFixed(1)} Lakh</strong>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#DCFCE7] text-[#16A34A] border border-[#BBF7D0]">
                              {d.stage}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* Right User Bar */}
      <div className="flex items-center gap-2 sm:gap-4 shrink-0">
        {/* Live In-App Notification Center */}
        <div ref={notifContainerRef} className="relative">
          <button
            onClick={() => {
              setIsNotifOpen((prev) => !prev);
              if (!isNotifOpen) fetchNotifications();
            }}
            className="relative p-1.5 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition"
            title="Notifications"
            aria-label="Open Notifications"
          >
            <Bell className="w-4 h-4 sm:w-5 sm:h-5 text-[#334155]" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-[#DC2626] text-white text-[9px] font-bold rounded-full flex items-center justify-center ring-2 ring-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 top-11 w-[calc(100vw-24px)] max-w-[360px] bg-white border border-[#CBD5E1] rounded-xl shadow-xl z-50 overflow-hidden">
              <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#0F172A]">Notifications</span>
                  {unreadCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-700 rounded-full">
                      {unreadCount} new
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F357E] hover:underline"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-[360px] overflow-y-auto custom-scrollbar divide-y divide-[#F1F5F9]">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#64748B]">
                    <Sparkles className="w-6 h-6 text-[#CBD5E1] mx-auto mb-2" />
                    No notifications yet. You are all caught up!
                  </div>
                ) : (
                  notifications.map((n) => {
                    const isPositive = n.type === 'DEAL_APPROVED' || n.type === 'KYC_VERIFIED';
                    const isNegative = n.type === 'DEAL_REJECTED' || n.type === 'KYC_REJECTED';
                    return (
                      <button
                        key={n.id}
                        onClick={() => handleMarkNotifRead(n)}
                        className={`w-full text-left px-4 py-3 hover:bg-[#F8FAFC] transition flex items-start gap-2.5 ${
                          !n.isRead ? 'bg-blue-50/40' : ''
                        }`}
                      >
                        <div className="mt-0.5 shrink-0">
                          {isPositive ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : isNegative ? (
                            <XCircle className="w-4 h-4 text-rose-600" />
                          ) : (
                            <FileCheck className="w-4 h-4 text-[#0F357E]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs ${!n.isRead ? 'font-bold text-[#0F172A]' : 'font-semibold text-[#334155]'}`}>
                              {n.title}
                            </span>
                            {!n.isRead && (
                              <span className="w-2 h-2 rounded-full bg-[#0F357E] shrink-0" />
                            )}
                          </div>
                          <p className="text-[11px] text-[#64748B] mt-0.5 line-clamp-2">
                            {n.message}
                          </p>
                          <div className="text-[10px] text-[#94A3B8] mt-1">
                            {new Date(n.createdAt).toLocaleString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Info */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#0F357E] text-white flex items-center justify-center font-bold text-xs shadow-sm overflow-hidden border border-[#E2E8F0] shrink-0">
            {user?.name ? (
              user.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')
                .toUpperCase()
            ) : (
              'NN'
            )}
          </div>
          <div className="hidden sm:block">
            <div className="text-xs font-bold text-[#0F172A] leading-tight truncate max-w-[150px]">
              {displayName}
            </div>
            <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#EFF6FF] text-[#0F357E] border border-[#BFDBFE]">
              {roleName}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
