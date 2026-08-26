import { Node, isMaster } from './node.js'
import { Pod } from './pod.js'
import App from './app.js'
const PIXI = require('pixi.js')

/**
 * Destroy a detached display object and everything it owns, EXCEPT Pods.
 *
 * Pods are cached in the ALL_PODS registry and deliberately reused across redraws
 * (that is what makes the move animation possible), so they must be detached and
 * left alive. Everything else — Node graphics, Bars, and their PIXI.Text objects,
 * each of which owns a canvas-backed GPU texture — is destroyed here; otherwise a
 * cluster of N nodes leaks ~5 textures per node on every SSE update.
 */
export function destroyDetached(displayObject) {
    if (!displayObject || displayObject._destroyed) {
        return
    }
    if (displayObject.pod) {
        // a Pod (or unassigned Pod): keep it, it is owned by the ALL_PODS registry
        return
    }
    for (const child of (displayObject.children || []).slice()) {
        displayObject.removeChild(child)
        destroyDetached(child)
    }
    displayObject.destroy({children: false, texture: true, baseTexture: true})
}

export default class Cluster extends PIXI.Graphics {
    constructor (cluster, status, tooltip, config) {
        super()
        this.cluster = cluster
        this.status = status
        this.tooltip = tooltip
        this.config = config
    }

    destroy(options) {
        if (this.tick) {
            PIXI.ticker.shared.remove(this.tick, this)
        }
        super.destroy(options)
    }

    pulsate(_time) {
        const v = Math.sin((PIXI.ticker.shared.lastTime % 1000) / 1000. * Math.PI)
        this.alpha = 0.4 + (v * 0.6)
        App.current.requestRender()
    }

