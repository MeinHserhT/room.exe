# room.exe v2: 3D Anime Interactive Room Builder

Ứng dụng web 3D cục bộ giúp dựng và trang trí phòng theo kích thước thực tế (`cm` / `in`) trong mô hình diorama phong cách anime ngay trên trình duyệt, không cần đăng nhập hay backend.

A local-first 3D anime interactive room builder to real centimeter scale (`cm` / `in`) running directly in the browser, with zero sign-up or backend required.

---

## Tính năng chính / Key Features

### Tiếng Việt
- **Phòng 3D cel-shading phong cách anime:** Dùng `MeshToonMaterial` 3 bậc sáng tối, viền mực đậm rõ nét, bóng đổ mềm theo thời gian thực và 3 mẫu phòng dựng sẵn (phòng trọ `15.7 m²`, phòng ngủ chữ L, phòng trống) để xoay và sắp xếp ngay khi mở trang.
- **Kéo thả trực tiếp trên sàn 3D:** Kéo nội thất 1:1 ngay trên mặt sàn với tính năng tự khóa góc xoay camera khi kéo, hít lưới `5 cm`, hít tường và căn thẳng cạnh (giữ `Alt` để tắt hít), giữ lịch sử Hoàn tác / Làm lại 50 bước.
- **Đổi nhanh 49 kiểu dáng 3D & bảng màu:** 22 mẫu đồ phổ biến với 49 kiểu thiết kế 3D khác nhau (giường, tủ cánh mở/lùa, bàn học, sofa, kệ sách, đèn, cây cảnh, thảm...), đổi kiểu tại chỗ bằng 1 cú nhấp cùng 8 gam màu anime mà không mất vị trí hay giá tiền.
- **5 kiểu sàn & 5 màu tường:** Chuyển tức thì giữa sàn gỗ sồi, gỗ óc chó, xương cá bạch dương, chiếu tatami, gạch kem cùng 5 tông tường thạch cao, kem ấm, xám xanh, xô thơm và lam đêm.
- **3 tâm trạng ánh sáng thời gian thực:** Chuyển giữa `Sáng` (nắng sớm trong trẻo), `Chiều` (nắng vàng xiên qua cửa sổ mặc định) và `Đêm` (hoàng hôn chạng vạng kèm đèn bàn, đèn ngủ và màn hình phát sáng, tự đồng bộ giao diện HUD tối).
- **Tải lên mô hình 3D riêng (`.glb` / `.gltf`):** Hỗ trợ nhập tệp `.glb` / `.gltf` tối đa `25 MB` từ máy tính, tự căn tỷ lệ theo kích thước `cm` đặt sẵn, lưu cục bộ trong `IndexedDB` của trình duyệt và tạo thêm đồ dạng khối tùy chỉnh.
- **Tường cắt thông minh 360° & 3 góc máy:** Các bức tường chắn camera tự động hạ thấp thành gờ `14 cm` khi xoay 360°; chuyển nhanh giữa `Mô hình` (`1`), `Góc nhìn` (`2`) và `Từ trên` (`3`).
- **Kiểm tra không gian, phương án & dự toán:** Phát hiện đồ vượt tường, đè nhau, chắn vòng cung mở cửa, chắn vùng mở tủ và lối đi hẹp dưới `60 cm`; so sánh tối đa 5 phương án (`A / B / C`), tính dự toán `VND` / `USD` (sao chép Markdown/CSV) và chia sẻ qua đường dẫn nén `#s=...`.
- **Chụp ảnh bưu thiếp 3D PNG (`1x` / `2x`):** Xuất ảnh khung bưu thiếp tông Giấy Washi hoặc Mực Đêm kèm kích thước phòng, diện tích và tâm trạng ánh sáng để tải xuống hoặc sao chép vào clipboard.
- **Song ngữ VI / EN & hỗ trợ di động:** Chuyển đổi tiếng Việt / tiếng Anh, hệ đo `cm` / `in`, ngăn trượt đáy di động với nút chạm tối thiểu `44×44 px`.

