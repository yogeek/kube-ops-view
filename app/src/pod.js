const PIXI = require('pixi.js')
import App from './app.js'
import {FACTORS, getBarColor, podResource, parseResource} from './utils.js'
import {hasTerm, toggleTerm} from './filterquery.js'
import {BRIGHTNESS_FILTER} from './filters.js'

const ALL_PODS = {}

/**
 * Kubernetes QoS class.
 *  - Guaranteed: every container sets cpu+memory requests AND limits, and requests == limits
 *  - BestEffort: no container sets any request or limit
 *  - Burstable:  anything else
 */
const getQoSClass = (containers) => {
    if (!containers || containers.length === 0) {
        return 'BestEffort'
    }

    const count = (obj) => (obj && typeof obj === 'object') ? Object.keys(obj).length : 0

    let hasAnyRequestOrLimit = false
    for (const container of containers) {
        if (container.resources &&
            (count(container.resources.requests) > 0 || count(container.resources.limits) > 0)) {
            hasAnyRequestOrLimit = true
            break
        }
    }

    if (!hasAnyRequestOrLimit) {
        return 'BestEffort'
    }

    for (const container of containers) {
        if (!container.resources) {
            return 'Burstable'
        }
        const requests = container.resources.requests || {}
        const limits = container.resources.limits || {}
        if (!requests.cpu || !requests.memory || !limits.cpu || !limits.memory) {
            return 'Burstable'
        }
        // Guaranteed additionally requires requests to EQUAL limits — comparing the
        // parsed values so that e.g. "1" and "1000m" compare equal.
        if (parseResource(requests.cpu) !== parseResource(limits.cpu) ||
            parseResource(requests.memory) !== parseResource(limits.memory)) {
            return 'Burstable'
        }
    }

    return 'Guaranteed'
}

const showNotReady = (pod) => {
    if (pod.phase == 'Succeeded') {
        return false
    }
    const containers = pod.containers || []
    for (let index = 0; index < containers.length; index++) {
        if (!containers[index].ready) {
            return true
        }
    }
    return false
}

const showNonDaemonSet = (pod) => {
    // Hide pods that are DaemonSet pods
    // DaemonSet pods have both 'controller-revision-hash' and 'pod-template-generation' labels
    const labels = pod.labels || {}
    const hasControllerRevisionHash = 'controller-revision-hash' in labels
    const hasPodTemplateGeneration = 'pod-template-generation' in labels
    return !(hasControllerRevisionHash && hasPodTemplateGeneration)
}

const showNonKubeSystem = (pod) => {
    return pod.namespace !== 'kube-system'
}

// Only genuinely broken pods. NOTE: 'Pending' is deliberately excluded — a pod that is
// merely being scheduled is not a failure, and including it made this filter match
// almost everything on a busy cluster.
const showFailed = (pod) => {
    return pod.phase === 'Failed' || pod.phase === 'Unknown'
}

const showWithRestarts = (pod) => {
    const containers = pod.containers || []
    for (let index = 0; index < containers.length; index++) {
        if (containers[index].restartCount > 0) {
            return true
        }
    }
    return false
}

const ALL_STATUS_FILTERS = [
    {
        text: 'SHOW: All', value: function () { return true }
    },
    {
        text: 'SHOW: NotReady', value: showNotReady
    },
    {
        text: 'HIDE: DaemonSets', value: showNonDaemonSet
    },
    {
        text: 'HIDE: kube-system', value: showNonKubeSystem
    },
    {
        text: 'SHOW: Failed', value: showFailed
    },
    {
        text: 'SHOW: Restarts', value: showWithRestarts
    },
]

const sortByName = (a, b) => {
    // https://github.com/hjacobs/kube-ops-view/issues/103
    // *.name might be undefined
    return (a.name || '').localeCompare(b.name || '')
}

// startTime may be missing ("" from the API, or absent in mock data). Date.parse then
// yields NaN, which makes a naive comparator non-antisymmetric and lets V8's sort
// produce an arbitrary order (pods visibly shuffling between updates).
const podStartMillis = (pod) => {
    const t = Date.parse(pod && pod.startTime)
    return Number.isNaN(t) ? 0 : t
}

const sortByAge = (a, b) => podStartMillis(a) - podStartMillis(b)

const sortByMemory = (a, b) => {
    const aMem = podResource('memory')(a.containers, 'usage')
    const bMem = podResource('memory')(b.containers, 'usage')
    return bMem - aMem
}

const sortByCPU = (a, b) => {
    const aCpu = podResource('cpu')(a.containers, 'usage')
    const bCpu = podResource('cpu')(b.containers, 'usage')
    return bCpu - aCpu
}

