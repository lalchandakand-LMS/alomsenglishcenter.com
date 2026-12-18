# 04 — Security, RBAC & Admin PIN Hardening

Security controls are enforced by the Express backend and route guards. Client-side navigation or hidden controls are not treated as authorization.

> **বাংলা সারাংশ:** লগইন, সেশন, Admin PIN, কর্মচারীর নির্দিষ্ট অনুমতি এবং শাখাভিত্তিক ডেটা-সীমা সার্ভার যাচাই করে। এই নথি বর্তমান কোডের আচরণ বর্ণনা করে; কোনো বাহ্যিক SMS, payment বা media provider সংযুক্ত আছে—এমন দাবি করে না।

---

## 1. Passwords & Admin PIN

- User passwords and the Admin Security PIN are hashed with crypto.scrypt, a random 16-byte salt, and a 64-byte derived key. Verification uses crypto.timingSafeEqual.
- Public registration requires a password of at least 6 characters. The first-run Admin installer requires a stronger password (at least 14 characters) and a 6–12 digit PIN.
- There is no default Admin PIN. The owner sets it during first-run installation.
- Admin PIN verification is limited to 5 failed attempts per 15-minute IP/Admin window. A successful verification clears that window.
- A successful PIN verification issues an HMAC-SHA256 signed, stateless grant bound to the Admin UID. The grant expires after **2 hours**. It survives a Node process restart, but an individual grant cannot be revoked from the device list; it expires naturally or becomes invalid when the signing secret changes.
- The Admin router first requires the admin principal. Management endpoints then require a valid PIN grant unless the owner has explicitly disabled the PIN requirement through the security setting checked by requireAdminPin. Employees and other roles cannot obtain an Admin PIN grant.

## 2. Sessions, Devices & Cookies

- Login sessions are HMAC-SHA256 signed and expire after 7 days. The token contains the user UID, role, expiry, session version and a tracked session ID.
- The HTTP-only cookie is named aec_lms_session; it uses SameSite=Lax and is marked Secure on production HTTPS requests. The same token is also returned to API clients for Bearer authentication; keep it private.
- Each login creates a row in user_sessions with a bounded user-agent/device label, creation time, last-seen time, expiry and revocation state. Device history older than 90 days is pruned during a new login. The Admin API lists the latest 100 sessions for a user.
- Admin can inspect a user's device sessions, revoke one other device session, or revoke all sessions for another user. The current Admin session cannot be revoked through these actions.
- Revoking all sessions increments the user's session_version and marks active session rows revoked in a database transaction. Employee access changes also increment the version and revoke existing employee sessions.
- Authenticated requests reload the active user from the database and validate token expiry, tracked-session revocation and session version. A stale or revoked session does not authenticate.
- Logout revokes all tracked sessions and increments the account session version, invalidating other sessions for that account as well.
- Per-device revocation of the separate stateless Admin PIN grant is not implemented.

## 3. Server-Side Roles & Employee Permissions

| Area | Allowed principal | Scope |
| --- | --- | --- |
| Public registration | Public | The server creates a student; client-supplied role fields are ignored. New registrations must verify email before receiving a session. |
| Student learning | student, admin | Student learning records are scoped to the signed-in student. |
| Teacher Studio | teacher, admin | Teacher access is limited to assigned courses/classes. |
| Branch operations | branch_manager, admin | Branch Manager operations are restricted to the assigned branch. |
| Guardian overview | guardian, admin | Reports are linked to the guardian's registered account and associated students. |
| Employee workspace | employee | A separate non-Admin principal with explicit permission grants and assigned-branch scope. |
| Admin management | admin | Admin-only router and management operations remain Admin-only; protected actions additionally require a valid Admin PIN grant. |

- There is exactly one Admin principal. Employees are not Admins and cannot access the Admin router, Admin PIN grant endpoint, or platform backup/restore functions.
- Employee job titles (Manager, Branch Manager, Teacher, Marketing Officer, Accountant, etc.) are descriptive profile data. A job title never grants permissions automatically.
- The Admin explicitly assigns employee permissions. Available keys include student read/manage; admission read/review; payment read/verify; attendance read/manage; course read/manage; live-class read/manage; reports read; branches read; certificates read; SEO management; and promotion campaign planning.
- Employee permission checks are performed on the server. Branch-scoped employee endpoints use the employee's active assigned branch rather than trusting a branch ID supplied by the browser.
- The Marketing workspace exposes only a limited public SEO field set to staff with seo.manage; it does not expose analytics credentials, system/security settings or the full Website CMS. Staff with marketing.promote can create/edit their own draft or rejected campaigns and submit them for Admin review. Staff cannot approve campaigns, set approved budgets or publish externally. Admin reviews campaign status and approved budget. External Facebook/Google ad publishing and spend are not connected.
- Admin controls employee creation, branch, job title, permissions and active status. Employee access changes are audited and invalidate existing employee sessions.

