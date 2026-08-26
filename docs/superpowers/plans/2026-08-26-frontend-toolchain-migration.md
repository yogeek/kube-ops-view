# Frontend toolchain migration plan (webpack 4 → 5)

Status: **not started** — planned for later. Nothing in this document has been executed.
Date: 2026-08-26

## Why

Three reasons, in order of weight:

1. **Security.** `npm audit` reports **62 vulnerabilities: 31 critical, 20 high, 9 moderate, 2 low**. Essentially all of the critical ones come from the `babel-core@6` dependency tree (`babel-traverse`, `babel-template`, `babel-helpers`, …), which is unmaintained.
2. **The `--openssl-legacy-provider` hack.** webpack 4 hashes with MD4, removed in OpenSSL 3, so `app/package.json` sets `NODE_OPTIONS=--openssl-legacy-provider`. That flag only exists on Node ≥17, which is what forced `engines: node >=18` and the `node:24-slim` build image. It is a workaround for an EOL bundler, and it will eventually stop working.
3. **EOL across the board.** webpack 4 (EOL 2021), eslint 4 (2017), babel-core 6, webpack-cli 3.

Verified during investigation: setting `output.hashFunction: 'sha256'` fixes *webpack's own* hashing but the build still fails, because Terser calls MD4 internally. There is no configuration-only escape from the flag.

## Scope decision: two axes, do only the first

The build touches two independent things:

- **Axis A — build tooling:** webpack 4→5, babel 6→7, eslint 4→9, webpack-cli 3→5.
- **Axis B — runtime:** pixi.js 4→8. Large API surface change (`PIXI.ticker.shared` → `PIXI.Ticker.shared`, `PIXI.autoDetectRenderer` signature, `PIXI.interaction`, filters, async init in v8).

**This plan covers Axis A only.** They look coupled because `webpack.config.js` applies `transform-loader?brfs` to pixi.js (v4 uses brfs to inline shader source), and `transform-loader` is webpack-4 era. But pixi.js 4.8.9 ships a **prebuilt bundle** at `node_modules/pixi.js/dist/pixi.js` that needs no brfs. Aliasing to it removes the brfs dependency without touching a line of PIXI-using code.

Axis B should be its own later project. Confirmed v4-only APIs in use: `PIXI.autoDetectRenderer`, `PIXI.ticker.shared`, `PIXI.interaction.InteractionData`, `PIXI.filters.{AlphaFilter,BlurFilter,ColorMatrixFilter}`.

## Simplifications available

`webpack.config.js` carries rules for file types **nothing imports**. Verified: no file under `app/src/` imports `.css`, `.png`, `.svg` or `.html`. So these rules can simply be deleted rather than ported:

- `file-loader` for `.html`
- `file-loader` for `.jpe?g|.svg|.png`
- `url-loader` for fonts (fonts are loaded via CSS `@font-face`, not bundled)
- `json` loader (webpack 5 handles JSON natively)

What genuinely must keep working: one entry (`src/app.js`), `library: 'App'` as a global (the inline script in `index.html` calls `new App(config)`), content-hashed output filename into `../kube_ops_view/static/build`, source maps in dev, and eslint on build.

## Success criteria

- `npm run build` succeeds **without** `NODE_OPTIONS=--openssl-legacy-provider`.
- `npm run lint` passes with 0 errors.
- `npm audit` critical count drops to 0 (high/moderate may remain; record the new numbers).
- The emitted bundle still exposes `App` as a global and the app boots (`App.filterQuery` reachable in console).
- The browser acceptance checks used elsewhere in this repo still pass.
- CI (`.github/workflows/ci.yml`) stays green, including the docker job.
- `make appjs` still works; the `engines` floor in `package.json` can be relaxed once the flag is gone.

## Phases

### Phase 1 — Remove brfs coupling (do this first, independently)

Smallest change that de-risks everything after it. Alias pixi.js to its prebuilt dist and drop the brfs transform, still on webpack 4.

```js
// webpack.config.js
resolve: {
    alias: { 'pixi.js': path.resolve(__dirname, 'node_modules/pixi.js/dist/pixi.js') }
},
// and delete the `transform-loader?brfs` rule and the pixi json rule
```

