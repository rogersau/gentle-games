import React, {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Polygon, Rect } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useThemeColors } from '../utils/theme';
import {
  GLITTER_GLOBE_PADDING,
  useGlitterParticles,
  type GlitterParticle,
} from '../hooks/useGlitterParticles';
import { useGlitterGestures } from '../hooks/useGlitterGestures';
import {
  DEFAULT_GLITTER_SETTINGS,
  GLITTER_PARTICLE_COUNTS,
  resolveGlitterSettings,
  GlitterFallSettings,
} from '../games/glitterSettings';
import { crescentPath, pointOnCircle } from '../ui/svgGeometry';

export interface GlitterGlobeRef {
  addGlitter: (count?: number) => boolean;
  clearGlitter: () => void;
  swirl: () => void;
  settle: () => void;
}

interface GlitterGlobeProps {
  width: number;
  height: number;
  config?: GlitterFallSettings;
  initialCount?: number;
  maxParticles?: number;
  onInteraction?: () => void;
  motionEnabled?: boolean;
  reducedMotion?: boolean;
}

const PARTICLE_BOUNCE = 0.6;
const FINGER_INFLUENCE_RADIUS = 96;
const FINGER_PUSH = 10;
const MAX_DRAG_STEP = 12;
const SHAKE_IMPULSE = 45;
const WAKE_INTERVAL_MS = 45;

const randomInRange = (min: number, max: number) => min + Math.random() * (max - min);

// Precomputed unit vectors for a 4-point storybook sparkle (4 outer + 4 inner vertices).
const SPARKLE_UNIT_POINTS = Array.from({ length: 8 }, (_, i) => {
  const angle = (Math.PI / 4) * i - Math.PI / 2;
  return { cos: Math.cos(angle), sin: Math.sin(angle), outer: i % 2 === 0 };
});

const getStarPoints = (cx: number, cy: number, outerR: number, innerR: number) =>
  SPARKLE_UNIT_POINTS.map(({ cos, sin, outer }) => {
    const r = outer ? outerR : innerR;
    return `${cx + cos * r},${cy + sin * r}`;
  }).join(' ');

const ringPath = (cx: number, cy: number, r: number) =>
  `M ${cx - r} ${cy} a ${r} ${r} 0 1 0 ${r * 2} 0 a ${r} ${r} 0 1 0 ${-r * 2} 0 Z`;

