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

## 4. Persistent Rate Limiting

- `/api/auth/login`: 10 attempts per 15-minute window per IP/email key.
- `/api/admin/verify-pin`: 5 attempts per 15-minute window per IP/admin key.
- `/api/auth/register`: 30 attempts per IP and 3 attempts per normalized email per 15-minute window.
- Email verification: 5 failed code attempts per code; resend is separately throttled.
- Counters are stored in the existing `auth_rate_limits` database table. Rate keys are HMACed before storage, and the shared database makes the limits survive Node restarts and apply across workers connected to the same database.
- Successful login and Admin PIN verification clear their corresponding failed-attempt window. The limiter fails closed if its database store is unavailable.

## 5. Payments & Uploads

- Checkout price and coupon discounts are recalculated from the database; client-supplied prices are ignored.
- Payment transactions for paid courses remain pending until an Admin verifies them. Automatic bKash server-side transaction verification and Nagad integration are not implemented yet.
- Payment branch attribution is taken from the authenticated user's profile, not the checkout request body.
- /api/media/upload accepts PNG, JPEG and WEBP image signatures up to 5 MB. SVG uploads are rejected.

## 6. Remaining Security Work

- New student registration now requires email OTP verification before a session is issued. Delivery uses the configured Resend provider; production requires a verified sender, `RESEND_API_KEY`, and `EMAIL_FROM`.
- Email verification is not MFA. A separate second-factor authentication flow is not implemented.
- Admin PIN grants are signed and stateless, so there is not yet a per-device grant revocation interface.
- Complete CSRF/Origin protection, session/device revocation, and production acceptance testing remain follow-up work.
- Before production rollout, test real Resend delivery and the full registration → verification → login journey against the actual cPanel MySQL database.

## 7. Private Admin Entry

- The private Admin entry path is derived server-side from `ADMIN_ROUTE_SECRET`, which must be a unique 64-character hexadecimal value in the cPanel Node.js app environment.
- The server prepends `/` to that value. The value is never committed to source control or injected into public visitor HTML/assets.
- Do not publish the resulting path in menus, footers, maintenance pages, `robots.txt`, sitemap, or public documentation. Share it only with the authorized site owner/Admin through a private channel.
- If the variable is missing or invalid, the private Admin entry is disabled. Admin APIs still independently require an authenticated Admin role and protected management operations require the Admin PIN grant.
- The private URL is an additional discovery barrier, not a substitute for authentication or authorization.


## Admin-selected private URL

The Admin panel's **Security & Maintenance → Custom Admin URL** setting lets the authorized Admin choose a 6–48 character URL slug using lowercase letters, numbers, and single hyphens. The selected slug is stored in the existing Admin-only site settings and is excluded from public bootstrap responses. The server resolves the route on each request; after saving, use the new URL. The existing `ADMIN_ROUTE_SECRET` remains the fallback if the custom field is blank. This URL is only a discovery barrier: Admin authentication, role authorization, PIN verification, rate limits, and session protections remain mandatory.
