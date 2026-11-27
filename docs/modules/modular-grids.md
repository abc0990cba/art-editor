# Modular grids — technical notes

## Scope

Modular documents paint onto **every column-track × row-track face** of a parametric track grid
(`modularSquare` in MVP). Each face has **two paint regions** defined by inset/rounding:

1. **Inner module** — rounded+inset shape inside the track box
2. **Outer frame** — the track rectangle minus the module (square-with-hole / corner leftovers)

Together with gutters and crossings, that makes the gaps of the skeleton first-class ink — not
“dead” checkerboard. Soft fusion and non-square families remain backlog.

## Locked model (MVP)

| Topic | Choice |
|---|---|
| Paint address | Face × {inner, frame} |
| Ink buffer | `paintCount = 2 × faces` (inners then frames) |
| Hit-test | `hitPaint`: module first, else frame if area remains |
| Geometry | `modulePath` + `framePath` (evenodd hole) |
| Overlay | Track skeleton + module guides |
| Neighbor merge | No flush/metaballs unless opted in |

## Testing

[`modular.test.ts`](../../src/engine/modular/modular.test.ts)

## Backlog

- Soft fusion (explicit).
- Face families / CellShapeId modules.
