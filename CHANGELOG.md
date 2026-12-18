# Changelog

## Workflow Automation screen

* New **Workflow Automation** screen: banner, My Automations, Templates, Execution History, Settings, a simple Workflow Builder (trigger, conditions, actions) and per-rule details (who made it, status, last run).
* The block canvas (drag and drop, if/else, loops, waits, webhooks) is unchanged and opens from the menu as the **Advanced editor**.
* New triggers: Task moved to Review, Deadline near (N days before due), All tasks done, New project.
* New blocks: Assign task, Change task status, Update project status. People can be the **Project lead** or the **Task assignee**.
<<<<<<< HEAD
=======
* **Preview** (no side effects, works before saving) and **Test run** buttons in the simple builder; **Wait (delay)** is now a simple-builder action. New `POST /projects/:id/workflows/preview`.
>>>>>>> a348609 (Add preview, builder test run and wait action)
* New `GET /projects/:id/workflow-runs` (history of the whole project). Automations remember who created them.

## Unreleased
- Admin: **Security & Permissions** page (roles, permissions matrix, live security checklist, access control, security logs).
- Admin: **Audit trail** (who did what, search, filters, paging, CSV export). Failed logins and lock-outs are recorded too.
- Admin: **Testing & deployment** page (health, services, live request metrics, real GitHub Actions results).
- Predictor: **risk history** (weekly, up to 12 months), risk factors and insight.
- Company Brain: clickable sources and a **Citations** panel.
- Login moved from localStorage to an httpOnly cookie (Secure in production, SameSite=Lax), with a request-header check against cross-site requests and an origin check on the chat socket. People already signed in are moved over automatically. `Authorization: Bearer` still works for scripts and tests.
- Sign-out now clears the cookie on the server (`POST /api/auth/logout`).
- MIT license added.
- Content-Security-Policy on the API/site and in `netlify.toml`; extra security headers.
- Rate limits on AI endpoints (per user) and on login (per network).
- ESLint added and run in CI; `.editorconfig` and `.prettierrc` added.
- README added; one `.gitignore` for the whole repo; old Phase 1 notes moved to `docs/history/`.
- Build on Render now uses `npm ci` for repeatable installs.

## 1.0.0
- Projects, Kanban tasks, chat (files, voice, ticks), admin portal, analytics.
- Company Brain, Project Failure Predictor, automation builder, AI assistant.
- Security limits, outage handling, faster lists, service tests, CI.
