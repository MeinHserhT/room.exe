export type WorkspaceMode = 'room' | 'desk';
export type DisplayUnit = 'metric' | 'imperial';
export type Locale = 'vi' | 'en';
export type Currency = 'VND' | 'USD';
export type CornerId = 'tl' | 'tr' | 'bl' | 'br';
export type WallSide = 'top' | 'right' | 'bottom' | 'left' | 'inner-h' | 'inner-v';

export interface PointCm {
  x: number; // cm
  y: number; // cm
}

export type BoundaryShape =
  | {
      type: 'rect';
      width: number; // cm (e.g. 350 = 3.5m)
      height: number; // cm (e.g. 420 = 4.2m)
    }
  | {
      type: 'l-shape';
      width: number; // total width (cm)
      height: number; // total height (cm)
      cutWidth: number; // cutout width (cm)
      cutHeight: number; // cutout height (cm)
      cutCorner: CornerId;
    };

export type OpeningKind = 'door' | 'window' | 'outlet';
export type DoorSwing = 'in-left' | 'in-right' | 'out-left' | 'out-right';

export interface WallOpening {
  id: string;
  kind: OpeningKind;
  wall: WallSide;
  offset: number; // distance from start of wall segment (cm)
  width: number; // opening width (cm), e.g. 85cm door
  swing?: DoorSwing; // only used when kind === 'door'
}

export interface ItemClearance {
  front?: number; // cm needed in front (e.g. 55cm wardrobe doors, 75cm chair pull-out)
  back?: number;
  left?: number;
  right?: number;
}

export type LightingMood = 'morning' | 'afternoon' | 'night';
export type CameraPreset = 'diorama' | 'eye-level' | 'top-down';
export type FloorFinishId =
  | 'warm-oak'
  | 'herringbone-birch'
  | 'tatami-mat'
  | 'cream-tile'
  | 'walnut-plank';
export type WallFinishId =
  | 'washi-cream'
  | 'sunlit-peach'
  | 'sage-mist'
  | 'sky-plaster'
  | 'soft-slate';

export interface RoomStyle {
  floorFinish: FloorFinishId;
  wallFinish: WallFinishId;
  lightingMood: LightingMood;
}

export interface FurnitureStyleOption {
  id: string;
  name: Record<Locale, string>;
}

export type ItemPlacementZone = 'floor' | 'surface' | 'floor-or-surface' | 'wall';

export interface PlacedItem {
  id: string;
  presetId: string; // 'bed-160', 'desk-140', 'monitor-27', 'custom'...
  category: string;
  label: string;
  x: number; // top-left x before rotation (cm)
  y: number; // top-left y before rotation (cm)
  width: number; // front width (cm)
  depth: number; // depth (cm)
  height?: number; // vertical height (cm) for 3D rendering
  rotation: number; // degrees: 0..359 (prefer 90deg multiples, free rotation allowed)
  clearance?: ItemClearance;
  color: string; // semantic token key or valid hex color
  styleVariant?: string; // 3D anime furniture design variant id
  customModelId?: string; // id referencing user-uploaded .glb/.gltf model
  customModelName?: string; // display filename for custom .glb/.gltf model
  price?: number; // price in project currency
  link?: string; // product URL (http/https only)
  note?: string;
  locked?: boolean;
  nonBlocking?: boolean; // floor rugs or mats rendered beneath furniture without collisions
  elevationCm?: number; // height of item bottom face above floor in cm (0..250, default 0)
  supportItemId?: string; // ID of supporting parent item when placed on a surface
  placementZone?: ItemPlacementZone;
  wallSide?: WallSide; // host wall side when mounted on a wall
}

export interface LayoutVariant {
  id: string;
  label: string; // e.g. "Phương án A"
  boundary: BoundaryShape;
  openings: WallOpening[];
  items: PlacedItem[];
  roomStyle?: RoomStyle;
}

export interface LayoutProject {
  version: 1;
  id: string;
  name: string;
  mode: WorkspaceMode;
  unit: DisplayUnit;
  currency?: Currency; // defaults to 'VND' when omitted
  activeVariantId: string;
  variants: LayoutVariant[];
  updatedAt: number;
}

export interface CatalogPreset {
  id: string;
  mode: WorkspaceMode;
  category: string;
  name: Record<Locale, string>;
  defaultWidth: number; // cm
  defaultDepth: number; // cm
  defaultHeight?: number; // vertical height (cm) for 3D rendering
  minWidth: number;
  minDepth: number;
  clearance?: ItemClearance;
  defaultColor: string;
  svgKind: string; // key for furniture model / icon rendering
  styleVariants?: FurnitureStyleOption[];
  nonBlocking?: boolean; // floor rugs or mats rendered beneath furniture without collisions
  placementZone?: ItemPlacementZone;
  defaultElevationCm?: number; // default height above floor (cm) for wall-mounted items
}

export type IssueSeverity = 'error' | 'warning';
export type IssueCode =
  | 'OUT_OF_BOUNDS'
  | 'ITEM_OVERLAP'
  | 'DOOR_SWING_BLOCKED'
  | 'CLEARANCE_BLOCKED'
  | 'NARROW_WALKWAY';

export interface SpatialIssue {
  id: string;
  code: IssueCode;
  severity: IssueSeverity;
  itemIds: string[];
  openingId?: string;
  clearanceCm?: number; // measured actual clearance (cm)
}

export type SnapGuideOrientation = 'vertical' | 'horizontal';
export type SnapGuideKind = 'wall' | 'item-edge' | 'item-center';

export interface SnapGuideLine {
  orientation: SnapGuideOrientation;
  pos: number;
  from: number;
  to: number;
  kind: SnapGuideKind;
}

