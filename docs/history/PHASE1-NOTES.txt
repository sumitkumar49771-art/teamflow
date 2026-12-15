TEAMFLOW - PHASE 1 (safety net + bug fixes)
============================================
How to apply (2 minutes):
1. Close the dev servers. Make a backup copy of your project folder first.
2. Copy every file from this zip into your project folder, keeping the same folder names. Say YES to overwrite.
3. Backend:   cd backend ; npm test        (expect all tests to pass; 3 are new)
4. Frontend:  npm run build               (from the project root)
5. Git:       git status                  (should now list only the files in this zip, not 91 files)
6. Commit and push when happy:  git add . ; git commit -m "Phase 1: safety net and fixes" ; git push

What changed
- .gitattributes (new)      : stops Windows/Linux line-ending noise, so Git no longer shows ~91 untouched files as modified.
- brainController.js        : small PDFs no longer fail to upload with "Could not read this file".
- workflowController.js     : removes a deprecated Mongoose option that printed a warning on every automation save.
- ErrorBoundary.jsx (new) + main.jsx + Layout.jsx + AdminLayout.jsx : a crashing screen shows a clear message instead of a blank white page; the menu keeps working.
- render.yaml               : NODE_ENV=production (hides internal error text from users) and the Cloudinary key names.
- netlify.toml, RECOVERY.md : comments and instructions now match reality.
- tests/pdf.test.js, tests/deprecations.test.js, tests/fixtures/policy.pdf (new): regression tests for the two fixes.

On Render: after deploying, open Environment and confirm NODE_ENV = production.
Nothing here changes your database or removes any feature.
