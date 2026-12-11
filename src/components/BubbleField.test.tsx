import React, { Profiler } from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, PanResponder, Platform, StyleSheet } from 'react-native';
import { Circle, Text as SvgText } from 'react-native-svg';
import { BubbleField } from './BubbleField';

let mockBubblePosition: { x: number; y: number } | undefined;

jest.mock('../utils/theme', () => ({
  useReducedMotion: () => false,
  useThemeColors: () => ({
    colors: {
      background: '#FFFEF7',
      cardBack: '#E8E4E1',
      cardFront: '#FFFFFF',
      text: '#5A5A5A',
      textLight: '#8A8A8A',
      primary: '#A8D8EA',
      secondary: '#FFB6C1',
      success: '#B8E6B8',
      matched: '#D3D3D3',
      surfaceGame: '#FFFFFF',
    },
    resolvedMode: 'light',
    colorMode: 'light',
  }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      if (key === 'games.bubblePop.accessibility') {
        return 'Bubble field';
      }
      if (key === 'games.bubblePop.pop') {
        return 'POP';
      }
      return key;
    },
  }),
}));

jest.mock('../utils/bubbleLogic', () => {
  const makeBubble = (id: string, x: number, y: number) => ({
    id,
    x,
    y,
    radius: 20,
    targetRadius: 20,
    growthPerSecond: 0,
    speed: 12,
    color: '#A8D8EA',
    opacity: 0.5,
  });

  let nextBubbleIndex = 0;
  const createBubble = () => {
    const index = nextBubbleIndex++;
    return makeBubble(
      `bubble-${index}`,
      mockBubblePosition?.x ?? 60 + index * 70,
      mockBubblePosition?.y ?? 70 + index * 25,
    );
  };

  return {
    ...jest.requireActual('../utils/bubbleLogic'),
    ensureMinimumBubbles: (
      existing: ReturnType<typeof createBubble>[],
      minimum: number,
      _width: number,
      _height: number,
      maxBubbles: number,
    ) => {
      const next = [...existing];
      while (next.length < minimum && next.length < maxBubbles) {
        next.push(createBubble());
      }
      return next.slice(0, maxBubbles);
    },
    spawnBubbles: (
      existing: ReturnType<typeof createBubble>[],
      count: number,
      _width: number,
      _height: number,
    ) => {
      const next = [...existing];
      for (let index = 0; index < count; index += 1) {
        next.push(createBubble());
      }
      return next;
    },
    stepBubbles: (existing: ReturnType<typeof createBubble>[], deltaSeconds: number) =>
      existing.map((bubble) => ({
        ...bubble,
        y: bubble.y + deltaSeconds * bubble.speed,
      })),
  };
});

