import {Pod} from './pod.js'
import Bars from './bars.js'
import {parseResource} from './utils.js'
import {hasTerm, toggleTerm} from './filterquery.js'
import App from './app'
const PIXI = require('pixi.js')

const brightenColor = (hexColor, factor = 0.3) => {
    const r = (hexColor >> 16) & 0xff
    const g = (hexColor >> 8) & 0xff
    const b = hexColor & 0xff
    const br = Math.min(255, Math.round(r + (255 - r) * factor))
    const bg = Math.min(255, Math.round(g + (255 - g) * factor))
    const bb = Math.min(255, Math.round(b + (255 - b) * factor))
    return (br << 16) | (bg << 8) | bb
}


export const isMaster = (labels) => {
    for (var key in labels) {
        // Check for various master/control-plane label variants
        if (key == 'node-role.kubernetes.io/control-plane' ||
            key == 'node-role.kubernetes.io/master' ||
            key == 'kubernetes.io/role' && labels[key] == 'master' ||
            // a plain "master" label only counts when it is actually truthy
            key == 'master' && labels[key] !== 'false') {
            return true
        }
    }
    return false
}

const showOnlyWorkers = (node) => {
    if (isMaster(node.labels)) {
        return false
    }
    return true
}

const showOnlyControlPlane = (node) => {
    return isMaster(node.labels) === true
}

const showOnlyReady = (node) => {
    // If the API did not send conditions we cannot tell — show the node rather than
    // silently hiding something that may well be healthy.
    if (!node.status || !node.status.conditions) {
        return true
    }
    for (let i = 0; i < node.status.conditions.length; i++) {
        if (node.status.conditions[i].type === 'Ready' && node.status.conditions[i].status === 'True') {
            return true
        }
    }
    return false
}

export const ALL_NODES_FILTERS = [
    {
        text: 'SHOW: All', value: function () { return true }
    },
    {
        text: 'SHOW: Workers', value: showOnlyWorkers
    },
    {
        text: 'SHOW: Control Plane', value: showOnlyControlPlane
    },
    {
        text: 'SHOW: Ready', value: showOnlyReady
    },
]

const sortNodesByName = (a, b) => (a.name || '').localeCompare(b.name || '')
const sortNodesByPodsDesc = (a, b) => Object.keys(b.pods).length - Object.keys(a.pods).length
const sortNodesByPodsAsc = (a, b) => Object.keys(a.pods).length - Object.keys(b.pods).length

export const ALL_NODE_SORTS = [
    { text: 'NODE: NAME', value: sortNodesByName },
    { text: 'NODE: PODS ↓', value: sortNodesByPodsDesc },
    { text: 'NODE: PODS ↑', value: sortNodesByPodsAsc },
]



export class Node extends PIXI.Graphics {
    constructor(node, cluster, tooltip, podsPerRow, widthOfNodePx, heightOfNodePx) {
        super()
        this.node = node
        this.cluster = cluster
        this.tooltip = tooltip
        this.podsPerRow = podsPerRow
        this.widthOfNodePx = widthOfNodePx
        this.heightOfNodePx = heightOfNodePx
    }

    getResourceUsage() {
        const resources = {}
        // capacity/allocatable are .get()-mapped server side and can legitimately be
        // null (NotReady node, node that never registered). Without these guards the
        // exception escapes Cluster.draw() -> App.update() and blanks the whole canvas.
        const status = this.node.status || {}
        const capacity = status.capacity || {}
        const allocatable = status.allocatable || {}
        for (const key of Object.keys(capacity)) {
            resources[key] = {
                'capacity': parseResource(capacity[key]),
                'reserved': 0,
                'requested': 0,
                'used': 0
            }
            if (allocatable[key]) {
                resources[key]['reserved'] = resources[key]['capacity'] - parseResource(allocatable[key])
            }
        }
        // Always present so downstream drawing code can rely on them
        for (const key of ['cpu', 'memory', 'pods']) {
            if (!resources[key]) {
                resources[key] = {'capacity': 0, 'reserved': 0, 'requested': 0, 'used': 0}
            }
        }
        if (this.node.usage) {
            for (const key of Object.keys(this.node.usage)) {
                if (resources[key]) {
                    resources[key]['used'] = parseResource(this.node.usage[key])
                }
            }
        }
        let numberOfPods = 0
        for (const pod of Object.values(this.node.pods)) {
            numberOfPods++
            // do not account for completed jobs
            if (pod.phase != 'Succeeded') {
                for (const container of pod.containers || []) {
                    if (container.resources && container.resources.requests) {
                        for (const key of Object.keys(container.resources.requests)) {
                            // a pod may request a resource the node does not report
                            // (e.g. nvidia.com/gpu, hugepages-*)
                            if (!resources[key]) {
                                continue
                            }
                            resources[key].requested += parseResource(container.resources.requests[key])
                        }
                    }
                }
            }
        }
        resources['pods'].requested = numberOfPods
        resources['pods'].used = numberOfPods
        return resources
    }