    draw () {
        // Destroy the previous generation instead of merely detaching it: every redraw
        // rebuilds all Node/Bars objects, each carrying canvas-backed PIXI.Text textures
        // that would otherwise leak a GPU texture per node per update.
        for (const child of this.children.slice()) {
            this.removeChild(child)
            destroyDetached(child)
        }
        this.removeChildren()
        this.clear()
        const left = 10
        const top = 20
        const padding = 5
        let masterX = left
        let masterY = top
        let masterWidth = 0
        let masterHeight = 0
        let workerX = left
        let workerY = top
        let workerWidth = 0
        let workerHeight = 0
        const workerNodes = []

        let maxPodsInWorkers = 0
        let maxPodsInMasters = 0
        // get the largest number of pods (workers and masters)
        for (const n of Object.values(this.cluster.nodes)) {
            const podsInNode = Object.values(n.pods).length

            if (isMaster(n.labels)) {
                if (podsInNode >= maxPodsInMasters) {
                    maxPodsInMasters = podsInNode
                }
            } else {
                if (podsInNode >= maxPodsInWorkers) {
                    maxPodsInWorkers = podsInNode
                }
            }
        }

        // with maxPodsInWorkers we can calculate the size of all nodes in the cluster
        this.podsPerRowWorker = Math.max(
            App.current.defaultPodsPerRow,
            Math.ceil(Math.sqrt(maxPodsInWorkers))
        )
        this.podsPerRowMaster = Math.max(
            App.current.defaultPodsPerRow,
            Math.ceil(Math.sqrt(maxPodsInMasters))
        )

        this.widthOfWorkerNodePx = Math.max(
            App.current.defaultWidthOfNodePx,
            Math.floor(this.podsPerRowWorker * App.current.sizeOfPodPx + App.current.startDrawingPodsAt + 2)
        )
        this.widthOfMasterNodePx = Math.max(
            App.current.defaultWidthOfNodePx,
            Math.floor(this.podsPerRowMaster * App.current.sizeOfPodPx + App.current.startDrawingPodsAt + 2)
        )

        this.heightOfWorkerNodePx = Math.max(
            App.current.defaultHeightOfNodePx,
            Math.floor(this.podsPerRowWorker * App.current.sizeOfPodPx + App.current.heightOfTopHandlePx + (App.current.sizeOfPodPx * 2) + 2)
        )
        this.heightOfMasterNodePx = Math.max(
            App.current.defaultHeightOfNodePx,
            Math.floor(this.podsPerRowMaster * App.current.sizeOfPodPx + App.current.heightOfTopHandlePx + (App.current.sizeOfPodPx * 2) + 2)
        )

        const maxWidth = (window.innerWidth * (1/this.config.initialScale)) - (this.heightOfWorkerNodePx * 1.2)

        const sortedNodes = Object.values(this.cluster.nodes).sort(App.current.nodeSorterFn)
        for (const node of sortedNodes) {
            // Apply node filter - skip nodes that don't match the filter
            if (App.current.nodeFilterFn && !App.current.nodeFilterFn(node)) {
                continue
            }
            
            let nodeBox = null

            if (isMaster(node.labels)) {
                nodeBox = new Node(node, this, this.tooltip, this.podsPerRowMaster, this.widthOfMasterNodePx, this.heightOfMasterNodePx)
                nodeBox.draw()

                if (masterX > maxWidth) {
                    masterWidth = masterX
                    masterX = left
                    masterY += this.heightOfMasterNodePx + padding
                    masterHeight += this.heightOfMasterNodePx + padding
                }
                if (masterHeight == 0) {
                    masterHeight = this.heightOfMasterNodePx + padding
                }
                nodeBox.x = masterX
                nodeBox.y = masterY
                masterX += this.widthOfMasterNodePx + padding
            } else {
                nodeBox = new Node(node, this, this.tooltip, this.podsPerRowWorker, this.widthOfWorkerNodePx, this.heightOfWorkerNodePx)
                nodeBox.draw()

                if (workerX > maxWidth) {
                    workerWidth = workerX
                    workerX = left
                    workerY += this.heightOfWorkerNodePx + padding
                    workerHeight += this.heightOfWorkerNodePx + padding
                }
                workerNodes.push(nodeBox)
                if (workerHeight == 0) {
                    workerHeight = this.heightOfWorkerNodePx + padding
                }
                nodeBox.x = workerX
                nodeBox.y = workerY
                workerX += this.widthOfWorkerNodePx + padding
            }
            this.addChild(nodeBox)
        }
        for (const nodeBox of workerNodes) {
            nodeBox.y += masterHeight
        }

        /*
            Place unassigned pods to the right of the master nodes, or
            to the right of the worker nodes if there were no masters.
         */
        var unassignedX = masterX === left ? workerX : masterX

        for (const pod of Object.values(this.cluster.unassigned_pods)) {
            var podBox = Pod.getOrCreate(pod, this, this.tooltip)
            podBox.x = unassignedX
            podBox.y = masterY
            podBox.draw()
            this.addChild(podBox)
            unassignedX += 20
        }

        this.lineStyle(2, App.current.theme.primaryColor, 0.6)
        const width = Math.max(masterX, masterWidth, workerX, workerWidth, unassignedX)
        this.drawRoundedRect(0, 0, width, top + masterHeight + workerHeight, 6)

        const topHandle = this.topHandle = new PIXI.Graphics()
        topHandle.beginFill(App.current.theme.primaryColor, 1)
        topHandle.drawRect(0, 0, width, App.current.heightOfTopHandlePx)
        topHandle.endFill()
        topHandle.interactive = true
        topHandle.buttonMode = true
        const that = this
        topHandle.on('click', function(_event) {
            App.current.toggleCluster(that.cluster.id)
        })
        const text = new PIXI.Text(''.concat(this.cluster.api_server_url, ' (', this.cluster.id, ')'), {fontFamily: 'ShareTechMono', fontSize: 10, fill: 0x000000})
        text.x = 2
        text.y = 2
        topHandle.addChild(text)

        // Add status indicator circle
        const statusCircle = new PIXI.Graphics()
        const nowSeconds = Date.now() / 1000
        const lastQueryTime = (this.status && this.status.last_query_time) || 0
        // 0 means "never reported" — treat as stale rather than letting NaN comparisons
        // silently fall through to the red branch for a perfectly healthy cluster.
        const secondsSinceLastQuery = lastQueryTime ? nowSeconds - lastQueryTime : Infinity
        const theme = App.current.theme
        let statusColor = theme.statusError // very stale
        if (secondsSinceLastQuery < 10) {
            statusColor = theme.statusOk // fresh
        } else if (secondsSinceLastQuery < 30) {
            statusColor = theme.statusWarn // stale
        }
        statusCircle.beginFill(statusColor, 1)
        statusCircle.drawCircle(0, 0, 4)
        statusCircle.endFill()
        statusCircle.x = width - 12
        statusCircle.y = 7
        topHandle.addChild(statusCircle)

        this.addChild(topHandle)

        let newTick = null
        if (lastQueryTime && lastQueryTime < nowSeconds - 20) {
            newTick = this.pulsate
        }

        if (newTick && newTick != this.tick) {
            this.tick = newTick
            // important: only register new listener if it does not exist yet!
            // (otherwise we leak listeners)
            PIXI.ticker.shared.add(this.tick, this)
        } else if (!newTick && this.tick) {
            PIXI.ticker.shared.remove(this.tick, this)
            this.tick = null
            this.alpha = 1
            this.tint = 0xffffff
        }
    }

}