// Storybook calm-down jar chrome as <Path>s so tests never confuse chrome with glitter pieces.
const createJarChrome = (cx: number, cy: number, r: number, padding: number) => {
  const band = Math.max(4, padding - 2);
  const outer = r + band;
  const inner = r + 0.5;
  const fw = r * 0.58;
  const fy = cy + r - band * 0.6;
  const fb = cy + r + band;
  const fr = Math.min(6, (fb - fy) / 2);
  const fx = cx - fw;
  const cw = r * 0.24;
  const ct = cy - r - band;
  const cb = cy - r + Math.max(6, r * 0.07);
  const cr = Math.min(7, (cb - ct) / 2);
  const ch = cb - ct;
  const sy = cy - r * 0.74;
  const dy = cy + r * 0.38;

  return {
    cradle: `M ${pointOnCircle(cx, cy, outer, 24)} A ${outer} ${outer} 0 0 1 ${pointOnCircle(cx, cy, outer, 156)} L ${pointOnCircle(cx, cy, inner, 156)} A ${inner} ${inner} 0 0 0 ${pointOnCircle(cx, cy, inner, 24)} Z`,
    foot: `M ${fx} ${fb - fr} L ${fx} ${fy + fr} Q ${fx} ${fy} ${fx + fr} ${fy} L ${cx + fw - fr} ${fy} Q ${cx + fw} ${fy} ${cx + fw} ${fy + fr} L ${cx + fw} ${fb - fr} Q ${cx + fw} ${fb} ${cx + fw - fr} ${fb} L ${fx + fr} ${fb} Q ${fx} ${fb} ${fx} ${fb - fr} Z`,
    footLip: `M ${fx + fr} ${fb - 3} L ${cx + fw - fr} ${fb - 3} Q ${cx + fw - 1} ${fb - 3} ${cx + fw - fr * 0.4} ${fb - 0.5} L ${fx + fr * 0.4} ${fb - 0.5} Q ${fx + 1} ${fb - 3} ${fx + fr} ${fb - 3} Z`,
    cork: `M ${cx - cw * 0.92} ${cb} L ${cx - cw} ${ct + cr} Q ${cx - cw} ${ct} ${cx - cw + cr} ${ct} Q ${cx} ${ct - 1.5} ${cx + cw - cr} ${ct} Q ${cx + cw} ${ct} ${cx + cw} ${ct + cr} L ${cx + cw * 0.92} ${cb} Q ${cx} ${cb + 2} ${cx - cw * 0.92} ${cb} Z`,
    corkShade: `M ${cx - cw * 0.95} ${cb - 4} L ${cx + cw * 0.95} ${cb - 4} L ${cx + cw * 0.92} ${cb} Q ${cx} ${cb + 2} ${cx - cw * 0.92} ${cb} Z`,
    corkFlecks: [
      [-0.45, 0.35],
      [0.2, 0.5],
      [0.55, 0.3],
    ]
      .map(([ox, oy]) => ringPath(cx + cw * ox, ct + ch * oy, 1.2))
      .join(' '),
    air: `M ${cx - r} ${cy - r} L ${cx + r} ${cy - r} L ${cx + r} ${sy} Q ${cx + r * 0.5} ${sy - r * 0.04} ${cx} ${sy} T ${cx - r} ${sy} Z`,
    waterLine: `M ${cx - r} ${sy} Q ${cx - r * 0.5} ${sy + r * 0.04} ${cx} ${sy} T ${cx + r} ${sy}`,
    deep: `M ${cx - r} ${dy} Q ${cx - r * 0.45} ${dy - r * 0.06} ${cx + r * 0.05} ${dy} T ${cx + r} ${dy - r * 0.02} L ${cx + r} ${cy + r} L ${cx - r} ${cy + r} Z`,
  };
};

export const resolveParticleCollisions = (particles: GlitterParticle[]): GlitterParticle[] => {
  const count = particles.length;
  if (count < 2) return particles;

  // 1D x-axis sweep-and-prune: sort indices by x so the inner loop breaks once gaps exceed reach.
  const order = Array.from({ length: count }, (_, i) => i);
  let maxRadius = 0;
  for (let i = 0; i < count; i++) {
    if (particles[i].radius > maxRadius) maxRadius = particles[i].radius;
  }
  order.sort((i, j) => particles[i].x - particles[j].x);

  let result: GlitterParticle[] | null = null;
  const getMutable = (index: number) => {
    if (result === null) result = particles.slice();
    if (result[index] === particles[index]) result[index] = { ...particles[index] };
    return result[index];
  };

  for (let oi = 0; oi < count; oi++) {
    const i = order[oi];
    const origA = particles[i];
    const cutoff = origA.radius + maxRadius;
    for (let oj = oi + 1; oj < count; oj++) {
      const j = order[oj];
      const origB = particles[j];
      if (origB.x - origA.x >= cutoff) break;

      const a = result ? result[i] : origA;
      const b = result ? result[j] : origB;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minDist = a.radius + b.radius;
      if (Math.abs(dx) >= minDist || Math.abs(dy) >= minDist) continue;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDist * minDist) continue;

      const dist = distSq === 0 ? 0 : Math.sqrt(distSq);
      const nx = distSq === 0 ? 1 : dx / dist;
      const ny = distSq === 0 ? 0 : dy / dist;
      const ma = getMutable(i);
      const mb = getMutable(j);
      const halfOverlap = (minDist - dist) / 2;
      ma.x -= nx * halfOverlap;
      ma.y -= ny * halfOverlap;
      mb.x += nx * halfOverlap;
      mb.y += ny * halfOverlap;

      const dvn = (ma.vx - mb.vx) * nx + (ma.vy - mb.vy) * ny;
      if (dvn > 0) {
        const impulse = ((1 + PARTICLE_BOUNCE) * dvn) / 2;
        ma.vx -= impulse * nx;
        ma.vy -= impulse * ny;
        mb.vx += impulse * nx;
        mb.vy += impulse * ny;
      }
    }
  }

  return result ?? particles;
};

