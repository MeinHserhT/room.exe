# room.exe — Design System (`DESIGN.md`)

Visual Direction: **Architectural Blueprint ("Kiến trúc xanh lam")**  
Crafted for a local-first 2D room and desk layout workbench where real-world geometry, clear clearance feedback, and drafting precision lead the interface.

---

## 1. Visual Principles

1. **Workspace first, zero marketing chrome:** The application opens directly into an active 2D floor plan canvas with preloaded furniture so users can drag, measure, and compare layouts within two seconds.
2. **Drafting-table restraint:** Cool architectural stone surfaces in light mode and deep drafting ink in dark mode keep the eye on the floor plan. One deliberate Cobalt accent guides selection and primary actions.
3. **Semantic status discipline:** Crimson and amber are reserved strictly for real spatial errors (`OUT_OF_BOUNDS`, `ITEM_OVERLAP`, `DOOR_SWING_BLOCKED`) and clearance/walkway warnings (`CLEARANCE_BLOCKED`, `NARROW_WALKWAY`), never used as decorative accents.
4. **No AI slop:** Sentence-case UI labels, no pre-heading kickers/eyebrows, no decorative chips or badges, no nested bordered card cages, and real copy in both Vietnamese and English.

---

## 2. Color Tokens (WCAG AA >= 4.5:1)

All components consume CSS custom properties from `app/globals.css` (and their Tailwind v4 `@theme inline` aliases). Theme state is applied on `<html>` via both `class="dark"` and `data-theme="dark" | "light"` (stored in `localStorage` under `room-exe-theme`).

### Light Mode (Cool Drafting Stone)

| Token | Value | Usage | Contrast Note |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F7F8FA` | Outer canvas & drafting backdrop | Base |
| `--bg-panel` | `#FFFFFF` | TopBar, Sidebar, Inspector, Modals | Elevated surface |
| `--bg-surface` | `#EFF2F6` | Secondary controls, inputs, grouped rows | Subtle separation |
| `--bg-surface-hover` | `#E5E9F0` | Hover state for subtle controls | Clear affordance |
| `--text-primary` | `#0F172A` | Primary headings, labels, item names | 17.8:1 on `#FFFFFF` |
| `--text-muted` | `#475569` | Secondary labels, dimensions, hints | 7.5:1 on `#FFFFFF`, 6.6:1 on `#EFF2F6` |
| `--border-subtle` | `#E2E8F0` | Hairline panel dividers and input edges | Clean architectural line |
| `--border-strong` | `#CBD5E1` | Active input borders and framing rules | Clear boundary |
| `--canvas-floor` | `#FFFFFF` | Interior floor fill of room boundary | High figure-ground contrast |
| `--canvas-wall` | `#1E293B` | Architectural wall stroke & fill | Crisp blueprint line |
| `--canvas-grid-minor` | `#E8EDF3` | Fine grid lines (`5 cm` / `10 cm`) | Non-intrusive |
| `--canvas-grid-major` | `#CFD8E3` | Major grid lines (`50 cm` / `100 cm`) | Structural rhythm |
| `--canvas-desk-surface` | `#F4EFE6` | Desk surface fill in `desk` mode | Subtle warm drafting wood |
| `--accent` | `#1D4ED8` | Cobalt accent text, icons, selection stroke | 7.1:1 on `#FFFFFF` |
| `--accent-solid` | `#1D4ED8` | Primary CTA button fill | 7.1:1 with `#FFFFFF` text |
| `--accent-solid-hover` | `#1E40AF` | Primary CTA hover fill | 9.3:1 with `#FFFFFF` text |
| `--accent-fg` | `#FFFFFF` | Foreground on `--accent-solid` | High contrast |
| `--accent-soft` | `rgba(29, 78, 216, 0.10)` | Active tab tint & selection halo | Subtle highlight |
| `--accent-ring` | `rgba(29, 78, 216, 0.35)` | `focus-visible` outline halo | Keyboard clarity |

### Dark Mode (Deep Architectural Ink)

