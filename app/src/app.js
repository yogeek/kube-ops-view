import TooltipHTML from './components/tooltip-html.js'
import TopBar from './components/topbar.js'
import HelpModal from './components/help-modal.js'
import StatusBar from './components/status-bar.js'
import Cluster, {destroyDetached} from './cluster.js'
import {Pod, ALL_PODS, ALL_SORTS, ALL_STATUS_FILTERS} from './pod.js'
import {ALL_NODES_FILTERS, ALL_NODE_SORTS} from './node.js'
import {Theme, ALL_THEMES} from './themes.js'
import {DESATURATION_FILTER,ALPHA_FILTER} from './filters.js'
import {JSON_delta} from './vendor/json_delta.js'
import Config from './config.js'
import * as filterQuery from './filterquery.js'

const PIXI = require('pixi.js')

const addWheelListener = require('./vendor/addWheelListener')


export default class App {

    constructor(config) {
        const params = this.parseLocationHash()

        this.config = Config.fromParams(params)
        this.config.nodeLinkUrlTemplate = config['node_link_url_template']
        this.config.podLinkUrlTemplate = config['pod_link_url_template']
        this.config.route_prefix = config['route_prefix']

        // NOTE: parseLocationHash() already decoded these values.
        this.filterString = params.get('q') || ''
        this.nodeFilterString = params.get('nodefilter') || ''
        this.activeSearchField = 'pod'
        this.selectedClusters = new Set((params.get('clusters') || '').split(',').filter(x => x))
        this.seenPods = new Set()

        // check localStorage, use the first function as a default option
        const indexSorterFn = ALL_SORTS.findIndex(obj => obj.text === (localStorage.getItem('sorterFn') || ALL_SORTS[0].text))
        this.sorterFn = ALL_SORTS[Math.max(0, indexSorterFn)].value

        // statusFilterFn
        const indexStatusFilterFn = ALL_STATUS_FILTERS.findIndex(obj => obj.text === (localStorage.getItem('statusFilterFn') || ALL_STATUS_FILTERS[0].text))
        this.statusFilterFn = ALL_STATUS_FILTERS[Math.max(0, indexStatusFilterFn)].value

        // nodeFilterFn
        const indexNodeFilterFn = ALL_NODES_FILTERS.findIndex(obj => obj.text === (localStorage.getItem('nodeFilterFn') || ALL_NODES_FILTERS[0].text))
        this.nodeFilterFn = ALL_NODES_FILTERS[Math.max(0, indexNodeFilterFn)].value

        // nodeSorterFn
        const indexNodeSorterFn = ALL_NODE_SORTS.findIndex(obj => obj.text === (localStorage.getItem('nodeSorterFn') || ALL_NODE_SORTS[0].text))
        this.nodeSorterFn = ALL_NODE_SORTS[Math.max(0, indexNodeSorterFn)].value

        this.theme = Theme.get(localStorage.getItem('theme'))
        this.eventSource = null
        this.connectTime = null
        this.keepAliveTimer = null
        this.clusters = new Map()
        this.clusterStatuses = new Map()
        this.viewContainerTargetPosition = new PIXI.Point()
        this.bootstrapping = true
        // number of consecutive EventSource errors (used to decide reconnect strategy)
        this._errors = 0

        // --- Render scheduling ---------------------------------------------------
        // The scene is only re-rendered when something actually changed. Anything that
        // mutates the canvas calls requestRender(); running animations call it on every
        // frame, so rendering continues while they are active and stops when they end.
        this._needsRender = true
        this._lastRenderTime = 0
        // Cap the render rate. 30fps is indistinguishable for a monitoring dashboard
        // and halves the per-frame work while animations are running.
        this._minFrameMs = 1000 / 30
        // Safety net: even with no dirty flag, repaint occasionally so a missed
        // requestRender() can never leave a permanently stale screen.
        this._maxIdleMs = 500

        // Respect the OS "reduce motion" setting unless the user chose explicitly.
        const prefersReducedMotion = typeof window.matchMedia === 'function' &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const storedAnimations = localStorage.getItem('animationsEnabled')
        this.animationsEnabled = storedAnimations !== null
            ? storedAnimations !== '0'
            : !prefersReducedMotion
        // An explicit ?podfilter= in the URL always wins over the persisted preference,
        // otherwise a single click of the toggle would permanently break the documented
        // URL option for kiosk/dashboard setups.
        this.filterMode = params.has('podfilter')
            ? (this.config.filterMode === 'hide' ? 'hide' : 'grey')
            : (localStorage.getItem('filterMode') || 'hide')

        this.startDrawingPodsAt = 24
        this.defaultPodsPerRow = 6
        this.defaultWidthOfNodePx = 105
        this.defaultHeightOfNodePx = 115
        this.sizeOfPodPx = 13
        this.heightOfTopHandlePx = 15

        // Expose data for TopBar
        this.allSorts = ALL_SORTS
        this.allStatusFilters = ALL_STATUS_FILTERS
        this.allNodeFilters = ALL_NODES_FILTERS
        this.allNodeSorts = ALL_NODE_SORTS
        this.allThemeNames = Object.keys(ALL_THEMES)

        // HTML components (initialized in initialize())
        this._topBar = null
        this._helpModal = null
        this._statusBar = null
        this._tooltip = null
    }

