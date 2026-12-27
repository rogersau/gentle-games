import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { ShapePreviewSvg, ShapeTrayBoard } from '../components/ShapeTrayBoard';
import { useSettings } from '../context/SettingsContext';
import { getGameSettings, type ShapeTrayLevel } from '../games/settings';
import { useGuidedRound } from '../guided-practice/controller';
import type { TranslationKey } from '../i18n/types';
import { PEBBLE_TINTS, tintInkKey, type PebbleTint } from '../types';
import { CALM_EASING } from '../ui/animations';
import { AppButton, SegmentedControl } from '../ui/components';
import { ControlIcon } from '../ui/components/ControlIcon';
import { GameCompletion, GameShell } from '../ui/components/GameShell';
import { calculateGameBoardSize, useMeasuredGameViewport } from '../ui/gameLayout';
import { HitTarget, Lip, Motion, Radius, Space, TypeStyle, tonalLip } from '../ui/tokens';
import { playDominoClack } from '../utils/dominoTrail/sound';
import {
  measureViewportRect,
  readWebViewportRect,
  resolveViewportPoint,
  WEB_DRAG_STYLE,
  type ViewportRect,
} from '../utils/dragGeometry';
import { getGamePresentationPolicy } from '../utils/gamePresentationPolicy';
import { webGameDragSurface } from '../utils/pwaInteractionGuards';
import {
  bringFreeBuildPieceToFront,
  createFreeBuildPiece,
  createStarterFreeBuildPieces,
  createTrayPieces,
  doesPieceFitSlot,
  findHintPair,
  findSlotAtTrayPoint,
  FREE_BUILD_NUDGE_STEP,
  FREE_BUILD_ROTATE_STEP,
  getFreeBuildDefaultSize,
  getNextPuzzle,
  getPuzzleById,
  getPuzzlesForLevel,
  getRemainingPieces,
  isPuzzleComplete,
  mapBoardPointToTray,
  MAX_FREE_BUILD_PIECES,
  moveFreeBuildPiece,
  nudgeFreeBuildPiece,
  recolorFreeBuildPiece,
  removeFreeBuildPiece,
  rotateFreeBuildPiece,
  SHAPE_KINDS,
  TRAY_VIEWBOX,
  type FreeBuildPiece,
  type ShapeKind,
  type ShapeTrayMode,
  type ShapeTrayPiece,
  type ShapeTrayPuzzleId,
} from '../utils/shapeTrayLogic';
import { playCompleteSound } from '../utils/sounds';
import { useReducedMotion, useThemeColors } from '../utils/theme';
import { useTrackedTimeouts } from '../utils/useTrackedTimeouts';

const MAX_UNDO_STEPS = 20;
const AUTO_ADVANCE_DELAY_MS = 1800;
const SNAP_CONFIRM_MS = 950;
const DRAG_THRESHOLD = 6;
const LEVELS: readonly ShapeTrayLevel[] = ['simple', 'storybook'];
const MODES: readonly ShapeTrayMode[] = ['puzzles', 'freebuild'];
const webDragStyle: ViewStyle | undefined = WEB_DRAG_STYLE;
const supportsNativeDriver = Platform.OS !== 'web';

type BoardWindowRect = ViewportRect;

interface ShelfPieceButtonProps {
  piece: ShapeTrayPiece;
  label: string;
  hint: string;
  selected: boolean;
  hinted: boolean;
  disabled: boolean;
  reducedMotion: boolean;
  onPress: (pieceId: string) => void;
  onDragStart: (pieceId: string) => void;
  onDragMove: (pieceId: string, pageX: number, pageY: number) => void;
  onDragDrop: (pieceId: string, pageX: number, pageY: number) => void;
  onDragCancel: () => void;
}

