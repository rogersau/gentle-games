import { createAudioPlayer } from 'expo-audio';
import { playChimeNote, unloadChimeSounds } from './softChimesAudio';

describe('softChimesAudio', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    unloadChimeSounds();
  });

  afterEach(() => {
    unloadChimeSounds();
  });

  it('stays completely silent when sound is off (respecting sound-off default)', () => {
    playChimeNote(0, 261.63, 'bamboo', { soundEnabled: false, soundVolume: 0.5 });
    playChimeNote(1, 293.66, 'bell', { soundEnabled: true, soundVolume: 0 });
    expect(createAudioPlayer).not.toHaveBeenCalled();
  });

  it('plays and cleanly unloads native chime players when sound is enabled', async () => {
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(10000);
    try {
      playChimeNote(2, 329.63, 'bamboo', { soundEnabled: true, soundVolume: 0.6 });
      expect(createAudioPlayer).toHaveBeenCalledTimes(1);
      const player = jest.mocked(createAudioPlayer).mock.results[0].value;
      await Promise.resolve();
      expect(player.seekTo).toHaveBeenCalledWith(0);
      expect(player.play).toHaveBeenCalledTimes(1);

      unloadChimeSounds();
      expect(player.remove).toHaveBeenCalledTimes(1);
    } finally {
      nowSpy.mockRestore();
    }
  });
});
