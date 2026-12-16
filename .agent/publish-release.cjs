'use strict';

const fs = require('fs');
const https = require('https');
const { execSync } = require('child_process');

function getGitToken() {
  const input = 'protocol=https\nhost=github.com\n\n';
  const out = execSync('git credential fill', { input, encoding: 'utf8' });
  for (const line of out.split('\n')) {
    if (line.startsWith('password=')) {
      return line.substring('password='.length).trim();
    }
  }
  throw new Error('No password in git credential output');
}

function requestJson(options, data) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(json || body);
        } else {
          const err = new Error(`HTTP ${res.statusCode}: ${body}`);
          err.statusCode = res.statusCode;
          err.body = body;
          reject(err);
        }
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function uploadAsset(uploadUrl, token, filePath, assetName) {
  const fileBuf = fs.readFileSync(filePath);
  const cleanUrl = uploadUrl.replace(/\{.*?\}$/, '') + `?name=${encodeURIComponent(assetName)}`;
  const parsed = new URL(cleanUrl);

  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': fileBuf.length,
        'User-Agent': 'Nocturne-Release-Agent',
        'Accept': 'application/vnd.github+json'
      }
    }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(body); } catch (_) {}
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(json || body);
        } else {
          reject(new Error(`Asset upload HTTP ${res.statusCode}: ${body}`));
        }
      });
    });
    req.on('error', reject);
    req.write(fileBuf);
    req.end();
  });
}

async function main() {
  const token = getGitToken();
  const repo = 'tranbienhao1/thiennguyen';
  const tag = process.argv[2] || 'v3.9.106';
  const name = process.argv[3] || `Nocturne ${tag} (Virtualized 1,270+ Track Rendering, iTunes/Drive CORS Storm Elimination, MSAL CDN & UI Routing/Responsive Fixes)`;
  const notesFile = process.argv[4];
  const bodyText = (notesFile && fs.existsSync(notesFile))
    ? fs.readFileSync(notesFile, 'utf8')
    : `### Nocturne ${tag} (versionCode 160) — Virtualized Large-Library Performance, Zero CORS/429 Fetch Storms, MSAL CDN/UI Routing & Responsive Accessibility Polish

#### 1. R1: Large-Library 1,270+ Track Virtualization & Coalesced Rendering (\`virtual-scroll.js\`, \`index.html\`)
- Dynamically re-validated \`VirtualTrackList.getScrollTarget()\` across \`< 1024px\` / \`>= 1024px\` layout transitions with viewport-clamped \`getScrollState()\`, delegated \`[data-annotation-track-id]\` clicks, and \`referrerpolicy="no-referrer"\` on track cover images.
- Guarded legacy \`querySelectorAll\` listener loops behind \`!isVirtualized\`, cleared \`_virtualTrackList\` and \`trackRowsSignature\` when switching away from \`My Songs\`, cached \`buildLibraryCollections(state.tracks)\`, moved \`Intl.Collator\` construction inside \`renderTrackRows\`, coalesced background \`scheduleTrackRender()\` updates, and prevented redundant filter DOM rebuilds in \`enrichCloudTrack()\`.

#### 2. R2: Eliminate iTunes & \`lh3.googleusercontent.com\` CORS/403/429 Fetch Storms (\`library-tools.js\`, \`metadata-utils.js\`, \`index.html\`)
- Skipped browser \`fetch()\` calls against \`lh3.googleusercontent.com\` in \`googleThumbnail()\` and \`fetchCloudImageCandidateDataUrl()\`, returning direct URLs for \`<img referrerpolicy="no-referrer">\` rendering.
- Added a shared iTunes Search API circuit-breaker with exponential cooldown backoff on HTTP \`403\`/\`429\`/CORS failures, bounded-TTL negative query caching, \`onlineArtActive < 1\` concurrency cap, and active playback-loading yield in \`pumpOnlineArtQueue()\`.

#### 3. R3 & R4: Auth/CDN, Routing, Responsive Layout & A11y Polish (\`index.html\`, \`MainActivity.java\`)
- Replaced dead \`alcdn.msauth.net\` MSAL v2.38.3 script with live \`cdn.jsdelivr.net/npm/@azure/msal-browser@2.39.0/lib/msal-browser.min.js\`, added \`unpkg.com\` fallback + offline intercept in \`MainActivity.java\`, exposed \`window.toggleZoneModal\`, fixed \`#header-eq-btn\` single-click toggling, added dedicated \`data-view="radio"\` Live Radio panel, and unified Home/Albums count parity.
- Fixed \`#sidebar-toggle\` visibility at \`768x1024\`, inline \`#search\` bounds at \`640x360\`, Settings modal header spacing, non-occluding bottom-right \`#update-banner\` positioning, single \`<main>\` / \`<h1>\` landmarks, and descriptive transport \`aria-label\` attributes.
- Preserved full Old/New Android compatibility across **API 26–30** (FiiO M11S / Android 10 / strict ES2019 Chromium 74 WebView) and **API 31–35+** (Scoped Storage, \`AudioMixerAttributes\` Bit-Perfect routing, \`RECEIVER_NOT_EXPORTED\`, and Doze resilience).

#### Tệp đính kèm:
- **Nocturne-Android.apk**`;

  const headers = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'Nocturne-Release-Agent',
    'Content-Type': 'application/json'
  };

  let release = null;
  try {
    release = await requestJson({
      hostname: 'api.github.com',
      path: `/repos/${repo}/releases/tags/${tag}`,
      method: 'GET',
      headers
    });
    console.log(`Found existing release: ${release.id}`);
  } catch (err) {
    if (err.statusCode !== 404) throw err;
  }

  if (release) {
    console.log(`Updating release ${release.id}...`);
    release = await requestJson({
      hostname: 'api.github.com',
      path: `/repos/${repo}/releases/${release.id}`,
      method: 'PATCH',
      headers
    }, JSON.stringify({ name, body: bodyText }));
  } else {
    console.log(`Creating release ${tag}...`);
    release = await requestJson({
      hostname: 'api.github.com',
      path: `/repos/${repo}/releases`,
      method: 'POST',
      headers
    }, JSON.stringify({
      tag_name: tag,
      target_commitish: 'main',
      name,
      body: bodyText,
      draft: false,
      prerelease: false
    }));
    console.log(`Created release: ${release.id}`);
  }

  // Check and delete existing asset if present
  if (Array.isArray(release.assets)) {
    for (const asset of release.assets) {
      if (asset.name === 'Nocturne-Android.apk') {
        console.log(`Deleting existing asset ${asset.id}...`);
        await requestJson({
          hostname: 'api.github.com',
          path: `/repos/${repo}/releases/assets/${asset.id}`,
          method: 'DELETE',
          headers
        });
      }
    }
  }

  const apkPath = 'C:\\Users\\thien\\Downloads\\Nocturne-Android.apk';
  console.log(`Uploading ${apkPath} (${fs.statSync(apkPath).size} bytes)...`);
  const uploaded = await uploadAsset(release.upload_url, token, apkPath, 'Nocturne-Android.apk');
  console.log(`Upload complete! Download URL: ${uploaded.browser_download_url}`);
}

main().catch(err => {
  console.error('Publish error:', err);
  process.exit(1);
});
