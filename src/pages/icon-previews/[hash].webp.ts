import type { APIRoute } from 'astro';
import { catalogPreviews } from '../../lib/catalog-previews';

export async function getStaticPaths() {
  const files = new Map<string, Buffer>();
  for (const locale of ['en', 'zh'] as const) {
    const sheet = await catalogPreviews(locale);
    if (sheet) files.set(sheet.digest, sheet.bytes);
  }
  return Array.from(files, ([hash, bytes]) => ({ params: { hash }, props: { bytes } }));
}

export const GET: APIRoute = ({ props }) =>
  new Response(new Uint8Array(props.bytes), { headers: { 'Content-Type': 'image/webp' } });
