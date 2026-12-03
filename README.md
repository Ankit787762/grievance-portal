# Contractor Grievance Redressal Portal

A grievance-tracking portal for road-project contractors and client officers. It provides company-scoped contractor access, level-based officer routing, working-day SLAs, automatic escalation, auditable workflow changes, and a development test clock. Variant D is implemented: officers can be assigned named alternates for leave periods.

## Run locally

### Recommended Docker setup

Requirements: Docker Desktop.

```powershell
docker compose up --build
```

This starts local PostgreSQL, migrations, the initial admin bootstrap, demo-data seeding,
the Express API, the automatic escalation/closure worker, and the frontend. The seed
creates a sample contractor/company, Level 1–3 officers, package `DEMO-01`, and routing
for every grievance category. Seeded demo accounts are refreshed from the demo password
variables whenever the seed runs. PostgreSQL and uploaded files use Docker volumes and
remain available after container restarts.

- Frontend: http://localhost:5173
- Backend API: http://localhost:5000/api
- Backend health: http://localhost:5000/health

The Docker setup intentionally uses local PostgreSQL and local private attachment storage.
It does not require Neon or Cloudinary credentials. Docker overrides `DATABASE_URL`,
`TEST_DATABASE_URL`, `STORAGE_MODE`, and `LOCAL_STORAGE_DIR`.
The local Docker frontend build enables the Test clock tab; the backend still restricts
Test clock API access to authenticated admins in development mode.

The demo accounts are `contractor.demo@example.test` and
`officer.l1@example.test` / `officer.l2@example.test` / `officer.l3@example.test`.
Their default passwords are in the root `.env.example`. These credentials are for local
demo use only; set your own values before exposing a deployment.

For custom bootstrap credentials or a custom JWT secret, copy the root `.env.example`
to `.env` and change its values before startup:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

If the Docker database already has an admin account and you later change the bootstrap
credentials in the root `.env`, apply them to that existing account without resetting
the database:

```powershell
docker compose run --build --rm bootstrap npm run admin:update
```

Start again with:

```powershell
docker compose up
```

Remove the Docker data volumes for a completely fresh local database:

```powershell
docker compose down -v
```

Requirements: Node.js, npm, and PostgreSQL. Create a regular application database and a separate test database whose name ends with `_test`. Do not point integration tests at a production or remote database: the test helper migrates and truncates its configured test database.

Configure `backend/.env` with local values:

```dotenv
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://postgres:your_local_password@localhost:5432/grievance
TEST_DATABASE_URL=postgresql://postgres:your_local_password@localhost:5432/grievance_test
JWT_SECRET=replace_with_a_unique_secret_of_at_least_32_characters
STORAGE_MODE=local
LOCAL_STORAGE_DIR=./uploads
BOOTSTRAP_ADMIN_NAME=Portal Administrator
BOOTSTRAP_ADMIN_EMAIL=admin@example.local
BOOTSTRAP_ADMIN_PASSWORD=replace_with_a_unique_password
WORKER_INTERVAL_MS=60000
```

In the `backend` directory:

```powershell
npm install
npm run prisma:generate
npm run migrate
npm run bootstrap:admin
npm run dev
```

The database client is powered by Prisma ORM. Use `npm run db:push` for local
schema prototyping or `npm run db:migrate` to deploy Prisma migrations.

In a second backend terminal, start the durable background worker:

```powershell
npm run worker
```

In the `frontend` directory, create `.env` containing `VITE_API_URL=http://localhost:5000/api`, then run:

```powershell
npm install
npm run dev
```

Open the Vite URL printed in the terminal. Configure `CORS_ORIGIN` on the backend if the frontend uses a different origin. Local file uploads are private and are served through authenticated API routes; Cloudinary is optional.

## SLA, clock, and leave behavior

- Working days use Asia/Kolkata time, skip Sundays, 2nd/4th Saturdays, and configured holidays. A submission after 18:00 starts its SLA on the next working day.
- Level 1 acknowledgement is due in 2 working days; Level 1 resolution in 7. Levels 2 and 3 each receive 5 working days.
- Awaiting-contractor pauses are tracked; the deadline is moved by the working days paused, and the original deadline remains available for comparison.
- The worker runs without a browser session. Escalations are transactionally claimed and recorded with a uniqueness constraint so concurrent workers/restarts do not duplicate a level transition. After Level 3, an overdue case is marked Breached.
- Configure leave and a same-level active alternate in Admin. Submission or escalation during leave is assigned to that alternate, and case history records the redirect.
- In development, an admin can set/advance the Test clock from Admin. The clock offset is stored in PostgreSQL and audited; use the application worker to process cases that become due.
- Contractors can view grievances for their company only. Internal notes, internal attachments, and audit details are officer/admin-only; register exports follow the requesting user's access scope.

## Tests and checks

From `backend`:

```powershell
npm test
$env:TEST_DATABASE_URL = 'postgresql://postgres:your_local_password@localhost:5432/grievance_test'
npm run test:integration
```

The regular suite skips database integration tests. The integration command requires an explicitly configured local PostgreSQL URL whose database name ends in `_test`; it applies migrations and resets that database. The suite covers company privacy, internal-note/file access, the Friday/holiday and pause panel scenario, escalation idempotency, and dashboard data. To execute the panel workflow manually, use the development Test clock, create the specified holiday/routing, and run the worker after advancing time.

From `frontend`, run `npm run build`.

## Included features

- User, company, package, holiday, routing, and leave/alternate administration.
- Duplicate grievance suggestions, attachments, notifications outbox, audit history, and dashboard metrics.
- PDF acknowledgement, contractor satisfaction rating at closure, and role-scoped Excel register export.
- Private local attachment storage and a separate worker for automatic escalation and closure.


## Configuration and security

Never commit `.env` files or use real credentials in tests. Rotate credentials if they have been shared outside the intended secret store. Use a unique `JWT_SECRET` and database passwords, and set `CORS_ORIGIN` to the frontend origin for your deployment. Cloudinary settings are only needed when using Cloudinary storage.
