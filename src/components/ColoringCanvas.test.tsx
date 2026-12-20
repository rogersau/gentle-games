import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { PanResponder, StyleSheet } from 'react-native';
import { ClipPath, G, Pattern, Path } from 'react-native-svg';
import { COLORING_PAGE_BY_ID } from '../assets/coloring-pages';
import { ColoringCanvas, ColoringCanvasRef } from './ColoringCanvas';

const findTouchLayer = (screen: ReturnType<typeof render>) =>
  screen.getByTestId('coloring-touch-overlay');

const performGesture = (
  screen: ReturnType<typeof render>,
  start: { x: number; y: number },
  moves: Array<{ x: number; y: number }> = [],
) => {
  const touchLayer = findTouchLayer(screen);
  act(() => {
    touchLayer.props.onPanResponderGrant?.({
      nativeEvent: { identifier: '1', locationX: start.x, locationY: start.y },
    });
    moves.forEach((move) => {
      touchLayer.props.onPanResponderMove?.({
        nativeEvent: { identifier: '1', locationX: move.x, locationY: move.y },
      });
    });
    touchLayer.props.onPanResponderRelease?.({
      nativeEvent: {
        identifier: '1',
        locationX: moves.length > 0 ? moves[moves.length - 1].x : start.x,
        locationY: moves.length > 0 ? moves[moves.length - 1].y : start.y,
      },
    });
  });
};