Verify: `npm run build` succeeds, bundle size is sane, app boots, acceptance checks pass. Commit alone, so a regression here is trivially bisectable.

### Phase 2 — Delete dead loader rules

Remove the `.html`, image, font and `json` rules listed above. Verify build + boot. Commit.

### Phase 3 — babel 6 → 7

This is where the critical CVEs go.

- Remove: `babel-core`, `babel-loader@7`, `babel-preset-env`, `babel-preset-es2015`, `babel-plugin-transform-runtime`, `babel-runtime`, `babel-polyfill`.
- Add: `@babel/core`, `babel-loader@9`, `@babel/preset-env`.
- Replace the inline `query: {presets: ['es2015']}` with a `babel.config.json` using `@babel/preset-env` and a `browserslist` key in `package.json`. Target the browsers the README claims: Chrome ≥53, Firefox ≥49.
- `babel-polyfill` is imported by `src/app.js`; replace with `core-js@3` imports or drop it if the browserslist target makes it unnecessary — decide explicitly, do not leave both.

Verify: build, lint, boot, acceptance checks. Re-run `npm audit` and record the delta.

### Phase 4 — webpack 4 → 5 + webpack-cli 3 → 5

- `output.path` stays; rename `filename: 'app-[hash].js'` → `'app-[contenthash].js'` (webpack 5 deprecates `[hash]`). **Note:** `kube_ops_view/main.py` globs `app*.js` to find the bundle, so the name must keep that prefix.
- `library: 'App'` → `library: { name: 'App', type: 'var' }`.
- Remove `node: { fs: 'empty' }` (removed in v5; use `resolve.fallback` only if something actually needs it — with brfs gone, probably nothing does).
- `-p` CLI flag is gone: use `mode: 'production'` and `optimization.minimize`.
- Remove `HotModuleReplacementPlugin` unless dev-server is actually used (it is not; `npm start` is `webpack --watch`).
- Drop `NODE_OPTIONS=--openssl-legacy-provider` from both `start` and `build` scripts.

Verify the whole success-criteria list. This is the phase where the Node floor can drop.

### Phase 5 — eslint 4 → 9

- eslint 9 uses flat config: `.eslintrc.yml` → `eslint.config.js`.
- Replace `eslint-loader` (deprecated, unmaintained) with `eslint-webpack-plugin`.
- Keep the existing rule intent; do not silently expand or relax rules. The current config ignores `src/vendor/**`, which must be preserved.

### Phase 6 — Cleanup

- Relax `engines` in `package.json` now that the OpenSSL flag is gone (or keep a sensible floor such as `>=20`).
- Consider lowering the Makefile image from `node:24-slim` if the floor allows, or leave it — it is supported until 2028.
- Update `PRD.md` / docs if they reference the old toolchain.
- Re-run `npm audit` and record the final numbers in the commit message.

## Risks

| Risk | Mitigation |
|---|---|
| Bundle stops exposing `App` global, so `index.html` breaks | Phase 4 explicitly sets `library.type: 'var'`; the acceptance checks call `App.filterQuery`, which fails loudly if the global is gone |
| Output filename no longer matches `app*.js` glob in `main.py` | Keep the `app-` prefix; the docker job in CI serves `/` and fails if the bundle is not found |
| Aliasing pixi to `dist` changes behaviour subtly | Phase 1 is isolated and committed alone; the visual acceptance checks cover pods, nodes, tooltips and themes |
| babel target drift silently drops old-browser support | Set `browserslist` explicitly from the README's stated support matrix |
| Scope creep into the pixi upgrade | Axis B is explicitly out of scope; if brfs removal proves impossible, stop and re-plan rather than starting a pixi migration mid-flight |

## Not doing

- pixi.js 4 → 8 (separate project, see Axis B).
- Adding a JS test runner. Verification stays browser-driven, consistent with the rest of the repo.
- Refreshing `.pre-commit-config.yaml` hook revisions — related tech debt, but Python-side and independent (see the handoff document).
