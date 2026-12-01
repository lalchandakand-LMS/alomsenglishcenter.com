# Alom's English Center LMS (Independent Self-Hosted Platform)

An independently engineered Learning Management System for **Alom's English Center**, built with **React 19, TypeScript, Vite, Tailwind CSS v4, Express, and Dual SQLite/MySQL Support**.

## Quick Start

```bash
# Install dependencies
npm install

# Development server (Vite + Express on port 3000)
npm run dev

# Typecheck, automated unit & API tests, and production build
npm run lint
npm test
npm run build

# Start production server
npm start

# Create a clean source package for cPanel (build happens on the server)
npm run package:zip
```

## First-Run Web Installer & Portals

1. On first launch with an empty database, visit `/` to run the **First-Run Installer Wizard** (sets Super Admin credentials and hashes your private Admin Control PIN).
2. Secret Admin entry: `/admin-secret` or `Ctrl + Shift + A` (`Cmd + Shift + A` on macOS).
3. Dedicated role portals: **Student Classroom**, **Teacher Studio**, **Branch Manager**, **Guardian Portal**, and **Certificate Verification**.

## Documentation (`documents/`)

Complete English + বাংলা guides covering Web Host BD cPanel (`app.js`, `.htaccess.example`, MySQL), database migrations, RBAC & PIN security, Homepage Carousel Desktop/Mobile management, Signed Updates & Auto-Rollback, and troubleshooting live inside [`documents/`](./documents/01-overview-and-architecture.md).
