import { act, renderHook } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, EmitterSubscription } from 'react-native';
import { useAnimationEnabled, useScalePress } from './animations';

let mockSettings = {
  movement: 'lively' as 'lively' | 'gentle' | 'still',
};

jest.mock('../context/SettingsContext', () => ({
  useSettings: () => ({
    settings: mockSettings,
  }),
}));

describe('ui animations hooks', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSettings = { movement: 'lively' };

    jest.spyOn(Animated, 'timing').mockImplementation(
      (): Animated.CompositeAnimation => ({
        start: (callback?: Animated.EndCallback) => callback?.({ finished: true }),
        stop: jest.fn(),
        reset: jest.fn(),
      }),
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns animation-enabled flag from settings', () => {
    mockSettings.movement = 'still';
    const { result } = renderHook(() => useAnimationEnabled());
    expect(result.current).toBe(false);
  });

  it('updates effective animation policy when the OS preference changes at runtime', async () => {
    let onChange: ((enabled: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_, callback) => {
      onChange = callback as unknown as (enabled: boolean) => void;
      return { remove: jest.fn() } as unknown as EmitterSubscription;
    });

    const { result } = renderHook(() => useAnimationEnabled());
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current).toBe(true);

    act(() => onChange?.(true));
    expect(result.current).toBe(false);

    act(() => onChange?.(false));
    expect(result.current).toBe(true);
  });

  it('scale press creates press-in and press-out timings', () => {
    const { result } = renderHook(() => useScalePress());

    act(() => {
      result.current.onPressIn();
      result.current.onPressOut();
    });

    const toValues = (Animated.timing as jest.Mock).mock.calls.map(
      ([, config]) => (config as { toValue: number }).toValue,
    );
    expect(toValues).toEqual(expect.arrayContaining([0.98, 1]));
  });
});
