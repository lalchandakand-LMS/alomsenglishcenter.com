# 11 — Payments, Coupons, SEO & Analytics Guide

**Alom's English Center LMS** handles Bangladesh-ready payment workflows, coupon validation, CDN asset prefixing, and search/analytics integration from the Admin panel.

> **বাংলা নির্দেশিকা:** bKash, Nagad, Rocket, Upay, SSLCommerz, ব্যাংক ও ব্রাঞ্চ ক্যাশ—৭টি পেমেন্ট মাধ্যম, কুপন কোড, SEO মেটা ও ট্র্যাকিং পিক্সেল অ্যাডমিন প্যানেল থেকেই নিয়ন্ত্রণ করা যায়।

---

## Payment Methods & Server Pricing

- Supported methods: **bKash**, **Nagad**, **Rocket**, **Upay**, **SSLCommerz**, **Bank Transfer**, and **Branch Cash**.
- Merchant wallet numbers and account instructions are configured in **Admin → Website CMS → Hero & Commerce**.
- **Anti-Tampering Rule**: Calling `POST /api/checkout/quote` or `POST /api/checkout/submit` always calculates prices on the server (`server/services/pricing.ts`) using `courses.price_bdt` and active non-expired rows in `coupons`. Client-supplied prices or discount percentages are discarded.

---

## Coupon Management

- Create/update percentage discount coupons (1%–100%) in **Admin → Coupons**.
- Set `expiresAt` (ISO date) and toggle `active` anytime.
- Example starter promo: `ALOM20` (20% instant discount).

---

## SEO, Analytics Pixels & CDN Configuration

Managed in **Admin → Website CMS → SEO, Pixels & Security** (`SeoPixelManager.tsx` & `validateAnalyticsStack`):
- **SEO Meta**: Custom site title, description, canonical URL, favicon, and OG image.
- **Validated Tracking IDs** (strict regex allowlisted before DOM script injection):
  - Facebook Pixel ID (`^\d{6,20}$`)
  - Google Analytics 4 (`^G-[A-Z0-9]{6,16}$`)
  - Google Tag Manager (`^GTM-[A-Z0-9]{5,12}$`)
  - Google Ads Conversion (`^AW-\d{6,14}$`)
  - Hotjar Site ID & Cloudflare Web Analytics Beacon
- **Asset CDN Base URL**: Configure an `https://` CDN origin (`resolveCdnImageUrl`) to automatically accelerate relative `/assets/...` and `/uploads/...` media paths.
