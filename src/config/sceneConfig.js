// Units: world units (1 unit = 10 cm). Y = 0 is the tabletop surface.
export const sceneDefaults = {
  backgroundColor: '#0b0806',
  render: {
    maxPixelRatio: 2,
    exposure: 1.0,
    shadowQuality: 2048, // shadow map size in pixels
  },
  table: {
    // Larger than the suggested 16x12 so the wood fills the whole view
    // from the seated camera (no visible horizon or void).
    width: 22,
    depth: 15,
    thickness: 0.6,
    color: '#7a5233',
    roughness: 0.8,
    bumpScale: 0.6,
  },
};
