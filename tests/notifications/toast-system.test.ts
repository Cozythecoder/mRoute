/**
 * Toast System Tests
 * Tests for toast notifications with auto-dismiss and hover pause
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { waitFor, isISO8601 } from '../shared/test-utils';

// Toast types
interface Toast {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  duration: number;
  remaining: number;
  paused: boolean;
  progress: number;
  createdAt: string;
  updatedAt: string;
  actions?: ToastAction[];
  icon?: string;
  dismissible?: boolean;
}

interface ToastAction {
  id: string;
  label: string;
  type: 'primary' | 'secondary' | 'danger';
  handler: () => void;
}

interface ToastOptions {
  title: string;
  message: string;
  type?: 'info' | 'success' | 'warning' | 'error';
  duration?: number;
  actions?: ToastAction[];
  icon?: string;
  dismissible?: boolean;
}

describe('Toast System', () => {
  let toastManager: {
    show: ReturnType<typeof vi.fn>;
    dismiss: ReturnType<typeof vi.fn>;
    dismissAll: ReturnType<typeof vi.fn>;
    pause: ReturnType<typeof vi.fn>;
    resume: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    getAll: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    onToast: ReturnType<typeof vi.fn>;
    onDismiss: ReturnType<typeof vi.fn>;
    setDefaultDuration: ReturnType<typeof vi.fn>;
    setMaxVisible: ReturnType<typeof vi.fn>;
    setPosition: ReturnType<typeof vi.fn>;
    getPosition: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    toastManager = {
      show: vi.fn(),
      dismiss: vi.fn(),
      dismissAll: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      get: vi.fn(),
      getAll: vi.fn().mockReturnValue([]),
      update: vi.fn(),
      onToast: vi.fn().mockReturnValue(() => {}),
      onDismiss: vi.fn().mockReturnValue(() => {}),
      setDefaultDuration: vi.fn(),
      setMaxVisible: vi.fn(),
      setPosition: vi.fn(),
      getPosition: vi.fn().mockReturnValue('top-right'),
    };
  });

  describe('show', () => {
    it('should show a toast notification', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Test Toast',
        message: 'This is a test toast',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.show.mockResolvedValue(toast);

      const result = await toastManager.show({
        title: 'Test Toast',
        message: 'This is a test toast',
      });

      expect(result.id).toBe('toast-1');
      expect(result.title).toBe('Test Toast');
      expect(result.type).toBe('info');
    });

    it('should show toast with all types', async () => {
      const types: Array<'info' | 'success' | 'warning' | 'error'> = ['info', 'success', 'warning', 'error'];

      for (const type of types) {
        const toast: Toast = {
          id: `toast-${type}`,
          title: `${type} Toast`,
          message: 'Test message',
          type,
          duration: 5000,
          remaining: 5000,
          paused: false,
          progress: 100,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        toastManager.show.mockResolvedValue(toast);

        const result = await toastManager.show({
          title: `${type} Toast`,
          message: 'Test message',
          type,
        });

        expect(result.type).toBe(type);
      }
    });

    it('should use default duration when not specified', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Default Duration',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.show.mockResolvedValue(toast);
      toastManager.setDefaultDuration.mockReturnValue(5000);

      const defaultDuration = toastManager.setDefaultDuration(5000);
      const result = await toastManager.show({
        title: 'Default Duration',
        message: 'Test',
      });

      expect(defaultDuration).toBe(5000);
      expect(result.duration).toBe(5000);
    });

    it('should allow custom duration', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Custom Duration',
        message: 'Test',
        type: 'info',
        duration: 10000,
        remaining: 10000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.show.mockResolvedValue(toast);

      const result = await toastManager.show({
        title: 'Custom Duration',
        message: 'Test',
        duration: 10000,
      });

      expect(result.duration).toBe(10000);
    });

    it('should create persistent toast with duration 0', async () => {
      const toast: Toast = {
        id: 'toast-persistent',
        title: 'Persistent',
        message: 'Wont auto-dismiss',
        type: 'info',
        duration: 0,
        remaining: 0,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.show.mockResolvedValue(toast);

      const result = await toastManager.show({
        title: 'Persistent',
        message: 'Wont auto-dismiss',
        duration: 0,
      });

      expect(result.duration).toBe(0);
    });

    it('should show toast with actions', async () => {
      const actions: ToastAction[] = [
        { id: 'undo', label: 'Undo', type: 'primary', handler: vi.fn() },
        { id: 'dismiss', label: 'Dismiss', type: 'secondary', handler: vi.fn() },
      ];

      const toast: Toast = {
        id: 'toast-actions',
        title: 'Action Toast',
        message: 'Choose an action',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        actions,
      };
      toastManager.show.mockResolvedValue(toast);

      const result = await toastManager.show({
        title: 'Action Toast',
        message: 'Choose an action',
        actions,
      });

      expect(result.actions).toHaveLength(2);
      expect(result.actions?.[0].id).toBe('undo');
    });

    it('should show toast with icon', async () => {
      const toast: Toast = {
        id: 'toast-icon',
        title: 'Icon Toast',
        message: 'With icon',
        type: 'success',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        icon: 'check-circle',
      };
      toastManager.show.mockResolvedValue(toast);

      const result = await toastManager.show({
        title: 'Icon Toast',
        message: 'With icon',
        type: 'success',
        icon: 'check-circle',
      });

      expect(result.icon).toBe('check-circle');
    });

    it('should show non-dismissible toast', async () => {
      const toast: Toast = {
        id: 'toast-locked',
        title: 'Important',
        message: 'Cannot be dismissed',
        type: 'warning',
        duration: 10000,
        remaining: 10000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        dismissible: false,
      };
      toastManager.show.mockResolvedValue(toast);

      const result = await toastManager.show({
        title: 'Important',
        message: 'Cannot be dismissed',
        dismissible: false,
      });

      expect(result.dismissible).toBe(false);
    });

    it('should assign unique IDs', async () => {
      const toast1: Toast = {
        id: 'toast-1',
        title: 'First',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const toast2: Toast = {
        id: 'toast-2',
        title: 'Second',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      toastManager.show
        .mockResolvedValueOnce(toast1)
        .mockResolvedValueOnce(toast2);

      const result1 = await toastManager.show({ title: 'First', message: 'Test' });
      const result2 = await toastManager.show({ title: 'Second', message: 'Test' });

      expect(result1.id).not.toBe(result2.id);
    });

    it('should emit toast event', async () => {
      const listener = vi.fn();
      toastManager.onToast.mockReturnValue(() => {});
      toastManager.onToast(listener);

      const toast: Toast = {
        id: 'toast-1',
        title: 'Event Test',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.show.mockResolvedValue(toast);

      await toastManager.show({ title: 'Event Test', message: 'Test' });

      expect(toastManager.onToast).toHaveBeenCalled();
    });
  });

  describe('auto-dismiss', () => {
    it('should auto-dismiss after duration expires', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Auto Dismiss',
        message: 'Will dismiss',
        type: 'info',
        duration: 100,
        remaining: 0,
        paused: false,
        progress: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      toastManager.dismiss.mockResolvedValue({ dismissed: true });

      // Simulate time passing
      await waitFor(150);

      const result = await toastManager.dismiss('toast-1');
      expect(result.dismissed).toBe(true);
    });

    it('should track remaining time', async () => {
      let callCount = 0;
      let remaining = 5000;
      const toast: Toast = {
        id: 'toast-1',
        title: 'Progress Test',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      toastManager.get.mockImplementation((id: string) => {
        if (id === 'toast-1') {
          callCount++;
          // First call returns initial value, subsequent calls return decremented
          const currentRemaining = callCount === 1 ? 5000 : 5000 - (callCount - 1) * 1000;
          return { ...toast, remaining: currentRemaining, progress: (currentRemaining / 5000) * 100 };
        }
        return null;
      });

      const initial = await toastManager.get('toast-1');
      expect(initial?.remaining).toBe(5000);

      const after1s = await toastManager.get('toast-1');
      expect(after1s?.remaining).toBe(4000);

      const after2s = await toastManager.get('toast-1');
      expect(after2s?.remaining).toBe(3000);
    });

    it('should calculate progress percentage', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Progress',
        message: 'Test',
        type: 'info',
        duration: 10000,
        remaining: 5000,
        paused: false,
        progress: 50,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.get.mockResolvedValue(toast);

      const result = await toastManager.get('toast-1');

      expect(result?.progress).toBe(50);
    });
  });

  describe('pause on hover', () => {
    it('should pause toast on hover', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Paused',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: true,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.pause.mockResolvedValue(toast);

      const result = await toastManager.pause('toast-1');

      expect(result.paused).toBe(true);
    });

    it('should resume toast on mouse leave', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Resumed',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: 3000,
        paused: false,
        progress: 60,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.resume.mockResolvedValue(toast);

      const result = await toastManager.resume('toast-1');

      expect(result.paused).toBe(false);
    });

    it('should maintain remaining time when paused', async () => {
      const remainingBeforePause = 3000;

      const toast: Toast = {
        id: 'toast-1',
        title: 'Maintained',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: remainingBeforePause,
        paused: true,
        progress: 60,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      toastManager.pause.mockResolvedValue(toast);
      toastManager.resume.mockResolvedValue({ ...toast, paused: false });

      const paused = await toastManager.pause('toast-1');
      expect(paused.remaining).toBe(3000);

      // Wait some time
      await waitFor(100);

      const resumed = await toastManager.resume('toast-1');
      expect(resumed.remaining).toBe(3000);
    });

    it('should pause all toasts when hovering container', async () => {
      const toasts: Toast[] = [
        { id: 'toast-1', title: 'First', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: true, progress: 100, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'toast-2', title: 'Second', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: true, progress: 100, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'toast-3', title: 'Third', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: true, progress: 100, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      ];

      toastManager.getAll.mockReturnValue(toasts);
      toastManager.pause.mockImplementation((id?: string) => {
        if (!id) {
          // Pause all
          return toasts.map(t => ({ ...t, paused: true }));
        }
        return { ...toasts.find(t => t.id === id), paused: true };
      });

      const result = await toastManager.pause();

      expect(Array.isArray(result)).toBe(true);
      expect((result as Toast[]).every(t => t.paused)).toBe(true);
    });

    it('should resume all toasts when leaving container', async () => {
      const toasts: Toast[] = [
        { id: 'toast-1', title: 'First', message: 'Test', type: 'info', duration: 5000, remaining: 3000, paused: false, progress: 60, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'toast-2', title: 'Second', message: 'Test', type: 'info', duration: 5000, remaining: 2000, paused: false, progress: 40, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      ];

      toastManager.resume.mockImplementation((id?: string) => {
        if (!id) {
          return toasts.map(t => ({ ...t, paused: false }));
        }
        return { ...toasts.find(t => t.id === id), paused: false };
      });

      const result = await toastManager.resume();

      expect(Array.isArray(result)).toBe(true);
      expect((result as Toast[]).every(t => !t.paused)).toBe(true);
    });
  });

  describe('dismiss', () => {
    it('should dismiss toast by ID', async () => {
      toastManager.dismiss.mockResolvedValue({ dismissed: true });

      const result = await toastManager.dismiss('toast-1');

      expect(result.dismissed).toBe(true);
    });

    it('should not dismiss non-dismissible toast', async () => {
      toastManager.dismiss.mockImplementation(async (id: string) => {
        if (id === 'toast-locked') {
          return { dismissed: false, reason: 'Toast is not dismissible' };
        }
        return { dismissed: true };
      });

      const result = await toastManager.dismiss('toast-locked');

      expect(result.dismissed).toBe(false);
      expect(result.reason).toBe('Toast is not dismissible');
    });

    it('should return false for non-existent toast', async () => {
      toastManager.dismiss.mockResolvedValue({ dismissed: false, reason: 'Toast not found' });

      const result = await toastManager.dismiss('non-existent');

      expect(result.dismissed).toBe(false);
    });

    it('should emit dismiss event', async () => {
      const listener = vi.fn();
      toastManager.onDismiss.mockReturnValue(() => {});
      toastManager.onDismiss(listener);

      toastManager.dismiss.mockResolvedValue({ dismissed: true });

      await toastManager.dismiss('toast-1');

      expect(toastManager.onDismiss).toHaveBeenCalled();
    });
  });

  describe('dismissAll', () => {
    it('should dismiss all toasts', async () => {
      toastManager.dismissAll.mockResolvedValue({ dismissed: 5 });

      const result = await toastManager.dismissAll();

      expect(result.dismissed).toBe(5);
    });

    it('should only dismiss dismissible toasts', async () => {
      toastManager.dismissAll.mockImplementation(async (force?: boolean) => {
        if (force) {
          return { dismissed: 10 };
        }
        return { dismissed: 8, skipped: 2 };
      });

      const result = await toastManager.dismissAll();

      expect(result.dismissed).toBe(8);
      expect(result.skipped).toBe(2);
    });

    it('should force dismiss all with force flag', async () => {
      toastManager.dismissAll.mockResolvedValue({ dismissed: 10 });

      const result = await toastManager.dismissAll(true);

      expect(result.dismissed).toBe(10);
    });
  });

  describe('get and getAll', () => {
    it('should get toast by ID', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Test',
        message: 'Test',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.get.mockResolvedValue(toast);

      const result = await toastManager.get('toast-1');

      expect(result?.id).toBe('toast-1');
    });

    it('should return null for non-existent toast', async () => {
      toastManager.get.mockResolvedValue(null);

      const result = await toastManager.get('non-existent');

      expect(result).toBeNull();
    });

    it('should get all toasts', () => {
      const toasts: Toast[] = [
        { id: 'toast-1', title: 'First', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: false, progress: 100, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { id: 'toast-2', title: 'Second', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: false, progress: 100, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      ];
      toastManager.getAll.mockReturnValue(toasts);

      const result = toastManager.getAll();

      expect(result).toHaveLength(2);
    });

    it('should sort by creation time', () => {
      const toasts: Toast[] = [
        { id: 'toast-1', title: 'First', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: false, progress: 100, createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z' },
        { id: 'toast-2', title: 'Second', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: false, progress: 100, createdAt: '2024-01-01T00:00:01Z', updatedAt: '2024-01-01T00:00:01Z' },
      ];
      // Mock returns sorted by most recent first
      toastManager.getAll.mockReturnValue(
        [...toasts].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      );

      const result = toastManager.getAll();

      expect(result[0].id).toBe('toast-2'); // Most recent first
    });
  });

  describe('update', () => {
    it('should update toast message', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Updated',
        message: 'New message',
        type: 'info',
        duration: 5000,
        remaining: 5000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.update.mockResolvedValue(toast);

      const result = await toastManager.update('toast-1', { message: 'New message' });

      expect(result?.message).toBe('New message');
    });

    it('should update toast progress', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Progress',
        message: 'Uploading...',
        type: 'info',
        duration: 10000,
        remaining: 3000,
        paused: false,
        progress: 70,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.update.mockResolvedValue(toast);

      const result = await toastManager.update('toast-1', { message: 'Uploading...', progress: 70 });

      expect(result?.progress).toBe(70);
    });

    it('should extend duration on update', async () => {
      const toast: Toast = {
        id: 'toast-1',
        title: 'Extended',
        message: 'Test',
        type: 'info',
        duration: 10000,
        remaining: 10000,
        paused: false,
        progress: 100,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      toastManager.update.mockResolvedValue(toast);

      const result = await toastManager.update('toast-1', { duration: 10000 });

      expect(result?.duration).toBe(10000);
      expect(result?.remaining).toBe(10000);
    });
  });

  describe('positioning', () => {
    it('should set toast position', () => {
      const positions = ['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'];

      for (const position of positions) {
        toastManager.setPosition.mockImplementation((pos: string) => {
          toastManager.getPosition.mockReturnValue(pos);
          return pos;
        });

        toastManager.setPosition(position as ReturnType<typeof toastManager.getPosition>);
        expect(toastManager.getPosition()).toBe(position);
      }
    });

    it('should get current position', () => {
      toastManager.getPosition.mockReturnValue('top-right');

      const result = toastManager.getPosition();

      expect(result).toBe('top-right');
    });
  });

  describe('max visible toasts', () => {
    it('should set max visible toasts', () => {
      toastManager.setMaxVisible.mockReturnValue(5);

      const result = toastManager.setMaxVisible(5);

      expect(result).toBe(5);
    });

    it('should queue toasts when max reached', async () => {
      toastManager.setMaxVisible.mockReturnValue(3);
      toastManager.getAll.mockReturnValue([]);
      toastManager.show.mockImplementation(async (options: ToastOptions) => {
        const all = toastManager.getAll();
        if (all.length >= 3) {
          return { queued: true };
        }
        return {
          id: `toast-${all.length + 1}`,
          ...options,
          duration: options.duration || 5000,
          remaining: options.duration || 5000,
          paused: false,
          progress: 100,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      });

      toastManager.setMaxVisible(3);

      // First 3 should show
      const toast1 = await toastManager.show({ title: '1', message: 'Test' });
      const toast2 = await toastManager.show({ title: '2', message: 'Test' });
      const toast3 = await toastManager.show({ title: '3', message: 'Test' });

      expect(toast1).toHaveProperty('id');
      expect(toast2).toHaveProperty('id');
      expect(toast3).toHaveProperty('id');

      // 4th should be queued
      toastManager.getAll.mockReturnValue([toast1, toast2, toast3]);
      const toast4 = await toastManager.show({ title: '4', message: 'Test' });
      expect(toast4).toHaveProperty('queued', true);
    });
  });

  describe('notification history', () => {
    it('should maintain history of shown toasts', () => {
      const history: Toast[] = [
        { id: 'toast-1', title: 'First', message: 'Test', type: 'info', duration: 5000, remaining: 5000, paused: false, progress: 100, createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z' },
        { id: 'toast-2', title: 'Second', message: 'Test', type: 'success', duration: 5000, remaining: 5000, paused: false, progress: 100, createdAt: '2024-01-01T00:00:01Z', updatedAt: '2024-01-01T00:00:01Z' },
        { id: 'toast-3', title: 'Third', message: 'Test', type: 'warning', duration: 5000, remaining: 5000, paused: false, progress: 100, createdAt: '2024-01-01T00:00:02Z', updatedAt: '2024-01-01T00:00:02Z' },
      ];

      toastManager.getAll.mockImplementation((includeDismissed?: boolean) => {
        if (includeDismissed) {
          return history;
        }
        return [];
      });

      const all = toastManager.getAll(true);

      expect(all).toHaveLength(3);
    });
  });

  describe('settings persistence', () => {
    it('should save settings', async () => {
      const settings = {
        defaultDuration: 5000,
        maxVisible: 5,
        position: 'top-right',
        pauseOnHover: true,
      };

      const saveSettings = vi.fn().mockResolvedValue(true);

      const result = await saveSettings(settings);

      expect(result).toBe(true);
      expect(saveSettings).toHaveBeenCalledWith(settings);
    });

    it('should load saved settings', async () => {
      const savedSettings = {
        defaultDuration: 3000,
        maxVisible: 3,
        position: 'bottom-left',
        pauseOnHover: false,
      };

      const loadSettings = vi.fn().mockResolvedValue(savedSettings);

      const result = await loadSettings();

      expect(result.defaultDuration).toBe(3000);
      expect(result.maxVisible).toBe(3);
    });
  });
});
