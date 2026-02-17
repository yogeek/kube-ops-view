/**
 * TooltipHTML — HTML-based tooltip that replaces the PIXI.js Tooltip.
 * Implements the same interface: setText(), visible, position
 * so existing pod.js / node.js / bars.js code works unchanged.
 */
export default class TooltipHTML {
    constructor() {
        this._el = document.getElementById('tooltip')
        this._visible = false
        this._x = 0
        this._y = 0
        // canvas container offset (set after canvas is mounted)
        this._canvasOffsetTop = 0
    }

    setCanvasOffset(top) {
        this._canvasOffsetTop = top
    }

    setText(text) {
        if (this._el) {
            this._el.textContent = text
        }
    }

    set visible(val) {
        this._visible = val
        if (this._el) {
            if (val) {
                this._el.classList.add('visible')
                this._updatePosition()
            } else {
                this._el.classList.remove('visible')
            }
        }
    }

    get visible() {
        return this._visible
    }

    // PIXI tooltip position is set as a PIXI.Point (x, y in canvas coordinates)
    // We convert to screen coords by adding the canvas container offset
    set position(pt) {
        this._x = pt.x
        this._y = pt.y + this._canvasOffsetTop
        if (this._visible) {
            this._updatePosition()
        }
    }

    get position() {
        return { x: this._x, y: this._y }
    }

    _updatePosition() {
        if (!this._el) return
        const margin = 12
        const vw = window.innerWidth
        const vh = window.innerHeight

        let x = this._x + 14
        let y = this._y + 14

        // Clamp to viewport
        const elW = this._el.offsetWidth || 240
        const elH = this._el.offsetHeight || 80

        if (x + elW + margin > vw) {
            x = this._x - elW - margin
        }
        if (y + elH + margin > vh) {
            y = this._y - elH - margin
        }
        if (x < margin) x = margin
        if (y < margin) y = margin

        this._el.style.left = x + 'px'
        this._el.style.top = y + 'px'
    }

    // No-op PIXI compat methods (so existing code doesn't break)
    draw() {}
    clear() {}
    addChild() {}
}
