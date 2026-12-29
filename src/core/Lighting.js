import * as THREE from 'three';

// Warm key light (the only shadow caster), cool hemisphere ambient, weak fill.
export class Lighting {
  constructor(scene, config, sceneConfig) {
    this.config = config;
    this.sceneConfig = sceneConfig;

    this.key = new THREE.DirectionalLight();
    this.key.castShadow = true;
    this.key.shadow.camera.left = -12;
    this.key.shadow.camera.right = 12;
    this.key.shadow.camera.top = 9;
    this.key.shadow.camera.bottom = -9;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 40;
    this.key.target.position.set(0, 0, 0);

    this.ambient = new THREE.HemisphereLight();
    this.fill = new THREE.DirectionalLight(); // no shadows: cheap

    scene.add(this.key, this.key.target, this.ambient, this.fill);
    this.apply();
  }

  apply() {
    const { key, ambient, fill } = this.config;
    this.key.color.set(key.color);
    this.key.intensity = key.intensity;
    this.key.position.set(key.x, key.y, key.z);
    this.key.shadow.bias = key.shadowBias;
    this.key.shadow.normalBias = key.shadowNormalBias;
    this.key.shadow.radius = key.shadowRadius;

    this.ambient.color.set(ambient.skyColor);
    this.ambient.groundColor.set(ambient.groundColor);
    this.ambient.intensity = ambient.intensity;

    this.fill.color.set(fill.color);
    this.fill.intensity = fill.intensity;
    this.fill.position.set(fill.x, fill.y, fill.z);

    this.applyShadowQuality();
  }

  applyShadowQuality() {
    const size = this.sceneConfig.render.shadowQuality;
    const shadow = this.key.shadow;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose(); // force the map to be recreated at the new size
    shadow.map = null;
  }

  dispose() {
    this.key.shadow.map?.dispose();
  }
}
