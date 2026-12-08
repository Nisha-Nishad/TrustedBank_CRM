# 🏦 TrustedBank CRM

A full-stack Customer Relationship Management (CRM) web application built for banking and lending teams. It brings together customer onboarding, lead tracking, loan pipelines, digital KYC verification, Maker-Checker approvals, SLA support tickets, and role-based analytics in one platform.

## 🚀 Live Application

**Live URL:** https://trusted-bank-crm.vercel.app/

## ✨ Key Features

- **Role-Based Authentication & Access Control:** JWT authentication with HttpOnly refresh token rotation, password hashing (`bcryptjs`), account lockout protection, and separate access levels for **Admin**, **Manager**, and **Relationship Manager (RM)** roles.
  <img width="1836" height="895" alt="Dashboard" src="https://github.com/user-attachments/assets/314b9a4b-f844-4664-937b-1e4caf890537" /><br><br>

- **Customer 360° & Digital KYC Vault:** Manage customer profiles, CIBIL scores, monthly income, and KYC documents (PAN, Aadhaar, Passport, Salary Slip, ITR) with verify/reject controls and AES-256-GCM encryption for document numbers.
  <img width="1917" height="907" alt="Customer Management" src="https://github.com/user-attachments/assets/edd54797-8685-46d0-b680-4ef822cb5437" /><br><br>

- **Lead Management & Bulk CSV Import:** Track leads by source, product interest, assigned RM, and status, or import up to 500 leads at once via CSV with duplicate email/phone detection and one-click conversion to customers.
  <img width="1917" height="915" alt="Lead Management" src="https://github.com/user-attachments/assets/0469e4d4-e3f6-4b5e-9040-b05f9aaecf50" /><br><br>

- **Loan Pipeline, FOIR Engine & Maker-Checker Approvals:** Kanban-style deal pipeline covering Home, Personal, Auto, Business, and Gold loans with automated EMI and 50% FOIR eligibility checks, Maker-Checker sanction rules, and downloadable A4 Loan Sanction Letter PDFs.
  <img width="1911" height="910" alt="Deal Pipeline" src="https://github.com/user-attachments/assets/9273f13e-8901-4034-937d-cf4e4b447ea7" /><br><br>

- **Tasks, Follow-Ups & Support Tickets (SLA):** Manage daily follow-ups and customer support tickets with priority-based SLA timers (`URGENT`, `HIGH`, `MEDIUM`, `LOW`) and resolution tracking.
  <img width="1911" height="915" alt="Task Management" src="https://github.com/user-attachments/assets/ce980299-4be9-43d7-992a-9b47c885b33e" /><br><br>

- **Notes & Activity Timeline:** Keep interaction notes linked to customers, leads, and deals alongside an append-only Audit Trail for logins, KYC updates, and loan sanctions.
  <img width="1917" height="912" alt="Notes Management" src="https://github.com/user-attachments/assets/ffb0f74a-e935-4ae1-a4d7-f1319b96c853" /><br><br>

- **Live Dashboard, Reports & EMI Calculator:** Real-time branch metrics, pipeline conversion funnel, RM leaderboard with CSV export, and an interactive EMI & 50% FOIR calculator with year-by-year amortization export.
  <img width="1917" height="910" alt="Reports" src="https://github.com/user-attachments/assets/122f3780-059a-4059-9fb1-0b8bf58c88e9" /><br><br>

- **Global Search, Notifications & Recycle Bin (Dustbin):** Search across leads, customers, and deals; receive in-app notifications for assignments and approvals; and recover deleted records from the Dustbin with full deleted-by tracking.
  <img width="1913" height="692" alt="Search" src="https://github.com/user-attachments/assets/0eadffe0-394f-4b57-a7d0-7aaf79bd847b" /><br><br>

