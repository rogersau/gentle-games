import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resources } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../types/i18n';
import { validateTranslation } from '../i18n/types';

const localeDirectory = join(__dirname, '../i18n/locales');
const locales = Object.fromEntries(
  readdirSync(localeDirectory)
    .filter((filename) => filename.endsWith('.json'))
    .map((filename) => [
      filename.slice(0, -5),
      JSON.parse(readFileSync(join(localeDirectory, filename), 'utf8')),
    ]),
);

function flattenTranslations(
  value: unknown,
  prefix = '',
  result: Record<string, string> = {},
): Record<string, string> {
  if (typeof value === 'string') {
    if (value.trim() === '') {
      throw new Error(`Translation leaf '${prefix}' must not be empty`);
    }
    result[prefix] = value;
  } else {
    if (value === null || typeof value !== 'object') {
      throw new Error(`Translation node '${prefix}' must be an object or non-empty string`);
    }
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      throw new Error(`Translation object '${prefix}' must not be empty`);
    }
    for (const [key, child] of entries) {
      flattenTranslations(child, prefix ? `${prefix}.${key}` : key, result);
    }
  }
  return result;
}

function placeholders(value: string): string[] {
  return Array.from(value.matchAll(/{{\s*-?\s*([^},]+)(?:,[^}]+)?\s*}}/g), (match) =>
    match[1].trim(),
  ).sort();
}

describe('Translation validation across every locale', () => {
  it('registers every locale file and exposes it as a supported language', () => {
    const languages = Object.keys(locales).sort();
    expect(Object.keys(resources).sort()).toEqual(languages);
    expect([...SUPPORTED_LANGUAGES].sort()).toEqual(languages);
  });

  for (const [language, rawTranslations] of Object.entries(locales)) {
    if (language !== 'en-AU') {
      it(`${language} delta file contains only valid leaf overrides that differ from en-AU`, () => {
        const reference = flattenTranslations(locales['en-AU']);
        const overrides = flattenTranslations(rawTranslations);
        expect(Object.keys(overrides).length).toBeGreaterThan(0);
        for (const [key, value] of Object.entries(overrides)) {
          expect(Object.prototype.hasOwnProperty.call(reference, key)).toBe(true);
          expect({ key, value }).not.toEqual({ key, value: reference[key] });
          expect({ key, placeholders: placeholders(value) }).toEqual({
            key,
            placeholders: placeholders(reference[key]),
          });
        }
      });
    }

    it(`${language} has the same complete leaf keys and interpolation placeholders as en-AU`, () => {
      const reference = flattenTranslations(locales['en-AU']);
      const resolved = resources[language as keyof typeof resources].translation;
      const actual = flattenTranslations(resolved);
      expect(Object.keys(actual).sort()).toEqual(Object.keys(reference).sort());
      for (const key of Object.keys(reference)) {
        expect({ key, placeholders: placeholders(actual[key]) }).toEqual({
          key,
          placeholders: placeholders(reference[key]),
        });
        expect(validateTranslation(key, resolved)).toBe(actual[key]);
      }
    });
  }

  it('rejects missing keys and parent objects in development', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(() => validateTranslation('games.patternTrain.difficulty')).toThrow(
        "i18n Error: Key 'games.patternTrain.difficulty' returns object, expected string.",
      );
      expect(() => validateTranslation('missing.translation')).toThrow(
        "i18n Error: Key 'missing.translation' not found",
      );
    } finally {
      errorSpy.mockRestore();
    }
  });
});
