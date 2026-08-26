import {FACTORS, getBarColor} from './utils'
import App from './app'

const PIXI = require('pixi.js')

export default class Bars extends PIXI.Graphics {
    constructor(entity, resources, tooltip) {
        super()
        this.entity = entity
        this.resources = resources
        this.tooltip = tooltip
    }

    draw() {
        const bars = this

        const barHeightPx = bars.entity.heightOfNodePx - (App.current.heightOfTopHandlePx + 5 + 3)
        const heightOfNodeWoPaddingPx = bars.entity.heightOfNodePx - 5

        bars.beginFill(App.current.theme.primaryColor, 0.1)
        bars.drawRect(5, heightOfNodeWoPaddingPx - barHeightPx, 15, barHeightPx)
        bars.endFill()

        bars.interactive = true

        // A node with no reported cpu/memory capacity (NotReady, or never registered)
        // would otherwise feed Infinity/NaN geometry into every draw call below.
        const cpuCapacity = bars.resources.cpu.capacity
        const memCapacity = bars.resources.memory.capacity
        const hasCapacity = cpuCapacity > 0 && memCapacity > 0

        if (hasCapacity) {
            // CPU
            const cpuHeight = barHeightPx / cpuCapacity
            bars.lineStyle(0, 0xaaffaa, 1)
            bars.beginFill(getBarColor(bars.resources.cpu.requested, cpuCapacity - bars.resources.cpu.reserved), 1)
            bars.drawRect(5, heightOfNodeWoPaddingPx - (bars.resources.cpu.requested + bars.resources.cpu.reserved) * cpuHeight, 2.5, (bars.resources.cpu.requested + bars.resources.cpu.reserved) * cpuHeight)
            bars.beginFill(getBarColor(bars.resources.cpu.used, cpuCapacity), 1)
            bars.drawRect(7.5, heightOfNodeWoPaddingPx - bars.resources.cpu.used * cpuHeight, 2.5, bars.resources.cpu.used * cpuHeight)
            bars.endFill()
            bars.lineStyle(1, App.current.theme.primaryColor, 1)
            bars.drawRect(5, heightOfNodeWoPaddingPx - bars.resources.cpu.reserved * cpuHeight, 5, bars.resources.cpu.reserved * cpuHeight)

            // Memory
            const scale = memCapacity / barHeightPx
            bars.lineStyle(0, 0xaaffaa, 1)
            bars.beginFill(getBarColor(bars.resources.memory.requested, memCapacity - bars.resources.memory.reserved), 1)
            bars.drawRect(14, heightOfNodeWoPaddingPx - (bars.resources.memory.requested + bars.resources.memory.reserved) / scale, 2.5, (bars.resources.memory.requested + bars.resources.memory.reserved) / scale)
            bars.beginFill(getBarColor(bars.resources.memory.used, memCapacity), 1)
            bars.drawRect(16.5, heightOfNodeWoPaddingPx - bars.resources.memory.used / scale, 2.5, bars.resources.memory.used / scale)
            bars.endFill()
            bars.lineStyle(1, App.current.theme.primaryColor, 1)
            bars.drawRect(14, heightOfNodeWoPaddingPx - bars.resources.memory.reserved / scale, 5, bars.resources.memory.reserved / scale)

            bars.lineStyle(1, App.current.theme.primaryColor, 1)
            // one tick per core gets unreadable (and expensive) on large nodes
            if (cpuCapacity <= 32) {
                for (var i = 0; i < cpuCapacity; i++) {
                    bars.drawRect(5, heightOfNodeWoPaddingPx - (i + 1) * cpuHeight, 5, cpuHeight)
                }
            }

            bars.drawRect(14, heightOfNodeWoPaddingPx - memCapacity / scale, 5, memCapacity / scale)

            // Draw threshold lines at 50%, 80%, and 100% capacity
            bars.lineStyle(1, 0xffffff, 0.3)
            const thresholds = [0.5, 0.8, 1.0]
            thresholds.forEach(threshold => {
                const cpuLineY = heightOfNodeWoPaddingPx - (cpuCapacity * threshold * cpuHeight)
                bars.moveTo(5, cpuLineY)
                bars.lineTo(10, cpuLineY)

                const memLineY = heightOfNodeWoPaddingPx - (memCapacity * threshold / scale)
                bars.moveTo(14, memLineY)
                bars.lineTo(19, memLineY)
            })
        }

        // Add text labels for CPU and Memory bars
        const labelStyle = {fontFamily: 'ShareTechMono', fontSize: 7, fill: App.current.theme.primaryColor}

        const cpuLabel = new PIXI.Text('C', labelStyle)
        cpuLabel.x = 3.75
        cpuLabel.y = heightOfNodeWoPaddingPx + 2
        bars.addChild(cpuLabel)

        const memLabel = new PIXI.Text('M', labelStyle)
        memLabel.x = 13.75
        memLabel.y = heightOfNodeWoPaddingPx + 2
        bars.addChild(memLabel)

        // NOTE: the pod count is rendered once, as the badge in the node's top handle
        // (see node.js). It used to be drawn a second time here with a different scope
        // (kube-system included vs excluded), which showed two contradicting numbers.

        bars.on('mouseover', function () {
            let s = 'CPU: \n'
            const {capacity: cpuCap, reserved: cpuRes, requested: cpuReq, used: cpuUsed} = bars.resources.cpu
            s += '\t\t Capacity  : ' + cpuCap + '\n'
            s += '\t\t Reserved  : ' + cpuRes.toFixed(2) + '\n'
            s += '\t\t Requested : ' + cpuReq.toFixed(2) + '\n'
            s += '\t\t Used      : ' + cpuUsed.toFixed(2) + '\n'
            s += '\nMemory: \n'

            const {capacity: memCap, reserved: memRes, requested: memReq, used: memUsed} = bars.resources.memory
            s += '\t\t Capacity  : ' + (memCap / FACTORS.Gi).toFixed(2) + ' GiB\n'
            s += '\t\t Reserved  : ' + (memRes / FACTORS.Gi).toFixed(2) + ' GiB\n'
            s += '\t\t Requested : ' + (memReq / FACTORS.Gi).toFixed(2) + ' GiB\n'
            s += '\t\t Used      : ' + (memUsed / FACTORS.Gi).toFixed(2) + ' GiB\n'

            s += '\nPods: \n'
            const {capacity: podsCap, used: podsUsed} = bars.resources.pods
            s += '\t\t Capacity  : ' + podsCap + '\n'
            s += '\t\t Used      : ' + podsUsed + '\n'

            bars.tooltip.setText(s)
            bars.tooltip.showAtCursor()
            bars.tooltip.visible = true
        })
        bars.on('mouseout', function () {
            bars.tooltip.onSourceMouseLeave ? bars.tooltip.onSourceMouseLeave() : (bars.tooltip.visible = false)
        })
        bars.on('click', function () {
            bars.tooltip.pin()
        })

        return bars
    }

}
