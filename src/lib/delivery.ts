import { atLeast, supportsCatalog } from './compatibility';
import source from '../data/releases.json';
import catalog from '../data/registry.json';
import type { Locale } from './i18n';
export type Release = {
  schemaVersion: number;
  version: string;
  build: number;
  publishedAt: string;
  minimumSystemVersion: string;
  architecture: string;
  filename: string;
  sizeBytes: number;
  sha256: string;
  downloadURL: string;
  checksumsURL: string;
  releaseNotesURL: string;
};
export type Changes = Record<'added' | 'improved' | 'fixed' | 'upgrade', string[]>;
export type Note = {
  version: string;
  tag: string;
  commit: string;
  publishedAt: string;
  url?: string;
  original?: string;
} & Record<Locale, Changes>;
export type Operation = {
  connector: string;
  operation: string;
  effects: string[];
  availability: string[];
  adapter: string;
  resources: string[];
  connection?: string;
  destination?: string;
  program?: string;
};
export type Component = {
  id: string;
  name: string;
  description: string;
  category: string;
  repository: string;
  ownerID: number;
  repositoryID: number;
  version: string;
  minAidesVersion: string;
  filename: string;
  size: number;
  digest: string;
  commit: string;
  license?: string;
  entries: { kind: string; id: string }[];
  capabilities: Operation[];
};
type Catalog = {
  schemaVersion: number;
  revision: number;
  issuedAt: string;
  expiresAt: string;
  entries: Component[];
};
type Publication = { catalog: Catalog | null; installEnabled: boolean; githubClient?: string };
export const releases: Release[] = source.releases;
export const notes: Note[] = [...(source.notes as Note[])].sort((a, b) =>
  b.publishedAt.localeCompare(a.publishedAt),
);
// Keep the download archive chronological. In the changelog a late patch
// still belongs to its original major.minor series.
export function groupReleases<T extends { version: string }>(history: T[]) {
  return Array.from(
    Map.groupBy(history, ({ version }) => version.slice(0, version.lastIndexOf('.'))),
    ([series, versions]) => ({ series, versions }),
  );
}

export const current = releases.find((r) => r.version === source.latest);
export const { catalog: registry, installEnabled } = catalog as Publication;
// The GitHub-only client proof affects native review links, never downloads.
const client = current?.version ?? (catalog as Publication).githubClient ?? null;
// The verified feed can be disabled for GitHub releases. Historical notes
// establish that a compatible Mac version exists, never enable installation.
export function requiresPreview(minimum: string, history?: { version: string }[]) {
  if (!history && client && atLeast(client, minimum)) return false;
  return !(history ?? notes).some(({ version }) => atLeast(version, minimum));
}
export function size(bytes: number) {
  return (bytes / 1024 ** 2).toFixed(1) + ' MiB';
}
export function installLink(id: string, source: Publication, latest: string | null = client) {
  const entry = source.catalog?.entries.find((item) => item.id === id);
  if (
    !source.installEnabled ||
    !latest ||
    !entry ||
    !source.catalog ||
    !supportsCatalog(source.catalog.schemaVersion, latest) ||
    !atLeast(latest, entry.minAidesVersion) ||
    !/^[a-z][a-z0-9_-]{0,63}$/.test(id)
  )
    return;
  return 'aides://install/' + id;
}
export const download = '/download';
export const github = 'https://github.com/Aides-Project/aides-app/releases/latest';
export function versionPath(version: string) {
  return '/changelog/' + version;
}

// Older offline snapshots predate the URL field. A verified feed entry alone
// does not establish that a corresponding GitHub release exists.
export function originalRelease(
  note: Pick<Note, 'version' | 'tag' | 'url'>,
  verified: Pick<Release, 'version'>[] = releases,
) {
  if (!/^\d+\.\d+\.\d+$/.test(note.version) || ![note.version, 'v' + note.version].includes(note.tag)) return;
  const expected = 'https://github.com/Aides-Project/aides-app/releases/tag/' + note.tag;
  if (note.url !== undefined) return note.url === expected ? note.url : undefined;
  if (!verified.some(({ version }) => version === note.version)) return expected;
}
