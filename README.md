# FeathrTech HRMS & PMS

Full-stack Human Resource Management System (HRMS) and Project Management System (PMS) built with **NestJS + TypeORM + PostgreSQL** (`backend/`) and **Expo / React Native + NativeWind** (`frontend/`).

## Tech Stack

- **Frontend (`frontend/`)**: Expo (`~58.1.0`), React Native (`0.88.1`), React Navigation (`@react-navigation/native`, `@react-navigation/native-stack`, `@react-navigation/bottom-tabs`), NativeWind (`^4.2.7`) / Tailwind CSS (`^3.4.19`), Axios, AsyncStorage, Expo Location, Image Picker, Document Picker, Notifications.
- **Backend (`backend/`)**: NestJS (`^10.3.0`), TypeORM (`^0.3.20`), PostgreSQL (`pg`), Passport JWT, Swagger (`@nestjs/swagger`), Scheduled Tasks (`@nestjs/schedule`), In-Memory / Redis Cache Manager, BullMQ, Cloudflare R2 / S3 (`@aws-sdk/client-s3`).

## Project Structure

```text
PMS 3/
├── backend/
│   ├── src/
│   │   ├── config/          # Database configuration
│   │   └── modules/         # admin, approvals, attendance, audit, auth-rbac,
│   │                        # calendar, leave, notifications, platform-admin,
│   │                        # projects, tasks, team-monitoring, timesheet
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/             # Axios client, token auto-refresh, file URL helpers
│   │   ├── components/      # Reusable UI & modal components
│   │   ├── constants/       # Theme & design tokens
│   │   ├── screens/         # Auth, tasks, leaves, attendance, calendar, admin, settings
│   │   └── utils/           # Permissions & push notifications helpers
│   ├── App.tsx
│   └── package.json
└── .gitignore
```

## Core Features

- **Authentication & RBAC**: JWT access + refresh tokens, role switching, user provisioning, and granular permission gates.
- **Projects, Kanban & Nested Tasks**: Project portfolio, Gantt timeline, Kanban board, dedicated task creation, nested subtasks, comments, attachments, and blocker reporting.
- **Leave Management & Multi-Level Approvals**: Leave types & policy rules, carry-forward/year-end processing, manager and HR approval inboxes, 48-hour escalations, return-with-comments, and bulk approvals.
- **Attendance & Shifts**: GPS/geofenced check-in & check-out with selfie capture, team attendance roster, shift rules, and attendance history.
- **Timesheets & Team Monitoring**: Weekly time logging against tasks, workload & utilization analytics, and executive monitoring.
- **Company Calendar & Notifications**: Official holidays, weekly offs, birthdays/anniversaries, deep-linked push/in-app notification center, and audit logs.
- **Cloudflare R2 Storage**: Optional S3-compatible R2 object storage for uploads (falls back to local `/uploads/` static serving if unset).

## Prerequisites

- Node.js (v20+ recommended)
- PostgreSQL
- Expo Go / Android Studio / Xcode (for mobile client)

## Setup & Running Locally

### 1. Backend

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env` and configure your values:

```env
PORT=4000
NODE_ENV=development
DATABASE_URL=postgresql://feathr_admin:supersecret_pg@localhost:5432/feathrtech_hrms
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_USER=feathr_admin
POSTGRES_PASSWORD=supersecret_pg
POSTGRES_DB=feathrtech_hrms
JWT_SECRET=your_jwt_secret
JWT_EXPIRATION=7d

# Optional Cloudflare R2 storage (falls back to local uploads/ if omitted)
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_BUCKET_NAME=feathrtech-uploads
R2_PUBLIC_URL=https://pub-xxxxxxxxxxxxxxxx.r2.dev
```

Start the backend server:

```bash
npm run start:dev
```

- API Base: `http://localhost:4000`
- Health Check: `http://localhost:4000/api/v1/health`
- Swagger UI: `http://localhost:4000/api/docs`

### 2. Frontend

```bash
cd frontend
npm install
```

Optionally set `EXPO_PUBLIC_API_URL` (defaults to `LOCAL_API_URL` in development or `CLOUD_API_URL` in production builds inside `frontend/src/api/client.ts`).

Start Expo:

```bash
npm start          # Expo Dev Server (cache cleared)
npm run android    # Android emulator / device
npm run ios        # iOS simulator
npm run web        # Web preview
```

## Notes

- Environment files (`.env`) and local dependencies (`node_modules/`) are excluded via `.gitignore`.