    draw() {
        const nodeBox = this
        const topHandle = new PIXI.Graphics()
        topHandle.beginFill(App.current.theme.primaryColor, 1)
        topHandle.drawRect(0, 0, this.widthOfNodePx, App.current.heightOfTopHandlePx)
        topHandle.endFill()

        // ── Pod count badge (single source of truth for "pods on this node") ──
        // Counts ALL pods, matching the capacity figure and the bars tooltip. A second,
        // differently-scoped counter used to be drawn by bars.js; it was removed because
        // two disagreeing "X/Y" labels on the same node are worse than none.
        const capacity = (this.node.status && this.node.status.capacity) || {}
        const podCount = Object.keys(this.node.pods).length
        const podCapacity = parseInt(capacity.pods) || 0
        const podCountLabel = podCapacity ? `${podCount}/${podCapacity}` : String(podCount)
        const podUsageRatio = podCapacity ? podCount / podCapacity : 0
        const badgeColor = podUsageRatio > 0.8 ? 0xcc4400 : 0x000000
        const podCountText = new PIXI.Text(podCountLabel, {fontFamily: 'ShareTechMono', fontSize: 9, fill: 0xffffff})
        const badgeW = podCountText.width + 6
        const badgeH = 11

        // Ellipsize the node name to the space actually left by the badge, so the two
        // never overlap (~2.83 characters fit per pod column).
        const charsPerPod = 2.83
        const pxPerChar = (this.widthOfNodePx - 4) / Math.max(1, charsPerPod * this.podsPerRow)
        const roomForText = Math.max(3, Math.floor((this.widthOfNodePx - badgeW - 9) / Math.max(1, pxPerChar)))
        const ellipsizedNodeName = this.node.name.length > roomForText ? this.node.name.substring(0, roomForText).concat('…') : this.node.name
        const text = new PIXI.Text(ellipsizedNodeName, {fontFamily: 'ShareTechMono', fontSize: 10, fill: 0x000000})
        text.x = 2
        text.y = 2
        topHandle.addChild(text)

        const badge = new PIXI.Graphics()
        badge.beginFill(badgeColor, 0.85)
        badge.drawRoundedRect(0, 0, badgeW, badgeH, 3)
        badge.endFill()
        podCountText.x = 3
        podCountText.y = 1
        badge.x = this.widthOfNodePx - badgeW - 3
        badge.y = 2
        badge.addChild(podCountText)
        topHandle.addChild(badge)

        nodeBox.addChild(topHandle)
        nodeBox.lineStyle(2, App.current.theme.primaryColor, 1)
        nodeBox.beginFill(App.current.theme.secondaryColor, 1)
        nodeBox.drawRoundedRect(0, 0, this.widthOfNodePx, this.heightOfNodePx, 4)
        nodeBox.endFill()

        // Draw inner shadow/glow border
        const innerGlowColor = brightenColor(App.current.theme.secondaryColor)
        nodeBox.lineStyle(1, innerGlowColor, 1)
        nodeBox.drawRect(1, 1, this.widthOfNodePx - 2, this.heightOfNodePx - 2)

        nodeBox.lineStyle(2, 0xaaaaaa, 1)

        // Add visual distinction for control-plane nodes
        if (isMaster(this.node.labels)) {
            nodeBox.beginFill(App.current.theme.controlPlaneAccent, 1)
            nodeBox.drawRect(0, 0, 3, this.heightOfNodePx)
            nodeBox.endFill()
        }
        topHandle.interactive = true
        topHandle.on('mouseover', function () {
            // Set label filter callback so ⊕ buttons add to node filter
            nodeBox.tooltip.setLabelFilter && nodeBox.tooltip.setLabelFilter({
                onToggle: (labelStr) => {
                    App.current.nodeFilterString = toggleTerm(App.current.nodeFilterString, labelStr)
                    // applyNodeFilter() already syncs the input via TopBar.updateNodeSearch
                    App.current.applyNodeFilter()
                },
                isActive: (labelStr) => hasTerm(App.current.nodeFilterString, labelStr)
            })
            let s = nodeBox.node.name
            const labels = nodeBox.node.labels || {}
            const roles = []
            for (const key of Object.keys(labels)) {
                if (key.startsWith('node-role.kubernetes.io/')) {
                    roles.push(key.substring('node-role.kubernetes.io/'.length))
                }
            }
            if (roles.length > 0) {
                s += '\nRoles: ' + roles.join(', ')
            }
            const labelKeys = Object.keys(labels).sort()
            if (labelKeys.length) {
                s += '\nLabels:'
                for (const key of labelKeys) {
                    s += '\n  ' + key + ': ' + labels[key]
                }
            }
            nodeBox.tooltip.setText(s)
            if (App.current.config.nodeLinkUrlTemplate !== null) {
                const url = App.current.config.nodeLinkUrlTemplate
                    .replace('{cluster}', encodeURIComponent(nodeBox.cluster.cluster.id))
                    .replace('{name}', encodeURIComponent(nodeBox.node.name))
                nodeBox.tooltip.appendLink(url, 'Open node')
            }
            nodeBox.tooltip.showAtCursor()
            nodeBox.tooltip.visible = true
        })
        topHandle.on('mouseout', function () {
            nodeBox.tooltip.onSourceMouseLeave ? nodeBox.tooltip.onSourceMouseLeave() : (nodeBox.tooltip.visible = false)
        })
        // Click pins the tooltip for reading/copy-paste
        topHandle.buttonMode = true
        topHandle.on('click', function() {
            nodeBox.tooltip.pin()
        })
        const resources = this.getResourceUsage()
        const bars = new Bars(nodeBox, resources, nodeBox.tooltip)
        bars.x = 0
        bars.y = 1
        nodeBox.addChild(bars.draw())

        nodeBox.addPods(App.current.sorterFn)

        return nodeBox
    }

