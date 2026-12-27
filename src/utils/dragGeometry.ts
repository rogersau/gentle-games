import {
  Platform,
  type GestureResponderEvent,
  type PanResponderGestureState,
  type View,
  type ViewStyle,
} from 'react-native';

export interface ViewportRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportPoint {
  x: number;
  y: number;
}

export const WEB_DRAG_STYLE: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as ViewStyle) : undefined;

const getWebScrollOffset = (): ViewportPoint => {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return { x: 0, y: 0 };
  }
  return {
    x: Number.isFinite(window.scrollX) ? window.scrollX : 0,
    y: Number.isFinite(window.scrollY) ? window.scrollY : 0,
  };
};

/**
 * Synchronously reads a view's bounding box on web (client viewport coordinates).
 * Returns null on native platforms or when the node has zero dimensions.
 */
export const readWebViewportRect = (view: View | null): ViewportRect | null => {
  if (Platform.OS !== 'web' || !view) return null;
  const domNode = view as unknown as {
    getBoundingClientRect?: () => { left: number; top: number; width: number; height: number };
  };
  if (typeof domNode.getBoundingClientRect !== 'function') return null;
  const rect = domNode.getBoundingClientRect();
  if (!Number.isFinite(rect.width) || !Number.isFinite(rect.height)) return null;
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
};

/**
 * Measures a React Native view in viewport / window coordinates on both web and native.
 */
export const measureViewportRect = (
  view: View | null,
  onMeasured: (rect: ViewportRect | null) => void,
): void => {
  if (!view) {
    onMeasured(null);
    return;
  }
  const webRect = readWebViewportRect(view);
  if (webRect) {
    onMeasured(webRect);
    return;
  }
  if (typeof view.measureInWindow === 'function') {
    view.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) {
        onMeasured({ x, y, width, height });
      } else {
        onMeasured(null);
      }
    });
    return;
  }
  if (typeof view.measure === 'function') {
    view.measure((_x, _y, width, height, pageX, pageY) => {
      if (width > 0 && height > 0) {
        onMeasured({ x: pageX, y: pageY, width, height });
      } else {
        onMeasured(null);
      }
    });
    return;
  }
  onMeasured(null);
};

/**
 * Extracts a reliable pointer point in viewport coordinates across web (mouse + touch)
 * and native PanResponder events.
 */
export const resolveViewportPoint = (
  event: GestureResponderEvent,
  gesture?: PanResponderGestureState,
): ViewportPoint | null => {
  const nativeEvent = event?.nativeEvent as
    | (GestureResponderEvent['nativeEvent'] & { clientX?: number; clientY?: number })
    | undefined;

  if (
    Platform.OS === 'web' &&
    nativeEvent &&
    Number.isFinite(nativeEvent.clientX) &&
    Number.isFinite(nativeEvent.clientY)
  ) {
    return { x: nativeEvent.clientX as number, y: nativeEvent.clientY as number };
  }

  const scroll = getWebScrollOffset();

  if (
    nativeEvent &&
    Number.isFinite(nativeEvent.pageX) &&
    Number.isFinite(nativeEvent.pageY) &&
    (nativeEvent.pageX !== 0 || nativeEvent.pageY !== 0)
  ) {
    return {
      x: nativeEvent.pageX - scroll.x,
      y: nativeEvent.pageY - scroll.y,
    };
  }

  if (
    gesture &&
    Number.isFinite(gesture.moveX) &&
    Number.isFinite(gesture.moveY) &&
    (gesture.moveX !== 0 || gesture.moveY !== 0)
  ) {
    return {
      x: gesture.moveX - scroll.x,
      y: gesture.moveY - scroll.y,
    };
  }

  if (gesture && Number.isFinite(gesture.x0) && Number.isFinite(gesture.y0)) {
    return {
      x: gesture.x0 + gesture.dx - scroll.x,
      y: gesture.y0 + gesture.dy - scroll.y,
    };
  }

  return null;
};

/**
 * Finds the key of the rect containing (or closest within slop to) the given viewport point.
 */
export const findRectKeyAtPoint = <K extends string>(
  rects: Readonly<Record<string, ViewportRect | undefined>>,
  point: ViewportPoint,
  slop = 14,
): K | null => {
  let bestKey: K | null = null;
  let bestDist = Infinity;

  for (const [key, rect] of Object.entries(rects)) {
    if (!rect) continue;
    const withinX = point.x >= rect.x - slop && point.x <= rect.x + rect.width + slop;
    const withinY = point.y >= rect.y - slop && point.y <= rect.y + rect.height + slop;
    if (!withinX || !withinY) continue;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const dist = Math.hypot(point.x - cx, point.y - cy);
    if (dist < bestDist) {
      bestDist = dist;
      bestKey = key as K;
    }
  }

  return bestKey;
};
