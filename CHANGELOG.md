# Changelog

## Risk Predictor: recommendations and early warning

* New **AI Risk Recommendations** card on the Risk Predictor page. Every item comes from real task data and shows why: tasks with a critical deadline (overdue or due in 3 days), overloaded teammates (4+ open tasks and 1.5x the team average) with unstarted tasks suggested for the least busy teammate, and overdue tasks that other tasks are waiting for. A section appears only when its condition is found.
* New **Affected Tasks** card: open tasks that add to the risk, with the reason (Overdue, Due soon, Waits for an overdue task, No owner, High priority).
* **Top Risk Factors** details are open by default and show how the score is made up.
* **Early warning**: the scheduler now also alerts the project manager (owner) and admins when the saved score rose 15 points or more in a week (only when a saved score from a week ago exists). A member can also send one by hand with the new `POST /projects/:id/risk/warn` (once a day per project).
* New **Risk History** table: every saved prediction of the period (date, risk, change since the previous record, on-time chance, delay, biggest factor), newest first. Days with no saved record are not listed, and a no-data day shows no delay.
* The risk response has new `recs` and `warning` fields. New code: `backend/utils/riskAdvice.js`.

## Workflow Automation screen

* New **Workflow Automation** screen: banner, My Automations, Templates, Execution History, Settings, a simple Workflow Builder (trigger, conditions, actions) and per-rule details (who made it, status, last run).
* The block canvas (drag and drop, if/else, loops, waits, webhooks) is unchanged and opens from the menu as the **Advanced editor**.
* New triggers: Task moved to Review, Deadline near (N days before due), All tasks done, New project.
* New blocks: Assign task, Change task status, Update project status. People can be the **Project lead** or the **Task assignee**.
* **Preview** (no side effects, works before saving) and **Test run** buttons in the simple builder; **Wait (delay)** is now a simple-builder action. New `POST /projects/:id/workflows/preview`.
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
