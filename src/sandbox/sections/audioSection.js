export const audioSection = {
  id: 'audio',
  build({ gui, config, audio, onUpdate }) {
    const folder = gui.addFolder('Audio');
    const apply = () => audio.applyConfig();
    folder.add(config.audio, 'masterVolume', 0, 1, 0.05).name('Master volume').onChange(apply);
    folder.add(config.audio, 'muted').name('Mute').onChange(apply);
    folder.add(config.audio, 'pitchVariation', 0, 0.3, 0.01).name('Pitch variation');
    folder.add(config.audio, 'volumeVariation', 0, 0.5, 0.01).name('Volume variation');
    const status = { sounds: 'none (silent)' };
    folder.add(status, 'sounds').name('Sounds loaded').listen().disable();
    onUpdate(() => { status.sounds = audio.loadedCount ? String(audio.loadedCount) : 'none (silent)'; });
    folder.close();
    return folder;
  },
};