const ShelfPieceButton: React.FC<ShelfPieceButtonProps> = ({
  piece,
  label,
  hint,
  selected,
  hinted,
  disabled,
  reducedMotion,
  onPress,
  onDragStart,
  onDragMove,
  onDragDrop,
  onDragCancel,
}) => {
  const { colors } = useThemeColors();
  const [position] = useState(() => new Animated.ValueXY());
  const [isDragging, setIsDragging] = useState(false);
  const draggedRef = useRef(false);
  const suppressPressUntilRef = useRef(0);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const propsRef = useRef({
    pieceId: piece.id,
    disabled,
    reducedMotion,
    onPress,
    onDragStart,
    onDragMove,
    onDragDrop,
    onDragCancel,
  });
  propsRef.current = {
    pieceId: piece.id,
    disabled,
    reducedMotion,
    onPress,
    onDragStart,
    onDragMove,
    onDragDrop,
    onDragCancel,
  };

  const panResponder = useMemo(() => {
    const resetPosition = () => {
      setIsDragging(false);
      lastPointRef.current = null;
      if (propsRef.current.reducedMotion) {
        position.setValue({ x: 0, y: 0 });
        return;
      }
      Animated.timing(position, {
        toValue: { x: 0, y: 0 },
        duration: Math.round(Motion.duration / 2),
        easing: CALM_EASING,
        useNativeDriver: supportsNativeDriver,
      }).start();
    };

    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (_, gesture) =>
        !propsRef.current.disabled && gesture.numberActiveTouches <= 1,
      onStartShouldSetPanResponder: (_, gesture) =>
        !propsRef.current.disabled && gesture.numberActiveTouches <= 1,
      onPanResponderGrant: (event, gesture) => {
        draggedRef.current = false;
        const pt = resolveViewportPoint(event, gesture);
        if (pt) lastPointRef.current = pt;
      },
      onPanResponderMove: (event, gesture) => {
        if (!draggedRef.current) {
          if (Math.hypot(gesture.dx, gesture.dy) <= DRAG_THRESHOLD) return;
          draggedRef.current = true;
          setIsDragging(true);
          propsRef.current.onDragStart(propsRef.current.pieceId);
        }
        position.setValue({ x: gesture.dx, y: gesture.dy });
        const pt = resolveViewportPoint(event, gesture);
        if (pt) {
          lastPointRef.current = pt;
          propsRef.current.onDragMove(propsRef.current.pieceId, pt.x, pt.y);
        }
      },
      onPanResponderRelease: (event, gesture) => {
        const wasDragging = draggedRef.current;
        const pt = resolveViewportPoint(event, gesture) ?? lastPointRef.current;
        draggedRef.current = false;
        suppressPressUntilRef.current = Date.now() + 400;
        if (!wasDragging) {
          lastPointRef.current = null;
          if (!propsRef.current.disabled) {
            propsRef.current.onPress(propsRef.current.pieceId);
          }
          return;
        }
        resetPosition();
        if (!propsRef.current.disabled && pt) {
          propsRef.current.onDragDrop(propsRef.current.pieceId, pt.x, pt.y);
        } else {
          propsRef.current.onDragCancel();
        }
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        const wasDragging = draggedRef.current;
        draggedRef.current = false;
        if (wasDragging) {
          resetPosition();
          propsRef.current.onDragCancel();
        } else {
          lastPointRef.current = null;
        }
      },
    });
  }, [position]);

  const borderColor = selected || isDragging ? colors.focus : hinted ? colors.seaInk : colors.line;
  const lipColor = selected || isDragging ? colors.focus : hinted ? colors.seaInk : colors.lip;

  return (
    <View
      {...(!disabled && webGameDragSurface)}
      collapsable={false}
      style={[webDragStyle, isDragging && styles.draggingPieceWrap]}
      {...panResponder.panHandlers}
    >
      <Pressable
        onPress={() => {
          if (Date.now() < suppressPressUntilRef.current) return;
          onPress(piece.id);
        }}
        disabled={disabled}
        accessibilityRole='button'
        accessibilityLabel={label}
        accessibilityHint={hint}
        accessibilityState={{ disabled, selected }}
        testID={`shape-tray-piece-${piece.id}`}
        style={[styles.pieceWrap, webDragStyle]}
      >
        {({ pressed }) => (
          <Animated.View
            pointerEvents='none'
            style={{ transform: [{ translateX: position.x }, { translateY: position.y }] }}
          >
            <View
              style={[
                styles.pieceCard,
                {
                  backgroundColor: hinted && !selected ? colors.sea : colors.surface,
                  borderColor,
                },
                tonalLip(lipColor, pressed && !disabled),
              ]}
            >
              <ShapePreviewSvg
                kind={piece.kind}
                w={piece.w}
                h={piece.h}
                rotation={piece.rotation}
                tint={piece.tint}
                size={52}
              />
            </View>
          </Animated.View>
        )}
      </Pressable>
    </View>
  );
};

