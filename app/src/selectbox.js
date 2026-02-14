import App from './app'

const PIXI = require('pixi.js')

export default class SelectBox extends PIXI.Graphics {
    constructor(items, value, onchange) {
        super()
        this.items = items
        this.value = value
        this.count = 0
        for (const item of items) {
            if (item.value == value) {
                break
            }
            this.count++
        }
        if (this.count >= items.length) {
            this.count = 0
        }
        this.text = new PIXI.Text(this.items[this.count].text, {
            fontFamily: 'ShareTechMono',
            fontSize: 14,
            fill: App.current.theme.primaryColor,
            align: 'center'
        })
        this.text.x = 10
        this.text.y = 5
        this.addChild(this.text)
        this.onchange = onchange
    }

    onForwardOver() {
        this.forwardArrow.alpha = 0.5
    }

    onForwardOut() {
        this.forwardArrow.alpha = 1
    }

    onForwardPressed() {
        const selectBox = this
        selectBox.count++
        if (selectBox.count >= this.items.length) {
            selectBox.count = 0
        }
        selectBox.text.text = selectBox.items[selectBox.count].text
        this.value = this.items[this.count].value
        this.onchange(this.items[this.count].text, this.value)
    }

    onBackOver() {
        this.backArrow.alpha = 0.5
    }

    onBackOut() {
        this.backArrow.alpha = 1
    }

    onBackPressed() {
        const selectBox = this
        selectBox.count--
        if (selectBox.count < 0) {
            selectBox.count = selectBox.items.length - 1
        }
        selectBox.text.text = selectBox.items[selectBox.count].text
        this.value = this.items[this.count].value
        this.onchange(this.items[this.count].text, this.value)
    }

    draw() {
        const selectBox = this

        const backArrow = this.backArrow = new PIXI.Graphics()
        const forwardArrow = this.forwardArrow = new PIXI.Graphics()
        backArrow.interactive = true
        backArrow.buttonMode = true
        forwardArrow.interactive = true
        forwardArrow.buttonMode = true

        // FIXME: hardcoded value for average char width..
        const textBoxWidth = 10 + 8 * Math.max.apply(Math, this.items.map(item => item.text.length))
        const arrowBoxWidth = 18

        // draw background rectangle
        backArrow.beginFill(App.current.theme.secondaryColor, 1)
        backArrow.drawRect(-18, 0, arrowBoxWidth, 22)
        backArrow.lineStyle(2, App.current.theme.primaryColor, 1)
        // draw left chevron
        backArrow.moveTo(-6, 7)
        backArrow.lineTo(-12, 11)
        backArrow.lineTo(-6, 15)
        selectBox.addChild(backArrow)

        selectBox.beginFill(App.current.theme.primaryColor, 0.1)
        selectBox.drawRect(4, 0, textBoxWidth, 22)
        selectBox.endFill()
        selectBox.lineStyle(1, App.current.theme.primaryColor, 1)
        selectBox.drawRect(4, 0, textBoxWidth, 22)

        forwardArrow.beginFill(App.current.theme.secondaryColor, 1)
        forwardArrow.drawRect(textBoxWidth + 8, 0, arrowBoxWidth, 22)
        forwardArrow.lineStyle(2, App.current.theme.primaryColor, 1)
        // draw right chevron
        forwardArrow.moveTo(textBoxWidth + 13, 7)
        forwardArrow.lineTo(textBoxWidth + 19, 11)
        forwardArrow.lineTo(textBoxWidth + 13, 15)
        selectBox.addChild(forwardArrow)

        backArrow.on('mouseover', selectBox.onBackOver.bind(this))
        backArrow.on('mouseout', selectBox.onBackOut.bind(this))
        backArrow.on('mousedown', selectBox.onBackPressed.bind(this))
        backArrow.on('touchstart', selectBox.onBackPressed.bind(this))
        forwardArrow.on('mouseover', selectBox.onForwardOver.bind(this))
        forwardArrow.on('mouseout', selectBox.onForwardOut.bind(this))
        forwardArrow.on('mousedown', selectBox.onForwardPressed.bind(this))
        forwardArrow.on('touchstart', selectBox.onForwardPressed.bind(this))

        return selectBox
    }

}
