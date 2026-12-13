# Why the project zip was 141 MB (and how it is fixed)

Two things made it huge:

1. **You zipped `node_modules`** (160 MB of libraries that `npm install` recreates in a minute).
2. **Your local `master` branch still holds an old commit that had `node_modules`** (and a 64 MB `mongod.exe`) inside it.
   Your real branch `main` and GitHub are clean; only the old local `master` carries it.
   Because of that one branch the hidden `.git` folder is **64 MB**.
   That same old commit also contains `backend/.env`.

## 1. From now on: make the zip with one command
```powershell
npm run pack
```
It creates `..\teamflow-lite.zip` (about 200 KB). It leaves out `node_modules`, `dist`, `.git`, caches, the old `teamflow\teamflow` copy and every `.env` (secrets).
On the other computer: unzip, then `npm install` and `cd backend ; npm install`, then copy `.env.example` to `.env`.
Add `--with-git` only if you also want the history inside the zip (do step 2 first).

## 2. Shrink the `.git` folder from 64 MB to under 1 MB (one time)
Your work is safe on `main`; the old `master` has nothing you still need (its 2 commits are the first import and "remove node_modules").
```powershell
cd "C:\Users\Sumit kumar\OneDrive\Desktop\teamflow"
git status                    # must say "nothing to commit" (commit your work first)
git branch -D master          # delete the old local branch that holds node_modules + .env
git reflog expire --expire=now --all
git gc --prune=now --aggressive
```
Check the size afterwards: the `.git` folder should be well under 1 MB.

## 3. Keys
`backend/.env` (MongoDB password, JWT secret, Gemini key, Cloudinary secret) was inside that old `master` commit.
It is **not** on any GitHub branch, so it was most likely never uploaded. If you ever pushed `master`, or you are unsure, create new keys
(MongoDB user password, `JWT_SECRET`, Gemini key, Cloudinary secret) and put them in Render > Environment.

## 4. Tidy-ups
* Delete the folder `teamflow\teamflow` (an old copy of the project inside itself).
* `conflict.txt` and `conflicthjk.txt` are personal notes; they are now ignored by git and left out of the zip.