const applyShakeImpulse = (particles: GlitterParticle[], width: number, height: number) => {
  const cx = width / 2;
  const cy = height / 2;
  return particles.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy) || 1;
    return {
      ...p,
      vx: p.vx + (dx / d) * SHAKE_IMPULSE + randomInRange(-10, 10),
      vy: p.vy + (dy / d) * SHAKE_IMPULSE + randomInRange(-18, 8),
    };
  });
};

const applyFingerImpulse = (
  particles: GlitterParticle[],
  touchX: number,
  touchY: number,
  moveX: number,
  moveY: number,
) => {
  const scale = Math.min(1, MAX_DRAG_STEP / (Math.hypot(moveX, moveY) || 1));
  return particles.map((p) => {
    const dx = p.x - touchX;
    const dy = p.y - touchY;
    const d = Math.hypot(dx, dy);
    if (d > FINGER_INFLUENCE_RADIUS) return p;
    const safe = d || 1;
    const w = 1 - d / FINGER_INFLUENCE_RADIUS;
    const push = FINGER_PUSH * w;
    return {
      ...p,
      vx: p.vx + (dx / safe) * push + moveX * scale * w,
      vy: p.vy + (d === 0 ? -1 : dy / safe) * push + moveY * scale * w,
    };
  });
};

const renderParticle = ({ id, x, y, radius: r, color, opacity, shape }: GlitterParticle) => {
  if (shape === 'square') {
    const props = { x: x - r, y: y - r, width: r * 2, height: r * 2, rx: r * 0.25 };
    return <Rect key={id} {...props} fill={color} opacity={opacity} />;
  }
  if (shape === 'diamond') {
    const points = `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`;
    return <Polygon key={id} points={points} fill={color} opacity={opacity} />;
  }
  if (shape === 'star') {
    const points = getStarPoints(x, y, r * 1.1, r * 0.36);
    return (
      <Polygon
        key={id}
        points={points}
        fill={color}
        stroke={color}
        strokeWidth={0.8}
        strokeLinejoin='round'
        opacity={opacity}
      />
    );
  }
  return <Circle key={id} cx={x} cy={y} r={r} fill={color} opacity={opacity} />;
};

