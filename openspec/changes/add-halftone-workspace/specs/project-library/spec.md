# project-library — Delta

## MODIFIED Requirements

### Requirement: Project storage

The editor SHALL persist named projects in IndexedDB (database `glyph-editor`, store `projects`,
indexed by update time). Every entry SHALL carry a `kind` discriminator: `'pixel'` entries contain
the serialized pixel document, `'vector'` entries the trace session, `'gradient'` entries the
gradient session, `'svgart'` entries the authored studio scene, `'halftone'` entries the
raster-to-vector halftone session (source bitmap, params, resulting SVG, stats). All entries
contain a unique id, name, creation and update timestamps and a thumbnail. Records without a
kind SHALL upgrade to `'pixel'` on read. When IndexedDB is unavailable the library SHALL
degrade to an in-memory store with the same API.

#### Scenario: Halftone project survives reload

- **WHEN** the user opens a halftone project, adjusts params and reloads the page
- **THEN** the project reopens into the halftone workspace with the source, params and last SVG
  restored

#### Scenario: Creating a halftone project

- **WHEN** the user picks "Halftone" in the new-project dialog and names it
- **THEN** a `kind: 'halftone'` library entry is created and the route opens the halftone
  workspace awaiting an image import
