# Campus FixIt

Campus FixIt is a Progressive Web App for reporting faults on the UWS Paisley campus: broken lights, loose paving slabs, overflowing bins, doors that do not open. A report records:
- a photo;
- the GPS position;
- the compass direction and tilt of the camera;
- a category.

Reports are stored on the phone first (IndexedDB), so it works with no signal, and sync to Supabase when the connection returns. Estates staff work through a queue of open reports, take them on, and close them with an "after" photo. The reporter follows each step: who handles it, the status history, and a before/after slider.

Built for UWS COMP10013 Dynamic Web Technologies (CW01).

[![Campus FixIt: 20-second promo (click to play)](.github/readme/promo.jpg)](.github/readme/promo.mp4)

20-second promo: click the picture to play it. Made from the app's own screens and fictional demo data. Map data © OpenStreetMap contributors; demo photos: Wikimedia Commons contributors (CC0 / CC BY / CC BY-SA); music: Sascha Ende, ende.app (CC BY 4.0).

| Map | Report detail | Estates queue |
|---|---|---|
| ![Map](.github/readme/map.png) | ![Detail](.github/readme/detail.png) | ![Queue](.github/readme/queue.png) |

Screenshots taken in demo mode (`npm run demo`) with fake backend data; same UI code as production. Demo photos: Wikimedia Commons, see [tools/demo/photos/README.md](tools/demo/photos/README.md) for authors and licences.

- **Live app:** https://campus-fixit-pink.vercel.app
- **Demo accounts** (for the marker):

  | Role | Email | Password |
  |---|---|---|
  | Reporter | `…` <!-- fill in --> | `…` |
  | Estates | `…` <!-- fill in --> | `…` |

## Features by role

**Everyone (signed in with an allowed UWS account)**
- An evidence camera with a live HUD: compass heading, tilt, GPS accuracy and time. Or upload a photo and set the location on the map.
- Photos are compressed on the device and stored as Blobs.
- A map of reports with category pins and a view cone showing where the camera pointed. Resolved reports are hidden until "Show resolved" is on.
- A list with search and filters, and a report detail screen with photos, metadata, the status history and the before/after slider.
- A warning before reporting a possible duplicate within 25 m.
- Works offline: anything created or changed shows "Waiting to sync" and is sent automatically, then shows "Sent".
- Backup export and import of all data (JSON).
- Installable. When a new version is available, the app offers "New version available — Reload".

**Reporter**
- "My reports" filter on the map and the list; your own pins are ringed.
- Edit or delete your report while it is New. After that it shows "Locked — Estates is handling this report", plus who handles it.

**Estates**
- A **Queue** tab with a count of open reports: oldest first, or "Nearest first". Filters by category and status.
- On each report:
  - **Take on**;
  - **Resolve** (an "after" photo is required);
  - **Mark as duplicate** (a list of reports within 50 m, with distances);
  - **Reopen** (a note is required);
  - **Forward to contractor** (Web Share, or an email / SMS link).
- Settings: the contractor for each category, from the phone's contacts where supported.

The interface hides what a role cannot do, but the **database decides**: row-level security and triggers in Postgres check every request (see Security).

## Tech stack

| Part | Why |
|---|---|
| React 19 + Vite | Taught in the module; fast dev server and build. |
| React Router 7 | Real URLs and deep links (`/reports/12`). |
| Dexie + `useLiveQuery` (IndexedDB) | One local database for reports and photo Blobs; screens update by themselves when data changes. |
| Supabase (Postgres, Auth, Storage) | Accounts, sync between devices, private photo storage; RLS keeps each role to its own rights. |
| vite-plugin-pwa (Workbox) | Generates the manifest and the service worker; precaches the app and caches map tiles. |
| react-leaflet + OpenStreetMap | Free map with attribution; no API key. |
| `getUserMedia`, Geolocation, DeviceOrientation, Contact Picker, Web Share | The device APIs behind the evidence and the "forward" flow, each with a fallback. |
| Vitest + React Testing Library + fake-indexeddb | Tests run against the real Dexie code and a fake server. |
| ESLint | Same rules locally and in CI. |
| Vercel + GitHub Actions | HTTPS hosting (needed for camera and sensors) and the Week 8 deployment agent. |