    parseLocationHash() {
        // hash startswith #
        // NOTE: values are decoded here (and encoded once in changeLocationHash).
        // Decoding on read + encoding on write keeps the hash stable across reloads;
        // decoding at the call site instead would re-encode already-encoded values
        // and corrupt the filter a little more on every page load.
        const hash = document.location.hash.substring(1)
        const params = new Map()
        for (const pair of hash.split(';')) {
            // split on the FIRST '=' only: label filters legitimately contain '='
            const sepIdx = pair.indexOf('=')
            if (sepIdx > 0) {
                const key = pair.substring(0, sepIdx)
                const rawValue = pair.substring(sepIdx + 1)
                let value = rawValue
                try {
                    value = decodeURIComponent(rawValue)
                } catch (e) {
                    // malformed percent-encoding => fall back to the raw value
                }
                params.set(key, value)
            }
        }
        return params
    }

    changeLocationHash(key, value) {
        const params = this.parseLocationHash()
        params.set(key, value)
        const pairs = []
        for (const [k, v] of params) {
            if (v) {
                pairs.push(k + '=' + encodeURIComponent(v))
            }
        }

        const newHash = '#' + pairs.sort().join(';')
        // avoid redundant hash writes (each one re-parses + re-renders the URL)
        if (document.location.hash !== newHash) {
            document.location.hash = newHash
        }
    }

    nameMatches(pod, searchString) {
        const name = pod.name
        return name && name.includes(searchString)
    }

    nodeNameMatches(node, searchString) {
        if (!searchString) {
            return true
        }
        const name = node.name
        return name && name.toLowerCase().includes(searchString.toLowerCase())
    }

    labelMatches(pod, name, value) {
        const labels = pod.labels
        return labels && labels[name] === value
    }

    nodeLabelMatches(node, query) {
        if (!query) {
            return true
        }
        const sepIdx = query.indexOf('=')
        if (sepIdx < 0) {
            return this.nodeNameMatches(node, query)
        }
        // slice rather than split('=', 2): a label VALUE may itself contain '='
        const key = query.substring(0, sepIdx)
        const value = query.substring(sepIdx + 1)
        const labels = node.labels
        return Boolean(labels && labels[key] === value)
    }

    namespaceMatches(pod, value) {
        return pod.namespace === value
    }

    createMatchesFunctionForQuery(query) {
        if (query.startsWith('namespace=')) {
            // filter by namespace
            const value = query.substring('namespace='.length)
            return pod => this.namespaceMatches(pod, value)
        } else if (query.includes('=')) {
            // filter by label (a label VALUE may itself contain '=')
            const sepIdx = query.indexOf('=')
            const label = query.substring(0, sepIdx)
            const value = query.substring(sepIdx + 1)
            return pod => this.labelMatches(pod, label, value)
        }
        else {
            // filter by name
            return pod => this.nameMatches(pod, query)
        }
    }

    /**
     * Add or remove the "filtered out" display filter without discarding any other
     * filter that may be set on the element (e.g. BRIGHTNESS_FILTER on hover).
     */
    _setDisplayFilter(element, displayFilter, filteredOut) {
        const others = (element.filters || []).filter(f => f !== ALPHA_FILTER && f !== DESATURATION_FILTER)
        element.filters = filteredOut ? others.concat([displayFilter]) : others
    }


    filter() {
        const searchString = this.filterString
        // Update HTML search input to reflect keyboard-typed filters
        if (this._topBar) {
            this._topBar.updatePodSearch(searchString)
        }
        this.changeLocationHash('q', searchString)
        // unfiltered pods will be displayed differently depending on the filterMode param : hidden (alpha) or greyed (desaturated)
        const elementDisplayFilter = this.filterMode === 'hide' ? ALPHA_FILTER : DESATURATION_FILTER
        const matchesQuery = this.createMatchesFunctionForQuery(searchString)
        const searchActive = searchString !== ''

        // single traversal: apply the pod filters and compute node dimming together
        for (const cluster of this.viewContainer.children) {
            for (const node of cluster.children) {
                if (node.pod) { // node is actually an unassigned pod
                    const filteredOut = !matchesQuery(node.pod) || !this.statusFilterFn(node.pod)
                    this._setDisplayFilter(node, elementDisplayFilter, filteredOut)
                    continue
                }
                if (!node.node) {
                    continue
                }
                let hasVisiblePod = false
                let podCount = 0
                for (const pod of node.children) {
                    if (!pod.pod) {
                        continue
                    }
                    podCount++
                    const filteredOut = !matchesQuery(pod.pod) || !this.statusFilterFn(pod.pod)
                    this._setDisplayFilter(pod, elementDisplayFilter, filteredOut)
                    if (!filteredOut) {
                        hasVisiblePod = true
                    }
                }
                // Don't dim an empty node: it has nothing to match, so dimming it
                // wrongly suggests it was excluded by the search.
                node.alpha = (!searchActive || hasVisiblePod || podCount === 0) ? 1.0 : 0.25
            }
        }
        this.requestRender()
    }

