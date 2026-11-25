# DevOps demo for the video: the deployment agent

The agent is `agent.js`, run by `.github/workflows/deploy-agent.yml`. It runs:
- on every push to `main`;
- by hand from **Actions → Deploy agent → Run workflow**.

What it does, in order:
1. tests → lint → build → PWA files;
2. deploy and promote;
3. health check of `/` and `/reports` on `PRODUCTION_URL`;
4. if the site is unhealthy, **one** rollback, then a second health check;
5. if it is still unhealthy, **ESCALATE** to a human.

Each line in the log starts with `[agent …]`, and each decision states its reason. The same lines appear on the run's **Summary** page.

**Before recording:**
- the secrets and the variable are set (README → Deployment);
- one good deploy is live, so a rollback has something to go back to.

Keep two tabs open: GitHub **Actions** and Vercel **Deployments**. Also keep the live site open at `/reports`.

## A. Happy path (about 1 min)
1. Make a small visible change, e.g. a word on the sign-in screen. Commit and push to `main`.
2. Actions shows the run. Open the **Run the agent** step and point at the log:
   - `DECIDE runTests: Next check: tests` → `OK runTests: All tests passed`;
   - the same for lint, build and PWA;
   - `DECIDE deploy: All checks passed` → `OK deploy: Deployed and promoted https://…vercel.app`;
   - `OK checkHealth: / and /reports answer 200` → `DECIDE done: The new version is live and healthy`.
3. Show the change on the live site. Then show the **"New version available — Reload"** bar in an open, installed copy of the app; it may take up to an hour, or reopen the app.

## B. A broken commit never reaches users (about 1 min)
1. Break a test on purpose. For example, in `src/lib/formatTime.test.js` change an expected value.
2. Push. In the log:
   - `FAIL runTests: Tests failed`;
   - `DECIDE stop: Tests failed — not deploying`;
   - the job is red, and Vercel Deployments shows **no new deployment**.
3. Revert the change: `git revert HEAD`, then push.

## C. Green build, broken site → automatic rollback (about 2 min)
Tests and build pass, but the live site is broken. This is the real-world case.

1. In `vercel.json`, delete the `"rewrites"` line, which sends every path to `index.html`. `/` still works, but a deep link like `/reports` now gives **404**.
2. Push. In the log:
   - every check is OK, then `OK deploy`;
   - `FAIL checkHealth: /reports answered 404 after 3 tries`;
   - `DECIDE rollback: Production is unhealthy (rollback 1 of 1)` → `OK rollback: Production is back on the previous deployment`;
   - `OK checkHealth: / and /reports answer 200`;
   - `DECIDE stop: Production is healthy again on the previous version; the new commit needs a fix`. The job is red on purpose: someone must fix the commit.
3. Vercel Deployments: the previous deployment is **Current** again. Refresh `/reports` on the live site, and it works.
4. Restore the rewrite: revert the commit and push. The agent promotes the fixed deployment itself, because `deploy` always runs `vercel promote`, which also undoes the rollback state.

## D. Guardrail: MAX_ROLLBACKS = 1 → escalate (about 1 min)
1. Actions → **Deploy agent** → **Run workflow** → tick **simulate_unhealthy** → Run.
2. In the log:
   - `FAIL checkHealth: SIMULATED failure (DEMO_FORCE_UNHEALTHY=1) for the demo`;
   - `DECIDE rollback …` → `OK rollback`;
   - `FAIL checkHealth: SIMULATED failure …`;
   - `DECIDE escalate: Still unhealthy after 1 rollback(s) — guardrail reached`;
   - `ESCALATE: … No more automatic actions — a human must look at it (Vercel → Deployments).`
3. What to say: "If the previous version is also unhealthy, more rollbacks would hop between bad versions. The agent makes one attempt, then stops and hands over to a human."
4. Clean up: the site was really rolled back one version. Run the workflow again **without** the tick, or run `npx vercel promote <the newest good deployment URL>`.

The failure in D is simulated; say so in the video. It is the only fake part, and it can only be switched on from the manual run, never from a push.

## If something goes wrong while recording
- `VERCEL_TOKEN is not set`: the secret is missing or has a different name.
- `PRODUCTION_URL is not set`: add the **variable** (not a secret) under Settings → Secrets and variables → Actions → Variables.
- `vercel rollback failed` on the first ever deploy: there is no previous production deployment to go back to. The agent escalates, which is correct.
- Two deployments per push: Vercel's own Git deploy is still on. `vercel.json` turns it off for `main`; check that the change is pushed.
