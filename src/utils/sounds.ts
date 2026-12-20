import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { Settings } from '../types';

const soundAssets = {
  flip: require('../assets/sounds/flip.mp3'),
  match: require('../assets/sounds/match.mp3'),
  complete: require('../assets/sounds/complete.mp3'),
  pop: require('../assets/sounds/pop.mp3'),
};

type SoundName = keyof typeof soundAssets;
const SOUND_NAMES = Object.keys(soundAssets) as SoundName[];

interface SoundEffect {
  player: AudioPlayer | null;
  isLoaded: boolean;
}

const sounds = Object.fromEntries(
  SOUND_NAMES.map((name) => [name, { player: null, isLoaded: false }]),
) as Record<SoundName, SoundEffect>;

const loadSound = (name: SoundName): void => {
  if (sounds[name].isLoaded) return;
  try {
    const player = createAudioPlayer(soundAssets[name], {
      keepAudioSessionActive: false,
    });
    player.volume = 0.5;
    player.loop = false;

    sounds[name].player = player;
    sounds[name].isLoaded = true;
  } catch {
    console.warn(
      `Sound file for "${name}" not found. Add MP3 files to src/assets/sounds/ to enable audio.`,
    );
  }
};

let soundGeneration = 0;
export const initializeSounds = async (): Promise<void> => {
  const generation = ++soundGeneration;
  try {
    await setAudioModeAsync({
      playsInSilentMode: false,
      shouldPlayInBackground: false,
    });
  } catch (error) {
    console.warn('Failed to configure audio mode:', error);
  }

  if (generation !== soundGeneration) return;
  for (const name of SOUND_NAMES) {
    loadSound(name);
  }
};

const playSoundEffect = async (
  name: SoundName,
  volumeMultiplier: number,
  settings: Settings,
): Promise<void> => {
  if (!settings.soundEnabled) return;

  const effect = sounds[name];
  if (!effect?.isLoaded || !effect.player) return;

  try {
    const cappedUserVolume = settings.soundVolume * 0.5;
    const finalVolume = Math.max(0, Math.min(1, cappedUserVolume * volumeMultiplier));
    effect.player.volume = finalVolume;
    await effect.player.seekTo(0);
    effect.player.play();
  } catch (error) {
    console.warn(`Failed to play ${name} sound:`, error);
  }
};

export const playFlipSound = async (settings: Settings): Promise<void> => {
  await playSoundEffect('flip', 0.6, settings);
};

export const playMatchSound = async (settings: Settings): Promise<void> => {
  await playSoundEffect('match', 0.8, settings);
};

export const playCompleteSound = async (settings: Settings): Promise<void> => {
  await playSoundEffect('complete', 1.0, settings);
};

export const playBubblePopSound = async (settings: Settings): Promise<void> => {
  await playSoundEffect('pop', 0.7, settings);
};

export const unloadSounds = async (): Promise<void> => {
  soundGeneration += 1;
  for (const effect of Object.values(sounds)) {
    effect.player?.remove();
    effect.player = null;
    effect.isLoaded = false;
  }
};
