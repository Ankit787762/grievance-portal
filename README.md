# Contractor Grievance Redressal Portal

A web portal for contractors to raise and track project grievances, and for client officers to review, resolve, and escalate them. This project implements **Assignment 2** of the case study and **Variant D: officer leave with a named alternate**.

## Features

- Contractors submit grievances with a package, category, subject, description, optional amount/reference, and attachments. A contractor can see only grievances belonging to their company.
- Level 1, Level 2, and Level 3 officers are selected by an admin-managed category-and-package routing table.
- Officers can acknowledge, review, request contractor information, add private internal notes, and resolve grievances with a written reply.
- Contractors can reply, accept a resolution, or reopen a grievance within the allowed dispute period.
- Working-day SLAs use India Standard Time (IST), skip Sundays, 2nd and 4th Saturdays, and configured holidays, and start on the next working day for submissions after 18:00.
- The SLA clock pauses while a grievance is awaiting the contractor. The original and adjusted deadlines are retained.
- A background worker processes overdue escalations and automatic closure without requiring a user to open the app.
- **Variant D:** admins can record an officer's leave and named alternate. A grievance arriving or escalating during leave is assigned to the alternate, with both officers recorded in the history.
- Internal notes and internal attachments are restricted to officers/admins; contractor API responses and exports are company-scoped.
- The portal includes notifications, audit/history views, dashboards, duplicate suggestions, PDF acknowledgement letters, satisfaction ratings, and Excel register export.
- An admin-only development test clock makes deadline and escalation scenarios easier to demonstrate.

## Technology stack

- **Frontend:** React, React Router, and Vite.
- **API:** Node.js and Express, with JWT authentication and role-based authorization.
- **Database:** PostgreSQL. Prisma Client is used to access PostgreSQL; the schema is described in `backend/prisma/schema.prisma`, and versioned SQL migrations are in `backend/db/migrations/`.
- **Background processing:** a separate Node.js worker checks for due escalations and automatic closures.
- **Local file storage:** private uploaded files are stored in a Docker volume. Cloudinary can be configured for a deployment if desired.
- **Local orchestration:** Docker Compose starts PostgreSQL, migration/bootstrap/seed jobs, the API, worker, and frontend in dependency order.

## Architecture

```mermaid
flowchart LR
    U[Contractor / Officer / Admin] --> B[Browser]
    B --> FE[React + Vite frontend]
    FE -->|REST JSON + JWT| API[Express API]
    API -->|Prisma Client / parameterized SQL| DB[(PostgreSQL)]
    API -->|file bytes| FS[(Private uploads volume)]
    API -->|attachment metadata| DB
    W[Workflow worker] -->|checks due work| DB
    INIT[Migration + bootstrap + demo seed jobs] -->|initialize| DB
```

The browser sends API requests with a JWT. Express routes authenticate the user, check the role and company/officer scope, validate input, and pass the request to the relevant service. Services use database transactions for workflow changes and persist the grievance update together with its history, audit event, and notification-outbox entries.

The worker is a separate process, not part of a browser request. It periodically checks the database for overdue grievances and resolved items ready for auto-close. Escalations are protected by database uniqueness constraints so concurrent workers or restarts do not create a duplicate escalation. Attachment file contents are stored in the uploads volume; their ownership and metadata are stored in PostgreSQL.

At startup, Compose waits for PostgreSQL health, runs migrations, bootstraps the initial admin if needed, and seeds demo records before the API and worker start. The frontend starts after the API is healthy. In the Compose setup, the frontend is available on port `5173`, the API on `5000`, and PostgreSQL on `5432`. Migration, admin bootstrap, and demo seeding are one-time jobs: they exit after completing successfully; this is expected.

## Run with Docker (recommended)

Requirements: Docker Desktop with Docker Compose.

From the repository root:

```powershell
docker compose up --build
```

To run it in the background instead:

```powershell
docker compose up --build -d
```

Open:

- Portal: http://localhost:5173
- API: http://localhost:5000/api
- Health check: http://localhost:5000/health

The first startup creates the local database schema, bootstraps an admin, and seeds a demo contractor/company, Level 1–3 officers, package `DEMO-01`, and routing rules for all categories. The database and uploaded files persist in Docker volumes across normal restarts.

