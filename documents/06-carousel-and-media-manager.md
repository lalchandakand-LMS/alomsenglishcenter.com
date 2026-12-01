# 06 — Carousel & Media Manager Guide

The **Homepage Carousel & Media Manager** lets Admins manage hero banner slides, responsive mobile banners, headings, CTA buttons, slide order, enable/disable state, and animation behavior directly from the Admin Dashboard.

> **বাংলা নির্দেশিকা:** অ্যাডমিন প্যানেলের **Website CMS → Carousel & Slider** ট্যাব থেকে ডেস্কটপ ও মোবাইলের জন্য আলাদা ছবি আপলোড, স্লাইডের শিরোনাম, বাটন লিংক, স্লাইড ক্রম (Up/Down), চালু/বন্ধ এবং অ্যানিমেশন স্পিড নিয়ন্ত্রণ করা যায়।

---

## Supported Carousel Capabilities

1. **Desktop & Mobile Image Uploads**:
   - Upload directly from your computer (`PNG`, `JPG`, `WEBP`, clean `SVG` up to **5 MB**) via `/api/media/upload`, OR pick from uploaded assets in the **Media Library Drawer**, OR paste an HTTPS/relative image URL.
   - **Desktop Image (`imageUrl`)**: Used on wide viewports (`>= 768px`).
   - **Mobile Image (`mobileImageUrl`)**: Optional dedicated mobile banner shown automatically on `< 768px` screens (falls back to desktop image when left blank).
2. **Bilingual Headings, Subtitles & Buttons**:
   - Edit `titleBn`, `titleEn`, `subtitleBn`, `subtitleEn`, `ctaBn`, and `ctaEn`.
3. **Destination Routing (`linkUrl` & `targetCategory`)**:
   - Route CTA clicks to an internal page (`/ielts`, `/store`, `/hsc`, `/live-classes`), an external URL (`https://...`), or filter the homepage catalog by `targetCategory`.
4. **Slide Ordering, Toggle & Delete**:
   - Reorder slides with **Up / Down** buttons (`reorderCarouselSlides`), toggle **Active / Hidden** without deleting, or delete slides permanently.
5. **Animation & Timing Settings (`carouselSettings`)**:
   - **Animation Style**: `coverflow` (3D transition), `fade` (smooth crossfade), or `slide` (horizontal glide).
   - **Autoplay Interval**: Configurable between `2000ms` (2s) and `15000ms` (15s).
   - **Controls**: Toggle Autoplay, Previous/Next Arrows (`showArrows`), and Dot Indicators (`showDots`).

---

## Saving Changes

Click **Save Carousel Configuration** (`PUT /api/admin/carousel`). Changes persist immediately in `site_settings` (`main`) and apply to the live storefront on refresh or next visit.
