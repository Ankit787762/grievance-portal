# Grievance Portal - Backend

Stack: Node.js, Express, PostgreSQL (Neon), Redis (Redis Cloud) + BullMQ, Zod, JWT + bcrypt, Cloudinary, Jest + Supertest.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and fill in your Neon, Redis Cloud and Cloudinary values.
3. `npm run migrate`
4. `npm run dev` (expect: Postgres connected, Redis connected, Server running)
5. `npm test`

Rule: never call `new Date()` outside `src/core/clock.js`.