## Setup

Requirements: Node 22 and a free Supabase project.

1. **Clone the repository and install:**
   ```bash
   git clone https://github.com/PapinVlad/campus-fixit.git
   cd campus-fixit
   npm install
   ```

2. **Create `.env`** in the project root. It is ignored by Git; never commit it:
   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
   ```
   Both come from Supabase → Project Settings → API. Use the **anon / publishable** key only. Never use the `service_role` key in the client: it bypasses every security rule.

3. **Run the SQL migrations in order.** In Supabase → SQL Editor, paste each file whole and run it before the next:
   - `supabase/migrations/0001_access_and_profiles.sql`: allow lists, profiles, role helpers, sign-up trigger and hook function;
   - `0002_reports.sql`: reports and the update guard;
   - `0003_photos_and_storage.sql`: photos and the private bucket `report-photos`;
   - `0004_report_events.sql`: the status history;
   - `0005_sync.sql`: sync cursors and deletions;
   - `0006_workflow.sql`: the resolve and reopen rules.

   Never edit a file you have already run; changes go into a new `0007_…`.

4. **Dashboard settings:**
   - Authentication → Hooks → **Before User Created** → Postgres → `public.hook_before_user_created`;
   - Email provider with **Confirm email** on;
   - URL Configuration: the Vercel URL, `http://localhost:5173` and `http://localhost:4173`.

5. **Create the accounts and the Estates role.** New accounts are always reporters.
   - Allow the addresses that are not UWS ones:
     ```sql
     insert into public.allowed_emails (email, note) values ('you@example.com', 'demo');
     ```
   - Create the users in Authentication → Users with **Auto Confirm User**.
   - Give one of them the Estates role:
     ```sql
     update public.profiles set role = 'estates' where email = 'estates.account@uws.ac.uk';
     ```

6. **Optional demo data:** replace the two emails at the top of `supabase/seed/demo_reports.sql`, then run it. It creates 7 reports around the campus.

7. **Run the app:**
   ```bash
   npm run dev            # http://localhost:5173
   npm run build && npm run preview   # production build with the service worker, http://localhost:4173
   ```
   The service worker exists only in the production build.

### Testing on a phone (HTTPS needed)

The camera, location and compass only work on HTTPS or `localhost`. Use one of these:
- **A Vercel preview:** push a branch other than `main`, and Vercel builds a preview URL. Open it on the phone.
- **USB + Chrome port forwarding:** connect an Android phone with USB debugging on. On the computer, open `chrome://inspect` → **Port forwarding** → `5173` → `localhost:5173`. On the phone, open `http://localhost:5173`.

## Permissions

Each permission is asked for only when you tap the feature that needs it, after a short explanation.

| Permission | Used for | If denied or unavailable |
|---|---|---|
| Camera | The evidence photo with the live HUD | "Upload a photo instead" (file picker). A blocked permission shows the steps to allow it again. |
| Location | Where the fault is; "Nearest first"; centring the map | The report is saved without a position; "Add my location" later, or "Set on map". |
| Motion & orientation (compass, tilt) | The camera direction and the view cone on the map | Heading and tilt are saved as empty; no view cone is drawn. On iOS, Safari asks for this permission on the tap. |
| Contacts (Contact Picker) | Picking the contractor for a category (Estates) | Name, email and phone are typed by hand. |
| Persistent storage | Asking the browser not to clear the offline data | Settings shows "Not protected"; the app still works. |

## Deployment and the CI agent

`agent.js` is the Week 8 deployment agent, adapted from Create React App (`build/`) to Vite (`dist/`). On every push to `main`, `.github/workflows/deploy-agent.yml` runs it on Node 22. The agent follows **observe → decide → act**:

- **Tools.** Each returns `{ ok, reason }`:
  - `runTests`, `lintCode`, `buildApp`;
  - `checkPWA`: `dist/manifest.webmanifest` and `dist/sw.js` exist;
  - `deploy`: `vercel deploy --prod`, then `vercel promote`;
  - `checkHealth`: HTTP 200 on `/` and on `/reports`;
  - `rollback`: `vercel rollback`;
  - `notify`: logs every decision with its reason.
