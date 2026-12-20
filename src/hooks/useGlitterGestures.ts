import { useEffect, useRef, useCallback } from 'react';
import { Accelerometer } from 'expo-sensors';
import { shouldTriggerShake, MotionReading } from '../utils/glitterMotion';

interface UseGlitterGesturesOptions {
  onShake: () => void;
  enabled?: boolean;
}

export function useGlitterGestures({ onShake, enabled = true }: UseGlitterGesturesOptions) {
  const lastShakeTime = useRef(0);
  const onShakeRef = useRef(onShake);

  useEffect(() => {
    onShakeRef.current = onShake;
  }, [onShake]);

  const handleShake = useCallback(() => {
    if (!enabled) return;
    lastShakeTime.current = Date.now();
    onShakeRef.current();
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let cancelled = false;
    let subscription: { remove: () => void } | null = null;

    const subscribeToAccelerometer = async () => {
      try {
        if (!(await Accelerometer.isAvailableAsync()) || cancelled) {
          return;
        }

        const nextSubscription = Accelerometer.addListener((reading: MotionReading) => {
          if (shouldTriggerShake(reading, lastShakeTime.current, Date.now())) {
            handleShake();
          }
        });

        if (cancelled) {
          nextSubscription.remove();
          return;
        }

        subscription = nextSubscription;
      } catch {
        // Sensors are optional; touch interaction remains available without them.
      }
    };

    void subscribeToAccelerometer();

    return () => {
      cancelled = true;
      subscription?.remove();
      subscription = null;
    };
  }, [enabled, handleShake]);

  return {
    handleShake,
  };
}
