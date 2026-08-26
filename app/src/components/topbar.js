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

        // ── PODS GROUP ──────────────────────────────────────────────
        const podsGroup = this._createGroup('PODS', [
            this._createSearchInput('pod-search', 'Filter pods…', 'pod'),
            this._createSelect('sort-select', this.app.allSorts, this.app.sorterFn, (text, value) => {
                this.app.changeSorting(text, value)
            }, 'Sort pods by'),
            this._createSelect('status-filter-select', this.app.allStatusFilters, this.app.statusFilterFn, (text, value) => {
                this.app.changeStatusFilter(text, value)
            }, 'Filter pods by status'),
        ])
        el.appendChild(podsGroup)

        const sep2 = document.createElement('div')
        sep2.className = 'top-bar-sep'
        el.appendChild(sep2)

        // ── NODES GROUP ──────────────────────────────────────────────
        const nodesGroup = this._createGroup('NODES', [
            this._createSearchInput('node-search', 'Filter nodes…', 'node'),
            this._createSelect('node-filter-select', this.app.allNodeFilters, this.app.nodeFilterFn, (text, value) => {
                this.app.changeNodeFilter(text, value)
            }, 'Filter nodes by role'),
            this._createSelect('node-sort-select', this.app.allNodeSorts, this.app.nodeSorterFn, (text, value) => {
                this.app.changeNodeSorting(text, value)
            }, 'Sort nodes by'),
        ])
        el.appendChild(nodesGroup)

        const sep3 = document.createElement('div')
        sep3.className = 'top-bar-sep'
        el.appendChild(sep3)

        // ── GLOBAL CONTROLS ──────────────────────────────────────────
        // Theme selector (wrapped in labeled group so it's clearly identified)
        const themeOptions = this.app.allThemeNames.sort().map(name => ({ text: name.toUpperCase(), value: name }))
        const currentThemeName = this.app.theme.name
        this._themeSelect = this._createSelect('theme-select', themeOptions, currentThemeName, (text, value) => {
            this.app.switchTheme(text, value)
        }, 'Colour theme')
        el.appendChild(this._createGroup('THEME', [this._themeSelect]))

        // Filter mode toggle. This is a two-value mode, not an on/off switch, so the
        // accessible name states the current mode instead of relying on aria-pressed.
        this._filterModeToggle = this._createToggle(
            'filter-mode-toggle',
            this.app.filterMode === 'hide' ? '🙈 HIDE' : '👁 GREY',
            this.app.filterMode === 'hide',
            () => {
                this.app.filterMode = this.app.filterMode === 'hide' ? 'grey' : 'hide'
                localStorage.setItem('filterMode', this.app.filterMode)
                this._updateFilterModeToggle()
                this.app.filter()
                this.app.applyNodeFilter()
            }
        )
        this._updateFilterModeToggle()
        el.appendChild(this._filterModeToggle)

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

    _updateFilterModeToggle() {
        const btn = this._filterModeToggle
        if (!btn) return
        const isHide = this.app.filterMode === 'hide'
        btn.textContent = ''
        const dot = document.createElement('span')
        dot.className = 'tb-toggle-dot'
        btn.appendChild(dot)
        btn.appendChild(document.createTextNode(isHide ? ' 🙈 HIDE' : ' 👁 GREY'))
        btn.classList.toggle('active', isHide)
        btn.setAttribute('aria-pressed', String(isHide))
        btn.setAttribute('aria-label', isHide
            ? 'Filtered-out pods: hidden. Activate to grey them out instead.'
            : 'Filtered-out pods: greyed out. Activate to hide them instead.')
        btn.title = btn.getAttribute('aria-label')
    }

    _createGroup(label, children) {
        const group = document.createElement('div')
        group.className = 'tb-group'
        // role=group + aria-labelledby ties the visible "PODS"/"NODES" caption to the
        // controls, so a screen reader can tell the pod sorter from the node sorter.
        group.setAttribute('role', 'group')

        const lbl = document.createElement('span')
        lbl.className = 'tb-group-label'
        lbl.id = 'tb-group-label-' + label.toLowerCase().replace(/[^a-z0-9]/g, '')
        lbl.textContent = label
        group.appendChild(lbl)
        group.setAttribute('aria-labelledby', lbl.id)

        const inner = document.createElement('div')
        inner.className = 'tb-group-inner'
        for (const child of children) {
            inner.appendChild(child)
        }
        group.appendChild(inner)

        return group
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
        // Keep an explicit reference: relying on input.nextSibling breaks as soon as a
        // whitespace text node ends up between the two elements.
        if (type === 'pod') {
            this._podClearBtn = clearBtn
        } else {
            this._nodeClearBtn = clearBtn
        }

        return wrap
    }

    _createSelect(id, items, currentValue, onChange, ariaLabel) {
        const select = document.createElement('select')
        select.id = id
        select.className = 'tb-select'
        select.setAttribute('aria-label', ariaLabel || id.replace(/-/g, ' '))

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

        // Wrapper hosts the ::after arrow, which is masked so it follows the theme.
        const wrap = document.createElement('div')
        wrap.className = 'tb-select-wrap'
        wrap.appendChild(select)
        return wrap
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
            const clearBtn = this._podClearBtn
            if (clearBtn) clearBtn.classList.toggle('visible', !!value)
        }
    }

    // Update the node search input value from the app
    updateNodeSearch(value) {
        if (this._nodeSearchInput) {
            this._nodeSearchInput.value = value
            const clearBtn = this._nodeClearBtn
            if (clearBtn) clearBtn.classList.toggle('visible', !!value)
        }
    }

    // Update animation toggle state
    updateAnimToggle(enabled) {
        if (this._animToggle) {
            this._animToggle.classList.toggle('active', enabled)
            this._animToggle.setAttribute('aria-pressed', String(enabled))
        }
    }

    // Focus pod search input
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
}
