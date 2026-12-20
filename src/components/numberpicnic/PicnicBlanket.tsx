import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type PanResponderGestureState,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { GamePicture } from '../../ui/components/GamePicture';
import { HitTarget, Lip, Radius, Space } from '../../ui/tokens';
import type { ThemeColors } from '../../types';
import { useThemeColors } from '../../utils/theme';
import { webGameDragSurface } from '../../utils/pwaInteractionGuards';

interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
type DragGesture = Pick<PanResponderGestureState, 'dx' | 'dy'> &
  Partial<Pick<PanResponderGestureState, 'moveX' | 'moveY'>>;
interface ActiveDrag {
  itemId: number;
  origin: WindowRect | null;
  basket: WindowRect | null;
  gesture: DragGesture | null;
}
interface PicnicBlanketProps {
  itemEmoji: string;
  itemName: string;
  itemIds: readonly number[];
  firstItemId: number;
  poolSize: number;
  onItemDrop: (id: number) => void;
  onDropStart: () => void;
  onDragOverBasket: (isOver: boolean) => void;
  onDropEnd: () => void;
  basketRef: React.RefObject<View | null>;
  isComplete: boolean;
  compact?: boolean;
  style?: ViewStyle;
  testID?: string;
}

const DRAG_THRESHOLD = 8;
const webDragStyle = Platform.OS === 'web' ? ({ touchAction: 'none' } as ViewStyle) : undefined;

export const translateNumberPicnicRect = (
  rect: WindowRect,
  dx: number,
  dy: number,
): WindowRect => ({ x: rect.x + dx, y: rect.y + dy, width: rect.width, height: rect.height });

export const doesNumberPicnicRectOverlap = (
  a: WindowRect | null,
  b: WindowRect | null | undefined,
): boolean =>
  Boolean(
    a &&
    b &&
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y,
  );

export const isNumberPicnicDropValid = (
  itemLayout: WindowRect | null,
  dropZone: WindowRect | null | undefined,
  gesture: DragGesture,
): boolean => {
  if (itemLayout) {
    return doesNumberPicnicRectOverlap(
      translateNumberPicnicRect(itemLayout, gesture.dx, gesture.dy),
      dropZone,
    );
  }
  const { moveX, moveY } = gesture;
  return Boolean(
    dropZone &&
    typeof moveX === 'number' &&
    typeof moveY === 'number' &&
    moveX >= dropZone.x &&
    moveX <= dropZone.x + dropZone.width &&
    moveY >= dropZone.y &&
    moveY <= dropZone.y + dropZone.height,
  );
};

const measureRect = (view: View | null, onMeasured: (rect: WindowRect) => void) => {
  view?.measureInWindow((x, y, width, height) => {
    if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
      onMeasured({ x, y, width, height });
    }
  });
};

