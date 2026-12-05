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
  const tag = process.argv[2] || 'v3.9.105';
  const name = process.argv[3] || `Nocturne ${tag} (P0 Play/Pause Matrix, AutoEQ/Crossfeed/Bit-Perfect Route Parity, Multi-Format .lrc & Embedded Lyrics, Album Art Cache-Busting & Offline Slice Prefetch)`;
  const notesFile = process.argv[4];
  const bodyText = (notesFile && fs.existsSync(notesFile))
    ? fs.readFileSync(notesFile, 'utf8')
    : `### Nocturne ${tag} (versionCode 159) — P0 Play/Pause Matrix Across API 26–35+ & Web, EQ/AutoEQ/Crossfeed & Bit-Perfect Route Parity, Multi-Format Lyrics & Album Art Cache-Busting

#### 1. P0 Play/Pause Matrix Across Android API 26–35+ & Web (\`MainActivity.java\`, \`NocturnePlaybackService.java\`, \`index.html\`)
- Fixed touch/ghost-click double-toggling across \`#play-button\`, \`#room-play\`, \`#mini-play\`, and \`#fullscreen-play-btn\` with document capture ghost guard, \`attachReliableTransportTap\` ordering, \`.footer-center-controls\` \`z-index: 30\` stacking, \`touch-action: manipulation\`, and responsive mobile breakpoint sidebar collapse on resize.
- Enforced single native \`MediaSession\` ownership on Android hosts (clearing WebView \`navigator.mediaSession\`), eliminated \`AudioFocus\` self-stealing on Bit-Perfect -> Web Audio/DSD handoffs, added \`!isActive()\` + dead-\`AudioTrack\` recovery in \`BitPerfectAudioPlayer.resume()\`, deduplicated synthetic \`downTime <= 0L\` media keys with unified \`450ms\` transport throttling, and hardened \`NocturnePlaybackService\` across API 26–30 and API 31–35+.

#### 2. R1: AutoEQ Modal Dispatch, Crossfeed, Bit-Perfect Unity Bypass & USB/3.5mm/BT Route Settle (\`autoeq-cue.js\`, \`MainActivity.java\`, \`index.html\`)
- Fixed AutoEQ modal Apply dispatch with Chromium 74 \`document.createEvent('Event')\` fallback and \`window.applyAutoEqProfile\` fallback.
- Preserved volume \`0\` cleanly in \`applyBitPerfectMode\` with strict \`1.0\` unity bypass and intact \`state.crossfeedNodes.output.connect(state.context.destination)\`, updated suspended \`AudioContext\` filter/gain \`.value\` directly, throttled native seeks to \`75ms\`, bound \`STREAM_MUSIC\` volume control on API 26–30 and API 31–35+, and added \`45ms\` USB DAC settle retry in \`rebuildAudioTrackWith16BitFallback\`.

#### 3. R2 & M3 Verification: Multi-Format \`.lrc\`/Embedded Lyrics, Album Art Cache-Busting, Offline Prefetch & Full Regression Parity (\`lyrics-utils.js\`, \`library-utils.js\`, \`MainActivity.java\`, \`index.html\`, \`test/v3-9-105-*.test.cjs\`)
- Extended \`parseLrc\` with UTF-8 BOM, CR-only line endings, \`[offset:+/-ms]\` timestamp shifting/sorting, and re-entrant tag parsing; added SAF/sibling \`.lrc\`/\`.lyricsfile\`/\`.txt\`, FLAC Vorbis, MP4 \`©lyr\`, and ID3v2 SYLT/USLT extraction in \`MainActivity.java\`.
- Added synchronous \`localStorage\` flush for forced/version-busted \`syncAlbumCoversImmediate\` updates, \`invalidateCloudTrackContent\` cloud re-sync purge (preserving manual/cloud-sidecar lyrics), offline \`< 2MB\` cached slice acceptance, and bounded prefetch backoff/yield controls verified across unit tests and live Chrome CDP E2E.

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
