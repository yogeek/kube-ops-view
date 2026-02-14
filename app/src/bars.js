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

        // CPU
        const cpuHeight = barHeightPx / bars.resources.cpu.capacity
        bars.interactive = true
        bars.lineStyle(0, 0xaaffaa, 1)
        bars.beginFill(getBarColor(bars.resources.cpu.requested, bars.resources.cpu.capacity - bars.resources.cpu.reserved), 1)
        bars.drawRect(5, heightOfNodeWoPaddingPx - (bars.resources.cpu.requested + bars.resources.cpu.reserved) * cpuHeight, 2.5, (bars.resources.cpu.requested + bars.resources.cpu.reserved) * cpuHeight)
        bars.beginFill(getBarColor(bars.resources.cpu.used, bars.resources.cpu.capacity), 1)
        bars.drawRect(7.5, heightOfNodeWoPaddingPx - bars.resources.cpu.used * cpuHeight, 2.5, bars.resources.cpu.used * cpuHeight)
        bars.endFill()
        bars.lineStyle(1, App.current.theme.primaryColor, 1)
        bars.drawRect(5, heightOfNodeWoPaddingPx - bars.resources.cpu.reserved * cpuHeight, 5, bars.resources.cpu.reserved * cpuHeight)

        // Memory
        const scale = bars.resources.memory.capacity / barHeightPx
        bars.lineStyle(0, 0xaaffaa, 1)
        bars.beginFill(getBarColor(bars.resources.memory.requested, bars.resources.memory.capacity - bars.resources.memory.reserved), 1)
        bars.drawRect(14, heightOfNodeWoPaddingPx - (bars.resources.memory.requested + bars.resources.memory.reserved) / scale, 2.5, (bars.resources.memory.requested + bars.resources.memory.reserved) / scale)
        bars.beginFill(getBarColor(bars.resources.memory.used, bars.resources.memory.capacity), 1)
        bars.drawRect(16.5, heightOfNodeWoPaddingPx - bars.resources.memory.used / scale, 2.5, bars.resources.memory.used / scale)
        bars.endFill()
        bars.lineStyle(1, App.current.theme.primaryColor, 1)
        bars.drawRect(14, heightOfNodeWoPaddingPx - bars.resources.memory.reserved / scale, 5, bars.resources.memory.reserved / scale)

        bars.lineStyle(1, App.current.theme.primaryColor, 1)
        for (var i = 0; i < bars.resources.cpu.capacity; i++) {
            bars.drawRect(5, heightOfNodeWoPaddingPx - (i + 1) * cpuHeight, 5, cpuHeight)
        }

        bars.drawRect(14, heightOfNodeWoPaddingPx - bars.resources.memory.capacity / scale, 5, bars.resources.memory.capacity / scale)

        // Draw threshold lines at 50%, 80%, and 100% capacity
        bars.lineStyle(1, 0xffffff, 0.3)

        // CPU threshold lines
        const thresholds = [0.5, 0.8, 1.0]
        thresholds.forEach(threshold => {
            const cpuLineY = heightOfNodeWoPaddingPx - (bars.resources.cpu.capacity * threshold * cpuHeight)
            bars.moveTo(5, cpuLineY)
            bars.lineTo(10, cpuLineY)

            const memLineY = heightOfNodeWoPaddingPx - (bars.resources.memory.capacity * threshold / scale)
            bars.moveTo(14, memLineY)
            bars.lineTo(19, memLineY)
        })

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

        // Pod count text with warning color if exceeds 80% capacity
        const podCapacity = bars.resources.pods.capacity
        const podsUsed = bars.resources.pods.used
        const podUsageRatio = podsUsed / podCapacity
        const podTextColor = podUsageRatio > 0.8 ? 0xcc4400 : 0x000000
        const podsText = new PIXI.Text(podsUsed + '/' + podCapacity, {fontFamily: 'ShareTechMono', fontSize: 8, fill: podTextColor})
        podsText.x = 25
        podsText.y = heightOfNodeWoPaddingPx - 35
        bars.addChild(podsText)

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
            bars.tooltip.position = bars.toGlobal(new PIXI.Point(22, 16))
            bars.tooltip.visible = true
        })
        bars.on('mouseout', function () {
            bars.tooltip.visible = false
        })

        return bars
    }

}
