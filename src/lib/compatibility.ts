// The install URL carries only an ID. The published client must resolve that
// ID against the same catalog generation, even for an older, compatible ZIP.
export function supportsCatalog(channel: number, latest: string | null) {
  if (!latest || !atLeast(latest, '0.6.0')) return false;
  return channel === (atLeast(latest, '0.8.0') ? 2 : 1);
}

export function atLeast(version: string, minimum: string) {
  const parts = /^\d+\.\d+\.\d+$/;
  if (!parts.test(version) || !parts.test(minimum)) return false;
  const actual = version.split('.').map(Number);
  const required = minimum.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (actual[i] !== required[i]) return actual[i] > required[i];
  }
  return true;
}
