const { test, expect, assertBrowserClean, assertUsable } = require('./fixtures.cjs');

test.describe('public Lyric Editor duration alignment', () => {
  test('UPG-17 warns on [length:] drift and normalizes from the editor UI', async ({ page, evidence }) => {
    const response = await page.goto('./?e2e=lyrics-editor-duration', { waitUntil: 'domcontentloaded' });
    expect(response?.status(), 'public HTTP status').toBe(200);
    await page.waitForFunction(() => Boolean(window.LyricsEditorUI && typeof window.LyricsEditorUI.openEditor === 'function'));

    await page.evaluate(() => {
      window.LyricsEditorUI.openEditor(
        { id: 'e2e-duration', title: 'Duration Demo', artist: 'Playwright', duration: 184 },
        { lyricsText: '[length:03:00]\n[00:01.00]One line' }
      );
    });

    const warning = page.locator('#lyrics-editor-duration-warning');
    const warningText = page.locator('#lyrics-editor-duration-warning-text');
    const normalizeButton = page.locator('#lyrics-editor-duration-normalize-btn');
    await expect(warning).toHaveAttribute('data-status', 'mismatch');
    await expect(warning).toBeVisible();
    await expect(warningText).toContainText('ngắn hơn AudioBuffer');
    await assertUsable(normalizeButton, 'duration normalize button');

    await normalizeButton.click();
    await expect(warning).toHaveAttribute('data-status', 'aligned');
    await expect(normalizeButton).toBeHidden();
    const normalized = await page.evaluate(() => ({
      length: window.LyricsEditorUI.editorState.metadata.length,
      durationMs: window.LyricsEditorUI.editorState.metadata.duration_ms
    }));
    expect(normalized).toEqual({ length: '03:04.00', durationMs: 184000 });

    await page.evaluate(() => window.LyricsEditorUI.closeEditor());
    assertBrowserClean(evidence, 'public lyric editor duration alignment');
  });
});
