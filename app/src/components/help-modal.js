/**
 * HelpModal — HTML help modal with keyboard shortcuts
 * Replaces the PIXI.js help panel
 */
export default class HelpModal {
    constructor(app) {
        this.app = app
        this._el = null
        this._visible = false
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
                        <td class="help-desc">Switch between pod / node search</td>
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
                        <td class="help-key">Click pod</td>
                        <td class="help-desc">Open pod details in new tab</td>
                    </tr>
                    <tr>
                        <td class="help-key">Click node name</td>
                        <td class="help-desc">Open node details in new tab</td>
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
        `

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
    }

    show() {
        this._visible = true
        if (this._el) {
            this._el.classList.add('visible')
            this._el.setAttribute('aria-hidden', 'false')
        }
    }

    hide() {
        this._visible = false
        if (this._el) {
            this._el.classList.remove('visible')
            this._el.setAttribute('aria-hidden', 'true')
        }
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
