import { create } from 'zustand';
import type { CameraPreset, LightingMood, Locale } from '../lib/geometry/types';
import {
  DEFAULT_GRID_STEP_CM,
  GRID_STEP_OPTIONS,
  type GridStepCm,
} from '../lib/geometry/tileGrid';

export const THEME_STORAGE_KEY = 'room-exe-theme';
export const LOCALE_STORAGE_KEY = 'room-exe-locale';
export const GRID_STEP_STORAGE_KEY = 'room-exe-grid-step';
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4;

export type ThemeMode = 'light' | 'dark';
export type ActiveModal = null | 'room-config' | 'budget' | 'templates' | 'export';
export type MobileSheet = null | 'catalog' | 'inspector' | 'menu';
export type ToastKind = 'info' | 'success' | 'error';
export type CatalogTab = 'furniture' | 'room' | 'upload';
export type SceneTool = 'arrange' | 'orbit';

export interface CameraOrbitStep {
  deltaDeg: number;
  nonce: number;
}

export interface PanOffset {
  x: number;
  y: number;
}

export interface ToastMessage {
  id: number;
  message: string;
  kind: ToastKind;
}

export interface UiStoreState {
  selectedItemId: string | null;
  selectedOpeningId: string | null;
  zoom: number;
  pan: PanOffset;
  fitRequestCount: number;
  showGrid: boolean;
  gridStepCm: GridStepCm;
  showClearance: boolean;
  showMeasurements: boolean;
  showIssues: boolean;
  locale: Locale;
  theme: ThemeMode;
  activeModal: ActiveModal;
  focusedIssueId: string | null;
  mobileSheet: MobileSheet;
  toast: ToastMessage | null;
  cameraPreset: CameraPreset;
  cameraResetCount: number;
  cameraOrbitStep: CameraOrbitStep | null;
  sceneTool: SceneTool;
  leftDrawerOpen: boolean;
  catalogTab: CatalogTab;
  isDragging3D: boolean;
  draggingCatalogPresetId: string | null;
}

export interface UiStoreActions {
  selectItem: (id: string | null) => void;
  selectOpening: (id: string | null) => void;
  clearSelection: () => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: PanOffset) => void;
  requestFitToScreen: () => void;
  toggleGrid: () => void;
  setShowGrid: (show: boolean) => void;
  setGridStepCm: (step: GridStepCm) => void;
  cycleGridStepCm: () => GridStepCm;
  toggleClearance: () => void;
  toggleMeasurements: () => void;
  toggleIssues: () => void;
  setLocale: (locale: Locale) => void;
  hydratePreferences: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  syncThemeFromLightingMood: (mood: LightingMood) => void;
  setActiveModal: (modal: ActiveModal) => void;
  setFocusedIssueId: (issueId: string | null) => void;
  setMobileSheet: (sheet: MobileSheet) => void;
  showToast: (message: string, kind?: ToastKind) => void;
  clearToast: (id?: number) => void;
  setCameraPreset: (preset: CameraPreset) => void;
  requestCameraReset: () => void;
  orbitCameraBy: (deltaDeg: number) => void;
  setSceneTool: (tool: SceneTool) => void;
  toggleSceneTool: () => void;
  setLeftDrawerOpen: (open: boolean) => void;
  toggleLeftDrawer: () => void;
  setCatalogTab: (tab: CatalogTab) => void;
  setIsDragging3D: (dragging: boolean) => void;
  setDraggingCatalogPresetId: (id: string | null) => void;
}

export type UiStore = UiStoreState & UiStoreActions;

let toastIdCounter = 0;
let themeSwitchRaf1: number | null = null;
let themeSwitchRaf2: number | null = null;

function clampZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function isValidGridStep(value: unknown): value is GridStepCm {
  return value === 5 || value === 10 || value === 25;
}

