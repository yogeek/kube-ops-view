import {Pod} from './pod.js'
import Bars from './bars.js'
import {parseResource} from './utils.js'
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
            key == 'master') {
            return true
        }
    }
}

const showOnlyWorkers = (node) => {
    if (isMaster(node.labels)) {
        return false
    }
    return true
}

const showOnlyControlPlane = (node) => {
    return isMaster(node.labels)
}

const showOnlyReady = (node) => {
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
        for (const key of Object.keys(this.node.status.capacity)) {
            resources[key] = {
                'capacity': parseResource(this.node.status.capacity[key]),
                'reserved': 0,
                'requested': 0,
                'used': 0
            }
            const allocatable = this.node.status.allocatable[key]
            if (allocatable) {
                resources[key]['reserved'] = resources[key]['capacity'] - parseResource(allocatable)
            }
        }
        if (this.node.usage) {
            for (const key of Object.keys(this.node.usage)) {
                resources[key]['used'] = parseResource(this.node.usage[key])
            }
        }
        let numberOfPods = 0
        for (const pod of Object.values(this.node.pods)) {
            numberOfPods++
            // do not account for completed jobs
            if (pod.phase != 'Succeeded') {
                for (const container of pod.containers) {
                    if (container.resources && container.resources.requests) {
                        for (const key of Object.keys(container.resources.requests)) {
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

        // there is about 2.83 letters per pod
        const roomForText = Math.floor(2.83 * this.podsPerRow)
        const ellipsizedNodeName = this.node.name.length > roomForText ? this.node.name.substring(0, roomForText).concat('…') : this.node.name
        const text = new PIXI.Text(ellipsizedNodeName, {fontFamily: 'ShareTechMono', fontSize: 10, fill: 0x000000})
        text.x = 2
        text.y = 2
        topHandle.addChild(text)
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
            nodeBox.beginFill(0xffaa44, 1)
            nodeBox.drawRect(0, 0, 3, this.heightOfNodePx)
            nodeBox.endFill()
        }
        topHandle.interactive = true
        topHandle.on('mouseover', function () {
            let s = nodeBox.node.name
            const roles = []
            for (const key of Object.keys(nodeBox.node.labels)) {
                if (key.startsWith('node-role.kubernetes.io/')) {
                    roles.push(key.substring('node-role.kubernetes.io/'.length))
                }
            }
            if (roles.length > 0) {
                s += '\nRoles: ' + roles.join(', ')
            }
            s += '\nLabels:'
            for (const key of Object.keys(nodeBox.node.labels).sort()) {
                s += '\n  ' + key + ': ' + nodeBox.node.labels[key]
            }
            nodeBox.tooltip.setText(s)
            nodeBox.tooltip.position = nodeBox.toGlobal(new PIXI.Point(0, App.current.heightOfTopHandlePx))
            nodeBox.tooltip.visible = true
        })
        topHandle.on('mouseout', function () {
            nodeBox.tooltip.visible = false
        })
        if (App.current.config.nodeLinkUrlTemplate !== null) {
            topHandle.buttonMode = true
            topHandle.on('click', function() {
                window.open(App.current.config.nodeLinkUrlTemplate.replace('{cluster}', nodeBox.cluster.cluster.id).replace('{name}', nodeBox.node.name), '_blank')
            })
        }
        const resources = this.getResourceUsage()
        const bars = new Bars(nodeBox, resources, nodeBox.tooltip)
        bars.x = 0
        bars.y = 1
        nodeBox.addChild(bars.draw())

        nodeBox.addPods(App.current.sorterFn)

        // Add pod count text showing X/Y (displayed/capacity)
        const displayedPods = Object.values(this.node.pods).filter(pod => pod.namespace !== 'kube-system').length
        const totalCapacity = this.node.status.capacity.pods
        const podCountText = new PIXI.Text(`${displayedPods}/${totalCapacity}`, {fontFamily: 'ShareTechMono', fontSize: 8, fill: 0x000000})
        podCountText.x = this.widthOfNodePx - 30
        podCountText.y = 3
        topHandle.addChild(podCountText)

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
