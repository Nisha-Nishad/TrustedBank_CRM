const prisma = require('../config/db');

function formatVolume(amount) {
  const val = Number(amount || 0);
  if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
  if (val >= 100000) return `₹${(val / 100000).toFixed(1)} L`;
  return `₹${val.toLocaleString('en-IN')}`;
}

const LOAN_LABELS = {
  HOME_LOAN: 'Home Loan',
  BUSINESS_LOAN: 'Business Loan',
  PERSONAL_LOAN: 'Personal Loan',
  AUTO_LOAN: 'Auto Loan',
  GOLD_LOAN: 'Gold Loan',
  EDUCATION_LOAN: 'Education Loan',
};

/**
 * Generate 100% Real, Live Database Bank CRM Reports & Analytics (Zero Mock Fallbacks)
 */
async function getReportsSummary(req, res, next) {
  try {
    const isRep = req.user.role === 'SALES_REP';
    const repId = req.user.id;

    const dealWhere = isRep ? { ownerId: repId } : {};
    const customerWhere = isRep ? { createdById: repId } : {};
    const leadWhere = isRep ? { assignedToId: repId } : {};
    const ticketWhere = isRep ? { assignedToId: repId } : {};

    const [deals, customers, leads, rms, tasks, tickets] = await Promise.all([
      prisma.deal.findMany({
        where: dealWhere,
        include: {
          customer: { select: { id: true, name: true, city: true, type: true } },
          owner: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.customer.findMany({
        where: customerWhere,
        select: { id: true, name: true, type: true, city: true, kycStatus: true },
      }),
      prisma.lead.findMany({
        where: leadWhere,
        select: { id: true, status: true, source: true },
      }),
      prisma.user.findMany({
        where: { role: 'SALES_REP', isActive: true },
        select: { id: true, name: true, email: true },
      }),
      prisma.task.findMany({
        select: { id: true, status: true, dueDate: true, type: true, assignedToId: true },
      }),
      prisma.ticket.findMany({
        where: ticketWhere,
        select: { id: true, status: true, dueDate: true, resolvedAt: true },
      }),
    ]);

    // Real Stage Metrics matching schema.prisma Deal.stage values
    const stageCounts = {
      NEW: 0,
      CONTACTED: 0,
      DOCUMENTS: 0,
      VERIFICATION: 0,
      APPROVED: 0,
      WON: 0,
      LOST: 0,
    };

    const stageAmounts = {
      NEW: 0,
      CONTACTED: 0,
      DOCUMENTS: 0,
      VERIFICATION: 0,
      APPROVED: 0,
      WON: 0,
      LOST: 0,
    };

    let totalPipelineValue = 0;
    let totalDisbursedValue = 0;
    let wonCount = 0;
    let approvedCount = 0;
    let tatDaysSum = 0;
    let tatSamples = 0;

    deals.forEach((d) => {
      const amt = Number(d.amount || 0);
      if (d.stage !== 'LOST') {
        totalPipelineValue += amt;
      }
      if (stageCounts[d.stage] !== undefined) {
        stageCounts[d.stage] += 1;
        stageAmounts[d.stage] += amt;
      }
      if (d.stage === 'APPROVED' || d.approvalStatus === 'APPROVED') {
        approvedCount += 1;
      }
      if (d.stage === 'WON') {
        wonCount += 1;
        totalDisbursedValue += amt;
        if (d.closedAt && d.createdAt) {
          const days = Math.max(0.1, (new Date(d.closedAt) - new Date(d.createdAt)) / (1000 * 60 * 60 * 24));
          tatDaysSum += days;
          tatSamples += 1;
        }
      }
    });

    const averageTATDays = tatSamples > 0 ? Number((tatDaysSum / tatSamples).toFixed(1)) : 0;

    // Real RM Performance Leaderboard (₹50 Lakh = 5,000,000 target)
    const TARGET_PER_RM = 5000000;
    const rmStats = rms.map((rm) => {
      const rmDeals = deals.filter((d) => d.ownerId === rm.id);
      const rmWonDeals = rmDeals.filter((d) => d.stage === 'WON');
      const rmTotalDisbursed = rmWonDeals.reduce((sum, d) => sum + Number(d.amount || 0), 0);
      const rmActiveDeals = rmDeals.filter((d) => d.stage !== 'WON' && d.stage !== 'LOST');
      const rmTasks = tasks.filter((t) => t.assignedToId === rm.id);
      const rmTasksCompleted = rmTasks.filter((t) => t.status === 'COMPLETED').length;
      const slaScore = rmTasks.length > 0 ? Math.round((rmTasksCompleted / rmTasks.length) * 100) : 100;

      return {
        id: rm.id,
        name: rm.name,
        email: rm.email,
        assignedDeals: rmDeals.length,
        wonDeals: rmWonDeals.length,
        totalDisbursed: rmTotalDisbursed,
        activePipelineValue: rmActiveDeals.reduce((sum, d) => sum + Number(d.amount || 0), 0),
        conversionRate:
          rmDeals.length > 0 ? Number(((rmWonDeals.length / rmDeals.length) * 100).toFixed(1)) : 0,
        targetAmount: TARGET_PER_RM,
        targetAchievementPercent: Number(((rmTotalDisbursed / TARGET_PER_RM) * 100).toFixed(1)),
        slaScore,
      };
    });

    rmStats.sort((a, b) => b.totalDisbursed - a.totalDisbursed);

    // Real Customer Segment Distribution
    const individualCount = customers.filter((c) => c.type === 'INDIVIDUAL').length;
    const businessCount = customers.filter((c) => c.type === 'BUSINESS').length;
    const tierDistribution = {
      Individual: individualCount,
      Corporate: businessCount,
    };

    // Real KYC Status Summary from Customer.kycStatus
    const kycVerified = customers.filter((c) => c.kycStatus === 'VERIFIED').length;
    const kycPending = customers.filter((c) => c.kycStatus === 'PENDING' || !c.kycStatus).length;
    const kycRejected = customers.filter((c) => c.kycStatus === 'REJECTED').length;
    const kycCompliancePercent =
      customers.length > 0 ? Number(((kycVerified / customers.length) * 100).toFixed(1)) : 0;

    const kycSummary = {
      verified: kycVerified,
      pending: kycPending,
      rejected: kycRejected,
      total: customers.length,
      compliancePercent: kycCompliancePercent,
    };

    // Real SLA Breach Rate from Tickets
    const now = new Date();
    const breachedTickets = tickets.filter((t) => {
      if (!t.dueDate) return false;
      const due = new Date(t.dueDate);
      if (t.status === 'RESOLVED' || t.status === 'CLOSED') {
        return t.resolvedAt ? new Date(t.resolvedAt) > due : false;
      }
      return due < now;
    }).length;
    const slaBreachRate =
      tickets.length > 0 ? Number(((breachedTickets / tickets.length) * 100).toFixed(1)) : 0;

    // Real Loan Product Portfolio Distribution from Deals
    const productMap = {};
    const totalDealVolume = deals.reduce((s, d) => s + Number(d.amount || 0), 0);
    deals.forEach((d) => {
      const key = d.loanType || 'PERSONAL_LOAN';
      if (!productMap[key]) {
        productMap[key] = { key, name: LOAN_LABELS[key] || key.replace(/_/g, ' '), amount: 0, count: 0 };
      }
      productMap[key].amount += Number(d.amount || 0);
      productMap[key].count += 1;
    });

    const productsDistribution = Object.values(productMap)
      .sort((a, b) => b.amount - a.amount)
      .map((p) => ({
        name: p.name,
        count: p.count,
        amount: p.amount,
        volume: formatVolume(p.amount),
        percentage: totalDealVolume > 0 ? Math.round((p.amount / totalDealVolume) * 100) : 0,
      }));

    // Real Conversion Rate
    const conversionRate =
      leads.length > 0 ? Number(((wonCount / leads.length) * 100).toFixed(1)) : 0;

    return res.json({
      summary: {
        totalDisbursedValue,
        totalPipelineValue,
        wonCount,
        approvedCount,
        totalDeals: deals.length,
        totalCustomers: customers.length,
        totalLeads: leads.length,
        activeRmCount: rms.length,
        conversionRate,
        averageTATDays,
        slaBreachRate,
        totalTickets: tickets.length,
        breachedTickets,
      },
      stageCounts,
      stageAmounts,
      rmLeaderboard: rmStats,
      tierDistribution,
      kycSummary,
      productsDistribution,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Export Deals & Pipeline to CSV format
 */
async function exportPipelineCSV(req, res, next) {
  try {
    const deals = await prisma.deal.findMany({
      include: {
        customer: { select: { name: true, phone: true, city: true } },
        owner: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const headers = ['Deal Title', 'Customer Name', 'City', 'Product / Stage', 'Amount (INR)', 'Assigned RM', 'Created Date'];
    const rows = deals.map((d) => [
      `"${d.title.replace(/"/g, '""')}"`,
      `"${d.customer?.name || 'N/A'}"`,
      `"${d.customer?.city || 'N/A'}"`,
      `"${d.stage}"`,
      d.amount,
      `"${d.owner?.name || 'N/A'}"`,
      new Date(d.createdAt).toISOString().split('T')[0],
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="TrustBank_CRM_Pipeline_Report.csv"');
    return res.status(200).send(csvContent);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getReportsSummary,
  exportPipelineCSV,
};