function applyThemeToDom(theme: ThemeMode, instantSwitch: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const canUseRaf =
    typeof window !== 'undefined' &&
    typeof window.requestAnimationFrame === 'function' &&
    typeof window.cancelAnimationFrame === 'function';

  if (instantSwitch && canUseRaf) {
    if (themeSwitchRaf1 !== null) {
      window.cancelAnimationFrame(themeSwitchRaf1);
      themeSwitchRaf1 = null;
    }
    if (themeSwitchRaf2 !== null) {
      window.cancelAnimationFrame(themeSwitchRaf2);
      themeSwitchRaf2 = null;
    }
    root.classList.add('theme-switching');
  }

  root.dataset.theme = theme;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  if (instantSwitch && canUseRaf) {
    // Keep html.theme-switching for one full paint frame so surfaces switch
    // instantaneously while .theme-icon remains exempt for smooth icon transition.
    themeSwitchRaf1 = window.requestAnimationFrame(() => {
      themeSwitchRaf1 = null;
      themeSwitchRaf2 = window.requestAnimationFrame(() => {
        themeSwitchRaf2 = null;
        root.classList.remove('theme-switching');
      });
    });
  }
}

function persistStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Safely ignore storage errors in private browsing or restricted frames
  }
}

function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') {
      return stored;
    }
  } catch {
    // Ignore storage read failure
  }

  if (typeof document !== 'undefined') {
    const domTheme = document.documentElement.dataset.theme;
    if (domTheme === 'dark' || domTheme === 'light') {
      return domTheme;
    }
  }

  try {
    if (
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // Ignore matchMedia failure
  }

  return 'light';
}

function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'vi';
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === 'vi' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage read failure
  }
  return 'vi';
}

function readStoredGridStep(): GridStepCm {
  if (typeof window === 'undefined') return DEFAULT_GRID_STEP_CM;
  try {
    const stored = window.localStorage.getItem(GRID_STEP_STORAGE_KEY);
    if (stored === '5') return 5;
    if (stored === '10') return 10;
    if (stored === '25') return 25;
  } catch {
    // Ignore storage read failure
  }
  return DEFAULT_GRID_STEP_CM;
}

