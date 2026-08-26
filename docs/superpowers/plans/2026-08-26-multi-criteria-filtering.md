# Multi-criteria Filtering Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let users filter pods and nodes by several criteria at once, combined with AND, built either by typing `app=api,env=prod` or by clicking ⊕ toggles in the tooltip.

**Architecture:** A new dependency-free module `app/src/filterquery.js` owns the meaning of a filter string: parsing it into terms, matching a subject against those terms, and adding/removing terms. `app.js`, `pod.js`, `node.js` and `components/tooltip-html.js` all consume it, so the syntax is defined in exactly one place. The search box stays a plain text input and the `q=` / `nodefilter=` URL params are unchanged.

**Tech Stack:** ES modules bundled by webpack 4 + babel (`es2015` preset), PIXI.js 4 canvas, plain DOM for the chrome. No test runner for JavaScript — verification is done by driving the app in a real browser over CDP with playwright-core (already installed globally at `/home/guillaume/.npm-global/lib/node_modules/playwright-core`).

## Global Constraints

- Terms are separated by `,` and combined with **AND**. Empty terms are dropped.
- A term containing `=` splits at the **first** `=` (a label value may contain `=`).
- A term starting with `namespace=` is a namespace term; pods have a namespace, nodes never match one.
- Name matching is a **case-insensitive substring**, for both pods and nodes. This changes today's pod behaviour, which is case-sensitive.
- Label matching is an exact `labels[key] === value` comparison.
- An empty query matches everything.
- Kubernetes label values cannot contain commas, so no escaping is needed.
- Do not convert the search box into a chips widget; keyboard type-to-filter and manual editing must keep working.
- `npm run build` and `npm run lint` must stay clean (0 errors), and `pytest` must stay at 20 passed.

## File Structure

| File | Responsibility |
|---|---|
| `app/src/filterquery.js` (new) | Pure query parsing, matching and term add/remove. No PIXI, no DOM. |
| `app/src/app.js` (modify) | Uses the module for pod and node matching; exposes it as `App.filterQuery`. Five now-dead matcher methods are deleted. |
| `app/src/pod.js` (modify) | ⊕ handler toggles a term on `filterString`. |
| `app/src/node.js` (modify) | ⊕ handler toggles a term on `nodeFilterString`. |
| `app/src/components/tooltip-html.js` (modify) | `setLabelFilter({onToggle, isActive})`; renders ⊕ active state; fixes empty-value label parsing. |
| `kube_ops_view/static/app.css` (modify) | `.tt-filter-btn.active` styling. |
| `docs/user-guide.rst`, `docs/ui-options.rst` (modify) | Document comma-separated AND semantics. |

---

### Task 1: The filterquery module

**Files:**
- Create: `app/src/filterquery.js`
- Modify: `app/src/app.js` (import + expose as `App.filterQuery`)
- Test: `/tmp/opencode/check-multifilter.js` (throwaway browser harness, not committed)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `parseQuery(str) -> Term[]` where `Term` is `{kind:'name', value}` | `{kind:'label', key, value}` | `{kind:'namespace', value}`
  - `matchesTerms(terms, subject) -> boolean`, `subject` = `{name, labels, namespace?}`
  - `queryTerms(str) -> string[]` (trimmed, non-empty raw terms)
  - `hasTerm(str, term) -> boolean`
  - `addTerm(str, term) -> string`
  - `removeTerm(str, term) -> string`
  - `toggleTerm(str, term) -> string`

- [ ] **Step 1: Write the failing check**

Create `/tmp/opencode/check-multifilter.js`:

