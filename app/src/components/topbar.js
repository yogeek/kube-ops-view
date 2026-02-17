/**
 * TopBar — HTML top bar with all controls
 * Replaces the PIXI.js menu bar
 */
export default class TopBar {
    constructor(app) {
        this.app = app
        this.el = null
    }

    create() {
        const el = document.getElementById('top-bar')
        if (!el) return
        this.el = el

        // Logo
        const logo = document.createElement('span')
        logo.className = 'top-bar-logo'
        logo.textContent = 'KOV'
        el.appendChild(logo)

        const sep1 = document.createElement('div')
        sep1.className = 'top-bar-sep'
        el.appendChild(sep1)

        // Pod search input
        this._podSearchWrap = this._createSearchInput('pod-search', 'Filter pods…', 'pod')
        el.appendChild(this._podSearchWrap)

        // Node search input
        this._nodeSearchWrap = this._createSearchInput('node-search', 'Filter nodes…', 'node')
        el.appendChild(this._nodeSearchWrap)

        const sep2 = document.createElement('div')
        sep2.className = 'top-bar-sep'
        el.appendChild(sep2)

        // Sort selector
        this._sortSelect = this._createSelect('sort-select', this.app.allSorts, this.app.sorterFn, (text, value) => {
            this.app.changeSorting(text, value)
        })
        el.appendChild(this._sortSelect)

        // Theme selector
        const themeOptions = this.app.allThemeNames.sort().map(name => ({ text: name.toUpperCase(), value: name }))
        const currentThemeName = this.app.theme.name
        this._themeSelect = this._createSelect('theme-select', themeOptions, currentThemeName, (text, value) => {
            this.app.switchTheme(text, value)
        })
        el.appendChild(this._themeSelect)

        const sep3 = document.createElement('div')
        sep3.className = 'top-bar-sep'
        el.appendChild(sep3)

        // Status filter selector
        this._statusFilterSelect = this._createSelect('status-filter-select', this.app.allStatusFilters, this.app.statusFilterFn, (text, value) => {
            this.app.changeStatusFilter(text, value)
        })
        el.appendChild(this._statusFilterSelect)

        // Node filter selector
        this._nodeFilterSelect = this._createSelect('node-filter-select', this.app.allNodeFilters, this.app.nodeFilterFn, (text, value) => {
            this.app.changeNodeFilter(text, value)
        })
        el.appendChild(this._nodeFilterSelect)

        const sep4 = document.createElement('div')
        sep4.className = 'top-bar-sep'
        el.appendChild(sep4)

        // Animation toggle
        this._animToggle = this._createToggle(
            'anim-toggle',
            '⚡ ANIM',
            this.app.animationsEnabled,
            () => {
                this.app.animationsEnabled = !this.app.animationsEnabled
                localStorage.setItem('animationsEnabled', this.app.animationsEnabled ? '1' : '0')
                this._animToggle.classList.toggle('active', this.app.animationsEnabled)
            }
        )
        el.appendChild(this._animToggle)

        // Filter mode toggle
        const isHide = this.app.filterMode === 'hide'
        this._filterModeToggle = this._createToggle(
            'filter-mode-toggle',
            isHide ? '🙈 HIDE' : '👁 GREY',
            false,
            () => {
                this.app.filterMode = this.app.filterMode === 'hide' ? 'grey' : 'hide'
                localStorage.setItem('filterMode', this.app.filterMode)
                const isH = this.app.filterMode === 'hide'
                this._filterModeToggle.textContent = ''
                const dot = document.createElement('span')
                dot.className = 'tb-toggle-dot'
                this._filterModeToggle.appendChild(dot)
                this._filterModeToggle.appendChild(document.createTextNode(isH ? ' 🙈 HIDE' : ' 👁 GREY'))
                this.app.filter()
                this.app.applyNodeFilter()
            }
        )
        el.appendChild(this._filterModeToggle)

        // Help button
        const helpBtn = document.createElement('button')
        helpBtn.className = 'tb-help'
        helpBtn.title = 'Keyboard shortcuts (?)'
        helpBtn.setAttribute('aria-label', 'Show keyboard shortcuts')
        helpBtn.textContent = '?'
        helpBtn.addEventListener('click', () => {
            this.app.toggleHelpModal()
        })
        el.appendChild(helpBtn)
    }