- **Settings & User Governance:** Configure branch settings, security policies, notification preferences, and manage team accounts and passwords.
  <img width="1911" height="912" alt="Settings" src="https://github.com/user-attachments/assets/72aa6ccd-bda1-4d26-9ea0-f53880bc24ef" /><br><br>

---

## 👥 Roles & Access Control

| Role | Access & Permissions |
|---|---|
| **Admin** | Full system access — create, disable, or permanently delete users; view the Audit Trail; update branch & security settings; verify/reject KYC; approve/reject loan deals; restore or permanently delete records from Dustbin; and view all branch analytics. |
| **Manager** | Branch oversight — view all leads, customers, deals, tickets, and reports; reassign leads to RMs; verify/reject KYC documents; approve/reject deals submitted by RMs (Maker-Checker); create or disable non-Admin users; and restore items from Dustbin. |
| **Relationship Manager (RM)** | Own-portfolio access — manage own assigned leads, customers, KYC uploads, deals, tasks, notes, and tickets; submit deals for approval; download Sanction Letter PDFs for approved loans; use the EMI Calculator; and restore own deleted items from Dustbin. |
| **Demo RM (Public Demo)** | Same Relationship Manager (RM) access for exploring the live app — password change and password reset are locked so the shared demo account stays available, and access to User Management, Audit Trail, other RMs' records, and permanent deletion is restricted. |

---

## 🔐 Security Highlights

- **Field-Level Encryption:** AES-256-GCM encryption at rest for sensitive KYC document numbers with masked API responses.
- **Token & Session Security:** 15-minute access JWTs with HttpOnly refresh token rotation and revocation on logout/password reset.
- **Brute-Force Protection:** Rate limiting and automatic temporary account lockout after repeated failed login attempts.
- **Maker-Checker Enforcement:** Prevents self-approval of loan deals and blocks approval when customer KYC is rejected.
- **Signed File Downloads:** Short-lived signed URLs for KYC uploads (supports local signed storage and S3/R2 buckets) with strict file-type validation.
- **API Hardening:** Helmet headers, CORS origin whitelist, Zod input validation, and structured request logging.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS, Lucide React |
| Backend | Node.js, Express.js |
| Database & ORM | PostgreSQL (Production) / SQLite (Local Dev), Prisma ORM |
| Storage & PDF | S3 / Cloudflare R2 (Signed URLs), Custom Node PDF Generator |
| Security & Validation | JWT, bcryptjs, AES-256-GCM, Helmet, Rate Limit, Zod |
| Email | Nodemailer |
| Testing | Jest, Supertest, Vitest, React Testing Library |

---

## 📂 Project Structure

```text
TrustedBank_CRM/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── schema.postgresql.prisma
│   │   ├── seed.js
│   │   └── seed-admin.js
│   ├── scripts/
│   │   └── build.js
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── test/
│   │   ├── utils/
│   │   └── app.js
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── test/
│   │   └── utils/
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
└── README.md
```

---

## ⚙️ Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/Nisha-Nishad/TrustedBank_CRM.git
cd TrustedBank_CRM
```

### 2. Backend setup

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env` and update the environment variables as needed:

```env
DATABASE_URL="file:./dev.db"
PORT=5000
NODE_ENV=development
JWT_SECRET="your_jwt_secret"
ENCRYPTION_KEY="your_32_char_encryption_key"
```

Generate the Prisma client, sync the database, and start the backend server:

```bash
npx prisma generate
npx prisma db push
npm run dev
```

Backend runs at `http://localhost:5000`.

### 3. Frontend setup

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at `http://localhost:5173`.

---

## 🧪 Running Tests

```bash
# Backend API & security tests
cd backend
npm test

# Frontend component tests
cd frontend
npm test
```

---

## 👩‍💻 Author

**Nisha Nishad**

- GitHub: [Nisha-Nishad](https://github.com/Nisha-Nishad)
- LinkedIn: [Connect on LinkedIn](https://www.linkedin.com/in/nisha-nishad-b94877286/)
