# Absensi WFH Backend

NestJS API for a work-from-home attendance system. Employees submit a daily attendance with a photo; HRD administrators manage employees, departments, and monitor attendance records.

## Live Demo

The frontend is deployed at [absensi-frontend-liard.vercel.app](https://absensi-frontend-liard.vercel.app). This API runs on Render, so the **first request may take a long time** (cold start) while the server wakes up. Subsequent requests are fast.

## Tech Stack

- **Framework:** NestJS 12
- **Database:** PostgreSQL 16 with Prisma 7 (`@prisma/adapter-pg`)
- **Object storage:** S3-compatible storage (SeaweedFS in local Docker)
- **Auth:** JWT (`@nestjs/jwt`, Passport) with role-based access (`EMPLOYEE`, `HRD_ADMIN`)
- **Validation:** `class-validator` / `class-transformer`
- **Passwords:** bcrypt
- **Lint / tests:** oxlint, Jest + Supertest

## Features

- Login, current-user lookup, and password change.
- Employee management: create with login credentials, list/search/filter, detail, update, and soft deactivation via `is_active`.
- Department management: paginated table, dropdown lookup, create, update, and delete.
- Role lookup (roles are seeded and read-only).
- Attendance: submit today's WFH attendance with a photo, view personal history, and HRD monitoring with search, department, and date filters.
- Attendance photos are stored in S3-compatible storage and returned as presigned URLs.
- Global JWT guard, role guard, request validation, and CORS for the frontend at `http://localhost:5173`.

## Project Structure

```text
src/
  app.module.ts          Root module and global guards
  main.ts                Bootstrap, /api prefix, CORS, validation pipe
  auth/                  Login, JWT strategy, guards, decorators
  employees/             Employee management
  departments/           Department management
  roles/                 Role lookup
  attendances/           Attendance submission, history, monitoring
  prisma/                PrismaService with PostgreSQL adapter
prisma/
  schema.prisma          Database schema
  migrations/            SQL migrations
  seed.ts                Seeds roles and departments
```

## Prerequisites

- Node.js 20.19+ or 22.12+ (NestJS packages are ESM-only)
- npm
- Docker Desktop (for local PostgreSQL and SeaweedFS)

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Create the environment file

Copy the variables below into `.env` in `absensi-backend/` and adjust values for your machine. Never commit `.env`.

```dotenv
DATABASE_URL=postgresql://postgres:postgrespassword@localhost:59000/absensi_db?schema=public

S3_ENDPOINT=http://localhost:8333
S3_REGION=us-east-1
S3_ACCESS_KEY=your-access-key
S3_SECRET_KEY=your-secret-key
S3_BUCKET_NAME=attendance-photos
S3_SIGNED_URL_EXPIRES_IN=3600

APP_TIMEZONE=Asia/Jakarta
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=3600
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. The Docker setup exposes port `59000`. |
| `S3_ENDPOINT` | S3 API endpoint. SeaweedFS uses `http://localhost:8333`. |
| `S3_REGION` | S3 region; `us-east-1` is fine for local SeaweedFS. |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | S3 credentials. |
| `S3_BUCKET_NAME` | Bucket for attendance photos. It is created on startup if missing. |
| `S3_SIGNED_URL_EXPIRES_IN` | Presigned photo URL lifetime in seconds. Default `3600`. |
| `APP_TIMEZONE` | Timezone used to determine the attendance work date. Default `Asia/Jakarta`. |
| `JWT_SECRET` | Secret used to sign access tokens. Use a strong random value. |
| `JWT_EXPIRES_IN` | Access-token lifetime in seconds. Default `3600`. |

### 3. Start local services

```bash
docker compose up -d
```

This starts:

- PostgreSQL on `localhost:59000` (database `absensi_db`)
- SeaweedFS S3 API on `localhost:8333`
- SeaweedFS Filer UI on `localhost:8888`
- SeaweedFS Master UI on `localhost:9333`

### 4. Run migrations and seed

```bash
npx prisma migrate deploy
npx prisma db seed
```

For local schema changes during development, use `npx prisma migrate dev` instead. The Prisma config is loaded from `prisma7.config.ts`.

The seed creates:

- Roles: `EMPLOYEE`, `HRD_ADMIN`
- Departments: Human Resources, Information Technology, Finance, Operations
- One `HRD_ADMIN` account: `admin@mail.com` / `adminpassword`

### 5. Start the API

```bash
# watch mode
npm run start:dev

# or without watch
npm run start
```

The API is served at `http://localhost:3000/api`.

## Scripts

| Command | Description |
|---|---|
| `npm run start` | Start the application. |
| `npm run start:dev` | Start in watch mode. |
| `npm run start:debug` | Start in watch/debug mode. |
| `npm run build` | Compile to `dist/`. |
| `npm run start:prod` | Run the compiled build (`node dist/main`). |
| `npm run lint` | Run oxlint with type-aware checks. |
| `npm run format` | Format source and test files with Prettier. |
| `npm run test` | Run unit tests. |
| `npm run test:e2e` | Run end-to-end tests. |
| `npm run test:cov` | Run tests with coverage. |

## Admin Account

The seed creates a default `HRD_ADMIN` account:

| Field | Default value |
|---|---|
| Email | `admin@mail.com` |
| Password | `adminpassword` |
| Employee number | `ADM-001` |

Override these with `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, and `SEED_ADMIN_EMPLOYEE_NUMBER` before running `npx prisma db seed`. The seed is idempotent and re-hashes the password on each run, so the values above are restored.

Log in through `POST /api/auth/login`, then change the password via `POST /api/auth/change-password`.

## API Overview

Base URL: `http://localhost:3000/api`

Authenticated routes require:

```http
Authorization: Bearer <access_token>
```

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/auth/login` | Public | Log in and obtain an access token |
| `GET` | `/auth/me` | Authenticated | Get the current account |
| `POST` | `/auth/change-password` | Authenticated | Change the current password |
| `GET` | `/departments` | Authenticated | List/search departments for the admin table |
| `GET` | `/departments/dropdown` | Authenticated | List departments for dropdowns |
| `POST` | `/departments` | HRD admin | Create a department |
| `PATCH` | `/departments/{id}` | HRD admin | Update a department |
| `DELETE` | `/departments/{id}` | HRD admin | Delete a department |
| `GET` | `/roles` | HRD admin | List roles |
| `GET` | `/employees` | HRD admin | List/search/filter employees |
| `POST` | `/employees` | HRD admin | Create an employee and login account |
| `GET` | `/employees/{id}` | HRD admin | Get employee details |
| `PATCH` | `/employees/{id}` | HRD admin | Update employee fields, including `is_active` |
| `POST` | `/attendances` | Employee | Submit today's attendance (`multipart/form-data`) |
| `GET` | `/attendances/me` | Employee | Get the current employee's 7-day history |
| `GET` | `/attendances` | HRD admin | List/filter attendance records |

### Attendance filters

`GET /api/attendances` accepts:

| Parameter | Description |
|---|---|
| `page` | Page number, default `1` |
| `page_size` | Items per page, default `20`, maximum `100` |
| `search` | Match employee number, full name, or email |
| `department_id` | Filter by employee department |
| `from_date` | Inclusive work date, `YYYY-MM-DD` |
| `to_date` | Inclusive work date, `YYYY-MM-DD` |

### Attendance upload

`POST /api/attendances` uses `multipart/form-data`:

| Field | Required | Description |
|---|---|---|
| `photo` | Yes | JPEG, PNG, or WebP; maximum 10 MB |
| `notes` | No | Optional note |

Only one attendance per employee per work date is allowed.

## Database Notes

- Employee IDs are UUIDs.
- `employees` and `departments` use `created_at` / `updated_at` timestamps.
- `attendances` has a unique constraint on `(employee_id, work_date)`.
- Employees are not physically deleted. Set `is_active` to `false` through `PATCH /api/employees/{id}` to block login while keeping history.
- Departments referenced by employees cannot be deleted.

## Troubleshooting

**`Cannot find module .../dist/main`**

Run `npm run build` before `npm run start:prod`. If the dev watcher is running, avoid building at the same time: `nest-cli.json` uses `deleteOutDir`, so a concurrent build can briefly remove `dist` while the watcher restarts.

**Database connection errors**

Make sure `docker compose up -d` is running and that `DATABASE_URL` uses port `59000` locally.

**Photo upload or presigned URL errors**

Check that SeaweedFS is running on `localhost:8333`, and that `S3_ENDPOINT`, credentials, and `S3_BUCKET_NAME` are set.

**CORS errors from the frontend**

The allowed origin is `http://localhost:5173`. Update the CORS origin in `src/main.ts` if your frontend runs elsewhere.

## License

Private and unlicensed.