const sortByStatus = (a, b) => {
    // phase may be null (the API uses .get("phase")) — localeCompare would throw
    return (a.phase || '').localeCompare(b.phase || '')
}

const formatAge = (startTime) => {
    if (!startTime) {
        return 'unknown'
    }
    const startMillis = Date.parse(startTime)
    if (Number.isNaN(startMillis)) {
        return 'unknown'
    }
    const seconds = Math.max(0, Math.floor((Date.now() - startMillis) / 1000))
    const days = Math.floor(seconds / 86400)
    const hours = Math.floor((seconds % 86400) / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    if (days > 0) {
        return days + 'd ' + hours + 'h'
    }
    if (hours > 0) {
        return hours + 'h ' + minutes + 'm'
    }
    return minutes + 'm'
}


const ALL_SORTS = [
    {
        text: 'SORT: NAME', value: sortByName
    },
    {
        text: 'SORT: AGE', value: sortByAge
    },
    {
        text: 'SORT: MEMORY', value: sortByMemory
    },
    {
        text: 'SORT: CPU', value: sortByCPU
    },
    {
        text: 'SORT: STATUS', value: sortByStatus
    }
]

export {ALL_PODS, ALL_SORTS, ALL_STATUS_FILTERS}

export class Pod extends PIXI.Graphics {

    constructor(pod, cluster, tooltip) {
        super()
        this.pod = pod
        this.cluster = cluster
        this.tooltip = tooltip
        this.tick = null
        this._progress = 1
        this._targetPosition = null

        if (cluster) {
            ALL_PODS[cluster.cluster.id + '/' + pod.namespace + '/' + pod.name] = this
        }
    }

    destroy() {
        if (this.tick) {
            PIXI.ticker.shared.remove(this.tick, this)
        }
        PIXI.ticker.shared.remove(this.animateMove, this)
        // PIXI v4 does not destroy children by default — the `cross` Graphics added for
        // deleted pods would otherwise leak.
        super.destroy({children: true})
    }

    animateMove(_time) {
        const deltaX = this._targetPosition.x - this.position.x
        const deltaY = this._targetPosition.y - this.position.y
        if (Math.abs(deltaX) < 0.5 && Math.abs(deltaY) < 0.5) {
            this.position = this._targetPosition
            PIXI.ticker.shared.remove(this.animateMove, this)
        } else {
            this.position.x += deltaX * 0.15
            this.position.y += deltaY * 0.15
        }
        App.current.requestRender()
    }

    movePodTo(targetPosition) {
        if (!this._targetPosition) {
            // just set coords
            this.position = this._targetPosition = targetPosition
        } else if (!this._targetPosition.equals(targetPosition)) {
            // animate moving to new position
            this._targetPosition = targetPosition
            PIXI.ticker.shared.add(this.animateMove, this)
        }
    }

    getResourceUsage() {

        const podCpu = podResource('cpu')
        const podMem = podResource('memory')

        const cpuLimits = podCpu(this.pod.containers, 'limits')
        const cpuUsage = podCpu(this.pod.containers, 'usage')
        const cpuRequests = podCpu(this.pod.containers, 'requests')

        const memLimits = podMem(this.pod.containers, 'limits')
        const memUsage = podMem(this.pod.containers, 'usage')
        const memRequests = podMem(this.pod.containers, 'requests')

        return {
            memory: {
                limit: memLimits,
                requested: memRequests,
                used: memUsage
            },
            cpu: {
                limit: cpuLimits,
                requested: cpuRequests,
                used: cpuUsage
            }
        }
    }

    static getOrCreate(pod, cluster, tooltip) {
        const existingPod = ALL_PODS[cluster.cluster.id + '/' + pod.namespace + '/' + pod.name]
        if (existingPod) {
            existingPod.pod = pod
            existingPod.clear()
            return existingPod
        } else {
            return new Pod(pod, cluster, tooltip)
        }
    }

    pulsate(_time) {
        const v = Math.sin((PIXI.ticker.shared.lastTime % 1000) / 1000. * Math.PI)
        this.alpha = v * this._progress
        App.current.requestRender()
    }

    crashing(_time) {
        const v = Math.sin((PIXI.ticker.shared.lastTime % 1000) / 1000. * Math.PI)
        // Pulse from white towards the theme's error colour rather than a hardcoded red,
        // so the animation stays visible on greyscale/high-contrast themes.
        const target = App.current.theme.statusError
        const r = ((target >> 16) & 0xff) / 255
        const g = ((target >> 8) & 0xff) / 255
        const b = (target & 0xff) / 255
        this.tint = PIXI.utils.rgb2hex([1 - (1 - r) * v, 1 - (1 - g) * v, 1 - (1 - b) * v])
        App.current.requestRender()
    }

    terminating(_time) {
        const v = Math.sin(((1000 + PIXI.ticker.shared.lastTime) % 1000) / 1000. * Math.PI)
        this.cross.alpha = v
        App.current.requestRender()
    }

    draw() {

        let ready = 0
        let running = 0
        let restarts = 0
        for (const container of this.pod.containers) {
            if (container.ready) {
                ready++
            }
            if (container.state && container.state.running) {
                running++
            }
            restarts += container.restartCount || 0
        }
        const allReady = ready >= this.pod.containers.length
        const allRunning = running >= this.pod.containers.length
        const resources = this.getResourceUsage()

        let newTick = null

        const podBox = this
        const qosClass = getQoSClass(this.pod.containers)
        podBox.interactive = true
        podBox.on('mouseover', function () {
            podBox.filters = (podBox.filters || []).filter(x => x != BRIGHTNESS_FILTER).concat([BRIGHTNESS_FILTER])
            App.current.requestRender()
            // Set label filter callback so ⊕ buttons add to pod filter
            this.tooltip.setLabelFilter && this.tooltip.setLabelFilter({
                onToggle: (labelStr) => {
                    App.current.filterString = toggleTerm(App.current.filterString, labelStr)
                    // filter() already syncs the search input via TopBar.updatePodSearch
                    App.current.filter()
                },
                isActive: (labelStr) => hasTerm(App.current.filterString, labelStr)
            })
            let s = this.pod.name
            s += '\nNamespace : ' + this.pod.namespace
            s += '\nStatus    : ' + (this.pod.phase || 'Unknown') + ' (' + ready + '/' + this.pod.containers.length + ' ready)'
            if (this.pod.startTime) {
                s += '\nStart Time: ' + this.pod.startTime
            }
            s += '\nAge       : ' + formatAge(this.pod.startTime)
            s += '\nQoS Class : ' + qosClass
            const labelKeys = Object.keys(this.pod.labels || {}).sort().filter(k => k !== 'pod-template-hash')
            if (labelKeys.length) {
                s += '\nLabels    :'
                for (const key of labelKeys) {
                    s += '\n  ' + key + ': ' + this.pod.labels[key]
                }
            }
            if (this.pod.containers.length) {
                s += '\nContainers:'
                for (const container of this.pod.containers) {
                    s += '\n  ' + container.name + ': '
                    let stateText = ''
                    if (container.state) {
                        const key = Object.keys(container.state)[0]
                        if (key) {
                            stateText = key
                            if (container.state[key] && container.state[key].reason) {
                                // "CrashLoopBackOff"
                                stateText += ': ' + container.state[key].reason
                            }
                        }
                    }
                    s += stateText || 'unknown'
                    if (container.restartCount) {
                        s += ' (' + container.restartCount + ' restarts)'
                    }
                }
            }
            s += '\nCPU:'
            s += '\n  Requested: ' + (resources.cpu.requested / FACTORS.m).toFixed(0) + ' m'
            s += '\n  Limit:     ' + (resources.cpu.limit / FACTORS.m).toFixed(0) + ' m'
            s += '\n  Used:      ' + (resources.cpu.used / FACTORS.m).toFixed(0) + ' m'
            s += '\nMemory:'
            s += '\n  Requested: ' + (resources.memory.requested / FACTORS.Mi).toFixed(0) + ' MiB'
            s += '\n  Limit:     ' + (resources.memory.limit / FACTORS.Mi).toFixed(0) + ' MiB'
            s += '\n  Used:      ' + (resources.memory.used / FACTORS.Mi).toFixed(0) + ' MiB'

            this.tooltip.setText(s)
            if (App.current.config.podLinkUrlTemplate !== null) {
                const url = App.current.config.podLinkUrlTemplate
                    .replace('{cluster}', encodeURIComponent(this.cluster.cluster.id))
                    .replace('{namespace}', encodeURIComponent(this.pod.namespace))
                    .replace('{name}', encodeURIComponent(this.pod.name))
                this.tooltip.appendLink(url, 'Open pod')
            }
            this.tooltip.showAtCursor()
            this.tooltip.visible = true
        })
        podBox.on('mouseout', function () {
            podBox.filters = (podBox.filters || []).filter(x => x != BRIGHTNESS_FILTER)
            App.current.requestRender()
            this.tooltip.onSourceMouseLeave ? this.tooltip.onSourceMouseLeave() : (this.tooltip.visible = false)
        })
        // Click pins the tooltip for reading/copy-paste
        podBox.buttonMode = true
        podBox.on('click', function() {
            this.tooltip.pin()
        })
        podBox.lineStyle(1, App.current.theme.primaryColor, 1)
        const w = 10 / this.pod.containers.length
        for (let i = 0; i < this.pod.containers.length; i++) {
            podBox.drawRoundedRect(i * w, 0, w, 10, 1)
        }
        let color
        const theme = App.current.theme
        if (this.pod.phase == 'Succeeded') {
            // completed Job
            color = theme.statusInfo
        } else if (this.pod.phase == 'Running' && allReady) {
            color = theme.statusOk
        } else if (this.pod.phase == 'Running' && allRunning && !allReady) {
            // all containers running, but some not ready (readinessProbe)
            newTick = this.pulsate
            color = theme.statusOk
        } else if (this.pod.phase == 'Pending') {
            newTick = this.pulsate
            color = theme.statusWarn
        } else {
            // CrashLoopBackOff, ImagePullBackOff or other unknown state
            newTick = this.crashing
            color = theme.statusError
        }
        podBox.lineStyle(2, color, 1)
        podBox.beginFill(color, 0.2)
        podBox.drawRoundedRect(0, 0, 10, 10, 2)
        if (this.pod.deleted) {
            if (!this.cross) {
                const cross = new PIXI.Graphics()
                cross.lineStyle(3, App.current.theme.statusError, 1)
                cross.moveTo(0, 0)
                cross.lineTo(10, 10)
                cross.moveTo(10, 0)
                cross.lineTo(0, 10)
                cross.pivot.x = 5
                cross.pivot.y = 5
                cross.x = 5
                cross.y = 5
                cross.blendMode = PIXI.BLEND_MODES.ADD
                this.addChild(cross)
                this.cross = cross
            }
            newTick = this.terminating
        }

        if (restarts) {
            this.lineStyle(2, App.current.theme.statusWarn, 1)
            for (let i = 0; i < Math.min(restarts, 4); i++) {
                this.moveTo(10, i * 3 - 1)
                this.lineTo(10, i * 3 + 1)
            }
        }

        if (newTick && newTick != this.tick) {
            // remove the previous animation first, otherwise switching between e.g.
            // pulsate and crashing leaves BOTH registered on the shared ticker
            if (this.tick) {
                PIXI.ticker.shared.remove(this.tick, this)
            }
            this.tick = newTick
            PIXI.ticker.shared.add(this.tick, this)
        } else if (!newTick && this.tick) {
            PIXI.ticker.shared.remove(this.tick, this)
            this.tick = null
            this.alpha = this._progress
            this.tint = 0xffffff
        }

        // CPU
        const scaleCpu = Math.max(resources.cpu.requested, resources.cpu.limit, resources.cpu.used) / 8
        const scaledCpuReq = resources.cpu.requested !== 0 && scaleCpu !== 0 ? resources.cpu.requested / scaleCpu : 0
        const scaledCpuUsed = resources.cpu.used !== 0 && scaleCpu !== 0 ? resources.cpu.used / scaleCpu : 0
        podBox.lineStyle()
        podBox.beginFill(getBarColor(resources.cpu.requested, resources.cpu.limit), 1)
        podBox.drawRect(1, 9 - scaledCpuReq, 1, scaledCpuReq)
        podBox.beginFill(getBarColor(resources.cpu.used, resources.cpu.limit), 1)
        podBox.drawRect(2, 9 - scaledCpuUsed, 1, scaledCpuUsed)
        podBox.endFill()

        // Memory
        const scale = Math.max(resources.memory.requested, resources.memory.limit, resources.memory.used) / 8
        const scaledMemReq = resources.memory.requested !== 0 && scale !== 0 ? resources.memory.requested / scale : 0
        const scaledMemUsed = resources.memory.used !== 0 && scale !== 0 ? resources.memory.used / scale : 0
        podBox.lineStyle()
        podBox.beginFill(getBarColor(resources.memory.requested, resources.memory.limit), 1)
        podBox.drawRect(3, 9 - scaledMemReq, 1, scaledMemReq)
        podBox.beginFill(getBarColor(resources.memory.used, resources.memory.limit), 1)
        podBox.drawRect(4, 9 - scaledMemUsed, 1, scaledMemUsed)
        podBox.endFill()

        // Resource limits indicator: tiny dot at bottom-right if both limits are set
        if (resources.cpu.limit > 0 && resources.memory.limit > 0) {
            podBox.lineStyle()
            podBox.beginFill(0x88aaff, 1)
            podBox.drawRect(9, 9, 2, 2)
            podBox.endFill()
        }

        return this
    }
}
