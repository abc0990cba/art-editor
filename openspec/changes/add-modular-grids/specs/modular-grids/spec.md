## Purpose

Modular documents paint palette ink onto **every track×track slot** of a parametric track
grid (`modularSquare`), rendering each slot as a rounded-rect module and composing
same-color modules with hard path union — CreateX-style skeleton paint (wide cells, gutters,
and crossings).

## Requirements

### Requirement: Document kind

The system SHALL distinguish `docKind: 'lattice' | 'modular'`. Lattice documents keep the
existing `Grid` pipelines. Modular documents SHALL ignore lattice-only features (sub-detail,
grid rotation, texture, wallpaper symmetry) for paint/render.

#### Scenario: Create modular project

- **WHEN** the user creates a modular project with wide-slot counts N×M
- **THEN** the document SHALL have `docKind === 'modular'` and a buffer sized to the full
  column-track × row-track matrix (including gutters)

### Requirement: Track patterns

Column and row patterns SHALL expand to alternating wide/gutter tracks ending on a wide,
with sizes from literals, comma lists, or the safe DSL (`i,n,W,g`, arithmetic, `sin`/`cos`/
`lerp`/`min`/`max`, ternary). Raw `eval` SHALL NOT be used.

#### Scenario: Alternate wide/gutter

- **WHEN** the column pattern is wide=`48`, gutter=`8` with `slotCols=3`
- **THEN** resolved column tracks SHALL be `[48, 8, 48, 8, 48]` (wide, gutter, …, wide)

### Requirement: Full-slot paint address

Paintable cells SHALL be every column-track × row-track intersection (wide×wide, wide×gutter,
gutter×wide, gutter×gutter). The ink buffer length SHALL equal `colTracks.length *
rowTracks.length`. Pointer hits on any track cell SHALL resolve via `slotAt`.

#### Scenario: Paint a wide slot

- **WHEN** the user pencils inside a wide×wide slot
- **THEN** that slot's buffer index SHALL receive the palette color

#### Scenario: Paint a gutter crossing

- **WHEN** the pointer is over a gutter×gutter or wide×gutter cell
- **THEN** that cell SHALL be a valid paint target (not a miss)

### Requirement: Inner module and outer frame paint

Each track×track face SHALL expose two paint regions when `inset`/`cornerRadius` leave a gap:
the **inner module** (rounded+inset) and the **outer frame** (face rectangle minus the module,
evenodd). Pointer hits on the module SHALL paint the inner region; hits in the face but outside
the module SHALL paint the frame. Same-palette-color regions SHALL compose as a hard union.
The overlay SHALL stroke track skeleton lines and rounded+inset module guides.

#### Scenario: Paint the frame gap

- **WHEN** `inset` or `cornerRadius` is nonzero and the pointer is in a face outside the module
- **THEN** that click SHALL paint the outer frame region (not the full channel as one rect)

#### Scenario: Paint the inner module

- **WHEN** the pointer is inside the rounded+inset module of a face
- **THEN** that click SHALL paint only the inner module region

### Requirement: Topology resample

Changing wide-slot counts or resolved track topology SHALL push one history checkpoint and
SHALL resample ink by mapping each new slot center through the previous `slotAt`.

#### Scenario: Grow slot columns

- **WHEN** `slotCols` increases and prior ink existed
- **THEN** overlapping slot centers SHALL keep their colors and new slots SHALL be empty

### Requirement: MVP tools

Modular mode SHALL support pencil, eraser, flood fill (4-neighbor on the full slot grid),
eyedropper, and undo/redo.

#### Scenario: Flood fill slots

- **WHEN** the user flood-fills a slot region of equal color
- **THEN** the fill SHALL spread only through orthogonally adjacent slots of that color