| Token | Value | Usage | Contrast Note |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#0F141B` | Outer canvas & drafting backdrop | Deep ink base |
| `--bg-panel` | `#161D27` | TopBar, Sidebar, Inspector, Modals | Elevated surface |
| `--bg-surface` | `#1E2736` | Secondary controls, inputs, grouped rows | Clear step from panel |
| `--bg-surface-hover` | `#263245` | Hover state for subtle controls | Clear affordance |
| `--text-primary` | `#F1F5F9` | Primary headings, labels, item names | 15.8:1 on `#161D27` |
| `--text-muted` | `#94A3B8` | Secondary labels, dimensions, hints | 6.3:1 on `#161D27`, 5.4:1 on `#1E2736` |
| `--border-subtle` | `#253041` | Hairline panel dividers and input edges | Subtle ink rule |
| `--border-strong` | `#36455B` | Active input borders and framing rules | Clear boundary |
| `--canvas-floor` | `#131A24` | Interior floor fill of room boundary | Low glare drafting floor |
| `--canvas-wall` | `#CBD5E1` | Architectural wall stroke & fill | Crisp blueprint line |
| `--canvas-grid-minor` | `#1A2330` | Fine grid lines | Non-intrusive |
| `--canvas-grid-major` | `#263347` | Major grid lines | Structural rhythm |
| `--canvas-desk-surface` | `#1F2630` | Desk surface fill in `desk` mode | Muted slate-wood surface |
| `--accent` | `#60A5FA` | Cobalt accent text, icons, selection stroke | 7.5:1 on `#161D27` |
| `--accent-solid` | `#2563EB` | Primary CTA button fill | 5.17:1 with `#FFFFFF` text |
| `--accent-solid-hover` | `#1D4ED8` | Primary CTA hover fill | 7.1:1 with `#FFFFFF` text |
| `--accent-fg` | `#FFFFFF` | Foreground on `--accent-solid` | WCAG AA compliant |
| `--accent-soft` | `rgba(96, 165, 250, 0.14)` | Active tab tint & selection halo | Subtle highlight |
| `--accent-ring` | `rgba(96, 165, 250, 0.42)` | `focus-visible` outline halo | Keyboard clarity |

### Semantic Status & Drafting Overlay Tokens

| Token | Light | Dark | Purpose |
| :--- | :--- | :--- | :--- |
| `--status-error` | `#DC2626` | `#F87171` | Overlap, out-of-bounds, door swing collision stroke |
| `--status-error-text` | `#B91C1C` | `#FCA5A5` | Error label text (WCAG AA on panels) |
| `--status-error-soft` | `rgba(220, 38, 38, 0.12)` | `rgba(248, 113, 113, 0.16)` | Error fill highlight |
| `--status-warning` | `#D97706` | `#FBBF24` | Narrow walkway (`< 60 cm`) & blocked clearance stroke |
| `--status-warning-text` | `#92400E` | `#FCD34D` | Warning label text (WCAG AA >= 6.1:1 on panels & soft tint) |
| `--status-warning-soft` | `rgba(217, 119, 6, 0.14)` | `rgba(251, 191, 36, 0.16)` | Warning fill highlight |
| `--status-success` | `#166534` | `#4ADE80` | Link copied / PNG exported confirmation (WCAG AA >= 6.0:1) |
| `--status-success-soft` | `rgba(21, 128, 61, 0.12)` | `rgba(74, 222, 128, 0.15)` | Success toast surface |
| `--item-fill-neutral` | `#F8FAFC` | `#1E2736` | Default architectural furniture base fill |
| `--item-stroke` | `#334155` | `#CBD5E1` | Furniture technical outline |
| `--clearance-fill` | `rgba(29, 78, 216, 0.08)` | `rgba(96, 165, 250, 0.12)` | Translucent clearance zone fill |
| `--clearance-stroke` | `rgba(29, 78, 216, 0.45)` | `rgba(96, 165, 250, 0.55)` | Dashed clearance outline |
| `--snap-guide` | `#1D4ED8` | `#60A5FA` | Smart alignment guide line during drag |
| `--measure-line` | `#475569` | `#94A3B8` | Distance dimension lines on canvas |

---

## 3. Typography

Two font families loaded via `next/font/google`:

