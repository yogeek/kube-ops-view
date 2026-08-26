# PRD: Kube-Ops-View Modernization

> **STATUS: superseded.** This document describes the `modernize-ui` phase, which is
> complete. The subsequent v2 work deliberately departs from the constraint below and
> moved the UI *chrome* (top bar, tooltip, help modal, status bar) to HTML/CSS —
> see `app/src/components/` and `kube_ops_view/static/app.css`. PIXI.js remains the
> renderer for the visualisation itself (clusters, nodes, pods, bars).
> Treat the "IMPORTANT constraints" section as historical.

## Context

This project is **kube-ops-view**, a real-time Kubernetes cluster visualizer. The frontend is built entirely with **PIXI.js** (WebGL canvas rendering) - there is NO HTML DOM UI. The backend is **Python/Flask/gevent** streaming cluster data via SSE. All UI elements (menu bar, select boxes, tooltips, nodes, pods) are drawn programmatically on a canvas.

**Source branch**: `podfilter` (create a new branch `modernize-ui` from it)
**Key files**:
- `app/src/app.js` - Main application class (750 lines), menu bar, event handling, filtering
- `app/src/cluster.js` - Cluster rendering, node layout (master/worker separation)
- `app/src/node.js` - Node rendering, resource bars, isMaster(), ALL_NODES_FILTERS
- `app/src/pod.js` - Pod rendering, ALL_SORTS, ALL_STATUS_FILTERS, pod animations
- `app/src/selectbox.js` - Custom dropdown widget (arrow-based cycling through options)
- `app/src/tooltip.js` - Tooltip overlay component
- `app/src/bars.js` - Node CPU/memory resource bar visualization
- `app/src/filters.js` - PIXI visual filters (brightness, desaturation, alpha)
- `app/src/themes.js` - 8 theme definitions (default, green, grey, CRT, etc.)
- `app/src/config.js` - URL hash config parser
- `app/src/utils.js` - Resource parsing, color helpers
- `kube_ops_view/main.py` - Flask backend, SSE streaming, CLI options
- `kube_ops_view/kubernetes.py` - K8s API queries (nodes, pods, metrics)
- `kube_ops_view/mock.py` - Mock cluster data generator
- `tests/test_mock.py` - Only existing test (1 test function)

**Architecture**: Backend polls K8s clusters every 5s, computes JSON deltas, streams via SSE (`/events`). Frontend receives data via EventSource, renders at 60fps with PIXI.js.

**Build commands**:
- Frontend build: `cd app && npm install && npm run build` (Webpack, outputs to `kube_ops_view/static/build/`)
- Backend tests: `poetry install && poetry run pytest -v`
- Lint: `cd app && npm run lint`

**IMPORTANT constraints**:
- Keep PIXI.js as the rendering engine - do NOT switch to HTML/DOM-based UI
- Keep the Python/Flask backend architecture as-is
- Keep all existing features working (pod filtering, node filtering, sorting, themes, tooltips, animations, zoom/pan, multi-cluster, dashboard mode, mock mode)
- Pod data includes: name, namespace, phase, labels, containers (with state, ready, restartCount, resources), startTime, deleted flag
- Node data includes: name, labels, status.capacity, status.allocatable, usage, pods
- The `isMaster()` function checks labels: `node-role.kubernetes.io/control-plane`, `node-role.kubernetes.io/master`, `kubernetes.io/role=master`, `master`

## Exit Condition

**The work is DONE when ALL of the following are true:**
1. Every task below is checked off (`- [x]`)
2. `cd app && npm run build` completes with **zero errors**
3. `cd /home/guillaume/perso/kube-ops-view && poetry install && poetry run pytest -v` passes with **all tests passing**
4. The application starts successfully in mock mode and renders correctly in the browser (verified via browser automation screenshots - no blank screen, no JS errors, nodes and pods visible)
5. All changes are committed

