import { expect, test } from '@playwright/test';
import { renderMarkdown } from '../../scripts/published-markdown.mjs';

test('repository examples stay passive when site interactions load', async ({ page }) => {
  // Exercise the site scripts even when the offline catalog is empty. The
  // fixture exists only in this browser response, never in the public build.
  const markdown = [
    '[Install](aides://install/example)',
    '![Remote](https://example.invalid/image.png)',
    '![Preview](images/shot.png)',
    '',
    '~~~',
    'sample output',
    '~~~',
  ].join('\n');
  const repository = 'Aides-Project/comp-example';
  const commit = 'b'.repeat(64);
  const html = renderMarkdown(markdown, { repository, commit });
  await page.route('/developers/getting-started', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      '</main>',
      `<div class="published-markdown">${html}</div></main>`,
    );
    await route.fulfill({ response, body });
  });
  await page.goto('/developers/getting-started');
  await expect(page.locator('.code-block button').first()).toBeVisible();
  const section = page.locator('.published-markdown');
  await expect(section.locator('pre')).toHaveText('sample output');
  await expect(section.locator('button,img,script,[data-copy]')).toHaveCount(0);
  await expect(section.locator('a')).toHaveAttribute(
    'href',
    `https://github.com/${repository}/blob/${commit}/images/shot.png`,
  );
});
