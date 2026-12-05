/** Internal vector scene for the halftone converter (not SVG strings). */

export interface HalftoneCircle {
  kind: 'circle'
  x: number
  y: number
  r: number
  color: string
}

export interface HalftonePolygon {
  kind: 'polygon'
  points: [number, number][]
  color: string
}

export interface HalftoneRibbon {
  kind: 'ribbon'
  points: [number, number][]
  color: string
}

export interface HalftoneContour {
  kind: 'contour'
  points: [number, number][]
  color: string
}

export type HalftonePrimitive = HalftoneCircle | HalftonePolygon | HalftoneRibbon | HalftoneContour

export interface HalftoneScene {
  width: number
  height: number
  background: string | null
  primitives: HalftonePrimitive[]
}

export interface HalftoneStats {
  marks: number
  sampleW: number
  sampleH: number
  ms: number
}
