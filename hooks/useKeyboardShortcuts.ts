'use client';

import { useEffect } from 'react';
import { getTranslations } from '@/lib/i18n';
import { getActiveVariant, useLayoutStore } from '@/store/useLayoutStore';
import { useUiStore } from '@/store/useUiStore';

export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Global keyboard ergonomics for room.exe:
 * - Ctrl/Cmd+Z: Undo
 * - Ctrl/Cmd+Shift+Z or Ctrl+Y: Redo
 * - R: Rotate selected item +90 deg
 * - G: Cycle placement grid step (5 cm / 10 cm / 25 cm)
 * - Delete / Backspace: Remove selected item or wall opening
 * - Ctrl/Cmd+D: Duplicate selected item
 * - Arrow keys: Nudge selected item by active grid step (2x with Shift)
 * - 1 / 2 / 3: Switch camera preset (diorama / eye-level / top-down)
 * - 0: Reset 3D camera view
 * - Q / E: Orbit 3D camera -90 / +90 deg
 * - Escape: Close active modal / mobile sheet, otherwise clear selection
 */
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;

      const ui = useUiStore.getState();
      const layout = useLayoutStore.getState();
      const editable = isEditableElement(e.target);

      // Escape: always allowed to close an open modal, even while focused in an input
      if (e.key === 'Escape') {
        if (ui.activeModal !== null) {
          e.preventDefault();
          ui.setActiveModal(null);
          return;
        }
        if (editable) {
          return;
        }
        if (ui.mobileSheet !== null) {
          e.preventDefault();
          ui.setMobileSheet(null);
          return;
        }
        if (ui.selectedItemId !== null || ui.selectedOpeningId !== null) {
          e.preventDefault();
          ui.clearSelection();
        }
        return;
      }

      // Never trigger workspace shortcuts while typing in editable controls or when a modal is open
      if (editable || ui.activeModal !== null) {
        return;
      }

      const keyLower = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      // Undo: Ctrl/Cmd + Z
      if (ctrlOrMeta && !e.shiftKey && !e.altKey && keyLower === 'z') {
        e.preventDefault();
        layout.undo();
        return;
      }

      // Redo: Ctrl/Cmd + Shift + Z or Ctrl + Y
      if (
        (ctrlOrMeta && e.shiftKey && !e.altKey && keyLower === 'z') ||
        (e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && keyLower === 'y')
      ) {
        e.preventDefault();
        layout.redo();
        return;
      }

      // Duplicate selected item: Ctrl/Cmd + D
      if (ctrlOrMeta && !e.shiftKey && !e.altKey && keyLower === 'd') {
        if (!ui.selectedItemId) return;
        e.preventDefault();
        const tr = getTranslations(ui.locale);
        const newId = layout.duplicateItem(ui.selectedItemId);
        if (newId) {
          ui.selectItem(newId);
          ui.showToast(tr.toasts.itemDuplicated, 'info');
        } else {
          ui.showToast(tr.tileGrid.placeNoSpace, 'error');
        }
        return;
      }

      // Remaining shortcuts require no Ctrl/Meta/Alt modifiers
      if (ctrlOrMeta || e.altKey) {
        return;
      }

      // Camera presets & grid step cycle: 1/2/3/0, Q/E, G
      if (!e.shiftKey) {
        if (e.key === '1') {
          e.preventDefault();
          ui.setCameraPreset('diorama');
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          ui.setCameraPreset('eye-level');
          return;
        }
        if (e.key === '3') {
          e.preventDefault();
          ui.setCameraPreset('top-down');
          return;
        }
        if (e.key === '0') {
          e.preventDefault();
          ui.requestCameraReset();
          return;
        }
        if (keyLower === 'q') {
          e.preventDefault();
          ui.orbitCameraBy(-90);
          return;
        }
        if (keyLower === 'e') {
          e.preventDefault();
          ui.orbitCameraBy(90);
          return;
        }
        if (keyLower === 'g') {
          e.preventDefault();
          const nextStep = ui.cycleGridStepCm();
          ui.showToast(
            getTranslations(ui.locale).gridControls.stepToast(nextStep),
            'info',
          );
          return;
        }
      }

      // Rotate selected item +90 deg: R
      if (keyLower === 'r' && !e.shiftKey) {
        if (!ui.selectedItemId) return;
        const activeVariant = getActiveVariant(layout);
        const target = activeVariant.items.find(
          (item) => item.id === ui.selectedItemId,
        );
        if (!target || target.locked) return;
        e.preventDefault();
        const ok = layout.rotateItem(target.id, 90);
        if (!ok) {
          ui.showToast(getTranslations(ui.locale).tileGrid.rotateBlocked, 'error');
        }
        return;
      }

      // Delete / Backspace: Delete selected item or opening
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const tr = getTranslations(ui.locale);
        if (ui.selectedItemId) {
          e.preventDefault();
          layout.removeItem(ui.selectedItemId);
          ui.clearSelection();
          ui.showToast(tr.toasts.itemDeleted, 'info');
          return;
        }
        if (ui.selectedOpeningId) {
          e.preventDefault();
          layout.removeOpening(ui.selectedOpeningId);
          ui.clearSelection();
          ui.showToast(tr.toasts.openingDeleted, 'info');
          return;
        }
        return;
      }

      // Arrow keys: Nudge selected item by active grid step (2x with Shift)
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        if (!ui.selectedItemId) return;
        const activeVariant = getActiveVariant(layout);
        const target = activeVariant.items.find(
          (item) => item.id === ui.selectedItemId,
        );
        if (!target || target.locked) return;

        e.preventDefault();
        const step = e.shiftKey ? ui.gridStepCm * 2 : ui.gridStepCm;
        const dx =
          e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy =
          e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        layout.nudgeItem(target.id, dx, dy);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
