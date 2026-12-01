# 06 — Carousel, Drag & Drop & Media Manager Guide

The **Homepage Carousel & Media Manager** lets Admins manage hero banner slides, responsive mobile banners, site logo/favicon branding, headings, CTA buttons, slide order, enable/disable state, and animation behavior directly from the Admin Dashboard.

> **বাংলা নির্দেশিকা:** অ্যাডমিন প্যানেলের **Website CMS → Carousel & Sliders** ও **Categories, Teachers & FAQ** ট্যাবে ছবি **Drag & Drop** করে আপলোড করা যায় এবং গ্রিপ হ্যান্ডেল (`⋮⋮`) ধরে কার্ড ড্র্যাগ-অ্যান্ড-ড্রপ করে ক্রম পরিবর্তন করা যায়। এছাড়া **SEO, Pixels & Security** ট্যাব থেকে ওয়েবসাইটের **Site Logo** ও **Favicon** পরিবর্তন করা যায়।

---

## Supported Carousel & Media Capabilities

1. **Drag & Drop Image Uploads (`ImagePickerField`)**:
   - **Drag and drop** any `PNG`, `JPG`, `WEBP`, or clean `SVG` (up to **5 MB**) directly onto the upload box—or click **Upload Image**—to compress and upload via `POST /api/media/upload`.
   - Pick from previously uploaded assets in the **Media Library Drawer**, or paste an HTTPS/relative image URL.
   - **Desktop Image (`imageUrl`)**: Used on wide viewports (`>= 768px`).
   - **Mobile Image (`mobileImageUrl`)**: Optional dedicated mobile banner shown automatically on `< 768px` screens (falls back to desktop image when left blank).
2. **Site Logo & Favicon Branding**:
   - Open **Admin → Website, Carousel & SEO → SEO, Pixels & Security** to upload or drag-and-drop your **Site Logo Image** (`logoUrl`) and **Favicon / OG Share Card**.
   - Changes apply across the public Navbar, Footer, Portal sidebars, and browser tab metadata once published.
3. **Bilingual Headings, Subtitles & Buttons**:
   - Edit `titleBn`, `titleEn`, `subtitleBn`, `subtitleEn`, `ctaBn`, and `ctaEn`.
4. **Destination Routing (`linkUrl` & `targetCategory`)**:
   - Route CTA clicks to an internal page (`/?view=landing-english`, `/?view=landing-store`, `/?view=landing-hsc`, `/?view=live-classes`), an external URL (`https://...`), or filter the homepage catalog by `targetCategory`.
5. **Drag & Drop Reordering, Toggle & Delete**:
   - Drag the card header grip handle (`⋮⋮`) and drop onto another card to reorder **Carousel Slides**, **Course Categories**, **Faculty Mentors**, or **Testimonials** (`Up / Down` buttons also remain available for keyboard/click ordering).
   - Toggle **Active / Hidden** without deleting, or delete items permanently.
6. **Animation & Timing Settings (`carouselSettings`)**:
   - **Animation Style**: `coverflow` (3D transition), `fade` (smooth crossfade), or `slide` (horizontal glide).
   - **Autoplay Interval**: Configurable between `2000ms` (2s) and `15000ms` (15s).
   - **Controls**: Toggle Autoplay, Previous/Next Arrows (`showArrows`), and Dot Indicators (`showDots`).

---

## Saving Changes

- For Carousel-only updates, click **Save Carousel & Slides** (`PUT /api/admin/carousel`).
- For Site Logo, Categories, Faculty, Testimonials, or Homepage Visibility updates, click **Publish All CMS Changes** (`PUT /api/admin/settings`). Changes persist immediately in `site_settings` (`main`) and apply to the live site.
