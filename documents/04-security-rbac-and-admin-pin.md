# 04 — Security, RBAC & Admin PIN Hardening

Security controls are enforced by the Express backend and route guards. Client-side navigation or hidden controls are not treated as authorization.

> **বাংলা সারাংশ:** লগইন, রোল, শাখাভিত্তিক অনুমতি, পেমেন্টের হিসাব এবং পরীক্ষার নম্বর যাচাই সার্ভার নিয়ন্ত্রণ করে। তবে নিচে উল্লেখ করা rate-limit, OTP এবং payment-gateway সীমাবদ্ধতাগুলো production deployment-এর আগে বিবেচনা করতে হবে।

---

## 1. Password & Admin PIN

- User passwords and the Admin Security PIN use crypto.scrypt with a random 16-byte salt and are compared with crypto.timingSafeEqual.
- Public registration currently requires a password of at least 6 characters. The first-run Admin installer requires at least 14 characters and a 6–12 digit PIN.
- There is no default Admin PIN. The owner sets it during first-run installation.

## 2. Sessions & Cookies

- Session tokens are HMAC-SHA256 signed and contain { uid, role, exp }, with a 7-day expiry.
- The HTTP-only cookie name is aec_lms_session; it uses SameSite=Lax and is marked Secure when the production request is HTTPS.
- The token is also returned to API clients for Bearer authentication. Keep it private; do not place it in public URLs or share it.
- The current implementation does not include a complete device/session management or forced-revocation interface.

## 3. Server-Side Roles

| Area | Allowed roles | Scope |
| --- | --- | --- |
| Public registration | Public | The server always creates a student; client role fields are ignored |
| Student overview | student, admin | Student data is scoped to the signed-in student |
| Teacher Studio | teacher, admin | Teachers are limited to courses assigned to their account |
| Exams & assignments | teacher, admin | Teacher creation, reading, toggling, question editing and grading are restricted to assigned courses |
| Branch operations | branch_manager, admin | Branch Managers are restricted to their assigned branch |
| Guardian overview | guardian, admin | Reports are linked to the guardian's registered account |
| Admin management | admin | Protected management actions also require a valid Admin PIN grant |

Branch assignment is not editable through self-service profile updates. Admin manages role and branch assignment.

## 4. Rate Limiting — Current Limitation

- /api/auth/login: 10 attempts per 15-minute window per IP/email key.
- /api/admin/verify-pin: 5 attempts per 15-minute window per IP/admin key.
- **Important:** these counters are held in process memory. They reset when the Node process restarts and are not shared across multiple workers or servers. A persistent shared rate-limit store is still required before multi-worker or horizontally scaled production use.

## 5. Payments & Uploads

- Checkout price and coupon discounts are recalculated from the database; client-supplied prices are ignored.
- Payment transactions for paid courses remain pending until an Admin verifies them. Automatic bKash server-side transaction verification and Nagad integration are not implemented yet.
- Payment branch attribution is taken from the authenticated user's profile, not the checkout request body.
- /api/media/upload accepts PNG, JPEG and WEBP image signatures up to 5 MB. SVG uploads are rejected.

## 6. Remaining Security Work

- Email/OTP delivery and MFA are not implemented as a complete verified flow.
- Persistent rate limiting and shared Admin PIN grants are needed before multi-worker deployment.
- Complete CSRF/Origin protection, session/device revocation, and production acceptance testing remain follow-up work.

## 7. Secret Admin Access

- Direct path: /admin-secret or /?admin=secret.
- Keyboard shortcut: Ctrl + Shift + A (Windows/Linux) or Cmd + Shift + A (macOS).