    applyNodeFilter() {
        this.changeLocationHash('nodefilter', this.nodeFilterString)
        // Update HTML node search input to reflect keyboard-typed filters
        if (this._topBar) {
            this._topBar.updateNodeSearch(this.nodeFilterString)
        }
        const searchString = this.nodeFilterString
        const elementDisplayFilter = this.filterMode === 'hide' ? ALPHA_FILTER : DESATURATION_FILTER
        for (const cluster of this.viewContainer.children) {
            for (const node of cluster.children) {
                if (!node.node) { // not an actual node (unassigned pod)
                    continue
                }
                const filteredOut = Boolean(searchString) && !this.nodeLabelMatches(node.node, searchString)
                this._setDisplayFilter(node, elementDisplayFilter, filteredOut)
            }
        }
        this.requestRender()
    }

    /**
     * Apply the theme CSS class on <html>. Owned by App (not TopBar) so that it also
     * runs in dashboard mode, where no TopBar is created.
     */
    applyThemeClass(themeName) {
        const html = document.documentElement
        Array.from(html.classList).forEach(c => {
            if (c.startsWith('theme-')) html.classList.remove(c)
        })
        if (themeName && themeName !== 'default') {
            html.classList.add('theme-' + themeName)
        }
    }

    /** Resize the renderer to fill its container (the flex layout is authoritative). */
    _resizeRenderer() {
        if (!this.renderer) return
        const container = document.getElementById('canvas-container')
        if (!container) return
        const w = container.clientWidth || window.innerWidth
        const h = container.clientHeight || window.innerHeight
        if (w > 0 && h > 0) {
            this.renderer.resize(w, h)
            this.requestRender()
        }
    }

    initialize() {
        App.current = this

        if (!this.config.dashboardMode) {
            document.body.classList.remove('dashboard-mode')
        } else {
            document.body.classList.add('dashboard-mode')
        }

        // Theme the HTML chrome before anything else, and in every mode.
        this.applyThemeClass(this.theme.name)
        // Normalise a stale/unknown persisted theme so the select can never disagree.
        localStorage.setItem('theme', this.theme.name)

        // Initialize HTML components
        this._tooltip = new TooltipHTML()
        this.tooltip = this._tooltip  // used by cluster/node/pod/bars

        if (!this.config.dashboardMode) {
            this._topBar = new TopBar(this)
            this._topBar.create()
            this._statusBar = new StatusBar(this)
            this._statusBar.create()
        }

        this._helpModal = new HelpModal(this)
        this._helpModal.create()

        // Create the PIXI renderer
        const noWebGL = this.config.renderer === 'canvas'
        const canvasContainer = document.getElementById('canvas-container')

        // Opaque canvas whose background colour comes from the theme (matching the CSS
        // --bg-primary). NOTE: a transparent canvas also solves the "black canvas on a
        // themed page" problem, but it breaks stage-level ColorMatrix/CRT filters, which
        // then operate on premultiplied alpha and blow out the image.
        // resolution follows the display: hardcoding 2 renders 4x the pixels of a 1x
        // screen and then downsamples them away.
        const resolution = Math.min(window.devicePixelRatio || 1, 2)
        const renderer = PIXI.autoDetectRenderer(256, 256, {
            resolution: resolution,
            backgroundColor: this.theme.backgroundColor
        }, noWebGL)
        renderer.view.style.display = 'block'
        renderer.autoResize = true
        // Give the canvas an accessible name; the visualisation itself is described
        // by the live summary updated in update().
        renderer.view.setAttribute('role', 'img')
        renderer.view.setAttribute('aria-label', 'Kubernetes cluster visualisation')

        // Append canvas to the canvas container div
        canvasContainer.appendChild(renderer.view)
        this.renderer = renderer
        this._resizeRenderer()

        // Prefer ResizeObserver: it tracks the real container box (no magic numbers,
        // and it survives the mobile dynamic-URL-bar 100vh problem).
        if (typeof ResizeObserver === 'function') {
            this._resizeObserver = new ResizeObserver(() => this._resizeRenderer())
            this._resizeObserver.observe(canvasContainer)
        } else {
            window.addEventListener('resize', () => this._resizeRenderer())
        }

        // Create a container object called the `stage`
        this.stage = new PIXI.Container()

        this.registerEventListeners()
        setInterval(this.pruneUnavailableClusters.bind(this), 5 * 1000)

        if (this.config.reloadIntervalSeconds) {
            setTimeout(function () {
                location.reload(false)
            }, this.config.reloadIntervalSeconds * 1000)
        }
    }

