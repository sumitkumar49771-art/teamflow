# TeamFlow

Projects, Kanban tasks, team chat, analytics and no-code automations in one place, with an AI assistant on top.
Built as a full-stack JavaScript app: React on the front, Express + MongoDB + Socket.IO on the back.

> **Live demo:** _add your Render link here_  ·  **Screenshots:** _add 2–3 images to `docs/images/` and link them here_

## Features

- **Projects and tasks**: Kanban board with drag and drop, priorities, due dates, comments and attachments.
- **Roles**: members only see their own projects and tasks; admins get a separate portal (own login, code-protected sign-up, login history, all-chats view).
- **Security & Permissions** (admin): roles, a permissions matrix that matches what the server enforces, a live security checklist, access control and security events.
- **Audit trail** (admin): who did what and when (projects, tasks, roles, passwords, sign-ins, failed logins), with search, filters, paging and CSV export. Kept for one year.
- **Testing & deployment** (admin): live server health, services status, request speed and error rate, and the real test and build results from GitHub Actions (set `GITHUB_REPO`).
- **Team chat**: direct and group chat in real time, photos, files, voice messages, delivered/seen ticks, unread counts.
- **Analytics**: dashboard, trends, performance per member, insights.
- **Project Failure Predictor**: a risk score per project, built from overdue work, workload and progress, plus a **risk history** (weekly, up to 12 months) with risk factors and an insight.
- **Company Brain**: upload PDFs and documents, then ask questions; answers come with clickable sources and a citations panel (file, page, excerpt).
- **Automations**: visual builder (triggers, actions, if/else) with test runs and a run history. See [docs/AUTOMATIONS.md](docs/AUTOMATIONS.md).
- **AI assistant**: Google Gemini for help, plans and team reports; falls back to built-in rule-based answers when no key is set.
- Command palette, notifications, installable (PWA manifest), mobile friendly.

## Tech stack

| Part | Tools |
| --- | --- |
| Frontend | React 18, Vite, Tailwind CSS 4, Redux Toolkit, React Router, Recharts, React Flow, dnd-kit |
| Backend | Node.js 20, Express 4, Mongoose 9 (MongoDB), Socket.IO, Zod |
| Services | Cloudinary (uploads), Gemini (AI), SMTP or Resend (email), all optional |
| Quality | `node:test` + Supertest + in-memory MongoDB (159 tests), ESLint, GitHub Actions CI |
| Deploy | Render (one service: site + API + chat) or Netlify + Render |

## Quick start

You need Node.js 20+ and a MongoDB (local, or a free Atlas cluster).

```bash
git clone https://github.com/sumitkumar49771-art/teamflow.git
cd teamflow

# backend
cd backend
npm install
cp .env.example .env      # Windows: copy .env.example .env  -> then fill in the values
npm run dev               # http://localhost:5000

# frontend (new terminal, project root)
npm install
npm run dev               # http://localhost:5173
```

Create a member account on the sign-up page. **Admins are not created from the website.** Make the first admin from the `backend` folder:

```bash
npm run create-admin -- "Your Name" you@company.com   # asks for the password (hidden)
```

To use your live database, put its `MONGO_URI` in `backend/.env` first (or set it in the shell). Later admins: an admin opens **Users** and changes a member's role. Admins can switch on two-factor sign-in (authenticator app + recovery codes) in **Settings**.

## Environment variables (`backend/.env`)

| Name | Needed | What it is |
| --- | --- | --- |
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Long random string that signs login tokens |
| `CLIENT_URL` | yes | Allowed website address(es), comma separated |
| `PORT` | no | Default 5000 |
| `GEMINI_API_KEY`, `AI_MODEL` | no | AI assistant (without a key it uses rule-based answers) |
| `GITHUB_REPO` | no | `owner/name` of your public repository, for test and build results on the admin Testing & deployment page |
| `CLOUDINARY_*` | no | File uploads (without them uploads are off) |
| `SMTP_*` or `RESEND_API_KEY`, `MAIL_FROM` | no | Email blocks in automations |
| `SIGNUP_LIMIT`, `TRUST_PROXY`, `ALLOW_PRIVATE_HTTP` | no | Tuning; see `.env.example` |

**Never commit `.env`.** It is git-ignored; share `.env.example` instead.

## Scripts

| Where | Command | What |
| --- | --- | --- |
| root | `npm run dev` / `build` / `preview` | Vite dev server, production build, preview |
| root | `npm run lint` | ESLint over frontend and backend |
| backend | `npm test` | Whole test suite (downloads a test MongoDB on first run) |
| backend | `npm start` | Run the server (serves `dist/` too if it was built) |

## Project layout

```
src/            React app (pages/, store.js, api.js, socket.js)
backend/
  routes/       URL -> controller wiring, validation, rate limits
  controllers/  request handlers
  services/     chat, AI, automation engine, scheduler, email, uploads
  models/       Mongoose schemas
  middleware/   auth, validation, errors
  utils/        risk, performance, graph, rate limiter, safe HTTP
  tests/        API, security, visibility, engine, regression tests
docs/           automation guide, history notes
```

## Security

- Passwords hashed with bcrypt. The login lives in an **httpOnly, SameSite=Lax, Secure cookie**, so page scripts cannot read it; changes made with the cookie also need our own request header (cross-site request protection), and the chat socket checks the page origin.
- Login tokens carry a version, so a password change signs out other devices.
- Brute-force locks on login (per address + email) and admin portal; limits on sign-up, file uploads and AI calls.
- Input validated with Zod; uploads limited by size and type; automation HTTP calls blocked from private networks (SSRF guard).
- Helmet with a Content-Security-Policy (own scripts only), CORS limited to `CLIENT_URL`.
- `NODE_ENV=production` hides internal error text.

## Deploy

- **Render (recommended):** `render.yaml` defines one service for site + API + chat. Fill the secret variables in the Render dashboard.
- **Netlify + Render:** set `VITE_API_URL=https://<service>.onrender.com/api` in Netlify and add the Netlify address to `CLIENT_URL` on Render. See `netlify.toml`.
- Turn on Render's *Auto-Deploy: After CI Checks Pass* so a failing push never goes live.

If something breaks, see [RECOVERY.md](RECOVERY.md).

## License

[MIT](LICENSE)
