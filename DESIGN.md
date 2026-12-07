# room.exe Design System (`DESIGN.md`)

## Direction & Dials

- **Visual World**: Cozy Slice-of-Life Anime Diorama (Ghibli / Makoto Shinkai golden-hour studio).
- **Mode**: Interactive 3D Anime Room Decorator (Operate + Experience), full-bleed 100% viewport 3D stage with airy floating HUD panels.
- **Dials**: `ENERGY 2` / `RHYTHM 2` / `MOTION 2`.
- **Palette Discipline**: 2 warm neutrals + 1 deliberate Persimmon/Vermilion accent; Crimson and Ochre Amber reserved strictly for spatial errors and clearance warnings.
- **Anti-Slop Rules**: Sentence-case bilingual VI/EN copy, zero em-dashes, zero decorative badges, zero nested bordered card cages, zero `transition-all`.

## Colors

HUD components consume CSS custom properties from `app/globals.css` and Tailwind v4 `@theme inline` aliases. `<html>` carries `data-theme="light" | "dark"` and `.dark` (`morning` and `afternoon` map to Daylight HUD; `night` maps to Twilight Night HUD). All text/control pairs verified >= 4.5:1 WCAG AA.

### Daylight HUD (`morning` & `afternoon`)

| Token | Value | Role | Contrast |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#EFE7D8` | Warm sunlit stage backdrop | Base |
| `--bg-panel` | `#FCFBF8` | Washi-Ivory floating HUD panels | Surface 1 |
| `--bg-surface` | `#F4EFE6` | Warm cream inputs, controls, rows | Surface 2 |
| `--bg-surface-hover` | `#EAE2D4` | Hover fill for subtle controls | State |
| `--text-primary` | `#1E1B2E` | Deep indigo-ink primary text | 16.2:1 / 14.7:1 |
| `--text-muted` | `#524E66` | Muted slate-ink secondary copy | 7.7:1 / 6.9:1 |
| `--border-subtle` | `#DFD9CE` | Warm hairline dividers | Rule |
| `--border-strong` | `#C8BEB0` | Active borders and framing | Boundary |
| `--accent` | `#C2411D` | Anime Persimmon text, icons, focus | 5.0:1 / 4.5:1 |
| `--accent-solid` | `#C2411D` | Primary CTA fill (`#FFFFFF` fg) | 5.2:1 |
| `--accent-solid-hover` | `#A63516` | Primary CTA hover (`#FFFFFF` fg) | 6.7:1 |
| `--accent-soft` | `#FCEEE8` | Active pill and selection tint | 4.6:1 w/ accent |
| `--status-error-text` | `#C81E3A` | Spatial error (Crimson) | 5.5:1 / 4.7:1 soft |
| `--status-warning-text` | `#9A4A06` | Clearance warning (Ochre) | 6.1:1 / 5.1:1 soft |
| `--status-success` | `#166534` | Confirmation state | 6.9:1 |

### Twilight Night HUD (`night` / `.dark` / `[data-theme="dark"]`)

| Token | Value | Role | Contrast |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#121626` | Deep anime twilight backdrop | Base |
| `--bg-panel` | `#1A2033` | Deep Twilight Ink HUD panels | Surface 1 |
| `--bg-surface` | `#232B42` | Elevated twilight controls | Surface 2 |
| `--bg-surface-hover` | `#2C3654` | Hover fill for dark controls | State |
| `--text-primary` | `#F4F1EA` | Moonlight primary text | 14.3:1 / 12.5:1 |
| `--text-muted` | `#B4BCD4` | Lavender-slate secondary copy | 8.5:1 / 7.4:1 |
| `--border-subtle` | `#323D5C` | Indigo-ink hairline dividers | Rule |
| `--border-strong` | `#45537A` | Active input borders | Boundary |
| `--accent` | `#FF8E63` | Warm lantern text, icons, focus | 7.2:1 / 6.2:1 |
| `--accent-solid` | `#C8451F` | Primary CTA fill (`#FFFFFF` fg) | 4.85:1 |
| `--accent-solid-hover` | `#B23A18` | Primary CTA hover (`#FFFFFF` fg) | 6.0:1 |
| `--accent-soft` | `rgba(255,142,99,0.16)` | Active pill and selection tint | 5.4:1 w/ accent |
| `--status-error-text` | `#FB7185` | Spatial error | 6.0:1 / 4.7:1 soft |
| `--status-warning-text` | `#FBBF24` | Clearance warning | 9.7:1 / 6.9:1 soft |
| `--status-success` | `#4ADE80` | Confirmation state | 9.3:1 |

