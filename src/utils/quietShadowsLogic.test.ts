import { gamePictures } from '../assets/game-pictures';
import enAU from '../i18n/locales/en-AU.json';
import {
  QUIET_SHADOWS_POOL,
  createQuietShadowsRound,
  getNextUnmatchedId,
  isQuietShadowsMatch,
  isShelfComplete,
  resolveHintTarget,
} from './quietShadowsLogic';

describe('quietShadowsLogic', () => {
  it('curates at least 36 distinct pictures that all exist in gamePictures and en-AU i18n', () => {
    expect(QUIET_SHADOWS_POOL.length).toBeGreaterThanOrEqual(36);
    const ids = QUIET_SHADOWS_POOL.map((item) => item.id);
    expect(new Set(ids).size).toBe(QUIET_SHADOWS_POOL.length);

    const groups = new Set(QUIET_SHADOWS_POOL.map((item) => item.silhouetteGroup));
    expect(groups.size).toBeGreaterThanOrEqual(12);

    const i18nItems = enAU.games.quietShadows.items as Record<string, string>;
    for (const item of QUIET_SHADOWS_POOL) {
      expect(item.id).toBe(item.name);
      expect(gamePictures[item.name]).toBeDefined();
      expect(typeof i18nItems[item.name]).toBe('string');
      expect(i18nItems[item.name].trim().length).toBeGreaterThan(0);
    }
  });

  it.each([3, 4] as const)(
    'creates a %i-item shelf with unique items, unique silhouette groups, and matching card set',
    (shelfSize) => {
      let step = 0;
      const sequenceRandom = () => {
        step = (step + 0.27) % 1;
        return step;
      };

      for (let i = 0; i < 20; i += 1) {
        const round = createQuietShadowsRound(shelfSize, [], sequenceRandom);
        expect(round.shadows).toHaveLength(shelfSize);
        expect(round.cards).toHaveLength(shelfSize);

        const shadowIds = round.shadows.map((item) => item.id);
        const cardIds = round.cards.map((item) => item.id);
        const groups = round.shadows.map((item) => item.silhouetteGroup);

        expect(new Set(shadowIds).size).toBe(shelfSize);
        expect(new Set(groups).size).toBe(shelfSize);
        expect([...cardIds].sort()).toEqual([...shadowIds].sort());
        expect(cardIds).not.toEqual(shadowIds);
      }
    },
  );

  it('never aligns tray cards identically under their shadows even when random is constant', () => {
    const roundZero = createQuietShadowsRound(3, [], () => 0);
    expect(roundZero.cards.map((item) => item.id)).not.toEqual(
      roundZero.shadows.map((item) => item.id),
    );

    const roundHigh = createQuietShadowsRound(4, [], () => 0.999);
    expect(roundHigh.cards.map((item) => item.id)).not.toEqual(
      roundHigh.shadows.map((item) => item.id),
    );
  });

  it('avoids repeating items from the immediately preceding shelf', () => {
    const first = createQuietShadowsRound(4, [], () => 0.15);
    const firstIds = first.shadows.map((item) => item.id);
    const second = createQuietShadowsRound(4, firstIds, () => 0.15);

    for (const item of second.shadows) {
      expect(firstIds).not.toContain(item.id);
    }
  });

  it('evaluates matches, completion, and hint targets accurately', () => {
    const round = createQuietShadowsRound(3, [], () => 0.2);
    const [first, second, third] = round.shadows;

    expect(isQuietShadowsMatch(first.id, first.id)).toBe(true);
    expect(isQuietShadowsMatch(first.id, second.id)).toBe(false);

    expect(isShelfComplete(round, [])).toBe(false);
    expect(isShelfComplete(round, [first.id, second.id])).toBe(false);
    expect(isShelfComplete(round, [first.id, second.id, third.id])).toBe(true);

    expect(getNextUnmatchedId(round, [])).toBe(first.id);
    expect(getNextUnmatchedId(round, [first.id])).toBe(second.id);
    expect(getNextUnmatchedId(round, [first.id, second.id, third.id])).toBeNull();

    // Selected card wins over default order
    expect(resolveHintTarget(round, [first.id], third.id, null)).toBe(third.id);
    // Selected shadow wins when no card is selected
    expect(resolveHintTarget(round, [first.id], null, second.id)).toBe(second.id);
    // Falls back to first unmatched item when nothing is selected
    expect(resolveHintTarget(round, [first.id], null, null)).toBe(second.id);
    // Returns null once shelf is complete
    expect(resolveHintTarget(round, [first.id, second.id, third.id], null, null)).toBeNull();
  });
});
