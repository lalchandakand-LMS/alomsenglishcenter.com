# 04 — Security, RBAC & Admin PIN Hardening

Security controls in **Alom's English Center LMS** are enforced exclusively on the Express backend (`server/middleware/auth.ts` and route guards), never solely in client UI state.

> **বাংলা সারাংশ:** রোল-বেজড অ্যাক্সেস কন্ট্রোল (RBAC), পাসওয়ার্ড হ্যাশিং, পেমেন্ট ডিসকাউন্ট হিসাব, পরীক্ষার উত্তর মূল্যায়ন ও অ্যাডমিন পিন যাচাই—সবকিছু সার্ভার থেকে কঠোরভাবে নিয়ন্ত্রিত হয়।

---

## 1. Password & Admin PIN Hashing

- Every user password and the **Admin Security PIN** are hashed using **`crypto.scrypt` with a random 16-byte salt** (`salt:hash`) and verified with `crypto.timingSafeEqual`.
- **Zero Hardcoded PINs**: No fallback default PIN exists anywhere in the codebase. The PIN is defined solely by the site owner during the First-Run Installer (or via CLI secret).

---

## 2. Session Tokens & HTTP-Only Cookies

- Authentication issues an HMAC-SHA256 signed token containing `{ uid, role, exp }` (7-day expiry).
- Stored automatically in an **`HttpOnly`, `SameSite=Lax`** cookie (`aec_session`) AND returned as a Bearer token for API clients.
- On `HTTPS` deployments (`APP_URL` starting with `https://` in production), `Secure` cookies are enabled automatically.

---

## 3. Strict Server-Side RBAC Matrix

| Endpoint Group | Allowed Roles | Enforcement |
| --- | --- | --- |
| `/api/auth/register` | Public | Forces `role = 'student'` server-side; ignores client role fields |
| `/api/learning/*`, `/api/checkout/submit` | Authenticated User | Requires valid session |
| `/api/exams/:id`, `/api/exams/:id/submit` | Enrolled Student or Staff | Checks `exams.active = 1` + active enrollment; strips `correctIndex` for students |
| `/api/teacher/*`, `/api/media/upload` | `teacher`, `admin`, `super_admin` | Students/guardians receive `HTTP 403` |
| `/api/branch/*` | `branch_manager`, `admin`, `super_admin` | Students/teachers receive `HTTP 403` |
| `/api/guardian/overview` | `guardian`, `admin`, `super_admin` | Scopes student reports to guardian's email |
| `/api/admin/*`, `/api/admin/updates/*` | `admin`, `super_admin` + **Admin PIN** | Requires both role check AND valid `x-admin-pin-token` header |

---

## 4. Rate Limiting & Tamper Protection

- **Login & Admin PIN Brute-Force Lockout**:
  - `/api/auth/login`: max **10 attempts** per 15 minutes per IP/email (`HTTP 429` lockout).
  - `/api/admin/verify-pin`: max **5 attempts** per 15 minutes per IP/admin (`HTTP 429` lockout).
- **Server-Authoritative Checkout (`/api/checkout/submit`)**:
  - Client cannot pass `priceBdt`, `discountPercent`, or `amountPaidBdt`.
  - Server queries `courses.price_bdt` and active `coupons` directly from the database.
- **Magic-Byte Upload Inspection (`/api/media/upload`)**:
  - Validates binary file signatures (PNG, JPG, WEBP, sanitized `<svg>` without scripts/event handlers) up to 5 MB.

---

## 5. Secret Admin Access Paths

- Direct path: `/admin-secret`, `/portal-control-x`, or `/?admin=secret`
- Keyboard shortcut: **`Ctrl + Shift + A`** (Windows/Linux) or **`Cmd + Shift + A`** (macOS)
