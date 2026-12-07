# room.exe

Ứng dụng web 2D cục bộ giúp kê thử nội thất phòng ở theo kích thước thực tế (`cm` / `in`) ngay trên trình duyệt, không cần đăng nhập hay backend.

A local-first 2D room layout planner to real scale (`cm` / `in`) running directly in the browser, with zero sign-up or backend required.

---

## Tính năng chính / Key Features

### Tiếng Việt
- **Mở lên dùng ngay:** Nạp sẵn bản vẽ mẫu phòng trọ `15.7 m²` kèm 2 phương án bố trí, mẫu phòng ngủ chữ L và mẫu phòng trống để kéo thả tức thì.
- **Kích thước thực 1:1 (`cm` / `in`):** Hỗ trợ phòng chữ nhật và phòng chữ L (`120 cm` đến `2000 cm`), cửa ra vào kèm vòng cung mở 4 hướng, cửa sổ và ổ cắm điện gắn tường.
- **Thư viện đồ & đồ tùy chỉnh:** 22 mẫu nội thất phổ biến (giường, tủ cánh mở/lùa, bàn làm việc, sofa, tủ lạnh, máy giặt, thảm...) cùng form tạo món đồ theo kích thước riêng.
- **Kéo thả 60fps & tự động đo đạc:** Hít lưới `5 cm`, hít tường và căn thẳng cạnh (giữ `Alt` để tắt hít), đo khoảng cách 4 hướng tới tường hoặc đồ kế bên, giữ lịch sử Undo/Redo 50 bước.
- **Kiểm tra không gian trực tiếp:** Tự động phát hiện đồ vượt tường, đè nhau, chắn vòng cung mở cửa, chắn vùng mở tủ và cảnh báo lối đi hẹp dưới `60 cm`.
- **So sánh tối đa 5 phương án:** Nhân bản `Phương án A / B / C` để thử nhiều cách kê khác nhau trên cùng mặt bằng.
- **Dự toán chi phí & chia sẻ link:** Gom nhóm số lượng đồ, tính tổng theo `VND` hoặc `USD`, sao chép bảng dạng Markdown/CSV, nén toàn bộ bản vẽ vào đường dẫn URL (`#s=...`) và tự lưu cục bộ trong `localStorage`.
- **Xuất ảnh bản vẽ PNG 2x / 3x:** Tùy chọn nền sáng/tối, bật tắt lưới, vùng mở cửa, kích thước và khung chú thích để gửi tin nhắn hoặc in ấn.
- **Song ngữ VI / EN, Sáng / Tối & Mobile:** Tương thích trình duyệt di động với thanh công cụ chạm tối thiểu `44×44 px`, kéo 1 ngón và pinch-zoom 2 ngón.

### English
- **Instant workspace:** Opens directly into a preloaded `15.7 m²` studio plan with two layout options, plus L-shaped bedroom and empty room templates.
- **True-to-scale drafting (`cm` / `in`):** Rectangle and L-shaped rooms (`120 cm` to `2000 cm`) with doors (4 swing directions), double-pane windows, and wall outlets.
- **Catalog & custom items:** 22 everyday room presets (beds, wardrobes, desks, sofas, appliances, rugs) plus a custom dimension builder.
- **60fps canvas & live measurements:** `5 cm` grid snap, wall snap, and edge/center alignment guides (hold `Alt` to disable snap), 4-direction clearance rays, and 50-step Undo/Redo history.
- **Real-time spatial checks:** Flags out-of-bounds items, overlaps, blocked door swings, obstructed clearance zones, and walkways narrower than `60 cm`.
- **Compare up to 5 layout options:** Duplicate `Option A / B / C` to test alternative arrangements side by side.
- **Budget summary & URL sharing:** Groups identical items, calculates totals in `VND` or `USD`, copies tables as Markdown/CSV, compresses the full project into a shareable `#s=...` URL hash, and auto-saves to `localStorage`.
- **High-resolution PNG export (2x / 3x):** Generates standalone blueprint images with light/dark themes, optional grid, clearance zones, dimensions, and furniture legend.
- **Bilingual VI / EN, Light / Dark & Mobile:** Responsive bottom sheets (`44×44 px` tap targets), single-finger drag, and two-finger pinch-zoom on phones and tablets.

---

## Phím tắt / Keyboard Shortcuts