- **Decision.** `decide(state)` picks the next tool and gives the reason. Any failed check means **no deploy**.
- **Guardrail.** `MAX_ROLLBACKS = 1`. If the site is unhealthy, the agent rolls back once. If it is still unhealthy, it stops and prints `ESCALATE: … a human must look at it`.
- **Supabase settings.** Vercel builds the app with the Supabase variables from its own project settings. The CI build only runs the checks.

The video demo script, including a deliberately broken deploy, is in `docs/devops-demo.md`.

**One-time setup:**
1. Vercel → Account Settings → **Tokens** → create a token.
2. Locally, run `npx vercel link` and pick the project. `.vercel/project.json` now contains `orgId` and `projectId`; the folder is git-ignored.
3. GitHub → Settings → Secrets and variables → Actions:
   - **secrets:** `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`;
   - **variable:** `PRODUCTION_URL` (`https://campus-fixit-pink.vercel.app`).
4. Vercel → Project → Settings → Environment Variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for Production and Preview.
5. Vercel's own Git deployment of `main` is switched off in `vercel.json` (`git.deploymentEnabled.main: false`), so a push is deployed once, by the agent. Previews for other branches still work.

## Security

- The anon key is public by design. **Row-level security** decides what each signed-in user may read and change.
- A trigger (`guard_report_update`) stops reporters from changing a status and stops Estates from editing a reporter's text.
- The status history (`report_events`) is written only by a database trigger, so nobody can fake it.
- Only allowed email domains or addresses can sign up (Before User Created hook).
- Private photos sit in a private Storage bucket. The service worker never caches Supabase data, sign-in or photo downloads.

## Project structure

```
agent.js, agent.test.js       deployment agent (Week 8) + its tests
.github/workflows/            deploy-agent.yml
public/                       logo + generated PWA icons
src/
  app/                        App (routes, lazy screens), layout, bottom navigation, app-level tests
  features/                   reports, queue, camera, map, settings, auth (one folder per feature)
  components/                 shared UI (BottomSheet, OfflineBanner, UpdatePrompt, ConfirmDialog …)
  hooks/                      useAuth, useRole, useSync, useGeolocation, useOrientation, useCamera …
  db/                         Dexie schema + repositories (every write also queues its sync entry)
  sync/                       outbox, push, pull, sync engine, api.js (the only Supabase data calls)
  lib/                        pure helpers (compass, view cone, permissions, service-worker caching rules …)
  styles/                     design tokens, global CSS, shared controls
  test/                       Vitest setup, fake Supabase client, in-memory sync server
supabase/
  migrations/                 0001–0006 (run in order)
  seed/                       demo_reports.sql
  tests/                      rls_checklist.sql
vercel.json                   SPA rewrite, cache headers, no Git deploy of main
```

## Tests

```bash
npm test          # Vitest, single run
npm run lint
```

There are about 470 tests. They cover:
- the Dexie repositories;
- the outbox, push, pull and conflict rules against an in-memory server;
- device hooks with fake sensors, camera and location;
- full flows through the UI: create, edit, offline, resolve, roles, queue;
- service-worker caching rules;
- every decision branch of the deployment agent.

## Known limitations (PWA vs native app)

- **No background sync.** Reports are sent while the app is open (at start, when the connection returns, every 60 s). A native app or Chrome's Background Sync API could send them with the app closed.
- **Contact Picker and the north-referenced compass** (`deviceorientationabsolute`) exist only in Chromium on Android. Elsewhere, contacts are typed by hand and the heading may not be north-referenced, so the view cone is not drawn.
- **Contact Picker on a Samsung phone:** Chrome opens its contact picker but returns no contact (an empty list after about 0.6 s, with no error), both in the installed app and in a normal Chrome tab. The app asks the browser correctly; the cause is in Chrome on that phone. The recipient form shows a message and the details are typed by hand.
- **iOS Safari:** motion sensors need a permission tap, and the camera and storage are more limited. The app runs there but was tested mainly on Android Chrome.
- **Offline map:** only tiles already viewed are cached (OpenStreetMap forbids bulk downloads). On an unseen area offline, the app switches to the list.
- **No push notifications.** A reporter sees status changes the next time the app syncs.
- **Storage:** the browser may clear offline data when the device is short of space unless persistent storage is granted (Settings shows this).
