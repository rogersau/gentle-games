import { renderHook } from '@testing-library/react-native';
import { useFonts, FontFamily, SystemFontFamily } from './fonts';

// Mock @expo-google-fonts/lexend
const mockUseLexendFonts = jest.fn();

jest.mock('@expo-google-fonts/lexend', () => ({
  useFonts: (...args: unknown[]) => mockUseLexendFonts(...args),
}));

describe('fonts', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('FontFamily', () => {
    it('maps every weight key onto the two calm Lexend weights', () => {
      expect(FontFamily.regular).toBe('Lexend_400Regular');
      expect(FontFamily.medium).toBe('Lexend_400Regular');
      expect(FontFamily.semiBold).toBe('Lexend_600SemiBold');
      expect(FontFamily.bold).toBe('Lexend_600SemiBold');
      expect(FontFamily.extraBold).toBe('Lexend_600SemiBold');
    });

    it('uses exactly two font weights', () => {
      expect(new Set(Object.values(FontFamily)).size).toBe(2);
    });
  });

  describe('SystemFontFamily', () => {
    it('exports undefined values for system fallback', () => {
      expect(SystemFontFamily.regular).toBeUndefined();
      expect(SystemFontFamily.medium).toBeUndefined();
      expect(SystemFontFamily.semiBold).toBeUndefined();
      expect(SystemFontFamily.bold).toBeUndefined();
      expect(SystemFontFamily.extraBold).toBeUndefined();
    });
  });

  describe('useFonts', () => {
    it('returns fonts loaded state as true when fonts load successfully', () => {
      mockUseLexendFonts.mockReturnValue([true, null]);

      const { result } = renderHook(() => useFonts());

      expect(result.current.fontsLoaded).toBe(true);
      expect(result.current.fontError).toBeNull();
    });

    it('returns fonts loaded state as false while loading', () => {
      mockUseLexendFonts.mockReturnValue([false, null]);

      const { result } = renderHook(() => useFonts());

      expect(result.current.fontsLoaded).toBe(false);
      expect(result.current.fontError).toBeNull();
    });

    it('returns error when font loading fails', () => {
      const mockError = new Error('Font load failed');
      mockUseLexendFonts.mockReturnValue([false, mockError]);

      const { result } = renderHook(() => useFonts());

      expect(result.current.fontsLoaded).toBe(false);
      expect(result.current.fontError).toBe(mockError);
    });

    it('passes correct font configuration to useLexendFonts', () => {
      mockUseLexendFonts.mockReturnValue([true, null]);

      renderHook(() => useFonts());

      expect(mockUseLexendFonts).toHaveBeenCalledWith({
        Lexend_400Regular: require('@expo-google-fonts/lexend/400Regular/Lexend_400Regular.ttf'),
        Lexend_600SemiBold: require('@expo-google-fonts/lexend/600SemiBold/Lexend_600SemiBold.ttf'),
      });
    });
  });
});
