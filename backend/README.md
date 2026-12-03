# Grievance Portal - Backend

Stack: Node.js, Express, PostgreSQL, Prisma ORM, Zod, JWT + bcrypt, Cloudinary, Jest + Supertest.

## Setup
1. `npm install`
2. `npm run prisma:generate`
3. Create `.env` with your PostgreSQL and JWT settings. For Cloudinary uploads, also set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`; set `STORAGE_MODE=local` and `LOCAL_STORAGE_DIR` to use private local file storage instead.
4. `npm run migrate` (creates a sample package only if the package table is empty; admins can add real project packages under Admin → Packages)
5. Set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, and a strong `BOOTSTRAP_ADMIN_PASSWORD` (12+ characters) in `.env`, then run `npm run bootstrap:admin` once.
6. `npm run dev` (expect: Postgres connected, Server running)
7. In a separate terminal/process, run `npm run worker` to enable SLA escalation and automatic closure. Set `WORKER_INTERVAL_MS` to change the polling interval; `ENABLE_WORKERS=false` disables the worker process.
8. `npm test`

## Local development
Create `backend/.env` with the local PostgreSQL connection string, a unique `JWT_SECRET`, and `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, and `BOOTSTRAP_ADMIN_PASSWORD`. Set `STORAGE_MODE=local` and `LOCAL_STORAGE_DIR=./uploads` to store private attachments locally.

For temporary Cloudinary troubleshooting, set `CLOUDINARY_DEBUG=true` in the backend environment and restart the server. Disable it after testing; do not share raw debug logs.

The admin Test clock API is available only with `NODE_ENV=development`; changes are stored in the database and added to the audit log.

The bootstrap command creates one initial admin only when no admin exists. It never uses or prints a default password. Sign in with the email and password you configured, add active officers under **Admin → Users**, add/confirm a package under **Admin → Packages**, then assign officers under **Admin → Routing** for each package/category.

Rule: never call `new Date()` outside `src/core/clock.js`.