If any test fails or the build has errors, fix them before marking tasks complete. Run both build and tests after completing each group of related tasks.

---

## Phase 0: Branch Setup

- [x] Create a new branch `modernize-ui` from the current `podfilter` branch: `git checkout -b modernize-ui`

## Phase 1: Visual Polish - Node Rendering (parallel_group: 1)

These tasks modify `app/src/node.js` and `app/src/bars.js`.

- [x] In `app/src/node.js`, add rounded corners to node boxes by replacing `drawRect` with `drawRoundedRect` (radius 4px) for the main node rectangle at line 104. Keep the top handle as a sharp rectangle so it sits flush at the top
- [x] In `app/src/node.js`, add a subtle inner shadow/glow effect to node boxes using a 1px lighter inner border line drawn 1px inside the main rectangle, using a color slightly brighter than `theme.secondaryColor`
- [x] In `app/src/node.js`, add a visual distinction for control-plane nodes: draw a small 3px-wide colored stripe (color `0xffaa44`) on the left edge of master node boxes to make them visually distinct from workers without relying only on layout position
- [x] In `app/src/bars.js`, add thin horizontal threshold lines at 50%, 80% and 100% capacity on the CPU and memory bars using `moveTo`/`lineTo` with a semi-transparent line (alpha 0.3) so users can quickly see utilization zones
- [x] In `app/src/bars.js`, add small text labels "C" and "M" (font size 7, ShareTechMono) below the CPU and memory bars respectively so users know which bar is which without hovering

## Phase 2: Visual Polish - Pod Rendering (parallel_group: 1)

These tasks modify `app/src/pod.js`.

- [x] In `app/src/pod.js`, replace the sharp `drawRect` for pod boxes (line 284) with `drawRoundedRect` (radius 2px) for a softer look. Also update the container sub-rectangles at line 262 to use `drawRoundedRect` with radius 1px
- [x] In `app/src/pod.js`, improve pod color scheme: change `Succeeded` color from `0xaaaaff` to `0x7799dd` (softer blue), `Running+Ready` from `0xaaffaa` to `0x66cc88` (richer green), `Pending` from `0xffffaa` to `0xf0c040` (warmer amber), and error/crash from `0xffaaaa` to `0xe06060` (clearer red). Update both the `lineStyle` and `beginFill` calls accordingly
- [x] In `app/src/pod.js`, add a small visual indicator for pods with resource limits set: draw a tiny 2px dot at the bottom-right corner of the pod box (position x=9, y=9) with color `0x88aaff` if cpu limit > 0 AND memory limit > 0. This helps identify pods without limits at a glance

## Phase 3: Visual Polish - Menu Bar & Tooltip (parallel_group: 1)

These tasks modify `app/src/app.js`, `app/src/selectbox.js`, and `app/src/tooltip.js`.

- [x] In `app/src/app.js` method `drawMenuBar()`, increase menu bar height from 28px to 32px and use `drawRoundedRect` for the search input box (radius 3px). Add a 1px bottom border line in a slightly brighter color than `secondaryColor` to visually separate the menu bar from the canvas
- [x] In `app/src/selectbox.js`, replace the triangle arrows with cleaner chevron shapes: use two lines forming a "< " and " >" shape instead of filled triangles. Use `moveTo`/`lineTo` with 2px line width instead of `beginFill` for the arrow shapes
- [x] In `app/src/selectbox.js`, add a subtle background highlight (fill with theme `primaryColor` at alpha 0.1) on the text box area to make it look more like a clickable control
- [x] In `app/src/tooltip.js`, add `drawRoundedRect` (radius 4px) instead of `drawRect` for the tooltip background. Add a 1px border using `lineStyle(1, 0xffffff, 0.2)` for a subtle edge definition

## Phase 4: Visual Polish - Cluster Header (parallel_group: 1)

These tasks modify `app/src/cluster.js`.