describe('BubbleField', () => {
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  const originalCancelAnimationFrame = globalThis.cancelAnimationFrame;

  let frameCallbacks = new Map<number, FrameRequestCallback>();
  let nextFrameId = 0;

  const advanceFrame = (time: number) => {
    const callback = frameCallbacks.get(nextFrameId - 1);
    expect(callback).toBeDefined();
    act(() => {
      callback?.(time);
    });
  };

  const getBubbleCircles = (screen: ReturnType<typeof render>) =>
    screen.UNSAFE_root.findAllByType(Circle).filter(
      (node: any) => node.props.strokeWidth === 2 && node.props.fill !== 'none',
    );

  const getPopIndicators = (screen: ReturnType<typeof render>) =>
    screen.UNSAFE_root.findAllByType(Circle).filter(
      (node: any) => node.props.strokeWidth === 2 && node.props.fill === 'none',
    );

  const getPopIndicatorLabels = (screen: ReturnType<typeof render>) =>
    screen.UNSAFE_root.findAllByType(SvgText);

  const touchAt = (x: number, y: number) => ({
    nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y },
  });

  beforeAll(() => {
    globalThis.requestAnimationFrame = jest.fn((callback: FrameRequestCallback) => {
      const frameId = nextFrameId++;
      frameCallbacks.set(frameId, callback);
      return frameId;
    }) as typeof globalThis.requestAnimationFrame;
    globalThis.cancelAnimationFrame = jest.fn((frameId: number) => {
      frameCallbacks.delete(frameId);
    }) as typeof globalThis.cancelAnimationFrame;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockBubblePosition = undefined;
    frameCallbacks = new Map();
    nextFrameId = 0;
    jest
      .spyOn(PanResponder, 'create')
      .mockImplementation((handlers: any) => ({ panHandlers: handlers }) as any);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
    globalThis.cancelAnimationFrame = originalCancelAnimationFrame;
  });

  it('keeps minimum bubbles and publishes spawned bubbles as frames advance', () => {
    const screen = render(
      <BubbleField
        width={240}
        height={220}
        minActiveBubbles={2}
        maxActiveBubbles={4}
        spawnIntervalMs={100}
      />,
    );

    expect(getBubbleCircles(screen)).toHaveLength(2);

    advanceFrame(0);
    advanceFrame(50);
    advanceFrame(100);
    advanceFrame(150);

    expect(getBubbleCircles(screen)).toHaveLength(3);
  });

  it('cancels its animation frame on unmount even when the first frame id is zero', () => {
    const screen = render(
      <BubbleField width={240} height={220} minActiveBubbles={1} maxActiveBubbles={2} />,
    );

    screen.unmount();

    expect(globalThis.cancelAnimationFrame).toHaveBeenCalledWith(0);
  });

  it('activates accessible buttons when a screen reader is enabled', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: jest.fn() } as any);

    const screen = render(
      <BubbleField width={240} height={220} minActiveBubbles={2} maxActiveBubbles={3} />,
    );
    await act(async () => {
      await Promise.resolve();
    });

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].props.accessibilityLabel).toBe('games.bubblePop.bubbleAccessibilityLabel');
    expect(buttons[0].props.accessibilityHint).toBe('games.bubblePop.bubbleAccessibilityHint');
    expect(
      screen.UNSAFE_root.findAll(
        (node: any) => typeof node.props.onPanResponderRelease === 'function',
      ),
    ).toHaveLength(0);
  });

  it('does not force stationary mode from React Native Web screen-reader detection', async () => {
    const originalPlatform = Platform.OS;
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    const screenReaderCheck = jest
      .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
      .mockResolvedValue(true);

    try {
      const screen = render(
        <BubbleField width={240} height={220} minActiveBubbles={1} maxActiveBubbles={2} />,
      );
      await act(async () => {
        await Promise.resolve();
      });

      expect(screenReaderCheck).not.toHaveBeenCalled();
      expect(screen.queryAllByTestId(/^bubble-button-/)).toHaveLength(0);
      expect(screen.getByTestId('bubble-accessible-mode-toggle')).toBeTruthy();
      screen.unmount();
    } finally {
      Object.defineProperty(Platform, 'OS', { configurable: true, value: originalPlatform });
    }
  });

  it('keeps reduced-motion bubbles visible, stationary, and replenished', () => {
    const onBubblePop = jest.fn();
    mockBubblePosition = { x: -20, y: -40 };
    const screen = render(
      <BubbleField
        width={240}
        height={220}
        minActiveBubbles={2}
        maxActiveBubbles={3}
        motionEnabled={false}
        onBubblePop={onBubblePop}
      />,
    );

    expect(globalThis.requestAnimationFrame).not.toHaveBeenCalled();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    buttons.forEach((button) => {
      const style = StyleSheet.flatten(button.props.style);
      expect(style.left).toBeGreaterThanOrEqual(0);
      expect(style.top).toBeGreaterThanOrEqual(0);
      expect(style.left + style.width).toBeLessThanOrEqual(240);
      expect(style.top + style.height).toBeLessThanOrEqual(220);
    });

    fireEvent.press(buttons[0]);

    expect(onBubblePop).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    screen.getAllByRole('button').forEach((button) => {
      const style = StyleSheet.flatten(button.props.style);
      expect(style.left).toBeGreaterThanOrEqual(0);
      expect(style.top).toBeGreaterThanOrEqual(0);
      expect(style.left + style.width).toBeLessThanOrEqual(240);
      expect(style.top + style.height).toBeLessThanOrEqual(220);
    });
  });

  it('lets keyboard and switch users explicitly enable stationary buttons', () => {
    const screen = render(
      <BubbleField width={240} height={220} minActiveBubbles={2} maxActiveBubbles={3} />,
    );

    const toggle = screen.getByTestId('bubble-accessible-mode-toggle');
    expect(toggle.props.accessibilityState).toEqual({ selected: false });
    fireEvent.press(toggle);

    expect(screen.getAllByTestId(/^bubble-button-/)).toHaveLength(2);
    expect(screen.getByTestId('bubble-accessible-mode-toggle').props.accessibilityState).toEqual({
      selected: true,
    });
  });

  it('settles a crowded moving field into separate, stable still buttons on a narrow board', () => {
    mockBubblePosition = { x: 55, y: 55 };
    const onBubblePop = jest.fn();
    const field = (motionEnabled: boolean) => (
      <BubbleField
        width={216}
        height={220}
        minActiveBubbles={2}
        maxActiveBubbles={4}
        spawnIntervalMs={50}
        motionEnabled={motionEnabled}
        onBubblePop={onBubblePop}
      />
    );
    const screen = render(field(true));
    advanceFrame(1);
    advanceFrame(51);
    advanceFrame(101);
    expect(getBubbleCircles(screen)).toHaveLength(4);
    fireEvent(screen.getByTestId('bubble-touch-layer'), 'panResponderGrant', touchAt(55, 55));
    fireEvent(screen.getByTestId('bubble-touch-layer'), 'panResponderRelease', touchAt(55, 55));
    expect(getPopIndicators(screen)).toHaveLength(1);

    screen.rerender(field(false));
    expect(getPopIndicators(screen)).toHaveLength(0);
    const [first, second] = screen.getAllByRole('button');
    const firstTarget = StyleSheet.flatten(first.props.style);
    const secondTarget = StyleSheet.flatten(second.props.style);
    expect(
      firstTarget.left + firstTarget.width <= secondTarget.left ||
        secondTarget.left + secondTarget.width <= firstTarget.left ||
        firstTarget.top + firstTarget.height <= secondTarget.top ||
        secondTarget.top + secondTarget.height <= firstTarget.top,
    ).toBe(true);

    fireEvent.press(first);
    const [replacement, remaining] = screen.getAllByRole('button');
    expect(replacement).toBe(first);
    expect(remaining).toBe(second);
    expect(StyleSheet.flatten(second.props.style)).toEqual(secondTarget);
    expect(StyleSheet.flatten(first.props.style)).not.toEqual(firstTarget);
    fireEvent.press(first);
    expect(onBubblePop).toHaveBeenCalledTimes(3);
  });

  it('exposes stationary large buttons and shared pop behavior in accessible mode', () => {
    const onBubblePop = jest.fn();
    const screen = render(
      <BubbleField
        width={240}
        height={220}
        minActiveBubbles={2}
        maxActiveBubbles={3}
        motionEnabled={false}
        accessibleMode
        onBubblePop={onBubblePop}
      />,
    );

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].props.accessibilityRole).toBe('button');
    expect(buttons[0].props.accessibilityHint).toBe('games.bubblePop.bubbleAccessibilityHint');
    expect(buttons[0].props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: 64, height: 64 })]),
    );

    fireEvent.press(buttons[0]);
    expect(onBubblePop).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByLabelText('games.bubblePop.newBubbleAnnouncement')).toBeTruthy();
  });

  it('does not commit a React render for every animation frame', () => {
    const commits: Array<string> = [];
    const screen = render(
      <Profiler id='bubble-field' onRender={() => commits.push('commit')}>
        <BubbleField
          width={240}
          height={220}
          minActiveBubbles={2}
          maxActiveBubbles={4}
          spawnIntervalMs={10_000}
        />
      </Profiler>,
    );

    for (let frame = 0; frame < 20; frame += 1) {
      advanceFrame(frame * 16);
    }

    expect(commits.length).toBeGreaterThan(3);
    expect(commits.length).toBeLessThan(20);
    screen.unmount();
  });

  it('publishes falling positions declaratively', () => {
    const screen = render(
      <BubbleField
        width={240}
        height={220}
        minActiveBubbles={1}
        maxActiveBubbles={1}
        spawnIntervalMs={10_000}
      />,
    );
    const initialY = getBubbleCircles(screen)[0].props.cy;

    advanceFrame(0);
    advanceFrame(16);
    advanceFrame(32);
    advanceFrame(48);

    expect(getBubbleCircles(screen)[0].props.cy).toBeGreaterThan(initialY);
  });

  it('recognizes a near-edge touch on the bubble that was visible when the tap began', () => {
    mockBubblePosition = { x: 100, y: 100 };
    const onBubblePop = jest.fn();
    const screen = render(
      <BubbleField
        width={240}
        height={220}
        minActiveBubbles={1}
        maxActiveBubbles={1}
        onBubblePop={onBubblePop}
      />,
    );

    const touchLayer = screen.getByTestId('bubble-touch-layer');
    const touch = touchAt(100, 69);
    expect(touchLayer.props.onStartShouldSetPanResponder(touch)).toBe(true);
    fireEvent(touchLayer, 'panResponderGrant', touch);
    mockBubblePosition = { x: 150, y: 100 };
    advanceFrame(1);
    advanceFrame(51);
    advanceFrame(101);
    expect(getBubbleCircles(screen)[0].props.cy).toBeGreaterThan(101);
    fireEvent(touchLayer, 'panResponderRelease', touch);

    expect(onBubblePop).toHaveBeenCalledTimes(1);
    expect(getBubbleCircles(screen)).toHaveLength(1);
    expect(getBubbleCircles(screen)[0].props.cx).toBe(150);
    expect(getPopIndicators(screen)).toHaveLength(1);
    expect(getPopIndicators(screen)[0].props.stroke).toBe('#A8D8EA');
    expect(getPopIndicatorLabels(screen)).toHaveLength(1);
  });

  it('shows a calm static pop ring without animation frames when popping a still bubble', () => {
    const screen = render(
      <BubbleField width={240} height={220} minActiveBubbles={2} motionEnabled={false} />,
    );
    const buttons = screen.getAllByRole('button');
    fireEvent.press(buttons[0]);
    const stillRings = screen.UNSAFE_root.findAllByType(Circle).filter(
      (node: any) => node.props.strokeWidth === 1.5 && node.props.fill === 'none',
    );
    expect(stillRings).toHaveLength(1);
    expect(globalThis.requestAnimationFrame).not.toHaveBeenCalled();
    screen.unmount();
  });

  it('ignores swipes, cancelled touches, and touches that start on empty space', () => {
    mockBubblePosition = { x: 100, y: 100 };
    const onBubblePop = jest.fn();
    const screen = render(
      <BubbleField width={240} height={220} minActiveBubbles={1} onBubblePop={onBubblePop} />,
    );
    const touchLayer = screen.getByTestId('bubble-touch-layer');
    const bubbleTouch = touchAt(100, 100);
    const emptyTouch = touchAt(100, 150);

    expect(touchLayer.props.onStartShouldSetPanResponder(emptyTouch)).toBe(false);
    fireEvent(touchLayer, 'panResponderRelease', bubbleTouch);
    fireEvent(touchLayer, 'panResponderGrant', bubbleTouch);
    fireEvent(touchLayer, 'panResponderMove', emptyTouch);
    fireEvent(touchLayer, 'panResponderRelease', bubbleTouch);
    fireEvent(touchLayer, 'panResponderGrant', bubbleTouch);
    fireEvent(touchLayer, 'panResponderTerminate', bubbleTouch);
    fireEvent(touchLayer, 'panResponderRelease', bubbleTouch);
    fireEvent(touchLayer, 'panResponderGrant', bubbleTouch);
    fireEvent(touchLayer, 'panResponderStart', bubbleTouch, { numberActiveTouches: 2 });
    fireEvent(touchLayer, 'panResponderRelease', bubbleTouch);

    expect(onBubblePop).not.toHaveBeenCalled();
    expect(getPopIndicators(screen)).toHaveLength(0);
  });
});
