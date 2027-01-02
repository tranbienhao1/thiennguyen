const { test, expect, assertBrowserClean, assertUsable } = require('./fixtures.cjs');

async function openSettings(page) {
  const trigger = page.locator('#settings-trigger:visible, #mobile-settings:visible').first();
  await assertUsable(trigger, 'settings trigger');
  await trigger.click();
  await assertUsable(page.locator('#settings-modal[open] #settings-panel'), 'settings panel');
}

async function openMobileSidebarIfNeeded(page) {
  const toggle = page.locator('#sidebar-toggle:visible');
  if (await toggle.count() && (await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
    await assertUsable(page.locator('#sidebar'), 'mobile sidebar');
  }
}

async function openSongsView(page) {
  await openMobileSidebarIfNeeded(page);
  const songs = page.locator('#sidebar .nav-link[data-view="songs"]:visible').first();
  await assertUsable(songs, 'Songs navigation');
  await songs.click();
  await expect(page.locator('#list-title')).toHaveText('My Songs');
  await expect(page.locator('#track-list')).toBeVisible();
}

async function readDriveCatalog(page) {
  return page.evaluate(async () => {
    const openRequest = indexedDB.open('nocturne-player');
    const db = await new Promise((resolve, reject) => {
      openRequest.onsuccess = () => resolve(openRequest.result);
      openRequest.onerror = () => reject(openRequest.error);
    });
    const entries = await new Promise((resolve, reject) => {
      const request = db.transaction('cloudCatalog', 'readonly').objectStore('cloudCatalog').getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    try { db.close(); } catch (_) {}
    return entries.map(entry => ({
      id: String(entry.id || ''),
      source: String(entry.source || ''),
      name: String(entry.name || entry.title || ''),
      title: String(entry.title || entry.name || ''),
      artist: String(entry.artist || ''),
      album: String(entry.album || ''),
      sampleRate: Number(entry.sampleRate) || 0,
      bitDepth: Number(entry.bitDepth) || 0,
      size: Number(entry.size) || 0,
      duration: Number(entry.duration) || 0,
      format: String(entry.format || '')
    }));
  });
}

async function readVirtualState(page) {
  return page.evaluate(() => {
    const list = document.querySelector('#track-list');
    const virtual = list && list._virtualTrackList;
    const tracks = virtual && Array.isArray(virtual.tracks) ? virtual.tracks : [];
    const groups = window.library && typeof window.library.groupTrackVersions === 'function'
      ? window.library.groupTrackVersions(tracks)
      : [];
    return {
      virtualCount: tracks.length,
      ids: tracks.map(track => String(track && track.id || '')),
      groupCount: groups.length,
      expandedVersionCount: groups.reduce((total, group) => total + group.versions.length, 0),
      multiGroups: groups.filter(group => group.versions.length > 1).map(group => ({
        key: String(group.key),
        primaryId: String(group.primary && group.primary.id || ''),
        count: group.versions.length,
        names: group.versions.map(track => String(track.name || track.title || ''))
      }))
    };
  });
}

async function expandEveryVersionGroup(page, versionGroups) {
  const initial = await readVirtualState(page);
  let expectedCount = initial.virtualCount;
  for (const group of versionGroups) {
    const index = await page.evaluate(groupKey => {
      const list = document.querySelector('#track-list');
      const tracks = list && list._virtualTrackList && list._virtualTrackList.tracks;
      if (!Array.isArray(tracks) || !window.library || typeof window.library.groupTrackVersions !== 'function') return -1;
      return tracks.findIndex(track => {
        const group = window.library.groupTrackVersions([track])[0];
        return group && String(group.key) === groupKey;
      });
    }, group.key);
    expect(index, `version group primary row for ${group.key}`).toBeGreaterThanOrEqual(0);
    await page.evaluate(rowIndex => {
      const list = document.querySelector('#track-list');
      list._virtualTrackList.scrollToIndex(rowIndex);
    }, index);
    const buttonIndex = await page.locator('button[data-version-action="toggle"]').evaluateAll((buttons, key) =>
      buttons.findIndex(button => button.getAttribute('data-version-key') === key), group.key);
    expect(buttonIndex, `visible version toggle for ${group.key}`).toBeGreaterThanOrEqual(0);
    await page.locator('button[data-version-action="toggle"]').nth(buttonIndex).click();
    expectedCount += group.count - 1;
    await expect.poll(async () => (await readVirtualState(page)).virtualCount, {
      timeout: 10_000,
      intervals: [50, 100, 250]
    }).toBe(expectedCount);
  }
}

async function materializeEveryVirtualRow(page) {
  return page.evaluate(() => {
    const list = document.querySelector('#track-list');
    const virtual = list && list._virtualTrackList;
    if (!virtual || !Array.isArray(virtual.tracks)) return { ids: [], rows: [] };
    const ids = new Set();
    const rows = new Map();
    for (let index = 0; index < virtual.tracks.length; index++) {
      virtual.scrollToIndex(index);
      list.querySelectorAll('.track-row[data-track-id]').forEach(row => {
        const id = row.getAttribute('data-track-id') || '';
        if (!id) return;
        ids.add(id);
        rows.set(id, {
          id,
          title: (row.querySelector('.track-title') && row.querySelector('.track-title').textContent || '').trim(),
          ariaLabel: row.getAttribute('aria-label') || ''
        });
      });
    }
    return { ids: Array.from(ids), rows: Array.from(rows.values()) };
  });
}

async function clickAndVerifyTrack(page, trackId, label) {
  const virtualIndex = await page.evaluate(id => {
    const list = document.querySelector('#track-list');
    const virtual = list && list._virtualTrackList;
    if (!virtual || !Array.isArray(virtual.tracks)) throw new Error('virtual track list is unavailable');
    const index = virtual.tracks.findIndex(track => String(track && track.id || '') === id);
    if (index < 0) throw new Error(`track is not in the rendered list: ${id}`);
    virtual.scrollToIndex(index);
    return index;
  }, trackId);
  const row = page.locator(`#track-list .track-row[data-track-id="${trackId}"]`).first();
  await assertUsable(row, `audio row ${label}`);
  // Click the non-interactive cover area so the delegated row handler is used.
  // Clicking the row center can land on the nested artist/album link and only navigate metadata.
  const playTarget = row.locator('.track-art').first();
  let clicked = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    await page.evaluate(index => {
      const list = document.querySelector('#track-list');
      if (list && list._virtualTrackList) list._virtualTrackList.scrollToIndex(index);
    }, virtualIndex);
    await page.waitForTimeout(120);
    const box = await playTarget.boundingBox();
    if (box && box.width > 0 && box.height > 0) {
      await expect(playTarget, `play target ${label}: visible`).toBeVisible();
      await expect(playTarget, `play target ${label}: enabled`).toBeEnabled();
      await playTarget.click();
      clicked = true;
      break;
    }
  }
  expect(clicked, `play target ${label}: has a stable clickable box`).toBe(true);
  await expect.poll(async () => page.evaluate(id => ({
    currentId: String(document.querySelector('#track-list .track-row.active') && document.querySelector('#track-list .track-row.active').getAttribute('data-track-id') || ''),
    title: String(document.querySelector('#now-title') && document.querySelector('#now-title').textContent || ''),
    source: String(document.querySelector('#audio') && document.querySelector('#audio').getAttribute('src') || '')
  })), { timeout: 20_000, intervals: [100, 250, 500] }).toMatchObject({ currentId: trackId });
  await expect(page.locator('#audio')).toHaveAttribute('src', /.+/, { timeout: 20_000 });
}

test('real Google Drive fixture exposes and plays every returned audio file', async ({ page, evidence }, testInfo) => {
  testInfo.setTimeout(process.env.NOCTURNE_PLAY_EVERY_FILE === '0' ? 900_000 : 3_600_000);
  if (!process.env.NOCTURNE_STORAGE_STATE) {
    throw new Error('BLOCKED: set NOCTURNE_STORAGE_STATE after completing manual Google authorization.');
  }

  await page.goto('./?e2e=drive-fixtures', { waitUntil: 'domcontentloaded' });
  const authSnapshot = await page.evaluate(() => ({
    tokenPresent: Boolean(localStorage.getItem('nocturne-google-token')),
    clientConfigured: Boolean(localStorage.getItem('nocturne-google')),
    accountPresent: Boolean(localStorage.getItem('nocturne-google-account')),
    tokenExpires: Number(localStorage.getItem('nocturne-google-token-expires') || 0)
  }));
  expect(authSnapshot.tokenPresent, 'real Drive access token in browser state').toBe(true);
  expect(authSnapshot.clientConfigured, 'Google OAuth client configuration in browser state').toBe(true);
  expect(authSnapshot.tokenExpires, 'Google Drive access token expiry is present').toBeGreaterThan(Date.now());

  const initialCount = Number((await page.locator('#all-count').innerText()).replace(/[^0-9]/g, '')) || 0;
  const initialGoogleState = await page.locator('#google-state').innerText();
  const forceFullResync = process.env.NOCTURNE_FORCE_FULL_RESYNC === '1';
  if (forceFullResync || initialCount === 0 || !/đồng bộ/i.test(initialGoogleState)) {
    await openSettings(page);
    const resync = page.locator('#settings-modal[open] #google-full-resync');
    await assertUsable(resync, 'Google Drive full resync');
    await resync.click();
    await expect.poll(async () => page.locator('#google-state').innerText(), {
      timeout: 720_000,
      intervals: [1_000, 2_000, 5_000]
    }).toMatch(/đồng bộ|kết nối|sẵn sàng|Google Drive · \d+ bài/i);
    await page.locator('#close-settings').click();
  }

  await openSongsView(page);
  const googleSource = page.locator('.source-btn[data-source="google"]:visible').first();
  if (await googleSource.count()) {
    await assertUsable(googleSource, 'Google Drive source filter');
    await googleSource.click();
  } else {
    const mobileSource = page.locator('#source-filter:visible').first();
    await assertUsable(mobileSource, 'Google Drive mobile source filter');
    await mobileSource.selectOption('google');
  }
  await expect(page.locator('#source-filter')).toHaveValue('google');
  await expect(page.locator('#track-list .track-row').first()).toBeVisible({ timeout: 60_000 });

  const catalog = await readDriveCatalog(page);
  expect(catalog.length, 'all real Drive catalog entries').toBeGreaterThan(0);
  expect(new Set(catalog.map(track => track.id)).size, 'Drive catalog IDs are unique').toBe(catalog.length);
  expect(catalog.every(track => track.id.startsWith('google:')), 'every catalog entry is Google Drive').toBe(true);
  expect(catalog.every(track => track.name.length > 0), 'every catalog entry has a filename').toBe(true);

  const beforeExpand = await readVirtualState(page);
  const versionSummary = await page.evaluate(entries => {
    const groups = window.library && typeof window.library.groupTrackVersions === 'function'
      ? window.library.groupTrackVersions(entries)
      : [];
    return {
      groupCount: groups.length,
      expandedCount: groups.reduce((total, group) => total + group.versions.length, 0),
      multiGroups: groups.filter(group => group.versions.length > 1).map(group => ({
        key: String(group.key),
        primaryId: String(group.primary && group.primary.id || ''),
        count: group.versions.length,
        names: group.versions.map(track => String(track.name || track.title || ''))
      }))
    };
  }, catalog);
  const versionGroups = versionSummary.multiGroups;
  expect(versionSummary.expandedCount, 'collapsed version groups still account for every catalog file').toBe(catalog.length);
  expect(versionSummary.groupCount, 'catalog grouping count matches collapsed primary rows').toBe(beforeExpand.virtualCount);
  expect(beforeExpand.virtualCount, 'rendered primary rows before expanding versions').toBe(beforeExpand.groupCount);
  await expandEveryVersionGroup(page, versionGroups);
  const afterExpand = await readVirtualState(page);
  expect(afterExpand.virtualCount, 'all version rows after expanding every duplicate group').toBe(catalog.length);
  expect(new Set(afterExpand.ids).size, 'rendered Drive row IDs are unique').toBe(catalog.length);
  expect(new Set(afterExpand.ids), 'rendered Drive IDs match the catalog').toEqual(new Set(catalog.map(track => track.id)));

  const materialized = await materializeEveryVirtualRow(page);
  expect(materialized.ids.length, 'every virtualized row was materialized by scrolling').toBe(catalog.length);
  expect(new Set(materialized.ids), 'every catalog file has a real rendered row').toEqual(new Set(catalog.map(track => track.id)));
  expect(materialized.rows.every(row => row.title.length > 0), 'every rendered Drive row has a visible title').toBe(true);

  await testInfo.attach('google-drive-files-observed', {
    body: JSON.stringify({
      authSnapshot,
      catalogCount: catalog.length,
      primaryRowsBeforeExpansion: beforeExpand.virtualCount,
      duplicateVersionGroups: versionGroups.length,
      renderedRowsAfterExpansion: afterExpand.virtualCount,
      materializedRows: materialized.rows
    }, null, 2),
    contentType: 'application/json'
  });

  const playbackTracks = afterExpand.ids;
  if (process.env.NOCTURNE_PLAY_EVERY_FILE !== '0') {
    const startIndex = Math.max(0, Number(process.env.NOCTURNE_PLAY_START_INDEX) || 0);
    const requestedCount = Number(process.env.NOCTURNE_PLAY_COUNT);
    const endIndex = Number.isFinite(requestedCount) && requestedCount > 0
      ? Math.min(playbackTracks.length, startIndex + Math.floor(requestedCount))
      : playbackTracks.length;
    for (let index = startIndex; index < endIndex; index++) {
      const trackId = playbackTracks[index];
      await clickAndVerifyTrack(page, trackId, `${index + 1}/${playbackTracks.length} ${trackId}`);
    }
  }

  assertBrowserClean(evidence, 'Google Drive catalog, virtual rows, and playback');
});


