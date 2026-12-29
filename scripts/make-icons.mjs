// Draws the app icon at the sizes phones ask for. Run with `npm run icons` after changing public/icon.svg.
import { readFileSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'

const svg = readFileSync(new URL('../public/icon.svg', import.meta.url), 'utf8')
const png = (source, size) => new Resvg(source, { fitTo: { mode: 'width', value: size } }).render().asPng()
for (const size of [180, 192, 512]) writeFileSync(new URL(`../public/icon-${size}.png`, import.meta.url), png(svg, size))
// Android crops this one to a circle or a rounded square, so the drawing sits smaller on a full square
const full = svg.replace('rx="112"', 'rx="0"').replace('<g ', '<g transform="translate(64 64) scale(0.75)" ').replace('<circle ', '<circle transform="translate(64 64) scale(0.75)" ')
writeFileSync(new URL('../public/icon-maskable.png', import.meta.url), png(full, 512))
