# Xorbay Play School — Frontend (Next.js App Router + Gemini / NotebookLM UI)

Multi-role web portal built with Next.js 15, Tailwind CSS, TanStack Query, **Google Sans / Google Sans Flex / Google Sans Code**, and **Google Material Symbols Outlined**.

## Portals & Routes
- `/` — **Portal Launcher** (NotebookLM-style "My portals" grid/list view & role switcher)
- `/admin` — **Admin & Director Portal** (`HQ_SUPER_ADMIN`, `BRANCH_ADMIN`, `ACCOUNTANT`): live room ratios, admissions pipeline & inquiry modal, billing ledger & post-charge modal, workforce & add-staff modal, announcements modal
- `/teacher` — **Teacher & Staff Floor App** (`TEACHER`, `STAFF`): offline sync status, non-dismissible `#DC2626` allergy badges, 1-tap check-in, approved-pickup check-out modal, `<=3`-tap batch activity modal (`ALLERGEN_CONFLICT` guard), immutable incident report modal, staff clock-in/out & tablet PIN quick-switch
- `/family` — **Parent & Student Portal** (`PARENT`, `STUDENT`): daily feed, 1-tap autopay & pay-invoice modal, 3-channel chat (`TEACHER | STAFF | ADMIN`), allergy editor modal, authorized pickups modal, planned absence modal, and guardian QR/PIN check-in code
- `/kiosk` — **Front-Desk Check-In Kiosk**: touch-first Guardian QR/PIN & Staff PIN keypad

## Prerequisites
- Node.js 20+
- Running backend API on `http://localhost:3000/api/v1` (optional — portals include graceful demo fallbacks when the database is offline)

## Environment Setup
```zsh
cp .env.example .env.local
```

Default `.env.local`:
```env
NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1
```

## Running the Frontend
```zsh
npm install --legacy-peer-deps

# Development server on port 3001
npm run dev

# Production build & start
npm run build
npm run start
```

Open **http://localhost:3001** in your browser.
