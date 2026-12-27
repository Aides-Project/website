import type { APIRoute } from 'astro';
import sharp from 'sharp';
import { readPublicFile } from '../../../scripts/public-files.mjs';

export function getStaticPaths() {
  return ['light', 'dark'].map((scheme) => ({ params: { scheme } }));
}

// Browser tabs cannot inherit the page's CSS filter. Keep the two tab images
// and the registration logo derived from the exact same application artwork.
export const GET: APIRoute = async ({ params }) => {
  const mark = readPublicFile('public', 'brand/mark.svg', 4096);
  const png = await sharp(mark)
    .resize(64, 64)
    .negate(params.scheme === 'dark' ? { alpha: false } : false)
    .png()
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