| Phím / Key | Tiếng Việt | English |
| :--- | :--- | :--- |
| `Ctrl / Cmd + Z` | Hoàn tác | Undo |
| `Ctrl / Cmd + Shift + Z` hoặc `Ctrl + Y` | Làm lại | Redo |
| `R` | Xoay món đồ đang chọn `90°` | Rotate selected item `90°` |
| `Ctrl / Cmd + D` | Nhân bản món đồ đang chọn | Duplicate selected item |
| `Delete` / `Backspace` | Xóa món đồ hoặc chi tiết tường đang chọn | Delete selected item or wall opening |
| `Arrow keys` | Dịch chuyển `1 cm` | Nudge by `1 cm` |
| `Shift + Arrow keys` | Dịch chuyển `10 cm` | Nudge by `10 cm` |
| `0` | Căn phòng vừa khung nhìn | Fit floor plan to screen |
| `Space + Drag` | Di chuyển vùng nhìn (pan) | Pan canvas |
| `Alt + Drag` | Tạm tắt hít lưới khi kéo/resize | Temporarily disable snap while dragging |
| `Escape` | Đóng hộp thoại hoặc bỏ chọn | Close active modal/sheet or clear selection |

---

## Cài đặt & chạy cục bộ / Local Setup & Scripts

Yêu cầu Node.js `>= 20` và `npm`. / Requires Node.js `>= 20` and `npm`.

```bash
npm install
npm run dev
```

Mở `http://localhost:3000` trên trình duyệt. / Open `http://localhost:3000` in your browser.

### Scripts

| Command | Mô tả / Description |
| :--- | :--- |
| `npm run dev` | Chạy server phát triển Next.js / Start Next.js development server |
| `npm run build` | Build bản production tĩnh / Build production bundle |
| `npm run start` | Chạy bản production sau khi build / Serve production build |
| `npm run typecheck` | Kiểm tra TypeScript strict (`tsc --noEmit`) / Run TypeScript strict checks |
| `npm run lint` | Kiểm tra ESLint (`eslint .`) / Run ESLint |
| `npm test` | Chạy toàn bộ unit test qua `tsx --test` / Run all unit tests with `tsx --test` |
| `npm run predeploy:check` | Chạy đầy đủ `typecheck + lint + test + build` / Full release gate check |

---

## Kiến trúc tổng quan / Architecture Summary

```text
app/
  layout.tsx          # Font loading (Be Vietnam Pro, JetBrains Mono) & zero-flash theme init
  globals.css         # Architectural Blueprint semantic tokens (Light/Dark, WCAG AA, motion)
  page.tsx            # Client hydration (URL hash -> localStorage -> template) & workspace shell
components/
  TopBar.tsx          # Project title, variant switcher, undo/redo, unit/locale/theme, modals
  CatalogSidebar.tsx  # Room presets, wall openings quick-add, custom furniture form
  InspectorPanel.tsx  # Room overview, spatial issue list, item & opening property editors
  MobileInspectorSheet.tsx  # Mobile bottom sheet (Catalog, Inspector, Tools/Menu) & selection bar
  RoomConfigModal.tsx       # Rectangle & L-shape room editor with live blueprint preview
  BudgetSummaryModal.tsx    # Itemized budget table (VND/USD) with Markdown & CSV export
  TemplatePickerModal.tsx   # Starter room template gallery with mini SVG previews
  ExportModal.tsx           # Live 2x/3x PNG blueprint renderer, preview, download & clipboard copy
  canvas/                   # 60fps interactive SVG floor plan (FloorCanvas, RoomShellLayer,
                            # FurnitureSymbol, MeasurementGuides, CanvasControls)
hooks/
  useCanvasInteractions.ts  # Pointer drag, resize, rotate, pinch-zoom, wheel zoom, auto-fit
  useKeyboardShortcuts.ts   # Global workspace shortcuts with input/IME/modal guards
lib/
  geometry/           # Pure TypeScript 2D geometry (polygons, OBBs, SAT collision, snap, rays)
  catalog/            # Curated room furniture presets & color swatches
  templates.ts        # Starter room templates (15.7 m² studio, L-shaped bedroom, empty room)
  units.ts            # Metric (cm/m) & Imperial (ft/in) formatting, parsing, currency formatting
  i18n.ts             # Complete VI / EN dictionary
  share.ts            # LZ-String URL hash codec, strict schema validation & URL sanitization
  export-png.ts       # Self-contained SVG-to-Canvas high-resolution PNG exporter
store/
  useLayoutStore.ts   # Zustand project state, 50-step coalesced Undo/Redo, localStorage persist
  useUiStore.ts       # Viewport zoom/pan, selection, layer toggles, locale, theme & modal state
```

Hệ thống thiết kế màu sắc, tỷ lệ chữ và chuyển động được ghi rõ trong [`DESIGN.md`](./DESIGN.md).  
Color tokens, typography scale, and motion rules are documented in [`DESIGN.md`](./DESIGN.md).
