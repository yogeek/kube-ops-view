const PIXI = require('pixi.js')
import {CRTFilter} from '@pixi/filter-crt'

export const ALL_THEMES = {}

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
        // Canvas colors used by PIXI drawing code
        this.primaryColor = 0xaaaaff
        this.secondaryColor = 0x222233
    }
    apply(stage) {
        // No PIXI filter — CSS custom properties handle HTML chrome theming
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
        this.primaryColor = 0xaaffaa
        this.secondaryColor = 0x223322
    }
}
new GreenTheme().register()

class GreyTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'grey'
        this.primaryColor = 0xeeeeee
        this.secondaryColor = 0x333333
    }
}
new GreyTheme().register()

class BlackAndWhiteTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'blackandwhite'
        this.primaryColor = 0xffffff
        this.secondaryColor = 0x000000
    }
    // No PIXI filter — CSS handles black & white chrome; canvas uses explicit colors
}
new BlackAndWhiteTheme().register()

class SepiaTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'sepia'
        // Warm sepia canvas colors
        this.primaryColor = 0xd4a574
        this.secondaryColor = 0x2a1f0f
    }
    // No PIXI filter — CSS applies sepia tones to the HTML chrome
}
new SepiaTheme().register()

class PolaroidTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'polaroid'
        // Warm purple-tinted canvas colors
        this.primaryColor = 0xc084fc
        this.secondaryColor = 0x2a1133
    }
    // No PIXI filter — CSS applies polaroid tones to the HTML chrome
}
new PolaroidTheme().register()

class HighContrastTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'highcontrast'
        this.primaryColor = 0xffff00
        this.secondaryColor = 0x000000
    }
    apply(stage) {
        // Saturate filter kept for high contrast — enhances pod status colors on canvas
        const filter = new PIXI.filters.ColorMatrixFilter()
        filter.saturate(3)
        stage.filters = [filter]
    }
}
new HighContrastTheme().register()

class ModernDarkTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'modern'
        this.primaryColor = 0x4fc3f7
        this.secondaryColor = 0x161b22
    }
    // No PIXI filter — CSS handles modern dark chrome; slight contrast via explicit colors
}
new ModernDarkTheme().register()

class CRTTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'crt'
        this.primaryColor = 0x00ff41
        this.secondaryColor = 0x001200
    }
    apply(stage) {
        // CRT filter is canvas-only — kept as an optional visual effect
        const filter = new CRTFilter({time: 0.5})
        stage.filters = [filter]
        this.filter = filter
        PIXI.ticker.shared.add(this.animate, this)
    }

    animate(_delta) {
        this.filter.seed = Math.random()
        this.filter.time += 0.5
    }
}
new CRTTheme().register()

class SolarizedTheme extends DefaultTheme {
    constructor() {
        super()
        this.name = 'solarized'
        this.primaryColor = 0x268bd2
        this.secondaryColor = 0x002b36
    }
}
new SolarizedTheme().register()