describe('ColoringCanvas', () => {
  beforeEach(() => {
    jest
      .spyOn(PanResponder, 'create')
      .mockImplementation((handlers: Parameters<typeof PanResponder.create>[0]) => ({
        panHandlers: handlers as unknown as ReturnType<typeof PanResponder.create>['panHandlers'],
      }));
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('locks crayon strokes to the starting region when Stay in the lines is on by default', () => {
    const ref = React.createRef<ColoringCanvasRef>();
    const onInstructionChange = jest.fn();
    const screen = render(
      <ColoringCanvas
        ref={ref}
        page={COLORING_PAGE_BY_ID.butterfly}
        width={300}
        height={300}
        onInstructionChange={onInstructionChange}
      />,
    );

    expect(onInstructionChange).toHaveBeenCalledWith('games.coloringIn.crayonInLinesInstruction');
    expect(screen.getByTestId('coloring-stay-in-lines-toggle').props.accessibilityState).toEqual({
      checked: true,
    });
    expect(screen.getByTestId('coloring-ink-overlay')).toBeTruthy();

    // Start inside the butterfly (center-ish) and drag all the way across the canvas
    performGesture(screen, { x: 150, y: 100 }, [{ x: 20, y: 20 }]);

    const history = ref.current?.getHistory() ?? [];
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      kind: 'stroke',
      color: '#FF6B6B',
    });
    const stroke = history[0];
    expect(stroke.kind === 'stroke' && typeof stroke.regionId === 'string').toBe(true);

    // Verify rendered SVG <G> applies the matching clipPath
    const groups = screen.UNSAFE_getAllByType(G);
    expect(
      groups.some(
        (node) =>
          typeof node.props.clipPath === 'string' &&
          node.props.clipPath.startsWith('url(#clip-butterfly-r'),
      ),
    ).toBe(true);
  });

  it('allows unclipped strokes when Stay in the lines is toggled off', () => {
    const ref = React.createRef<ColoringCanvasRef>();
    const onInstructionChange = jest.fn();
    const screen = render(
      <ColoringCanvas
        ref={ref}
        page={COLORING_PAGE_BY_ID.rocket}
        width={300}
        height={300}
        onInstructionChange={onInstructionChange}
      />,
    );

    fireEvent.press(screen.getByTestId('coloring-stay-in-lines-toggle'));
    expect(screen.getByTestId('coloring-stay-in-lines-toggle').props.accessibilityState).toEqual({
      checked: false,
    });
    expect(onInstructionChange).toHaveBeenLastCalledWith('games.coloringIn.crayonFreeInstruction');

    performGesture(screen, { x: 150, y: 150 }, [{ x: 220, y: 220 }]);

    const history = ref.current?.getHistory() ?? [];
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      kind: 'stroke',
      regionId: undefined,
    });
  });

  it('supports Tap to Fill and avoids redundant consecutive fills on the same region', () => {
    const ref = React.createRef<ColoringCanvasRef>();
    const screen = render(
      <ColoringCanvas ref={ref} page={COLORING_PAGE_BY_ID.dinosaur} width={300} height={300} />,
    );

    fireEvent.press(screen.getByTestId('coloring-tool-fill'));

    // Tap the top-left sky corner twice with the same colour
    performGesture(screen, { x: 10, y: 10 });
    performGesture(screen, { x: 12, y: 12 });

    expect(ref.current?.getHistory()).toHaveLength(1);
    expect(ref.current?.getHistory()[0]).toMatchObject({
      kind: 'fill',
      color: '#FF6B6B',
    });

    // Picking a different colour and tapping again records a second fill
    fireEvent.press(screen.getAllByTestId('palette-color-button')[1]);
    performGesture(screen, { x: 10, y: 10 });
    expect(ref.current?.getHistory()).toHaveLength(2);
  });

  it('undoes strokes and restores cleared artwork on undo', () => {
    const ref = React.createRef<ColoringCanvasRef>();
    const screen = render(
      <ColoringCanvas ref={ref} page={COLORING_PAGE_BY_ID.cottage} width={300} height={300} />,
    );

    performGesture(screen, { x: 150, y: 150 });
    expect(ref.current?.getHistory()).toHaveLength(1);

    act(() => {
      ref.current?.clear();
    });
    expect(ref.current?.getHistory()).toHaveLength(0);

    fireEvent.press(screen.getByTestId('coloring-undo-button'));
    expect(ref.current?.getHistory()).toHaveLength(1);

    fireEvent.press(screen.getByTestId('coloring-undo-button'));
    expect(ref.current?.getHistory()).toHaveLength(0);
  });

  it('switches back to the active colouring tool when picking a colour from eraser mode', () => {
    const screen = render(
      <ColoringCanvas page={COLORING_PAGE_BY_ID.cat} width={300} height={300} />,
    );

    fireEvent.press(screen.getByTestId('coloring-tool-fill'));
    fireEvent.press(screen.getByTestId('coloring-tool-eraser'));
    expect(screen.getByTestId('coloring-tool-eraser').props.accessibilityState).toEqual({
      selected: true,
    });

    fireEvent.press(screen.getAllByTestId('palette-color-button')[2]);
    expect(screen.getByTestId('coloring-tool-fill').props.accessibilityState).toEqual({
      selected: true,
    });
  });

  it('centers the square page frame cleanly inside wider canvases', () => {
    const screen = render(
      <ColoringCanvas page={COLORING_PAGE_BY_ID.submarine} width={400} height={300} />,
    );

    const frameStyle = StyleSheet.flatten(screen.getByTestId('coloring-page-frame').props.style);
    expect(frameStyle).toMatchObject({
      left: 50,
      top: 0,
      width: 300,
      height: 300,
      backgroundColor: '#FFFFFF',
    });
  });

  it('draws sparkling colour texter strokes respecting Stay in the lines and eraser restoration', () => {
    const ref = React.createRef<ColoringCanvasRef>();
    const onInstructionChange = jest.fn();
    const screen = render(
      <ColoringCanvas
        ref={ref}
        page={COLORING_PAGE_BY_ID.butterfly}
        width={300}
        height={300}
        onInstructionChange={onInstructionChange}
      />,
    );

    const sparkleButton = screen.getByTestId('coloring-tool-sparkle');
    fireEvent.press(sparkleButton);
    expect(sparkleButton.props.accessibilityState).toEqual({ selected: true });
    expect(onInstructionChange).toHaveBeenLastCalledWith(
      'games.coloringIn.sparkleInLinesInstruction',
    );

    performGesture(screen, { x: 150, y: 100 }, [{ x: 180, y: 130 }]);

    const tile = screen.UNSAFE_getByType(Pattern);
    expect(tile.props.patternUnits).toBe('userSpaceOnUse');
    expect(
      screen
        .UNSAFE_getAllByType(Path)
        .filter((path) => path.props.stroke === `url(#${tile.props.id})`),
    ).toHaveLength(1);
    const history = ref.current?.getHistory() ?? [];
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      kind: 'stroke',
      color: '#FF6B6B',
      sparkle: true,
    });
    expect(history[0].kind === 'stroke' && typeof history[0].regionId === 'string').toBe(true);

    // Toggling Stay in the lines updates the instruction for sparkle texter
    fireEvent.press(screen.getByTestId('coloring-stay-in-lines-toggle'));
    expect(onInstructionChange).toHaveBeenLastCalledWith('games.coloringIn.sparkleFreeInstruction');

    // Switching to eraser then picking a colour restores the sparkle texter tool
    fireEvent.press(screen.getByTestId('coloring-tool-eraser'));
    fireEvent.press(screen.getAllByTestId('palette-color-button')[2]);
    expect(screen.getByTestId('coloring-tool-sparkle').props.accessibilityState).toEqual({
      selected: true,
    });
  });

  it('draws rainbow pen strokes respecting Stay in the lines and switches to crayon on colour pick', () => {
    const ref = React.createRef<ColoringCanvasRef>();
    const onInstructionChange = jest.fn();
    const screen = render(
      <ColoringCanvas
        ref={ref}
        page={COLORING_PAGE_BY_ID.butterfly}
        width={300}
        height={300}
        onInstructionChange={onInstructionChange}
      />,
    );

    const rainbowButton = screen.getByTestId('coloring-tool-rainbow');
    fireEvent.press(rainbowButton);
    expect(rainbowButton.props.accessibilityState).toEqual({ selected: true });
    expect(onInstructionChange).toHaveBeenLastCalledWith(
      'games.coloringIn.rainbowInLinesInstruction',
    );
    expect(
      screen
        .getAllByTestId('palette-color-button')
        .every((btn) => btn.props.accessibilityState.selected === false),
    ).toBe(true);

    performGesture(screen, { x: 150, y: 100 }, [{ x: 240, y: 200 }]);

    const history = ref.current?.getHistory() ?? [];
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      kind: 'stroke',
      rainbow: true,
      rainbowOffset: 0,
    });
    expect(history[0].kind === 'stroke' && typeof history[0].regionId === 'string').toBe(true);

    const strokeColors = new Set(
      screen
        .UNSAFE_getAllByType(Path)
        .map((path) => path.props.stroke)
        .filter((stroke): stroke is string => typeof stroke === 'string' && stroke.startsWith('#')),
    );
    expect(strokeColors.size).toBeGreaterThan(3);

    fireEvent.press(screen.getByTestId('coloring-stay-in-lines-toggle'));
    expect(onInstructionChange).toHaveBeenLastCalledWith('games.coloringIn.rainbowFreeInstruction');

    // Picking a solid palette swatch returns cleanly to the Crayon tool
    fireEvent.press(screen.getAllByTestId('palette-color-button')[1]);
    expect(screen.getByTestId('coloring-tool-crayon').props.accessibilityState).toEqual({
      selected: true,
    });
  });

  it('mounts ClipPath definitions lazily only for regions with clipped strokes', () => {
    const screen = render(
      <ColoringCanvas page={COLORING_PAGE_BY_ID.butterfly} width={300} height={300} />,
    );

    expect(screen.UNSAFE_queryAllByType(ClipPath)).toHaveLength(0);

    // Drawing in a single region mounts exactly one ClipPath.
    performGesture(screen, { x: 150, y: 100 }, [{ x: 165, y: 110 }]);
    expect(screen.UNSAFE_queryAllByType(ClipPath)).toHaveLength(1);

    // A second stroke in the same region reuses that single ClipPath.
    performGesture(screen, { x: 150, y: 100 }, [{ x: 158, y: 105 }]);
    expect(screen.UNSAFE_queryAllByType(ClipPath)).toHaveLength(1);
  });
});
