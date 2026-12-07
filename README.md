# 🏦 TrustedBank CRM

**A Full-Stack Customer Relationship Management Platform for Banking Operations.**

TrustedBank CRM is a web-based Customer Relationship Management (CRM) application designed to manage banking customers, leads, deals, tasks, and business activities through a centralized platform.

The project focuses on organizing customer relationships and simplifying day-to-day banking CRM workflows with a clean frontend and structured backend architecture.

## 🚀 Live Demo

**Live Application:** https://trusted-bank-crm.vercel.app/

## ✨ Features

- **User Authentication:** Secure authentication using JWT and password hashing.
- **Role-Based Access:** Supports Admin, Manager, and Sales Representative roles.
 <img width="1836" height="895" alt="image" src="https://github.com/user-attachments/assets/314b9a4b-f844-4664-937b-1e4caf890537" /><br><br><br><br>

- **Customer Management:** Maintain customer profiles and contact information.
<img width="1917" height="907" alt="image" src="https://github.com/user-attachments/assets/edd54797-8685-46d0-b680-4ef822cb5437" /><br><br><br><br>
  
- **Lead Management:** Track leads, their sources, interests, and conversion status.
 <img width="1917" height="915" alt="image" src="https://github.com/user-attachments/assets/0469e4d4-e3f6-4b5e-9040-b05f9aaecf50" /><br><br><br><br>

- **Deal Management:** Organize banking deals and monitor their progress through different stages.
<img width="1911" height="910" alt="image" src="https://github.com/user-attachments/assets/9273f13e-8901-4034-937d-cf4e4b447ea7" /><br><br><br><br>

- **Task Management:** Manage follow-ups, calls, meetings, and other activities.
<img width="1911" height="915" alt="image" src="https://github.com/user-attachments/assets/ce980299-4be9-43d7-992a-9b47c885b33e" /><br><br><br><br>

- **Notes Management:** Maintain notes associated with customers, leads, and deals.
<img width="1917" height="912" alt="image" src="https://github.com/user-attachments/assets/ffb0f74a-e935-4ae1-a4d7-f1319b96c853" /><br><br><br><br>

- **Activity Logs:** Track important user actions and system activities.
- **Dashboard & Reports:** Dedicated backend modules for dashboard insights and reporting.
<img width="1917" height="910" alt="image" src="https://github.com/user-attachments/assets/122f3780-059a-4059-9fb1-0b8bf58c88e9" /><br><br><br><br>

- **Search:** Search functionality for CRM records.
- <img width="1913" height="692" alt="image" src="https://github.com/user-attachments/assets/0eadffe0-394f-4b57-a7d0-7aaf79bd847b" /><br><br><br><br>

- **Settings:** Dedicated settings management module.
- <img width="1911" height="912" alt="image" src="https://github.com/user-attachments/assets/72aa6ccd-bda1-4d26-9ea0-f53880bc24ef" /><br><br><br><br>

---

## 🏦 Phase 2 — Advanced Banking & RBI Governance Features

| Feature | What Was Built | Why It Was Added (Business & Banking Reason) |
|---|---|---|
| **Digital KYC Document Vault** | Upload & manage PAN, Aadhaar, Passport, Salary Slip, and ITR records per customer with Manager/Admin Verify & Reject actions and automatic overall KYC recalculation. | Banking onboarding requires auditable identity verification before account activation or loan disbursal. |
| **Customer 360° Unified View** | Single dashboard combining customer profile, CIBIL score, monthly income, KYC Vault, active loan deals, SLA support tickets, and notes timeline. | Eliminates tab-switching for Relationship Managers so every decision has complete borrower context in one place. |
| **Loan Pipeline & 50% FOIR Engine** | Product-aware lending pipeline (Home, Personal, Auto, Business, Gold) with automatic EMI calculation and Fixed Obligation to Income Ratio (`FOIR <= 50%`) eligibility checks. | Prevents over-leveraged lending and automates underwriting pre-checks before proposals reach credit review. |
| **Maker-Checker Approval Workflow** | Sales RM (Maker) submits deals (`SUBMITTED_FOR_APPROVAL`); Manager/Admin (Checker) sanctions or rejects with formal notes. Enforces **Maker ≠ Checker (`403`)** and **Rejected KYC blocks approval (`400`)**. | Mandatory RBI operational risk control (Separation of Duties) to stop unauthorized or fraudulent self-approvals. |
| **Support Tickets & Auto-SLA Engine** | Dedicated complaint helpdesk with priority-based automated SLA countdowns (`URGENT` 24h, `HIGH` 48h, `MEDIUM` 72h, `LOW` 5d), breach alerts, and resolution audit notes. | Ensures timely grievance redressal aligned with Banking Ombudsman timelines and prevents missed customer complaints. |
| **Immutable Regulatory Audit Trail** | Admin-only chronological log of logins, KYC decisions, deal approvals, role changes, and bulk imports. `PUT`, `PATCH`, and `DELETE` endpoints are strictly blocked (`403 Forbidden`). | Financial regulators require tamper-evident, append-only logs for forensic inspection and compliance audits. |
| **Granular Role Governance** | Admin can Create, Disable/Enable, and Permanently Delete users (safely preserving related records); Manager can Create & Disable non-Admin team members; Sales RM has strict own-data isolation. | Reflects real branch hierarchy where managers onboard/suspend branch staff while destructive actions remain Admin-only. |