```js
const { chromium } = require('/home/guillaume/.npm-global/lib/node_modules/playwright-core')
const CDP = process.env.CDP || 'http://localhost:9222'
let pass = 0, fail = 0
const eq = (name, actual, expected) => {
  const a = JSON.stringify(actual), e = JSON.stringify(expected)
  if (a === e) { pass++; console.log(`PASS ${name}`) }
  else { fail++; console.log(`FAIL ${name}\n     expected ${e}\n     actual   ${a}`) }
}

;(async () => {
  const browser = await chromium.connectOverCDP(CDP)
  const page = await browser.contexts()[0].newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('http://localhost:8080/', { waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(6000)

  const q = (expr) => page.evaluate(`(() => { const f = App.filterQuery; return ${expr} })()`)

  eq('parse empty', await q(`f.parseQuery('')`), [])
  eq('parse name', await q(`f.parseQuery('nginx')`), [{kind:'name', value:'nginx'}])
  eq('parse label', await q(`f.parseQuery('app=api')`), [{kind:'label', key:'app', value:'api'}])
  eq('parse two', await q(`f.parseQuery('app=api,env=prod')`),
     [{kind:'label',key:'app',value:'api'},{kind:'label',key:'env',value:'prod'}])
  eq('parse trailing comma', await q(`f.parseQuery('app=api,')`), [{kind:'label',key:'app',value:'api'}])
  eq('parse spaces', await q(`f.parseQuery(' app=api , env=prod ')`),
     [{kind:'label',key:'app',value:'api'},{kind:'label',key:'env',value:'prod'}])
  eq('parse value with =', await q(`f.parseQuery('a=b=c')`), [{kind:'label',key:'a',value:'b=c'}])
  eq('parse namespace', await q(`f.parseQuery('namespace=kube-system')`),
     [{kind:'namespace', value:'kube-system'}])
  eq('parse mixed', await q(`f.parseQuery('nginx,app=api')`),
     [{kind:'name',value:'nginx'},{kind:'label',key:'app',value:'api'}])

  const POD = `{name:'my-nginx-1', namespace:'default', labels:{app:'api', env:'prod'}}`
  eq('match empty query', await q(`f.matchesTerms(f.parseQuery(''), ${POD})`), true)
  eq('match both labels', await q(`f.matchesTerms(f.parseQuery('app=api,env=prod'), ${POD})`), true)
  eq('AND excludes', await q(`f.matchesTerms(f.parseQuery('app=api,env=dev'), ${POD})`), false)
  eq('name case-insensitive', await q(`f.matchesTerms(f.parseQuery('NGINX'), ${POD})`), true)
  eq('name + label', await q(`f.matchesTerms(f.parseQuery('nginx,app=api'), ${POD})`), true)
  eq('namespace match', await q(`f.matchesTerms(f.parseQuery('namespace=default'), ${POD})`), true)
  eq('missing labels', await q(`f.matchesTerms(f.parseQuery('app=api'), {name:'x'})`), false)
  const NODE = `{name:'node-1', labels:{team:'platform'}}`
  eq('namespace never matches node', await q(`f.matchesTerms(f.parseQuery('namespace=x'), ${NODE})`), false)

  eq('hasTerm true', await q(`f.hasTerm('app=api,env=prod','env=prod')`), true)
  eq('hasTerm false', await q(`f.hasTerm('app=api','env=prod')`), false)
  eq('addTerm', await q(`f.addTerm('app=api','env=prod')`), 'app=api,env=prod')
  eq('addTerm to empty', await q(`f.addTerm('','env=prod')`), 'env=prod')
  eq('addTerm dedupes', await q(`f.addTerm('app=api','app=api')`), 'app=api')
  eq('addTerm cleans trailing comma', await q(`f.addTerm('app=api,','env=prod')`), 'app=api,env=prod')
  eq('removeTerm', await q(`f.removeTerm('app=api,env=prod','app=api')`), 'env=prod')
  eq('removeTerm absent', await q(`f.removeTerm('app=api','zzz=1')`), 'app=api')
  eq('toggleTerm adds', await q(`f.toggleTerm('app=api','env=prod')`), 'app=api,env=prod')
  eq('toggleTerm removes', await q(`f.toggleTerm('app=api,env=prod','env=prod')`), 'app=api')

  console.log('errors:', errors.length ? errors.join(' | ') : 'none')
  console.log(`\n${pass} passed, ${fail} failed`)
  await page.close(); await browser.close()
  process.exit(fail ? 1 : 0)
})().catch(e => { console.error('FATAL', e.message); process.exit(1) })
```

- [ ] **Step 2: Run it to make sure it fails**

Ensure the app is serving (`curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/` prints `200`) and a CDP browser is reachable on port 9222.

Run: `node /tmp/opencode/check-multifilter.js`
Expected: every check FAILs, because `App.filterQuery` is undefined (`Cannot read properties of undefined (reading 'parseQuery')`).

- [ ] **Step 3: Create the module**

Create `app/src/filterquery.js`:

