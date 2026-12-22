# Scenario Studio (Android)

Native **Kotlin + Jetpack Compose** rewrite of the **RW-Style Visual Scenario Studio** (`mimr5445-dev/rok`) with an Arabic RTL war-room interface.

## Features
- **Deterministic 60 TPS Engine (`StudioEngine`)**: 14-step simulation loop with `T+Q` CommandBus, optional lockstep barrier, FNV-1a checksums, `SpatialGrid`, and double-buffer frame interpolation.
- **Bidirectional A* Navigation (`Pathfinding`)**: Connected-components domain checks, land/sea/air routing, coast penalties, and line-of-sight smoothing.
- **Tactical Map Canvas (`TacticalMapCanvas`)**: Hardware-accelerated Compose Canvas supporting pan, pinch zoom, 2.5D tilt/bearing, long-press hold-to-lock strikes, combat effects, muzzle flashes, shockwaves, craters, zones, arrows, pulses, and callouts.
- **10 Military Units & Reference Cards**: Authentic specs, linked explosion profiles, vector sprites (`UnitVectorRenderer`), and bundled `.ogg` audio effects played via Android `SoundPool`.
- **YAML DSL v0.2 Editor & Live Action Recorder**: Parse, validate, execute, record live interactions into YAML, and persist saved scenarios and settings locally with DataStore Preferences.
- **Interactive Modals**:
  - **Unit Identity Modal**: Reference card artwork, 4 spec cards, linked explosion profile stats, and sound path.
  - **Unit Showcase Modal**: Multi-angle interactive Compose Canvas inspector with faction tints, material finishes, lighting moods, exploded view, and drag rotation.
  - **Spec Modal**: DSL reference, active map anchors/zones, and copyable `CATALOG.md`.
  - **Tech Lab (5 Tabs)**: Lockstep 14-step pipeline & live telemetry, Double Buffer & HSL team-color shader preview, LogicBoolean AST compiler with trace tree, interactive Bidirectional vs. Unidirectional A* grid lab, and Equations/Evidence matrix.

## Adaptations from React Source
- Replaced Three.js/WebGL 3D modal with an interactive multi-angle 2.5D Jetpack Compose Canvas showcase.
- Replaced IndexedDB persistence with Android DataStore Preferences.
- Browser WebM video recording is omitted on Android.
