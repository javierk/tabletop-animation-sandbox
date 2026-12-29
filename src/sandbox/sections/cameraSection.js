import { createRuntimeConfig } from '../../config/index.js';

// Camera folder, including the optional mouse parallax.
export const cameraSection = {
  id: 'camera',
  build({ gui, config, camera, refresh, onChange }) {
    const applyCam = () => camera.apply();
    const cam = gui.addFolder('Camera');
    cam.add(config.camera, 'fov', 20, 70, 1).name('Field of view (deg)').onChange(applyCam);
    cam.add(config.camera, 'pitch', 20, 85, 1).name('Downward angle (deg)').onChange(applyCam);
    cam.add(config.camera, 'distance', 5, 25, 0.1).name('Distance').onChange(applyCam);
    cam.add(config.camera, 'targetX', -5, 5, 0.1).name('Target X').onChange(applyCam);
    cam.add(config.camera, 'targetZ', -5, 5, 0.1).name('Target Z').onChange(applyCam);
    cam.add(config.camera, 'devOrbit').name('Dev orbit controls').listen().onChange((v) => camera.setDevOrbit(v));

    // Parallax values are read every frame, so no apply call is needed.
    const par = config.camera.parallax;
    const parallax = cam.addFolder('Parallax');
    parallax.add(par, 'enabled').name('Enable parallax');
    parallax.add(par, 'strength', 0, 2, 0.05).name('Global strength');
    parallax.add(par, 'horizontalAmount', 0, 2, 0.01).name('Horizontal movement');
    parallax.add(par, 'depthAmount', 0, 1.5, 0.01).name('Depth movement');
    parallax.add(par, 'verticalAmount', 0, 0.8, 0.01).name('Vertical movement');
    parallax.add(par, 'smoothing', 1, 20, 0.5).name('Smoothing');
    parallax.add(par, 'returnSmoothing', 1, 20, 0.5).name('Return smoothing');
    parallax.add(par, 'deadZone', 0, 0.3, 0.01).name('Dead zone');
    parallax.add(par, 'inspectionMultiplier', 0, 1, 0.05).name('Inspection multiplier');
    parallax.add(par, 'disableOverUI').name('Disable over interface');
    parallax.add({
      run: () => { Object.assign(par, createRuntimeConfig().camera.parallax); refresh(); onChange(); },
    }, 'run').name('Reset parallax settings');
    parallax.close();
    cam.close();
    return cam;
  },
};
