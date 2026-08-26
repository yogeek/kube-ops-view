# Handoff

Last updated: 2026-08-26

Current state of the project and what is open. Start here, then read `AGENTS.md` for
the invariants you must respect when changing code.

## Where things stand

`main` is the only branch, tracking `origin/main` on
`github.com/yogeek/kube-ops-view`. Local and remote are in sync. CI is green.

| Check | Status |
|---|---|
| `npm run build` | clean |
| `npm run lint` | 0 errors (2 warnings, both "vendor file ignored") |
| `poetry run pytest -q` | 21 passed |
| GitHub Actions | 4/4 jobs green |
| Docker image | builds, serves `/health` and `/` |

## What happened in this session

Roughly four blocks of work, in order.

### 1. Review of the v2 HTML-chrome migration → `57bff2a`

v2 had moved the UI chrome from PIXI to HTML/CSS. A full review (static reading plus
driving the app in a browser) found 21 issues, all fixed in one commit.

The root cause of most of them: **the DOM layer was added on top of code that still
assumed the whole page was the canvas.** Window-level input handlers stole events from
the new controls, and colours existed in two unsynchronised palettes.

Highlights, all reproduced in a browser before and after:

- `Tab` was hijacked, so focus only ever reached 2 of 11 controls; `Space` on a focused
  button was swallowed into the filter string instead of activating it.
- The URL hash was re-encoded on every load, so a filter containing a space corrupted
  progressively (`a b` → `a%20b` → `a%2520b`).
- Pod tooltips showed `Age NaNd NaNh NaNm` and `Start Time undefined`.
- QoS class reported `Guaranteed` whenever requests and limits merely *existed*,
  rather than being equal — a factually wrong claim about eviction risk.
- Nodes with null `status.capacity` threw out of `Cluster.draw()` and blanked the canvas.
- Each node displayed **two contradicting** pod counters.
- Detached PIXI objects were never destroyed (~5 GPU textures leaked per node per update).
- The canvas was hardcoded black and ignored the theme.
- The top bar overflowed behind a deliberately hidden scrollbar; the help button was
  unreachable at ≤1280px.

### 2. Performance → same commit

The app re-rendered the entire scene **60×/second forever**, whether or not anything
changed. Measured and confirmed pre-existing (present in `main` and v2 alike, not a
regression from the fixes above).

- Rendering is now **on demand**, capped at 30fps, with a 500 ms idle backstop.
- `resolution` follows `devicePixelRatio` instead of a hardcoded `2` — a 4× reduction
  in rendered pixels on a 1× display (5.86 → 1.22 Mpx measured).
- `mock.py` generated 53% Pending/Failed pods, each running a per-frame animation;
  now a realistic 17%.

**Not yet confirmed by a human on real hardware.** Browser automation could not give a
trustworthy CPU number because Chrome throttles an unfocused CDP tab to ~6fps.

### 3. Multi-criteria filtering → `4fc2087`, `e2a8075`, `ee492fe`, `3483d45`

Filters accepted exactly one criterion, and the tooltip's ⊕ button *replaced* the whole
filter. Now: comma-separated terms combined with AND (`app=api,env=prod`,
kubectl-style), for both pods and nodes, and ⊕ toggles a term and shows its state (⊖
when active).

- Design: `docs/superpowers/specs/2026-08-26-multi-criteria-filtering-design.md`
- Plan: `docs/superpowers/plans/2026-08-26-multi-criteria-filtering.md`
- New module `app/src/filterquery.js` is the single definition of what a filter string
  means; five duplicated matcher methods were deleted from `app.js`.

One deliberate behaviour change: pod name matching became **case-insensitive**, to
match node name matching.

### 4. Build and CI → `ebc0e13`, `e6f0424`, `2d27e09`

- The Makefile built with `node:14`, which **cannot run the build at all** — it rejects
  `--openssl-legacy-provider`. Now `node:24-slim`, with the resulting floor declared in
  `package.json` `engines`.
- There was **no working CI**: `.travis.yml` pinned Node 7.4 / Ubuntu bionic / Python
  3.7, and Travis no longer serves open source. Replaced with GitHub Actions (frontend
  lint+build, pytest on 3.11 and 3.12, docker build + smoke test).
- CI found a real bug on its first run: `poetry.lock` pinned `greenlet 2.0.2` and
  `PyYAML 6.0`, neither of which compiles on Python 3.12, so the declared
  `python = ">=3.11,<4"` support was not real. Fixed by updating those pins.

## Open work

Ordered by what I would do next.

### Validate against a real cluster (not done)

Everything above was verified in **mock mode only**. Several fixes specifically target
real-cluster data shapes that mock data does not produce:

- null `status.capacity` / `allocatable` on NotReady nodes
- pods requesting a resource the node does not report (`nvidia.com/gpu`, hugepages)
- the QoS `requests == limits` comparison
- `startTime` absent on real Pending pods

```bash
kubectl proxy &
docker run -it --net=host kube-ops-view:ci
```

### Frontend toolchain migration

`npm audit`: **62 vulnerabilities, 31 critical**, essentially all from the
unmaintained `babel-core@6` tree. Also removes the `--openssl-legacy-provider` hack.
Fully planned, not started:
`docs/superpowers/plans/2026-08-26-frontend-toolchain-migration.md`

### `pre-commit` is broken

`pre-commit run --all-files` fails installing hook environments on Python 3.12 (PyYAML
build error). Consequently **`make lint` and `make test` do not work**, which is why CI
runs the verifications directly. Fix by refreshing the pinned `rev:` values in
`.pre-commit-config.yaml`. Note some hooks are `language: system` (`safety`, `poetry`)
and only run at the `push` stage.

### Canvas accessibility

The canvas carries a live `aria-label` summary ("3 clusters, 30 nodes, 391 pods"), but
the visualisation still has no real text alternative. A toggleable table view would be
the honest fix. Contrast, focus management, reduced-motion and keyboard access for the
HTML chrome are done.

### Smaller

- Confirm the CPU improvement on real hardware (see above).
- `filterquery.js` is the place to add OR semantics or `!=` / `in` operators; both were
  explicit non-goals of the current design.
- PIXI.js is on 4.8.9 (current: 8.x). Large API migration, deliberately out of scope of
  the toolchain plan.

## Things that will bite you

All of these are documented in `AGENTS.md`; repeated here because they cost real time.

1. **Mutating the canvas without calling `App.current.requestRender()`** leaves your
   change invisible, intermittently masked by a 500 ms backstop.
2. **`make test` does not work.** Use `poetry run pytest -q`.
3. **Tooltips are `pointer-events: none` until pinned.** Clicking a ⊕ requires clicking
   the pod first.
4. **Mock pod counts drift constantly.** Never assert equality across measurements
   taken seconds apart — that produced a flaky check during this session.
5. **Node tooltips look like pod tooltips.** Both have label rows; distinguish by
   checking for `QoS Class`.
