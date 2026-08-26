/**
 * StatusBar — HTML status bar showing connection state, cluster count, last update
 */
export default class StatusBar {
    constructor(app) {
        this.app = app
        this._el = null
        this._dotEl = null
        this._labelEl = null
        this._clusterCountEl = null
        this._lastUpdateEl = null
        this._lastUpdateTime = null
        this._intervalId = null
    }

    create() {
        this._el = document.getElementById('status-bar')
        if (!this._el) return

        // Connection status indicator. Only THIS part is announced: it changes on real
        // state transitions. The relative timestamp below ticks every second and would
        // otherwise make a screen reader read "Updated N seconds ago" forever.
        const connWrap = document.createElement('div')
        connWrap.className = 'status-indicator'
        connWrap.setAttribute('role', 'status')
        connWrap.setAttribute('aria-live', 'polite')

        this._dotEl = document.createElement('span')
        this._dotEl.className = 'status-dot'
        this._dotEl.setAttribute('aria-hidden', 'true')
        connWrap.appendChild(this._dotEl)

        this._labelEl = document.createElement('span')
        this._labelEl.className = 'status-label'
        this._labelEl.textContent = 'Connecting…'
        connWrap.appendChild(this._labelEl)
        this._el.appendChild(connWrap)

        const sep1 = document.createElement('div')
        sep1.className = 'status-sep'
        sep1.setAttribute('aria-hidden', 'true')
        this._el.appendChild(sep1)

        // Cluster count
        this._clusterCountEl = document.createElement('span')
        this._clusterCountEl.className = 'status-cluster-count'
        this._clusterCountEl.textContent = '0 clusters'
        this._el.appendChild(this._clusterCountEl)

        const sep2 = document.createElement('div')
        sep2.className = 'status-sep'
        sep2.setAttribute('aria-hidden', 'true')
        this._el.appendChild(sep2)

        // Last update timestamp — visual only, never announced.
        this._lastUpdateEl = document.createElement('span')
        this._lastUpdateEl.className = 'status-last-update'
        this._lastUpdateEl.setAttribute('aria-hidden', 'true')
        this._lastUpdateEl.textContent = '–'
        this._el.appendChild(this._lastUpdateEl)

        // Update the "last update" display every second, but pause while the tab is
        // hidden (this runs forever on an unattended dashboard).
        this._startTimer()
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                this._stopTimer()
            } else {
                this._updateLastUpdateDisplay()
                this._startTimer()
            }
        })
    }

    _startTimer() {
        if (this._intervalId) return
        this._intervalId = setInterval(() => this._updateLastUpdateDisplay(), 1000)
    }

    _stopTimer() {
        if (this._intervalId) {
            clearInterval(this._intervalId)
            this._intervalId = null
        }
    }

    setConnected() {
        if (!this._dotEl) return
        this._dotEl.className = 'status-dot connected'
        this._labelEl.textContent = 'Connected'
    }

    setReconnecting() {
        if (!this._dotEl) return
        this._dotEl.className = 'status-dot reconnecting'
        this._labelEl.textContent = 'Reconnecting…'
    }

    setError() {
        if (!this._dotEl) return
        this._dotEl.className = 'status-dot error'
        this._labelEl.textContent = 'Disconnected'
    }

    setClusterCount(count) {
        if (!this._clusterCountEl) return
        this._clusterCountEl.textContent = count === 1 ? '1 cluster' : `${count} clusters`
    }

    recordUpdate() {
        this._lastUpdateTime = Date.now()
        this._updateLastUpdateDisplay()
    }

    _updateLastUpdateDisplay() {
        if (!this._lastUpdateEl) return
        if (!this._lastUpdateTime) {
            this._lastUpdateEl.textContent = '–'
            return
        }
        const secondsAgo = Math.floor((Date.now() - this._lastUpdateTime) / 1000)
        if (secondsAgo < 5) {
            this._lastUpdateEl.textContent = 'Updated just now'
        } else if (secondsAgo < 60) {
            this._lastUpdateEl.textContent = `Updated ${secondsAgo}s ago`
        } else {
            const minutesAgo = Math.floor(secondsAgo / 60)
            this._lastUpdateEl.textContent = `Updated ${minutesAgo}m ago`
        }
    }

    destroy() {
        this._stopTimer()
    }
}
