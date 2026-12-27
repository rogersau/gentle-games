import {
  Platform,
  type GestureResponderEvent,
  type PanResponderGestureState,
  type View,
} from 'react-native';
import {
  findRectKeyAtPoint,
  measureViewportRect,
  readWebViewportRect,
  resolveViewportPoint,
  type ViewportRect,
} from './dragGeometry';

const makeEvent = (nativeEvent: Record<string, unknown>): GestureResponderEvent =>
  ({ nativeEvent }) as unknown as GestureResponderEvent;

const makeGesture = (overrides: Partial<PanResponderGestureState> = {}): PanResponderGestureState =>
  ({
    stateID: 1,
    moveX: 0,
    moveY: 0,
    x0: 0,
    y0: 0,
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0,
    numberActiveTouches: 1,
    _accountsForMovesUpTo: 0,
    ...overrides,
  }) as PanResponderGestureState;

describe('dragGeometry', () => {
  it('resolves viewport coordinates from pageX/pageY, moveX/moveY, or x0+dx fallback', () => {
    expect(resolveViewportPoint(makeEvent({ pageX: 140, pageY: 220 }), makeGesture())).toEqual({
      x: 140,
      y: 220,
    });

    expect(
      resolveViewportPoint(
        makeEvent({ pageX: 0, pageY: 0 }),
        makeGesture({ moveX: 185, moveY: 310 }),
      ),
    ).toEqual({ x: 185, y: 310 });

    expect(
      resolveViewportPoint(makeEvent({}), makeGesture({ x0: 100, y0: 400, dx: 25, dy: -160 })),
    ).toEqual({ x: 125, y: 240 });
  });

  it('prefers clientX/clientY on web and reads getBoundingClientRect synchronously', () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    try {
      expect(
        resolveViewportPoint(
          makeEvent({ clientX: 90, clientY: 160, pageX: 90, pageY: 560 }),
          makeGesture(),
        ),
      ).toEqual({ x: 90, y: 160 });

      const fakeWebView = {
        getBoundingClientRect: () => ({ left: 20, top: 80, width: 120, height: 100 }),
      } as unknown as View;

      expect(readWebViewportRect(fakeWebView)).toEqual({ x: 20, y: 80, width: 120, height: 100 });

      const measured: Array<ViewportRect | null> = [];
      measureViewportRect(fakeWebView, (rect) => measured.push(rect));
      expect(measured).toEqual([{ x: 20, y: 80, width: 120, height: 100 }]);
    } finally {
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  });

  it('measures native views via measureInWindow and falls back to measure', () => {
    const inWindowView = {
      measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) =>
        cb(12, 34, 80, 90),
    } as unknown as View;
    const resultA: Array<ViewportRect | null> = [];
    measureViewportRect(inWindowView, (rect) => resultA.push(rect));
    expect(resultA).toEqual([{ x: 12, y: 34, width: 80, height: 90 }]);

    const legacyView = {
      measure: (cb: (x: number, y: number, w: number, h: number, px: number, py: number) => void) =>
        cb(0, 0, 70, 60, 44, 55),
    } as unknown as View;
    const resultB: Array<ViewportRect | null> = [];
    measureViewportRect(legacyView, (rect) => resultB.push(rect));
    expect(resultB).toEqual([{ x: 44, y: 55, width: 70, height: 60 }]);
  });

  it('finds the closest matching target rect within slop', () => {
    const rects: Record<string, ViewportRect> = {
      left: { x: 20, y: 100, width: 80, height: 80 },
      right: { x: 120, y: 100, width: 80, height: 80 },
    };

    expect(findRectKeyAtPoint(rects, { x: 60, y: 140 })).toBe('left');
    expect(findRectKeyAtPoint(rects, { x: 112, y: 140 }, 14)).toBe('right');
    expect(findRectKeyAtPoint(rects, { x: 260, y: 140 }, 14)).toBeNull();
  });
});
