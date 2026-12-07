<!-- impeccable:product-schema 1 -->

# room.exe Product Specification

## Platform

web

## Users

- Renters, students, and home decorators in Vietnam and globally who want to plan and visualize real-scale room layouts before buying or moving furniture.
- Bilingual users switching between Vietnamese (`vi`, default) and English (`en`), with metric (`cm` / `m²`) or imperial display units and `VND` / `USD` budget tracking.

## Product Purpose

Let anyone arrange a real centimeter-scale room directly inside an interactive 3D anime room diorama in the browser, testing fit, door swings, clearances, furniture styles, room finishes, and lighting moods without installing desktop CAD software or creating an account.

## Positioning

- **100% pure 3D anime room builder**: replaces the flat 2D floorplan view completely with a living 3D diorama backed by the exact centimeter geometry engine (`lib/geometry/*`).
- **Real fit plus creative styling**: combines practical spatial checks (snap-to-wall/grid, soft overlap warnings, door-swing clearance, narrow walkway warnings, A/B layout variants, item budget, and URL sharing) with immediate visual delight (cel-shaded stylized furniture, quick design swaps, custom `.glb`/`.gltf` model uploads, and three real-time lighting moods).

## Operating Context

- Local-first browser application built with Next.js 15, React 19, TypeScript, Tailwind CSS v4, Zustand, Three.js, React Three Fiber, and `@react-three/drei`.
- Runs directly on desktop and mobile viewports with zero sign-up wall, saving state locally in the browser and sharing layouts via compressed URL state (`lz-string`).
- Opens directly into a full-viewport interactive 3D room stage with preloaded furniture so users can orbit, drag, swap styles, and compare layouts immediately.

## Capabilities and Constraints

- **Direct 3D manipulation**: drag furniture on the room floor with wall/grid snapping while OrbitControls auto-locks during drag; rotate in 90-degree increments; resize in real centimeters.
- **Quick Swap and finishes**: 2 to 3 distinct stylized 3D designs per furniture type, in-place preset swapping, color/material swatches, 5 floor finishes, and 5 wall finishes.
- **Custom 3D model import**: users can upload local `.glb` / `.gltf` models from their computer and place them at real-world scale in the room.
- **Smart 360-degree camera**: automatic cutaway diorama walls based on orbit angle plus 3 camera presets (`diorama`, `eye-level`, `top-down`).
- **Lighting moods**: real-time switching between `afternoon` (golden-hour default), `morning` (clear daylight), and `night` (twilight with glowing lamps and screens).
- **Geometry engine continuity**: preserves rectangular and L-shaped boundaries, openings (doors, windows, outlets), non-blocking rugs, spatial validation rules, variant comparison, budget calculation, and share links.
- **Constraints**: client-side WebGL rendering without a backend database; uploaded `.glb`/`.gltf` binary assets live locally in the user's browser session/storage rather than being uploaded to a server.

## Brand Commitments

- **Cozy slice-of-life anime diorama tone**: warm, inviting, lived-in storytelling atmosphere rather than sterile CAD drafting.
- **Honest bilingual copy**: natural Vietnamese and English UI copy with sentence-case labels and zero fabricated metrics, marketing fluff, or placeholder boilerplate.
- **Clear spatial truth**: spatial warnings and dimension readouts remain grounded in exact centimeter math even when rendered in a stylized 3D world.

## Evidence on Hand

- All 6 product and interaction decisions confirmed directly with the user during the v2 discovery session:
  1. Pure 3D anime diorama replacing the 2D blueprint view while keeping the centimeter geometry, snap, collision warnings, A/B variants, budget, and URL share engine.
  2. Direct 3D floor drag-and-drop with auto-locked orbit during drag, 90-degree rotation, Quick Swap (2 to 3 3D styles per furniture type, in-place preset swap, swatches, 5 floor and 5 wall finishes), and local `.glb`/`.gltf` upload.
  3. Three.js + React Three Fiber + Drei cel-shading (`MeshToonMaterial`, dark-ink outlines, soft shadows, procedural cm-scaled meshes, `GLTFLoader`).
  4. Cozy slice-of-life anime diorama mood with 3 real-time lighting moods (`afternoon` default, `morning`, `night`).
  5. Smart 360-degree auto-cutaway walls and 3 camera presets (`diorama`, `eye-level`, `top-down`).
  6. Full-bleed 3D stage with airy floating TopBar, collapsible left Catalog/Finishes/GLB dock, and contextual floating Quick-Swap card on selection.

## Product Principles

1. **Stage first**: keep the 3D room unobstructed at 100% viewport with compact floating controls that get out of the way.
2. **Direct manipulation feels effortless**: pointer drag on the floor tracks 1:1 with reliable snapping and never fights camera orbiting.
3. **Swap before rebuilding**: changing a furniture style, color, finish, or room mood takes one click in place without losing position or budget data.
4. **Warnings guide, never block**: soft spatial errors and clearance warnings highlight exact issues cleanly without trapping the user.

## Accessibility & Inclusion

- Maintain WCAG AA contrast (>= 4.5:1) across every floating HUD control, readout, and status label in both daylight and twilight night themes.
- Full keyboard accessibility with visible focus rings, logical tab order, and keyboard shortcuts for undo/redo, rotate, delete, and camera switching.
- Respect `prefers-reduced-motion` for ambient animations while preserving smooth user-triggered disclosures.
- Bilingual Vietnamese and English support with proper Vietnamese diacritics and responsive mobile tap targets (>= 44x44px).