### Local demo logins

When there is **no root `.env` file** and the database is fresh, Docker Compose uses these local demo credentials:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.local` | `ChangeMe123456!` |
| Contractor | `contractor.demo@example.test` | `DemoContractor!2026` |
| Level 1 officer | `officer.l1@example.test` | `DemoOfficer!2026` |
| Level 2 officer | `officer.l2@example.test` | `DemoOfficer!2026` |
| Level 3 officer | `officer.l3@example.test` | `DemoOfficer!2026` |

These are **local evaluation credentials only**. Do not use them for a public or production deployment.

### Custom local credentials

Docker Compose automatically reads a root-level `.env` file, if present. To create one from the example:

```powershell
Copy-Item .env.example .env
```

Edit `.env` before the first startup if you want custom admin/JWT credentials. With the committed `.env.example`, the admin email is `admin@example.local` and the example admin password is `ChangeThisDemoPassword123!`; the demo contractor/officer passwords are also listed there. Values in `.env` override Compose defaults.

The bootstrap job creates an admin only if the database has no admin yet. Changing `.env` after the admin already exists does **not** change that account's password. To apply changed bootstrap credentials to an existing local database, run:

```powershell
docker compose run --build --rm bootstrap npm run admin:update
```

Never commit your personal `.env` file or use real credentials in this demo.

### Stop, restart, and reset

```powershell
# Stop containers; keep database and uploaded files
docker compose down