```js
/**
 * Filter query parsing and matching.
 *
 * A query is a comma-separated list of terms combined with AND, mirroring
 * `kubectl get pods -l app=api,env=prod`:
 *
 *   app=api                 label
 *   app=api,env=prod        both labels must match
 *   nginx,app=api           name substring AND label
 *   namespace=kube-system   namespace (pods only)
 *
 * Kubernetes label values cannot contain commas, so ',' is a safe separator and
 * no escaping is required.
 *
 * This module is deliberately free of PIXI and DOM dependencies: it is the single
 * definition of what a filter string means, shared by app.js, pod.js, node.js and
 * the tooltip.
 */

const NAMESPACE_PREFIX = 'namespace='

/** Split a query into trimmed, non-empty raw term strings. */
export function queryTerms(str) {
    if (!str) {
        return []
    }
    return String(str).split(',').map(t => t.trim()).filter(t => t.length > 0)
}

/** Parse a query string into structured terms. */
export function parseQuery(str) {
    const terms = []
    for (const term of queryTerms(str)) {
        if (term.startsWith(NAMESPACE_PREFIX)) {
            terms.push({kind: 'namespace', value: term.substring(NAMESPACE_PREFIX.length)})
            continue
        }
        // split at the FIRST '=': a label value may itself contain '='
        const sepIdx = term.indexOf('=')
        if (sepIdx > 0) {
            terms.push({kind: 'label', key: term.substring(0, sepIdx), value: term.substring(sepIdx + 1)})
            continue
        }
        terms.push({kind: 'name', value: term})
    }
    return terms
}

function termMatches(term, subject) {
    if (term.kind === 'name') {
        const name = subject.name
        return Boolean(name) && name.toLowerCase().includes(term.value.toLowerCase())
    }
    if (term.kind === 'label') {
        const labels = subject.labels
        return Boolean(labels) && labels[term.key] === term.value
    }
    if (term.kind === 'namespace') {
        // nodes have no namespace, so a namespace term simply never matches one
        return subject.namespace === term.value
    }
    return false
}

/** True when EVERY term matches. An empty query matches everything. */
export function matchesTerms(terms, subject) {
    if (!terms || terms.length === 0) {
        return true
    }
    if (!subject) {
        return false
    }
    return terms.every(term => termMatches(term, subject))
}

export function hasTerm(str, term) {
    const wanted = String(term).trim()
    return queryTerms(str).indexOf(wanted) !== -1
}

/** Append a term unless it is already present. Also normalises the query. */
export function addTerm(str, term) {
    const wanted = String(term).trim()
    const terms = queryTerms(str)
    if (!wanted) {
        return terms.join(',')
    }
    if (terms.indexOf(wanted) === -1) {
        terms.push(wanted)
    }
    return terms.join(',')
}

export function removeTerm(str, term) {
    const wanted = String(term).trim()
    return queryTerms(str).filter(t => t !== wanted).join(',')
}

export function toggleTerm(str, term) {
    return hasTerm(str, term) ? removeTerm(str, term) : addTerm(str, term)
}
```

- [ ] **Step 4: Expose it on App**

In `app/src/app.js`, add the import beside the other imports at the top of the file (after the `import Config from './config.js'` line):

```js
import * as filterQuery from './filterquery.js'
```

and immediately before the final `module.exports = App` line at the bottom of the file, add:

```js
// Exposed for debugging from the browser console and for acceptance checks.
App.filterQuery = filterQuery
```

- [ ] **Step 5: Rebuild and run the check**

Run: `cd app && npm run build && cd .. && node /tmp/opencode/check-multifilter.js`
Expected: `27 passed, 0 failed`, `errors: none`.

- [ ] **Step 6: Commit**

```bash
git add app/src/filterquery.js app/src/app.js
git commit -m "feat: add filterquery module for multi-criteria filter strings"
```

---

### Task 2: Use the module for pod and node matching

**Files:**
- Modify: `app/src/app.js` (delete 5 matcher methods, rewrite 2)

**Interfaces:**
- Consumes: `parseQuery`, `matchesTerms` from Task 1 (already imported as `filterQuery`).
- Produces: `App.prototype.nodeMatches(node, query) -> boolean`, replacing `nodeLabelMatches`. `createMatchesFunctionForQuery(query) -> (pod) => boolean` keeps its name and signature.

- [ ] **Step 1: Add the failing behaviour checks**

Append to `/tmp/opencode/check-multifilter.js`, immediately before the `console.log('errors:'...)` line:

