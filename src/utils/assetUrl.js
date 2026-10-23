/**
 * Resolves an asset path against Vite's base URL, ensuring correct loading
 * on GitHub Pages subpaths (e.g. /Goi-browser/), custom domains, and local dev.
 */
export function assetUrl(path) {
  const base = import.meta.env.BASE_URL || './';
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return base.endsWith('/') ? `${base}${cleanPath}` : `${base}/${cleanPath}`;
}