    registerEventListeners() {
        /**
         * True when the target accepts text input, i.e. the keystroke is literally
         * meant to be typed and must never be repurposed as a shortcut.
         */
        function isTextEntry(target) {
            if (!target) return false
            const tag = target.tagName
            return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable
        }

        /**
         * True when the event target is a real interactive control (or lives inside the
         * HTML chrome). Those events belong to the browser / the chrome, not to the
         * canvas shortcut handler.
         */
        function isChromeTarget(target) {
            if (!target || target === document.body || !target.closest) {
                return false
            }
            if (target.closest('#top-bar, #status-bar, #tooltip, #help-modal')) {
                return true
            }
            const tag = target.tagName
            return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' ||
                tag === 'BUTTON' || tag === 'A' || target.isContentEditable ||
                target.hasAttribute('tabindex')
        }

        function downHandler(event) {
            // Escape always closes the help modal, wherever focus is.
            if (event.key === 'Escape') {
                if (this._helpModal && this._helpModal.isVisible) {
                    this._helpModal.hide()
                    event.preventDefault()
                }
                return
            }

            // While the modal is open, swallow everything else so keystrokes cannot
            // leak into the filters behind it. '?' still toggles it back off.
            if (this._helpModal && this._helpModal.isVisible) {
                if (event.key === '?') {
                    this.toggleHelpModal()
                    event.preventDefault()
                }
                return
            }

            // '?' opens help from anywhere except a text field — including when a
            // toolbar button or select has focus.
            if (event.key === '?' && !isTextEntry(event.target)) {
                this.toggleHelpModal()
                event.preventDefault()
                return
            }

            // Never steal keys from real controls: Tab must keep its native meaning
            // (otherwise the selects/toggles/help button become unreachable), and
            // Space/letters must reach the focused button or input.
            if (isChromeTarget(event.target)) {
                return
            }

            const panAmount = 20
            if (event.key == 'ArrowLeft') {
                this.viewContainerTargetPosition.x += panAmount
            }
            else if (event.key == 'ArrowRight') {
                this.viewContainerTargetPosition.x -= panAmount
            }
            if (event.key == 'ArrowUp') {
                this.viewContainerTargetPosition.y += panAmount
            }
            else if (event.key == 'ArrowDown') {
                this.viewContainerTargetPosition.y -= panAmount
            }
            if (event.key == 'PageUp') {
                this.viewContainerTargetPosition.y += window.innerHeight
            }
            else if (event.key == 'PageDown') {
                this.viewContainerTargetPosition.y -= window.innerHeight
            }
            else if (event.key == 'Home') {
                this.viewContainerTargetPosition.x = 20
                this.viewContainerTargetPosition.y = 20
            }
            else if (event.key === '/') {
                // '/' focuses the pod search (a conventional shortcut) instead of
                // hijacking Tab, which the browser needs for focus navigation.
                if (this._topBar) {
                    this._topBar.focusPodSearch()
                    event.preventDefault()
                }
            }
            else if (event.key && event.key.length == 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
                // Type-to-filter from the canvas always targets the pod filter; the node
                // filter is reached by focusing its input (click or Tab).
                this.activeSearchField = 'pod'
                this.filterString += event.key
                this.filter()
                event.preventDefault()
            }
            else if (event.key == 'Backspace') {
                this.filterString = this.filterString.slice(0, Math.max(0, this.filterString.length - 1))
                this.filter()
                event.preventDefault()
            }
        }

        var isDragging = false,
            prevX, prevY

        function mouseDownHandler(event) {
            // Only start a pan when the gesture begins on the canvas itself, otherwise
            // selecting text in a search box or in a pinned tooltip drags the whole view.
            if (event.target !== this.renderer.view) {
                return
            }
            if (event.button == 0 || event.button == 1) {
                prevX = event.clientX
                prevY = event.clientY
                isDragging = true
                this.renderer.view.style.cursor = 'move'
            }
        }

        function mouseMoveHandler(event) {
            if (!isDragging) {
                return
            }
            var dx = event.clientX - prevX
            var dy = event.clientY - prevY

            this.viewContainer.x += dx
            this.viewContainer.y += dy
            // stop any current move animation
            this.viewContainerTargetPosition.x = this.viewContainer.x
            this.viewContainerTargetPosition.y = this.viewContainer.y
            prevX = event.clientX
            prevY = event.clientY
            this.requestRender()
        }

        function mouseUpHandler(_event) {
            isDragging = false
            this.renderer.view.style.cursor = 'default'
        }

        function touchStartHandler(event) {
            if (event.target !== this.renderer.view) {
                return
            }
            if (event.touches.length == 1) {
                const touch = event.touches[0]
                prevX = touch.clientX
                prevY = touch.clientY
                isDragging = true
            }
        }

        function touchMoveHandler(event) {
            if (!isDragging) {
                return
            }
            if (event.touches.length == 1) {
                const touch = event.touches[0]
                var dx = touch.clientX - prevX
                var dy = touch.clientY - prevY

                this.viewContainer.x += dx
                this.viewContainer.y += dy
                // stop any current move animation
                this.viewContainerTargetPosition.x = this.viewContainer.x
                this.viewContainerTargetPosition.y = this.viewContainer.y
                prevX = touch.clientX
                prevY = touch.clientY
                this.requestRender()
            }
        }

        function touchEndHandler(_event) {
            isDragging = false
        }

        addEventListener('keydown', downHandler.bind(this), false)
        // mousedown/touchstart are gated on the canvas; move/up stay global so a drag
        // survives the pointer leaving the canvas.
        addEventListener('mousedown', mouseDownHandler.bind(this), false)
        addEventListener('mousemove', mouseMoveHandler.bind(this), false)
        addEventListener('mouseup', mouseUpHandler.bind(this), false)
        addEventListener('touchstart', touchStartHandler.bind(this), false)
        addEventListener('touchmove', touchMoveHandler.bind(this), false)
        addEventListener('touchend', touchEndHandler.bind(this), false)

        const that = this
        const interactionObj = new PIXI.interaction.InteractionData()

        function getLocalCoordinates(x, y) {
            return interactionObj.getLocalPosition(that.viewContainer, undefined, {x: x, y: y})
        }

        const minScale = 1 / 32
        const maxScale = 32

        function zoom(x, y, isZoomIn) {
            const direction = isZoomIn ? 1 : -1
            const factor = (1 + direction * 0.1)
            const newScale = Math.min(Math.max(that.viewContainer.scale.x * factor, minScale), maxScale)
            that.viewContainer.scale.set(newScale)

            // zoom around one point on ViewContainer
            const beforeTransform = getLocalCoordinates(x, y)
            that.viewContainer.updateTransform()
            const afterTransform = getLocalCoordinates(x, y)

            that.viewContainer.x += (afterTransform.x - beforeTransform.x) * newScale
            that.viewContainer.y += (afterTransform.y - beforeTransform.y) * newScale

            // stop any current move animation
            that.viewContainerTargetPosition.x = that.viewContainer.x
            that.viewContainerTargetPosition.y = that.viewContainer.y
            that.requestRender()
        }

        addWheelListener(this.renderer.view, function (e) {
            zoom(e.clientX, e.clientY, e.deltaY < 0)
        })
    }