### English
- **Cel-shaded 3D anime room stage:** Built with 3-step `MeshToonMaterial` shading, crisp dark-ink outlines, soft real-time shadows, and 3 starter rooms (`15.7 m²` studio, L-shaped bedroom, empty room) ready to orbit and rearrange immediately.
- **Direct 3D floor drag-and-drop:** Drag furniture 1:1 on the 3D floor while OrbitControls auto-locks during drag, with `5 cm` grid snap, wall snap, alignment guides (hold `Alt` to bypass snap), and 50-step Undo/Redo history.
- **Quick-Swap 49 3D furniture styles:** 22 everyday room presets with 49 stylized 3D variants (beds, wardrobes, desks, sofas, bookshelves, lamps, plants, rugs), 1-click in-place style or category swapping, and 8 anime swatches without losing placement or pricing.
- **5 floor & 5 wall finishes:** Switch between warm oak, dark walnut, herringbone birch, tatami mat, and cream ceramic floors paired with 5 matte plaster and twilight wall tones.
- **3 real-time lighting moods:** Toggle `Morning` (clear daylight), `Afternoon` (default golden-hour sunbeams through windows), and `Night` (twilight sky with glowing lamps and screens, synced automatically with the Twilight Night HUD).
- **Custom `.glb` / `.gltf` model uploads:** Drop local `.glb` / `.gltf` files up to `25 MB`, scale to real `cm` bounds, manage your local browser library in `IndexedDB`, or build custom-sized box items.
- **360° smart cutaway walls & 3 camera presets:** Camera-facing walls smoothly drop to a `14 cm` curb as you orbit 360°; switch between `Diorama` (`1`), `Eye-level` (`2`), and `Top-down` (`3`) camera views.
- **Live spatial checks, variants & budget:** Flags out-of-bounds items, overlaps, blocked door swings, clearance conflicts, and walkways under `60 cm`; compare up to 5 layout options, tally `VND` / `USD` budgets (copy Markdown/CSV), and share via compressed `#s=...` URL hashes.
- **3D studio postcard PNG export (`1x` / `2x`):** Renders framed Washi-Ivory or Twilight-Ink 3D snapshots with room specs and lighting mood for download or clipboard copy.
- **Bilingual VI / EN & mobile-ready:** Instant Vietnamese/English and `cm`/`in` switching, responsive mobile bottom sheets, and `44×44 px` minimum touch targets.

---

## Phím tắt / Keyboard Shortcuts

| Phím / Key | Tiếng Việt | English |
| :--- | :--- | :--- |
| `1` / `2` / `3` | Đổi góc máy: Mô hình / Góc nhìn / Từ trên | Switch camera: Diorama / Eye-level / Top-down |
| `0` | Đặt lại góc máy mặc định | Reset 3D camera view |
| `R` | Xoay món đồ đang chọn `90°` | Rotate selected item `90°` |
| `Arrow keys` | Dịch chuyển món đồ `1 cm` | Nudge selected item `1 cm` |
| `Shift + Arrow keys` | Dịch chuyển món đồ `10 cm` | Nudge selected item `10 cm` |
| `Alt + Drag` | Tạm tắt hít lưới và hít tường khi kéo | Temporarily disable grid/wall snap while dragging |
| `Ctrl / Cmd + Z` | Hoàn tác | Undo |
| `Ctrl / Cmd + Shift + Z` hoặc `Ctrl + Y` | Làm lại | Redo |
| `Ctrl / Cmd + D` | Nhân bản món đồ đang chọn | Duplicate selected item |
| `Delete` / `Backspace` | Xóa món đồ hoặc cửa/cửa sổ đang chọn | Delete selected item or wall opening |
| `Escape` | Đóng hộp thoại, hủy kéo hoặc bỏ chọn | Close modal/sheet, cancel drag, or clear selection |

---

## Công nghệ & Cài đặt cục bộ / Tech Stack & Local Setup

