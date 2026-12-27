import type { PebbleTint } from '../types';

export const POT_COUNT = 3;

export const PLANT_STAGES = ['empty', 'seeded', 'sprout', 'budding', 'bloomed'] as const;
export type PlantStage = (typeof PLANT_STAGES)[number];

export const PLANT_VARIETIES = ['daisy', 'wildflower', 'berry', 'clover'] as const;
export type PlantVariety = (typeof PLANT_VARIETIES)[number];

export type PotTint = PebbleTint;
export const POT_TINTS: readonly PotTint[] = ['clay', 'honey', 'sea', 'moss', 'rose', 'dusk'];

export const GARDEN_VISITORS = ['bee', 'butterfly', 'snail'] as const;
export type GardenVisitor = (typeof GARDEN_VISITORS)[number];

export type GardenTool = 'plant' | 'water' | 'sun';
export type GardenEffectKind = 'soil' | 'water' | 'sun' | 'bloom';

export interface GardenPot {
  readonly id: string;
  readonly index: number;
  readonly tint: PotTint;
  readonly stage: PlantStage;
  readonly variety: PlantVariety;
  readonly careCount: number;
}

export interface LittleGardenState {
  readonly pots: readonly GardenPot[];
  readonly selectedPotId: string;
  readonly visitor: GardenVisitor | null;
  readonly visitorPotId: string | null;
}

export interface GardenActionResult {
  readonly state: LittleGardenState;
  readonly effect: GardenEffectKind;
  readonly targetPotId: string;
  readonly stageChanged: boolean;
  readonly bloomedNow: boolean;
  readonly needsSeed: boolean;
  readonly refreshedBloom: boolean;
}

export const getStageIndex = (stage: PlantStage): number => PLANT_STAGES.indexOf(stage);

export const getNextStage = (stage: PlantStage): PlantStage => {
  const index = PLANT_STAGES.indexOf(stage);
  if (index < 0 || index >= PLANT_STAGES.length - 1) return 'bloomed';
  return PLANT_STAGES[index + 1];
};

export const getNextVariety = (variety: PlantVariety): PlantVariety => {
  const index = PLANT_VARIETIES.indexOf(variety);
  return PLANT_VARIETIES[(index + 1) % PLANT_VARIETIES.length];
};

export const getNextVisitor = (visitor: GardenVisitor | null): GardenVisitor => {
  if (!visitor) return GARDEN_VISITORS[0];
  const index = GARDEN_VISITORS.indexOf(visitor);
  return GARDEN_VISITORS[(index + 1) % GARDEN_VISITORS.length];
};

/**
 * Resolve a transparent Soft Matte Gouache picture from `src/assets/game-pictures/index.ts`.
 * Every stage and variety shifts silhouette and size cleanly so growth is readable in Stone mode.
 */
export const getPlantPictureName = (stage: PlantStage, variety: PlantVariety): string | null => {
  switch (stage) {
    case 'empty':
    case 'seeded':
      return null;
    case 'sprout':
      return 'seedling';
    case 'budding':
      return variety === 'wildflower' ? 'clover' : 'leaf';
    case 'bloomed':
      switch (variety) {
        case 'daisy':
          return 'daisy';
        case 'wildflower':
          return 'flower';
        case 'berry':
          return 'strawberry';
        case 'clover':
          return 'clover';
      }
  }
};

/**
 * Gentle visual nudge for the cozy Plant -> Water -> Sun rhythm.
 * Both Water and Sun always nurture any planted pot so a child can never get stuck.
 */
export const getRecommendedTool = (stage: PlantStage): GardenTool | null => {
  switch (stage) {
    case 'empty':
      return 'plant';
    case 'seeded':
    case 'sprout':
      return 'water';
    case 'budding':
      return 'sun';
    case 'bloomed':
      return null;
  }
};

/** Welcoming starter windowsill so the shelf already feels alive on first open. */
export const createStarterWindowsill = (): LittleGardenState => ({
  pots: [
    { id: 'pot-1', index: 0, tint: 'clay', stage: 'sprout', variety: 'daisy', careCount: 0 },
    { id: 'pot-2', index: 1, tint: 'sea', stage: 'budding', variety: 'berry', careCount: 0 },
    { id: 'pot-3', index: 2, tint: 'honey', stage: 'bloomed', variety: 'wildflower', careCount: 0 },
  ],
  selectedPotId: 'pot-1',
  visitor: 'butterfly',
  visitorPotId: 'pot-3',
});

/** Three calm empty pots ready for planting from soil and seeds. */
export const createEmptyWindowsill = (): LittleGardenState => ({
  pots: [
    { id: 'pot-1', index: 0, tint: 'clay', stage: 'empty', variety: 'daisy', careCount: 0 },
    { id: 'pot-2', index: 1, tint: 'sea', stage: 'empty', variety: 'wildflower', careCount: 0 },
    { id: 'pot-3', index: 2, tint: 'honey', stage: 'empty', variety: 'berry', careCount: 0 },
  ],
  selectedPotId: 'pot-1',
  visitor: null,
  visitorPotId: null,
});

const findTargetPot = (state: LittleGardenState, potId?: string): GardenPot => {
  const id = potId ?? state.selectedPotId;
  return state.pots.find((pot) => pot.id === id) ?? state.pots[0];
};

