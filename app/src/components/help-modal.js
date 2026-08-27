/**
 * HelpModal — HTML help modal with keyboard shortcuts
 * Replaces the PIXI.js help panel
 */
export default class HelpModal {
    constructor(app) {
        this.app = app
        this._el = null
        this._visible = false
        this._previouslyFocused = null
    }

    create() {
        this._el = document.getElementById('help-modal')
        if (!this._el) return

        const content = this._el.querySelector('.help-modal-content')
        if (!content) return

        content.innerHTML = `
            <div class="help-modal-header">
                <span class="help-modal-title">Keyboard Shortcuts</span>
                <button class="help-modal-close" title="Close" aria-label="Close help">&times;</button>
            </div>
            <table class="help-table">
                <thead>
                    <tr><td colspan="2" class="help-section-title">Navigation</td></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="help-key"><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></td>
                        <td class="help-desc">Pan the view</td>
                    </tr>
                    <tr>
                        <td class="help-key"><kbd>PgUp</kbd> / <kbd>PgDn</kbd></td>
                        <td class="help-desc">Pan vertically (fast)</td>
                    </tr>
                    <tr>
                        <td class="help-key"><kbd>Home</kbd></td>
                        <td class="help-desc">Reset view position</td>
                    </tr>
                    <tr>
                        <td class="help-key">Scroll wheel</td>
                        <td class="help-desc">Zoom in / out around cursor</td>
                    </tr>
                    <tr>
                        <td class="help-key">Drag</td>
                        <td class="help-desc">Pan by dragging</td>
                    </tr>
                </tbody>
                <thead>
                    <tr><td colspan="2" class="help-section-title">Filtering</td></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="help-key">Type text</td>
                        <td class="help-desc">Filter pods by name (type in search box)</td>
                    </tr>
                    <tr>
                        <td class="help-key"><code>namespace=val</code></td>
                        <td class="help-desc">Filter pods by namespace</td>
                    </tr>
                    <tr>
                        <td class="help-key"><code>label=val</code></td>
                        <td class="help-desc">Filter pods by label</td>
                    </tr>
                    <tr>
                        <td class="help-key"><kbd>Tab</kbd></td>
                        <td class="help-desc">Move between controls</td>
                    </tr>
                    <tr>
                        <td class="help-key"><kbd>/</kbd></td>
                        <td class="help-desc">Jump to the pod search box</td>
                    </tr>
                    <tr>
                        <td class="help-key"><kbd>Backspace</kbd></td>
                        <td class="help-desc">Delete last filter character</td>
                    </tr>
                </tbody>
                <thead>
                    <tr><td colspan="2" class="help-section-title">Interactions</td></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="help-key">Click cluster header</td>
                        <td class="help-desc">Toggle cluster visibility</td>
                    </tr>
                    <tr>
                        <td class="help-key">Click pod / node name</td>
                        <td class="help-desc">Pin the tooltip (then click 🔗 inside to open details)</td>
                    </tr>
                    <tr>
                        <td class="help-key">Click ⊕ on a label</td>
                        <td class="help-desc">Filter by that label</td>
                    </tr>
                    <tr>
                        <td class="help-key">Hover pod</td>
                        <td class="help-desc">Show pod tooltip</td>
                    </tr>
                    <tr>
                        <td class="help-key">Hover node</td>
                        <td class="help-desc">Show node tooltip with labels</td>
                    </tr>
                    <tr>
                        <td class="help-key">Hover bars</td>
                        <td class="help-desc">Show CPU/Memory/Pod capacity details</td>
                    </tr>
                    <tr>
                        <td class="help-key"><kbd>?</kbd></td>
                        <td class="help-desc">Toggle this help panel</td>
                    </tr>
                    <tr>
                        <td class="help-key"><kbd>Esc</kbd></td>
                        <td class="help-desc">Close this help panel</td>
                    </tr>
                </tbody>
            </table>
            <div class="help-modal-footer">
                <a class="help-manual-link" target="_blank" rel="noopener">Open the full user manual &rarr;</a>
            </div>
        `

        // Point the manual link at the server route, honouring the configured route prefix.
        // href is set on the element (not interpolated into innerHTML) to keep the static-
        // template XSS boundary intact.
        const manualLink = content.querySelector('.help-manual-link')
        if (manualLink) {
            const prefix = (this.app && this.app.config && this.app.config.route_prefix) || '/'
            manualLink.href = prefix + (prefix === '/' ? 'manual' : '/manual')
        }

        // Wire close button
        const closeBtn = content.querySelector('.help-modal-close')
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.hide())
        }

        // Wire backdrop click
        const backdrop = this._el.querySelector('.help-modal-backdrop')
        if (backdrop) {
            backdrop.addEventListener('click', () => this.hide())
        }

        // Keep Tab inside the dialog while it is open (aria-modal="true" tells assistive
        // tech to ignore the rest of the page, so focus must not escape to it).
        this._el.addEventListener('keydown', (e) => {
            if (e.key !== 'Tab' || !this._visible) return
            const focusable = this._focusable()
            if (!focusable.length) return
            const first = focusable[0]
            const last = focusable[focusable.length - 1]
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault()
                last.focus()
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault()
                first.focus()
            }
        })
    }

    _focusable() {
        if (!this._el) return []
        return Array.from(this._el.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )).filter(el => el.offsetParent !== null)
    }

    show() {
        this._visible = true
        if (!this._el) return
        // Remember where focus came from so it can be restored on close.
        this._previouslyFocused = document.activeElement
        this._el.classList.add('visible')
        this._el.setAttribute('aria-hidden', 'false')
        // Move focus into the dialog, otherwise screen-reader users are told a modal
        // opened but are left with nothing reachable.
        const focusable = this._focusable()
        const target = focusable[0] || this._el.querySelector('.help-modal-content')
        if (target) {
            if (target.classList && target.classList.contains('help-modal-content')) {
                target.setAttribute('tabindex', '-1')
            }
            target.focus()
        }
    }

    hide() {
        this._visible = false
        if (this._el) {
            this._el.classList.remove('visible')
            this._el.setAttribute('aria-hidden', 'true')
        }
        // Restore focus to whatever opened the dialog.
        if (this._previouslyFocused && typeof this._previouslyFocused.focus === 'function') {
            this._previouslyFocused.focus()
        }
        this._previouslyFocused = null
    }

    toggle() {
        if (this._visible) {
            this.hide()
        } else {
            this.show()
        }
    }

    get isVisible() {
        return this._visible
    }
}
