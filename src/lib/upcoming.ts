import { atLeast } from './compatibility.ts';
import type { Changes } from './release-notes';
import copy from '../data/upcoming.json' with { type: 'json' };

type Candidate = { version: string; en: Changes; zh: Changes };

// Never supply a candidate to the release history, download selector or installer.
export function upcoming(notes: { version: string }[], candidate: Candidate = copy) {
  if (
    Object.keys(candidate).sort().join() !== 'en,version,zh' ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(candidate.version)
  )
    throw Error('Invalid candidate version or unexpected publication facts');
  for (const language of [candidate.en, candidate.zh]) {
    if (Object.keys(language).sort().join() !== 'added,fixed,improved')
      throw Error('Invalid candidate sections');
    for (const [section, lines] of Object.entries(language)) {
      if (
        !Array.isArray(lines) ||
        lines.length !== candidate.en[section as keyof Changes].length ||
        !lines.every(
          (line) => typeof line === 'string' && line.trim() && line.length < 2000 && !/[<>]/.test(line),
        )
      )
        throw Error('Invalid candidate copy');
    }
    if (!Object.values(language).some((lines) => lines.length)) throw Error('Empty candidate copy');
  }
  if (!notes.some((note) => atLeast(note.version, candidate.version))) return candidate;
}
