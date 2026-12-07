import React, { useMemo, useState } from 'react';
import { Calculator, Download, CheckCircle2, AlertTriangle, TrendingUp, IndianRupee } from 'lucide-react';
import Button from '../components/Button';
import Badge from '../components/Badge';

const LOAN_PRESETS = [
  { id: 'HOME_LOAN', label: 'Home Loan', rate: 8.5, maxYears: 30, defaultAmount: 4500000, defaultYears: 20 },
  { id: 'PERSONAL_LOAN', label: 'Personal Loan', rate: 11.5, maxYears: 7, defaultAmount: 800000, defaultYears: 5 },
  { id: 'AUTO_LOAN', label: 'Auto Loan', rate: 9.2, maxYears: 7, defaultAmount: 1200000, defaultYears: 5 },
  { id: 'BUSINESS_LOAN', label: 'Business Loan', rate: 12.5, maxYears: 10, defaultAmount: 2500000, defaultYears: 7 },
  { id: 'GOLD_LOAN', label: 'Gold Loan', rate: 9.0, maxYears: 5, defaultAmount: 500000, defaultYears: 3 },
];

export default function EmiCalculatorPage({ onNotify }) {
  const [selectedPreset, setSelectedPreset] = useState('HOME_LOAN');
  const [amount, setAmount] = useState(4500000);
  const [rate, setRate] = useState(8.5);
  const [tenureYears, setTenureYears] = useState(20);
  const [monthlyIncome, setMonthlyIncome] = useState(125000);
  const [existingEmis, setExistingEmis] = useState(10000);

  const applyPreset = (preset) => {
    setSelectedPreset(preset.id);
    setRate(preset.rate);
    setAmount(preset.defaultAmount);
    setTenureYears(preset.defaultYears);
  };

  const results = useMemo(() => {
    const P = Math.max(50000, Number(amount) || 0);
    const n = Math.max(12, Math.round((Number(tenureYears) || 1) * 12));
    const r = (Number(rate) || 0) / 12 / 100;

    let emi = 0;
    if (r === 0) {
      emi = P / n;
    } else {
      const factor = Math.pow(1 + r, n);
      emi = (P * r * factor) / (factor - 1);
    }

    const totalPayable = emi * n;
    const totalInterest = Math.max(0, totalPayable - P);
    const principalPct = totalPayable > 0 ? (P / totalPayable) * 100 : 100;
    const interestPct = 100 - principalPct;

    // RBI 50% FOIR (Fixed Obligation to Income Ratio) Eligibility Check
    const income = Math.max(1, Number(monthlyIncome) || 1);
    const totalMonthlyObligations = emi + (Number(existingEmis) || 0);
    const foirPercent = (totalMonthlyObligations / income) * 100;
    const isEligible = foirPercent <= 50;

    // Reverse-compute max eligible loan amount under 50% FOIR
    const availableEmiCapacity = Math.max(0, income * 0.5 - (Number(existingEmis) || 0));
    let maxEligibleLoan = 0;
    if (availableEmiCapacity > 0) {
      if (r === 0) {
        maxEligibleLoan = availableEmiCapacity * n;
      } else {
        const factor = Math.pow(1 + r, n);
        maxEligibleLoan = (availableEmiCapacity * (factor - 1)) / (r * factor);
      }
    }

    // Build Year-by-Year Amortization Schedule
    const yearlySchedule = [];
    let balance = P;
    let yearPrincipal = 0;
    let yearInterest = 0;

    for (let month = 1; month <= n; month++) {
      const mInterest = balance * r;
      const mPrincipal = Math.min(balance, emi - mInterest);
      balance = Math.max(0, balance - mPrincipal);
      yearPrincipal += mPrincipal;
      yearInterest += mInterest;

      if (month % 12 === 0 || month === n) {
        yearlySchedule.push({
          year: Math.ceil(month / 12),
          principalPaid: Math.round(yearPrincipal),
          interestPaid: Math.round(yearInterest),
          totalPaid: Math.round(yearPrincipal + yearInterest),
          endingBalance: Math.round(balance),
        });
        yearPrincipal = 0;
        yearInterest = 0;
      }
    }

    return {
      emi: Math.round(emi),
      totalPayable: Math.round(totalPayable),
      totalInterest: Math.round(totalInterest),
      principalPct,
      interestPct,
      foirPercent,
      isEligible,
      maxEligibleLoan: Math.round(maxEligibleLoan),
      tenureMonths: n,
      yearlySchedule,
    };
  }, [amount, rate, tenureYears, monthlyIncome, existingEmis]);

  const handleExportScheduleCsv = () => {
    const header = 'Year,Principal Paid (INR),Interest Paid (INR),Total Yearly Payment (INR),Closing Balance (INR)\n';
    const body = results.yearlySchedule
      .map((row) => `${row.year},${row.principalPaid},${row.interestPaid},${row.totalPaid},${row.endingBalance}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `TrustBank_EMI_Schedule_${selectedPreset}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    onNotify?.('EMI Amortization Schedule exported as CSV!', 'success');
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#64748B]">Sales Advisory Tool &bull; RBI 50% FOIR Engine</div>
          <h2 className="text-lg sm:text-xl font-bold text-[#0F172A] flex items-center gap-2">
            <Calculator className="w-5 h-5 text-[#0F357E]" />
            Interactive EMI &amp; Eligibility Calculator
          </h2>
        </div>
        <Button variant="secondary" size="sm" onClick={handleExportScheduleCsv} className="gap-1.5">
          <Download className="w-3.5 h-3.5" /> Export Amortization CSV
        </Button>
      </div>

      {/* Product Presets */}
      <div className="flex flex-wrap gap-2">
        {LOAN_PRESETS.map((preset) => (
          <button
            key={preset.id}
            onClick={() => applyPreset(preset)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
              selectedPreset === preset.id
                ? 'bg-[#0F357E] text-white border-[#0F357E] shadow-sm'
                : 'bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC]'
            }`}
          >
            {preset.label} ({preset.rate}%)
          </button>
        ))}
      </div>

      {/* Main Calculator Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs Card */}
        <div className="lg:col-span-7 bg-white p-5 sm:p-6 rounded-2xl border border-[#E2E8F0] shadow-sm space-y-5">
          {/* Loan Amount */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#0F172A]">Requested Loan Amount</label>
              <div className="flex items-center gap-1 bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-2.5 py-1">
                <IndianRupee className="w-3.5 h-3.5 text-[#0F357E]" />
                <input
                  type="number"
                  min={50000}
                  max={50000000}
                  step={50000}
                  value={amount}
                  onChange={(e) => setAmount(Number(e.target.value))}
                  className="w-28 text-right text-xs font-bold text-[#0F172A] bg-transparent focus:outline-none"
                />
              </div>
            </div>
            <input
              type="range"
              min={100000}
              max={50000000}
              step={50000}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full accent-[#0F357E]"
            />
            <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1">
              <span>₹1 Lakh</span>
              <span>₹2.5 Cr</span>
              <span>₹5 Cr</span>
            </div>
          </div>

          {/* Interest Rate */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#0F172A]">Annual Interest Rate (% p.a.)</label>
              <div className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg px-2.5 py-1">
                <input
                  type="number"
                  min={5}
                  max={24}
                  step={0.1}
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                  className="w-16 text-right text-xs font-bold text-[#0F172A] bg-transparent focus:outline-none"
                />
                <span className="text-xs font-bold text-[#64748B] ml-1">%</span>
              </div>
            </div>
            <input
              type="range"
              min={6}
              max={20}
              step={0.1}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
              className="w-full accent-[#0F357E]"
            />
            <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1">
              <span>6.0%</span>
              <span>13.0%</span>
              <span>20.0%</span>
            </div>
          </div>

          {/* Tenure */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#0F172A]">Loan Tenure (Years)</label>
              <span className="text-xs font-bold text-[#0F357E] bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                {tenureYears} Years ({results.tenureMonths} Months)
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              step={1}
              value={tenureYears}
              onChange={(e) => setTenureYears(Number(e.target.value))}
              className="w-full accent-[#0F357E]"
            />
            <div className="flex justify-between text-[10px] text-[#94A3B8] mt-1">
              <span>1 Yr</span>
              <span>15 Yrs</span>
              <span>30 Yrs</span>
            </div>
          </div>

          {/* Income & Existing Obligations for FOIR */}
          <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-[#0F172A] mb-1">
                Applicant Monthly Income (₹)
              </label>
              <input
                type="number"
                min={10000}
                step={5000}
                value={monthlyIncome}
                onChange={(e) => setMonthlyIncome(Number(e.target.value))}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#0F172A] mb-1">
                Existing Monthly EMIs (₹)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={existingEmis}
                onChange={(e) => setExistingEmis(Number(e.target.value))}
                className="w-full border border-[#CBD5E1] rounded-lg px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>
        </div>

        {/* Right Summary & FOIR Gauge Card */}
        <div className="lg:col-span-5 space-y-4">
          {/* EMI Hero Box */}
          <div className="bg-gradient-to-br from-[#0F357E] to-[#1E40AF] text-white p-6 rounded-2xl shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-blue-200 uppercase tracking-wider">
                Estimated Monthly EMI
              </span>
              <TrendingUp className="w-4 h-4 text-blue-200" />
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              ₹{results.emi.toLocaleString('en-IN')}
              <span className="text-xs font-normal text-blue-200 ml-1">/ month</span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/15 text-xs">
              <div>
                <div className="text-blue-200 text-[11px]">Total Interest</div>
                <div className="font-bold text-sm mt-0.5">₹{results.totalInterest.toLocaleString('en-IN')}</div>
              </div>
              <div>
                <div className="text-blue-200 text-[11px]">Total Repayment</div>
                <div className="font-bold text-sm mt-0.5">₹{results.totalPayable.toLocaleString('en-IN')}</div>
              </div>
            </div>

            {/* Principal vs Interest Visual Ratio Bar */}
            <div className="space-y-1.5">
              <div className="w-full h-2.5 bg-white/20 rounded-full overflow-hidden flex">
                <div
                  className="bg-emerald-400 h-full transition-all"
                  style={{ width: `${results.principalPct}%` }}
                />
                <div
                  className="bg-amber-400 h-full transition-all"
                  style={{ width: `${results.interestPct}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-blue-100">
                <span>● Principal: {results.principalPct.toFixed(1)}%</span>
                <span>● Interest: {results.interestPct.toFixed(1)}%</span>
              </div>
            </div>
          </div>

          {/* RBI 50% FOIR Eligibility Verdict Card */}
          <div
            className={`p-5 rounded-2xl border shadow-sm space-y-3 ${
              results.isEligible
                ? 'bg-emerald-50/70 border-emerald-200'
                : 'bg-rose-50/70 border-rose-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {results.isEligible ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                )}
                <span className="text-xs font-bold text-[#0F172A]">RBI 50% FOIR Eligibility</span>
              </div>
              <Badge variant={results.isEligible ? 'success' : 'danger'}>
                {results.isEligible ? 'ELIGIBLE' : 'HIGH RISK'}
              </Badge>
            </div>

            <div className="text-xs text-[#334155]">
              Projected FOIR Ratio:{' '}
              <strong className={results.isEligible ? 'text-emerald-700' : 'text-rose-700'}>
                {results.foirPercent.toFixed(1)}%
              </strong>{' '}
              (Safe threshold &le; 50%)
            </div>

            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-[#E2E8F0]">
              <div
                className={`h-full transition-all ${
                  results.isEligible ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
                style={{ width: `${Math.min(100, results.foirPercent)}%` }}
              />
            </div>

            <div className="pt-2 border-t border-black/5 flex items-center justify-between text-xs">
              <span className="text-[#475569]">Max Eligible Sanction Amount:</span>
              <span className="font-bold text-[#0F357E]">
                ₹{results.maxEligibleLoan.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Year-by-Year Amortization Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between bg-[#F8FAFC]">
          <h3 className="text-xs font-bold text-[#0F172A] uppercase tracking-wider">
            Year-by-Year Amortization Schedule
          </h3>
          <span className="text-[11px] text-[#64748B]">{results.yearlySchedule.length} Years</span>
        </div>
        <div className="overflow-x-auto max-h-[340px] custom-scrollbar">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#64748B] sticky top-0 border-b border-[#E2E8F0]">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Year</th>
                <th className="py-2.5 px-4 font-semibold">Principal Paid</th>
                <th className="py-2.5 px-4 font-semibold">Interest Paid</th>
                <th className="py-2.5 px-4 font-semibold">Total Payment</th>
                <th className="py-2.5 px-4 font-semibold text-right">Closing Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {results.yearlySchedule.map((row) => (
                <tr key={row.year} className="hover:bg-[#F8FAFC]">
                  <td className="py-2.5 px-4 font-bold text-[#0F357E]">Year {row.year}</td>
                  <td className="py-2.5 px-4 text-emerald-700 font-semibold">
                    ₹{row.principalPaid.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-4 text-amber-700 font-semibold">
                    ₹{row.interestPaid.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-[#0F172A]">
                    ₹{row.totalPaid.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-[#475569]">
                    ₹{row.endingBalance.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