---

## 🚀 Sprint 2 — Commercial & SaaS-Ready Client Features

| Feature | What Was Built | Why It Was Added (Commercial & UX Reason) |
|---|---|---|
| **Bulk Lead CSV Import (Duplicate Protected)** | Upload up to 500 leads in a single `.csv` batch (`POST /leads/bulk-import`) with downloadable sample template, RM email mapping, and automatic duplicate email/phone detection. | Loan DSAs, NBFCs, and agencies receive hundreds of leads daily in spreadsheets — manual one-by-one entry blocks real-world adoption, while duplicate checks keep the CRM clean. |
| **1-Click Official Loan Sanction Letter PDF** | Pure-Node PDF 1.4 generator (`GET /deals/:id/sanction-letter`) producing a branded A4 TrustBank Loan Sanction Letter with EMI summary, FOIR verdict, RBI clauses, signatory block, and SHA-256 verification hash (restricted to `APPROVED`/`WON` deals). | Clients need an immediate, official, shareable sanction document after approval. Zero-dependency PDF generation avoids heavy headless browsers so it runs in `<5ms` on low-RAM cloud tiers. |
| **Interactive EMI & 50% FOIR Calculator** | Dedicated **EMI Calculator** page with loan product presets, live sliders (Amount, Rate, Tenure, Income, Existing EMIs), Principal vs. Interest ratio bar, RBI 50% FOIR gauge, Max Eligible Loan calculation, and Year-by-Year Amortization CSV export. | Equips Relationship Managers to counsel customers live during branch meetings or calls and instantly quote accurate EMIs and safe sanction limits. |
| **Live In-App Notification Center** | Database-backed `Notification` system (`/notifications`) with top-navbar Bell dropdown, unread red counter, auto-polling, click-to-navigate, and automatic alerts on lead assignment, deal submission, sanction approval/rejection, and KYC verification. | Removes manual follow-up friction between RMs and Managers — Checkers are immediately alerted when deals await sanction, and Makers know the moment a deal or KYC is decided. |
| **Dustbin / Recycle Bin (Two-Stage Safe Delete)** | Unified `TrashItem` vault (`/trash`) archiving every deleted User, Customer, Lead, Deal, Task, Ticket, KYC Doc, and Note with exact **Deleted By** (User Name, Email, Role, IST Timestamp), 1-click **Restore**, and **Admin-only Permanent Delete / Empty Dustbin**. | Prevents accidental permanent data loss in banking operations and enforces full accountability showing exactly which employee deleted which record before permanent removal. |

---

## 🛡️ Production Engineering Hardening (5 Enterprise Pillars)

| Pillar | What Was Implemented | Why It Was Engineered (Production Readiness Reason) |
|---|---|---|
| **1. PostgreSQL Ready + Safe Production Seed** | Added `schema.postgresql.prisma`, idempotent `seed-admin.js`, and auto-detecting `scripts/build.js` + `.env.example` templates. | SQLite resets on ephemeral cloud restarts and cannot scale for concurrent teams. Auto-detection lets local dev stay zero-config while production flips to Neon/Supabase/Render PostgreSQL without losing live client data on redeploys. |
| **2. Private Cloud File Storage (S3 / R2) + Signed URLs** | Built `storageService.js` supporting AWS S3 / Cloudflare R2 (SigV4) and local HMAC-signed fallback; removed public `/uploads` exposure; added 5-minute expiring download URLs (`GET /kyc/documents/:id/download-url`) and strict MIME allowlist (`PDF/JPG/PNG/WEBP`). | Storing raw KYC files publicly leaks sensitive citizen identity proofs. Short-lived signed URLs ensure only authenticated, authorized staff can view KYC files, and MIME filtering blocks malicious script uploads. |
| **3. Bank-Grade Security & Auth Hardening** | **AES-256-GCM** encryption at rest for PAN/Aadhaar numbers (`cryptoUtil.js`), **5-attempt Account Lockout** (`423 Locked` for 15 min), **15-min Access JWT + HttpOnly Refresh Token Rotation** (`/auth/refresh` + silent frontend retry), and **Strict CORS Whitelist**. | Protects sensitive PII even if a database backup is exposed, stops credential-stuffing brute-force attacks, eliminates long-lived token theft risk, and prevents unauthorized third-party browser origins from calling the API. |
| **4. Observability, Structured Logging & Sentry** | Structured JSON logger (`logger.js`) with `X-Request-Id` tracing & automatic PII/secret redaction, zero-bloat Sentry error reporting (backend & frontend), and live DB readiness probe (`GET /health/ready`). | Production outages cannot be debugged without request tracing and real-time crash alerts. Automatic redaction guarantees passwords, tokens, and PAN/Aadhaar never leak into server logs. |
| **5. Automated CI/CD Pipeline** | Added `.github/workflows/ci.yml` running dual-schema Prisma validation (SQLite + PostgreSQL), all backend Jest test suites, frontend Vitest suite, and Vite production build on every push & PR. | Prevents broken code or security regressions from ever reaching production deployments automatically. |

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Frontend | React.js, JavaScript, Vite, Tailwind CSS, Lucide React |
| Backend | Node.js, Express.js |
| Database & ORM | PostgreSQL (Production Ready) / SQLite (Local Dev), Prisma ORM |
| Storage & PDF | S3 / Cloudflare R2 (SigV4 Signed URLs), Pure-Node PDF 1.4 Generator |
| Security | AES-256-GCM Encryption, JWT + HttpOnly Refresh Rotation, bcryptjs, Helmet, Rate Limit, Strict CORS, Zod |
| Observability & CI/CD | Structured JSON Logging (`X-Request-Id`), Sentry Hooks, GitHub Actions CI/CD |
| Email | Nodemailer |
| Testing | Jest + Supertest (13 Backend Suites, 116+ Tests), Vitest + React Testing Library |

