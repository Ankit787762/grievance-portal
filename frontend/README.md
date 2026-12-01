# Grievance Portal frontend

React, Vite, Tailwind CSS, and React Router client for the Contractor Grievance Redressal Portal. The backend API, roles, local setup, and test instructions are documented in the repository [README](../README.md).

## Local development

1. Start the backend API and worker as described in the root README.
2. Create `frontend/.env` with:

   ```dotenv
   VITE_API_URL=http://localhost:5000/api
   ```

3. Install dependencies and start Vite:

   ```powershell
   npm install
   npm run dev
   ```

Set the backend `CORS_ORIGIN` to the frontend origin if it differs from the local Vite origin. For a production bundle, run `npm run build`; the output is written to `dist`.

The UI includes contractor grievance submission and tracking, officer case actions and private notes, role-scoped register export, dashboard metrics, notifications, and admin pages for users, packages, routing, holidays, leave alternates, and the development test clock.