- [x] In `app/src/cluster.js`, replace the cluster border `drawRect` (line 157) with `drawRoundedRect` (radius 6px) and reduce border opacity to 0.6 for a softer cluster boundary
- [x] In `app/src/cluster.js`, improve the cluster top handle: add a small status indicator circle (radius 4px) at position x=width-12, y=7 that is green (`0x66cc88`) when `last_query_time` is fresh (< 10 seconds old), amber (`0xf0c040`) when stale (10-30 seconds), and red (`0xe06060`) when very stale (> 30 seconds). Use the `this.status` object which has `last_query_time` field

## Phase 5: Node Filtering by Name (parallel_group: 2)

These tasks add text-based node name filtering. Modify `app/src/node.js`, `app/src/app.js`, and `app/src/config.js`.

- [x] In `app/src/config.js`, add a `nodeFilterString` property initialized to `''` in the constructor. In `fromParams()`, parse it from `params.get('nodefilter') || ''`
- [x] In `app/src/app.js`, add a `nodeFilterString` instance variable in the constructor, initialized from `(params.get('nodefilter') && decodeURIComponent(params.get('nodefilter'))) || ''`
- [x] In `app/src/app.js`, add a method `nodeNameMatches(node, searchString)` that returns true if `node.name` includes `searchString` (case-insensitive using `.toLowerCase()` on both). If `searchString` is empty, return true
- [x] In `app/src/app.js`, add a method `nodeLabelMatches(node, query)` that parses `query` as `key=value` and returns true if `node.labels[key] === value`. If query does not contain `=`, delegate to `nodeNameMatches`
- [x] In `app/src/app.js`, add a method `applyNodeFilter()` that stores `this.nodeFilterString` in the URL hash under key `nodefilter` using `this.changeLocationHash('nodefilter', this.nodeFilterString)`, then calls `this.update()` to re-render
- [x] In `app/src/cluster.js`, in the `draw()` method, right after the existing `App.current.nodeFilterFn` check (line 94-96), add another filter: if `App.current.nodeFilterString` is not empty, call `App.current.nodeLabelMatches(node, App.current.nodeFilterString)` and skip the node (with `continue`) if it returns false
- [x] In `app/src/app.js` method `drawMenuBar()`, add a second search input box for node filtering at x=920, y=3, width=180, height=22 with a "N>" prompt (to distinguish it from the pod filter ">"). Draw it the same way as the pod search box. Store the text element as `this.nodeSearchText`
- [x] In `app/src/app.js`, in `registerEventListeners()`, modify the `downHandler` to support both search inputs: add a focus state variable `this.activeSearchField` (default: `'pod'`). When the user presses Tab, toggle between `'pod'` and `'node'`. When typing, append to `this.filterString` if active field is `'pod'`, or to `this.nodeFilterString` if active field is `'node'`. Call `this.filter()` or `this.applyNodeFilter()` accordingly. Same for Backspace
- [x] In `app/src/app.js`, visually indicate the active search field by drawing a blinking cursor (the existing `searchPrompt` ">" animation) only on the active field. Set the other prompt to static alpha 0.3

## Phase 6: Hide DaemonSet Pods (parallel_group: 2)

These tasks add the ability to hide DaemonSet pods. Modify `app/src/pod.js` and `app/src/app.js`.

- [x] In `app/src/pod.js`, add a new status filter function `showNonDaemonSet` that returns `false` if the pod has a label `controller-revision-hash` AND an ownerReference-style label pattern. Since pod data only has `labels`, check if pod labels contain BOTH `controller-revision-hash` and `pod-template-generation` keys (these are the two labels Kubernetes always adds to DaemonSet pods). Return `true` for all other pods
- [x] In `app/src/pod.js`, add the new filter to `ALL_STATUS_FILTERS` array as `{ text: 'HIDE: DaemonSets', value: showNonDaemonSet }` after the existing 'SHOW: NotReady' entry
- [x] Verify that the existing filter mechanism in `app/src/app.js` method `filter()` correctly applies this new status filter - it should work because the status filter is already applied to all pods at lines 149-153. No changes needed in `app.js` if the existing logic handles it (the filter returns false for pods to hide)

