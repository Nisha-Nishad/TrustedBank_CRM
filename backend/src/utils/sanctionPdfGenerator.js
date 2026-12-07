const crypto = require('crypto');

/**
 * Pure-Node zero-dependency Official Bank Loan Sanction Letter PDF 1.4 Generator.
 * Produces a clean, printable A4 corporate banking sanction letter in <5ms.
 */
function pdfEscape(text) {
  return String(text ?? '')
    .replace(/[^\x20-\x7E]/g, ' ') // Standard WinAnsi printable ASCII
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function formatINR(amount) {
  const num = Number(amount || 0);
  return `INR ${Math.round(num).toLocaleString('en-IN')}`;
}

function calculateEmi(principal, annualRate, tenureMonths) {
  const P = Number(principal || 0);
  const n = Math.max(1, Number(tenureMonths || 36));
  const r = Number(annualRate || 10.5) / 12 / 100;
  if (r <= 0) return Math.round(P / n);
  const factor = Math.pow(1 + r, n);
  return Math.round((P * r * factor) / (factor - 1));
}

function wrapText(text, maxChars = 84) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!w) continue;
    if ((current + ' ' + w).trim().length > maxChars) {
      if (current) lines.push(current);
      current = w;
    } else {
      current = (current + ' ' + w).trim();
    }
  }
  if (current) lines.push(current);
  return lines;
}

