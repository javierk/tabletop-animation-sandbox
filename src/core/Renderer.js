import * as THREE from 'three';

// Owns the WebGLRenderer. Post-processing can later replace render() here
// (e.g. with an EffectComposer) without touching the Engine.
export class Renderer {
  constructor(canvas, config) {
    this.config = config;
    this.webgl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.webgl.outputColorSpace = THREE.SRGBColorSpace;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap was removed in this three.js version
    this.applyConfig();
  }

  applyConfig() {
    this.webgl.toneMappingExposure = this.config.render.exposure;
    this.setPixelRatio(this.pixelRatio ?? Math.min(window.devicePixelRatio, this.config.render.maxPixelRatio));
  }

  setPixelRatio(ratio) {
    this.pixelRatio = Math.min(ratio, this.config.render.maxPixelRatio);
    this.webgl.setPixelRatio(this.pixelRatio);
  }

  resize(width, height) {
    this.webgl.setSize(width, height, false); // canvas size is handled by CSS
  }

  render(scene, camera) {
    this.webgl.render(scene, camera);
  }

  get info() {
    return this.webgl.info;
  }

  dispose() {
    this.webgl.dispose();
  }
}