    _createSearchInput(id, placeholder, type) {
        const wrap = document.createElement('div')
        wrap.className = 'search-wrap'

        const icon = document.createElement('span')
        icon.className = 'search-icon'
        icon.textContent = type === 'pod' ? '⌖' : '⬡'
        wrap.appendChild(icon)

        const input = document.createElement('input')
        input.type = 'text'
        input.id = id
        input.className = 'search-input'
        input.placeholder = placeholder
        input.autocomplete = 'off'
        input.spellcheck = false
        input.setAttribute('aria-label', placeholder)

        if (type === 'pod') {
            input.value = this.app.filterString || ''
            this._podSearchInput = input
            input.addEventListener('input', (e) => {
                this.app.filterString = e.target.value
                this.app.filter()
                clearBtn.classList.toggle('visible', !!e.target.value)
            })
            input.addEventListener('focus', () => {
                this.app.activeSearchField = 'pod'
                this._updateSearchFocus()
            })
        } else {
            input.value = this.app.nodeFilterString || ''
            this._nodeSearchInput = input
            input.addEventListener('input', (e) => {
                this.app.nodeFilterString = e.target.value
                this.app.applyNodeFilter()
                clearBtn.classList.toggle('visible', !!e.target.value)
            })
            input.addEventListener('focus', () => {
                this.app.activeSearchField = 'node'
                this._updateSearchFocus()
            })
        }

        wrap.appendChild(input)

        const clearBtn = document.createElement('button')
        clearBtn.className = 'search-clear' + (input.value ? ' visible' : '')
        clearBtn.textContent = '×'
        clearBtn.title = 'Clear filter'
        clearBtn.setAttribute('aria-label', 'Clear filter')
        clearBtn.addEventListener('click', () => {
            input.value = ''
            if (type === 'pod') {
                this.app.filterString = ''
                this.app.filter()
            } else {
                this.app.nodeFilterString = ''
                this.app.applyNodeFilter()
            }
            clearBtn.classList.remove('visible')
            input.focus()
        })
        wrap.appendChild(clearBtn)

        return wrap
    }

    _createSelect(id, items, currentValue, onChange) {
        const select = document.createElement('select')
        select.id = id
        select.className = 'tb-select'
        select.setAttribute('aria-label', id.replace(/-/g, ' '))

        let selectedIndex = 0
        items.forEach((item, i) => {
            const option = document.createElement('option')
            option.value = i
            option.textContent = item.text
            if (item.value === currentValue) {
                option.selected = true
                selectedIndex = i
            }
            select.appendChild(option)
        })
        select.selectedIndex = selectedIndex

        select.addEventListener('change', () => {
            const item = items[parseInt(select.value)]
            onChange(item.text, item.value)
        })

        return select
    }

    _createToggle(id, label, isActive, onClick) {
        const btn = document.createElement('button')
        btn.id = id
        btn.className = 'tb-toggle' + (isActive ? ' active' : '')
        btn.setAttribute('aria-pressed', String(isActive))

        const dot = document.createElement('span')
        dot.className = 'tb-toggle-dot'
        btn.appendChild(dot)
        btn.appendChild(document.createTextNode(' ' + label))

        btn.addEventListener('click', () => {
            onClick()
            btn.setAttribute('aria-pressed', btn.classList.contains('active').toString())
        })

        return btn
    }

    _updateSearchFocus() {
        if (this._podSearchInput) {
            this._podSearchInput.classList.toggle('active', this.app.activeSearchField === 'pod')
        }
        if (this._nodeSearchInput) {
            this._nodeSearchInput.classList.toggle('active', this.app.activeSearchField === 'node')
        }
    }

    // Update the pod search input value from the app (e.g. keyboard-driven filter)
    updatePodSearch(value) {
        if (this._podSearchInput) {
            this._podSearchInput.value = value
            const clearBtn = this._podSearchInput.nextSibling
            if (clearBtn) clearBtn.classList.toggle('visible', !!value)
        }
    }

    // Update the node search input value from the app
    updateNodeSearch(value) {
        if (this._nodeSearchInput) {
            this._nodeSearchInput.value = value
            const clearBtn = this._nodeSearchInput.nextSibling
            if (clearBtn) clearBtn.classList.toggle('visible', !!value)
        }
    }

    // Update animation toggle state
    updateAnimToggle(enabled) {
        if (this._animToggle) {
            this._animToggle.classList.toggle('active', enabled)
        }
    }

    // Focus pod search input (for Tab key behavior)
    focusPodSearch() {
        if (this._podSearchInput) {
            this._podSearchInput.focus()
        }
    }

    // Focus node search input
    focusNodeSearch() {
        if (this._nodeSearchInput) {
            this._nodeSearchInput.focus()
        }
    }

    // Apply theme class on <html>
    applyTheme(themeName) {
        const html = document.documentElement
        // Remove all theme classes
        const classes = Array.from(html.classList)
        classes.forEach(c => { if (c.startsWith('theme-')) html.classList.remove(c) })
        if (themeName && themeName !== 'default') {
            html.classList.add('theme-' + themeName)
        }
    }
}