const reconcileVisitorAfterChange = (
  pots: readonly GardenPot[],
  visitor: GardenVisitor | null,
  visitorPotId: string | null,
): { visitor: GardenVisitor | null; visitorPotId: string | null } => {
  const currentHost = visitorPotId
    ? pots.find((pot) => pot.id === visitorPotId && pot.stage === 'bloomed')
    : undefined;
  if (visitor && currentHost) {
    return { visitor, visitorPotId: currentHost.id };
  }

  const firstBloomed = pots.find((pot) => pot.stage === 'bloomed');
  if (!firstBloomed) {
    return { visitor: null, visitorPotId: null };
  }

  return {
    visitor: visitor ?? GARDEN_VISITORS[firstBloomed.index % GARDEN_VISITORS.length],
    visitorPotId: firstBloomed.id,
  };
};

export const getSelectedPot = (state: LittleGardenState): GardenPot =>
  findTargetPot(state, state.selectedPotId);

export const selectPot = (state: LittleGardenState, potId: string): LittleGardenState => {
  if (!state.pots.some((pot) => pot.id === potId)) return state;
  if (state.selectedPotId === potId) return state;
  return { ...state, selectedPotId: potId };
};

export const setPotTint = (
  state: LittleGardenState,
  tint: PotTint,
  potId?: string,
): LittleGardenState => {
  const target = findTargetPot(state, potId);
  if (target.tint === tint) return state;
  return {
    ...state,
    pots: state.pots.map((pot) => (pot.id === target.id ? { ...pot, tint } : pot)),
  };
};

/**
 * Fill an empty pot with soft soil and a seed, or tuck a fresh variety into an already planted pot.
 */
export const plantInPot = (state: LittleGardenState, potId?: string): GardenActionResult => {
  const target = findTargetPot(state, potId);
  const nextVariety = target.stage === 'empty' ? target.variety : getNextVariety(target.variety);
  const nextPots = state.pots.map((pot) =>
    pot.id === target.id
      ? { ...pot, stage: 'seeded' as const, variety: nextVariety, careCount: 0 }
      : pot,
  );
  const nextVisitor = reconcileVisitorAfterChange(nextPots, state.visitor, state.visitorPotId);

  return {
    state: {
      ...state,
      pots: nextPots,
      selectedPotId: target.id,
      ...nextVisitor,
    },
    effect: 'soil',
    targetPotId: target.id,
    stageChanged: true,
    bloomedNow: false,
    needsSeed: false,
    refreshedBloom: false,
  };
};

const nurturePot = (
  state: LittleGardenState,
  baseEffect: 'water' | 'sun',
  potId?: string,
): GardenActionResult => {
  const target = findTargetPot(state, potId);

  if (target.stage === 'empty') {
    return {
      state: { ...state, selectedPotId: target.id },
      effect: baseEffect,
      targetPotId: target.id,
      stageChanged: false,
      bloomedNow: false,
      needsSeed: true,
      refreshedBloom: false,
    };
  }

  if (target.stage === 'bloomed') {
    const nextPots = state.pots.map((pot) =>
      pot.id === target.id ? { ...pot, careCount: pot.careCount + 1 } : pot,
    );
    const nextVisitor = reconcileVisitorAfterChange(nextPots, state.visitor, state.visitorPotId);

    return {
      state: {
        ...state,
        pots: nextPots,
        selectedPotId: target.id,
        ...nextVisitor,
      },
      effect: baseEffect,
      targetPotId: target.id,
      stageChanged: false,
      bloomedNow: false,
      needsSeed: false,
      refreshedBloom: true,
    };
  }

  const nextStage = getNextStage(target.stage);
  const bloomedNow = nextStage === 'bloomed';
  const nextPots = state.pots.map((pot) =>
    pot.id === target.id ? { ...pot, stage: nextStage } : pot,
  );
  const nextVisitor = bloomedNow
    ? {
        visitor: state.visitor
          ? getNextVisitor(state.visitor)
          : GARDEN_VISITORS[target.index % GARDEN_VISITORS.length],
        visitorPotId: target.id,
      }
    : reconcileVisitorAfterChange(nextPots, state.visitor, state.visitorPotId);

  return {
    state: {
      ...state,
      pots: nextPots,
      selectedPotId: target.id,
      ...nextVisitor,
    },
    effect: bloomedNow ? 'bloom' : baseEffect,
    targetPotId: target.id,
    stageChanged: true,
    bloomedNow,
    needsSeed: false,
    refreshedBloom: false,
  };
};

export const waterPot = (state: LittleGardenState, potId?: string): GardenActionResult =>
  nurturePot(state, 'water', potId);

export const sunPot = (state: LittleGardenState, potId?: string): GardenActionResult =>
  nurturePot(state, 'sun', potId);

export const applyGardenTool = (
  state: LittleGardenState,
  tool: GardenTool,
  potId?: string,
): GardenActionResult => {
  switch (tool) {
    case 'plant':
      return plantInPot(state, potId);
    case 'water':
      return waterPot(state, potId);
    case 'sun':
      return sunPot(state, potId);
  }
};

export const cycleGardenVisitor = (state: LittleGardenState): LittleGardenState => {
  const bloomedPots = state.pots.filter((pot) => pot.stage === 'bloomed');
  if (bloomedPots.length === 0) return state;

  const hostPot =
    bloomedPots.find((pot) => pot.id === state.visitorPotId) ??
    bloomedPots.find((pot) => pot.id === state.selectedPotId) ??
    bloomedPots[0];

  return {
    ...state,
    visitor: getNextVisitor(state.visitor),
    visitorPotId: hostPot.id,
  };
};

export const countBloomedPots = (state: LittleGardenState): number =>
  state.pots.filter((pot) => pot.stage === 'bloomed').length;
