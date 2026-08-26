const PIXI = require('pixi.js')
import {CRTFilter} from '@pixi/filter-crt'
import App from './app.js'

export const ALL_THEMES = {}

/**
 * NOTE: primaryColor / secondaryColor mirror the --accent / --bg-secondary custom
 * properties declared per theme in kube_ops_view/static/app.css. Keep the two in sync —
 * they are the same design token expressed for two renderers (WebGL canvas vs CSS).
 */
export class Theme {
    constructor() {
    }

    static get(name) {
        return ALL_THEMES[name] || ALL_THEMES['default']
    }
}

class DefaultTheme {
    constructor() {
        this.name = 'default'
        this.backgroundColor = 0x0f1117 // --bg-primary
        // Canvas colors used by PIXI drawing code
        this.primaryColor = 0x4a9eff   // --accent
        this.secondaryColor = 0x1a1d27 // --bg-secondary
        // Status colours for pods/nodes. Kept on the theme (rather than hardcoded at the
        // draw site) so high-contrast/black-and-white themes can override them, and so
        // they stay aligned with the --status-* CSS custom properties.
        this.statusOk = 0x4ade80        // Running & ready
        this.statusWarn = 0xfbbf24      // Pending
        this.statusError = 0xf87171     // CrashLoopBackOff / unknown
        this.statusInfo = 0x7799dd      // Succeeded (completed job)
        this.controlPlaneAccent = 0xffaa44
    }
    apply(stage) {
        // No PIXI filter — CSS custom properties handle HTML chrome theming
        stage.filters = []
    }
    /**
     * Undo anything apply() installed. Called on the OUTGOING theme before switching,
     * so per-frame callbacks and shader programs are not leaked.
     */
    unapply(stage) {
        stage.filters = []
    }
    register() {
        ALL_THEMES[this.name] = this
    }
}
new DefaultTheme().register()

class GreenTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'green'
        this.backgroundColor = 0x0a1208 // --bg-primary
        this.primaryColor = 0x4ade80   // --accent
        this.secondaryColor = 0x0f1f0d // --bg-secondary
    }
}
new GreenTheme().register()

class GreyTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'grey'
        this.backgroundColor = 0x111111 // --bg-primary
        this.primaryColor = 0xeeeeee   // --accent
        this.secondaryColor = 0x1e1e1e // --bg-secondary
    }
}
new GreyTheme().register()

class BlackAndWhiteTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'blackandwhite'
        this.backgroundColor = 0x000000 // --bg-primary
        this.primaryColor = 0xffffff   // --accent
        this.secondaryColor = 0x0a0a0a // --bg-secondary
        // Greyscale status ramp so pod state stays legible without colour.
        this.statusOk = 0xffffff
        this.statusWarn = 0xa0a0a0
        this.statusError = 0x585858
        this.statusInfo = 0xd0d0d0
        this.controlPlaneAccent = 0xffffff
    }
}
new BlackAndWhiteTheme().register()

class SepiaTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'sepia'
        this.backgroundColor = 0x1a1108 // --bg-primary
        // Warm sepia canvas colors
        this.primaryColor = 0xd4a574   // --accent
        this.secondaryColor = 0x241808 // --bg-secondary
    }
    // No PIXI filter — CSS applies sepia tones to the HTML chrome
}
new SepiaTheme().register()

class PolaroidTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'polaroid'
        this.backgroundColor = 0x1a1118 // --bg-primary
        // Warm purple-tinted canvas colors
        this.primaryColor = 0xc084fc   // --accent
        this.secondaryColor = 0x241822 // --bg-secondary
    }
    // No PIXI filter — CSS applies polaroid tones to the HTML chrome
}
new PolaroidTheme().register()

class HighContrastTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'highcontrast'
        this.backgroundColor = 0x000000 // --bg-primary
        this.primaryColor = 0xffff00   // --accent
        this.secondaryColor = 0x0a0a0a // --bg-secondary
        // Maximum-separation status colours instead of relying on a saturate() filter,
        // which cannot turn the muted pastels into a genuine high-contrast palette.
        this.statusOk = 0x00ff00
        this.statusWarn = 0xffff00
        this.statusError = 0xff0000
        this.statusInfo = 0x00ffff
        this.controlPlaneAccent = 0xff8000
    }
    // No PIXI filter: a blunt saturate() cannot turn muted pastels into a genuine
    // high-contrast palette (and blows out the image). The explicit status colours
    // above do the job properly, and are mirrored by the --status-* CSS variables.
}
new HighContrastTheme().register()

class ModernDarkTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'modern'
        this.backgroundColor = 0x0d1117 // --bg-primary
        this.primaryColor = 0x4fc3f7   // --accent
        this.secondaryColor = 0x161b22 // --bg-secondary
    }
    // No PIXI filter — CSS handles modern dark chrome; slight contrast via explicit colors
}
new ModernDarkTheme().register()

class CRTTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'crt'
        this.backgroundColor = 0x000800 // --bg-primary
        this.primaryColor = 0x00ff41   // --accent
        this.secondaryColor = 0x001200 // --bg-secondary
        this.filter = null
    }
    apply(stage) {
        // Themes are singletons and apply() runs on every draw()/switchTheme(): without
        // removing first, each pass adds another ticker callback that keeps mutating a
        // filter which may no longer be attached to any stage.
        this.unapply(stage)
        const filter = new CRTFilter({time: 0.5})
        stage.filters = [filter]
        this.filter = filter
        PIXI.ticker.shared.add(this.animate, this)
    }

    unapply(stage) {
        PIXI.ticker.shared.remove(this.animate, this)
        if (this.filter) {
            if (typeof this.filter.destroy === 'function') {
                this.filter.destroy()
            }
            this.filter = null
        }
        if (stage) {
            stage.filters = []
        }
    }

    animate(_delta) {
        if (!this.filter) return
        this.filter.seed = Math.random()
        this.filter.time += 0.5
        // the CRT effect changes every frame, so it must drive its own repaints
        if (App.current) App.current.requestRender()
    }
}
new CRTTheme().register()

class SolarizedTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'solarized'
        this.backgroundColor = 0x002b36 // --bg-primary
        this.primaryColor = 0x268bd2   // --accent
        this.secondaryColor = 0x073642 // --bg-secondary
    }
}
new SolarizedTheme().register()