## Phase 7: Additional Pod Filters (parallel_group: 2)

These tasks add more useful pod visibility filters. Modify `app/src/pod.js`.

- [x] In `app/src/pod.js`, add a filter function `showNonKubeSystem` that returns `false` if `pod.namespace === 'kube-system'`. Add it to `ALL_STATUS_FILTERS` as `{ text: 'HIDE: kube-system', value: showNonKubeSystem }`
- [x] In `app/src/pod.js`, add a filter function `showFailed` that returns `true` only if `pod.phase !== 'Running' && pod.phase !== 'Succeeded'` (shows only problematic pods). Add it to `ALL_STATUS_FILTERS` as `{ text: 'SHOW: Failed', value: showFailed }`
- [x] In `app/src/pod.js`, add a filter function `showWithRestarts` that returns `true` only if any container in `pod.containers` has `restartCount > 0`. Add it to `ALL_STATUS_FILTERS` as `{ text: 'SHOW: Restarts', value: showWithRestarts }`

## Phase 8: Node Label Filtering via Dropdown (parallel_group: 3)

These tasks add a dropdown to filter nodes by common labels. Modify `app/src/node.js`.

- [x] In `app/src/node.js`, add a filter function `showOnlyControlPlane` that returns `true` only if `isMaster(node.labels)` is true. Add it to `ALL_NODES_FILTERS` as `{ text: 'SHOW: Control Plane', value: showOnlyControlPlane }`
- [x] In `app/src/node.js`, add a filter function `showOnlyReady` that returns `true` only if the node has a condition where `type === 'Ready'` and `status === 'True'`. Access this via `node.status.conditions` - if `conditions` is available, find the Ready condition. If conditions data is not available in the node object, always return `true`. Add it to `ALL_NODES_FILTERS` as `{ text: 'SHOW: Ready', value: showOnlyReady }`

## Phase 9: Pod Count Summary on Nodes (parallel_group: 3)

These tasks add a pod count indicator on each node. Modify `app/src/node.js`.

- [x] In `app/src/node.js`, in the `draw()` method, after calling `addPods()` (line 133), add a small pod count text showing "X/Y" where X is the number of currently displayed pods and Y is the total pod capacity from `this.node.status.capacity.pods`. Render it as a PIXI.Text with font size 8, ShareTechMono, positioned at x=widthOfNodePx-30, y=3 (inside the top handle, right-aligned). Use color `0x000000` (same as node name text)
- [x] In `app/src/node.js`, in the `draw()` method, if the number of running pods exceeds 80% of the pod capacity, change the pod count text color to `0xcc4400` (warning orange) to indicate the node is getting full

## Phase 10: Keyboard Shortcuts Help Panel (parallel_group: 3)

These tasks add a help overlay. Modify `app/src/app.js`.

- [x] In `app/src/app.js`, add a method `drawHelpPanel()` that creates a PIXI.Graphics overlay centered on screen (width 400, height 350) with a semi-transparent background (`beginFill(0x111122, 0.95)`, `drawRoundedRect` with radius 8px). Add PIXI.Text elements listing keyboard shortcuts: "Arrow keys: Pan view", "Page Up/Down: Fast pan", "Home: Reset position", "Scroll wheel: Zoom", "Type text: Filter pods", "Tab: Switch to node filter", "Backspace: Delete filter char", "?: Toggle this help". Store as `this.helpPanel`, add to `this.stage`, set `visible = false`
- [x] In `app/src/app.js`, in `registerEventListeners()` `downHandler`, add a case for `event.key === '?'` (with shift) that toggles `this.helpPanel.visible`. Make sure this does NOT append '?' to the filter string - check for this key BEFORE the general character handler

## Phase 11: Improved Tooltip Content (parallel_group: 3)

