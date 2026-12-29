/**
 * Where a model is fetched from. Every map, catalog and avatar names its model by the stable path
 * it has in `public`; a build serves the lot from a directory named after its content (see
 * `runtimeAssetsPlugin`), so the browser can keep each file for good, and a kit's texture, which a
 * GLB names relative to itself, follows along. In development the two are the same.
 */
export function modelUrl(model: string): string {
  return `${__MORPHY_MODELS_ROOT__}${model}`;
}
