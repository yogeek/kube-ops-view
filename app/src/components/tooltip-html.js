/**
 * TooltipHTML — HTML-based tooltip that replaces the PIXI.js Tooltip.
 * Interface used by pod.js / node.js / bars.js: setText(), appendLink(),
 * showAtCursor(), visible, pin().
 *
 * Hover  → tooltip follows the pointer (pointer-events: none)
 * Click  → tooltip pins in place (pointer-events: auto: scrollable + copy-paste)
 * Labels → each label has a ⊕ button to apply it as a filter directly
 *
 * NOTE: content is always built with textContent / real DOM nodes — never innerHTML —
 * because pod and node labels are attacker-influenced (anyone who can create a workload).
 */
export default class TooltipHTML {
    constructor() {
        this._el = document.getElementById('tooltip')
        this._visible = false
        this._mouseX = 0
        this._mouseY = 0
        this._useMousePos = false
        this._pinned = false
        this._labelFilter = null
        this._hideTimer = null
        this._posFrame = null

        this._setupTooltipElement()

        if (typeof document !== 'undefined') {
            const track = (clientX, clientY) => {
                this._mouseX = clientX
                this._mouseY = clientY
                if (this._visible && this._useMousePos && !this._pinned) {
                    this._updatePositionFromMouse()
                }
            }

            document.addEventListener('mousemove', (e) => track(e.clientX, e.clientY))
            // Touch devices never fire mousemove: without this the tooltip would always
            // render at 0,0 (behind the top bar).
            document.addEventListener('touchstart', (e) => {
                if (e.touches && e.touches.length) {
                    track(e.touches[0].clientX, e.touches[0].clientY)
                }
            }, {passive: true})

            // Click outside unpins
            document.addEventListener('mousedown', (e) => {
                if (this._pinned && this._el && !this._el.contains(e.target)) {
                    this._unpin()
                    this.visible = false
                }
            })

            // Escape unpins/closes the tooltip
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this._pinned) {
                    this._unpin()
                    this.visible = false
                }
            })
        }
    }

    _setupTooltipElement() {
        if (!this._el) return

        // Toolbar (shown only when pinned)
        const toolbar = document.createElement('div')
        toolbar.className = 'tt-toolbar'

        this._closeBtn = document.createElement('button')
        this._closeBtn.className = 'tt-close-btn'
        this._closeBtn.title = 'Close'
        this._closeBtn.innerHTML = '✕'
        this._closeBtn.addEventListener('click', (e) => {
            e.stopPropagation()
            this._unpin()
            this.visible = false
        })
        toolbar.appendChild(this._closeBtn)

        this._el.appendChild(toolbar)

        // Scrollable + text-selectable content area
        this._content = document.createElement('div')
        this._content.className = 'tt-content'
        this._el.appendChild(this._content)
    }

    /**
     * Wire the label filter buttons. Called by pod.js/node.js on each mouseover.
     * @param {{onToggle: function(string): void, isActive: function(string): boolean}} handlers
     *        onToggle receives a "key=value" term; isActive reports whether it is
     *        currently part of the filter, so the button can render its state.
     */
    setLabelFilter(handlers) {
        if (this._pinned) return
        this._labelFilter = handlers
    }

    /** Pin the tooltip at its current screen position (called on click). */
    pin() {
        this._pin()
    }

    _pin() {
        this._pinned = true
        if (this._el) {
            this._el.classList.add('pinned')
            this._el.style.pointerEvents = 'auto'
        }
    }

    _unpin() {
        this._pinned = false
        if (this._el) {
            this._el.classList.remove('pinned')
            this._el.style.pointerEvents = 'none'
        }
    }

    /**
     * Position the tooltip next to the cursor. Replaces the old `position` setter,
     * which silently ignored the PIXI point it was handed.
     */
    showAtCursor() {
        this._useMousePos = true
        if (this._visible && !this._pinned) {
            this._updatePositionFromMouse()
        }
    }

    setText(text) {
        // A pinned tooltip must keep showing what the user pinned. Without this guard,
        // simply moving the mouse towards the pinned window (across other pods) silently
        // replaces its content and destroys any in-progress text selection.
        if (this._pinned) return
        if (!this._content) return
        this._content.innerHTML = ''
        this._content.appendChild(this._buildFromText(text))
    }

    /**
     * Append a link row at the bottom of the tooltip content.
     * Used to surface pod/node dashboard URLs without requiring a click.
     */
    appendLink(url, label) {
        if (this._pinned) return
        if (!this._content || !url) return
        // The URL template is operator-supplied; only allow real web links so that a
        // "javascript:" template cannot turn into one-click script execution.
        let safeUrl
        try {
            const parsed = new URL(url, window.location.href)
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                return
            }
            safeUrl = parsed.href
        } catch (e) {
            return
        }
        const link = document.createElement('a')
        link.className = 'tt-link'
        link.href = safeUrl
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
        link.textContent = '🔗 ' + (label || 'Open')
        this._content.appendChild(link)
    }

    /**
     * Build DOM nodes from plain text. Builds programmatically (not innerHTML)
     * so that label filter buttons can have real event listeners.
     *
     * Format rules:
     *   Line 1              → .tt-title
     *   "Key:"              → .tt-section (section header, no value)
     *   "Key  : Value"      → .tt-row key/val
     *   "  key: value"      → .tt-label-row when inside "Labels" section (with ⊕ button)
     *                       → .tt-sub otherwise
     */
    _buildFromText(text) {
        const body = document.createElement('div')
        body.className = 'tt-body'

        if (!text) return body

        const lines = text.split('\n')
        let firstLine = true
        let inLabelsSection = false

        for (const line of lines) {
            if (!line.trim()) continue

            if (firstLine) {
                const title = document.createElement('div')
                title.className = 'tt-title'
                title.textContent = line.trim()
                body.appendChild(title)
                firstLine = false
                continue
            }

            const isIndented = line.startsWith('  ') || line.startsWith('\t')
            const colonIdx = line.indexOf(':')

            if (!isIndented && colonIdx > 0 && colonIdx < 20) {
                const key = line.substring(0, colonIdx).trim()
                const val = line.substring(colonIdx + 1).trim()

                if (!val) {
                    // Section header (e.g. "Labels:", "Containers:", "CPU:")
                    const section = document.createElement('div')
                    section.className = 'tt-section'
                    section.textContent = key
                    body.appendChild(section)
                    inLabelsSection = key.toLowerCase().includes('label')
                } else {
                    // Key: value pair
                    inLabelsSection = false
                    body.appendChild(this._makeRow(key, val))
                }
            } else if (isIndented) {
                const trimmed = line.trim()

                if (inLabelsSection) {
                    body.appendChild(this._makeLabelRow(trimmed))
                } else {
                    const sub = document.createElement('div')
                    sub.className = 'tt-sub'
                    sub.textContent = trimmed
                    body.appendChild(sub)
                }
            } else {
                const row = document.createElement('div')
                row.className = 'tt-row'
                row.textContent = line.trim()
                body.appendChild(row)
            }
        }

        return body
    }

    _makeRow(key, val) {
        const row = document.createElement('div')
        row.className = 'tt-row'
        const keyEl = document.createElement('span')
        keyEl.className = 'tt-key'
        keyEl.textContent = key
        const valEl = document.createElement('span')
        valEl.className = 'tt-val'
        valEl.textContent = val
        row.appendChild(keyEl)
        row.appendChild(valEl)
        return row
    }

    _makeLabelRow(labelDisplay) {
        // labelDisplay is "key: value", or "key:" when the label has an empty value
        // (e.g. node-role.kubernetes.io/control-plane). Splitting on ': ' missed that
        // second form and produced a bogus term, so split on the first ':' instead.
        const sepIdx = labelDisplay.indexOf(':')
        const key = (sepIdx >= 0 ? labelDisplay.substring(0, sepIdx) : labelDisplay).trim()
        const value = sepIdx >= 0 ? labelDisplay.substring(sepIdx + 1).trim() : ''
        const filterStr = key + '=' + value

        const row = document.createElement('div')
        row.className = 'tt-label-row'

        const text = document.createElement('span')
        text.className = 'tt-sub tt-label-text'
        text.textContent = labelDisplay
        row.appendChild(text)

        if (this._labelFilter && this._labelFilter.onToggle) {
            const btn = document.createElement('button')
            btn.className = 'tt-filter-btn'

            const applyState = () => {
                const active = Boolean(this._labelFilter.isActive && this._labelFilter.isActive(filterStr))
                btn.classList.toggle('active', active)
                btn.setAttribute('aria-pressed', String(active))
                btn.textContent = active ? '⊖' : '⊕'
                btn.title = (active ? 'Remove from filter: ' : 'Add to filter: ') + filterStr
            }
            applyState()

            btn.addEventListener('click', (e) => {
                e.stopPropagation()
                this._labelFilter.onToggle(filterStr)
                // the tooltip is not rebuilt on click, so refresh the button in place
                applyState()
            })
            row.appendChild(btn)
        }

        return row
    }

    set visible(val) {
        if (this._pinned && !val) return
        this._visible = val
        if (!this._el) return
        if (this._hideTimer) {
            clearTimeout(this._hideTimer)
            this._hideTimer = null
        }
        if (val) {
            this._el.style.display = 'block'
            requestAnimationFrame(() => {
                if (this._el && this._visible) this._el.classList.add('visible')
            })
            if (this._useMousePos && !this._pinned) {
                this._updatePositionFromMouse()
            }
        } else {
            this._el.classList.remove('visible')
            this._hideTimer = setTimeout(() => {
                this._hideTimer = null
                if (!this._visible && this._el) {
                    this._el.style.display = 'none'
                }
            }, 150)
        }
    }

    get visible() {
        return this._visible
    }

    _updatePositionFromMouse() {
        if (!this._el) return
        // Coalesce into a single animation frame: reading offsetWidth/offsetHeight and
        // then writing left/top on every mousemove forces a synchronous layout per event.
        if (this._posFrame) return
        this._posFrame = requestAnimationFrame(() => {
            this._posFrame = null
            if (!this._el) return
            const margin = 16
            const vw = window.innerWidth
            const vh = window.innerHeight
            const elW = this._el.offsetWidth || 260
            const elH = this._el.offsetHeight || 120

            let x = this._mouseX + 16
            let y = this._mouseY + 16

            if (x + elW + margin > vw) x = this._mouseX - elW - 8
            if (y + elH + margin > vh) y = this._mouseY - elH - 8
            if (x < margin) x = margin
            if (y < margin) y = margin

            this._el.style.left = x + 'px'
            this._el.style.top = y + 'px'
        })
    }

    onSourceMouseLeave() {
        this.visible = false
    }
}
