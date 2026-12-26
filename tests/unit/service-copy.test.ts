import { expect, it, vi } from 'vitest';
import { presentation } from '../../src/lib/marketplace';
import { installLink, requiresPreview, type Component } from '../../src/lib/delivery';
import { serviceBinding } from '../../scripts/service-copy.mjs';

const bindings = vi.hoisted(() => ({}) as Record<string, unknown>);
vi.mock('../../scripts/service-copy-keys.json', () => ({ default: bindings }));

const item: Component = {
  id: 'stripe',
  name: 'Stripe',
  description: 'Published description',
  category: 'finance',
  repository: 'Aides-Project/comp-stripe',
  ownerID: 368857922,
  repositoryID: 7,
  version: '1.0.0',
  minAidesVersion: '0.8.3',
  filename: 'stripe-1.0.0.zip',
  size: 1,
  digest: 'a'.repeat(64),
  commit: 'b'.repeat(64),
  entries: [],
  capabilities: [],
};

it('shares reviewed service limits with the listing and detail while retaining publication copy', () => {
  expect(presentation(item, 'en').accountNote).toBe('');
  const { key, identity, text } = serviceBinding(item)!;
  bindings[key] = { identity, text };
  expect(presentation(item, 'en')).toMatchObject({
    description: item.description,
    accountNote: expect.stringContaining('sandbox'),
  });
  expect(presentation(item, 'zh').accountNote).toContain('受限测试密钥');
  expect(presentation({ ...item, repositoryID: 42 }, 'en').accountNote).toBe('');
  expect(
    presentation(item, 'zh', { presentation: { stripe: { history: [{ ...item, withdrawn: true }] } } })
      .accountNote,
  ).toBe('');
});

it('keeps 0.8.3 presentation separate from native review authorization', () => {
  const source = {
    installEnabled: true,
    catalog: { schemaVersion: 2, revision: 2, issuedAt: '', expiresAt: '', entries: [item] },
  };
  expect(requiresPreview(item.minAidesVersion, [{ version: '0.8.2' }])).toBe(true);
  expect(requiresPreview(item.minAidesVersion, [{ version: '0.8.3' }])).toBe(false);
  expect(installLink(item.id, source, '0.8.2')).toBeUndefined();
  expect(installLink(item.id, source, null)).toBeUndefined();
  expect(installLink(item.id, { ...source, installEnabled: false }, '0.8.3')).toBeUndefined();
  expect(installLink(item.id, source, '0.8.3')).toBe('aides://install/stripe');
});