function generateSanctionLetterPdf(deal) {
  const amount = Number(deal.amount || 0);
  const tenure = Number(deal.tenureMonths || 60);
  const rate = Number(deal.interestRate || 9.5);
  const emi = calculateEmi(amount, rate, tenure);
  const totalPayable = emi * tenure;
  const totalInterest = Math.max(0, totalPayable - amount);

  const sanctionDate = deal.approvedAt
    ? new Date(deal.approvedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const validUntil = new Date(
    (deal.approvedAt ? new Date(deal.approvedAt).getTime() : Date.now()) + 30 * 24 * 60 * 60 * 1000
  ).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  const refNo = `TB/SL/${new Date().getFullYear()}/${String(deal.id || '').slice(0, 8).toUpperCase()}`;
  const loanTypeLabel = String(deal.loanType || 'PERSONAL_LOAN').replace(/_/g, ' ');
  const customerName = deal.customer?.name || 'Valued Applicant';
  const customerEmail = deal.customer?.email || 'N/A';
  const customerPhone = deal.customer?.phone || 'N/A';
  const customerCity = deal.customer?.city || 'Head Office Branch';
  const kycStatus = deal.customer?.kycStatus || 'VERIFIED';
  const cibilScore = deal.customer?.cibilScore || 750;
  const rmName = deal.owner?.name || 'Relationship Manager';
  const checkerName = deal.approvedBy?.name || 'Branch Credit Committee';
  const checkerRole = deal.approvedBy?.role || 'MANAGER';
  const approvalNotes = deal.approvalNotes || 'Approved under TrustBank Retail & Commercial Credit Policy.';
  const verifyHash = crypto.createHash('sha256').update(`${deal.id}:${amount}:${sanctionDate}`).digest('hex').slice(0, 16).toUpperCase();

  // Build PDF content stream (A4: 595 x 842 pt)
  const ops = [];

  const drawRect = (x, y, w, h, fillRgb, strokeRgb = null) => {
    if (fillRgb) ops.push(`${fillRgb} rg`);
    if (strokeRgb) ops.push(`${strokeRgb} RG 0.8 w`);
    ops.push(`${x} ${y} ${w} ${h} re ${fillRgb && strokeRgb ? 'B' : fillRgb ? 'f' : 'S'}`);
  };

  const drawLine = (x1, y1, x2, y2, strokeRgb = '0.82 0.85 0.90', width = 0.8) => {
    ops.push(`${strokeRgb} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const drawText = (x, y, text, size = 10, font = 'F1', rgb = '0.06 0.09 0.16') => {
    ops.push(`BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${pdfEscape(text)}) Tj ET`);
  };

  // 1. Header Banner (Navy Blue #0F357E -> 0.06 0.21 0.49)
  drawRect(0, 756, 595, 86, '0.06 0.21 0.49');
  drawText(42, 808, 'TRUSTBANK ENTERPRISE BANKING', 18, 'F2', '1 1 1');
  drawText(42, 790, 'Credit Underwriting & Retail Lending Division  |  RBI Regulated Compliance Portal', 9, 'F1', '0.78 0.86 0.98');
  drawRect(418, 782, 138, 30, '0.09 0.64 0.29');
  drawText(435, 793, 'OFFICIALLY SANCTIONED', 9, 'F2', '1 1 1');

  // 2. Letter Title & Reference Metadata
  drawText(42, 728, 'LOAN SANCTION LETTER', 15, 'F2', '0.06 0.21 0.49');
  drawLine(42, 720, 553, 720, '0.06 0.21 0.49', 1.4);

  drawText(42, 702, `Sanction Ref No: ${refNo}`, 9.5, 'F2', '0.06 0.09 0.16');
  drawText(42, 688, `Application Title: ${deal.title}`, 9.5, 'F1', '0.20 0.25 0.33');
  drawText(380, 702, `Sanction Date: ${sanctionDate}`, 9.5, 'F2', '0.06 0.09 0.16');
  drawText(380, 688, `Offer Valid Until: ${validUntil}`, 9.5, 'F1', '0.20 0.25 0.33');

  // 3. Applicant Profile Box
  drawRect(42, 600, 511, 74, '0.97 0.98 0.99', '0.80 0.84 0.89');
  drawRect(42, 654, 511, 20, '0.92 0.95 0.98', '0.80 0.84 0.89');
  drawText(52, 661, '1. BORROWER / APPLICANT DETAILS', 9.5, 'F2', '0.06 0.21 0.49');

  drawText(52, 638, `Applicant Name: ${customerName}`, 9.5, 'F2');
  drawText(52, 623, `Email Address: ${customerEmail}`, 9, 'F1', '0.25 0.31 0.39');
  drawText(52, 609, `Phone / City: ${customerPhone}  |  ${customerCity}`, 9, 'F1', '0.25 0.31 0.39');

  drawText(345, 638, `KYC Verification: ${kycStatus}`, 9.5, 'F2', '0.09 0.50 0.24');
  drawText(345, 623, `Credit Score (CIBIL): ${cibilScore}`, 9, 'F1', '0.25 0.31 0.39');
  drawText(345, 609, `Relationship Manager: ${rmName}`, 9, 'F1', '0.25 0.31 0.39');

  // 4. Sanctioned Facility Terms Table
  drawRect(42, 412, 511, 174, '1 1 1', '0.80 0.84 0.89');
  drawRect(42, 566, 511, 20, '0.92 0.95 0.98', '0.80 0.84 0.89');
  drawText(52, 573, '2. SANCTIONED LOAN FACILITY & REPAYMENT SCHEDULE SUMMARY', 9.5, 'F2', '0.06 0.21 0.49');

  const rows = [
    ['Loan Product / Facility', loanTypeLabel, 'Sanctioned Principal Amount', formatINR(amount)],
    ['Rate of Interest (p.a.)', `${rate.toFixed(2)}% p.a. (Reducing)`, 'Repayment Tenure', `${tenure} Months`],
    ['Estimated Monthly EMI', formatINR(emi), 'Total Interest Payable', formatINR(totalInterest)],
    ['Total Repayment Amount', formatINR(totalPayable), 'FOIR Eligibility Status', deal.eligibilityStatus || 'ELIGIBLE'],
    ['Approval Status', 'SANCTIONED / APPROVED', 'Sanctioning Authority', `${checkerName} (${checkerRole})`],
  ];

  let rowY = 546;
  rows.forEach((r, idx) => {
    if (idx % 2 === 1) {
      drawRect(43, rowY - 7, 509, 24, '0.98 0.99 1.0');
    }
    drawLine(42, rowY - 7, 553, rowY - 7, '0.88 0.91 0.94', 0.6);
    drawText(52, rowY + 2, r[0], 8.5, 'F1', '0.39 0.45 0.55');
    drawText(175, rowY + 2, r[1], 9, 'F2', '0.06 0.09 0.16');
    drawText(312, rowY + 2, r[2], 8.5, 'F1', '0.39 0.45 0.55');
    drawText(435, rowY + 2, r[3], 9, 'F2', '0.06 0.21 0.49');
    rowY -= 25;
  });

  // Approval Remarks strip inside section
  drawText(52, 424, `Credit Committee Remarks: ${approvalNotes.slice(0, 82)}`, 8.5, 'F1', '0.20 0.25 0.33');

  // 5. Key Terms & Conditions
  drawText(42, 386, '3. KEY TERMS & CONDITIONS OF SANCTION', 9.5, 'F2', '0.06 0.21 0.49');
  drawLine(42, 380, 553, 380, '0.82 0.85 0.90', 0.8);

  const clauses = [
    '1. This sanction is valid for 30 calendar days from the Sanction Date subject to execution of standard Loan Agreement and NACH mandate.',
    '2. Disbursement is contingent upon final KYC/AML verification, original title/collateral verification (where applicable), and zero adverse CIBIL events.',
    '3. Monthly EMI installments shall be debited automatically on the 5th of every month from the designated linked bank account.',
    '4. Prepayment / foreclosure charges and processing fees apply strictly as per TrustBank Schedule of Charges and RBI Fair Practices Code.',
    '5. This document is digitally generated via TrustBank Maker-Checker Governance Engine and requires borrower acceptance prior to disbursement.',
  ];

  let clauseY = 364;
  for (const clause of clauses) {
    const wrapped = wrapText(clause, 92);
    for (const line of wrapped) {
      drawText(46, clauseY, line, 8.5, 'F1', '0.20 0.25 0.33');
      clauseY -= 12.5;
    }
    clauseY -= 4;
  }

  // 6. Signature & Acceptance Blocks
  drawRect(42, 108, 240, 82, '0.98 0.99 1.0', '0.80 0.84 0.89');
  drawText(54, 174, 'FOR TRUSTBANK CREDIT COMMITTEE', 8.5, 'F2', '0.06 0.21 0.49');
  drawText(54, 146, checkerName, 10, 'F2', '0.06 0.09 0.16');
  drawText(54, 132, `Authorized Signatory (${checkerRole})`, 8.2, 'F1', '0.39 0.45 0.55');
  drawText(54, 118, `Digitally Approved on ${sanctionDate}`, 7.8, 'F1', '0.09 0.50 0.24');

  drawRect(313, 108, 240, 82, '0.98 0.99 1.0', '0.80 0.84 0.89');
  drawText(325, 174, 'BORROWER ACCEPTANCE', 8.5, 'F2', '0.06 0.21 0.49');
  drawText(325, 148, 'I accept the above loan terms & conditions.', 8.2, 'F1', '0.39 0.45 0.55');
  drawLine(325, 128, 535, 128, '0.60 0.65 0.72', 0.6);
  drawText(325, 116, `Signature of ${customerName.slice(0, 28)}   Date: ___/___/_____`, 7.8, 'F1', '0.39 0.45 0.55');

  // 7. Footer
  drawLine(42, 72, 553, 72, '0.82 0.85 0.90', 0.8);
  drawText(42, 58, `TrustBank Enterprise CRM v2.1  |  Digital Audit Verification Hash: ${verifyHash}`, 7.5, 'F1', '0.45 0.50 0.58');
  drawText(42, 46, 'System-generated official banking sanction communication. Confidential — Intended solely for the named applicant.', 7.5, 'F1', '0.45 0.50 0.58');

  const stream = ops.join('\n');
  const streamLength = Buffer.byteLength(stream, 'utf8');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamLength} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

module.exports = {
  generateSanctionLetterPdf,
  calculateEmi,
};
