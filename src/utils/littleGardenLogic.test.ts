import { gamePictures } from '../assets/game-pictures';
import {
  applyGardenTool,
  countBloomedPots,
  createEmptyWindowsill,
  createStarterWindowsill,
  cycleGardenVisitor,
  GARDEN_VISITORS,
  getNextStage,
  getNextVariety,
  getNextVisitor,
  getPlantPictureName,
  getRecommendedTool,
  getSelectedPot,
  getStageIndex,
  PLANT_STAGES,
  PLANT_VARIETIES,
  plantInPot,
  POT_COUNT,
  POT_TINTS,
  selectPot,
  setPotTint,
  sunPot,
  waterPot,
} from './littleGardenLogic';

describe('littleGardenLogic', () => {
  it('starts with a welcoming starter windowsill and a calm visitor', () => {
    const starter = createStarterWindowsill();

    expect(starter.pots).toHaveLength(POT_COUNT);
    expect(starter.pots.map((pot) => pot.stage)).toEqual(['sprout', 'budding', 'bloomed']);
    expect(starter.selectedPotId).toBe('pot-1');
    expect(starter.visitor).toBe('butterfly');
    expect(starter.visitorPotId).toBe('pot-3');
    expect(countBloomedPots(starter)).toBe(1);
  });

  it('creates an empty windowsill ready to plant from seeds with no visitor yet', () => {
    const empty = createEmptyWindowsill();

    expect(empty.pots).toHaveLength(POT_COUNT);
    expect(empty.pots.every((pot) => pot.stage === 'empty')).toBe(true);
    expect(empty.visitor).toBeNull();
    expect(empty.visitorPotId).toBeNull();
    expect(countBloomedPots(empty)).toBe(0);
  });

  it('grows a pot from empty to bloomed via Plant, Water, and Sun without wilting', () => {
    const empty = createEmptyWindowsill();

    const planted = plantInPot(empty, 'pot-1');
    expect(planted.stageChanged).toBe(true);
    expect(planted.effect).toBe('soil');
    expect(getSelectedPot(planted.state).stage).toBe('seeded');
    expect(getSelectedPot(planted.state).variety).toBe('daisy');

    const sprouted = waterPot(planted.state);
    expect(sprouted.stageChanged).toBe(true);
    expect(sprouted.effect).toBe('water');
    expect(getSelectedPot(sprouted.state).stage).toBe('sprout');

    const budding = waterPot(sprouted.state);
    expect(budding.stageChanged).toBe(true);
    expect(budding.effect).toBe('water');
    expect(getSelectedPot(budding.state).stage).toBe('budding');

    const bloomed = sunPot(budding.state);
    expect(bloomed.stageChanged).toBe(true);
    expect(bloomed.bloomedNow).toBe(true);
    expect(bloomed.effect).toBe('bloom');
    expect(getSelectedPot(bloomed.state).stage).toBe('bloomed');
    expect(bloomed.state.visitor).not.toBeNull();
    expect(bloomed.state.visitorPotId).toBe('pot-1');

    // Blooming pots never wilt; extra care gives a happy refresh instead
    const refreshedWater = waterPot(bloomed.state);
    expect(refreshedWater.refreshedBloom).toBe(true);
    expect(refreshedWater.stageChanged).toBe(false);
    expect(getSelectedPot(refreshedWater.state).stage).toBe('bloomed');
    expect(getSelectedPot(refreshedWater.state).careCount).toBe(1);

    const refreshedSun = sunPot(refreshedWater.state);
    expect(refreshedSun.refreshedBloom).toBe(true);
    expect(getSelectedPot(refreshedSun.state).stage).toBe('bloomed');
    expect(getSelectedPot(refreshedSun.state).careCount).toBe(2);
  });

  it('nurtures planted pots with either Water or Sun and guides empty pots gently', () => {
    const empty = createEmptyWindowsill();

    const waterEmpty = waterPot(empty, 'pot-2');
    expect(waterEmpty.needsSeed).toBe(true);
    expect(waterEmpty.stageChanged).toBe(false);
    expect(getSelectedPot(waterEmpty.state).stage).toBe('empty');

    const sunEmpty = sunPot(empty, 'pot-2');
    expect(sunEmpty.needsSeed).toBe(true);
    expect(sunEmpty.stageChanged).toBe(false);

    const seeded = applyGardenTool(empty, 'plant', 'pot-2').state;
    const sunSprout = applyGardenTool(seeded, 'sun', 'pot-2');
    expect(getSelectedPot(sunSprout.state).stage).toBe('sprout');

    const sunBud = applyGardenTool(sunSprout.state, 'sun', 'pot-2');
    expect(getSelectedPot(sunBud.state).stage).toBe('budding');

    const waterBloom = applyGardenTool(sunBud.state, 'water', 'pot-2');
    expect(waterBloom.bloomedNow).toBe(true);
    expect(getSelectedPot(waterBloom.state).stage).toBe('bloomed');
  });

  it('cycles varieties when replanting and updates visitor when the last bloom resets', () => {
    const starter = createStarterWindowsill();
    const pot3Before = starter.pots[2];
    expect(pot3Before.stage).toBe('bloomed');
    expect(pot3Before.variety).toBe('wildflower');

    const replanted = plantInPot(starter, 'pot-3');
    expect(replanted.state.pots[2].stage).toBe('seeded');
    expect(replanted.state.pots[2].variety).toBe('berry');
    expect(replanted.state.visitor).toBeNull();
    expect(replanted.state.visitorPotId).toBeNull();

    const replantedAgain = plantInPot(replanted.state, 'pot-3');
    expect(replantedAgain.state.pots[2].variety).toBe('clover');
  });

  it('selects pots, changes pot tints across all 6 matte tints, and cycles garden visitors', () => {
    let state = createStarterWindowsill();
    state = selectPot(state, 'pot-2');
    expect(getSelectedPot(state).id).toBe('pot-2');
    expect(selectPot(state, 'missing-pot')).toBe(state);

    for (const tint of POT_TINTS) {
      state = setPotTint(state, tint);
      expect(getSelectedPot(state).tint).toBe(tint);
    }

    const firstVisitor = state.visitor;
    const cycled = cycleGardenVisitor(state);
    expect(cycled.visitor).not.toBe(firstVisitor);
    expect(GARDEN_VISITORS).toContain(cycled.visitor);

    const empty = createEmptyWindowsill();
    expect(cycleGardenVisitor(empty)).toBe(empty);
  });

  it('maps every stage and variety to bundled gouache pictures and calm tool hints', () => {
    expect(getStageIndex('empty')).toBe(0);
    expect(getStageIndex('bloomed')).toBe(4);
    expect(getNextStage('bloomed')).toBe('bloomed');
    expect(getNextVariety('clover')).toBe('daisy');
    expect(getNextVisitor(null)).toBe('bee');
    expect(getNextVisitor('snail')).toBe('bee');

    expect(getRecommendedTool('empty')).toBe('plant');
    expect(getRecommendedTool('seeded')).toBe('water');
    expect(getRecommendedTool('sprout')).toBe('water');
    expect(getRecommendedTool('budding')).toBe('sun');
    expect(getRecommendedTool('bloomed')).toBeNull();

    for (const variety of PLANT_VARIETIES) {
      expect(getPlantPictureName('empty', variety)).toBeNull();
      expect(getPlantPictureName('seeded', variety)).toBeNull();

      for (const stage of PLANT_STAGES.slice(2)) {
        const picture = getPlantPictureName(stage, variety);
        expect(typeof picture).toBe('string');
        expect(gamePictures[picture ?? '']).toBeDefined();
      }
    }

    for (const visitor of GARDEN_VISITORS) {
      expect(gamePictures[visitor]).toBeDefined();
    }
  });
});