## 4. Persistent Rate Limiting

Sensitive authentication and verification windows use the shared auth_rate_limits database table. Rate keys are HMACed before storage. The limiter survives Node restarts and is shared by workers using the same database; it fails closed if the database-backed limiter is unavailable.

- /api/auth/login: 10 attempts per 15-minute window per IP/normalized identifier.
- /api/admin/verify-pin: 5 attempts per 15-minute window per IP/Admin UID.
- /api/auth/register: 30 attempts per IP and 3 attempts per normalized email per 15-minute window.
- Email verification: 20 attempts per IP and 10 per email per 15-minute window; the OTP itself has a configurable expiry (default 10 minutes) and a configurable maximum of 5 code attempts.
- Verification resend: one request per configured email cooldown (default 60 seconds), 10 attempts per IP per 15 minutes, and a configurable per-email limit (default 3 per 15 minutes).
- Password-reset request: one request per email per 60 seconds, 10 attempts per IP per 15 minutes and 3 per email per 15 minutes.
- Password-reset code verification: 20 attempts per IP and 10 per email per 15 minutes.
- Successful login and Admin PIN verification clear their corresponding failed-attempt windows. Other verification windows expire according to their configured TTL.

## 5. CSRF / Origin Protection & Response Headers

- API mutation methods (POST, PUT, PATCH, DELETE) validate the browser Origin against the request's effective origin. Opaque, malformed and cross-origin origins are rejected.
- If Origin is absent, a cookie-authenticated request marked Sec-Fetch-Site: cross-site is rejected. Requests using Bearer tokens remain supported.
- This is an Origin/Fetch-Metadata defense-in-depth control; it does not replace authorization checks or safe output handling.
- The app sets security response headers including X-Content-Type-Options: nosniff, X-Frame-Options: SAMEORIGIN, Referrer-Policy: strict-origin-when-cross-origin and Cross-Origin-Resource-Policy: same-site. HSTS is emitted on production HTTPS requests.

## 6. Payments, Uploads & External Services

- Checkout price and coupon discounts are recalculated from the database; client-supplied prices are ignored.
- Payment transactions remain pending until an authorized verifier reviews them. Automated provider-side bKash/Nagad/Rocket/Upay/SSLCommerz/Bank verification requires a real provider adapter, credentials and end-to-end testing; listing a payment method in settings does not itself verify transactions.
- Payment branch attribution is taken from authenticated server-side context, not trusted from a checkout request body.
- /api/media/upload accepts PNG, JPEG and WEBP image signatures up to 5 MB. SVG uploads are rejected.
- New student registration uses email verification before a session is issued. Production delivery requires a verified Resend sender, RESEND_API_KEY and EMAIL_FROM; actual delivery and the complete registration/reset journey must be tested with the production provider.
- Email verification is not MFA. A separate second-factor authentication flow is not implemented.
- Login accepts mobile numbers only when the account's phone_verified flag is set. Until a real SMS OTP provider is configured and verified, unverified mobile numbers cannot be used to sign in.
- LiveKit room settings may specify a 100-participant cap, but this is not proof of real 100-person capacity. Media-host reachability, device tests and staged load tests remain separate release gates.

## 7. Private Admin Access

- The owner can set a custom private URL in Admin → Website, App & Maintenance → Custom Private Admin URL. Leave it blank to use the hidden fallback path /admin-secret.
- The active private route is served with noindex/no-follow and no-store headers. The configured slug is returned only in the authenticated Admin bootstrap; it is not included in public website settings.
- Public query aliases such as ?view=admin and ?admin=secret do not open the Admin workspace. The server must explicitly authorize the private entry route before the frontend can render the Admin sign-in flow.
- A private URL is an additional discovery barrier, not authentication. Admin login, server-side Admin role checks, and Admin PIN verification remain required unless the owner explicitly disables the PIN requirement.
- After a successful URL change, the current Admin session navigates to the new route. The previous custom route stops opening the Admin sign-in screen.
