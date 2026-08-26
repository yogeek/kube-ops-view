# AGENTS.md

Guidance for AI agents working in this repository. Read this before changing code.

## What this project is

**kube-ops-view** — a read-only dashboard showing pods and nodes across multiple
Kubernetes clusters.

- **Backend:** Python / Flask / gevent. Polls clusters, computes JSON deltas, streams
  them to the browser over Server-Sent Events (`/events`).
- **Frontend:** a hybrid, and this is the single most important thing to understand.
  The **visualisation** (clusters, nodes, pods, resource bars) is drawn with
  **PIXI.js on a WebGL canvas**. The **chrome** (top bar, tooltip, help modal, status
  bar) is **HTML/CSS** in `app/src/components/`.

`PRD.md` says "do NOT switch to HTML/DOM-based UI". That constraint is **superseded** —
the v2 work deliberately moved the chrome to HTML. The file is marked as historical.

## Commands

```bash
# Frontend (from app/)
npm ci                 # install (lockfile is authoritative)
npm run lint           # eslint; must report 0 errors
npm run build          # webpack -> kube_ops_view/static/build/ (gitignored)

# Backend (repo root)
poetry install
poetry run pytest -q   # 21 tests

# Run locally, no cluster needed
poetry run python -m kube_ops_view --mock     # http://localhost:8080
```

**Do not use `make test` or `make lint`.** They invoke `pre-commit`, which currently
fails to install its hook environments on modern Python (PyYAML build error under
3.12). Refreshing the pinned hook revisions in `.pre-commit-config.yaml` is open work.
CI runs the verifications directly instead — mirror CI, not the Makefile.

## Non-obvious invariants

### 1. Rendering is on-demand — you must request a repaint

The canvas is **not** redrawn every frame. `App.tick()` repaints only when something
asked it to. If you write code that changes what the canvas should look like and do
not call `requestRender()`, **your change will not appear** (until the 500 ms idle
backstop hides the bug intermittently, which is worse).

```js
App.current.requestRender()
```

Call it after: mutating the scene graph, changing filters/alpha/tint, panning or
zooming, switching theme, resizing. **Per-frame animations must call it on every
frame** — that is what keeps rendering alive while they run and stops it when they
finish. See `pulsate`, `crashing`, `terminating`, `animateMove` in `pod.js`.

Rendering is also capped at 30fps. This design exists because the app previously
re-rendered the whole scene 60×/second forever, which pinned a laptop CPU.

### 2. Pods are reused across redraws; nearly everything else is destroyed

`Cluster.draw()` rebuilds `Node`/`Bars` objects on every update and destroys the old
generation via `destroyDetached()` in `cluster.js`. **Pods are deliberately exempt** —
they live in the `ALL_PODS` registry and are reused so move animations work. If you
add a new display object, make sure it is destroyed, or you leak a GPU texture per
node per update.

### 3. Theme colours live on the Theme object, not in draw calls

Do not hardcode hex colours in drawing code. Use `App.current.theme.*`
(`primaryColor`, `secondaryColor`, `backgroundColor`, `statusOk`, `statusWarn`,
`statusError`, `statusInfo`, `controlPlaneAccent`). These mirror the CSS custom
properties per theme in `kube_ops_view/static/app.css` — **when you change one, change
the other**. They are the same design token expressed for two renderers.

### 4. Input handlers are shared with the HTML chrome

`window`-level `keydown`/`mousedown`/`touchstart` handlers must not steal events from
the chrome. `registerEventListeners()` in `app.js` uses `isChromeTarget()` and
`isTextEntry()` guards, and drag-to-pan only starts when the gesture begins on the
canvas. Do not add unguarded `window` listeners — that previously made every control
keyboard-unreachable and swallowed Space on buttons.

### 5. The filter string has one definition

`app/src/filterquery.js` owns what a filter string means (comma-separated terms,
ANDed). `app.js`, `pod.js`, `node.js` and `tooltip-html.js` all consume it. Do not
re-implement `=` splitting anywhere else; that duplication was removed on purpose.

### 6. Never put cluster data through `innerHTML`

Pod and node **labels are attacker-influenced** — anyone who can create a workload
controls them. `tooltip-html.js` builds every data-bearing row with `textContent` and
real DOM nodes for exactly this reason, and a `setHTML()` sink was deleted.

`innerHTML` does appear in that file, but only with a **static literal** (`'✕'` for the
close button) and to **clear** (`= ''`). That is the line: static or clearing is fine,
anything derived from cluster data is not. The same applies to `help-modal.js`, whose
template is static — do not interpolate state into it.

### 7. Node build constraints

`package.json` sets `NODE_OPTIONS=--openssl-legacy-provider` because webpack 4 hashes
with MD4, which OpenSSL 3 removed. That flag only exists on **Node ≥17**, hence
`engines: node >=18` and `node:24-slim` in the Makefile. It cannot be removed by
configuration alone (Terser also calls MD4) — see
`docs/superpowers/plans/2026-08-26-frontend-toolchain-migration.md`.

## Verifying frontend changes

There is **no JavaScript test runner**. Do not add one casually; it is a real
infrastructure decision. The established pattern is driving the running app in a real
browser over CDP with `playwright-core` and asserting on behaviour.

`App.filterQuery` is exposed on the global `App` specifically so pure logic can be
exercised from the browser console or an acceptance script.

When verifying:

- Rebuild (`npm run build`) before testing — the server serves the built bundle.
- Prove your check **fails before the fix**, or it is proving nothing.
- Pod counts drift continuously in mock mode; never assert equality across
  measurements taken seconds apart.
- Tooltips are `pointer-events: none` until **pinned** (click the pod/node), so
  buttons inside them are not clickable while hovering.
- Node tooltips also have label rows; if you want a pod tooltip specifically, check
  for `QoS Class` in its text.

## Conventions

- Conventional commits (`feat:`, `fix:`, `docs:`, `ci:`, `build:`). Explain **why** in
  the body, not just what.
- ES modules in `app/src/`. Small, focused modules — follow the existing layout
  (`utils.js`, `filters.js`, `config.js`, `filterquery.js`), do not grow `app.js`.
- `kube_ops_view/static/build/` is gitignored build output — never commit it.
- Python is formatted by black (via pre-commit, currently broken — match surrounding
  style by hand).

## Design docs and plans

- `docs/superpowers/specs/` — accepted designs
- `docs/superpowers/plans/` — implementation plans, including work not yet started
- `docs/HANDOFF.md` — current state and open work
