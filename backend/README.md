# Grievance Portal - Backend

Stack: Node.js, Express, PostgreSQL (Neon), Redis (Redis Cloud) + BullMQ, Zod, JWT + bcrypt, Cloudinary, Jest + Supertest.

## Setup
1. `npm install`
2. Create `.env` with your Neon, Redis Cloud, JWT and Cloudinary settings.
3. `npm run migrate` (creates a sample package only if the package table is empty; admins can add real project packages under Admin → Packages)
4. Set `BOOTSTRAP_ADMIN_NAME`, `BOOTSTRAP_ADMIN_EMAIL`, and a strong `BOOTSTRAP_ADMIN_PASSWORD` (12+ characters) in `.env`, then run `npm run bootstrap:admin` once.
5. `npm run dev` (expect: Postgres connected, Redis connected, Server running)
6. `npm test`

The bootstrap command creates one initial admin only when no admin exists. It never uses or prints a default password. Sign in with the email and password you configured, add active officers under **Admin → Users**, add/confirm a package under **Admin → Packages**, then assign officers under **Admin → Routing** for each package/category.

Rule: never call `new Date()` outside `src/core/clock.js`.