    toggleHelpModal() {
        if (this._helpModal) {
            this._helpModal.toggle()
        }
    }

    draw() {
        // Destroy (not just detach) the previous scene graph, otherwise every theme
        // switch orphans the whole cluster/node/pod tree and its GPU textures.
        if (this.viewContainer) {
            this.stage.removeChild(this.viewContainer)
            // here pods ARE destroyed on purpose: the whole tree is rebuilt from the
            // cluster data, so the registry is dropped in the same step.
            this.viewContainer.destroy({children: true, texture: true, baseTexture: true})
            this.viewContainer = null
            for (const key of Object.keys(ALL_PODS)) {
                delete ALL_PODS[key]
            }
            // NOTE: seenPods is deliberately NOT cleared — these pods are already known,
            // and clearing it would replay the creation animation for all of them.
        }
        if (this.theme.unapply) {
            this.theme.unapply(this.stage)
        }
        this.stage.removeChildren()
        this.theme.apply(this.stage)

        const viewContainer = new PIXI.Container()
        viewContainer.scale.set(this.config.initialScale)
        viewContainer.x = 20
        viewContainer.y = 20
        this.viewContainerTargetPosition.x = viewContainer.x
        this.viewContainerTargetPosition.y = viewContainer.y
        this.stage.addChild(viewContainer)

        this.viewContainer = viewContainer
        this.requestRender()
    }

