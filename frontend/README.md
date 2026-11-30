# Grievance Portal – Frontend
React 18 + Vite + Tailwind CSS v4 + React Router. Deploy on Vercel (`vercel.json` handles SPA routing).

## Run
```
npm install
cp .env.example .env     # set VITE_API_URL to your Render backend, e.g. https://xxx.onrender.com/api
npm run dev
```
Vercel: set env `VITE_API_URL`; build `npm run build`, output `dist`.

## API contract the UI expects (JWT in `Authorization: Bearer`)
Your backend routes are still TODO stubs, so implement these. Responses may be raw or wrapped in `{data: ...}`.
Errors: `{ error: { message } }` or `{ message }`.

| Method | Path | Notes |
|---|---|---|
| POST | /auth/login | `{email,password}` → `{token,user:{id,name,role,level}}` |
| GET | /auth/me | current user |
| GET | /grievances?status= | contractor: own company only; officer: assigned/relevant |
| POST | /grievances | `{package_id,category,subject,description,amount_involved,related_ref,duplicate_of}` |
| GET | /grievances/duplicates?package_id&category&subject | 30-day similar (pg_trgm) |
| GET | /grievances/:id | `{grievance, messages, history, attachments, notes?}` — **`notes` and internal attachments only for officers/admin** |
| POST | /grievances/:id/acknowledge · request-info `{message}` · reply `{message}` · resolve `{reply}` · accept `{rating,comment}` · reopen `{reason}` · notes `{body}` | |
| POST | /grievances/:id/attachments | multipart, field `files` |
| GET | /packages · /users?role=officer · /dashboard · /notifications · /audit?limit= | |
| POST | /notifications/:id/read | |
| GET/POST/DELETE | /holidays, /holidays/:id | `{holiday_date,name}` |
| GET/PUT | /routing | GET `?package_id&category` → rules; PUT `{package_id,category,level,officer_id}` |
| GET/POST | /test-clock | GET → `{now,offset_ms}`; POST `{advance_ms}` \| `{set_to}` \| `{offset_ms:0}` |
| /dashboard | | `{open_by_level:[{level,count}], open_by_category:[{category,count}], ageing:[{bucket,count}], breach_rate:[{officer,level,total,breached,rate}], avg_resolution_days, breached_count}` |

Detail extras the UI displays when present: `company_name`, `current_officer_name`, message `sender_name`, history `actor_name / from_officer_name / to_officer_name`, note `author_name`.

## Not included yet
Admin user/package CRUD screens, leave management (Variant D), PDF acknowledgement letter, Excel export.

## Additional endpoints (v2)
| Method | Path | Notes |
|---|---|---|
| GET | /grievances/export | Excel (.xlsx) register, role-scoped (never include internal notes) |
| GET | /grievances/:id/acknowledgement | PDF acknowledgement letter with grievance number |
| POST | /grievances/:id/attachments | multipart `files` + `internal` ("true"/"false"); internal only for officers |
| GET/POST/PATCH | /users, /users/:id | create `{name,email,password,role,level,company_id}`; PATCH `{is_active}` |
| GET | /companies | for contractor user creation |
| POST | /packages | `{code,name}` |
| GET/POST/DELETE | /leaves, /leaves/:id | `{user_id,alternate_id,start_date,end_date}`; GET returns `user_name`, `alternate_name` |

Now included: Users, Packages and Leave admin tabs, Excel export, PDF letter button, attachments, satisfaction rating display, unread notification badge, Home page.

| POST | /auth/register | contractor self-signup `{name,company_name,email,password}` → `{token,user}`; backend finds or creates the company and forces role=contractor |