- **Primary Sans (`--font-sans`):** `Be Vietnam Pro` (`400`, `500`, `600`, `700`, Latin + Vietnamese) — sharp diacritics for bilingual VI/EN workspace chrome.
- **Technical Mono (`--font-mono`):** `JetBrains Mono` (`400`, `500`) — strictly for technical `cm` / `m` / `ft/in` measurements, coordinate readouts, and area readouts. Never used for decorative prose.

### Scale (3-size body discipline, zero `< 13px` above the fold)

| Token | Size | Line Height | Usage |
| :--- | :--- | :--- | :--- |
| `--text-heading` | `1rem` (`16px`) | `1.35` | Modal titles, section headings (`font-semibold`, `tracking: -0.015em`) |
| `--text-body` | `0.875rem` (`14px`) | `1.5` | Buttons, inputs, catalog items, body prose |
| `--text-sm` | `0.8125rem` (`13px`) | `1.4` | Secondary hints, inspector metadata, unit labels |
| Brand wordmark (`room.exe`) | `1.0625rem` (`17px`) | `1.2` | TopBar brand mark (`font-bold`, `tracking: -0.025em`) — exempt from body scale |

Rules:
- Apply `font-variant-numeric: tabular-nums` (`.tabular-nums`) to all measurements, prices, zoom percentages, and dimension inputs.
- Use sentence case for all UI labels and headers (avoid tracked-out `ALL CAPS` micro-labels).
- Apply `text-wrap: balance` to modal and empty-state headings.

---

## 4. Radii, Spacing & Elevation

### Nested Corner Rule (`inner = outer - padding`)

- `--radius-panel`: `12px` (modals, floating canvas bars, mobile bottom sheets)
- `--radius-control`: `8px` (buttons, text/number inputs, segmented control shells)
- `--radius-inner`: `6px` (active pill inside a `p-0.5` / `2px` segmented control, compact icon buttons inside panels)
- `--radius-chip`: `4px` (canvas dimension readouts)

### Layout Rhythm

- TopBar height: `56px` (`3.5rem`), single-line desktop chrome.
- Left Catalog Sidebar: `272px` (`17rem`) on `lg+` (`>= 1024px`).
- Right Inspector Panel: `296px` (`18.5rem`) on `lg+` (`>= 1024px`).
- Mobile (`< 1024px`): 2 sidebars collapse into smooth bottom sheets / drawers with minimum `44×44px` tap targets.
- Group related controls with spacing and `1px` `--border-subtle` dividers rather than nested bordered cards.

---

## 5. Motion & Reduced-Motion Architecture

All transitions specify explicit GPU-composited properties (`transform`, `opacity`, `clip-path`, or `background-color`/`color`/`border-color` on buttons). Never use `transition: all` / `transition-all`.

| Token | Value | Purpose |
| :--- | :--- | :--- |
| `--ease-out-smooth` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entrances, modals, drawers, toggles, tooltips |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | On-screen position/layout morphs |
| `--dur-fast` | `150ms` | Hover states, press feedback, exit transitions (~20% faster than enter) |
| `--dur-base` | `240ms` | Segmented toggles, popovers, tooltips, tabs |
| `--dur-slow` | `380ms` | Accordions, collapsible sections, mobile sheets |
| `--press-scale` | `0.97` | Active button press feedback |
| `--popover-scale` | `0.95` | Popover/modal initial entrance scale |

### Direct Manipulation Rule (Canvas)
Furniture dragging, rotating, resizing, and canvas panning follow pointer coordinates **1:1 with zero CSS easing lag**.

### Instant Theme Switch
When toggling light/dark mode, add `.theme-switching` to `<html>` for one animation frame (`requestAnimationFrame` -> `requestAnimationFrame` remove). CSS freezes all transitions via `html.theme-switching *:not(.theme-icon)` while allowing `.theme-icon` (Sun/Moon swap) to crossfade and rotate cleanly over `300ms var(--ease-out-smooth)`.

### Scoped `prefers-reduced-motion: reduce`
Ambient animations and scroll behavior are suppressed under `prefers-reduced-motion: reduce`, while explicit user-triggered `.ui-ease` controls (toggles, drawers, accordions, tooltips) retain smooth ease-out feedback. Never apply `motion-reduce:transition-none` to `.ui-ease` elements.