    animatePodCreation(originalPod, globalPosition) {
        const pod = new Pod(originalPod.pod, null, this.tooltip)
        pod.draw()
        pod.blendMode = PIXI.BLEND_MODES.ADD
        pod.interactive = false
        const targetPosition = globalPosition
        const angle = Math.random() * Math.PI * 2
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        const distance = Math.max(200, Math.random() * Math.min(this.renderer.width, this.renderer.height))
        pod.pivot.x = pod.width / 2
        pod.pivot.y = pod.height / 2
        pod.alpha = 0
        pod._progress = 0
        originalPod.visible = false
        const that = this
        const tick = function (t) {
            // The original pod may have been deleted while this animation was queued.
            if (originalPod._destroyed) {
                PIXI.ticker.shared.remove(tick)
                that.stage.removeChild(pod)
                pod.destroy()
                return
            }
            // progress goes from 0 to 1
            const progress = Math.min(1, pod._progress + (0.01 * t))
            const scale = 1 + ((1 - progress) * 140)
            pod._progress = progress
            pod.x = targetPosition.x + (distance * cos * (1 - progress))
            pod.y = targetPosition.y + (distance * sin * (1 - progress))
            pod.alpha = progress
            pod.rotation = progress * progress * Math.PI * 2
            pod.scale.set(scale)
            that.requestRender()
            if (progress >= 1) {
                PIXI.ticker.shared.remove(tick)
                that.stage.removeChild(pod)
                pod.destroy()
                originalPod.visible = true
            }
        }
        PIXI.ticker.shared.add(tick)
        this.stage.addChild(pod)
    }

    animatePodDeletion(originalPod, globalPosition) {
        const pod = new Pod(originalPod.pod, null, this.tooltip)
        pod.draw()
        pod.blendMode = PIXI.BLEND_MODES.ADD
        const globalCenter = new PIXI.Point(globalPosition.x + pod.width / 2, globalPosition.y + pod.height / 2)
        const blur = new PIXI.filters.BlurFilter(4)
        pod.filters = [blur]
        pod.position = globalPosition.clone()
        pod.alpha = 1
        pod._progress = 1
        originalPod.destroy()
        const that = this
        const tick = function (t) {
            // progress goes from 1 to 0
            const progress = Math.max(0, pod._progress - (0.02 * t))
            const scale = 1 + ((1 - progress) * 8)
            pod._progress = progress
            pod.alpha = progress
            pod.scale.set(scale)
            pod.position.set(globalCenter.x - pod.width / 2, globalCenter.y - pod.height / 2)
            that.requestRender()

            if (progress <= 0) {
                PIXI.ticker.shared.remove(tick)
                that.stage.removeChild(pod)
                pod.destroy()
            }
        }
        PIXI.ticker.shared.add(tick)
        this.stage.addChild(pod)
    }

    update() {
        // make sure we create a copy (this.clusters might get modified)
        const clusters = Array.from(this.clusters.entries()).sort().map(idCluster => idCluster[1])
        const that = this
        let changes = 0
        const podKeys = new Set()
        for (const cluster of clusters) {
            for (const node of Object.values(cluster.nodes)) {
                for (const pod of Object.values(node.pods)) {
                    podKeys.add(cluster.id + '/' + pod.namespace + '/' + pod.name)
                }
            }
            for (const pod of Object.values(cluster.unassigned_pods)) {
                podKeys.add(cluster.id + '/' + pod.namespace + '/' + pod.name)
            }
        }
        for (const key of Object.keys(ALL_PODS)) {
            const pod = ALL_PODS[key]
            if (!podKeys.has(key)) {
                // pod was deleted
                delete ALL_PODS[key]
                this.seenPods.delete(key)
                if (this.animationsEnabled && changes < 10) {
                    // NOTE: we need to do this BEFORE removeChildren()
                    // to get correct global coordinates
                    const globalPos = pod.toGlobal({x: 0, y: 0})
                    window.setTimeout(function () {
                        that.animatePodDeletion(pod, globalPos)
                    }, 100 * changes)
                } else {
                    pod.destroy()
                }
                changes++
            }
        }
        const clusterComponentById = {}
        for (const component of this.viewContainer.children) {
            clusterComponentById[component.cluster.id] = component
        }
        let y = 0
        const clusterIds = new Set()
        for (const cluster of clusters) {
            if (!this.selectedClusters.size || this.selectedClusters.has(cluster.id)) {
                clusterIds.add(cluster.id)
                const status = this.clusterStatuses.get(cluster.id)
                let clusterBox = clusterComponentById[cluster.id]
                if (!clusterBox) {
                    clusterBox = new Cluster(cluster, status, this.tooltip, this.config)
                    this.viewContainer.addChild(clusterBox)
                } else {
                    clusterBox.cluster = cluster
                    clusterBox.status = status
                }
                clusterBox.draw()
                clusterBox.x = 0
                clusterBox.y = y
                y += clusterBox.height + 10
            }
        }
        for (const component of this.viewContainer.children.slice()) {
            if (!clusterIds.has(component.cluster.id)) {
                // iterate over a COPY: removeChild() splices the live children array,
                // which would make a plain for..of skip the next element.
                this.viewContainer.removeChild(component)
                destroyDetached(component)
            }
        }
        this.filter()
        this.applyNodeFilter()

        // Update status bar cluster count
        if (this._statusBar) {
            this._statusBar.setClusterCount(clusters.length)
            this._statusBar.recordUpdate()
        }

        // Update page title with cluster count
        const clusterCount = clusters.length
        document.title = clusterCount > 0
            ? `KOV — ${clusterCount} cluster${clusterCount !== 1 ? 's' : ''}`
            : 'Kubernetes Operational View'

        // Keep the canvas' accessible name in sync so assistive tech gets at least a
        // summary of what the WebGL surface is showing.
        if (this.renderer && this.renderer.view) {
            let nodeCount = 0
            let podCount = 0
            for (const cluster of clusters) {
                for (const node of Object.values(cluster.nodes)) {
                    nodeCount++
                    podCount += Object.keys(node.pods).length
                }
            }
            this.renderer.view.setAttribute('aria-label',
                `Kubernetes cluster visualisation: ${clusterCount} clusters, ${nodeCount} nodes, ${podCount} pods`)
        }

        for (const key of Object.keys(ALL_PODS)) {
            const pod = ALL_PODS[key]
            if (!this.seenPods.has(key)) {
                // pod was created
                this.seenPods.add(key)
                if (!this.bootstrapping && this.animationsEnabled && changes < 10) {
                    const globalPos = pod.toGlobal({x: 0, y: 0})
                    window.setTimeout(function () {
                        that.animatePodCreation(pod, globalPos)
                    }, 100 * changes)
                }
                changes++
            }
        }
    }

