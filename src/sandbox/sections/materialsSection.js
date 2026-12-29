export const materialsSection = {
  id: 'materials',
  build({ gui, config, table }) {
    const applyTable = () => table.applyMaterialConfig();
    const rebuildTable = () => table.rebuild();

    const mat = gui.addFolder('Materials');
    mat.addColor(config.scene.table, 'color').name('Table colour').onChange(applyTable);
    mat.add(config.scene.table, 'roughness', 0.2, 1, 0.01).name('Table roughness').onChange(applyTable);
    mat.add(config.scene.table, 'bumpScale', 0, 3, 0.05).name('Table grain depth').onChange(applyTable);
    mat.add(config.scene.table, 'width', 12, 40, 0.5).name('Table width (rebuild)').onFinishChange(rebuildTable);
    mat.add(config.scene.table, 'depth', 10, 30, 0.5).name('Table depth (rebuild)').onFinishChange(rebuildTable);
    mat.close();
    return mat;
  },
};
