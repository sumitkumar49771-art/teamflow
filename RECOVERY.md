# If something breaks

**Golden rule:** the code lives on GitHub. Your computer can be wiped and nothing is lost except the `.env` files (never in git).

## Save a good version first (there is no tag yet)
```powershell
git tag v1.0-stable          # name the current commit as a safe version
git push origin v1.0-stable  # keep a copy on GitHub
```
Do this each time everything works (tests green, site checked), with a new name such as `v1.1-stable`.

## Go back to the last known good version
```powershell
git tag                      # list the saved versions, e.g. v1.0-stable
git checkout v1.0-stable     # look at that version (read-only)
git switch main              # come back
```
To make main exactly equal to a good version again: `git revert <bad-commit>` (safe, keeps history).

## Run it on a new computer
```powershell
git clone https://github.com/sumitkumar49771-art/teamflow.git
cd teamflow ; npm install
cd backend ; npm install
copy .env.example .env       # then fill in the values (names below)
npm run dev                  # backend, port 5000
# new terminal, project root:
npm run dev                  # frontend, http://localhost:5173
```

## backend/.env keys (names only - the values live in Render > Environment and in your password manager)
`PORT`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES`, `CLIENT_URL`, `ADMIN_CODE`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `GEMINI_API_KEY`, `AI_MODEL`, `NODE_ENV` (set to `production` on Render)

## Checks that protect the project
- `cd backend ; npm test` runs the automated tests (the number grows as features are added). `npm run build` (root) checks the frontend builds.
- GitHub Actions runs both on every push (see `.github/workflows/ci.yml`).

## Never
- Never commit `.env`. Never paste keys or the MongoDB password into chats or screenshots.
- Never run `Remove-Item -Recurse -Force` without first printing the folder with `Get-Location`.