```js
  // --- end-to-end: the pod filter honours multiple terms ---
  const visiblePods = () => page.evaluate(`(() => {
    let shown = 0
    for (const cluster of App.current.viewContainer.children)
      for (const node of cluster.children)
        for (const pod of node.children)
          if (pod.pod && (!pod.filters || pod.filters.length === 0)) shown++
    return shown
  })()`)
  const setPodFilter = async (v) => {
    await page.evaluate(`(() => { const i = document.getElementById('pod-search')
      i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', {bubbles:true})) })()`)
    await page.waitForTimeout(700)
  }

  await setPodFilter('')
  const all = await visiblePods()
  await setPodFilter('env=prod')
  const oneTerm = await visiblePods()
  await setPodFilter('env=prod,owner=iris')
  const twoTerms = await visiblePods()
  await setPodFilter('env=prod,owner=zzznope')
  const impossible = await visiblePods()

  eq('one term narrows the set', oneTerm > 0 && oneTerm < all, true)
  eq('AND narrows further', twoTerms > 0 && twoTerms <= oneTerm, true)
  eq('unsatisfiable AND shows nothing', impossible, 0)

  await setPodFilter('env=prod,')
  eq('trailing comma equals the single term', await visiblePods(), oneTerm)
  await setPodFilter('')
```

- [ ] **Step 2: Run to verify the new checks fail**

Run: `node /tmp/opencode/check-multifilter.js`
Expected: the 27 Task 1 checks still pass; `AND narrows further` fails (with the old single-criterion parser `env=prod,owner=iris` is treated as one label named `env` with value `prod,owner=iris`, matching nothing, so `twoTerms` is 0).

- [ ] **Step 3: Replace the matchers**

In `app/src/app.js`, delete these five now-unused methods entirely: `nameMatches`, `nodeNameMatches`, `labelMatches`, `nodeLabelMatches`, `namespaceMatches`. Replace `createMatchesFunctionForQuery` with:

```js
    createMatchesFunctionForQuery(query) {
        const terms = filterQuery.parseQuery(query)
        return pod => filterQuery.matchesTerms(terms, pod)
    }

    nodeMatches(node, query) {
        return filterQuery.matchesTerms(filterQuery.parseQuery(query), node)
    }
```

- [ ] **Step 4: Update the one call site of the old node matcher**

In `app/src/app.js`, inside `applyNodeFilter()`, change:

```js
                const filteredOut = Boolean(searchString) && !this.nodeLabelMatches(node.node, searchString)
```

to:

```js
                const filteredOut = Boolean(searchString) && !this.nodeMatches(node.node, searchString)
```

- [ ] **Step 5: Confirm nothing else referenced the deleted methods**

Run: `grep -rn "nameMatches\|labelMatches\|namespaceMatches\|nodeLabelMatches\|nodeNameMatches" app/src/`
Expected: no output.

- [ ] **Step 6: Rebuild, lint and run the checks**

Run: `cd app && npm run build && npm run lint && cd .. && node /tmp/opencode/check-multifilter.js`
Expected: build emits an asset with no `ERROR`, lint reports `0 errors`, and the script prints `31 passed, 0 failed`.

- [ ] **Step 7: Commit**

```bash
git add app/src/app.js
git commit -m "feat: match pods and nodes against multiple ANDed filter terms"
```

---

### Task 3: ⊕ toggles a term and shows its state

**Files:**
- Modify: `app/src/components/tooltip-html.js`
- Modify: `app/src/pod.js`
- Modify: `app/src/node.js`
- Modify: `kube_ops_view/static/app.css`

**Interfaces:**
- Consumes: `hasTerm`, `toggleTerm` from Task 1.
- Produces: `TooltipHTML.prototype.setLabelFilter({onToggle, isActive})`, replacing `setLabelFilterFn(fn)`.

- [ ] **Step 1: Add the failing checks**

Append to `/tmp/opencode/check-multifilter.js`, before the `console.log('errors:'...)` line:

```js
  // --- ⊕ toggles rather than replaces ---
  const podFilterValue = () => page.evaluate(`document.getElementById('pod-search').value`)
  const labelButtons = async () => page.evaluate(`(() => Array.from(
      document.querySelectorAll('#tooltip .tt-label-row')).map(r => ({
        text: r.querySelector('.tt-label-text').textContent,
        active: r.querySelector('.tt-filter-btn') ? r.querySelector('.tt-filter-btn').classList.contains('active') : null
      })))()`)

  await setPodFilter('')
  // hover a pod until the tooltip shows at least two labels
  let found = false
  for (let y = 100; y < 340 && !found; y += 6) {
    for (let x = 40; x < 300 && !found; x += 6) {
      await page.mouse.move(x, y); await page.waitForTimeout(45)
      if ((await labelButtons()).length >= 2) found = true
    }
  }
  eq('found a pod with 2+ labels', found, true)

  const btns = await labelButtons()
  await page.click('#tooltip .tt-label-row:nth-of-type(1) .tt-filter-btn')
  await page.waitForTimeout(400)
  const afterFirst = await podFilterValue()
  await page.click('#tooltip .tt-label-row:nth-of-type(2) .tt-filter-btn')
  await page.waitForTimeout(400)
  const afterSecond = await podFilterValue()

  eq('first click sets one term', afterFirst.split(',').length, 1)
  eq('second click ADDS a term', afterSecond.split(',').length, 2)
  eq('first term survived', afterSecond.startsWith(afterFirst), true)
  eq('active state is rendered', (await labelButtons()).filter(b => b.active).length, 2)

  await page.click('#tooltip .tt-label-row:nth-of-type(1) .tt-filter-btn')
  await page.waitForTimeout(400)
  const afterRemove = await podFilterValue()
  eq('clicking an active button removes that term', afterRemove.split(',').length, 1)
  eq('the other term is the one left', afterRemove, afterSecond.split(',')[1])
  await setPodFilter('')
```

- [ ] **Step 2: Run to verify the new checks fail**

Run: `node /tmp/opencode/check-multifilter.js`
Expected: `second click ADDS a term` fails with actual `1` — today the ⊕ replaces the whole filter.

- [ ] **Step 3: Rewrite the tooltip's label-filter plumbing**

In `app/src/components/tooltip-html.js`, change the constructor field `this._labelFilterFn = null` to:

```js
        this._labelFilter = null
```

Replace the whole `setLabelFilterFn(fn)` method with:

```js
    /**
     * Wire the ⊕ buttons.
     * @param {{onToggle: function(string): void, isActive: function(string): boolean}} handlers
     *        onToggle receives a "key=value" term; isActive reports whether it is
     *        currently part of the filter, so the button can render its state.
     */
    setLabelFilter(handlers) {
        if (this._pinned) return
        this._labelFilter = handlers
    }
```

Replace the whole `_makeLabelRow(labelDisplay)` method with:

```js
    _makeLabelRow(labelDisplay) {
        // labelDisplay is "key: value", or "key:" when the label has an empty value
        // (e.g. node-role.kubernetes.io/control-plane). Splitting on ': ' missed that
        // second form and produced a bogus term, so split on the first ':' instead.
        const sepIdx = labelDisplay.indexOf(':')
        const key = (sepIdx >= 0 ? labelDisplay.substring(0, sepIdx) : labelDisplay).trim()
        const value = sepIdx >= 0 ? labelDisplay.substring(sepIdx + 1).trim() : ''
        const filterStr = key + '=' + value

        const row = document.createElement('div')
        row.className = 'tt-label-row'

        const text = document.createElement('span')
        text.className = 'tt-sub tt-label-text'
        text.textContent = labelDisplay
        row.appendChild(text)

        if (this._labelFilter && this._labelFilter.onToggle) {
            const btn = document.createElement('button')
            btn.className = 'tt-filter-btn'

            const applyState = () => {
                const active = Boolean(this._labelFilter.isActive && this._labelFilter.isActive(filterStr))
                btn.classList.toggle('active', active)
                btn.setAttribute('aria-pressed', String(active))
                btn.textContent = active ? '⊖' : '⊕'
                btn.title = (active ? 'Remove from filter: ' : 'Add to filter: ') + filterStr
            }
            applyState()

            btn.addEventListener('click', (e) => {
                e.stopPropagation()
                this._labelFilter.onToggle(filterStr)
                // the tooltip is not rebuilt on click, so refresh the button in place
                applyState()
            })
            row.appendChild(btn)
        }

        return row
    }
```

- [ ] **Step 4: Update the pod ⊕ handler**

In `app/src/pod.js`, add to the existing import block at the top:

```js
import {hasTerm, toggleTerm} from './filterquery.js'
```

Then in `draw()`, replace this block:

```js
            this.tooltip.setLabelFilterFn && this.tooltip.setLabelFilterFn((labelStr) => {
                App.current.filterString = labelStr
                App.current.filter()
                if (App.current._topBar) App.current._topBar.updatePodSearch(labelStr)
            })
```

with:

```js
            this.tooltip.setLabelFilter && this.tooltip.setLabelFilter({
                onToggle: (labelStr) => {
                    App.current.filterString = toggleTerm(App.current.filterString, labelStr)
                    // filter() already syncs the search input via TopBar.updatePodSearch
                    App.current.filter()
                },
                isActive: (labelStr) => hasTerm(App.current.filterString, labelStr)
            })
```

- [ ] **Step 5: Update the node ⊕ handler**

In `app/src/node.js`, add to the existing import block at the top:

```js
import {hasTerm, toggleTerm} from './filterquery.js'
```

Then in `draw()`, replace this block:

```js
            nodeBox.tooltip.setLabelFilterFn && nodeBox.tooltip.setLabelFilterFn((labelStr) => {
                App.current.nodeFilterString = labelStr
                App.current.applyNodeFilter()
                if (App.current._topBar) App.current._topBar.updateNodeSearch(labelStr)
            })
```

with:

```js
            nodeBox.tooltip.setLabelFilter && nodeBox.tooltip.setLabelFilter({
                onToggle: (labelStr) => {
                    App.current.nodeFilterString = toggleTerm(App.current.nodeFilterString, labelStr)
                    // applyNodeFilter() already syncs the input via TopBar.updateNodeSearch
                    App.current.applyNodeFilter()
                },
                isActive: (labelStr) => hasTerm(App.current.nodeFilterString, labelStr)
            })
```

- [ ] **Step 6: Style the active state**

In `kube_ops_view/static/app.css`, find the `.tt-label-row:hover .tt-filter-btn` rule and add this rule immediately after it:

```css
.tt-filter-btn.active {
  opacity: 1;
  color: var(--accent);
  border-color: var(--accent);
}
```

- [ ] **Step 7: Confirm the old API is gone**

Run: `grep -rn "setLabelFilterFn\|_labelFilterFn" app/src/`
Expected: no output.

- [ ] **Step 8: Rebuild, lint and run the checks**

Run: `cd app && npm run build && npm run lint && cd .. && node /tmp/opencode/check-multifilter.js`
Expected: build clean, lint `0 errors`, script prints `38 passed, 0 failed` and `errors: none`.

- [ ] **Step 9: Commit**

```bash
git add app/src/components/tooltip-html.js app/src/pod.js app/src/node.js kube_ops_view/static/app.css
git commit -m "feat: make the tooltip label button toggle a filter term"
```

---

### Task 4: Node-side parity check and documentation

**Files:**
- Modify: `docs/user-guide.rst`
- Modify: `docs/ui-options.rst`

**Interfaces:**
- Consumes: everything from Tasks 1-3.
- Produces: nothing consumed by later tasks.

- [ ] **Step 1: Add the node parity and URL round-trip checks**

Append to `/tmp/opencode/check-multifilter.js`, before the `console.log('errors:'...)` line:

```js
  // --- node filter has the same behaviour ---
  const setNodeFilter = async (v) => {
    await page.evaluate(`(() => { const i = document.getElementById('node-search')
      i.value = ${JSON.stringify(v)}; i.dispatchEvent(new Event('input', {bubbles:true})) })()`)
    await page.waitForTimeout(700)
  }
  const visibleNodes = () => page.evaluate(`(() => {
    let shown = 0
    for (const cluster of App.current.viewContainer.children)
      for (const n of cluster.children)
        if (n.node && (!n.filters || n.filters.length === 0)) shown++
    return shown
  })()`)

  await setNodeFilter('')
  const allNodes = await visibleNodes()
  await setNodeFilter('env=prod')
  const nodesOneTerm = await visibleNodes()
  await setNodeFilter('env=prod,team=platform')
  const nodesTwoTerms = await visibleNodes()
  eq('node filter: one term narrows', nodesOneTerm > 0 && nodesOneTerm < allNodes, true)
  eq('node filter: AND narrows further', nodesTwoTerms > 0 && nodesTwoTerms <= nodesOneTerm, true)
  await setNodeFilter('')

  // --- URL round-trip ---
  await setPodFilter('env=prod,owner=iris')
  const hashBefore = await page.evaluate('location.hash')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForTimeout(6000)
  eq('filter survives reload', await podFilterValue(), 'env=prod,owner=iris')
  eq('hash is stable across reload', await page.evaluate('location.hash'), hashBefore)
  await setPodFilter('')
```

- [ ] **Step 2: Run to see where it stands**

Run: `node /tmp/opencode/check-multifilter.js`
Expected: all four new checks PASS already, because Tasks 1-3 made node filtering share the same code path. If `node filter: AND narrows further` fails, the mock data lacks nodes carrying both labels — check with `grep -n "team\|env" kube_ops_view/mock.py` and pick two labels that co-occur.

- [ ] **Step 3: Update the user guide**

In `docs/user-guide.rst`, replace the `Pod Search` section body with:

```rst
The ``Filter pods…`` field in the PODS group of the top bar. Type to filter pods,
or click the ⊕ button next to a label in a pod's tooltip.

Several criteria can be combined with commas, and **all** of them must match, the
same way ``kubectl get pods -l app=api,env=prod`` works::

    nginx                    pods whose name contains "nginx" (case-insensitive)
    app=api                  pods with the label app=api
    app=api,env=prod         pods with BOTH labels
    nginx,app=api            name AND label
    namespace=kube-system    pods in a namespace

Clicking ⊕ on a label adds it to the filter; the button turns into ⊖ for labels
already in the filter, and clicking it removes that one term.

A trailing comma is ignored while you are still typing. Kubernetes label values
cannot contain commas, so no escaping is needed.

The search string is saved in the URL hash as the ``q`` parameter.
```

Then replace the `Node Search` section body with:

```rst
The ``Filter nodes…`` field in the NODES group of the top bar. It accepts exactly
the same comma-separated syntax as the pod search, matching node names and node
labels (``namespace=`` matches no node, since nodes have no namespace). The node
tooltip has the same ⊕ / ⊖ label buttons.

The search string is saved in the URL hash as the ``nodefilter`` parameter.
```

- [ ] **Step 4: Update the UI options reference**

In `docs/ui-options.rst`, replace the `q` and `nodefilter` entries with:

```rst
``q``
    Pod filter. A comma-separated list of criteria, all of which must match:
    a bare word is a case-insensitive name substring, ``key=value`` is a label,
    and ``namespace=value`` is a namespace. Example:
    ``#q=app%3Dapi%2Cenv%3Dprod``.

``nodefilter``
    Node filter. Same syntax as ``q``, matching node names and node labels.
```

- [ ] **Step 5: Full verification**

Run each and confirm:

```bash
cd app && npm run build && npm run lint && cd ..
poetry run pytest -q
node /tmp/opencode/check-multifilter.js
```

Expected: build emits an asset with no `ERROR`; lint reports `0 errors`; pytest prints `20 passed`; the check script prints `42 passed, 0 failed` and `errors: none`.

- [ ] **Step 6: Commit**

```bash
git add docs/user-guide.rst docs/ui-options.rst
git commit -m "docs: describe comma-separated multi-criteria filtering"
```

---

## Self-Review

**Spec coverage:** AND semantics (Task 1 `matchesTerms`); comma syntax and empty-term dropping (Task 1 `queryTerms`); split at first `=` (Task 1 `parseQuery`); pods and nodes (Task 2); mixing name and label terms (Task 1 checks, Task 2 behaviour); case-insensitive name matching (Task 1 `termMatches`); ⊕ toggle with active state (Task 3); URL persistence (Task 4 round-trip check); documentation (Task 4). The spec's `filterquery.js` API list matches Task 1's exports exactly, plus `queryTerms`, which the spec implied but did not name.

**Beyond the spec:** Task 3 also fixes empty-value label parsing in `_makeLabelRow`. This is a pre-existing bug in the function being rewritten, and leaving it would make ⊕ produce a broken term for `node-role.kubernetes.io/control-plane`.

**Type consistency:** `setLabelFilter({onToggle, isActive})` is defined in Task 3 Step 3 and used with those exact key names in Steps 4 and 5. `nodeMatches` is defined in Task 2 Step 3 and called in Step 4. `App.filterQuery` is exposed in Task 1 Step 4 and used by every check script.
