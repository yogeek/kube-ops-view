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

        // Connection status indicator
        const connWrap = document.createElement('div')
        connWrap.className = 'status-indicator'

        this._dotEl = document.createElement('span')
        this._dotEl.className = 'status-dot'
        connWrap.appendChild(this._dotEl)

        this._labelEl = document.createElement('span')
        this._labelEl.className = 'status-label'
        this._labelEl.textContent = 'Connecting…'
        connWrap.appendChild(this._labelEl)
        this._el.appendChild(connWrap)

        const sep1 = document.createElement('div')
        sep1.className = 'status-sep'
        this._el.appendChild(sep1)

        // Cluster count
        this._clusterCountEl = document.createElement('span')
        this._clusterCountEl.className = 'status-cluster-count'
        this._clusterCountEl.textContent = '0 clusters'
        this._el.appendChild(this._clusterCountEl)

        const sep2 = document.createElement('div')
        sep2.className = 'status-sep'
        this._el.appendChild(sep2)

        // Last update timestamp
        this._lastUpdateEl = document.createElement('span')
        this._lastUpdateEl.className = 'status-last-update'
        this._lastUpdateEl.textContent = '–'
        this._el.appendChild(this._lastUpdateEl)

        // Update the "last update" display every second
        this._intervalId = setInterval(() => this._updateLastUpdateDisplay(), 1000)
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
        if (this._intervalId) {
            clearInterval(this._intervalId)
            this._intervalId = null
        }
    }
}