## Typography

- **Sans (`--font-sans`)**: `Be Vietnam Pro` (`400`–`700`, Latin + Vietnamese) for bilingual HUD controls.
- **Mono (`--font-mono`)**: `JetBrains Mono` (`400`, `500`) strictly for tabular `cm` / `m²` / `ft` readouts and prices (`.tabular-nums`). Never used for prose.
- **Scale**: `--text-heading` `16px`, `--text-body` `14px`, `--text-sm` `13px`. Zero sub-`13px` labels above the fold.

## Surfaces & Components

- **Full-Bleed Stage**: 3D canvas occupies `100vw x 100dvh`; floating HUD uses `.hud-surface` (`--hud-glass`, `12px` blur, `--shadow-panel`).
- **Floating Chrome**: Airy TopBar (`56px`), collapsible left Catalog / Finishes / GLB dock (`280px` desktop, bottom sheet mobile), contextual Quick-Swap card on selection.
- **Nested Radii**: `--radius-panel` `14px`, `--radius-control` `10px`, `--radius-inner` `7px`, `--radius-chip` `6px`.
- **Ergonomics**: Global `cursor: pointer` on enabled controls, `2px` `--accent` `:focus-visible` ring, themed `::selection`, `caret-color`, slender scrollbars, >= `44x44px` mobile tap targets.

## 3D Anime Shading & Lighting

- **Cel-Shading**: `MeshToonMaterial` with 3-step nearest-filtered gradient maps, crisp dark-ink outlines (`#231F32` daylight, `#101322` night), real-time soft PCF shadows on `cm`-scaled procedural meshes and uploaded `.glb`/`.gltf` models.
- **3 Lighting Moods**:
  - `afternoon` (default): Golden-hour directional sun (`#FFBE76`) + volumetric window shafts, indigo-lavender fill (`#8B8CC7`), sky `#F2DEC4`.
  - `morning`: Cerulean daylight (`#FFF7E8` key, `#B9DCFF` hemisphere fill), crisp soft shadows, sky `#DCEEFF`.
  - `night`: Deep twilight ambient (`#2A3562`), moonlight rim (`#8AA4FF`), glowing lamps & screens (`#FFB463` point lights + emissive materials), sky `#121626`.
- **Smart Auto-Cutaway**: Camera-facing walls smoothly cut away for 360-degree visibility across `diorama`, `eye-level`, and `top-down` presets.

## Motion

- **Explicit Properties Only**: Transition `transform`, `opacity`, `clip-path`, `background-color`, `color`, `border-color`. Never use `transition-all`.
- **Tokens**: `--ease-out-smooth` `cubic-bezier(0.22, 1, 0.36, 1)`, `--dur-fast` `150ms`, `--dur-base` `240ms`, `--dur-slow` `380ms`, `--press-scale` `0.97`, `--popover-scale` `0.95`.
- **Direct 3D Drag**: Floor pointer raycasts move items 1:1 with zero lag while OrbitControls auto-locks.
- **Theme & Reduced Motion**: `.theme-switching` freezes surface transitions for one frame while `.theme-icon` animates. Scoped `prefers-reduced-motion: reduce` suppresses ambient motion while preserving `.ui-ease` disclosures.
