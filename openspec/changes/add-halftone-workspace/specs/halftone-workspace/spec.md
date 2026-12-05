# halftone-workspace

## Requirements

### Requirement: Raster-to-vector halftone pipeline

The halftone workspace SHALL convert an imported raster into an internal scene of vector marks
(circles, polygons, line ribbons, metaball contours) driven by a luminance field, then serialize
that scene to SVG with `fill-rule="nonzero"`. Compact marks SHALL size with √ink coverage; line
ribbons SHALL vary width linearly with ink. Parameter min/max SHALL derive from canvas size, cell
step and mark budget via a pure bounds function; `normalize` SHALL clamp every field.

#### Scenario: Empty lights with size mode

- **WHEN** the user imports a photo, chooses circle marks on a square or hex lattice with
  `minScale = 0` and tone mode `size`
- **THEN** light regions emit no marks and dark regions emit larger filled circles whose area
  tracks ink coverage

#### Scenario: Line ribbons follow tone

- **WHEN** the user selects the line grid with dropout above zero
- **THEN** the SVG contains filled ribbon polygons whose local width follows darkness and gaps
  appear where width falls below dropout

#### Scenario: Adaptive cell-size floor

- **WHEN** the canvas is large enough that `cellSize` would exceed the export mark budget
- **THEN** the bounds minimum for `cellSize` rises so the slider cannot request more marks than
  the budget

#### Scenario: Deterministic seed

- **WHEN** the same source and params (including seed) are rendered twice
- **THEN** the SVG strings are identical

### Requirement: Halftone workspace chrome

The workspace SHALL provide a preset gallery, a parameter panel with live adaptive slider ranges,
a canvas draft preview and an SVG blob result, import/clear/export actions, and no pixel drawing
tools. Generation of the full SVG SHALL run off the main thread.

#### Scenario: Export downloads SVG

- **WHEN** a result exists and the user chooses export
- **THEN** a `.svg` file downloads whose viewBox matches the configured canvas size
