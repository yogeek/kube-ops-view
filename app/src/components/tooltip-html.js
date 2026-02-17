/**
 * TooltipHTML — HTML-based tooltip that replaces the PIXI.js Tooltip.
 * Implements the same interface: setText(), setHTML(), visible, position
 * so existing pod.js / node.js / bars.js code works unchanged.
 */
export default class TooltipHTML {
    constructor() {
        this._el = document.getElementById('tooltip')
        this._visible = false
        this._mouseX = 0
        this._mouseY = 0
        this._useMousePos = false
        this._canvasOffsetTop = 0

        // Track mouse position for cursor-following tooltips
        if (typeof document !== 'undefined') {
            document.addEventListener('mousemove', (e) => {
                this._mouseX = e.clientX
                this._mouseY = e.clientY
                if (this._visible && this._useMousePos) {
                    this._updatePositionFromMouse()
                }
            })
        }
    }

    setCanvasOffset(top) {
        this._canvasOffsetTop = top
    }

    setText(text) {
        if (!this._el) return
        // Format plain text with HTML structure for better readability
        const html = this._formatPlainText(text)
        this._el.innerHTML = html
    }

    setHTML(html) {
        if (this._el) {
            this._el.innerHTML = html
        }
    }

    _formatPlainText(text) {
        if (!text) return ''
        const lines = text.split('\n')
        let html = '<div class="tt-body">'
        let firstLine = true
        for (const line of lines) {
            if (!line.trim()) continue
            if (firstLine) {
                // First line is the pod/node name — make it a title
                html += `<div class="tt-title">${this._esc(line.trim())}</div>`
                firstLine = false
                continue
            }
            // Key: Value lines
            const colonIdx = line.indexOf(':')
            if (colonIdx > 0 && colonIdx < 20) {
                const key = line.substring(0, colonIdx).trim()
                const val = line.substring(colonIdx + 1).trim()
                if (key && val) {
                    html += `<div class="tt-row"><span class="tt-key">${this._esc(key)}</span><span class="tt-val">${this._esc(val)}</span></div>`
                } else if (key) {
                    html += `<div class="tt-section">${this._esc(key)}</div>`
                }
            } else if (line.startsWith('  ') || line.startsWith('\t')) {
                // Indented line — sub-item
                html += `<div class="tt-sub">${this._esc(line.trim())}</div>`
            } else {
                html += `<div class="tt-row">${this._esc(line.trim())}</div>`
            }
        }
        html += '</div>'
        return html
    }

    _esc(str) {
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
    }

    set visible(val) {
        this._visible = val
        if (!this._el) return
        if (val) {
            this._el.style.display = 'block'
            requestAnimationFrame(() => {
                if (this._el) this._el.classList.add('visible')
            })
            if (this._useMousePos) {
                this._updatePositionFromMouse()
            }
        } else {
            this._el.classList.remove('visible')
        }
    }

    get visible() {
        return this._visible
    }

    // PIXI tooltip position is set as a PIXI.Point (x, y in canvas coordinates)
    // We convert to screen coords by adding the canvas container offset
    set position(pt) {
        // Use mouse position if available (smoother tracking)
        this._useMousePos = true
        if (this._visible) {
            this._updatePositionFromMouse()
        }
    }

    get position() {
        return { x: this._mouseX, y: this._mouseY }
    }

    _updatePositionFromMouse() {
        if (!this._el) return
        const margin = 16
        const vw = window.innerWidth
        const vh = window.innerHeight
        const elW = this._el.offsetWidth || 240
        const elH = this._el.offsetHeight || 100

        let x = this._mouseX + 16
        let y = this._mouseY + 16

        if (x + elW + margin > vw) x = this._mouseX - elW - 8
        if (y + elH + margin > vh) y = this._mouseY - elH - 8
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