## 📂 Project Structure

```text
TrustedBank_CRM/
│
├── backend/
│   ├── prisma/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   └── app.js
│   ├── scripts/
│   └── package.json
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── vite.config.js
│
└── README.md
```

## ⚙️ Installation & Setup

Follow these steps to run the project locally.

### 1. Clone the Repository

```bash
git clone https://github.com/Nisha-Nishad/TrustedBank_CRM.git

cd TrustedBank_CRM
```

### 2. Setup Backend

```bash
cd backend

npm install
```

Create a `.env` file inside the backend folder and configure the required environment variables.

Example database configuration:

```env
DATABASE_URL="file:./dev.db"
PORT=5000
NODE_ENV=development
```

Configure any additional authentication and email environment variables required by the backend.

Generate Prisma Client and run database migrations:

```bash
npx prisma generate

npx prisma migrate dev --name init
```

Start the backend:

```bash
npm run dev
```

Backend runs at:

`http://localhost:5000`

### 3. Setup Frontend

Open another terminal:

```bash
cd frontend

npm install

npm run dev
```

Frontend runs at:

`http://localhost:5173`

## 🧪 Testing

Backend tests:

```bash
cd backend
npm test
```

Frontend tests:

```bash
cd frontend
npm test
```

## 🔐 Security

- **AES-256-GCM Field-Level Encryption** at rest for sensitive KYC document numbers (PAN, Aadhaar, Passport) with masked API responses.
- **Short-Lived Access JWT (15m) + HttpOnly Refresh Token Rotation** with server-side revocation on logout and password reset.
- **Brute-Force Protection**: Express rate limiting + automatic **5-attempt Account Lockout (`423 Locked`)** logged to Audit Trail.
- **Maker-Checker Compliance Guards**: Strict role separation (`403`) and Rejected-KYC sanction block (`400`).
- **Private Signed File Access**: 5-minute expiring pre-signed URLs (S3/R2 or HMAC local) + strict MIME allowlist.
- **HTTP & Input Hardening**: Helmet headers, Strict CORS Origin Whitelist, Zod schema validation, and PII-redacted structured logs.

**Note:** Before deploying for live regulated financial institutions, complete an independent VAPT (Vulnerability Assessment & Penetration Testing) audit and connect managed PostgreSQL + encrypted cloud object storage using `.env.example`.

## 🎯 Project Objective

The main objective of TrustedBank CRM is to develop a centralized banking CRM solution that helps organize customer information, track potential business opportunities, manage follow-ups, and maintain operational activity records.

## 👩‍💻 Author

**Nisha Nishad**

- GitHub: [Nisha-Nishad](https://github.com/Nisha-Nishad)
- LinkedIn: [Connect with me](https://www.linkedin.com/in/nisha-nishad-b94877286/)

---
## 🔐 Authentication & Role Selection

TrustedBank Portal provides a dedicated login interface for accessing the CRM platform.

Key login features include:

- Official work email and password authentication.
- Forgot password option.
- Quick-select testing roles for convenient testing.
- Separate access levels for Admin, Manager, and Relationship Managers.
- Support for testing with 10 Relationship Manager accounts.

### Login Page

<img width="1836" height="895" alt="image" src="https://github.com/user-attachments/assets/a927610b-6cbf-4d90-99ab-a611323e2587" /><br><br><br><br>


*The login interface includes role-selection shortcuts for testing different user access levels.*
⭐ If you find this project interesting, feel free to explore the repository and share your feedback!
