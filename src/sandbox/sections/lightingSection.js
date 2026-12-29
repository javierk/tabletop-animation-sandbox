export const lightingSection = {
  id: 'lighting',
  build({ gui, config, lighting, renderer }) {
    const applyLight = () => lighting.apply();
    const applyRender = () => { renderer.applyConfig(); lighting.applyShadowQuality(); };

    const light = gui.addFolder('Lighting');
    const key = light.addFolder('Key light');
    key.addColor(config.lighting.key, 'color').onChange(applyLight);
    key.add(config.lighting.key, 'intensity', 0, 8, 0.05).onChange(applyLight);
    key.add(config.lighting.key, 'x', -15, 15, 0.1).name('position x').onChange(applyLight);
    key.add(config.lighting.key, 'y', 3, 25, 0.1).name('position y').onChange(applyLight);
    key.add(config.lighting.key, 'z', -15, 15, 0.1).name('position z').onChange(applyLight);
    const amb = light.addFolder('Ambient');
    amb.addColor(config.lighting.ambient, 'skyColor').onChange(applyLight);
    amb.addColor(config.lighting.ambient, 'groundColor').onChange(applyLight);
    amb.add(config.lighting.ambient, 'intensity', 0, 3, 0.05).onChange(applyLight);
    const fill = light.addFolder('Fill');
    fill.addColor(config.lighting.fill, 'color').onChange(applyLight);
    fill.add(config.lighting.fill, 'intensity', 0, 3, 0.05).onChange(applyLight);
    const shadow = light.addFolder('Shadows');
    shadow.add(config.lighting.key, 'shadowBias', -0.005, 0.005, 0.0001).name('bias').onChange(applyLight);
    shadow.add(config.lighting.key, 'shadowNormalBias', 0, 0.2, 0.005).name('normal bias').onChange(applyLight);
    shadow.add(config.lighting.key, 'shadowRadius', 0, 10, 0.5).name('softness').onChange(applyLight);
    shadow.add(config.scene.render, 'shadowQuality', [512, 1024, 2048, 4096]).name('resolution').onChange(applyRender);
    light.add(config.scene.render, 'exposure', 0.2, 3, 0.05).onChange(applyRender);
    light.close();
    return light;
  },
};