These tasks improve the information shown in tooltips. Modify `app/src/pod.js` and `app/src/node.js`.

- [x] In `app/src/pod.js`, in the `draw()` method mouseover handler, add the pod's age as a human-readable string. Calculate it as `Math.floor((Date.now() - new Date(this.pod.startTime).getTime()) / 1000)` seconds, then format as "Xd Xh Xm" (days/hours/minutes). Add it after the "Start Time" line as `'\nAge       : ' + ageString`
- [x] In `app/src/pod.js`, in the `draw()` method mouseover handler, add the pod's QoS class. Determine it from resources: if all containers have both cpu and memory limits AND requests, it's "Guaranteed". If no container has any request or limit, it's "BestEffort". Otherwise "Burstable". Add as `'\nQoS Class : ' + qosClass`
- [x] In `app/src/node.js`, in the `draw()` method mouseover handler (topHandle mouseover, line 108), add the node's roles. Extract roles from labels by finding all keys matching `node-role.kubernetes.io/*` and collecting the suffixes. Display as `'\nRoles: ' + roles.join(', ')` after the node name

## Phase 12: New Theme - Modern Dark (parallel_group: 4)

These tasks add a new modern-looking dark theme. Modify `app/src/themes.js`.

- [x] In `app/src/themes.js`, add a new `ModernDarkTheme` class extending `DefaultTheme` with `name = 'modern'`, `primaryColor = 0x4fc3f7` (light blue), `secondaryColor = 0x1a1a2e` (deep navy). In its `apply()` method, add a subtle contrast filter: create a `ColorMatrixFilter`, call `filter.contrast(1.1)` to slightly boost contrast. Register it with `new ModernDarkTheme().register()`
- [x] In `app/src/themes.js`, add a new `SolarizedTheme` class extending `DefaultTheme` with `name = 'solarized'`, `primaryColor = 0x268bd2` (solarized blue), `secondaryColor = 0x002b36` (solarized base03). No special filter needed, just `stage.filters = []`. Register it

## Phase 13: Smooth Animations Enhancement (parallel_group: 4)

These tasks improve existing animations. Modify `app/src/app.js` and `app/src/pod.js`.

- [x] In `app/src/pod.js`, in the `animateMove()` method, replace the linear movement with an ease-out curve. Change `this.position.x += time * Math.sign(deltaX)` to `this.position.x += deltaX * 0.15` and same for Y axis. This creates a smooth deceleration effect instead of constant-speed movement. Adjust the threshold from `Math.abs(deltaX) < 2` to `Math.abs(deltaX) < 0.5` for more precise final positioning
- [x] In `app/src/app.js`, in the `tick()` method, apply the same ease-out to the view container pan animation. Replace the complex movement logic (lines 581-586) with `this.viewContainer.x += deltaX * 0.12` and same for Y. Keep the snap-to-target threshold at `Math.abs(deltaX) < 2`

## Phase 14: Backend - Expose Node Conditions (parallel_group: 4)

This task ensures the backend sends node condition data needed for the "Ready" node filter. Modify `kube_ops_view/kubernetes.py`.

- [x] In `kube_ops_view/kubernetes.py`, in the function that queries node data, check if node conditions are already included in the node status data sent to the frontend. If `status.conditions` is NOT being sent, add it to the node dict by reading `node.obj["status"]["conditions"]` and including it as `"conditions"` in the status dict. If conditions are already included, no changes needed. Add a comment noting this is needed for the node Ready filter

## Phase 15: Tests (parallel_group: 5)

These tasks add tests. Tests MUST pass.