export const GlitterGlobe = forwardRef<GlitterGlobeRef, GlitterGlobeProps>(
  (
    {
      width,
      height,
      config = DEFAULT_GLITTER_SETTINGS,
      initialCount,
      maxParticles = 120,
      onInteraction,
      motionEnabled = true,
      reducedMotion = false,
    },
    ref,
  ) => {
    const { colors } = useThemeColors();
    const { t } = useTranslation();
    const liquid = colors.dusk ?? colors.lavender ?? colors.sunken ?? colors.surfaceGame;
    const liquidInk = colors.duskInk ?? colors.lavenderInk ?? colors.textLight;
    const glass = colors.surface ?? colors.cardFront;
    const wood = colors.clay ?? colors.peach ?? colors.cardBack;
    const woodInk = colors.clayInk ?? colors.peachInk ?? colors.textLight;
    const cork = colors.honey ?? colors.butter ?? colors.cardBack;
    const corkInk = colors.honeyInk ?? colors.textLight;
    const rippleInk = colors.seaInk ?? colors.skyInk ?? colors.outline ?? colors.textLight;

    const resolvedConfig = useMemo(() => resolveGlitterSettings(config), [config]);
    const particleCount = initialCount ?? GLITTER_PARTICLE_COUNTS[resolvedConfig.particleDensity];
    const canAnimate = motionEnabled && !reducedMotion;
    const showRipples = canAnimate && resolvedConfig.ripples;
    const [settled, setSettled] = useState(false);

    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.max(0, Math.min(width, height) / 2 - GLITTER_GLOBE_PADDING);
    const touchLeft = centerX - radius;
    const touchTop = centerY - radius;
    const clipId = `glitter-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const chrome = useMemo(
      () => createJarChrome(centerX, centerY, radius, GLITTER_GLOBE_PADDING),
      [centerX, centerY, radius],
    );

    const lastTouchRef = useRef<{ x: number; y: number } | null>(null);
    const lastWakeAtRef = useRef(-Infinity);
    const onInteractionRef = useRef(onInteraction);
    onInteractionRef.current = onInteraction;
    const sizeRef = useRef({ width, height });
    sizeRef.current = { width, height };

    const {
      particles,
      ripples,
      updateParticles,
      addParticles,
      clearParticles,
      clearRipples,
      addRipple,
      startAnimation,
      stopAnimation,
    } = useGlitterParticles({
      particleCount,
      canvasWidth: width,
      canvasHeight: height,
      colorCount: resolvedConfig.colorCount,
      fallSpeed: resolvedConfig.fallSpeed,
      backgroundMotion: canAnimate && resolvedConfig.backgroundMotion,
      maxParticles,
      resolveCollisions: resolveParticleCollisions,
    });

    useEffect(() => {
      if (canAnimate && !settled) startAnimation();
      return stopAnimation;
    }, [canAnimate, settled, startAnimation, stopAnimation]);

    useEffect(() => {
      clearRipples();
    }, [clearRipples, showRipples, width, height]);

    const handleShake = useCallback(() => {
      const { width: w, height: h } = sizeRef.current;
      updateParticles((current) => applyShakeImpulse(current, w, h));
      onInteractionRef.current?.();
    }, [updateParticles]);

    useGlitterGestures({
      onShake: handleShake,
      enabled: canAnimate && !settled && resolvedConfig.shakeResponse,
    });

    useImperativeHandle(
      ref,
      () => ({
        addGlitter: (count = 20) => {
          const added = addParticles(count);
          if (added && canAnimate) setSettled(false);
          return added;
        },
        clearGlitter: () => {
          clearParticles();
          clearRipples();
        },
        swirl: () => {
          if (!canAnimate) return;
          updateParticles((current) =>
            current.map((p) => {
              const dx = p.x - centerX;
              const dy = p.y - centerY;
              const d = Math.hypot(dx, dy) || 1;
              return { ...p, vx: p.vx - (dy / d) * 24, vy: p.vy + (dx / d) * 24 };
            }),
          );
          setSettled(false);
        },
        settle: () => {
          updateParticles((current) => current.map((p) => ({ ...p, vx: 0, vy: 0 })));
          clearRipples();
          setSettled(true);
        },
      }),
      [addParticles, canAnimate, centerX, centerY, clearParticles, clearRipples, updateParticles],
    );

    const panResponder = useMemo(() => {
      const isInside = (x: number, y: number) => Math.hypot(x - radius, y - radius) <= radius;
      const resetTouch = () => {
        lastTouchRef.current = null;
      };
      const stirAt = (x: number, y: number, moveX: number, moveY: number) => {
        if (!isInside(x, y)) return;
        const gx = x + touchLeft;
        const gy = y + touchTop;
        setSettled(false);
        updateParticles((current) => applyFingerImpulse(current, gx, gy, moveX, moveY));
        if (showRipples) {
          const now = Date.now();
          if (now - lastWakeAtRef.current >= WAKE_INTERVAL_MS) {
            lastWakeAtRef.current = now;
            addRipple(gx, gy);
          }
        }
        onInteractionRef.current?.();
      };

      return PanResponder.create({
        onStartShouldSetPanResponder: ({ nativeEvent }) =>
          isInside(nativeEvent.locationX, nativeEvent.locationY),
        onPanResponderGrant: ({ nativeEvent: { locationX: x, locationY: y } }) => {
          lastTouchRef.current = { x, y };
          lastWakeAtRef.current = -Infinity;
          stirAt(x, y, 0, 0);
        },
        onPanResponderStart: (_event, gesture) => {
          if (gesture.numberActiveTouches > 1) resetTouch();
        },
        onPanResponderMove: ({ nativeEvent: { locationX: x, locationY: y } }) => {
          const prev = lastTouchRef.current;
          if (!prev) return;
          const moveX = x - prev.x;
          const moveY = y - prev.y;
          if (Math.hypot(moveX, moveY) < 0.5) return;
          lastTouchRef.current = { x, y };
          stirAt(x, y, moveX, moveY);
        },
        onPanResponderRelease: resetTouch,
        onPanResponderTerminate: resetTouch,
      });
    }, [addRipple, radius, showRipples, touchLeft, touchTop, updateParticles]);

    const touchStyle = [
      styles.touchLayer,
      {
        left: touchLeft,
        top: touchTop,
        width: radius * 2,
        height: radius * 2,
        borderRadius: radius,
      },
      canAnimate && Platform.OS === 'web' && ({ touchAction: 'none' } as ViewStyle),
    ];

    return (
      <View
        style={[styles.container, { width, height }]}
        accessible
        accessibilityRole='image'
        accessibilityLabel={t('games.glitterFall.accessibility')}
      >
        <Svg width={width} height={height}>
          <Defs>
            <ClipPath id={clipId}>
              <Circle cx={centerX} cy={centerY} r={radius} />
            </ClipPath>
          </Defs>
          <Path d={chrome.cradle} fill={wood} />
          <Path d={chrome.foot} fill={wood} />
          <Path d={chrome.footLip} fill={woodInk} opacity={0.28} />
          <Path d={chrome.cradle} fill={woodInk} opacity={0.1} />
          <Circle
            cx={centerX}
            cy={centerY}
            r={radius}
            fill={liquid}
            stroke={liquidInk}
            strokeOpacity={0.28}
            strokeWidth={3}
          />
          <G clipPath={`url(#${clipId})`}>
            <Path d={chrome.air} fill={glass} opacity={0.22} />
            <Path
              d={chrome.waterLine}
              fill='none'
              stroke={glass}
              strokeWidth={1.5}
              strokeLinecap='round'
              opacity={0.55}
            />
            <Path d={chrome.deep} fill={liquidInk} opacity={0.08} />
            {particles.map(renderParticle)}
            <Path d={ringPath(centerX, centerY, radius)} fill={liquid} opacity={0.18} />
            {ripples.map((wake) => (
              <Circle
                key={wake.id}
                cx={wake.x}
                cy={wake.y}
                r={wake.radius}
                fill='none'
                stroke={rippleInk}
                strokeWidth={1.5}
                opacity={wake.opacity * 0.85}
              />
            ))}
            <Path
              d={ringPath(centerX, centerY, Math.max(0, radius - 5))}
              fill='none'
              stroke={glass}
              strokeWidth={1}
              opacity={0.4}
            />
            <Path
              d={crescentPath(centerX, centerY, radius * 0.86, radius * 1.5, 196, 252)}
              fill={glass}
              opacity={0.38}
            />
            <Path
              d={crescentPath(centerX, centerY, radius * 0.88, radius * 2.5, 28, 58)}
              fill={glass}
              opacity={0.16}
            />
          </G>
          <Path d={chrome.cork} fill={cork} />
          <Path d={chrome.corkShade} fill={corkInk} opacity={0.18} />
          <Path d={chrome.corkFlecks} fill={corkInk} opacity={0.22} />
        </Svg>
        {canAnimate ? (
          <View style={touchStyle} {...panResponder.panHandlers} />
        ) : (
          <Pressable
            testID='glitter-still-surface'
            accessible={false}
            focusable={false}
            style={touchStyle}
            onPress={({ nativeEvent }) => {
              // Web presses carry mouse-event offsets, including clicks generated by touch.
              const e = nativeEvent as typeof nativeEvent & { offsetX?: number; offsetY?: number };
              const x = e.locationX ?? e.offsetX;
              const y = e.locationY ?? e.offsetY;
              if (Math.hypot(x - radius, y - radius) <= radius) {
                addParticles(1, { x: x + touchLeft, y: y + touchTop });
              }
            }}
          />
        )}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: { position: 'relative', justifyContent: 'center', alignItems: 'center' },
  touchLayer: { position: 'absolute' },
});