- **Framework:** Next.js 15, React 19, TypeScript (strict), Tailwind CSS v4
- **3D Engine:** Three.js, React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`)
- **State & Persistence:** Zustand, `localStorage`, `IndexedDB` (local `.glb`/`.gltf` models), `lz-string` URL sharing

Yêu cầu Node.js `>= 20` và `npm`. / Requires Node.js `>= 20` and `npm`.

```bash
npm install
npm run dev
```

Mở `http://localhost:3000` trên trình duyệt. / Open `http://localhost:3000` in your browser.

### Scripts

| Command | Mô tả / Description |
| :--- | :--- |
| `npm run dev` | Chạy máy chủ phát triển Next.js / Start Next.js development server |
| `npm run build` | Build bản production / Build production bundle |
| `npm run start` | Chạy bản production sau khi build / Serve production build |
| `npm run typecheck` | Kiểm tra TypeScript strict (`tsc --noEmit`) / Run TypeScript strict checks |
| `npm run lint` | Kiểm tra ESLint (`eslint .`) / Run ESLint |
| `npm test` | Chạy toàn bộ unit test (`tsx --test`) / Run all unit tests |
| `npm run predeploy:check` | Chạy đầy đủ `typecheck + lint + test + build` / Full release gate check |

---

## Kiến trúc tổng quan / Architecture Summary

```text
app/
  layout.tsx                 # Fonts (Be Vietnam Pro, JetBrains Mono) & zero-flash theme init
  globals.css                # Washi-Ivory Daylight & Twilight Ink Night semantic tokens (WCAG AA)
  page.tsx                   # Full-bleed 3D stage, floating HUD overlays, hydration & mood sync
components/
  TopBar.tsx                 # Floating studio top bar (variants, 3 lighting moods, undo/redo, CTA)
  CatalogDrawer.tsx          # Left dock: Furniture catalog, Floor/Wall finishes & .glb/.gltf uploader
  QuickSwapDock.tsx          # Contextual right card: 1-click 3D style/preset swap, swatches, details
  MobileInspectorSheet.tsx   # Mobile bottom sheet (Catalog, Quick Swap, Menu) & selection pill
  RoomConfigModal.tsx        # Rectangle & L-shape room geometry editor with live preview
  BudgetSummaryModal.tsx     # Grouped VND/USD budget table with Markdown & CSV copy
  TemplatePickerModal.tsx    # Starter 3D room templates with floor/wall finish & mood previews
  ExportModal.tsx            # Live 1x/2x 3D studio postcard PNG preview, download & clipboard copy
  scene/                     # R3F 3D stage: Room3DScene, AnimeRoomShell (360° cutaway), AnimeLighting,
                             # AnimeFurnitureMesh (49 styles), CustomGlbMesh, DragController3D,
                             # CameraRig, SceneControlsHUD, toonMaterials
hooks/
  useKeyboardShortcuts.ts    # Global shortcuts (1/2/3/0 camera, R, arrows, undo/redo, duplicate)
lib/
  geometry/                  # Pure centimeter geometry engine (polygons, OBB/SAT collisions, snap)
  catalog/                   # 22 furniture presets, 49 3D styles, 5 floor & 5 wall finishes, swatches
  custom-models.ts           # Validated .glb/.gltf local IndexedDB + object URL manager (<= 25 MB)
  export-3d-png.ts           # Studio postcard 3D snapshot PNG compositor
  templates.ts               # Starter 3D room templates
  units.ts                   # Metric (cm/m) & Imperial (ft/in) + VND/USD formatting
  i18n.ts                    # Complete VI / EN dictionary
  share.ts                   # LZ-String URL hash codec, schema validation & URL sanitization
store/
  useLayoutStore.ts          # Zustand project state, 50-step coalesced Undo/Redo, Quick-Swap actions
  useUiStore.ts              # 3D camera preset, drag lock, selection, drawer, locale & theme sync
```

Đặc tả sản phẩm và hệ thống thiết kế được ghi tại [`PRODUCT.md`](./PRODUCT.md) và [`DESIGN.md`](./DESIGN.md).  
Product specification and design tokens are documented in [`PRODUCT.md`](./PRODUCT.md) and [`DESIGN.md`](./DESIGN.md).
