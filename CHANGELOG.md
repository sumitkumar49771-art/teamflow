# Changelog

## Unreleased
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