# Restart running services
docker compose restart
```

To erase the local database and uploaded files and start from a completely fresh demo, run:

```powershell
docker compose down -v
docker compose up --build
```

**Warning:** `docker compose down -v` deletes the PostgreSQL and upload volumes, including local data. Do not use it unless you intend to reset the demo.

## Data model

- **Company:** contractor organization. A company can have multiple contractor user accounts.
- **User:** a unique email and one role: contractor, officer, or admin. A contractor account is associated with one company; officers have a level (1–3).
- **Package:** project/contract package selected on each grievance.
- **Routing rule:** maps a category and package to an officer at each level.
- **Grievance:** records the company, submitting user, package, category, description, status, assigned officers, deadlines, pause state, resolution, and closure information.
- **Supporting records:** messages, private internal notes, attachments, history, escalation records, pause records, notification outbox entries, and audit log entries.
- **Administration records:** holidays, officer leave/alternates, and the development test-clock offset.

Key relationships: one company can have multiple contractor users and grievances; each grievance belongs to one company and one package; routing rules select an officer per package, category, and level; a grievance can have multiple messages, notes, attachments, history entries, pauses, and escalation records.

## Workflow and SLA rules

The main workflow is:

`Submitted → Acknowledged → Under review ⇄ Awaiting contractor → Resolved → Closed`

A contractor may dispute a resolution by reopening it before the implementation's 10-working-day auto-close deadline. If no contractor response is received after resolution, the worker closes the grievance after 10 working days.

SLA rules:

- All application deadline calculations use IST.
- Working days exclude Sundays, the 2nd and 4th Saturdays, and holidays configured in the database.
- A grievance submitted after 18:00 starts its SLA on the next working day.
- Level 1 acknowledgement is due in 2 working days; Level 1 resolution is due in 7 working days.
- Level 2 and Level 3 each receive 5 working days.
- Awaiting-contractor time pauses the SLA; when the contractor replies, the deadline is extended by the paused working days.
- A missed level deadline escalates the grievance. After Level 3, it is marked `Breached`.
- Escalations are persisted and protected against duplicates across worker restarts/concurrent workers.

## Variant D: leave and alternate

An admin records an officer's leave dates and names an active alternate at the same level. If a grievance arrives or escalates while the configured officer is on leave, assignment is redirected to that alternate. The grievance history records the original officer and the alternate who received it. Existing grievances retain their routing snapshot; routing-table changes affect new grievances.

## Assignment 2 coverage

| Assignment requirement | Project implementation |
|---|---|
| Category/package routing | Admin-managed routing rules assign an officer for each level. The selected officers are saved on the grievance so later routing edits affect new grievances only. |
| Working-day SLA | IST calculator skips Sundays, 2nd/4th Saturdays, and database holidays; it handles submissions after 18:00 and the L1/L2/L3 deadlines. |
| Pause while awaiting contractor | Pause and resume events are stored; the current deadline is extended by the working days paused while the original deadline remains available. |
| Automatic escalation and closure | A separate worker processes due escalation and auto-close work. Database locks and unique escalation records prevent duplicate processing across restarts/concurrent workers. |
| Development test clock | Admins can adjust the development clock to exercise deadline and escalation scenarios. |
| Private notes and attachments | Internal notes and internal files are staff-only. Contractor access is checked in API/database queries, including direct resource requests and exports. |
| Duplicate suggestions | Similar grievances from the same company, package, and category are suggested when the subject matches within the previous 30 days; contractors can link a same-company grievance. |
| Notifications | Workflow events are written to the in-app/email notification outbox. No external email service is required for the local demo. |
| Dashboard | Admin/officer views include open grievances by level/category, ageing buckets, officer breach rates, and average resolution time. |
| Audit and tests | Workflow changes write audit/history records. Unit and integration tests cover working-day rules, pauses, escalation, and privacy boundaries. |
| Assigned variant | Variant D redirects work to a named same-level alternate during leave and records both officers in history. |

## Assumptions and scope

- This is a single-client portal for contractor companies, client officers, and administrators.
- Each contractor user belongs to one company. Multiple users may belong to the same company. The company is taken from the authenticated account, not selected on the grievance form.
- Each grievance is associated with one package. The portal does not model a contractor user belonging to multiple contractor companies.
- A company's users see grievances for their company; officers see grievances assigned to them; admins manage the portal.
- Holidays and officer leave are maintained by an admin.
- The resolution dispute/reopen cutoff uses the same 10-working-day deadline as automatic closure in this implementation.
- Email notifications are recorded in the notification outbox; this local demo does not require a live email provider.
- Test-clock controls are for development/demo use and are not intended as a production time-setting feature.

## Panel scenario

Use the admin Test clock to set the required test date/time and configure the next Monday as a holiday. Raise a grievance on Friday at 17:00, then verify its deadline. Put it in `Awaiting contractor` for 2 working days, reply as the contractor, and verify that the deadline moves by exactly 2 working days. Advance past the deadline and run the worker; restart the server/worker, advance again, and verify that an escalation is not duplicated. Finally, use a contractor account to request another company's grievance and an internal note directly through the API; access must be denied.

## Tests

From `backend`:

```powershell
npm test
```

The standard suite covers unit and non-database tests. Integration tests require a local PostgreSQL test database whose name ends in `_test`; they migrate and reset that database. **Never point integration tests at production or a database containing data you need.**

Example, when PostgreSQL is available locally:

```powershell
$env:TEST_DATABASE_URL = 'postgresql://postgres:your_local_password@localhost:5432/grievance_test'
npm run test:integration
```

The integration tests cover company privacy, private notes/attachments, the SLA pause and holiday scenario, escalation idempotency, and dashboard data.

From `frontend`:

```powershell
npm run build
```

## Run without Docker

Requirements: Node.js, npm, and PostgreSQL, with separate application and `_test` databases.

1. Configure `backend/.env` with `NODE_ENV`, `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET`, local storage settings, and bootstrap admin credentials. Example values are in `.env.example`; use local database credentials.
2. From `backend`, run:

   ```powershell
   npm install
   npm run prisma:generate
   npm run migrate
   npm run bootstrap:admin
   npm run seed:demo
   npm run dev
   ```

3. In a second `backend` terminal, start the background worker:

   ```powershell
   npm run worker
   ```

4. Configure `frontend/.env` with `VITE_API_URL=http://localhost:5000/api`. From `frontend`, run:

   ```powershell
   npm install
   npm run dev
   ```

Open the Vite URL printed in the terminal. Configure `CORS_ORIGIN` on the backend if the frontend uses a different origin.

## Security notes

- Do not commit `.env` files, production credentials, or real user data.
- The Compose credentials and local PostgreSQL configuration are for a local demo only. Set unique secrets, restrict database access, configure `CORS_ORIGIN`, and use appropriate storage/database services before deployment.
- Contractor privacy is enforced by API authorization and company scoping, not only by frontend filtering. Internal notes and attachments are restricted to staff roles.
