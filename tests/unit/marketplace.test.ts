import { expect, it } from 'vitest';
import { entryLabel } from '../../src/lib/marketplace';

it('labels each entry type in both languages', () => {
  const kinds = ['connector', 'skill', 'view', 'widget'];
  expect(kinds.map((kind) => entryLabel(kind, 'zh'))).toEqual(['连接器', '技能', '视图', '小组件']);
  expect(kinds.map((kind) => entryLabel(kind, 'en'))).toEqual(['Connector', 'Skill', 'View', 'Widget']);
});