export const useUiStore = create<UiStore>((set, get) => ({
  selectedItemId: null,
  selectedOpeningId: null,
  zoom: 1,
  pan: { x: 0, y: 0 },
  fitRequestCount: 0,
  showGrid: false,
  gridStepCm: DEFAULT_GRID_STEP_CM,
  showClearance: true,
  showMeasurements: true,
  showIssues: true,
  locale: 'vi',
  theme: 'light',
  activeModal: null,
  focusedIssueId: null,
  mobileSheet: null,
  toast: null,
  cameraPreset: 'diorama',
  cameraResetCount: 0,
  cameraOrbitStep: null,
  sceneTool: 'arrange',
  leftDrawerOpen: true,
  catalogTab: 'furniture',
  isDragging3D: false,
  draggingCatalogPresetId: null,

  selectItem: (id) => {
    set({
      selectedItemId: id,
      selectedOpeningId: null,
    });
  },

  selectOpening: (id) => {
    set({
      selectedOpeningId: id,
      selectedItemId: null,
    });
  },

  clearSelection: () => {
    set({
      selectedItemId: null,
      selectedOpeningId: null,
      focusedIssueId: null,
    });
  },

  setZoom: (zoom) => {
    if (!Number.isFinite(zoom)) return;
    set({ zoom: clampZoom(zoom) });
  },

  setPan: (pan) => {
    if (!Number.isFinite(pan.x) || !Number.isFinite(pan.y)) return;
    set({ pan: { x: pan.x, y: pan.y } });
  },

  requestFitToScreen: () => {
    set((state) => ({ fitRequestCount: state.fitRequestCount + 1 }));
  },

  toggleGrid: () => {
    set((state) => ({ showGrid: !state.showGrid }));
  },

  setShowGrid: (showGrid) => {
    set({ showGrid });
  },

  setGridStepCm: (step) => {
    if (!isValidGridStep(step)) return;
    persistStorage(GRID_STEP_STORAGE_KEY, String(step));
    set({ gridStepCm: step });
  },

  cycleGridStepCm: () => {
    const current = get().gridStepCm;
    const idx = GRID_STEP_OPTIONS.indexOf(current);
    const next =
      GRID_STEP_OPTIONS[(idx + 1) % GRID_STEP_OPTIONS.length] ?? DEFAULT_GRID_STEP_CM;
    get().setGridStepCm(next);
    return next;
  },

  toggleClearance: () => {
    set((state) => ({ showClearance: !state.showClearance }));
  },

  toggleMeasurements: () => {
    set((state) => ({ showMeasurements: !state.showMeasurements }));
  },

  toggleIssues: () => {
    set((state) => ({ showIssues: !state.showIssues }));
  },

  setLocale: (locale) => {
    persistStorage(LOCALE_STORAGE_KEY, locale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
    set({ locale });
  },

  hydratePreferences: () => {
    if (typeof window === 'undefined') return;
    const theme = readStoredTheme();
    const locale = readStoredLocale();
    const gridStepCm = readStoredGridStep();

    applyThemeToDom(theme, false);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }

    set({ theme, locale, gridStepCm });
  },

  setTheme: (theme) => {
    persistStorage(THEME_STORAGE_KEY, theme);
    applyThemeToDom(theme, true);
    set({ theme });
  },

  toggleTheme: () => {
    const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  syncThemeFromLightingMood: (mood) => {
    const nextTheme: ThemeMode = mood === 'night' ? 'dark' : 'light';
    if (get().theme === nextTheme) {
      if (
        typeof document !== 'undefined' &&
        document.documentElement.dataset.theme !== nextTheme
      ) {
        applyThemeToDom(nextTheme, false);
      }
      return;
    }
    persistStorage(THEME_STORAGE_KEY, nextTheme);
    applyThemeToDom(nextTheme, true);
    set({ theme: nextTheme });
  },

  setActiveModal: (activeModal) => {
    set({ activeModal });
  },

  setFocusedIssueId: (focusedIssueId) => {
    set({ focusedIssueId });
  },

  setMobileSheet: (mobileSheet) => {
    set({ mobileSheet });
  },

  showToast: (message, kind = 'info') => {
    toastIdCounter += 1;
    set({
      toast: {
        id: toastIdCounter,
        message,
        kind,
      },
    });
  },

  clearToast: (id) => {
    set((state) => {
      if (id !== undefined && state.toast?.id !== id) {
        return state;
      }
      return { toast: null };
    });
  },

  setCameraPreset: (cameraPreset) => {
    set({ cameraPreset });
  },

  requestCameraReset: () => {
    set((state) => ({ cameraResetCount: state.cameraResetCount + 1 }));
  },

  orbitCameraBy: (deltaDeg) => {
    if (!Number.isFinite(deltaDeg) || deltaDeg === 0) return;
    set((state) => ({
      cameraOrbitStep: {
        deltaDeg,
        nonce: (state.cameraOrbitStep?.nonce ?? 0) + 1,
      },
    }));
  },

  setSceneTool: (sceneTool) => {
    set({ sceneTool });
  },

  toggleSceneTool: () => {
    set((state) => ({
      sceneTool: state.sceneTool === 'arrange' ? 'orbit' : 'arrange',
    }));
  },

  setLeftDrawerOpen: (leftDrawerOpen) => {
    set({ leftDrawerOpen });
  },

  toggleLeftDrawer: () => {
    set((state) => ({ leftDrawerOpen: !state.leftDrawerOpen }));
  },

  setCatalogTab: (catalogTab) => {
    set({ catalogTab });
  },

  setIsDragging3D: (isDragging3D) => {
    set({ isDragging3D });
  },

  setDraggingCatalogPresetId: (draggingCatalogPresetId) => {
    set({ draggingCatalogPresetId });
  },
}));
