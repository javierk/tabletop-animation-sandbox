// Live render/physics counters. These are object COUNTS from three.js
// (renderer.info) and Rapier, not GPU memory: the browser does not expose that.
export const performanceSection = {
  id: 'performance',
  build({ gui, engine, renderer, controller, onUpdate }) {
    const folder = gui.addFolder('Performance');
    const r = { fps: '-', frameMs: '-', drawCalls: 0, triangles: 0, geometries: 0, textures: 0, bodies: 0 };
    folder.add(r, 'fps').name('FPS').listen().disable();
    folder.add(r, 'frameMs').name('CPU frame (ms)').listen().disable();
    folder.add(r, 'drawCalls').name('Draw calls').listen().disable();
    folder.add(r, 'triangles').name('Triangles').listen().disable();
    folder.add(r, 'geometries').name('Geometries (count)').listen().disable();
    folder.add(r, 'textures').name('Textures (count)').listen().disable();
    folder.add(r, 'bodies').name('Physics bodies').listen().disable();
    folder.add(renderer, 'pixelRatio', 0.5, 2, 0.25).name('Pixel ratio').onChange((v) => renderer.setPixelRatio(v));
    // Shadow resolution lives in Lighting > Shadows.

    onUpdate(() => {
      const { stats } = engine;
      const info = renderer.info;
      r.fps = stats.fps.toFixed(0);
      r.frameMs = stats.frameMs.toFixed(2);
      r.drawCalls = info.render.calls;
      r.triangles = info.render.triangles;
      r.geometries = info.memory.geometries;
      r.textures = info.memory.textures;
      r.bodies = controller.physics.bodyCount;
    });
    return folder;
  },
};
