# Design System: FilmLab Atelier — Optical 3D LUT Studio

> Stitch Project ID: `3544975563248152627`
> Stitch Design System Asset: `assets/13464654032070927292`

## 1. Visual Theme & Atmosphere
A calibrated, museum-grade digital darkroom and optical color grading workstation inspired by Leica hardware, DaVinci Resolve, and Apple Pro Studio software. High-craft dark surfaces keep photographic color accuracy as the absolute hero. Zero decorative neon glows, zero floating glass blobs, zero generic dashboard clutter. Every control feels like machined anodized aluminum and precision optical glass.

## 2. Color Palette & Roles
- **Darkroom Obsidian** (`#0B0C0E`) — Primary canvas background and viewport stage backdrop
- **Anodized Slate** (`#131519`) — Left and right precision inspector panels and top command bar
- **Machined Charcoal** (`#1B1E24`) — Interactive wells, segmented controls, slider tracks, and swatch cards
- **Silvered Alabaster** (`#F2F2EF`) — Primary text, active labels, and crisp icons
- **Muted Tungsten** (`#8E929B`) — Secondary labels, telemetry captions, inactive tabs
- **Hairline Graphite** (`#262A32`) — 1px structural borders separating panels, sections, and scopes
- **Optical Amber** (`#D49A4E`) — Singular calibrated accent color for primary Export `.cube` CTA, active curve nodes, slider fills, and selected lock states

## 3. Typography Rules
- **Display & UI Sans:** Geist + PingFang SC — Crisp, neutral technical sans-serif, weight-driven hierarchy
- **Telemetry & Numerics:** JetBrains Mono / SF Mono — Mandatory for all HEX codes, CIE L*a*b* readouts, EV values, percentages, resolution, and `.cube` dimensions (`tabular-nums`)

## 4. Layout & Interaction Architecture
- **Viewport-First 3-Zone Workstation (`100dvh`)**: Dedicates >= 62% width to the unobstructed central light-table stage.
- **Left Dock (`280px`)**: Film Gate (Reference & Target dropzones) → Selective Zone Locks → Optical Scopes (RGB Histogram / 3D LUT Cube + 3-Zone Proportion Bar + CIE L*a*b* matrix).
- **Center Stage (Fluid)**: Minimal top viewfinder toolbar → Full-bleed curtain before/after comparison stage → Compact inline AI Natural-Language Colorist command bar → Collapsible bottom 12-recipe filmstrip contact dock.
- **Right Dock (`300px`)**: Interactive 4-Channel Spline Curve → 3-Tab Precision Vernier Console (`影调曝光` / `色彩 HSL` / `暗房创意`) → Pinned LUT precision (`17³` / `33³`) & quick actions footer.