- [x] In `tests/test_mock.py`, add a test `test_mock_cluster_has_nodes()` that verifies mock cluster data contains at least one node with keys `name`, `labels`, `status`, and `pods`
- [x] In `tests/test_mock.py`, add a test `test_mock_cluster_pods_have_required_fields()` that iterates over all pods in all nodes of a mock cluster and asserts each pod has `name`, `namespace`, `phase`, `labels`, `containers` fields
- [x] In `tests/test_mock.py`, add a test `test_mock_cluster_node_status_has_capacity()` that verifies each node's `status` dict contains `capacity` and `allocatable` keys, and that `capacity` contains `cpu`, `memory`, and `pods`
- [x] Create a new file `tests/test_filters.py`. Since the filter functions in `app/src/pod.js` and `app/src/node.js` are JavaScript, this test should validate the Python mock data compatibility. Write a test `test_mock_pods_have_labels_for_filtering()` that checks mock pod data has a `labels` dict (needed for pod filtering). Write a test `test_mock_nodes_have_labels_for_filtering()` that checks mock node data has a `labels` dict (needed for node filtering)

## Phase 16: Build & Unit Test Validation

- [x] Run `cd /home/guillaume/perso/kube-ops-view/app && npm install && npm run build` and verify it completes with zero errors. If there are errors, fix them and re-run until clean
- [x] Run `cd /home/guillaume/perso/kube-ops-view && poetry install && poetry run pytest -v` and verify all tests pass. If any test fails, fix it and re-run until all pass
- [x] Run `cd /home/guillaume/perso/kube-ops-view/app && npm run lint` and fix any lint errors. If eslint is not configured for the new code patterns, that is acceptable - but there should be no errors on the existing eslint rules
- [x] Do a final review: verify all features from the podfilter branch still work by reading through `app/src/app.js` and confirming the filter(), update(), drawMenuBar() methods are intact and functional. Verify the menu bar SelectBox instances for sorting, theme, status filter, and node filter are all still present

## Phase 17: Browser Validation with Mock Mode

Start the application in mock mode and use browser automation to verify the UI renders correctly and features work. The app serves on `http://localhost:8080` and renders a full WebGL canvas. Since the UI is canvas-based (not DOM), browser validation focuses on: page loads without errors, canvas renders, and screenshots confirm visual output.

**How to start the mock server** (run in background, wait 3 seconds for startup):
```
cd /home/guillaume/perso/kube-ops-view && poetry run python -m kube_ops_view.main --mock --port 8080 &
sleep 3
```
**How to stop the mock server after tests**: `kill %1` or `pkill -f "kube_ops_view.main --mock"`

- [x] Start the mock server in background: `cd /home/guillaume/perso/kube-ops-view && poetry run python -m kube_ops_view.main --mock --port 8080 &` then wait 3 seconds for it to be ready
- [x] Use `agent-browser open http://localhost:8080` to open the application. Then use `agent-browser snapshot` to verify the page loaded (you should see a canvas element and the title "Kubernetes Operational View"). If the page shows an error or blank screen, there is a JavaScript runtime error that must be fixed
- [x] Use `agent-browser screenshot /tmp/kube-ops-view-default.png` to capture the default view. Verify visually that: nodes are rendered as rounded rectangles, pods are visible as small colored squares inside nodes, the menu bar is visible at the top with select boxes, and at least one cluster is displayed with its header
- [x] Use `agent-browser open http://localhost:8080#podfilter=hide` to test the pod filter mode. Use `agent-browser screenshot /tmp/kube-ops-view-podfilter.png` to capture this view
- [x] Use `agent-browser open http://localhost:8080#podfilter=grey` to test the grey filter mode. Use `agent-browser screenshot /tmp/kube-ops-view-greyfilter.png` to verify pods are visible with a desaturation effect when not matching a filter
- [x] Stop the mock server: `pkill -f "kube_ops_view.main --mock"` or `kill %1`
- [x] If any browser validation step revealed a blank screen, JS error, or rendering failure: fix the issue, rebuild with `cd app && npm run build`, restart the mock server, and re-test until the app renders correctly

## Phase 18: Final Commit

- [x] Commit all changes with message "feat: modernize UI with improved visuals, node name filtering, DaemonSet hiding, and new themes"
