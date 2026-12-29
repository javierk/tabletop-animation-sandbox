// A "ref" is the light, saveable name of an image source:
//   'asset:<id>'   an image imported into the AssetStore (IndexedDB)
//   'https://...' / '/assets/x.png'   a normal URL (e.g. a built-in image in public/assets)
// Raw File/Blob sources and blob:/data: URLs cannot be restored after a reload, so they have no ref.
export const ASSET_PREFIX = 'asset:';

export const isAssetRef = (s) => typeof s === 'string' && s.startsWith(ASSET_PREFIX);
export const assetIdOf = (ref) => ref.slice(ASSET_PREFIX.length);

// Ref for any source the appearance classes accept, or null when it cannot be saved.
// AssetStore.getFile() returns Files named by their asset id, so those map back to 'asset:<id>'.
export function refOf(source) {
  if (typeof source === 'string') {
    if (source.startsWith('blob:') || source.startsWith('data:')) return null;
    return source || null;
  }
  const name = source?.name;
  if (typeof name === 'string' && name.startsWith('asset-')) return ASSET_PREFIX + name;
  return null;
}

// Turn a ref/source into something loadTexture accepts. 'asset:<id>' is read from the store;
// anything else passes through. Resolves null when the asset is gone (caller falls back to procedural).
export async function resolveSource(source, store) {
  if (!isAssetRef(source)) return source;
  if (!store) return null;
  const found = await store.getFile(assetIdOf(source));
  if (found.error) {
    console.warn(`[assets] ${source} could not be read (${found.error.code}); keeping procedural art`);
    return null;
  }
  return found.file;
}
