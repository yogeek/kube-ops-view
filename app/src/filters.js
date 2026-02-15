const PIXI = require('pixi.js')
const BRIGHTNESS_FILTER = new PIXI.filters.ColorMatrixFilter()
BRIGHTNESS_FILTER.brightness(1.3)

const DESATURATION_FILTER = new PIXI.filters.ColorMatrixFilter()
DESATURATION_FILTER.desaturate()

// ALPHA_FILTER will be used to make a pod invisible
const ALPHA_FILTER = new PIXI.filters.AlphaFilter(0)

export { BRIGHTNESS_FILTER, DESATURATION_FILTER, ALPHA_FILTER }