    /**
     * Mark the scene as needing a repaint. Cheap and idempotent — call it from anywhere
     * that changes what the canvas should look like.
     */
    requestRender() {
        this._needsRender = true
    }

    tick(_time) {
        // Ease the view towards its target; keep painting while the pan is in flight.
        const deltaX = this.viewContainerTargetPosition.x - this.viewContainer.x
        const deltaY = this.viewContainerTargetPosition.y - this.viewContainer.y
        if (Math.abs(deltaX) < 2 && Math.abs(deltaY) < 2) {
            if (this.viewContainer.position.x !== this.viewContainerTargetPosition.x ||
                this.viewContainer.position.y !== this.viewContainerTargetPosition.y) {
                this.viewContainer.position.x = this.viewContainerTargetPosition.x
                this.viewContainer.position.y = this.viewContainerTargetPosition.y
                this._needsRender = true
            }
        } else {
            this.viewContainer.x += deltaX * 0.12
            this.viewContainer.y += deltaY * 0.12
            this._needsRender = true
        }

        const now = PIXI.ticker.shared.lastTime
        const sinceLast = now - this._lastRenderTime
        // Nothing changed and the idle backstop has not elapsed => skip the render
        // entirely. This is what keeps an idle cluster at ~0% CPU.
        if (!this._needsRender && sinceLast < this._maxIdleMs) {
            return
        }
        // Rate limit (applies to animation-driven repaints too)
        if (sinceLast < this._minFrameMs) {
            return
        }
        this._lastRenderTime = now
        this._needsRender = false
        this.renderer.render(this.stage)
    }

    changeSorting(text, newSortFunction) {
        this.sorterFn = newSortFunction
        localStorage.setItem('sorterFn', text)
        this.update()
    }

    changeStatusFilter(text, newStatusFilterFunction) {
        this.statusFilterFn = newStatusFilterFunction
        localStorage.setItem('statusFilterFn', text)
        this.update()
    }

    changeNodeFilter(text, newNodeFilterFunction) {
        this.nodeFilterFn = newNodeFilterFunction
        localStorage.setItem('nodeFilterFn', text)
        this.update()
    }

    changeNodeSorting(text, newNodeSortFunction) {
        this.nodeSorterFn = newNodeSortFunction
        localStorage.setItem('nodeSorterFn', text)
        this.update()
    }

    switchTheme(text, newTheme) {
        this.theme = Theme.get(newTheme)
        localStorage.setItem('theme', this.theme.name)
        // Apply CSS theme class (App-owned so it works in dashboard mode too)
        this.applyThemeClass(this.theme.name)
        // keep the canvas background in step with the page background
        if (this.renderer) {
            this.renderer.backgroundColor = this.theme.backgroundColor
        }
        this.draw()
        this.update()
    }

    toggleCluster(clusterId) {
        if (this.selectedClusters.has(clusterId)) {
            this.selectedClusters.delete(clusterId)
        } else {
            this.selectedClusters.add(clusterId)
        }
        this.changeLocationHash('clusters', Array.from(this.selectedClusters).join(','))
        // make sure we are updating our EventSource filter
        this.connect()
        this.update()
    }

    keepAlive() {
        if (this.keepAliveTimer != null) {
            clearTimeout(this.keepAliveTimer)
        }
        this.keepAliveTimer = setTimeout(this.connect.bind(this), this.config.keepAliveSeconds * 1000)
        if (this.connectTime != null) {
            const now = Date.now()
            if (now - this.connectTime > this.config.maxConnectionLifetimeSeconds * 1000) {
                // maximum connection lifetime exceeded => reconnect
                this.connect()
            }
        }
    }

