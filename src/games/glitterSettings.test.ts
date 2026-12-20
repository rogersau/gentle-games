import { DEFAULT_GLITTER_SETTINGS, resolveGlitterSettings } from './glitterSettings';

describe('glitter settings', () => {
  it('falls back to watch for missing or invalid persisted values', () => {
    expect(resolveGlitterSettings(undefined)).toEqual(DEFAULT_GLITTER_SETTINGS);
    expect(resolveGlitterSettings({ preset: 'unknown', ripples: 'yes' })).toEqual(
      DEFAULT_GLITTER_SETTINGS,
    );
  });
});