export const ShapeTrayScreen: React.FC = () => {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { settings, updateGameSettings } = useSettings();
  const reducedMotion = useReducedMotion();
  const { viewport, onLayout } = useMeasuredGameViewport();
  const { queueTimeout, clearAllTimeouts } = useTrackedTimeouts();
  const shapeTraySettings = getGameSettings(settings, 'shape-tray');
  const { showPressureMetrics } = getGamePresentationPolicy(settings);
  const autoAdvance = settings.autoAdvance !== false;

  const [mode, setMode] = useState<ShapeTrayMode>('puzzles');
  const [level, setLevel] = useState<ShapeTrayLevel>(shapeTraySettings.level);
  const [puzzleId, setPuzzleId] = useState<ShapeTrayPuzzleId>(
    () => getPuzzlesForLevel(shapeTraySettings.level)[0].id,
  );
  const [placedSlots, setPlacedSlots] = useState<Record<string, string>>({});
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [triedSlotIds, setTriedSlotIds] = useState<string[]>([]);
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [recentSnapSlotId, setRecentSnapSlotId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  const [freePieces, setFreePieces] = useState<FreeBuildPiece[]>(() =>
    createStarterFreeBuildPieces(),
  );
  const freePiecesRef = useRef(freePieces);
  freePiecesRef.current = freePieces;
  const [selectedFreePieceId, setSelectedFreePieceId] = useState<string | null>(null);
  const [activeTint, setActiveTint] = useState<PebbleTint>('clay');
  const [freeUndoStack, setFreeUndoStack] = useState<FreeBuildPiece[][]>([]);
  const [confirmClear, setConfirmClear] = useState(false);

  const boardRef = useRef<View | null>(null);
  const boardWindowRectRef = useRef<BoardWindowRect | null>(null);
  const prevSettingLevelRef = useRef<ShapeTrayLevel>(shapeTraySettings.level);

  const {
    guidedRound,
    attempt: attemptGuided,
    showHint: triggerGuidedHint,
    reset: resetGuidedRound,
  } = useGuidedRound({ hintAfter: 2, modelAfter: 3 });

  const puzzlesInLevel = useMemo(() => getPuzzlesForLevel(level), [level]);
  const puzzle = useMemo(
    () => getPuzzleById(puzzleId) ?? puzzlesInLevel[0],
    [puzzleId, puzzlesInLevel],
  );
  const pieces = useMemo(() => createTrayPieces(puzzle), [puzzle]);
  const remainingPieces = useMemo(
    () => getRemainingPieces(pieces, placedSlots),
    [pieces, placedSlots],
  );
  const isComplete = useMemo(() => isPuzzleComplete(puzzle, placedSlots), [placedSlots, puzzle]);

  const traySize = useMemo(() => {
    const isPortrait = viewport.height > viewport.width;
    const raw = calculateGameBoardSize(viewport, {
      horizontalPadding: Space.md * 2 + Space.sm * 2 + 6,
      verticalReserve: isPortrait ? 250 : 268,
      compactMinHeight: isPortrait ? 240 : 196,
      maxHeightRatio: isPortrait ? 0.52 : 0.45,
    });
    const ratio = TRAY_VIEWBOX.width / TRAY_VIEWBOX.height;
    const width = Math.min(raw.width, Math.round(raw.height * ratio));
    const minPortraitHeight = isPortrait ? Math.min(raw.height, Math.round(width * 0.88)) : 0;
    const height = Math.max(Math.round(width / ratio), minPortraitHeight);
    return { width: Math.max(240, width), height: Math.max(166, height) };
  }, [viewport]);

  const shapeLabel = useCallback(
    (kind: ShapeKind) => t(`games.shapeTray.shapes.${kind}` as TranslationKey),
    [t],
  );

  const puzzleName = t(`games.shapeTray.puzzles.${puzzle.id}` as TranslationKey);

  const announce = useCallback((message: string) => {
    setFeedbackMessage(message);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, []);

  const playWoodenClack = useCallback(() => {
    if (settings.soundEnabled && settings.soundVolume > 0) {
      playDominoClack(settings, true);
    }
  }, [settings]);

  const resetPuzzleInteraction = useCallback(() => {
    clearAllTimeouts();
    setPlacedSlots({});
    setSelectedPieceId(null);
    setSelectedSlotId(null);
    setTriedSlotIds([]);
    setHoveredSlotId(null);
    setRecentSnapSlotId(null);
    setFeedbackMessage(null);
    resetGuidedRound();
  }, [clearAllTimeouts, resetGuidedRound]);

  const loadPuzzle = useCallback(
    (nextPuzzleId: ShapeTrayPuzzleId) => {
      setPuzzleId(nextPuzzleId);
      resetPuzzleInteraction();
    },
    [resetPuzzleInteraction],
  );

  useEffect(() => {
    if (shapeTraySettings.level !== prevSettingLevelRef.current) {
      prevSettingLevelRef.current = shapeTraySettings.level;
      setLevel(shapeTraySettings.level);
      const first = getPuzzlesForLevel(shapeTraySettings.level)[0];
      if (first) {
        setPuzzleId(first.id);
        resetPuzzleInteraction();
      }
    }
  }, [resetPuzzleInteraction, shapeTraySettings.level]);

  const handleSelectLevel = useCallback(
    (nextLevel: ShapeTrayLevel) => {
      setLevel(nextLevel);
      void updateGameSettings('shape-tray', { level: nextLevel });
      const first = getPuzzlesForLevel(nextLevel)[0];
      if (first) loadPuzzle(first.id);
    },
    [loadPuzzle, updateGameSettings],
  );

  const handleNextPuzzle = useCallback(() => {
    const next = getNextPuzzle(puzzle.id, level);
    loadPuzzle(next.id);
  }, [level, loadPuzzle, puzzle.id]);

  useEffect(() => {
    if (mode !== 'puzzles' || !isComplete || !autoAdvance) return;
    const timer = setTimeout(handleNextPuzzle, AUTO_ADVANCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoAdvance, handleNextPuzzle, isComplete, mode]);

  const isHintVisible =
    !isComplete && (guidedRound.phase === 'hinted' || guidedRound.phase === 'modelled');
  const hintPair = useMemo(
    () =>
      isHintVisible
        ? findHintPair(puzzle, pieces, placedSlots, selectedPieceId, selectedSlotId)
        : null,
    [isHintVisible, pieces, placedSlots, puzzle, selectedPieceId, selectedSlotId],
  );
  const hintedSlotId = hintPair?.slot.id ?? null;
  const hintedPieceId = hintPair?.piece.id ?? null;

  const tryPlacePiece = useCallback(
    (pieceId: string, slotId: string) => {
      if (isComplete || placedSlots[slotId]) return;
      const piece = remainingPieces.find((candidate) => candidate.id === pieceId);
      const slot = puzzle.slots.find((candidate) => candidate.id === slotId);
      if (!piece || !slot) return;

      if (doesPieceFitSlot(piece, slot)) {
        const nextPlaced = { ...placedSlots, [slot.id]: piece.id };
        const finished = isPuzzleComplete(puzzle, nextPlaced);
        setPlacedSlots(nextPlaced);
        setSelectedPieceId(null);
        setSelectedSlotId(null);
        setTriedSlotIds([]);
        setHoveredSlotId(null);
        setRecentSnapSlotId(slot.id);
        clearAllTimeouts();
        queueTimeout(() => setRecentSnapSlotId(null), SNAP_CONFIRM_MS);

        if (finished) {
          attemptGuided(true);
          if (settings.soundEnabled && settings.soundVolume > 0) {
            void playCompleteSound(settings);
          }
          announce(t('games.shapeTray.feedback.puzzleComplete', { puzzle: puzzleName }));
        } else {
          resetGuidedRound();
          playWoodenClack();
          announce(t('games.shapeTray.feedback.piecePlaced', { shape: shapeLabel(piece.kind) }));
        }
        return;
      }

      const nextGuided = attemptGuided(false);
      setTriedSlotIds((prev) => (prev.includes(slot.id) ? prev : [...prev, slot.id]));
      setHoveredSlotId(null);
      if (nextGuided.phase === 'modelled') {
        announce(t('games.shapeTray.feedback.modelCue', { shape: shapeLabel(piece.kind) }));
      } else if (nextGuided.phase === 'hinted') {
        announce(t('games.shapeTray.feedback.hintCue', { shape: shapeLabel(piece.kind) }));
      } else {
        announce(t('games.shapeTray.feedback.tryAnotherSpace'));
      }
    },
    [
      announce,
      attemptGuided,
      clearAllTimeouts,
      isComplete,
      placedSlots,
      playWoodenClack,
      puzzle,
      puzzleName,
      queueTimeout,
      remainingPieces,
      resetGuidedRound,
      settings,
      shapeLabel,
      t,
    ],
  );

  const handlePressShelfPiece = useCallback(
    (pieceId: string) => {
      if (isComplete) return;
      if (selectedSlotId) {
        tryPlacePiece(pieceId, selectedSlotId);
        return;
      }
      if (
        selectedPieceId === pieceId &&
        guidedRound.phase === 'modelled' &&
        hintPair?.piece.id === pieceId
      ) {
        tryPlacePiece(pieceId, hintPair.slot.id);
        return;
      }
      setTriedSlotIds([]);
      setSelectedPieceId((prev) => (prev === pieceId ? null : pieceId));
      setFeedbackMessage(null);
    },
    [guidedRound.phase, hintPair, isComplete, selectedPieceId, selectedSlotId, tryPlacePiece],
  );

  const handlePressSlot = useCallback(
    (slotId: string) => {
      if (isComplete || placedSlots[slotId]) return;
      if (selectedPieceId) {
        tryPlacePiece(selectedPieceId, slotId);
        return;
      }
      if (hintedSlotId === slotId && hintPair) {
        tryPlacePiece(hintPair.piece.id, slotId);
        return;
      }
      setSelectedSlotId((prev) => (prev === slotId ? null : slotId));
      setFeedbackMessage(null);
    },
    [hintPair, hintedSlotId, isComplete, placedSlots, selectedPieceId, tryPlacePiece],
  );

  const handleShowHint = useCallback(() => {
    if (isComplete) return;
    triggerGuidedHint();
    const pair = findHintPair(puzzle, pieces, placedSlots, selectedPieceId, selectedSlotId);
    if (!pair) return;
    if (!selectedPieceId) {
      setSelectedPieceId(pair.piece.id);
    }
    announce(t('games.shapeTray.feedback.hintCue', { shape: shapeLabel(pair.piece.kind) }));
  }, [
    announce,
    isComplete,
    pieces,
    placedSlots,
    puzzle,
    selectedPieceId,
    selectedSlotId,
    shapeLabel,
    t,
    triggerGuidedHint,
  ]);

  const measureBoardWindowRect = useCallback(() => {
    measureViewportRect(boardRef.current, (rect) => {
      if (rect) {
        boardWindowRectRef.current = rect;
      }
    });
  }, []);

  const resolveDroppedSlot = useCallback(
    (clientX: number, clientY: number, tolerance: number) => {
      const liveWebRect = readWebViewportRect(boardRef.current);
      const rect = liveWebRect ?? boardWindowRectRef.current;
      if (!rect) return null;
      const margin = 16;
      if (
        clientX < rect.x - margin ||
        clientX > rect.x + rect.width + margin ||
        clientY < rect.y - margin ||
        clientY > rect.y + rect.height + margin
      ) {
        return null;
      }
      const trayPt = mapBoardPointToTray(
        { x: clientX - rect.x, y: clientY - rect.y },
        rect.width,
        rect.height,
      );
      return findSlotAtTrayPoint(puzzle, placedSlots, trayPt, tolerance) ?? null;
    },
    [placedSlots, puzzle],
  );

  const handleShelfDragStart = useCallback(
    (pieceId: string) => {
      setSelectedPieceId(pieceId);
      setSelectedSlotId(null);
      measureBoardWindowRect();
    },
    [measureBoardWindowRect],
  );

  const handleShelfDragMove = useCallback(
    (_pieceId: string, pageX: number, pageY: number) => {
      const hovered = resolveDroppedSlot(pageX, pageY, 22);
      setHoveredSlotId(hovered?.id ?? null);
    },
    [resolveDroppedSlot],
  );

  const handleShelfDragDrop = useCallback(
    (pieceId: string, pageX: number, pageY: number) => {
      const slot = resolveDroppedSlot(pageX, pageY, 26);
      setHoveredSlotId(null);
      if (slot) {
        tryPlacePiece(pieceId, slot.id);
      }
    },
    [resolveDroppedSlot, tryPlacePiece],
  );

  const handleShelfDragCancel = useCallback(() => {
    setHoveredSlotId(null);
  }, []);

  // Free build handlers
  const commitFreePieces = useCallback((next: FreeBuildPiece[]) => {
    const previous = freePiecesRef.current;
    freePiecesRef.current = next;
    setFreeUndoStack((prev) => [...prev.slice(-(MAX_UNDO_STEPS - 1)), previous]);
    setFreePieces(next);
  }, []);

  const handleSelectFreePiece = useCallback((pieceId: string | null) => {
    setSelectedFreePieceId(pieceId);
    if (!pieceId) return;
    const found = freePiecesRef.current.find((piece) => piece.id === pieceId);
    if (found) {
      setActiveTint(found.tint);
      const reordered = bringFreeBuildPieceToFront(freePiecesRef.current, pieceId);
      freePiecesRef.current = reordered;
      setFreePieces(reordered);
    }
  }, []);

  const handleAddFreePiece = useCallback(
    (kind: ShapeKind) => {
      const current = freePiecesRef.current;
      if (current.length >= MAX_FREE_BUILD_PIECES) return;
      const nextPiece = createFreeBuildPiece(kind, activeTint, current);
      commitFreePieces([...current, nextPiece]);
      setSelectedFreePieceId(nextPiece.id);
      playWoodenClack();
    },
    [activeTint, commitFreePieces, playWoodenClack],
  );

  const handleMoveFreePiece = useCallback(
    (pieceId: string, x: number, y: number) => {
      commitFreePieces(moveFreeBuildPiece(freePiecesRef.current, pieceId, x, y));
      playWoodenClack();
    },
    [commitFreePieces, playWoodenClack],
  );

  const handleNudgeFreePiece = useCallback(
    (dx: number, dy: number) => {
      if (!selectedFreePieceId) return;
      commitFreePieces(nudgeFreeBuildPiece(freePiecesRef.current, selectedFreePieceId, dx, dy));
      playWoodenClack();
    },
    [commitFreePieces, playWoodenClack, selectedFreePieceId],
  );

  const handleRotateFreePiece = useCallback(() => {
    if (!selectedFreePieceId) return;
    commitFreePieces(
      rotateFreeBuildPiece(freePiecesRef.current, selectedFreePieceId, FREE_BUILD_ROTATE_STEP),
    );
    playWoodenClack();
  }, [commitFreePieces, playWoodenClack, selectedFreePieceId]);

  const handleRemoveFreePiece = useCallback(() => {
    if (!selectedFreePieceId) return;
    commitFreePieces(removeFreeBuildPiece(freePiecesRef.current, selectedFreePieceId));
    setSelectedFreePieceId(null);
    playWoodenClack();
  }, [commitFreePieces, playWoodenClack, selectedFreePieceId]);

  const handlePickFreeTint = useCallback(
    (tint: PebbleTint) => {
      setActiveTint(tint);
      if (!selectedFreePieceId) return;
      commitFreePieces(recolorFreeBuildPiece(freePiecesRef.current, selectedFreePieceId, tint));
    },
    [commitFreePieces, selectedFreePieceId],
  );

  const handleUndoFree = useCallback(() => {
    setFreeUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      freePiecesRef.current = previous;
      setFreePieces(previous);
      setSelectedFreePieceId((cur) =>
        cur && previous.some((piece) => piece.id === cur) ? cur : null,
      );
      return prev.slice(0, -1);
    });
  }, []);

  const handleClearFree = useCallback(() => {
    if (freePiecesRef.current.length === 0) return;
    commitFreePieces([]);
    setSelectedFreePieceId(null);
    playWoodenClack();
  }, [commitFreePieces, playWoodenClack]);

  const selectedPiece = selectedPieceId
    ? remainingPieces.find((piece) => piece.id === selectedPieceId)
    : undefined;
  const prompt =
    mode === 'freebuild'
      ? t('games.shapeTray.prompts.freeBuild')
      : isComplete
        ? t('games.shapeTray.feedback.puzzleComplete', { puzzle: puzzleName })
        : selectedPiece
          ? t('games.shapeTray.prompts.placeSelected', { shape: shapeLabel(selectedPiece.kind) })
          : selectedSlotId
            ? t('games.shapeTray.prompts.choosePieceForSlot')
            : t('games.shapeTray.prompts.choosePiece');

  const puzzleIndex = Math.max(
    0,
    puzzlesInLevel.findIndex((candidate) => candidate.id === puzzle.id),
  );
  const puzzleHeaderLine = showPressureMetrics
    ? t('games.shapeTray.puzzleProgress', {
        puzzle: puzzleName,
        current: puzzleIndex + 1,
        total: puzzlesInLevel.length,
      })
    : puzzleName;
  const freeTrayFull = freePieces.length >= MAX_FREE_BUILD_PIECES;
  const hasPlacedAny = Object.keys(placedSlots).length > 0;
  const sheetStyle = { backgroundColor: colors.surface, borderColor: colors.line };

  return (
    <GameShell
      onLayout={onLayout}
      testID='shape-tray-screen'
      title={t('games.shapeTray.title')}
      prompt={prompt}
      onHome={() => navigation.goBack()}
      onMoreClose={() => setConfirmClear(false)}
      stageStyle={styles.stage}
      actions={
        mode === 'puzzles' ? (
          <View style={styles.row} testID='shape-tray-actions'>
            {isComplete ? (
              <AppButton
                size='md'
                variant='primary'
                icon='next'
                label={t('games.shapeTray.actions.nextPuzzle')}
                accessibilityHint={t('games.shapeTray.actions.nextPuzzleHint')}
                onPress={handleNextPuzzle}
                testID='shape-tray-next-puzzle'
              />
            ) : (
              <AppButton
                size='sm'
                variant='secondary'
                icon='eye'
                label={t('games.shapeTray.actions.hint')}
                accessibilityHint={t('games.shapeTray.actions.hintHint')}
                onPress={handleShowHint}
                testID='shape-tray-hint'
              />
            )}
          </View>
        ) : (
          <View style={styles.row} testID='shape-tray-actions'>
            <AppButton
              size='sm'
              variant='ghost'
              icon='undo'
              label={t('games.shapeTray.actions.undo')}
              accessibilityHint={t('games.shapeTray.actions.undoHint')}
              disabled={freeUndoStack.length === 0}
              onPress={handleUndoFree}
              testID='shape-tray-undo'
            />
          </View>
        )
      }
      more={(close) =>
        mode === 'freebuild' ? (
          confirmClear ? (
            <>
              <Text accessibilityRole='header' style={[TypeStyle.title, { color: colors.text }]}>
                {t('games.shapeTray.actions.clearTitle')}
              </Text>
              <Text style={[TypeStyle.body, { color: colors.text }]}>
                {t('games.shapeTray.actions.clearConfirmMessage')}
              </Text>
              <AppButton
                icon='back'
                label={t('common.cancel')}
                variant='ghost'
                onPress={() => setConfirmClear(false)}
                testID='shape-tray-clear-cancel'
              />
              <AppButton
                icon='bin'
                label={t('games.shapeTray.actions.clearConfirm')}
                variant='danger'
                onPress={() => {
                  handleClearFree();
                  setConfirmClear(false);
                  close();
                }}
                testID='shape-tray-clear-accept'
              />
            </>
          ) : (
            <AppButton
              icon='bin'
              variant='danger'
              label={t('games.shapeTray.actions.clear')}
              disabled={freePieces.length === 0}
              onPress={() => setConfirmClear(true)}
              testID='shape-tray-clear'
            />
          )
        ) : (
          <>
            <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
              {t('games.shapeTray.levels.title')}
            </Text>
            <SegmentedControl<ShapeTrayLevel>
              value={level}
              onValueChange={(next) => {
                handleSelectLevel(next);
                close();
              }}
              options={LEVELS.map((value) => ({
                value,
                label: t(`games.shapeTray.levels.${value}` as TranslationKey),
                testID: `shape-tray-level-${value}`,
              }))}
            />
            <Text accessibilityRole='header' style={[TypeStyle.label, { color: colors.textLight }]}>
              {t('games.shapeTray.actions.choosePuzzle')}
            </Text>
            {puzzlesInLevel.map((item) => (
              <AppButton
                key={item.id}
                icon={item.id === puzzle.id ? 'check' : 'cards'}
                variant={item.id === puzzle.id ? 'secondary' : 'ghost'}
                label={t(`games.shapeTray.puzzles.${item.id}` as TranslationKey)}
                onPress={() => {
                  loadPuzzle(item.id);
                  close();
                }}
                testID={`shape-tray-choose-puzzle-${item.id}`}
              />
            ))}
            <AppButton
              icon='repeat'
              variant='ghost'
              label={t('games.shapeTray.actions.replayPuzzle')}
              accessibilityHint={t('games.shapeTray.actions.replayPuzzleHint')}
              disabled={!hasPlacedAny}
              onPress={() => {
                resetPuzzleInteraction();
                close();
              }}
              testID='shape-tray-replay-puzzle'
            />
          </>
        )
      }
    >
      <View style={styles.modeRow}>
        <SegmentedControl<ShapeTrayMode>
          value={mode}
          onValueChange={(next) => {
            setMode(next);
            setConfirmClear(false);
          }}
          options={MODES.map((value) => ({
            value,
            label: t(`games.shapeTray.modes.${value}` as TranslationKey),
            testID: `shape-tray-mode-${value}`,
          }))}
        />
      </View>

      {mode === 'puzzles' ? (
        <Text
          style={[TypeStyle.label, styles.puzzleTitle, { color: colors.textLight }]}
          testID='shape-tray-puzzle-title'
        >
          {puzzleHeaderLine}
        </Text>
      ) : null}

      <ShapeTrayBoard
        width={traySize.width}
        height={traySize.height}
        mode={mode}
        boardRef={boardRef}
        puzzle={puzzle}
        pieces={pieces}
        placedSlots={placedSlots}
        selectedSlotId={selectedSlotId}
        hintedSlotId={hintedSlotId}
        hintModelled={guidedRound.phase === 'modelled'}
        triedSlotIds={triedSlotIds}
        hoveredSlotId={hoveredSlotId}
        recentSnapSlotId={recentSnapSlotId}
        onPressSlot={handlePressSlot}
        freeBuildPieces={freePieces}
        selectedFreePieceId={selectedFreePieceId}
        onSelectFreePiece={handleSelectFreePiece}
        onMoveFreePiece={handleMoveFreePiece}
        accessibilityLabel={t(
          mode === 'puzzles'
            ? 'games.shapeTray.boardAccessibility'
            : 'games.shapeTray.freeBuildBoardAccessibility',
        )}
      />

      {mode === 'puzzles' ? (
        isComplete ? (
          autoAdvance ? (
            <View
              style={[
                styles.completionBanner,
                { backgroundColor: colors.moss, borderColor: colors.mossInk },
              ]}
              testID='shape-tray-completion-banner'
            >
              <ControlIcon name='check' color={colors.mossInk} size={22} strokeWidth={2.5} />
              <Text
                style={[TypeStyle.label, { color: colors.mossInk }]}
                accessibilityLiveRegion='polite'
              >
                {t('games.shapeTray.feedback.puzzleComplete', { puzzle: puzzleName })}
              </Text>
            </View>
          ) : (
            <GameCompletion
              message={t('games.shapeTray.feedback.puzzleComplete', { puzzle: puzzleName })}
              onReplay={resetPuzzleInteraction}
              onHome={() => navigation.goBack()}
              testID='shape-tray-completion'
            />
          )
        ) : (
          <View
            style={styles.shelfSection}
            accessibilityLabel={t('games.shapeTray.shelfTitle')}
            testID='shape-tray-piece-shelf'
          >
            {feedbackMessage ? (
              <Text
                style={[TypeStyle.helper, styles.feedbackText, { color: colors.textLight }]}
                accessibilityLiveRegion='polite'
                testID='shape-tray-feedback'
              >
                {feedbackMessage}
              </Text>
            ) : null}
            <View style={styles.pieceRow}>
              {remainingPieces.map((piece) => {
                const name = shapeLabel(piece.kind);
                return (
                  <ShelfPieceButton
                    key={piece.id}
                    piece={piece}
                    label={t('games.shapeTray.pieceAccessibilityLabel', { shape: name })}
                    hint={t('games.shapeTray.pieceAccessibilityHint')}
                    selected={selectedPieceId === piece.id}
                    hinted={hintedPieceId === piece.id}
                    disabled={isComplete}
                    reducedMotion={reducedMotion}
                    onPress={handlePressShelfPiece}
                    onDragStart={handleShelfDragStart}
                    onDragMove={handleShelfDragMove}
                    onDragDrop={handleShelfDragDrop}
                    onDragCancel={handleShelfDragCancel}
                  />
                );
              })}
            </View>
          </View>
        )
      ) : (
        <View style={styles.freeToolbar} testID='shape-tray-freebuild-toolbar'>
          {selectedFreePieceId ? (
            <View style={styles.row} testID='shape-tray-selected-controls'>
              <Pressable
                onPress={() => handleNudgeFreePiece(-FREE_BUILD_NUDGE_STEP, 0)}
                accessibilityRole='button'
                accessibilityLabel={t('games.shapeTray.actions.nudgeLeft')}
                testID='shape-tray-nudge-left'
                style={({ pressed }) => [
                  styles.iconControl,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <ControlIcon name='back' size={20} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => handleNudgeFreePiece(0, -FREE_BUILD_NUDGE_STEP)}
                accessibilityRole='button'
                accessibilityLabel={t('games.shapeTray.actions.nudgeUp')}
                testID='shape-tray-nudge-up'
                style={({ pressed }) => [
                  styles.iconControl,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <View style={styles.rotateUp}>
                  <ControlIcon name='back' size={20} color={colors.text} />
                </View>
              </Pressable>
              <Pressable
                onPress={() => handleNudgeFreePiece(0, FREE_BUILD_NUDGE_STEP)}
                accessibilityRole='button'
                accessibilityLabel={t('games.shapeTray.actions.nudgeDown')}
                testID='shape-tray-nudge-down'
                style={({ pressed }) => [
                  styles.iconControl,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <View style={styles.rotateDown}>
                  <ControlIcon name='back' size={20} color={colors.text} />
                </View>
              </Pressable>
              <Pressable
                onPress={() => handleNudgeFreePiece(FREE_BUILD_NUDGE_STEP, 0)}
                accessibilityRole='button'
                accessibilityLabel={t('games.shapeTray.actions.nudgeRight')}
                testID='shape-tray-nudge-right'
                style={({ pressed }) => [
                  styles.iconControl,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <View style={styles.rotateRight}>
                  <ControlIcon name='back' size={20} color={colors.text} />
                </View>
              </Pressable>
              <Pressable
                onPress={handleRotateFreePiece}
                accessibilityRole='button'
                accessibilityLabel={t('games.shapeTray.actions.rotate')}
                accessibilityHint={t('games.shapeTray.actions.rotateHint')}
                testID='shape-tray-rotate'
                style={({ pressed }) => [
                  styles.pillControl,
                  sheetStyle,
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <ControlIcon name='repeat' size={18} color={colors.text} />
                <Text style={[TypeStyle.buttonSm, { color: colors.text }]}>
                  {t('games.shapeTray.actions.rotate')}
                </Text>
              </Pressable>
              <Pressable
                onPress={handleRemoveFreePiece}
                accessibilityRole='button'
                accessibilityLabel={t('games.shapeTray.actions.remove')}
                accessibilityHint={t('games.shapeTray.actions.removeHint')}
                testID='shape-tray-remove'
                style={({ pressed }) => [
                  styles.pillControl,
                  { backgroundColor: colors.clay, borderColor: colors.clayInk },
                  tonalLip(colors.lip, pressed),
                ]}
              >
                <ControlIcon name='eraser' size={18} color={colors.clayInk} />
                <Text style={[TypeStyle.buttonSm, { color: colors.clayInk }]}>
                  {t('games.shapeTray.actions.remove')}
                </Text>
              </Pressable>
            </View>
          ) : (
            <Text style={[TypeStyle.helper, styles.feedbackText, { color: colors.textLight }]}>
              {t('games.shapeTray.selectBlockHelper')}
            </Text>
          )}

          {/* Botanical wood tint swatches */}
          <View
            style={[styles.row, styles.swatchStrip, { backgroundColor: colors.background }]}
            accessibilityRole='radiogroup'
            accessibilityLabel={t('games.shapeTray.pieceColors.label')}
          >
            {PEBBLE_TINTS.map((tint) => {
              const selected = activeTint === tint;
              const ink = colors[tintInkKey(tint)];
              return (
                <Pressable
                  key={tint}
                  onPress={() => handlePickFreeTint(tint)}
                  accessibilityRole='radio'
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={t(`games.shapeTray.pieceColors.${tint}` as TranslationKey)}
                  testID={`shape-tray-tint-${tint}`}
                  style={[styles.swatchButton, selected && { borderColor: colors.text }]}
                >
                  <View
                    accessible={false}
                    style={[styles.swatchFace, { backgroundColor: colors[tint], borderColor: ink }]}
                  >
                    {selected ? (
                      <ControlIcon name='check' size={16} color={ink} strokeWidth={2.4} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Chunky wooden shape palette */}
          <View
            style={styles.row}
            accessibilityLabel={t('games.shapeTray.addShapeTitle')}
            testID='shape-tray-add-palette'
          >
            {SHAPE_KINDS.map((kind) => {
              const size = getFreeBuildDefaultSize(kind);
              const name = shapeLabel(kind);
              return (
                <Pressable
                  key={kind}
                  onPress={() => handleAddFreePiece(kind)}
                  disabled={freeTrayFull}
                  accessibilityRole='button'
                  accessibilityLabel={t('games.shapeTray.addShapeAccessibilityLabel', {
                    shape: name,
                  })}
                  accessibilityHint={t('games.shapeTray.addShapeAccessibilityHint')}
                  accessibilityState={{ disabled: freeTrayFull }}
                  testID={`shape-tray-add-${kind}`}
                  style={({ pressed }) => [
                    styles.addShapeButton,
                    sheetStyle,
                    tonalLip(colors.lip, pressed && !freeTrayFull),
                    freeTrayFull && { backgroundColor: colors.sunken, opacity: 0.55 },
                  ]}
                >
                  <ShapePreviewSvg kind={kind} w={size.w} h={size.h} tint={activeTint} size={40} />
                </Pressable>
              );
            })}
          </View>

          {freeTrayFull ? (
            <Text style={[TypeStyle.helper, styles.feedbackText, { color: colors.textLight }]}>
              {t('games.shapeTray.trayFull')}
            </Text>
          ) : null}
        </View>
      )}
    </GameShell>
  );
};

const styles = StyleSheet.create({
  stage: {
    gap: Space.md,
    padding: Space.sm,
    paddingVertical: Space.md,
  },
  modeRow: {
    width: '100%',
    maxWidth: 340,
  },
  puzzleTitle: {
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.sm,
  },
  shelfSection: {
    width: '100%',
    alignItems: 'center',
    gap: Space.sm,
    paddingTop: Space.sm,
    zIndex: 20,
  },
  draggingPieceWrap: {
    zIndex: 40,
  },
  pieceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Space.md,
    width: '100%',
  },
  pieceWrap: {
    minWidth: HitTarget.comfortable,
    minHeight: HitTarget.comfortable,
  },
  pieceCard: {
    width: 68,
    height: 68,
    borderRadius: Radius.card,
    borderWidth: 2,
    borderBottomWidth: Lip.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Space.sm,
    paddingHorizontal: Space.lg,
    paddingVertical: Space.md,
    borderRadius: Radius.card,
    borderWidth: 2,
    marginTop: Space.xs,
  },
  feedbackText: {
    textAlign: 'center',
  },
  freeToolbar: {
    width: '100%',
    gap: Space.sm,
    alignItems: 'center',
    paddingTop: Space.xs,
  },
  iconControl: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.xs,
    minHeight: HitTarget.min,
    paddingHorizontal: Space.md,
    paddingVertical: Space.xs,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
  },
  rotateUp: { transform: [{ rotate: '90deg' }] },
  rotateRight: { transform: [{ rotate: '180deg' }] },
  rotateDown: { transform: [{ rotate: '-90deg' }] },
  swatchStrip: {
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
    borderRadius: Radius.card,
    gap: Space.xs,
  },
  swatchButton: {
    width: HitTarget.min,
    height: HitTarget.min,
    borderRadius: Radius.full,
    borderWidth: 2.5,
    borderColor: 'transparent',
    padding: 3,
  },
  swatchFace: {
    flex: 1,
    borderRadius: Radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addShapeButton: {
    width: HitTarget.comfortable,
    height: HitTarget.comfortable,
    borderRadius: Radius.control,
    borderWidth: 1.5,
    borderBottomWidth: Lip.width,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