    pruneUnavailableClusters() {
        let updateNeeded = false
        const nowSeconds = Date.now() / 1000
        for (const [clusterId, statusObj] of Array.from(this.clusterStatuses.entries())) {
            const lastQueryTime = statusObj.last_query_time || 0
            if (lastQueryTime < nowSeconds - this.config.maxDataAgeSeconds) {
                this.clusters.delete(clusterId)
                // also drop the status, otherwise this entry keeps matching forever and
                // forces a full scene rebuild every 5s for a cluster that is long gone
                this.clusterStatuses.delete(clusterId)
                updateNeeded = true
            } else if (lastQueryTime < nowSeconds - 20) {
                updateNeeded = true
            }
        }
        if (updateNeeded) {
            this.update()
        }
    }

    disconnect() {
        if (this.eventSource != null) {
            this.eventSource.close()
            this.eventSource = null
            this.connectTime = null
        }
        if (this._statusBar) {
            this._statusBar.setReconnecting()
        }
    }

    refreshLastQueryTime(clusterId) {
        let statusObj = this.clusterStatuses.get(clusterId)
        if (!statusObj) {
            statusObj = {}
        }
        statusObj.last_query_time = Date.now() / 1000
        this.clusterStatuses.set(clusterId, statusObj)
    }

    connect() {
        // first close the old connection
        this.disconnect()
        const that = this
        // NOTE: path must be relative to work with kubectl proxy out of the box
        let url = this.config.route_prefix + (this.config.route_prefix === '/' ? 'events' : '/events')
        const clusterIds = Array.from(this.selectedClusters).join(',')
        if (clusterIds) {
            url += '?cluster_ids=' + clusterIds
        }
        const eventSource = this.eventSource = new EventSource(url, {credentials: 'include'})
        this.keepAlive()
        eventSource.onerror = function (_event) {
            that._errors++
            if (that._statusBar) {
                that._statusBar.setError()
            }
            if (that._errors <= 1) {
                // immediately reconnect on first error
                that.connect()
            } else {
                // rely on keep-alive timer to reconnect
                that.disconnect()
            }
        }
        eventSource.addEventListener('clusterupdate', function (event) {
            that._errors = 0
            that.keepAlive()
            if (that._statusBar) {
                that._statusBar.setConnected()
            }
            const cluster = JSON.parse(event.data)
            const status = that.clusterStatuses.get(cluster.id)
            const nowSeconds = Date.now() / 1000
            if (status && status.last_query_time < nowSeconds - that.config.maxDataAgeSeconds) {
                // outdated data => ignore
            } else {
                that.clusters.set(cluster.id, cluster)
                that.update()
            }
        })
        eventSource.addEventListener('clusterdelta', function (event) {
            that._errors = 0
            that.keepAlive()
            if (that._statusBar) {
                that._statusBar.setConnected()
            }
            const data = JSON.parse(event.data)
            // we received some delta => we know that the cluster query succeeded!
            that.refreshLastQueryTime(data.cluster_id)
            let cluster = that.clusters.get(data.cluster_id)
            if (cluster && data.delta) {
                // deep copy cluster object (patch function mutates inplace!)
                cluster = JSON.parse(JSON.stringify(cluster))
                cluster = JSON_delta.patch(cluster, data.delta)
                that.clusters.set(cluster.id, cluster)
                that.update()
            }
        })
        eventSource.addEventListener('clusterstatus', function (event) {
            that._errors = 0
            that.keepAlive()
            if (that._statusBar) {
                that._statusBar.setConnected()
            }
            const data = JSON.parse(event.data)
            // Merge rather than replace: the payload may not carry last_query_time,
            // and losing it pins the cluster's freshness indicator to "very stale".
            const existing = that.clusterStatuses.get(data.cluster_id) || {}
            const merged = Object.assign({}, existing, data.status || {})
            if (!merged.last_query_time) {
                merged.last_query_time = existing.last_query_time || Date.now() / 1000
            }
            that.clusterStatuses.set(data.cluster_id, merged)
        })
        eventSource.addEventListener('bootstrapend', function (_event) {
            that._errors = 0
            that.keepAlive()
            that.bootstrapping = false
        })
        this.connectTime = Date.now()
    }

    run() {
        this.initialize()
        this.draw()
        // Defer opening the SSE stream by a tick: it is a long-lived request, and
        // starting it during parsing keeps the document's load event pending forever
        // (which breaks window.onload, synthetic monitoring and browser automation).
        setTimeout(() => this.connect(), 0)

        PIXI.ticker.shared.add(this.tick, this)
    }
}

// Exposed for debugging from the browser console and for acceptance checks.
App.filterQuery = filterQuery

module.exports = App
