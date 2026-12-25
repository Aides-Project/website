import { fromMarkdown } from 'mdast-util-from-markdown';

// Parse untrusted repository text only as CommonMark data. Never run this
// through the site's MDX, HTML, image fetching or syntax highlighting plugins.
function document(text) {
  if (typeof text !== 'string' || Buffer.byteLength(text) > 256 * 1024 || !text.isWellFormed())
    throw new Error('Expected up to 256 KiB of valid publication text');
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (source.split('\n').some((line) => line.length > 8192))
    throw new Error('Publication line exceeds 8192 characters');
  return { source, tree: fromMarkdown(source) };
}

const userSections = new Set([
  'overview',
  'features',
  'getting-started',
  'examples',
  'requirements',
  'permissions',
]);

// Keep only excerpts for which CommonMark and the shared publication
// contract agree. Hidden/fenced headings and nested blocks cannot add a
// section. Even unknown top-level headings terminate an excerpt.
export function reviewReadme(text, parsed, { locale = 'en' } = {}) {
  const { source, tree } = document(text);
  const headings = tree.children.filter((node) => node.type === 'heading' && node.depth <= 2);
  const excerpts = new Map();
  for (const [i, heading] of headings.entries()) {
    if (heading.depth !== 2 || heading.children.length !== 1 || heading.children[0].type !== 'text') continue;
    const label = heading.children[0].value;
    const marker = /[ \t]+\{#([a-z-]+)\}$/.exec(label);
    if (locale !== 'en' && !marker) continue;
    const title = marker ? label.slice(0, marker.index) : label;
    const key = title.toLowerCase().replaceAll(' ', '-');
    const id = marker?.[1] ?? key;
    if (!userSections.has(id) || !title || (locale === 'en' && id !== key)) continue;
    const markdown = source.slice(heading.position.end.offset, headings[i + 1]?.position.start.offset).trim();
    excerpts.set(id, excerpts.has(id) ? null : { id, title, markdown });
  }

  const issues = [...parsed.issues];
  const sections = [];
  for (const { id, title, markdown } of parsed.sections) {
    const section = excerpts.get(id);
    if (section && section.title === title && section.markdown === markdown && markdown) {
      sections.push(section);
      excerpts.delete(id);
    } else {
      issues.push(`Unverified README section: ${id}`);
    }
  }
  return { sections, issues };
}

const picture = /\.(?:avif|gif|jpe?g|png|webp)$/i;
const documentName = /^(?:LICENSE|COPYING|NOTICE)$|\.(?:md|txt|json|ya?ml|swift|[cm]?[jt]s)$/i;

// Construct a GitHub viewer URL from validated path segments. Never resolve
// the input against the site origin or allow a URL to select a ref or host.
function viewer(path, root, file, image) {
  if (path.startsWith(root)) path = path.slice(root.length);
  const [name, fragment, ...rest] = path.split('#');
  if (rest.length || (!name && !fragment) || (image && !name)) return;
  const parts = (name || file).replace(/^\.\//, '').split('/');
  if (fragment) parts.push(fragment);
  try {
    for (const [index, raw] of parts.entries()) {
      const value = decodeURIComponent(raw);
      if (!/^[\p{L}\p{N}\p{M} _.-]+$/u.test(value) || value !== value.trim() || /^\.+$/.test(value)) return;
      parts[index] = value;
    }
  } catch {
    return;
  }
  const hash = fragment ? '#' + encodeURIComponent(parts.pop()) : '';
  const filename = parts.at(-1);
  if (!picture.test(filename) && (image || !documentName.test(filename))) return;
  return { href: root + parts.map(encodeURIComponent).join('/') + hash, filename };
}

function escape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// The only output accepted by PublishedMarkdown.astro's HTML sink. No
// attributes from the AST are copied. All tags below are fixed literals.
export function renderMarkdown(text, { repository, commit, file = 'README.md' }) {
  if (
    !/^Aides-Project\/comp-[a-z][a-z0-9_-]{0,63}$/.test(repository) ||
    !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit) ||
    !/^(?:README|CHANGELOG)(?:\.[a-z0-9-]+)?\.md$/i.test(file)
  )
    return '';
  const root = `https://github.com/${repository}/blob/${commit}/`;
  function render(node, depth = 0, inLink = false) {
    if (depth > 32) return '';
    const children = () =>
      node.children.map((child) => render(child, depth + 1, inLink || node.type === 'link')).join('');
    switch (node.type) {
      case 'root':
        return children();
      case 'heading':
        return `<h4>${children()}</h4>`;
      case 'paragraph':
        return `<p>${children()}</p>`;
      case 'text':
        return escape(node.value);
      case 'break':
        return '<br>';
      case 'emphasis':
        return `<em>${children()}</em>`;
      case 'strong':
        return `<strong>${children()}</strong>`;
      case 'inlineCode':
        return `<code>${escape(node.value)}</code>`;
      case 'code':
        return `<pre><code>${escape(node.value)}</code></pre>`;
      case 'blockquote':
        return `<blockquote>${children()}</blockquote>`;
      case 'list':
        return node.ordered ? `<ol>${children()}</ol>` : `<ul>${children()}</ul>`;
      case 'listItem':
        return `<li>${children()}</li>`;
      case 'linkReference':
        return children();
      case 'imageReference':
        return escape(node.alt || '');
      case 'image':
      case 'link': {
        // No remote image requests on page load. Keep the alt text and
        // offer an explicit same-commit preview under the existing CSP.
        const image = node.type === 'image';
        const target = viewer(node.url, root, file, image);
        const label = image ? escape(node.alt || target?.filename || '') : children();
        if (!target || inLink || !label) return label;
        return `<a href="${escape(target.href)}" rel="noreferrer nofollow">${label}</a>`;
      }
      default:
        return '';
    }
  }
  try {
    return render(document(text).tree);
  } catch {
    // Optional presentation data must not prevent a catalog withdrawal.
    return '';
  }
}

// The native catalog consumes plain text only. Drop markup, code blocks,
// images, link targets and raw HTML before applying the transport budget.
export function plainMarkdown(text) {
  function collect(node, depth = 0) {
    if (depth > 32) return '';
    switch (node.type) {
      case 'text':
      case 'inlineCode':
        return node.value;
      case 'break':
        return '\n';
      case 'root':
      case 'list':
      case 'listItem':
      case 'paragraph':
      case 'heading':
      case 'strong':
      case 'emphasis':
      case 'link':
      case 'linkReference':
      case 'blockquote':
        return node.children
          .map((child) => collect(child, depth + 1))
          .filter(Boolean)
          .join(['root', 'list', 'listItem', 'blockquote'].includes(node.type) ? '\n' : '');
      default:
        return '';
    }
  }
  try {
    return collect(document(text).tree).trim();
  } catch {
    return '';
  }
}