    addPods(sorterFn) {
        const nodeBox = this
        const px = App.current.startDrawingPodsAt
        const py = App.current.heightOfTopHandlePx + 5
        let podsCounter = 0
        let podsKubeSystemCounter = 0
        const pods = Object.values(this.node.pods).sort(sorterFn)
        for (const pod of pods) {
            if (pod.namespace != 'kube-system') {
                const podBox = Pod.getOrCreate(pod, this.cluster, this.tooltip)
                podBox.movePodTo(
                    new PIXI.Point(
                        // we have a room for this.cluster.podsPerRow pods
                        px + (App.current.sizeOfPodPx * (podsCounter % this.podsPerRow)),
                        // we just count when to get to another row
                        py + (App.current.sizeOfPodPx * Math.floor(podsCounter / this.podsPerRow))
                    )
                )
                nodeBox.addChild(podBox.draw())
                podsCounter++
            } else {
                // kube-system pods
                const podBox = Pod.getOrCreate(pod, this.cluster, this.tooltip)
                podBox.movePodTo(
                    new PIXI.Point(
                        // we have a room for this.cluster.podsPerRow pods
                        px + (App.current.sizeOfPodPx * (podsKubeSystemCounter % this.podsPerRow)),
                        // like above (for not kube-system pods), but we count from the bottom
                        this.heightOfNodePx - App.current.sizeOfPodPx - 2 - (App.current.sizeOfPodPx * Math.floor(podsKubeSystemCounter / this.podsPerRow))
                    )
                )
                nodeBox.addChild(podBox.draw())
                podsKubeSystemCounter++
            }
        }
    }
}