export const PicnicBlanket: React.FC<PicnicBlanketProps> = ({
  itemEmoji,
  itemName,
  itemIds,
  firstItemId,
  poolSize,
  onItemDrop,
  onDropStart,
  onDragOverBasket,
  onDropEnd,
  basketRef,
  isComplete,
  compact = false,
  style,
  testID,
}) => {
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [position] = useState(() => new Animated.ValueXY());
  const activeDrag = useRef<ActiveDrag | null>(null);
  const itemRefs = useRef<Record<number, View | null>>({});
  const responderCache = useRef(new Map<number, ReturnType<typeof PanResponder.create>>());
  const availableIds = useMemo(() => new Set(itemIds), [itemIds]);
  const bindings = useRef({
    availableIds,
    isComplete,
    onDropStart,
    onDragOverBasket,
    onDropEnd,
    onItemDrop,
    basketRef,
  });
  bindings.current = {
    availableIds,
    isComplete,
    onDropStart,
    onDragOverBasket,
    onDropEnd,
    onItemDrop,
    basketRef,
  };

  useLayoutEffect(
    () => () => {
      activeDrag.current = null;
    },
    [],
  );

  // Cache responders by itemId so growing pools keep per-slot handler stability across rerenders.
  const slots = useMemo(() => {
    const getDrag = (id: number) => (activeDrag.current?.itemId === id ? activeDrag.current : null);
    const canDrag = (id: number) =>
      !activeDrag.current && !bindings.current.isComplete && bindings.current.availableIds.has(id);
    const reportOverlap = (drag: ActiveDrag) => {
      if (activeDrag.current === drag && drag.gesture) {
        bindings.current.onDragOverBasket(
          isNumberPicnicDropValid(drag.origin, drag.basket, drag.gesture),
        );
      }
    };
    const finishDrag = () => {
      activeDrag.current = null;
      setDraggingId(null);
      position.setValue({ x: 0, y: 0 });
      bindings.current.onDropEnd();
    };
    const getResponder = (itemId: number) => {
      let responder = responderCache.current.get(itemId);
      if (!responder) {
        responder = PanResponder.create({
          onMoveShouldSetPanResponder: (_, { dx, dy }) =>
            canDrag(itemId) && dy <= -DRAG_THRESHOLD && -dy >= Math.abs(dx),
          onPanResponderGrant: () => {
            if (!canDrag(itemId)) return;
            const drag: ActiveDrag = { itemId, origin: null, basket: null, gesture: null };
            activeDrag.current = drag;
            setDraggingId(itemId);
            bindings.current.onDropStart();

            // Measure the stationary slot and remeasure the basket after any scroll.
            measureRect(itemRefs.current[itemId], (origin) => {
              drag.origin = origin;
              reportOverlap(drag);
            });
            measureRect(bindings.current.basketRef.current, (basket) => {
              drag.basket = basket;
              reportOverlap(drag);
            });
          },
          onPanResponderMove: (_, { dx, dy, moveX, moveY }) => {
            const drag = getDrag(itemId);
            if (!drag) return;
            drag.gesture = { dx, dy, moveX, moveY };
            position.setValue({ x: dx, y: dy });
            reportOverlap(drag);
          },
          onPanResponderRelease: () => {
            const drag = getDrag(itemId);
            if (!drag) return;
            const valid =
              drag.gesture && isNumberPicnicDropValid(drag.origin, drag.basket, drag.gesture);
            finishDrag();
            if (valid) bindings.current.onItemDrop(itemId);
          },
          onPanResponderTerminationRequest: () => false,
          onPanResponderTerminate: () => {
            if (getDrag(itemId)) finishDrag();
          },
        });
        responderCache.current.set(itemId, responder);
      }
      return responder;
    };

    return Array.from({ length: Math.max(0, poolSize - firstItemId) }, (_, index) => {
      const itemId = firstItemId + index;
      return { itemId, responder: getResponder(itemId) };
    });
  }, [firstItemId, poolSize, position]);

  return (
    <View style={[styles.container, compact && styles.containerCompact, style]} testID={testID}>
      <View style={styles.itemsContainer}>
        {slots.map(({ itemId, responder }) => {
          const available = availableIds.has(itemId);
          if (compact && !available) return null;
          const isDragging = itemId === draggingId;
          return (
            <View
              key={itemId}
              ref={(node) => {
                itemRefs.current[itemId] = node;
              }}
              collapsable={false}
              // Pressable owns its own responder callbacks, so the slot handles drag.
              {...responder.panHandlers}
              style={[
                styles.slot,
                compact && styles.slotCompact,
                isDragging && styles.draggingSlot,
              ]}
              testID={`picnic-drag-${itemId}`}
            >
              {available ? (
                <Pressable
                  {...(!isComplete && webGameDragSurface)}
                  style={[styles.item, compact && styles.itemCompact, !isComplete && webDragStyle]}
                  onPress={() => {
                    if (!activeDrag.current) onItemDrop(itemId);
                  }}
                  disabled={isComplete}
                  accessibilityRole='button'
                  accessibilityLabel={t('games.numberPicnic.itemAccessibilityLabel', {
                    item: itemName,
                    index: itemId - firstItemId + 1,
                  })}
                  accessibilityHint={t('games.numberPicnic.itemAccessibilityHint')}
                  testID={`picnic-item-${itemId}`}
                >
                  <Animated.View
                    style={isDragging && { transform: position.getTranslateTransform() }}
                  >
                    <GamePicture name={itemEmoji} size={compact ? 30 : 36} />
                  </Animated.View>
                </Pressable>
              ) : (
                <View style={styles.placeholder} />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
};

// A sunken oat blanket well holding tactile paper tiles, each with a solid tonal lip.
const createStyles = (colors: ThemeColors) => {
  const line = colors.line ?? colors.border;
  const lip = colors.lip ?? colors.border;
  const tileBase = {
    width: 56,
    height: 56,
    borderRadius: Radius.control,
    borderWidth: 1.5,
    borderColor: line,
  };
  return StyleSheet.create({
    container: {
      width: '100%',
      maxWidth: 432,
      zIndex: 2,
      backgroundColor: colors.sunken ?? colors.surfaceGame,
      borderRadius: Radius.well,
      borderWidth: 1.5,
      borderColor: line,
      padding: Space.sm,
    },
    containerCompact: { padding: Space.xs },
    itemsContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
    slot: { margin: Space.xs },
    slotCompact: { margin: Space.xxs },
    draggingSlot: { zIndex: 1 },
    item: {
      ...tileBase,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderBottomWidth: Lip.width,
      borderBottomColor: lip,
    },
    itemCompact: { width: HitTarget.min, height: HitTarget.min },
    placeholder: { ...tileBase, borderStyle: 'dashed' },
  });
};
