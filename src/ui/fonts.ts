import { useFonts as useLexendFonts } from '@expo-google-fonts/lexend/useFonts';

/**
 * Pebble & Paper typography uses Lexend in exactly two weights (see DESIGN.md):
 * 400 Regular for reading text and 600 SemiBold for titles, labels and buttons.
 */
export const LEXEND_REGULAR = 'Lexend_400Regular';
export const LEXEND_SEMIBOLD = 'Lexend_600SemiBold';

export const FontFamily = {
  regular: LEXEND_REGULAR,
  semiBold: LEXEND_SEMIBOLD,
} as const;

export const useFonts = () => {
  const [fontsLoaded, fontError] = useLexendFonts({
    Lexend_400Regular: require('@expo-google-fonts/lexend/400Regular/Lexend_400Regular.ttf'),
    Lexend_600SemiBold: require('@expo-google-fonts/lexend/600SemiBold/Lexend_600SemiBold.ttf'),
  });

  return { fontsLoaded, fontError };
};
