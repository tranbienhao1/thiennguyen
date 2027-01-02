Warning: truncated output (original token count: 315323)
... 212715 bytes omitted ...

'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof root === 'object' && root !== null) {
    root.NocturneLibrary = api;
    if (!root.library) root.library = api;
    else if (typeof root.library === 'object') Object.assign(root.library, api);
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  const UNKNOWN_ARTIST = 'Nghệ sĩ không xác định';
  const UNKNOWN_ALBUM = '—';
  const normalize = value => String(value != null ? value : '').replace(/\s+/gu, ' ').trim();
  const metadataKey = value => normalize(value).normalize('NFKC').toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/gu, '').replace(/đ/gu, 'd');
  const PLACEHOLDERS = new Set(['', '-', '—', '?', 'unknown', 'unknown artist', 'unknown album', 'n/a', 'na', 'none', 'null', '(unknown)']);

  function cleanMetadataValue(value, fallback = '') {
    const cleaned = normalize(value);
    return PLACEHOLDERS.has(metadataKey(cleaned)) ? fallback : cleaned;
  }

  function stripTrackPrefix(value) {
    return normalize(value).replace(/^(?:(?:cd|disc|disk)\s*\d+\s*[-_. ]+)?\d{1,3}\s*[-–—._]\s*/i, '').trim();
  }

  function firstMetadataValue(...values) {
    for (const value of values) {
      const candidate = Array.isArray(value) ? value[0] : value && typeof value === 'object' ? value.text || value.value || value.name || value.no || value.number : value;
      const cleaned = cleanMetadataValue(candidate, '');
      if (cleaned) return cleaned;
    }
    return '';
  }

  function stripMatchingTrackNumber(value, trackNumber) {
    const candidate = Array.isArray(trackNumber) ? trackNumber[0] : trackNumber && typeof trackNumber === 'object' ? trackNumber.text || trackNumber.value || trackNumber.no || trackNumber.number : trackNumber;
    const m38 = String(candidate != null ? candidate : '').match(/\d+/); const number = m38 ? m38[0] : undefined;
    if (!number) return normalize(value);
    return normalize(value).replace(/^(\d{1,3})(?=\s|[-–—._])(?:\s*[-–—._]\s*|\s+)/, (prefix, digits) => Number(digits) === Number(number) ? '' : prefix);
  }

  function stripLeadingTrackNumber(value) {
    const text = normalize(value).replace(/^0\d{1,2}(?:\s+|[-_.\s]\s*)/, '');
    return stripTrackPrefix(text);
  }

  function primaryArtistName(value, fallback = UNKNOWN_ARTIST, trackNumber = '') {
    let text = stripLeadingTrackNumber(stripMatchingTrackNumber(value, trackNumber));
    if (!text) return fallback;
    text = text.replace(/\s*[[(]\s*(?:feat\.?|ft\.?|featuring|with|w\/|cùng(?:\s+với)?|với|hợp\s+tác|duet(?:\s+with)?|prod\.?(?:\s+by)?|produced\s+by|starring|pres\.?|presents?)\b[^)\]]*[)\]]/gi, '').trim();
    const dotCollab = text.search(/\s+(?:feat\.|ft\.|vs\.|pres\.|prod\.)\s*/i);
    if (dotCollab > 0) text = text.slice(0, dotCollab).trim();
    const collaboration = text.search(/\s+(?:feat|ft|featuring|with|w\/|vs|versus|cùng\s+với|cùng|với|hợp\s+tác\s+cùng|hợp\s+tác|hòa\s+giọng|presents|present|starring|produced\s+by)\s+/i);
    if (collaboration > 0) text = text.slice(0, collaboration).trim();
    const duet = text.search(/\s+[x×&+]\s+/i);
    if (duet > 0) text = text.slice(0, duet).trim();
    const and = text.search(/\s+(?:and|và)\s+/i);
    if (and > 0) text = text.slice(0, and).trim();
    const spacedDash = text.search(/\s+[–—-]\s+/);
    if (spacedDash > 0) text = text.slice(0, spacedDash).trim();
    let first = String(text.split(/\s*(?:[,;|\\、，；·•]|\s+\/\s+)\s*/)[0] || '').trim();
    if (first.indexOf('/') > 0 && !/^[a-z0-9]{1,3}\/[a-z0-9]{1,3}$/i.test(first)) {
      first = first.split('/')[0].trim();
    }
    const cleaned = cleanMetadataValue(stripLeadingTrackNumber(first), '');
    return cleaned || fallback;
  }

  function primaryAlbumName(value, fallback = UNKNOWN_ALBUM) {
    return cleanMetadataValue(stripLeadingTrackNumber(value), fallback);
  }

  const ROMAN_DISC_MAP = {
    I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10
  };

  function parseDiscSubfolderInfo(name) {
    if (name == null || name === '') return { isDiscFolder: false, discNumber: null, label: '' };
    const clean = normalize(name);
    if (!clean) return { isDiscFolder: false, discNumber: null, label: '' };
    if (/^(?:vol(?:ume)?|part)\b[^:]*:/i.test(clean)) {
      return { isDiscFolder: false, discNumber: null, label: clean };
    }
    const m = clean.match(/^(cd|disc|disk|sacd|side|vol(?:ume)?|part|dvd|bd)\s*[-_.#]?\s*(0*\d{1,2}|[a-d]|[ivx]{1,4})(?=$|[\s\-_.:,()[\]/])(.*)$/i);
    if (!m) return { isDiscFolder: false, discNumber: null, label: clean };
    const prefix = m[1].toLowerCase();
    const tok = m[2];
    const rest = m[3] || '';
    if (/^[a-z]+$/i.test(tok) && /^-[a-z]/i.test(rest)) {
      return { isDiscFolder: false, discNumber: null, label: clean };
    }
    if ((prefix === 'vol' || prefix === 'volume' || prefix === 'part') && /^\s*[-–—]/.test(rest)) {
      if (!/^\s*[-–—]\s*(?:bonus|disc|cd|side|part|extra|extras|live|demo|demos|instrumental|acoustic|edition|of\b|\d+|[ivx]+)\b/i.test(rest)) {
        return { isDiscFolder: false, discNumber: null, label: clean };
      }
    }
    let discNumber = null;
    if (/^\d+$/.test(tok)) {
      const n = parseInt(tok, 10);
      if (n >= 1 && n <= 99) discNumber = n;
    } else if (/^[a-d]$/i.test(tok)) {
      discNumber = 'ABCD'.indexOf(tok.toUpperCase()) + 1;
    } else {
      const rom = ROMAN_DISC_MAP[tok.toUpperCase()];
      if (rom) discNumber = rom;
    }
    if (!discNumber) return { isDiscFolder: false, discNumber: null, label: clean };
    return { isDiscFolder: true, discNumber: discNumber, label: clean };
  }

  function stripAlbumDiscSuffix(albumName) {
    const clean = normalize(albumName);
    if (!clean) return '';
    const discCore = '(?:cd|disc|disk|sacd|side|vol(?:ume)?|part|dvd|bd)\\s*[-_.#]?\\s*(?:0*\\d{1,2}|[a-d]|[ivx]{1,4})(?:\\s*(?:of|\\/)\\s*(?:0*\\d{1,2}|[ivx]{1,4}))?(?:\\s*[-_–—:]\\s*[^)\\]]+)?';
    const bracketRe = new RegExp('\\s*(?:\\(' + discCore + '\\)|\\[' + discCore + '\\])\\s*$', 'i');
    const dashRe = new RegExp('\\s*(?:[-–—]+|,)\\s*' + discCore + '\\s*$', 'i');
    let out = clean;
    let prev = '';
    while (out !== prev) {
      prev = out;
      out = out.replace(bracketRe, '').replace(dashRe, '').trim();
    }
    return out || clean;
  }

  function decodeSafDocRelativePath(uri) {
    if (typeof uri !== 'string' || !uri) return '';
    const trimmed = uri.trim();
    if (!/^content:\/\//i.test(trimmed)) return '';
    const noQuery = trimmed.split(/[?#]/)[0];
    const docMarker = '/document/';
    const docIdx = noQuery.lastIndexOf(docMarker);
    if (docIdx === -1) return '';
    let docId = noQuery.slice(docIdx + docMarker.length);
    if (!docId) return '';
    try {
      docId = decodeURIComponent(docId.replace(/%(?![0-9a-fA-F]{2})/g, '%25'));
    } catch (_) {
      return '';
    }
    docId = docId.replace(/\\/g, '/');
    const colonIdx = docId.indexOf(':');
    if (colonIdx >= 0 && docId.slice(0, colonIdx).indexOf('/') === -1) {
      docId = docId.slice(colonIdx + 1);
    }
    return docId.replace(/^\/+/, '').replace(/\/+$/, '');
  }

  function parseFilenameMetadata(filename, trackNumber = '') {
    const pathParts = normalize(filename).replace(/\\/g, '/').split('/').filter(Boolean);
    const originalName = pathParts.pop() || '';
    const rawBaseName = originalName.replace(/\.[^.]+$/, '');
    const trackNumberCandidate = Array.isArray(trackNumber) ? trackNumber[0] : trackNumber && typeof trackNumber === 'object' ? trackNumber.text || trackNumber.value || trackNumber.no || trackNumber.number : trackNumber;
    const m72 = String(trackNumberCandidate != null ? trackNumberCandidate : '').match(/\d+/); const taggedTrackNumber = (m72 && m72[0]) || '';
    const numberedBaseName = stripMatchingTrackNumber(rawBaseName, trackNumber);
    const baseName = numberedBaseName === rawBaseName ? stripTrackPrefix(rawBaseName) : numberedBaseName;
    const parts = baseName.split(/\s+[–—-]\s+/).map(stripTrackPrefix).filter(Boolean);
    const hasOuterTrackPrefix = /^(?:0\d{1,2})(?:\s+|[-_.\s]\s*)/.test(rawBaseName);
    const numberedArtistPrefix = parts[0] && parts[0].match(/^(1[0-9]|2[0-4])\s+(?=\S)/);
    if (parts.length >= 2 && !hasOuterTrackPrefix && numberedArtistPrefix && (!taggedTrackNumber || Number(numberedArtistPrefix[1]) === Number(taggedTrackNumber))) {
      parts[0] = parts[0].slice(numberedArtistPrefix[0].length);
    }
    const metadataFolders = pathParts.filter(part => !parseDiscSubfolderInfo(part).isDiscFolder);
    const folderArtist = metadataFolders.length >= 2 ? primaryArtistName(metadataFolders[metadataFolders.length - 2], '') : '';
    const folderAlbum = metadataFolders.length >= 2 ? primaryAlbumName(metadataFolders[metadataFolders.length - 1], '') : '';
    if (parts.length >= 2) {
      const title = cleanMetadataValue(parts[parts.length - 1], 'Bài hát không tên');
      return {
        title,
        artist:primaryArtistName(parts[0], folderArtist || UNKNOWN_ARTIST),
        album:parts.length > 2 ? primaryAlbumName(parts.slice(1, -1).join(' - '), folderAlbum || UNKNOWN_ALBUM) : (folderAlbum || UNKNOWN_ALBUM)
      };
    }
    return {
      title:cleanMetadataValue(baseName, 'Bài hát không tên'),
      artist:folderArtist || UNKNOWN_ARTIST,
      album:folderAlbum || UNKNOWN_ALBUM
    };
  }

  function resolveTrackMetadata(tags = {}, fallback = {}) {
    const fallbackMetadata = {
      title: cleanMetadataValue(fallback.title, 'Bài hát không tên'),
      artist: primaryArtistName(fallback.artist),
      album: primaryAlbumName(fallback.album)
    };
    const trackRaw = firstMetadataValue(
      tags.track, tags.tracknumber, tags.trackNumber, tags.TRACKNUMBER, tags.TRCK, tags.TRK, tags.trkn,
      fallback.trackNumber, fallback.track
    );
    const discRaw = firstMetadataValue(
      tags.disc, tags.discnumber, tags.discNumber, tags.DISCNUMBER, tags.TPOS, tags.TPA, tags.disk,
      fallback.discNumber, fallback.disc
    );
    const trackNumber = parseOrderNumber(trackRaw, null);
    const discNumber = parseOrderNumber(discRaw, null);

    const title = firstMetadataValue(tags.title, tags.titles, tags.TITLE, tags.TIT2);
    const artist = firstMetadataValue(tags.artist, tags.artists, tags.artistName, tags.artist_name, tags.ARTIST, tags.TPE1);
    const albumArtist = firstMetadataValue(tags.albumartist, tags.albumArtist, tags.album_artist, tags.album_artist_name, tags.ALBUMARTIST, tags.TPE2);
    const albumTag = tags.album != null ? tags.album : (tags.albums != null ? tags.albums : (tags.ALBUM != null ? tags.ALBUM : tags.TALB));
    const album = Array.isArray(albumTag) ? albumTag[0] : albumTag && typeof albumTag === 'object' ? albumTag.text || albumTag.value || albumTag.name : albumTag;

    return {
      title: cleanMetadataValue(stripMatchingTrackNumber(title, trackRaw), fallbackMetadata.title),
      artist: primaryArtistName(artist, primaryArtistName(albumArtist, fallbackMetadata.artist, trackRaw), trackRaw),
      album: primaryAlbumName(album, fallbackMetadata.album),
      trackNumber,
      discNumber
    };
  }

  const normalizeSearchKey = metadataKey;

  const NATURAL_COLLATOR = typeof Intl !== 'undefined' && Intl.Collator
    ? new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })
    : { compare: function(a, b) { return String(a || '').localeCompare(String(b || ''), 'vi', { numeric: true }); } };

  function parseOrderNumber(raw, defaultValue) {
    if (defaultValue === undefined) defaultValue = null;
    if (raw == null || raw === '') return defaultValue;

    if (typeof raw === 'number') {
      return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : defaultValue;
    }

    if (Array.isArray(raw)) {
      return parseOrderNumber(raw[0], defaultValue);
    }

    if (typeof raw === 'object') {
      const candidate = raw.no != null ? raw.no : (raw.number != null ? raw.number : (raw.value != null ? raw.value : (raw.text != null ? raw.text : (raw.track != null ? raw.track : raw.disc))));
      return parseOrderNumber(candidate, defaultValue);
    }

    const str = String(raw).trim();
    if (!str) return defaultValue;

    const slashPart = str.split('/')[0].trim();
    const match = slashPart.match(/(?:^|\b(?:cd|disc|disk|track|tr|no\.?)\s*)(\d{1,4})\b/i)
      || slashPart.match(/^0*(\d{1,4})\b/);
    if (!match) return defaultValue;

    const n = parseInt(match[1], 10);
    return Number.isFinite(n) && n > 0 ? n : defaultValue;
  }

  function extractDiscAndTrackFromPath(track) {
    if (!track || typeof track !== 'object') track = {};
    const safRel = (typeof track.uri === 'string' && track.uri.indexOf('content://') === 0)
      ? decodeSafDocRelativePath(track.uri)
      : '';
    const rawPath = String(
      track.webkitRelativePath ||
      track.relativePath ||
      track.remotePath ||
      track.path ||
      track.filePath ||
      safRel ||
      track.fileName ||
      track.filename ||
      track.name ||
      ''
    ).replace(/\\/g, '/').trim();

    if (!rawPath) return { discNumber: null, trackNumber: null, fileName: '' };

    const segments = rawPath.split('/').filter(Boolean);
    const fileName = segments[segments.length - 1] || '';
    const baseName = fileName.replace(/\.[^.]+$/, '').trim();

    let discNumber = null;
    for (let i = segments.length - 2; i >= 0; i--) {
      const discInfo = parseDiscSubfolderInfo(segments[i]);
      if (discInfo.isDiscFolder && discInfo.discNumber != null) {
        discNumber = discInfo.discNumber;
        break;
      }
      const fallbackMatch = segments[i].match(/\b(?:cd|disc|disk)\s*0*(\d{1,2})\b/i);
      if (fallbackMatch) {
        discNumber = parseInt(fallbackMatch[1], 10);
        break;
      }
    }

    let trackNumber = null;
    const discTrackMatch =
      baseName.match(/^(?:(?:cd|disc|disk|d)\s*)?0*(\d{1,2})\s*[-._tT]\s*0*(\d{1,3})(?=\s*[-._\s)\]]|$)/i);

    if (discTrackMatch) {
      const d = parseInt(discTrackMatch[1], 10);
      const t = parseInt(discTrackMatch[2], 10);
      if (d > 0 && d <= 50 && t > 0 && t <= 999) {
        if (discNumber == null) discNumber = d;
        trackNumber = t;
      }
    }

    if (trackNumber == null) {
      const leadTrackMatch = baseName.match(/^[\[(]?\s*(?:track\s*|tr\s*|no\.?\s*)?0*(\d{1,3})\s*[\])]?(?=\s*[-._\s]|$)/i);
      if (leadTrackMatch) {
        const n = parseInt(leadTrackMatch[1], 10);
        if (n > 0 && n <= 999) trackNumber = n;
      }
    }

    return { discNumber: discNumber, trackNumber: trackNumber, fileName: fileName };
  }

  function getTrackOrderInfo(track, metaOverride) {
    if (!track || typeof track !== 'object') track = {};
    const meta = metaOverride || (typeof trackMetadata === 'function' ? trackMetadata(track) : {}) || {};
    const tags = track.tags || track.metadata || {};

    const rawDisc = firstMetadataValue(
      meta.discNumber, meta.disc_number, meta.disc_no, meta.disc,
      track.discNumber, track.disc_number, track.disc_no, track.disc,
      tags.discNumber, tags.discnumber, tags.DISCNUMBER, tags.disc, tags.TPOS, tags.TPA, tags.disk
    );

    const rawTrack = firstMetadataValue(
      meta.trackNumber, meta.track_no, meta.track,
      track.trackNumber, track.track_no, track.track,
      tags.trackNumber, tags.tracknumber, tags.TRACKNUMBER, tags.track, tags.TRCK, tags.TRK, tags.trkn
    );

    const parsedFromPath = extractDiscAndTrackFromPath(track);
    const discFromTag = parseOrderNumber(rawDisc, null);
    const trackFromTag = parseOrderNumber(rawTrack, null);

    const discNumber = discFromTag != null ? discFromTag : (parsedFromPath.discNumber != null ? parsedFromPath.discNumber : 1);
    const trackNumber = trackFromTag != null ? trackFromTag : (parsedFromPath.trackNumber != null ? parsedFromPath.trackNumber : null);

    return {
      discNumber: discNumber,
      trackNumber: trackNumber,
      hasTrack: trackNumber != null,
      albumKey: normalizeSearchKey(meta.album || track.album || ''),
      fileName: parsedFromPath.fileName || String(track.fileName || track.name || ''),
      title: String(meta.title || track.title || track.name || '')
    };
  }

  function compareAlbumTracks(a, b, options) {
    if (!options || typeof options !== 'object') options = {};
    const infoA = getTrackOrderInfo(a);
    const infoB = getTrackOrderInfo(b);

    if (options.groupByAlbum && infoA.albumKey !== infoB.albumKey) {
      return NATURAL_COLLATOR.compare(infoA.albumKey, infoB.albumKey);
    }

    if (infoA.discNumber !== infoB.discNumber) {
      return infoA.discNumber - infoB.discNumber;
    }

    const numA = infoA.hasTrack ? infoA.trackNumber : Number.POSITIVE_INFINITY;
    const numB = infoB.hasTrack ? infoB.trackNumber : Number.POSITIVE_INFINITY;
    if (numA !== numB) {
      return numA - numB;
    }

    const fileCmp = NATURAL_COLLATOR.compare(infoA.fileName, infoB.fileName);
    if (fileCmp !== 0) return fileCmp;

    return NATURAL_COLLATOR.compare(infoA.title, infoB.title);
  }

  function sortAlbumTracks(tracks, options) {
    if (!Array.isArray(tracks)) return [];
    if (!options || typeof options !== 'object') options = {};
    return tracks.slice().sort(function(a, b) {
      return compareAlbumTracks(a, b, options);
    });
  }

  const AUDIO_MIME_TYPES = {
    flac:'audio/flac', wav:'audio/wav', mp3:'audio/mpeg', mp2:'audio/mpeg',
    m4a:'audio/mp4', aac:'audio/aac', ogg:'audio/ogg', opus:'audio/ogg',
    aiff:'audio/aiff', aif:'audio/aiff', alac:'audio/alac', wma:'audio/x-ms-wma'
  };

  function normalizeAudioBlob(blob, filename, fallbackType = '') {
    if (!blob || typeof blob.slice !== 'function') throw new TypeError('Cần một Blob âm thanh hợp lệ.');
    const currentType = normalize(blob.type).split(';')[0].toLowerCase();
    if (currentType.startsWith('audio/')) return blob;
    const fallback = normalize(fallbackType).split(';')[0].toLowerCase();
    const extension = normalize(filename).split(/[\\/]/).pop().match(/\.([^.]+)$/);
    const type = fallback.startsWith('audio/') ? fallback : extension && AUDIO_MIME_TYPES[extension[1].toLowerCase()];
    return type ? new Blob([blob], {type}) : blob;
  }

  // Pha C — thử lại khi mạng chập chờn (cấp số nhân): lỗi mạng (fetch ném)
  // và HTTP 429/5xx được thử lại tối đa 3 lần, trễ 400 ms rồi 800 ms;
  // 401/403 (hết hạn token, tầng trên tự làm mới), 404, sai content-type
  // hay blob rỗng là lỗi xác định nên rớt ngay không thử lại.
  const FETCH_AUDIO_MAX_ATTEMPTS = 3;
  const FETCH_AUDIO_SLICE_MAX_ATTEMPTS = 3;
  const FETCH_AUDIO_RETRY_BASE_MS = 400;
  const FETCH_AUDIO_SLICE_TIMEOUT_MS = 25000;
  const FETCH_AUDIO_FULL_TIMEOUT_MS = 90000;
  const FETCH_AUDIO_TAIL_PROBE_TIMEOUT_MS = 15000;
  function fetchAudioRetryDelayMs(attempt) { return FETCH_AUDIO_RETRY_BASE_MS * (2 ** attempt); }
  function isFetchAudioRetryable(error) {
    if (!error || typeof error !== 'object') return false;
    if (error.name === 'AbortError' || error.aborted === true) return false;
    if (error.isTimeout === true || error.name === 'TimeoutError') return true;
    if (error.retryable === true) return true;
    return Number.isInteger(error.status) && (error.status === 429 || error.status >= 500);
  }
  function createAudioTimeoutError(provider, timeoutMs) {
    const sec = Math.max(1, Math.round((Number(timeoutMs) || 0) / 1000));
    const err = new Error(`${provider} phản hồi quá chậm (quá thời gian chờ ${sec}s).`);
    err.name = 'TimeoutError';
    err.isTimeout = true;
    err.retryable = true;
    return err;
  }
  function createAudioFetchTimeoutGuard(options, defaultTimeoutMs, provider) {
    const opts = options && typeof options === 'object' ? options : {};
    const externalSignal = opts.signal || null;
    const rawTimeout = opts.timeoutMs;
    const timeoutDisabled = rawTimeout === 0 || rawTimeout === false || rawTimeout === Infinity;
    const timeoutMs = timeoutDisabled
      ? 0
      : ((Number.isFinite(Number(rawTimeout)) && Number(rawTimeout) > 0) ? Number(rawTimeout) : defaultTimeoutMs);
    let timedOut = false;
    let timerId = null;
    let onExternalAbort = null;
    let timeoutListeners = [];
    let controller = null;
    let fetchOptions = opts;

    if (timeoutMs > 0) {
      if (typeof AbortController === 'function') {
        controller = new AbortController();
        if (externalSignal) {
          if (externalSignal.aborted) {
            try { controller.abort(); } catch (_) {}
          } else if (typeof externalSignal.addEventListener === 'function') {
            onExternalAbort = function () {
              try { controller.abort(); } catch (_) {}
            };
            externalSignal.addEventListener('abort', onExternalAbort, { once: true });
          }
        }
        fetchOptions = Object.assign({}, opts, { signal: controller.signal });
      }
      timerId = setTimeout(function () {
        if (externalSignal && externalSignal.aborted) return;
        timedOut = true;
        if (controller) {
          try { controller.abort(); } catch (_) {}
        }
        const pending = timeoutListeners.slice();
        timeoutListeners = [];
        for (let i = 0; i < pending.length; i++) {
          try { pending[i](); } catch (_) {}
        }
      }, timeoutMs);
    }

    function raceWithTimeout(promise, onTimeoutCancel) {
      if (!(timeoutMs > 0)) return promise;
      if (timedOut) {
        if (typeof onTimeoutCancel === 'function') {
          try { onTimeoutCancel(); } catch (_) {}
        }
        return Promise.reject(createAudioTimeoutError(provider || 'Cloud', timeoutMs));
      }
      return new Promise(function (resolve, reject) {
        let settled = false;
        const onTimeout = function () {
          if (settled) return;
          settled = true;
          if (typeof onTimeoutCancel === 'function') {
            try { onTimeoutCancel(); } catch (_) {}
          }
          reject(createAudioTimeoutError(provider || 'Cloud', timeoutMs));
        };
        timeoutListeners.push(onTimeout);
        Promise.resolve(promise).then(function (val) {
          if (settled) return;
          settled = true;
          const idx = timeoutListeners.indexOf(onTimeout);
          if (idx !== -1) timeoutListeners.splice(idx, 1);
          resolve(val);
        }, function (err) {
          if (settled) return;
          settled = true;
          const idx = timeoutListeners.indexOf(onTimeout);
          if (idx !== -1) timeoutListeners.splice(idx, 1);
          reject(err);
        });
      });
    }

    function cleanup() {
      if (timerId != null) {
        clearTimeout(timerId);
        timerId = null;
      }
      timeoutListeners = [];
      if (externalSignal && onExternalAbort && typeof externalSignal.removeEventListener === 'function') {
        try { externalSignal.removeEventListener('abort', onExternalAbort); } catch (_) {}
      }
      onExternalAbort = null;
    }

    return {
      fetchOptions,
      timeoutMs,
      raceWithTimeout,
      isTimedOut: function () { return timedOut; },
      isExternalAbort: function () { return Boolean(externalSignal && externalSignal.aborted); },
      cleanup
    };
  }
  async function fetchAudioResponseWithGuard(url, options, provider, guard) {
    const activeGuard = guard || createAudioFetchTimeoutGuard(options, 0, provider);
    const ownsGuard = !guard;
    let response;
    try {
      try {
        response = await activeGuard.raceWithTimeout(fetch(url, activeGuard.fetchOptions));
      } catch (error) {
        if (error && (error.isTimeout === true || error.name === 'TimeoutError')) throw error;
        if (activeGuard.isTimedOut() && !activeGuard.isExternalAbort()) {
          throw createAudioTimeoutError(provider, activeGuard.timeoutMs);
        }
        if ((error && error.name === 'AbortError') || activeGuard.isExternalAbort() || (options && options.signal && options.signal.aborted)) {
          const abortErr = new Error('Đã hủy tải luồng âm thanh.');
          abortErr.name = 'AbortError';
          abortErr.aborted = true;
          throw abortErr;
        }
        const wrapped = new Error(`${provider} không thể tải âm thanh. Kiểm tra kết nối, quyền truy cập và cấu hình CORS rồi thử lại. (${error.message || error})`);
        wrapped.retryable = true;
        throw wrapped;
      }
      if (!response.ok) {
        let detail = '';
        try { detail = (await activeGuard.raceWithTimeout(response.text())).slice(0, 240); } catch (_) {}
        const error = new Error(`${provider} tải âm thanh thất bại (HTTP ${response.status})${detail ? `: ${detail}` : ''}`);
        error.status = response.status;
        const retryAfterRaw = (response.headers && typeof response.headers.get === 'function')
          ? response.headers.get('retry-after')
          : '';
        if (retryAfterRaw && (response.status === 429 || response.status >= 500)) {
          const retrySec = Number(retryAfterRaw);
          if (Number.isFinite(retrySec) && retrySec > 0) {
            error.retryAfterMs = Math.min(8000, Math.round(retrySec * 1000));
          }
        }
        throw error;
      }
      const contentType = (response.headers && response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (contentType && !contentType.startsWith('audio/') && !['application/octet-stream','application/ogg','application/x-ogg','application/x-flac','application/x-dsf','application/dsd','binary/octet-stream','video/mp4','video/webm','video/x-matroska'].includes(contentType)) {
        throw new Error(`${provider} trả về kiểu dữ liệu ${contentType}, không phải âm thanh. Hãy kiểm tra quyền truy cập hoặc kết nối lại tài khoản.`);
      }
      return response;
    } finally {
      if (ownsGuard) activeGuard.cleanup();
    }
  }
  async function fetchAudioResponse(url, options, provider) {
    return fetchAudioResponseWithGuard(url, options, provider, null);
  }
  async function readAudioResponseBlobWithGuard(response, options, provider, emptyMessage, guard) {
    const activeGuard = guard || createAudioFetchTimeoutGuard(options, 0, provider);
    const ownsGuard = !guard;
    let blob;
    try {
      try {
        blob = await activeGuard.raceWithTimeout(response.blob(), function () {
          try { if (response && response.body && typeof response.body.cancel === 'function') response.body.cancel(); } catch (_) {}
        });
      } catch (error) {
        if (error && (error.isTimeout === true || error.name === 'TimeoutError')) throw error;
        if (activeGuard.isTimedOut() && !activeGuard.isExternalAbort()) {
          throw createAudioTimeoutError(provider, activeGuard.timeoutMs);
        }
        if ((error && error.name === 'AbortError') || activeGuard.isExternalAbort() || (options && options.signal && options.signal.aborted)) {
          const abortErr = new Error('Đã hủy tải luồng âm thanh.');
          abortErr.name = 'AbortError';
          abortErr.aborted = true;
          throw abortErr;
        }
        const wrapped = new Error(`${provider} bị gián đoạn luồng khi đang tải dữ liệu âm thanh. (${(error && error.message) || error})`);
        wrapped.retryable = true;
        throw wrapped;
      }
      if (!blob || !blob.size) throw new Error(emptyMessage || `${provider} trả về file âm thanh rỗng.`);
      return blob;
    } finally {
      if (ownsGuard) activeGuard.cleanup();
    }
  }
  async function readAudioResponseBlob(response, options, provider, emptyMessage) {
    return readAudioResponseBlobWithGuard(response, options, provider, emptyMessage, null);
  }
  async function fetchAudioBlobOnce(url, options, provider) {
    const guard = createAudioFetchTimeoutGuard(options, FETCH_AUDIO_FULL_TIMEOUT_MS, provider);
    try {
      const response = await fetchAudioResponseWithGuard(url, options, provider, guard);
      return await readAudioResponseBlobWithGuard(response, options, provider, `${provider} trả về file âm thanh rỗng.`, guard);
    } finally {
      guard.cleanup();
    }
  }
  // Pha C — lát đầu để phát ngay: chỉ tải 1 MB đầu bằng Range để bài hát
  // bắt đầu phát trong tích tắc thay vì chờ tải cả file (1 MB ≈ 2 giây
  // nhạc FLAC 24-bit/96 kHz, ~25 giây MP3 320 kbps — đủ để giải mã vài
  // khung đầu rồi tải nền phần còn lại, xem fetchCloudTrack); máy chủ
  // không hỗ trợ Range thì trả 200 kèm toàn bộ file, vẫn phát ngay mà
  // không cần tải nền. Lát đầu lỗi thì fetchCloudTrack rớt về đường cũ.
  const FIRST_SLICE_BYTES = 1 * 1024 * 1024;
  // Pha D — kiểm toán bộ giải mã: lát đầu 1 MB của FLAC có ảnh bìa lớn
  // (khối PICTURE vài MB) có thể không chứa khung nhạc nào — trình duyệt
  // không khởi động được bộ giải mã nên play() reject rồi app nhảy bài dù
  // file đầy đủ vẫn đang tải nền. Đo offset khung nhạc đầu tiên (fLaC +
  // các khối metadata: 1 byte cờ/type + 3 byte độ dài BE, có thể có tiền
  // tố ID3); nếu metadata tràn khỏi lát thì trả về cuối khối đang dở làm
  // cận dưới để tải lại Range rộng hơn (tối đa 8 MB, tối đa 3 lần mở rộng).
  const FIRST_SLICE_FRAME_ALLOWANCE_BYTES = 256 * 1024;
  const FIRST_SLICE_MAX_BYTES = 8 * 1024 * 1024;
  function flacFirstFrameOffset(bytes) {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    let offset = 0;
    if (view.byteLength >= 10 && view[0] === 0x49 && view[1] === 0x44 && view[2] === 0x33) {
      const tagSize = ((view[6] & 0x7f) << 21) | ((view[7] & 0x7f) << 14) | ((view[8] & 0x7f) << 7) | (view[9] & 0x7f);
      offset = 10 + tagSize + ((view[5] & 0x10) ? 10 : 0);
      if (offset + 4 > view.byteLength) return -1;
    }
    if (view.byteLength < offset + 8) return -1;
    if (view[offset] !== 0x66 || view[offset + 1] !== 0x4c || view[offset + 2] !== 0x61 || view[offset + 3] !== 0x43) return -1;
    offset += 4;
    for (;;) {
      if (offset + 4 > view.byteLength) return -1;
      const header = view[offset];
      const length = (view[offset + 1] << 16) | (view[offset + 2] << 8) | view[offset + 3];
      const blockEnd = offset + 4 + length;
      if (blockEnd >= view.byteLength) return blockEnd;
      if (header & 0x80) return (view[blockEnd] === 0xff && (view[blockEnd + 1] & 0xfe) === 0xf8) ? blockEnd : -1;
      offset = blockEnd;
    }
  }
  async function fetchAudioFirstSlice(url, options = {}, provider = 'Cloud') {
    const sliceHeaders = end => ({...(options.headers || {}), Range:`bytes=0-${end - 1}`});
    const fetchSliceOnce = async (targetEnd) => {
      const sliceOpts = {...options, headers: sliceHeaders(targetEnd)};
      const guard = createAudioFetchTimeoutGuard(sliceOpts, FETCH_AUDIO_SLICE_TIMEOUT_MS, provider);
      try {
        const res = await fetchAudioResponseWithGuard(url, sliceOpts, provider, guard);
        const dataBlob = await readAudioResponseBlobWithGuard(res, sliceOpts, provider, `${provider} trả về lát âm thanh đầu rỗng.`, guard);
        return { response: res, blob: dataBlob };
      } finally {
        guard.cleanup();
      }
    };
    let end = (Number(options && options.initialSliceBytes) > FIRST_SLICE_BYTES) ? Math.min(Number(options.initialSliceBytes), FIRST_SLICE_MAX_BYTES) : FIRST_SLICE_BYTES;
    const sliceMaxAttempts = (Number.isFinite(Number(options && options.maxAttempts)) && Number(options.maxAttempts) >= 1)
      ? Math.min(5, Math.trunc(Number(options.maxAttempts)))
      : FETCH_AUDIO_SLICE_MAX_ATTEMPTS;
    let response, blob;
    for (let sliceAttempt = 0; sliceAttempt < sliceMaxAttempts; sliceAttempt++) {
      if (options && options.signal && options.signal.aborted) {
        const abortErr = new Error('Đã hủy tải lát âm thanh.');
        abortErr.name = 'AbortError';
        abortErr.aborted = true;
        throw abortErr;
      }
      try {
        const sliceResult = await fetchSliceOnce(end);
        response = sliceResult.response;
        blob = sliceResult.blob;
        break;
      } catch (firstErr) {
        if (!isFetchAudioRetryable(firstErr) || sliceAttempt === sliceMaxAttempts - 1) throw firstErr;
        const retryDelay = Number.isFinite(Number(options && options.retryDelayMs))
          ? Math.max(0, Number(options.retryDelayMs))
          : (Number.isFinite(firstErr.retryAfterMs) && firstErr.retryAfterMs > 0 ? firstErr.retryAfterMs : fetchAudioRetryDelayMs(sliceAttempt));
        if (retryDelay > 0) await new Promise(resolve => setTimeout(resolve, retryDelay));
        if (options && options.signal && options.signal.aborted) {
          const abortErrAfterWait = new Error('Đã hủy tải lát âm thanh.');
          abortErrAfterWait.name = 'AbortError';
          abortErrAfterWait.aborted = true;
          throw abortErrAfterWait;
        }
      }
    }
    const contentRange = (response.headers && response.headers.get('content-range')) || '';
    const totalMatch = String(contentRange).match(/\/(\d+)\s*$/);
    const contentLength = Number(response.headers && response.headers.get('content-length')) || 0;
    // Pha C — đừng tin Content-Range để biết file còn dài bao nhiêu:
    // đó là header cross-origin, trình duyệt ẩn nó khi máy chủ không
    // expose (Drive không expose) nên totalBytes rơi về content-length
    // (= đúng 1 MB lát đầu) và lát bị tưởng là toàn file: app không tải
    // nền, firstSlicePlayback=false, phát hết lát (~13 giây với Rio) thì
    // 'ended' mà guard không bắt nên nhảy bài im lặng, không toast —
    // đúng triệu chứng Melissa báo 20:03. Bên gọi đã biết tổng số byte
    // thật từ metadata Drive/OneDrive (track.size) thì dùng nó làm chuẩn.
    const expectedTotalBytes = Number(options.expectedTotalBytes) || 0;
    const totalBytes = expectedTotalBytes > 0 ? expectedTotalBytes : (totalMatch ? Number(totalMatch[1]) : (response.status === 200 ? blob.size : contentLength));
    const isComplete = () => totalBytes > 0 && blob.size >= totalBytes;
    let headBytes = null;
    for (let attempt = 0; attempt < 3 && !isComplete() && response.status === 206 && typeof blob.arrayBuffer === 'function'; attempt++) {
      let frameOffset = -1;
      try {
        headBytes = new Uint8Array(await blob.arrayBuffer());
        frameOffset = flacFirstFrameOffset(headBytes);
      } catch (_) {
        headBytes = null;
        break;
      }
      if (frameOffset < 0 || (frameOffset + FIRST_SLICE_FRAME_ALLOWANCE_BYTES) <= blob.size) break;
      const nextEnd = Math.min(frameOffset + FIRST_SLICE_FRAME_ALLOWANCE_BYTES, FIRST_SLICE_MAX_BYTES, totalBytes || Infinity);
      if (nextEnd <= end) break;
      end = nextEnd;
      headBytes = null;
      const extResult = await fetchSliceOnce(end);
      response = extResult.response;
      const extended = extResult.blob;
      if (!extended || !extended.size || extended.size <= blob.size) break;
      blob = extended;
    }

    // UPG-11 — Automatic HTTP 206 tail-moov Range probe for MP4/M4A/ALAC when needsTailRange === true
    let moovAtTail = false;
    let needsTailRange = false;
    let recommendedRangeHeader = null;
    let tailMoovProbed = false;
    let tailMoovRangeHeader = null;
    let tailMoovMetadata = null;
    let headMoovMetadata = null;

    if (!isComplete() && response.status === 206 && headBytes && isIsoBmffHeadBytes(headBytes)) {
      let mp4Head = parseSafeMp4AlacBoxMetadata(headBytes, totalBytes);
      // If moov is before mdat (front-moov) and merely straddles the 1 MB head slice within FIRST_SLICE_MAX_BYTES, widen head once
      if (
        mp4Head.needsTailRange &&
        mp4Head.hasMoov &&
        !mp4Head.mdatBeforeMoov &&
        mp4Head.recommendedTailOffset >= 0 &&
        mp4Head.recommendedTailLength > 0
      ) {
        const neededFrontEnd = mp4Head.recommendedTailOffset + mp4Head.recommendedTailLength;
        const widenedEnd = Math.min(
          neededFrontEnd + FIRST_SLICE_FRAME_ALLOWANCE_BYTES,
          FIRST_SLICE_MAX_BYTES,
          totalBytes || Infinity
        );
        if (neededFrontEnd <= FIRST_SLICE_MAX_BYTES && widenedEnd > end) {
          try {
            end = widenedEnd;
            const extMp4Result = await fetchSliceOnce(end);
            response = extMp4Result.response;
            const extendedMp4 = extMp4Result.blob;
            if (extendedMp4 && extendedMp4.size > blob.size && typeof extendedMp4.arrayBuffer === 'function') {
              blob = extendedMp4;
              headBytes = new Uint8Array(await blob.arrayBuffer());
              mp4Head = parseSafeMp4AlacBoxMetadata(headBytes, totalBytes);
            }
          } catch (_) {}
        }
      }

      if (mp4Head.valid && !mp4Head.needsTailRange) {
        const headIlst = parseMp4IlstMetadataSafe(headBytes, { totalFileSize: totalBytes });
        headMoovMetadata = buildMp4UnifiedMetadataSummary(mp4Head, headIlst);
      } else if (mp4Head.needsTailRange && mp4Head.recommendedRangeHeader) {
        needsTailRange = true;
        recommendedRangeHeader = mp4Head.recommendedRangeHeader;
        moovAtTail = Boolean(mp4Head.mdatBeforeMoov || !mp4Head.hasMoov || !mp4Head.valid);
        if (options.autoProbeTailMoov !== false) {
          const probe = await probeMp4TailMoovRangeAsync(url, mp4Head, options, provider);
          if (probe && probe.ok) {
            tailMoovProbed = true;
            tailMoovRangeHeader = probe.rangeHeader;
            tailMoovMetadata = probe.metadata;
          }
        }
      }
    }

    return {
      blob,
      totalBytes,
      complete: isComplete(),
      moovAtTail,
      needsTailRange,
      recommendedRangeHeader,
      tailMoovProbed,
      tailMoovRangeHeader,
      tailMoovMetadata,
      headMoovMetadata
    };
  }

  async function fetchAudioBlob(url, options = {}, provider = 'Cloud') {
    let lastError;
    for (let attempt = 0; attempt < FETCH_AUDIO_MAX_ATTEMPTS; attempt++) {
      if (options && options.signal && options.signal.aborted) {
        const abortErr = new Error('Đã hủy tải luồng âm thanh.');
        abortErr.name = 'AbortError';
        abortErr.aborted = true;
        throw abortErr;
      }
      try { return await fetchAudioBlobOnce(url, options, provider); }
      catch (error) {
        lastError = error;
        if (!isFetchAudioRetryable(error) || attempt === FETCH_AUDIO_MAX_ATTEMPTS - 1) throw error;
        const waitMs = Number.isFinite(Number(options && options.retryDelayMs))
          ? Math.max(0, Number(options.retryDelayMs))
          : (Number.isFinite(error.retryAfterMs) && error.retryAfterMs > 0 ? error.retryAfterMs : fetchAudioRetryDelayMs(attempt));
        if (waitMs > 0) await new Promise(resolve => setTimeout(resolve, waitMs));
      }
    }
    throw lastError;
  }

  const TRACK_METADATA_CACHE = new WeakMap();
  const NORMALIZED_METADATA_CACHE = new WeakMap();

  function trackMetadata(track) {
    if (!track || typeof track !== 'object') {
      return {title:cleanMetadataValue(track && track.title, 'Bài hát không tên'), artist:primaryArtistName(track && track.artist), album:primaryAlbumName(track && track.album)};
    }
    const cached = TRACK_METADATA_CACHE.get(track);
    const rawTrackNum = track.trackNumber != null ? track.trackNumber : track.track;
    const rawDiscNum = track.discNumber != null ? track.discNumber : track.disc;
    if (cached && cached.titleSource === track.title && cached.artistSource === track.artist && cached.albumSource === track.album && cached.trackSource === rawTrackNum && cached.discSource === rawDiscNum) return cached.value;
    const value = {
      title:cleanMetadataValue(track.title, 'Bài hát không tên'),
      artist:primaryArtistName(track.artist),
      album:primaryAlbumName(track.album)
    };
    if (track.trackNumber != null) value.trackNumber = track.trackNumber;
    else if (track.track != null) value.trackNumber = track.track;
    if (track.discNumber != null) value.discNumber = track.discNumber;
    else if (track.disc != null) value.discNumber = track.disc;

    TRACK_METADATA_CACHE.set(track, {titleSource:track.title, artistSource:track.artist, albumSource:track.album, trackSource:rawTrackNum, discSource:rawDiscNum, value});
    NORMALIZED_METADATA_CACHE.delete(track);
    return value;
  }

  function normalizedTrackMetadata(track) {
    const metadata = trackMetadata(track);
    const rawName = String((track && track.name) || '');
    const fileStem = rawName.replace(/\.[^.]+$/, '');
    const albumArtistRaw = String((track && (track.albumArtist || track.albumartist || track.album_artist)) || '');
    const folderNameRaw = String((track && track.folderName) || '');
    const remotePathRaw = String((track && track.remotePath) || '');
    const relativePathRaw = String((track && (track.relativePath || track.webkitRelativePath || track.path)) || '');
    const cached = NORMALIZED_METADATA_CACHE.get(track);
    if (
      cached &&
      cached.metadata === metadata &&
      cached.rawName === rawName &&
      cached.albumArtistRaw === albumArtistRaw &&
      cached.folderNameRaw === folderNameRaw &&
      cached.remotePathRaw === remotePathRaw &&
      cached.relativePathRaw === relativePathRaw
    ) return cached.value;
    const pathText = `${remotePathRaw} ${relativePathRaw}`.replace(/[\\/]+/g, ' ');
    const value = {
      title:metadataKey(metadata.title),
      artist:metadataKey(metadata.artist),
      album:metadataKey(metadata.album),
      search:metadataKey(`${metadata.title} ${metadata.artist} ${metadata.album} ${albumArtistRaw} ${fileStem} ${folderNameRaw} ${pathText}`)
    };
    NORMALIZED_METADATA_CACHE.set(track, {metadata, rawName, albumArtistRaw, folderNameRaw, remotePathRaw, relativePathRaw, value});
    return value;
  }

  function historyTrackKey(track) {
    if (!track || !track.source || track.source === 'url') return null;
    if (['google','onedrive'].includes(track.source) && track.remoteId) return JSON.stringify([track.source, String(track.remoteId)]);
    if (track.source === 'local') {
      const path = normalize(track.relativePath || track.webkitRelativePath || track.name).normalize('NFKC').toLocaleLowerCase('vi');
      if (!path) return null;
      let hash = 0xcbf29ce484222325n;
      for (const character of path) {
        hash ^= BigInt(character.codePointAt(0));
        hash = BigInt.asUintN(64, hash * 0x100000001b3n);
      }
      return JSON.stringify(['local', hash.toString(16), path.length, Number(track.size) || 0]);
    }
    return null;
  }

  function metadataOptions(tracks, field, fallback) {
    const options = new Map();
    const list = Array.isArray(tracks) ? tracks : [];
    const collections = (field === 'album' || field === 'artist') ? buildLibraryCollections(list) : null;
    for (const track of list) {
      const metadata = trackMetadata(track);
      const colInfo = collections ? collections.getTrackCollection(track) : null;
      if (field === 'album') {
        const albumName = (colInfo && colInfo.album) || metadata.album || fallback;
        const albumKey = metadataKey(albumName);
        const artistKey = colInfo ? metadataKey(colInfo.albumArtist || colInfo.artist) : metadataKey(metadata.artist);
        const key = (colInfo && colInfo.albumKey) || `${albumKey}\t${artistKey}`;
        const label = albumName === UNKNOWN_ALBUM ? 'Chưa rõ album' : albumName;
        if (!options.has(key)) options.set(key, label);
        continue;
      }
      const cleaned = field === 'artist' ? ((colInfo && colInfo.artist) || metadata.artist) : cleanMetadataValue(track && track[field], fallback);
      const key = (field === 'artist' && colInfo && colInfo.artistKey) ? colInfo.artistKey : metadataKey(cleaned);
      if (!options.has(key)) options.set(key, cleaned);
    }
    return [...options.entries()].sort(([a], [b]) => a.localeCompare(b, 'vi')).map(([key, label]) => ({key, label}));
  }

  function matchSearchQuery(searchStr, queryStr) {
    if (!queryStr) return true;
    if (!searchStr) return false;
    if (searchStr.includes(queryStr)) return true;
    const tokens = queryStr.split(/\s+/).filter(Boolean);
    if (tokens.length <= 1) return false;
    return tokens.every(token => searchStr.includes(token));
  }

  function scoreSearchMatch(track, query) {
    const q = metadataKey(query);
    if (!q) return 0;
    const meta = normalizedTrackMetadata(track);
    const title = meta.title || '';
    const artist = meta.artist || '';
    const album = meta.album || '';
    const search = meta.search || '';

    if (title === q) return 1000;
    if (title.startsWith(q)) return 800;
    if (title.includes(q)) return 600;

    const tokens = q.split(/\s+/).filter(Boolean);
    const allInTitle = tokens.length > 1 && tokens.every(t => title.includes(t));
    if (allInTitle) return 500;

    if (artist === q || album === q) return 400;
    if (artist.startsWith(q) || album.startsWith(q)) return 350;
    if (artist.includes(q) || album.includes(q)) return 300;

    const allInSearch = tokens.length > 1 && tokens.every(t => search.includes(t));
    if (allInSearch) return 200;

    if (search.includes(q)) return 150;
    return 0;
  }

  function filterTracks(tracks, filters = {}) {
    const list = Array.isArray(tracks) ? tracks : [];
    const query = metadataKey(filters.query);
    const artistKey = metadataKey(filters.artist);
    const albumSelection = String(filters.album || '');
    const [selectedAlbumKey, selectedAlbumArtistKey] = albumSelection.includes('\t') ? albumSelection.split('\t', 2) : [metadataKey(albumSelection), ''];
    const hasSource = !!filters.source && filters.source !== 'all';
    const hasArtist = !!filters.artist && filters.artist !== '*';
    const hasAlbum = !!filters.album && filters.album !== '*';
    const hasFavorites = !!filters.favoritesOnly;
    const collections = (hasArtist || hasAlbum) ? buildLibraryCollections(list) : null;
    const filtered = list.filter(track => {
      if (hasSource && track.source !== filters.source) return false;
      if (hasFavorites && (!filters.isFavorite || !filters.isFavorite(track))) return false;
      if (!hasArtist && !hasAlbum && !query) return true;
      const normalized = normalizedTrackMetadata(track);
      const colInfo = collections ? collections.getTrackCollection(track) : null;
      if (hasArtist && normalized.artist !== artistKey && !(colInfo && colInfo.artistKey === artistKey)) return false;
      if (hasAlbum) {
        const directColMatch = Boolean(colInfo && colInfo.albumKey === albumSelection);
        const fallbackAlbumMatch = normalized.album === selectedAlbumKey && (!selectedAlbumArtistKey || normalized.artist === selectedAlbumArtistKey || (colInfo && metadataKey(colInfo.albumArtist) === selectedAlbumArtistKey));
        if (!directColMatch && !fallbackAlbumMatch) return false;
      }
      return !query || matchSearchQuery(normalized.search, query);
    });
    if (filters.rankByRelevance && query && filtered.length > 1) {
      return [...filtered].sort((a, b) => scoreSearchMatch(b, query) - scoreSearchMatch(a, query));
    }
    return filtered;
  }

  function groupTracks(tracks, groupBy = 'none') {
    const list = Array.isArray(tracks) ? tracks : [];
    if (groupBy !== 'artist' && groupBy !== 'album') return [{label:'', tracks: list}];
    const groups = new Map();
    const collections = buildLibraryCollections(list);
    for (const track of list) {
      const metadata = trackMetadata(track);
      const colInfo = collections ? collections.getTrackCollection(track) : null;
      if (groupBy === 'artist') {
        const key = (colInfo && colInfo.artistKey) || metadataKey(metadata.artist);
        const label = (colInfo && colInfo.artist) || metadata.artist;
        if (!groups.has(key)) groups.set(key, {label, tracks:[]});
        groups.get(key).tracks.push(track);
      } else {
        const artistKey = colInfo ? metadataKey(colInfo.albumArtist || colInfo.artist) : metadataKey(metadata.artist);
        const albumDisplay = (colInfo && colInfo.album) || metadata.album;
        const albumKey = metadataKey(albumDisplay);
        const key = (colInfo && colInfo.albumKey) || `${albumKey}\t${artistKey}`;
        const label = albumDisplay === UNKNOWN_ALBUM ? 'Chưa rõ album' : albumDisplay;
        if (!groups.has(key)) groups.set(key, {label, tracks:[]});
        groups.get(key).tracks.push(track);
      }
    }
    return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }

  const COMPILATION_ARTIST_KEYS = new Set([
    'various artists', 'various artist', 'various', 'va', 'v.a', 'v.a.',
    'nhieu nghe si', 'nhieu ca si', 'tuyen tap', 'hop tuyen',
    'compilation', 'soundtrack', 'ost'
  ]);

  function isCompilationArtistName(name) {
    const key = metadataKey(name || '');
    return Boolean(key && COMPILATION_ARTIST_KEYS.has(key));
  }

  function resolveTrackCollectionArtist(track) {
    if (!track || typeof track !== 'object') return UNKNOWN_ARTIST;
    const rawAa = firstMetadataValue(track.albumArtist, track.albumartist, track.album_artist);
    if (rawAa) {
      return isCompilationArtistName(rawAa) ? 'Various Artists' : primaryArtistName(rawAa);
    }
    return primaryArtistName(track.artist);
  }

  function normalizeAlbumFolderKey(track) {
    if (!track || typeof track !== 'object') return '';
    let dir = extractTrackDirectory(track);
    if (!dir) return '';
    dir = String(dir).replace(/\\/g, '/').replace(/\/+$/, '');
    const segs = dir.split('/');
    while (segs.length > 1 && parseDiscSubfolderInfo(segs[segs.length - 1]).isDiscFolder) {
      segs.pop();
    }
    return segs.join('/').toLowerCase();
  }

  function isGenericCollectionAlbum(albumName) {
    const k = metadataKey(albumName || '');
    return !k || albumName === UNKNOWN_ALBUM || k === 'fiio internal & sd card' || k === 'single / chua ro album' || k === 'chua ro album';
  }

  function buildLibraryCollections(tracks) {
    const list = Array.isArray(tracks) ? tracks : [];
    const perTrackRaw = [];
    const buckets = new Map();

    for (let i = 0; i < list.length; i++) {
      const track = list[i];
      if (!track || typeof track !== 'object') continue;
      const meta = trackMetadata(track);
      const rawAa = firstMetadataValue(track.albumArtist, track.albumartist, track.album_artist);
      const explicitAa = rawAa ? (isCompilationArtistName(rawAa) ? 'Various Artists' : primaryArtistName(rawAa, '')) : '';
      const albumName = meta.album || UNKNOWN_ALBUM;
      const rawAlbumKeyNorm = metadataKey(albumName);
      const strippedAlbumName = stripAlbumDiscSuffix(albumName) || albumName;
      const strippedAlbumKeyNorm = metadataKey(strippedAlbumName);
      const primaryArtist = meta.artist || UNKNOWN_ARTIST;
      const dirRaw = extractTrackDirectory(track);
      const dirLeaf = dirRaw ? String(dirRaw).replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop() : '';
      const fromDiscFolder = Boolean(dirLeaf && parseDiscSubfolderInfo(dirLeaf).isDiscFolder);
      const folderKey = normalizeAlbumFolderKey(track);
      const genericAlbum = isGenericCollectionAlbum(albumName);

      let bucketKey = '';
      if (!genericAlbum) {
        if (folderKey) bucketKey = 'dir:' + strippedAlbumKeyNorm + '\t' + folderKey;
        else if (explicitAa) bucketKey = 'aa:' + strippedAlbumKeyNorm + '\t' + metadataKey(explicitAa);
      }

      const item = {
        track,
        albumName,
        rawAlbumKeyNorm,
        strippedAlbumName,
        strippedAlbumKeyNorm,
        fromDiscFolder,
        folderKey,
        primaryArtist,
        explicitAa,
        bucketKey,
        genericAlbum
      };
      perTrackRaw.push(item);

      if (bucketKey) {
        if (!buckets.has(bucketKey)) buckets.set(bucketKey, []);
        buckets.get(bucketKey).push(item);
      }
    }

    const bucketOwner = new Map();
    const bucketMergedDiscs = new Set();
    for (const entry of buckets.entries()) {
      const bKey = entry[0];
      const items = entry[1];
      let chosen = '';

      const distinctRawAlbums = new Set();
      let hasExplicitDiscVariant = false;
      let sampleFolderKey = '';
      const explicitDiscMediumTagRe = /[(\[]\s*(?:cd|disc|disk|sacd|side|dvd|bd)\s*[-_.#]?\s*(?:0*\d{1,2}|[a-d]|[ivx]{1,4})(?:\s*(?:of|\/)\s*(?:0*\d{1,2}|[ivx]{1,4}))?(?:\s*[-_–—:]\s*[^)\]]+)?\s*[)\]]\s*$/i;
      for (let i = 0; i < items.length; i++) {
        distinctRawAlbums.add(items[i].rawAlbumKeyNorm);
        if (!sampleFolderKey && items[i].folderKey) sampleFolderKey = items[i].folderKey;
        if (items[i].albumName !== items[i].strippedAlbumName) {
          if (items[i].fromDiscFolder || explicitDiscMediumTagRe.test(items[i].albumName)) {
            hasExplicitDiscVariant = true;
          }
        }
      }
      if (distinctRawAlbums.size > 1 || hasExplicitDiscVariant) {
        bucketMergedDiscs.add(bKey);
      }

      // 1. Prefer explicit ALBUMARTIST tag within the bucket if present
      const aaCounts = new Map();
      for (let i = 0; i < items.length; i++) {
        const aa = items[i].explicitAa;
        if (aa) aaCounts.set(aa, (aaCounts.get(aa) || 0) + 1);
      }
      if (aaCounts.size > 0) {
        let bestCount = -1;
        for (const pair of aaCounts.entries()) {
          if (pair[1] > bestCount) { bestCount = pair[1]; chosen = pair[0]; }
        }
      } else {
        // 2. Folder + Album grouping: majority primary artist or Various Artists for compilations
        const artistCounts = new Map();
        const displayByNorm = new Map();
        let validTotal = 0;
        for (let i = 0; i < items.length; i++) {
          const pa = items[i].primaryArtist;
          if (!pa || pa === UNKNOWN_ARTIST) continue;
          const pk = metadataKey(pa);
          if (!pk) continue;
          validTotal++;
          if (!displayByNorm.has(pk)) displayByNorm.set(pk, pa);
          artistCounts.set(pk, (artistCounts.get(pk) || 0) + 1);
        }
        if (artistCounts.size === 1) {
          chosen = displayByNorm.get(artistCounts.keys().next().value);
        } else if (artistCounts.size > 1) {
          let topNorm = '';
          let topCount = 0;
          let secondCount = 0;
          for (const pair of artistCounts.entries()) {
            if (pair[1] > topCount) {
              secondCount = topCount;
              topCount = pair[1];
              topNorm = pair[0];
            } else if (pair[1] > secondCount) {
              secondCount = pair[1];
            }
          }
          const isFolderCompilation = Boolean(
            sampleFolderKey &&
            /(?:^|\/)(?:various artists?|va|compilation|soundtrack|ost|nhieu nghe si|tuyen tap)(?:$|\/)/i.test(sampleFolderKey)
          );
          if ((artistCounts.size >= 3 && validTotal > 0 && (topCount / validTotal) <= 0.5) ||
              (artistCounts.size >= 2 && isFolderCompilation)) {
            chosen = 'Various Artists';
          } else if (topNorm) {
            chosen = displayByNorm.get(topNorm);
          }
        }
      }

      if (chosen) bucketOwner.set(bKey, chosen);
    }

    const artists = new Map();
    const albums = new Map();
    const trackInfo = new WeakMap();

    for (let i = 0; i < perTrackRaw.length; i++) {
      const item = perTrackRaw[i];
      const ownerFromBucket = item.bucketKey ? (bucketOwner.get(item.bucketKey) || '') : '';
      const canonicalAlbumArtist = ownerFromBucket || item.explicitAa || item.primaryArtist;
      const isComp = isCompilationArtistName(canonicalAlbumArtist);
      const artistForCard = (!item.genericAlbum && !isComp && canonicalAlbumArtist && canonicalAlbumArtist !== UNKNOWN_ARTIST)
        ? canonicalAlbumArtist
        : (item.primaryArtist && item.primaryArtist !== UNKNOWN_ARTIST ? item.primaryArtist : canonicalAlbumArtist);
      const artistKey = metadataKey(artistForCard || UNKNOWN_ARTIST);
      const albumArtistDisplay = (canonicalAlbumArtist && canonicalAlbumArtist !== UNKNOWN_ARTIST) ? canonicalAlbumArtist : artistForCard;
      const foldDiscName = Boolean(item.bucketKey && bucketMergedDiscs.has(item.bucketKey));
      const effectiveAlbumName = foldDiscName ? item.strippedAlbumName : item.albumName;
      const effectiveAlbumKeyNorm = foldDiscName ? item.strippedAlbumKeyNorm : item.rawAlbumKeyNorm;
      const albumKey = effectiveAlbumKeyNorm + '\t' + metadataKey(albumArtistDisplay || UNKNOWN_ARTIST);

      const resolved = {
        artist: artistForCard || UNKNOWN_ARTIST,
        artistKey: artistKey || metadataKey(UNKNOWN_ARTIST),
        album: effectiveAlbumName,
        albumKey,
        albumArtist: albumArtistDisplay || UNKNOWN_ARTIST,
        isCompilationAlbum: isComp,
        primaryTrackArtist: item.primaryArtist
      };
      trackInfo.set(item.track, resolved);

      if (!artists.has(resolved.artistKey)) {
        artists.set(resolved.artistKey, { key: resolved.artistKey, name: resolved.artist, tracks: [] });
      }
      artists.get(resolved.artistKey).tracks.push(item.track);

      if (!albums.has(resolved.albumKey)) {
        albums.set(resolved.albumKey, { key: resolved.albumKey, name: resolved.album, artist: resolved.albumArtist, tracks: [] });
      }
      albums.get(resolved.albumKey).tracks.push(item.track);
    }

    return {
      artists,
      albums,
      getTrackCollection: function (t) {
        if (t && trackInfo.has(t)) return trackInfo.get(t);
        const m = trackMetadata(t || {});
        const aName = resolveTrackCollectionArtist(t) || m.artist || UNKNOWN_ARTIST;
        const ak = metadataKey(aName);
        return {
          artist: aName,
          artistKey: ak,
          album: m.album,
          albumKey: metadataKey(m.album) + '\t' + ak,
          albumArtist: aName,
          isCompilationAlbum: isCompilationArtistName(aName),
          primaryTrackArtist: m.artist
        };
      }
    };
  }

  // Pha B — Versions kiểu Roon: gộp các bản trùng của cùng một bài
  // (cùng tiêu đề + nghệ sĩ đã chuẩn hoá, bỏ dấu/chữ hoa) thành một
  // nhóm; bản chính là bản chất lượng cao nhất (sample rate, rồi bit
  // depth, rồi dung lượng). Bài không có tiêu đề/nghệ sĩ thật (tên mặc
  // định) không gộp để khỏi nhầm hai bài không tên khác nhau thành một.
  function compareTrackQuality(a, b) {
    const rank = track => ({sampleRate: Number(track && track.sampleRate) || 0, bitDepth: Number(track && track.bitDepth) || 0, size: Number(track && track.size) || 0});
    const ra = rank(a), rb = rank(b);
    return (rb.sampleRate - ra.sampleRate) || (rb.bitDepth - ra.bitDepth) || (rb.size - ra.size);
  }
  function groupTrackVersions(tracks) {
    if (!Array.isArray(tracks)) return [];
    const groups = new Map();
    for (const track of tracks) {
      if (!track || typeof track !== 'object') continue;
      const metadata = trackMetadata(track);
      const key = metadata.title === 'Bài hát không tên' || metadata.artist === UNKNOWN_ARTIST
        ? `id:${track.id}`
        : `${metadataKey(metadata.title)}\t${metadataKey(metadata.artist)}`;
      if (!groups.has(key)) groups.set(key, {key, title: metadata.title, artist: metadata.artist, versions: []});
      groups.get(key).versions.push(track);
    }
    return [...groups.values()].map(group => {
      const versions = [...group.versions].sort(compareTrackQuality);
      return {...group, primary: versions[0], versions};
    });
  }

  // Pha B — lời đồng bộ .lrc: [mm:ss.xx] (1-3 chữ số thập phân), nhiều mốc
  // trên một dòng, thẻ Enhanced LRC <mm:ss.xx> từng từ, thẻ [offset:±ms]
  // (cộng vào mọi mốc), thẻ metadata [ti:/ar:/al:] bị bỏ qua. Trả về mảng
  // đã sắp xếp theo thời gian; đầu vào không phải chuỗi trả về [].
  function parseLyrics(text) {
    if (typeof text !== 'string') return [];
    const offset = text.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
    const offsetMs = offset ? Number(offset[1]) : 0;
    const entries = [];
    for (const rawLine of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
      const times = [...rawLine.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d+))?\]/g)];
      if (!times.length) continue;
      const lyric = rawLine.replace(/\[(\d{1,3}):(\d{2})(?:[.:](\d+))?\]/g, '').replace(/<\d{1,3}:\d{2}(?:[.:]\d+)?>/g, '').trim();
      if (!lyric) continue;
      let firstTimeMs = null;
      for (const match of times) {
        const minutes = Number(match[1]);
        const seconds = Number(match[2]);
        if (seconds >= 60) continue;
        const fractionSec = match[3] ? Number('0.' + match[3]) : 0;
        const totalSec = Math.max(0, Math.round((minutes * 60 + seconds + fractionSec + (offsetMs / 1000)) * 10000) / 10000);
        const timeMs = Math.max(0, totalSec * 1000);
        if (firstTimeMs === null) firstTimeMs = timeMs;
        const line = {time: totalSec, text: lyric};
        const words = parseKaraokeWords(rawLine, timeMs, offsetMs, (timeMs - firstTimeMs) / 1000, false);
        Object.defineProperty(line, 'words', {
          value: words,
          enumerable: false,
          writable: true,
          configurable: true
        });
        entries.push(line);
      }
    }
    return entries.sort((a, b) => a.time - b.time);
  }

  // Pha C — tách mốc thời gian từng từ cho Karaoke Enhanced LRC: <mm:ss.xx>
  // hoặc <mm:ss.xxx>; trả về mảng [{time, text}] đã cộng offsetMs và sắp
  // xếp theo thời gian; trả về [] nếu không có thẻ từ hoặc content không hợp lệ.
  function parseKaraokeWords(content, lineTimeMs = 0, offsetMs = 0, relativeOffsetSec = 0, sort = true) {
    if (typeof content !== 'string') return [];
    const clean = content.replace(/\[(\d{1,3}):(\d{2})(?:[.:](\d+))?\]/g, '').trim();
    const tagRegex = /<(\d{1,3}):(\d{2})(?:[.:](\d+))?>/g;
    const matches = [...clean.matchAll(tagRegex)];
    if (!matches.length) return [];

    const words = [];
    const off = Number(offsetMs) || 0;
    const relOffset = Number(relativeOffsetSec) || 0;

    // Chữ đứng trước mốc từ đầu tiên (nếu có) lấy theo mốc của dòng
    if (matches[0].index > 0) {
      const prefix = clean.slice(0, matches[0].index).trim();
      if (prefix) {
        const timeMs = Math.max(0, Number(lineTimeMs) || 0);
        words.push({ time: Math.round((timeMs / 1000) * 10000) / 10000, text: prefix });
      }
    }

    for (let i = 0; i < matches.length; i++) {
      const match = matches[i];
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      if (seconds >= 60) continue;
      const fractionSec = match[3] ? Number('0.' + match[3]) : 0;
      const wordSec = minutes * 60 + seconds + fractionSec + (off / 1000) + relOffset;
      const time = Math.round(Math.max(0, wordSec) * 10000) / 10000;
      const startIndex = match.index + match[0].length;
      const endIndex = i + 1 < matches.length ? matches[i + 1].index : clean.length;
      const wordText = clean.slice(startIndex, endIndex).trim();
      if (wordText) {
        words.push({ time, text: wordText });
      }
    }
    return sort ? words.sort((a, b) => a.time - b.time) : words;
  }

  // Từ đang hát tại `seconds`: chỉ số của từ cuối cùng có time <= seconds,
  // -1 khi chưa tới từ đầu tiên hoặc đầu vào không hợp lệ.
  function lyricWordAt(words, seconds) {
    if (!Array.isArray(words) || !words.length) return -1;
    const current = Number(seconds);
    if (Number.isNaN(current)) return -1;
    let index = -1;
    for (let i = 0; i < words.length; i++) {
      const time = Number(words[i] && words[i].time);
      if (Number.isFinite(time) && time <= current) index = i;
    }
    return index;
  }

  // Dòng lời đang hát tại `seconds`: chỉ số của mốc cuối cùng <= seconds,
  // -1 khi chưa tới dòng đầu hoặc đầu vào không hợp lệ.
  function lyricLineAt(lines, seconds) {
    if (!Array.isArray(lines) || !lines.length) return -1;
    const current = Number(seconds);
    if (!Number.isFinite(current)) return -1;
    let index = -1;
    for (let i = 0; i < lines.length; i++) {
      const time = Number(lines[i] && lines[i].time);
      if (Number.isFinite(time) && time <= current) index = i;
    }
    return index;
  }

  // Pha B — có nên tự cuộn dòng lời đang hát vào giữa panel lời không:
  // chỉ cuộn khi dòng nằm ngoài khung nhìn của panel (thò lên trên hoặc
  // thò xuống dưới); dòng đã hiện đủ thì giữ nguyên vị trí cuộn do người
  // dùng chọn, tránh scrollIntoView giật khung mỗi lần đổi dòng. Rect bẩn
  // (null/NaN, khung nhìn rỗng) thì không cuộn.
  function shouldScrollLyricIntoView(containerRect, rowRect) {
    if (!containerRect || !rowRect) return false;
    const top = Number(containerRect.top);
    const bottom = Number(containerRect.bottom);
    const rowTop = Number(rowRect.top);
    const rowBottom = Number(rowRect.bottom);
    if (![top, bottom, rowTop, rowBottom].every(Number.isFinite)) return false;
    if (bottom <= top) return false;
    return rowTop < top || rowBottom > bottom;
  }

  // Pha C — đọc cấu hình cloud đã lưu: JSON bẩn (cắt cụt, không phải object)
  // thì trả về {} thay vì ném SyntaxError làm hỏng đăng nhập/khôi phục phiên.
  function parseCloudConfig(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return {};
    let parsed;
    try { parsed = JSON.parse(raw); } catch (error) { return {}; }
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  }

  // Pha A — nạp trước (pre-decode) bài kế tiếp để phát gapless 0 ms: bắt đầu
  // nạp khi bài hiện tại còn PRELOAD_LEAD_SECONDS giây (đủ thời gian lấy URL
  // ký cloud + đệm deck chờ trước khi bài hiện tại kết thúc). So sánh URL sau
  // khi phân giải tương đối, vì standbyAudio.src luôn là URL tuyệt đối trong
  // khi preloadReadyUrl có thể là đường dẫn tương đối — so sánh chuỗi thô sẽ
  // gọi preloadNext lặp lại mỗi lần timeupdate. Live stream (duration vô
  // hạn), NaN, duration 0 hay currentTime âm đều trả về false.
  const PRELOAD_LEAD_SECONDS = 15;
  function shouldPreloadNext(duration, currentTime, standbySrc = '', preloadReadyUrl = '', leadSeconds = PRELOAD_LEAD_SECONDS, baseUrl = '') {
    const total = Number(duration), position = Number(currentTime), lead = Number(leadSeconds);
    if (!Number.isFinite(total) || total <= 0) return false;
    if (!Number.isFinite(position) || position < 0) return false;
    if (!Number.isFinite(lead) || lead < 0) return false;
    if (total - position > lead) return false;
    const standby = String(standbySrc || '');
    const ready = String(preloadReadyUrl || '');
    if (!standby || !ready) return true;
    try {
      const base = baseUrl || 'http://localhost/';
      return new URL(standby, base).href !== new URL(ready, base).href;
    } catch (error) { return standby !== ready; }
  }

  // Pha B — tua nhanh bằng phím [ ] / ← / →: vị trí mới luôn kẹp trong
  // [0, duration]; live stream (duration vô hạn), NaN hay duration 0 thì
  // giữ nguyên vị trí hiện tại thay vì nhảy về 0 hay NaN.
  function clampSeekTime(currentTime, duration, deltaSeconds) {
    const current = Number.isFinite(currentTime) ? currentTime : 0;
    if (!Number.isFinite(duration) || duration <= 0) return current;
    const delta = Number.isFinite(deltaSeconds) ? deltaSeconds : 0;
    return Math.min(Math.max(0, current + delta), duration);
  }

  // Pha A — crossfade đẳng công suất khi chuyển bài: gain deck cũ = cos(θ),
  // deck mới = sin(θ) với θ = (π/2)·tiến độ; cos²+sin² = 1 nên tổng công
  // suất không đổi, không hụt âm lượng giữa bài như fade tuyến tính.
  // Tiến độ ngoài [0,1] được kẹp về biên; đầu vào không phải số coi như
  // chưa fade (deck cũ giữ nguyên, deck mới im). Thời lượng crossfade
  // tối đa 5 giây; giá trị ngoài khoảng hoặc không phải số kẹp về biên
  // hoặc fallback (mặc định 0 = tắt).
  const CROSSFADE_MAX_SECONDS = 5;

  const CROSSFADE_CURVE_PROFILES = {
    'equal-power': {
      id: 'equal-power',
      name: 'Đẳng công suất (Equal Power)',
      description: 'Duy trì tổng công suất âm học không đổi (cos/sin), âm lượng mượt mà không bị hụt ở giữa bản nhạc.',
      formula: 'cos(t·π/2) / sin(t·π/2)'
    },
    'linear': {
      id: 'linear',
      name: 'Tuyến tính (Linear Gain)',
      description: 'Hòa âm suy giảm dần đều theo biên độ (1-t / t), lý tưởng cho nhạc giao hưởng, acoustic và ambient.',
      formula: '(1 - t) / t'
    },
    'exponential': {
      id: 'exponential',
      name: 'Mạnh mẽ (Log-Exponential / Club)',
      description: 'Giữ năng lượng bản nhạc cũ dài hơn và bùng nổ chuyển sang bài mới, tối ưu cho EDM, Dance và Hip-hop.',
      formula: 'sqrt(1 - t) / sqrt(t)'
    },
    's-curve': {
      id: 's-curve',
      name: 'Mềm mại (Smooth S-Curve / Sigmoid)',
      description: 'Đường cong mượt mà bậc 3 (Smoothstep) triệt tiêu hoàn toàn rung chấn chuyển tiếp ở hai đầu mút.',
      formula: 'smoothstep(3t² - 2t³)'
    },
    'sub-bass-blend': {
      id: 'sub-bass-blend',
      name: 'Bảo toàn năng lượng dải trầm (Sub-Bass Energy Preservation)',
      description: 'Duy trì trọn vẹn xung lực Sub-bass khi chuyển giao bài hát, chuyển mượt dải trung cao mà không hụt âm trầm.',
      formula: 'cos(t·π/2.15) / sin(t·π/1.85)'
    }
  };

  function calculateCrossfadeGains(progress, curveType = 'equal-power') {
    const t = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
    const type = CROSSFADE_CURVE_PROFILES[curveType] ? curveType : 'equal-power';

    if (type === 'linear') {
      return { out: 1 - t, in: t };
    }

    if (type === 'exponential') {
      return { out: Math.sqrt(1 - t), in: Math.sqrt(t) };
    }

    if (type === 's-curve') {
      const s = t * t * (3 - 2 * t);
      const angle = s * Math.PI / 2;
      return { out: Math.cos(angle), in: Math.sin(angle) };
    }

    if (type === 'sub-bass-blend') {
      if (t <= 0) return { out: 1, in: 0 };
      if (t >= 1) return { out: 0, in: 1 };
      const outGain = Math.pow(Math.cos(t * Math.PI / 2), 0.7);
      const inGain = Math.pow(Math.sin(t * Math.PI / 2), 0.7);
      return {
        out: Math.min(1, Math.max(0, outGain)),
        in: Math.min(1, Math.max(0, inGain))
      };
    }

    // Default: equal-power
    const angle = t * Math.PI / 2;
    return { out: Math.cos(angle), in: Math.sin(angle) };
  }

  function crossfadeGains(progress) {
    return calculateCrossfadeGains(progress, 'equal-power');
  }

  function clampCrossfadeSeconds(value, fallback = 0) {
    const seconds = Number(value);
    const fallbackSeconds = Number.isFinite(fallback) ? fallback : 0;
    if (!Number.isFinite(seconds)) return Math.min(CROSSFADE_MAX_SECONDS, Math.max(0, fallbackSeconds));
    return Math.min(CROSSFADE_MAX_SECONDS, Math.max(0, seconds));
  }

  function formatCrossfadeSummary(seconds, curveId = 'equal-power') {
    const s = clampCrossfadeSeconds(seconds, 0);
    if (s <= 0) return 'Tắt (Chuyển bài lập tức)';
    const profile = CROSSFADE_CURVE_PROFILES[curveId] || CROSSFADE_CURVE_PROFILES['equal-power'];
    return `${s}s · ${profile.name}`;
  }

  function shouldAutoCrossfade(currentTime, duration, crossfadeSeconds, options = {}) {
    if (options && options.isNativeBitPerfect) return false;
    const seconds = clampCrossfadeSeconds(crossfadeSeconds, 0);
    if (seconds <= 0) return false;
    const cur = Number(currentTime);
    const dur = Number(duration);
    const lead = Number(options.leadMargin) || 0;
    if (!Number.isFinite(cur) || !Number.isFinite(dur) || dur <= seconds) return false;
    if (options.isPaused || options.isSliceWaiting) return false;
    if (options.repeatMode === 2) return false;
    if (options.hasNextTrack === false) return false;
    return cur >= dur - (seconds + lead);
  }

  function resolveEffectiveTrackTiming(track, elementCurrentTime, elementDuration) {
    const curRaw = Number(elementCurrentTime);
    const durRaw = Number(elementDuration);
    if (track && track.cueStart !== undefined && track.cueStart !== null) {
      const cueStart = Number.isFinite(Number(track.cueStart)) ? Math.max(0, Number(track.cueStart)) : 0;
      const cueEnd = (track.cueEnd !== undefined && track.cueEnd !== null && Number.isFinite(Number(track.cueEnd)) && Number(track.cueEnd) > cueStart)
        ? Number(track.cueEnd)
        : 0;
      const trackCur = Number.isFinite(curRaw) ? Math.max(0, curRaw - cueStart) : 0;
      let trackDur = 0;
      if (cueEnd > cueStart) {
        trackDur = cueEnd - cueStart;
      } else if (Number.isFinite(Number(track.duration)) && Number(track.duration) > 0) {
        trackDur = Number(track.duration);
      } else if (Number.isFinite(durRaw) && durRaw > cueStart) {
        trackDur = Math.max(0, durRaw - cueStart);
      }
      return { isCue: true, cueStart, cueEnd, currentTime: trackCur, duration: trackDur };
    }
    const trackCur = Number.isFinite(curRaw) ? Math.max(0, curRaw) : 0;
    const trackDur = (Number.isFinite(durRaw) && durRaw > 0)
      ? durRaw
      : ((track && Number.isFinite(Number(track.duration)) && Number(track.duration) > 0) ? Number(track.duration) : 0);
    return { isCue: false, cueStart: 0, cueEnd: 0, currentTime: trackCur, duration: trackDur };
  }

  // Pha C — giới hạn danh mục cloud trong IndexedDB: chỉ giữ maxEntries mục
  // mới nhất theo savedAt; mục thiếu savedAt (catalog cũ) bị coi là cũ nhất
  // nên xóa trước. Trả về danh sách id cần xóa, theo thứ tự cũ -> mới.
  const MAX_CLOUD_CATALOG_ENTRIES = 50000;
  function pruneCatalogEntries(entries, maxEntries = MAX_CLOUD_CATALOG_ENTRIES) {
    if (!Array.isArray(entries)) return [];
    const max = Number.isFinite(maxEntries) ? Math.floor(maxEntries) : MAX_CLOUD_CATALOG_ENTRIES;
    const withId = entries.filter(entry => entry && typeof entry.id === 'string' && entry.id);
    if (withId.length <= Math.max(0, max)) return [];
    const ranked = withId.map((entry, index) => ({id: entry.id, savedAt: Number.isFinite(entry.savedAt) ? entry.savedAt : -Infinity, index}));
    ranked.sort((a, b) => (a.savedAt - b.savedAt) || (a.index - b.index));
    return ranked.slice(0, withId.length - Math.max(0, max)).map(item => item.id);
  }

  // Pha C — tổng ngân sách ảnh bìa cho catalog cloud trong IndexedDB:
  // giới hạn từng mục 512 KiB chưa đủ — 1000 mục có thể phình tới ~512 MB
  // base64 khi khôi phục offline. Giữ ảnh của các mục mới nhất cho tới khi
  // đủ MAX_CATALOG_COVER_TOTAL_CHARS, các mục cũ hơn bị đặt cover = null
  // (lần đồng bộ sau nạp lại metadata). Ảnh URL https không tính vào ngân
  // sách vì chỉ là chuỗi ngắn; mục thiếu savedAt được coi là cũ nhất.
  const MAX_CATALOG_COVER_TOTAL_CHARS = 8 * 1024 * 1024;
  function buildCatalogCoverDedupScope(entry) {
    if (!entry || typeof entry !== 'object') return '';
    const src = entry.source ? String(entry.source).toLowerCase() : '';
    const rawAlbum = cleanMetadataValue(entry.album, '');
    if (rawAlbum && rawAlbum !== UNKNOWN_ALBUM && rawAlbum !== 'FiiO Internal & SD Card') {
      const albKey = metadataKey(rawAlbum);
      const artKey = metadataKey(resolveTrackCollectionArtist(entry));
      if (albKey) return src + '\ta:' + albKey + '\t' + artKey;
    }
    if (entry.remoteFolderId) {
      return src + '\tf:' + String(entry.remoteFolderId);
    }
    const dir = extractTrackDirectory(entry);
    if (dir) {
      return src + '\td:' + String(dir).replace(/\\/g, '/').toLowerCase();
    }
    return '';
  }

  function deduplicateCatalogCovers(entries) {
    if (!Array.isArray(entries)) return [];
    const ranked = entries
      .map((entry, index) => ({
        entry,
        savedAt: entry && Number.isFinite(entry.savedAt) ? entry.savedAt : -Infinity,
        index
      }))
      .filter(item => item.entry && typeof item.entry.id === 'string' && item.entry.id);
    ranked.sort((a, b) => (b.savedAt - a.savedAt) || (b.index - a.index));
    const seenByScope = new Map();
    const dropped = new Set();
    for (let i = 0; i < ranked.length; i++) {
      const entry = ranked[i].entry;
      const cover = (typeof entry.cover === 'string' && entry.cover.startsWith('data:image')) ? entry.cover : null;
      if (!cover) continue;
      const scope = buildCatalogCoverDedupScope(entry);
      if (!scope) continue;
      let coverSet = seenByScope.get(scope);
      if (!coverSet) {
        coverSet = new Set();
        seenByScope.set(scope, coverSet);
      }
      if (coverSet.has(cover)) {
        dropped.add(entry.id);
      } else {
        coverSet.add(cover);
      }
    }
    if (dropped.size === 0) return entries.slice();
    return entries.map(entry => (entry && dropped.has(entry.id) ? {...entry, cover: null} : entry));
  }

  function capCatalogCovers(entries, maxTotalChars = MAX_CATALOG_COVER_TOTAL_CHARS) {
    if (!Array.isArray(entries)) return [];
    const deduped = deduplicateCatalogCovers(entries);
    const max = Number.isFinite(maxTotalChars) ? Math.floor(maxTotalChars) : MAX_CATALOG_COVER_TOTAL_CHARS;
    const ranked = deduped
      .map((entry, index) => ({entry, savedAt: entry && Number.isFinite(entry.savedAt) ? entry.savedAt : -Infinity, index}))
      .filter(item => item.entry && typeof item.entry.id === 'string' && item.entry.id);
    ranked.sort((a, b) => (b.savedAt - a.savedAt) || (b.index - a.index));
    const dropped = new Set();
    let used = 0;
    for (const {entry} of ranked) {
      const cover = typeof entry.cover === 'string' && entry.cover.startsWith('data:image') ? entry.cover : null;
      if (!cover) continue;
      if (used + cover.length <= Math.max(0, max)) { used += cover.length; continue; }
      dropped.add(entry.id);
    }
    return deduped.map(entry => (entry && dropped.has(entry.id) ? {...entry, cover: null} : entry));
  }

  // Pha C — siết catalog cloud khi khôi phục từ IndexedDB: catalog do bản
  // cũ ghi (hoặc lần dọn sau ghi thất bại lặng) có thể vượt 1000 mục /
  // 8 MiB ảnh bìa; chỉ nạp 1000 mục mới nhất và bỏ ảnh bìa cũ vượt ngân
  // sách trước khi đưa vào RAM lúc mở app, tránh phình bộ nhớ ngay từ
  // lần khởi động. Trả về {entries, changed}: entries đã lọc giữ nguyên
  // thứ tự gốc, mục thiếu id bị bỏ; changed = true khi kho cần dọn lại
  // ở nền (có mục quá hạn, ảnh bị bỏ, hoặc mục không hợp lệ).
  function prepareRestoredCatalog(entries, maxEntries = MAX_CLOUD_CATALOG_ENTRIES, maxTotalChars = MAX_CATALOG_COVER_TOTAL_CHARS) {
    if (!Array.isArray(entries)) return {entries: [], changed: false};
    const stale = new Set(pruneCatalogEntries(entries, maxEntries));
    const capped = capCatalogCovers(entries, maxTotalChars);
    const usable = capped.filter(entry => entry && typeof entry.id === 'string' && entry.id && !stale.has(entry.id));
    const coverChanged = capped.some((entry, index) => entry && entries[index] && entry.cover !== entries[index].cover);
    return {entries: usable, changed: stale.size > 0 || coverChanged || usable.length !== entries.length};
  }

  // Pha C — cache lát đầu trong IndexedDB: giữ tối đa 20 lát (mỗi lát 1 MB,
  // ~20 MB) mới nhất theo savedAt; mục thiếu key/size/savedAt bị coi là cũ
  // nhất nên xóa trước. Trả về danh sách key cần xóa, cũ -> mới.
  const FIRST_SLICE_CACHE_MAX_ENTRIES = 20;
  const FIRST_SLICE_CACHE_MAX_BYTES = 20 * 1024 * 1024;
  // Pha C — lát PCM đầu DSD (~2 giây) ở tốc độ xuất cao (192 kHz,
  // 24-bit stereo) nặng tới ~2.3 MB nên giới hạn ghi cache riêng là
  // 3 MB, vẫn nằm trong ngân sách chung 20 lát / 20 MB của
  // pruneSliceCacheEntries (lát quá lớn tự bị loại khi dọn kho).
  const DSD_FIRST_SLICE_CACHE_MAX_BYTES = 3 * 1024 * 1024;
  // Pha C — lát PCM đầu DSD là âm thanh đã giải mã nên chỉ hợp lệ với
  // đúng thông số giải mã lúc ghi (tốc độ xuất PCM + bit depth); lát
  // FLAC là byte gốc của file nên không cần đối chiếu meta (không có kỳ
  // vọng thì luôn hợp lệ). Mục cũ không có meta thì coi là hết hạn để
  // worker giải mã lại một lần rồi ghi meta mới; meta bẩn (không phải
  // số) cũng hết hạn thay vì phát nhầm lát sai tốc độ/bit depth.
  function sliceCacheMetaMatches(entryMeta, expectedMeta) {
    if (!expectedMeta || typeof expectedMeta !== 'object') return true;
    if (!entryMeta || typeof entryMeta !== 'object') return false;
    const rate = Number(entryMeta.dsdRate), expectedRate = Number(expectedMeta.dsdRate);
    const depth = Number(entryMeta.dsdDepth), expectedDepth = Number(expectedMeta.dsdDepth);
    if (!Number.isFinite(rate) || !Number.isFinite(expectedRate) || rate !== expectedRate) return false;
    if (!Number.isFinite(depth) || !Number.isFinite(expectedDepth) || depth !== expectedDepth) return false;
    return true;
  }
  function pruneSliceCacheEntries(entries, maxEntries = FIRST_SLICE_CACHE_MAX_ENTRIES, maxBytes = FIRST_SLICE_CACHE_MAX_BYTES) {
    if (!Array.isArray(entries)) return [];
    const maxCount = Number.isFinite(maxEntries) ? Math.floor(maxEntries) : FIRST_SLICE_CACHE_MAX_ENTRIES;
    const maxTotal = Number.isFinite(maxBytes) ? Math.floor(maxBytes) : FIRST_SLICE_CACHE_MAX_BYTES;
    const usable = entries.filter(entry => entry && typeof entry.key === 'string' && entry.key);
    if (!usable.length) return [];
    const ranked = usable.map((entry, index) => ({key: entry.key, size: Number.isFinite(entry.size) && entry.size > 0 ? entry.size : 0, savedAt: Number.isFinite(entry.savedAt) ? entry.savedAt : -Infinity, index}));
    ranked.sort((a, b) => (a.savedAt - b.savedAt) || (a.index - b.index));
    let totalBytes = ranked.reduce((sum, item) => sum + item.size, 0);
    const evict = [];
    while ((ranked.length - evict.length > Math.max(0, maxCount) || totalBytes > Math.max(0, maxTotal)) && evict.length < ranked.length) { const oldest = ranked[evict.length]; evict.push(oldest.key); totalBytes -= oldest.size; }
    return evict;
  }

  // Pha A — đồng hồ đo mức Peak/RMS thật từ AnalyserNode: dữ liệu miền thời
  // gian là byte 0–255 (128 = im lặng); peak/RMS tính trên biên độ tuyến
  // tính rồi đổi sang dBFS, im lặng tuyệt đối hiển thị -96 dB thay vì -Infinity.
  function peakRmsFromTimeDomain(data) {
    if (!data || typeof data.length !== 'number' || !data.length) return {peak: 0, rms: 0, peakDb: -96, rmsDb: -96};
    let peak = 0, sumSquares = 0;
    for (let i = 0; i < data.length; i++) {
      const sample = (Number(data[i]) - 128) / 128;
      if (!Number.isFinite(sample)) continue;
      const abs = Math.abs(sample);
      if (abs > peak) peak = abs;
      sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / data.length);
    const toDb = value => value > 0 ? Math.max(-96, 20 * Math.log10(value)) : -96;
    return {peak, rms, peakDb: toDb(peak), rmsDb: toDb(rms)};
  }

  // Pha B — hàng đợi hiển thị bài đang phát ghim đầu danh sách, rồi tới các
  // bài phát tiếp theo; bài đang phát nếu lọt vào danh sách chờ thì không lặp lại.
  function queueDisplayOrder(currentTrack, queuedTracks) {
    const queued = Array.isArray(queuedTracks) ? queuedTracks.filter(Boolean) : [];
    if (!currentTrack) return queued;
    return [currentTrack, ...queued.filter(track => track.id !== currentTrack.id)];
  }

  // Pha A — Cân bằng kênh âm thanh trái/phải Stereo Balance [-1, 1]:
  // kẹp giá trị an toàn trong khoảng [-1, 1] và định dạng hiển thị cho người dùng.
  function clampBalance(value, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(-1, Math.min(1, num));
  }

  function formatBalance(value) {
    const clamped = clampBalance(value, 0);
    const rounded = Math.round(clamped * 100);
    if (rounded === 0) return 'Giữa';
    if (rounded < 0) return `Trái ${Math.abs(rounded)}%`;
    return `Phải ${rounded}%`;
  }

  // Pha A — DSP Crossfeed kiểu Roon cho nghe tai nghe [0, 1]: trộn một phần tín hiệu
  // kênh đối diện qua lọc thấp 700 Hz + trễ 0,3 ms, gain chéo tối đa 0,35 (≈ −9 dB).
  const CROSSFEED_CUTOFF_HZ = 700;
  const CROSSFEED_DELAY_S = 0.0003;
  const CROSSFEED_MAX_GAIN = 0.35;

  function clampCrossfeed(value, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(1, num));
  }

  function crossfeedCrossGain(value) {
    return clampCrossfeed(value, 0) * CROSSFEED_MAX_GAIN;
  }

  function formatCrossfeed(value) {
    const clamped = clampCrossfeed(value, 0);
    if (clamped <= 0) return 'Tắt';
    return `${Math.round(clamped * 100)}%`;
  }

  // Pha A — DSP Crossfeed Matrix & Standards cho nghe tai nghe audiophile
  const CROSSFEED_PRESETS = Object.freeze({
    bauer: {
      id: 'bauer',
      name: 'Bauer Stereophonic (Roon Standard)',
      cutoffHz: 700,
      delaySeconds: 0.0003,
      crossGainMax: 0.35,
      directGainScale: 0.98,
      description: 'Mô hình Bauer chuẩn mực Roon, tự nhiên, tái tạo trường âm loa nổi trước mặt'
    },
    meier: {
      id: 'meier',
      name: 'Jan Meier Natural Crossfeed',
      cutoffHz: 650,
      delaySeconds: 0.00025,
      crossGainMax: 0.38,
      directGainScale: 1.0,
      description: 'Mạch Jan Meier tối ưu giọng ca trung tính, giảm thiểu hiện tượng mệt mỏi thính giác'
    },
    chu_moy: {
      id: 'chu_moy',
      name: 'Chu Moy Modified Linkwitz',
      cutoffHz: 750,
      delaySeconds: 0.00035,
      crossGainMax: 0.30,
      directGainScale: 0.96,
      description: 'Thiết kế Chu Moy mộc mạc, phù hợp cho tai nghe closed-back cách âm sâu'
    },
    binaural_studio: {
      id: 'binaural_studio',
      name: 'Binaural Studio Monitor (±30°)',
      cutoffHz: 850,
      delaySeconds: 0.00028,
      crossGainMax: 0.28,
      directGainScale: 0.99,
      description: 'Mô phỏng vị trí 2 loa kiểm âm studio đặt góc 30 độ chuẩn phòng thu'
    }
  });

  function getCrossfeedPreset(key) {
    if (!key || typeof key !== 'string') return CROSSFEED_PRESETS.bauer;
    return CROSSFEED_PRESETS[key] || CROSSFEED_PRESETS.bauer;
  }

  function listCrossfeedPresets() {
    return Object.values(CROSSFEED_PRESETS);
  }

  function calculateCrossfeedMatrixParams(presetKey, intensity = 0) {
    const preset = getCrossfeedPreset(presetKey);
    const clampedIntensity = clampCrossfeed(intensity, 0);

    const crossGain = clampedIntensity * preset.crossGainMax;
    const directGain = clampedIntensity > 0
      ? Math.sqrt(Math.max(0.5, 1 - Math.pow(crossGain, 2))) * preset.directGainScale
      : 1.0;

    return {
      presetId: preset.id,
      presetName: preset.name,
      cutoffHz: preset.cutoffHz,
      delaySeconds: preset.delaySeconds,
      crossGain: Number(crossGain.toFixed(4)),
      directGain: Number(directGain.toFixed(4)),
      intensity: clampedIntensity,
      isActive: clampedIntensity > 0
    };
  }

  function formatCrossfeedMatrixSummary(params) {
    if (!params || !params.isActive) return 'Crossfeed: Tắt';
    const ms = (params.delaySeconds * 1000).toFixed(2);
    const db = (20 * Math.log10(Math.max(0.0001, params.crossGain))).toFixed(1);
    return `⚡ ${params.presetName} (${params.cutoffHz}Hz · ${ms}ms · ${db}dB)`;
  }

  // Pha B — Signal Path kiểu Roon trong Phòng nghe: tính toán chuỗi Nguồn → Giải mã → DSP → Đầu ra
  // từ metadata kỹ thuật của bài hát và cấu hình Web Audio Graph hiện tại.
  function computeSignalPath(track, options = {}) {
    if (!track || typeof track !== 'object') {
      return {
        qualityTier: 'standard',
        qualityLabel: 'READY',
        hasDsp: false,
        steps: []
      };
    }

    const isDsd = !!track.isDsd;
    const sampleRate = Number(track.sampleRate) || 0;
    const bitDepth = Number(track.bitDepth) || 0;
    const format = String(track.format || (isDsd ? 'DSD' : 'Âm thanh')).toUpperCase();
    const channels = Number(track.channels) || 2;
    const channelText = channels === 1 ? 'Mono (1 kênh)' : channels === 2 ? 'Stereo (2 kênh)' : `${channels} kênh`;

    const sourceLabels = {
      local: 'Tệp nội bộ trên thiết bị',
      google: 'Google Drive (Stream trực tiếp)',
      onedrive: 'Microsoft OneDrive (SharePoint / Graph)',
      url: 'URL mạng trực tiếp / WebDAV'
    };
    const sourceName = sourceLabels[track.source] || `Nguồn ${track.source || 'không xác định'}`;

    // 1. Stage: Source
    let sourceFormatLabel = format;
    let sourceTechLabel = '';
    if (isDsd) {
      const mult = track.dsdMultiplier || (sampleRate ? Math.round(sampleRate / 44100) : 64);
      sourceFormatLabel = `DSD${mult} (${format})`;
      sourceTechLabel = sampleRate ? `${(sampleRate / 1000000).toFixed(2)} MHz · 1-bit` : '1-bit';
    } else if (sampleRate && bitDepth) {
      sourceTechLabel = `${(sampleRate / 1000).toFixed(sampleRate % 1000 ? 1 : 0)} kHz · ${bitDepth}-bit`;
    } else if (sampleRate) {
      sourceTechLabel = `${(sampleRate / 1000).toFixed(sampleRate % 1000 ? 1 : 0)} kHz`;
    } else {
      sourceTechLabel = channelText;
    }

    const sourceStep = {
      stage: 'source',
      title: 'Nguồn phát (Source)',
      description: `${sourceFormatLabel} · ${sourceTechLabel}`,
      detail: `${sourceName} · ${channelText}`,
      badge: sourceFormatLabel,
      icon: 'source'
    };

    const isNativeBp = Boolean(options.isNativeBitPerfect && !isDsd);
    const isWebBp = Boolean(!isNativeBp && options.bitPerfectEnabled && !isDsd);
    const lockedBp = (options.bitPerfectLockedFormat && typeof options.bitPerfectLockedFormat === 'object')
      ? options.bitPerfectLockedFormat
      : null;

    // 2. Stage: Decode
    let decodeStep;
    if (isDsd) {
      const targetRate = options.dsdOutputRate || track.pcmRate || 44100;
      const targetDepth = options.dsdOutputDepth || track.pcmBitDepth || 16;
      decodeStep = {
        stage: 'decode',
        title: 'Giải mã DSD (Decoder)',
        description: `Decimation FIR 48-tap → PCM ${(targetRate / 1000).toFixed(1)} kHz / ${targetDepth}-bit`,
        detail: 'Giải mã phần mềm thời gian thực bằng Web Worker (dsd2pcm)',
        badge: 'DSD → PCM',
        icon: 'decode'
      };
    } else if (isNativeBp) {
      decodeStep = {
        stage: 'decode',
        title: 'Giải mã & truyền tải Native (Bit-Perfect)',
        description: 'Android MediaCodec → AudioTrack Direct (Bit-Perfect)',
        detail: 'Giải mã trực tiếp trên tầng Native Android, không qua Web Audio',
        badge: (lockedBp && lockedBp.mixerBitPerfect) ? 'Bit-Perfect Direct' : 'Direct PCM',
        icon: 'decode'
      };
    } else {
      const isLossless = ['FLAC', 'WAV', 'AIFF', 'ALAC'].includes(format);
      decodeStep = {
        stage: 'decode',
        title: 'Giải mã âm thanh (Decoder)',
        description: isLossless ? `${format} Lossless Decode (Không mất mát dữ liệu)` : `${format} Audio Decode (Web Audio API)`,
        detail: isLossless ? 'Trình duyệt giải mã dòng byte nguyên bản' : 'Trình duyệt giải mã luồng âm thanh nén',
        badge: isLossless ? 'Lossless' : 'Compressed',
        icon: 'decode'
      };
    }

    // 3. Stage: DSP
    const dspActive = [];
    if (!isNativeBp && !isWebBp) {
    if (options.eqEnabled) {
      const presetLabel = options.eqPreset ? ((options.eqPresetLabels && options.eqPresetLabels[options.eqPreset]) || options.eqPreset) : 'Tùy chỉnh';
      const preampText = Number.isFinite(options.eqPreamp) ? ` (Preamp ${options.eqPreamp.toFixed(1)} dB)` : '';
      dspActive.push(`Parametric EQ: ${presetLabel}${preampText}`);
    }
    if (Number.isFinite(options.stereoBalance) && Math.abs(options.stereoBalance) > 0.01) {
      const pct = Math.round(options.stereoBalance * 100);
      dspActive.push(`Cân bằng L/R: ${pct < 0 ? `Trái ${Math.abs(pct)}%` : `Phải ${pct}%`}`);
    }
    if (options.crossfeedEnabled && Number(options.crossfeedAmount) > 0) {
      dspActive.push(`Crossfeed tai nghe: ${Math.round(options.crossfeedAmount * 100)}%`);
    }
    if (options.replayGainEnabled && options.replayGainText) {
      dspActive.push(`ReplayGain: ${options.replayGainText}`);
    }
    if ((Number.isFinite(options.toneBass) && Math.abs(options.toneBass) > 0.05) || (Number.isFinite(options.toneTreble) && Math.abs(options.toneTreble) > 0.05)) {
      const toneText = formatToneSummary(options.toneBass, options.toneTreble);
      if (toneText && toneText !== '0 dB') {
        dspActive.push(`Âm sắc: ${toneText}`);
      }
    }
    if (options.autoEqProfile && options.autoEqProfile !== 'none') {
      const profile = getAutoEqProfile(options.autoEqProfile);
      if (profile) {
        const prefix = (profile.category === 'Target Curve') ? 'Target Curve' : (profile.category === 'Sound Signature' ? 'Sound Signature' : 'AutoEQ');
        dspActive.push(`${prefix}: ${profile.name}`);
      }
    }
    if (options.phaseInvert) {
      dspActive.push('Đảo pha: Ø 180°');
    }
    if (options.limiterMode && options.limiterMode !== 'off') {
      const limProfile = getLimiterProfile(options.limiterMode);
      dspActive.push(`Peak Limiter: ${limProfile.name}`);
    }
    if (options.roomAcousticProfile && options.roomAcousticProfile !== 'bypass') {
      const roomProfile = getRoomAcousticProfile(options.roomAcousticProfile);
      if (roomProfile && roomProfile.id !== 'bypass') {
        const wetPct = Math.round((Number.isFinite(options.roomAcousticWet) ? options.roomAcousticWet : 0.2) * 100);
        dspActive.push(`Không gian phòng: ${roomProfile.name} (${wetPct}% wet)`);
      }
    }
    if (options.subBassPunchProfile && options.subBassPunchProfile !== 'off') {
      const punchProfile = getSubBassPunchProfile(options.subBassPunchProfile);
      if (punchProfile && punchProfile.id !== 'off') {
        const intensity = Number.isFinite(options.subBassPunchIntensity) ? options.subBassPunchIntensity : 1.0;
        dspActive.push(`Sub-Bass Punch: ${punchProfile.name.split(' (')[0]} (x${intensity.toFixed(1)})`);
      }
    }
    if (options.tubeEmulationProfile && options.tubeEmulationProfile !== 'off') {
      const tubeP = getTubeEmulationProfile(options.tubeEmulationProfile);
      if (tubeP && tubeP.id !== 'off') {
        dspActive.push(`Tube Warmth: ${tubeP.badge} (${tubeP.name.split(' (')[0]})`);
      }
    }
    if (options.dsdUltrasonicFilter && options.dsdUltrasonicFilter !== 'bypass') {
      const dsdFilter = getDsdUltrasonicFilter(options.dsdUltrasonicFilter);
      if (dsdFilter && dsdFilter.id !== 'bypass') {
        dspActive.push(`Lọc DSD Siêu Âm: ${dsdFilter.badge} (${dsdFilter.name.split(' (')[0]})`);
      }
    }
    if (options.subBassPhaseProfile && options.subBassPhaseProfile !== 'bypass') {
      const phaseProfile = getSubBassPhaseProfile(options.subBassPhaseProfile);
      if (phaseProfile && phaseProfile.id !== 'bypass') {
        dspActive.push(`Bù Pha Trầm: ${phaseProfile.badge} (${phaseProfile.name.split(' (')[0]})`);
      }
    }
    }

    let dspStep;
    if (isNativeBp) {
      dspStep = {
        stage: 'dsp',
        title: 'Xử lý DSP (Bypass)',
        description: 'Bypass hoàn toàn Web Audio & Android Mixer',
        detail: 'Tín hiệu PCM nguyên bản truyền thẳng tới AudioTrack Native (0 dB)',
        badge: 'Bit-perfect',
        isEnhanced: false,
        icon: 'bypass'
      };
    } else if (isWebBp) {
      dspStep = {
        stage: 'dsp',
        title: 'Xử lý DSP (Bypass)',
        description: 'Web Audio Pure Direct (Bypass DSP, 0 dB)',
        detail: 'Tắt EQ, Crossfeed và hiệu ứng để giữ nguyên tín hiệu',
        badge: 'Bit-perfect',
        isEnhanced: false,
        icon: 'bypass'
      };
    } else if (dspActive.length > 0) {
      dspStep = {
        stage: 'dsp',
        title: 'Xử lý DSP (Digital Signal Processing)',
        description: dspActive.join(' · '),
        detail: 'Xử lý chuỗi BiquadFilter / Convolver / Panner / Crossfeed / ReplayGain qua Web Audio Graph',
        badge: 'DSP Active',
        isEnhanced: true,
        icon: 'dsp'
      };
    } else {
      dspStep = {
        stage: 'dsp',
        title: 'Xử lý DSP (Bypass)',
        description: 'Bypass DSP — Tín hiệu nguyên bản (Bit-perfect path)',
        detail: 'Không có bộ lọc EQ hay hiệu ứng nào được áp dụng',
        badge: 'Bit-perfect',
        isEnhanced: false,
        icon: 'bypass'
      };
    }

    // 4. Stage: Output
    const contextRate = options.contextRate ? `${(options.contextRate / 1000).toFixed(1)} kHz` : 'Tần số hệ thống';
    const renderTelemetryText = typeof options.renderTelemetry === 'string' && options.renderTelemetry.trim()
      ? options.renderTelemetry.trim()
      : (options.renderTelemetry && typeof options.renderTelemetry === 'object'
        ? formatVisualizerRenderTelemetry(options.renderTelemetry)
        : '');
    let outputStep;
    if (isNativeBp) {
      const outRate = (lockedBp && Number(lockedBp.sampleRate)) || sampleRate || Number(options.contextRate) || 0;
      const outDepth = (lockedBp && Number(lockedBp.bitDepth)) || bitDepth || 16;
      const outRateText = outRate ? `${(outRate / 1000).toFixed(outRate % 1000 ? 1 : 0)} kHz` : 'Native Rate';
      const devName = lockedBp
        ? String(lockedBp.deviceName || '').trim()
        : (options.androidAudioDeviceName ? String(options.androidAudioDeviceName).trim() : '');
      const baseDetail = (lockedBp && lockedBp.mixerBitPerfect)
        ? 'USB DAC / AudioTrack Mixer Bit-Perfect (0 dBFS)'
        : 'AudioTrack Direct PCM · Android HAL';
      outputStep = {
        stage: 'output',
        title: 'Thiết bị đầu ra (Output)',
        description: `${devName || 'Android Bit-Perfect Direct'} · ${outRateText} / ${outDepth}-bit`,
        detail: renderTelemetryText ? `${baseDetail} · Visualizer: ${renderTelemetryText}` : baseDetail,
        badge: `${outRateText} · ${(lockedBp && lockedBp.mixerBitPerfect) || devName ? 'USB DAC' : 'Direct'}`,
        icon: 'output'
      };
    } else {
      outputStep = {
        stage: 'output',
        title: 'Thiết bị đầu ra (Output)',
        description: `AudioContext Destination · ${contextRate}`,
        detail: renderTelemetryText
          ? `Hệ điều hành / Trình duyệt điều phối tới DAC hoặc Loa/Tai nghe · Visualizer: ${renderTelemetryText}`
          : 'Hệ điều hành / Trình duyệt điều phối tới DAC hoặc Loa/Tai nghe',
        badge: contextRate,
        icon: 'output'
      };
    }

    // Quality Tier Assessment
    let qualityTier = 'standard';
    let qualityLabel = 'STANDARD';
    if (isDsd) {
      qualityTier = 'dsd';
      qualityLabel = 'DSD';
    } else if ((sampleRate && sampleRate > 48000) || (bitDepth && bitDepth > 16)) {
      qualityTier = 'highres';
      qualityLabel = 'HI-RES';
    } else if (['FLAC', 'WAV', 'AIFF', 'ALAC'].includes(format)) {
      qualityTier = 'lossless';
      qualityLabel = 'LOSSLESS';
    }

    if (isNativeBp) {
      qualityLabel = (lockedBp && lockedBp.mixerBitPerfect) ? 'BIT-PERFECT' : 'DIRECT PCM';
    } else if (dspActive.length > 0) {
      qualityLabel = `${qualityLabel} · ENHANCED`;
    }

    const result = {
      qualityTier,
      qualityLabel,
      hasDsp: dspActive.length > 0,
      steps: [sourceStep, decodeStep, dspStep, outputStep]
    };
    if (isNativeBp) {
      result.isNativeBitPerfect = true;
    }
    if (renderTelemetryText) {
      result.renderTelemetry = renderTelemetryText;
    }
    return result;
  }

  // Pha C — Roon Radio: tự động chọn bài hát tương tự từ thư viện
  // khi danh sách phát hoặc hàng đợi kết thúc để nhạc không bị dừng đột ngột.
  function selectRoonRadioTrack(currentTrack, tracks, options = {}) {
    if (!Array.isArray(tracks) || tracks.length === 0) return null;

    const excludeSet = new Set(Array.isArray(options.excludeIds) ? options.excludeIds : []);
    if (currentTrack && currentTrack.id) excludeSet.add(currentTrack.id);

    const candidates = tracks.filter(t => t && t.id && !excludeSet.has(t.id) && (!options.isOffline || canPlayOffline(t)));
    if (candidates.length === 0) return null;

    const currentMeta = currentTrack ? trackMetadata(currentTrack) : null;
    const currentArtistKey = currentMeta && currentMeta.artist ? metadataKey(currentMeta.artist) : '';
    const currentAlbumKey = currentMeta && currentMeta.album ? metadataKey(currentMeta.album) : '';
    const unknownArtistKey = metadataKey(UNKNOWN_ARTIST);
    const unknownAlbumKey = metadataKey(UNKNOWN_ALBUM);

    const isCurrentKnownArtist = currentArtistKey && currentArtistKey !== unknownArtistKey;
    const isCurrentKnownAlbum = currentAlbumKey && currentAlbumKey !== unknownAlbumKey;
    const isCurrentDsd = !!(currentTrack && currentTrack.isDsd);
    const currentRate = Number(currentTrack && currentTrack.sampleRate) || 0;
    const currentDepth = Number(currentTrack && currentTrack.bitDepth) || 0;
    const isCurrentHiRes = !isCurrentDsd && (currentRate > 48000 || currentDepth > 16);

    const recentList = Array.isArray(options.recentHistory) ? options.recentHistory : [];
    const favorites = options.favorites instanceof Set
      ? options.favorites
      : new Set(Array.isArray(options.favorites) ? options.favorites : []);

    const scored = candidates.map(track => {
      const meta = trackMetadata(track);
      const artistKey = meta && meta.artist ? metadataKey(meta.artist) : '';
      const albumKey = meta && meta.album ? metadataKey(meta.album) : '';

      let score = 10;
      let primaryReason = 'Khám phá thư viện';

      // 1. Cùng nghệ sĩ
      if (isCurrentKnownArtist && artistKey === currentArtistKey) {
        score += 60;
        primaryReason = `Cùng nghệ sĩ ${meta.artist}`;
      } else if (isCurrentKnownAlbum && albumKey === currentAlbumKey) {
        // 2. Cùng album
        score += 40;
        primaryReason = `Cùng album ${meta.album}`;
      }

      // 3. Bài yêu thích
      if (favorites.has(track.id)) {
        score += 25;
        if (primaryReason === 'Khám phá thư viện') {
          primaryReason = 'Từ bài hát yêu thích';
        }
      }

      // 4. Tương đồng định dạng
      if (isCurrentDsd && track.isDsd) {
        score += 15;
      } else if (isCurrentHiRes && !track.isDsd && (Number(track.sampleRate) > 48000 || Number(track.bitDepth) > 16)) {
        score += 10;
      }

      // 5. Phạt bài vừa nghe gần đây
      const trackKey = historyTrackKey(track);
      const recentIndex = recentList.findIndex(item => {
        const itemKey = typeof item === 'string' ? item : (item && (item.trackKey || item.id));
        return itemKey === trackKey || itemKey === track.id;
      });
      if (recentIndex >= 0) {
        if (recentIndex < 3) score -= 80;
        else if (recentIndex < 8) score -= 40;
        else score -= 15;
      }

      let hash = 0;
      const str = String(track.id || '');
      for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) & 0xff;
      score += (hash % 6);

      return { track, reason: primaryReason, score };
    });

    scored.sort((a, b) => b.score - a.score);
    return scored[0];
  }

  // ── Pha D — Ambient Glow: Trích xuất bảng màu chủ đạo từ pixel data ──
  // Nhận RGBA Uint8ClampedArray (hoặc plain Array) + kích thước canvas,
  // trả về mảng tối đa `count` màu dạng [r, g, b] sắp theo tần suất giảm dần.
  // Thuật toán: Lượng tử hóa (quantize) mỗi kênh xuống bước 32 (8 mức) rồi
  // đếm tần suất; bỏ pixel quá tối (< 25) và quá sáng (> 230) để glow có màu
  // rõ ràng. Fallback: mảng rỗng nếu không đủ pixel hợp lệ.
  function extractDominantColors(pixelData, width, height, count) {
    count = Math.max(1, Math.min(count || 3, 8));
    const step = 32;
    const bins = Object.create(null);
    const total = width * height;
    for (let i = 0; i < total; i++) {
      const off = i * 4;
      const r = pixelData[off], g = pixelData[off + 1], b = pixelData[off + 2];
      const a = pixelData[off + 3];
      if (a < 128) continue;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 25 || lum > 230) continue;
      const qr = Math.round(r / step) * step;
      const qg = Math.round(g / step) * step;
      const qb = Math.round(b / step) * step;
      const key = `${qr},${qg},${qb}`;
      if (!bins[key]) bins[key] = { r: 0, g: 0, b: 0, n: 0 };
      bins[key].r += r; bins[key].g += g; bins[key].b += b; bins[key].n += 1;
    }
    const entries = Object.values(bins).filter(b => b.n > 0);
    entries.sort((a, b) => b.n - a.n);
    const results = [];
    for (let i = 0; i < Math.min(count, entries.length); i++) {
      const e = entries[i];
      results.push([Math.round(e.r / e.n), Math.round(e.g / e.n), Math.round(e.b / e.n)]);
    }
    return results;
  }

  // ── Pha A — ReplayGain & Loudness Normalization ──
  // Chuẩn hóa mức âm lượng giữa các bản nhạc dựa trên thông số ReplayGain
  // (ID3v2 TXXX, FLAC Vorbis comments hoặc ApeTag).
  function parseGainString(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val !== 'string') return null;
    const match = val.match(/([-+]?\d+(?:\.\d+)?)\s*(?:dB)?/i);
    return match ? parseFloat(match[1]) : null;
  }

  function parsePeakString(val) {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val !== 'string') return null;
    const num = parseFloat(val);
    return Number.isFinite(num) && num > 0 ? num : null;
  }

  function parseReplayGain(input = {}) {
    if (!input || typeof input !== 'object') {
      return { trackGain: 0, trackPeak: 1, albumGain: 0, albumPeak: 1, hasReplayGain: false, hasTrackGain: false, hasAlbumGain: false };
    }

    const tags = input.tags || input;
    let trackGain = null, trackPeak = null, albumGain = null, albumPeak = null;

    const candidates = [
      ['trackGain', [input.trackGain, input.replayGainTrackGain, input.replaygain_track_gain, input.REPLAYGAIN_TRACK_GAIN, tags.trackGain, tags.replayGainTrackGain, tags.replaygain_track_gain, tags.REPLAYGAIN_TRACK_GAIN, tags.RVA2_TRACK_GAIN, tags.rva2_track_gain, input.RVA2_TRACK_GAIN, input.rva2_track_gain]],
      ['trackPeak', [input.trackPeak, input.replayGainTrackPeak, input.replaygain_track_peak, input.REPLAYGAIN_TRACK_PEAK, tags.trackPeak, tags.replayGainTrackPeak, tags.replaygain_track_peak, tags.REPLAYGAIN_TRACK_PEAK, tags.RVA2_TRACK_PEAK, tags.rva2_track_peak, input.RVA2_TRACK_PEAK, input.rva2_track_peak]],
      ['albumGain', [input.albumGain, input.replayGainAlbumGain, input.replaygain_album_gain, input.REPLAYGAIN_ALBUM_GAIN, tags.albumGain, tags.replayGainAlbumGain, tags.replaygain_album_gain, tags.REPLAYGAIN_ALBUM_GAIN, tags.RVA2_ALBUM_GAIN, tags.rva2_album_gain, input.RVA2_ALBUM_GAIN, input.rva2_album_gain]],
      ['albumPeak', [input.albumPeak, input.replayGainAlbumPeak, input.replaygain_album_peak, input.REPLAYGAIN_ALBUM_PEAK, tags.albumPeak, tags.replayGainAlbumPeak, tags.replaygain_album_peak, tags.REPLAYGAIN_ALBUM_PEAK, tags.RVA2_ALBUM_PEAK, tags.rva2_album_peak, input.RVA2_ALBUM_PEAK, input.rva2_album_peak]],
    ];

    for (const [key, list] of candidates) {
      for (const val of list) {
        if (val !== undefined && val !== null) {
          const parsed = key.endsWith('Peak') ? parsePeakString(val) : parseGainString(val);
          if (parsed !== null) {
            if (key === 'trackGain') trackGain = parsed;
            else if (key === 'trackPeak') trackPeak = parsed;
            else if (key === 'albumGain') albumGain = parsed;
            else if (key === 'albumPeak') albumPeak = parsed;
            break;
          }
        }
      }
    }

    if (Array.isArray(tags.TXXX)) {
      for (const frame of tags.TXXX) {
        const desc = String(frame.description || '').trim().toUpperCase();
        const data = frame.data;
        if (trackGain === null && desc === 'REPLAYGAIN_TRACK_GAIN') trackGain = parseGainString(data);
        if (trackPeak === null && desc === 'REPLAYGAIN_TRACK_PEAK') trackPeak = parsePeakString(data);
        if (albumGain === null && desc === 'REPLAYGAIN_ALBUM_GAIN') albumGain = parseGainString(data);
        if (albumPeak === null && desc === 'REPLAYGAIN_ALBUM_PEAK') albumPeak = parsePeakString(data);
      }
    }

    if (trackGain === null || albumGain === null) {
      var rvaSources = [tags.RVA2, input.RVA2, tags.rva2, input.rva2];
      for (var s = 0; s < rvaSources.length; s++) {
        var src = rvaSources[s];
        if (!src) continue;
        var rvaList = Array.isArray(src) ? src : [src];
        for (var r = 0; r < rvaList.length; r++) {
          var item = rvaList[r];
          if (!item) continue;
          if (item instanceof Uint8Array || (typeof Buffer !== 'undefined' && Buffer.isBuffer && Buffer.isBuffer(item))) {
            var decoded = decodeRva2FramePayload(item);
            if (decoded) {
              if (decoded.scope === 'album') {
                if (albumGain === null) albumGain = decoded.gainDb;
                if (albumPeak === null && decoded.peak !== null) albumPeak = decoded.peak;
              } else {
                if (trackGain === null) trackGain = decoded.gainDb;
                if (trackPeak === null && decoded.peak !== null) trackPeak = decoded.peak;
              }
            }
          } else if (typeof item === 'object') {
            var desc = String(item.identification || item.id || item.description || item.scope || '').trim().toUpperCase();
            var isAlbum = desc.indexOf('ALBUM') !== -1;
            var gVal = (item.gainDb !== undefined && item.gainDb !== null) ? item.gainDb : ((item.gain !== undefined && item.gain !== null) ? item.gain : null);
            var pVal = (item.peak !== undefined && item.peak !== null) ? item.peak : null;
            var g = parseGainString(gVal);
            var p = parsePeakString(pVal);
            if (isAlbum) {
              if (albumGain === null && g !== null) albumGain = g;
              if (albumPeak === null && p !== null) albumPeak = p;
            } else {
              if (trackGain === null && g !== null) trackGain = g;
              if (trackPeak === null && p !== null) trackPeak = p;
            }
          }
        }
      }
    }

    if (trackGain === null) {
      const r128TrackCandidates = [
        input.R128_TRACK_GAIN, input.r128_track_gain, input.r128TrackGain,
        tags.R128_TRACK_GAIN, tags.r128_track_gain, tags.r128TrackGain
      ];
      if (Array.isArray(tags.TXXX)) {
        for (const frame of tags.TXXX) {
          if (String(frame.description || '').trim().toUpperCase() === 'R128_TRACK_GAIN') {
            r128TrackCandidates.push(frame.data);
          }
        }
      }
      for (const rawR128 of r128TrackCandidates) {
        const parsedR128 = parseR128GainTag(rawR128);
        if (parsedR128 !== null) {
          trackGain = parsedR128.replayGainDb;
          break;
        }
      }
    }

    if (albumGain === null) {
      const r128AlbumCandidates = [
        input.R128_ALBUM_GAIN, input.r128_album_gain, input.r128AlbumGain,
        tags.R128_ALBUM_GAIN, tags.r128_album_gain, tags.r128AlbumGain
      ];
      if (Array.isArray(tags.TXXX)) {
        for (const frame of tags.TXXX) {
          if (String(frame.description || '').trim().toUpperCase() === 'R128_ALBUM_GAIN') {
            r128AlbumCandidates.push(frame.data);
          }
        }
      }
      for (const rawR128 of r128AlbumCandidates) {
        const parsedR128 = parseR128GainTag(rawR128);
        if (parsedR128 !== null) {
          albumGain = parsedR128.replayGainDb;
          break;
        }
      }
    }

    if (trackGain === null) {
      const itunCandidates = [
        input.iTunNORM, input.ITUNNORM, input.itunnorm,
        tags.iTunNORM, tags.ITUNNORM, tags.itunnorm
      ];
      for (const rawItun of itunCandidates) {
        if (rawItun !== undefined && rawItun !== null) {
          const parsedItun = parseAppleSoundCheckItunNorm(rawItun);
          if (parsedItun && parsedItun.valid) {
            trackGain = parsedItun.gainDb;
            if (trackPeak === null && parsedItun.hasPeak) {
              trackPeak = parsedItun.peak;
            }
            break;
          }
        }
      }
    }

    const hasTrack = trackGain !== null;
    const hasAlbum = albumGain !== null;
    const hasReplayGain = hasTrack || hasAlbum;

    const finalTrackGain = hasTrack ? trackGain : (hasAlbum ? albumGain : 0);
    const finalAlbumGain = hasAlbum ? albumGain : (hasTrack ? trackGain : 0);
    const finalTrackPeak = trackPeak !== null ? trackPeak : 1.0;
    const finalAlbumPeak = albumPeak !== null ? albumPeak : finalTrackPeak;

    return {
      trackGain: finalTrackGain,
      trackPeak: finalTrackPeak,
      albumGain: finalAlbumGain,
      albumPeak: finalAlbumPeak,
      hasRva2: Boolean((tags && (tags.RVA2_TRACK_GAIN || tags.RVA2_ALBUM_GAIN || tags.RVA2)) || (input && (input.RVA2_TRACK_GAIN || input.RVA2_ALBUM_GAIN || input.RVA2))),
      hasReplayGain,
      hasTrackGain: hasTrack,
      hasAlbumGain: hasAlbum
    };
  }

  function computeReplayGainMultiplier(parsedRg, options = {}) {
    const mode = options.mode === 'album' ? 'album' : 'track';
    const enabled = options.enabled !== false;
    const preampDb = Number(options.preampDb) || 0;
    const preventClipping = options.preventClipping !== false;

    if (!enabled) {
      return { multiplier: 1, rawGainDb: 0, totalGainDb: 0, effectiveDb: 0, isClipped: false, mode, hasReplayGain: false };
    }

    const rg = (parsedRg && typeof parsedRg === 'object' && typeof parsedRg.hasReplayGain === 'boolean') ? parsedRg : parseReplayGain(parsedRg);
    const rawGainDb = mode === 'album' ? rg.albumGain : rg.trackGain;
    const peak = mode === 'album' ? rg.albumPeak : rg.trackPeak;
    const hasGain = mode === 'album' ? rg.hasAlbumGain : rg.hasTrackGain;

    const totalGainDb = (hasGain ? rawGainDb : 0) + preampDb;
    let multiplier = Math.pow(10, totalGainDb / 20);
    let isClipped = false;

    if (preventClipping && peak > 0 && (multiplier * peak > 1.0)) {
      multiplier = 1.0 / peak;
      isClipped = true;
    }

    multiplier = Math.max(0.0316, Math.min(5.62, multiplier));
    const effectiveDb = 20 * Math.log10(multiplier);

    return {
      multiplier,
      rawGainDb: hasGain ? rawGainDb : 0,
      totalGainDb,
      effectiveDb: Math.round(effectiveDb * 10) / 10,
      isClipped,
      mode,
      hasReplayGain: hasGain
    };
  }

  function formatReplayGain(gainResult) {
    if (!gainResult) return 'Bypass';
    if (typeof gainResult === 'number') {
      const sign = gainResult > 0 ? '+' : '';
      return `${sign}${gainResult.toFixed(1)} dB`;
    }
    if (typeof gainResult.appliedGainDb === 'number') {
      if (gainResult.hasReplayGain === false && !gainResult.isEstimated) {
        return 'Không có tag';
      }
      const db = gainResult.appliedGainDb;
      const sign = db > 0 ? '+' : '';
      const modeTag = gainResult.isEstimated ? 'Est R128' : (gainResult.mode === 'album' ? 'Album' : 'Track');
      const guardTag = gainResult.isGuardActive ? ' (Anti-clip)' : '';
      return `${sign}${db.toFixed(1)} dB · ${modeTag}${guardTag}`;
    }
    if (!gainResult.hasReplayGain) {
      return 'Không có tag';
    }
    const sign = gainResult.effectiveDb > 0 ? '+' : '';
    const clipTag = gainResult.isClipped ? ' (Anti-clip)' : '';
    const modeTag = gainResult.mode === 'album' ? 'Album' : 'Track';
    return `${sign}${gainResult.effectiveDb.toFixed(1)} dB · ${modeTag}${clipTag}`;
  }

  // ── Pha B — Roon-style Album Summary & Formatting ──
  function formatAlbumDuration(totalSeconds) {
    totalSeconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
    if (totalSeconds >= 3600) {
      const h = Math.floor(totalSeconds / 3600);
      const m = Math.floor((totalSeconds % 3600) / 60);
      return `${h} giờ ${m} phút`;
    }
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m} phút${s ? ` ${s} giây` : ''}`;
  }

  function summarizeAlbum(tracks = []) {
    if (!Array.isArray(tracks) || tracks.length === 0) {
      return {
        trackCount: 0,
        totalDuration: 0,
        formattedDuration: '0 phút',
        highestQuality: { tier: 'standard', label: 'STANDARD' },
        formats: [],
        year: null
      };
    }

    let totalDuration = 0;
    let hasDsd = false;
    let hasHiRes = false;
    let hasLossless = false;
    const formatSet = new Set();
    let year = null;

    for (const track of tracks) {
      if (!track) continue;
      const d = Number(track.duration);
      if (Number.isFinite(d) && d > 0) totalDuration += d;

      const fmt = String(track.format || '').toUpperCase();
      if (fmt) formatSet.add(fmt);

      if (track.isDsd) {
        hasDsd = true;
      } else {
        const rate = Number(track.sampleRate) || 0;
        const depth = Number(track.bitDepth) || 0;
        if (rate > 48000 || depth > 16) {
          hasHiRes = true;
        } else if (['FLAC', 'WAV', 'AIFF', 'ALAC'].includes(fmt)) {
          hasLossless = true;
        }
      }

      if (!year && track.year) year = track.year;
    }

    let highestQuality;
    if (hasDsd) {
      highestQuality = { tier: 'dsd', label: 'DSD' };
    } else if (hasHiRes) {
      highestQuality = { tier: 'highres', label: 'HI-RES' };
    } else if (hasLossless) {
      highestQuality = { tier: 'lossless', label: 'LOSSLESS' };
    } else {
      highestQuality = { tier: 'standard', label: 'STANDARD' };
    }

    return {
      trackCount: tracks.length,
      totalDuration: Math.round(totalDuration),
      formattedDuration: formatAlbumDuration(totalDuration),
      highestQuality,
      formats: Array.from(formatSet),
      year
    };
  }

  // ── Pha C — Sleep Timer Fade-Out ──
  // Giảm âm lượng mượt mà theo đường cong equal-power trong khoảng thời gian fade-out
  // (mặc định 30 giây cuối) trước khi dừng phát khi hết giờ hẹn ngủ.
  const DEFAULT_SLEEP_FADEOUT_MS = 30000;

  function calculateSleepFadeGain(remainingMs, fadeDurationMs = DEFAULT_SLEEP_FADEOUT_MS) {
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) return 0;
    fadeDurationMs = Math.max(1000, Number(fadeDurationMs) || DEFAULT_SLEEP_FADEOUT_MS);
    if (remainingMs >= fadeDurationMs) return 1;
    const ratio = Math.max(0, Math.min(1, remainingMs / fadeDurationMs));
    // Equal-power sine curve: sin(ratio * pi / 2)
    return Math.sin(ratio * (Math.PI / 2));
  }

  function formatSleepRemaining(remainingMs) {
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) return 'Hết giờ';
    const totalSecs = Math.ceil(remainingMs / 1000);
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    if (m === 0) return `${s} giây`;
    return s > 0 ? `${m} phút ${s} giây` : `${m} phút`;
  }

  function formatSleepCountdownCompact(remainingMs) {
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '0:00';
    const totalSecs = Math.max(0, Math.floor(remainingMs / 1000));
    const h = Math.floor(totalSecs / 3600);
    const m = Math.floor((totalSecs % 3600) / 60);
    const s = totalSecs % 60;
    const sStr = s < 10 ? '0' + s : String(s);
    if (h > 0) {
      const mStr = m < 10 ? '0' + m : String(m);
      return `${h}:${mStr}:${sStr}`;
    }
    return `${m}:${sStr}`;
  }

  function calculateAlbumRemainingSeconds(tracks, currentTrackId, currentTrackPlaybackSec = 0) {
    if (!Array.isArray(tracks) || !currentTrackId) return 0;
    const curTrack = tracks.find(t => t && (t.id === currentTrackId || String(t.id) === String(currentTrackId)));
    if (!curTrack || !curTrack.album) return Math.max(0, Math.round(((curTrack && curTrack.duration) || 0) - (Number(currentTrackPlaybackSec) || 0)));
    const albumTracks = tracks.filter(t => t && t.album === curTrack.album);
    const curIndex = albumTracks.findIndex(t => t && (t.id === currentTrackId || String(t.id) === String(currentTrackId)));
    if (curIndex === -1) return Math.max(0, Math.round((curTrack.duration || 0) - (Number(currentTrackPlaybackSec) || 0)));

    let remaining = Math.max(0, (curTrack.duration || 0) - (Number(currentTrackPlaybackSec) || 0));
    for (let i = curIndex + 1; i < albumTracks.length; i++) {
      const t = albumTracks[i];
      if (t && Number.isFinite(t.duration) && t.duration > 0) {
        remaining += t.duration;
      }
    }
    return Math.round(remaining);
  }

  function extendSleepTimer(currentRemainingMs, addMinutes) {
    const addMs = Math.max(0, (Number(addMinutes) || 0) * 60000);
    const curMs = (Number.isFinite(currentRemainingMs) && currentRemainingMs > 0) ? currentRemainingMs : 0;
    const maxMs = 360 * 60000; // tối đa 6 tiếng
    return Math.min(maxMs, curMs + addMs);
  }

  function calculateAdaptiveSleepStage(remainingMs, totalDurationMs, fadeDurationMs = DEFAULT_SLEEP_FADEOUT_MS, options = {}) {
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      return { stage: 'ended', musicGain: 0, ambientGain: 0 };
    }
    const fadeMs = Math.max(1000, Number(fadeDurationMs) || DEFAULT_SLEEP_FADEOUT_MS);
    if (remainingMs <= fadeMs) {
      const musicGain = calculateSleepFadeGain(remainingMs, fadeMs);
      const ambientGain = options.ambientScene ? musicGain * (options.ambientBaseVolume != null ? options.ambientBaseVolume : 0.3) : 0;
      return { stage: 'fadeout', musicGain, ambientGain };
    }
    const ambientWindowMs = Math.max(fadeMs * 2, Math.min(600000, (Number(totalDurationMs) || 0) * 0.4));
    if (options.ambientScene && remainingMs <= ambientWindowMs) {
      const transitionProgress = 1 - (remainingMs - fadeMs) / (ambientWindowMs - fadeMs);
      const ambientGain = Math.max(0, Math.min(1, transitionProgress)) * (options.ambientBaseVolume != null ? options.ambientBaseVolume : 0.3);
      return { stage: 'ambient_transition', musicGain: 1.0, ambientGain };
    }
    return { stage: 'active', musicGain: 1.0, ambientGain: options.ambientScene ? (options.ambientBaseVolume != null ? options.ambientBaseVolume : 0.3) * 0.5 : 0 };
  }

  // ── Pha D — PWA & Architecture: Network Status & Offline Playability ──
  // Giám sát trạng thái kết nối mạng và xác định khả năng phát khi ngoại tuyến
  function isOnlineState(navigatorObj) {
    if (!navigatorObj || typeof navigatorObj !== 'object') return true;
    return navigatorObj.onLine !== false;
  }

  function formatNetworkStatus(online) {
    const isOnline = !!online;
    return {
      online: isOnline,
      status: isOnline ? 'online' : 'offline',
      label: isOnline ? 'Trực tuyến' : 'Ngoại tuyến',
      message: isOnline
        ? 'Đã kết nối Internet.'
        : 'Đang ngắt kết nối mạng. Chỉ phát các bài hát nội bộ hoặc đã lưu bộ nhớ đệm.'
    };
  }

  function canPlayOffline(track) {
    if (!track || typeof track !== 'object') return false;
    // Bài local luôn phát được ngoại tuyến
    if (track.source === 'local') return true;
    // Bài đã có Blob/File sẵn trong bộ nhớ RAM
    if (track.file || track.blob) return true;
    // Bài đã có lát đầu hoặc file trong IndexedDB cache
    if (track.hasCachedSlice === true || track.firstSliceCached === true) return true;
    return false;
  }

  // ── Pha A — Tone Controls (Bass & Treble Quick Trim) ──
  // Bộ điều chỉnh âm sắc nhanh dải trầm (100 Hz low-shelf) và dải cao (10 kHz high-shelf) ±6 dB
  const TONE_BASS_FREQ_HZ = 100;
  const TONE_TREBLE_FREQ_HZ = 10000;
  const TONE_GAIN_MIN_DB = -6;
  const TONE_GAIN_MAX_DB = 6;

  function clampToneGain(val, min = TONE_GAIN_MIN_DB, max = TONE_GAIN_MAX_DB) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    return Math.max(min, Math.min(max, Math.round(num * 2) / 2));
  }

  function formatToneGain(val) {
    const num = Number(val) || 0;
    if (Math.abs(num) < 0.05) return '0 dB';
    return `${num > 0 ? '+' : ''}${num.toFixed(1)} dB`;
  }

  function formatToneSummary(bass, treble) {
    const b = Number(bass) || 0, t = Number(treble) || 0;
    if (Math.abs(b) < 0.05 && Math.abs(t) < 0.05) return '0 dB';
    const parts = [];
    if (Math.abs(b) >= 0.05) parts.push(`Bass ${formatToneGain(b)}`);
    if (Math.abs(t) >= 0.05) parts.push(`Treble ${formatToneGain(t)}`);
    return parts.join(' · ');
  }

  // ── Waveform Helpers ──

  function generateWaveformPeaks(channelData, numBuckets) {
    if (!channelData || channelData.length === 0 || numBuckets <= 0) {
      return new Float32Array(0);
    }
    const peaks = new Float32Array(numBuckets);
    const samplesPerBucket = channelData.length / numBuckets;
    for (let b = 0; b < numBuckets; b++) {
      const start = Math.floor(b * samplesPerBucket);
      const end = Math.floor((b + 1) * samplesPerBucket);
      let max = 0;
      for (let i = start; i < end; i++) {
        const abs = Math.abs(channelData[i]);
        if (abs > max) max = abs;
      }
      peaks[b] = Math.min(1.0, max);
    }
    return peaks;
  }

  function renderWaveformCanvas(canvas, peaks, playbackFraction, options) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    if (!peaks || peaks.length === 0) return;
    const opts = options || {};
    const colorPlayed        = opts.colorPlayed        !== undefined ? opts.colorPlayed        : 'rgba(167,139,250,0.9)';
    const colorUnplayed      = opts.colorUnplayed      !== undefined ? opts.colorUnplayed      : 'rgba(167,139,250,0.35)';
    const colorPlayhead      = opts.colorPlayhead      !== undefined ? opts.colorPlayhead      : 'rgba(255,255,255,0.9)';
    const colorGhostPlayhead = opts.colorGhostPlayhead !== undefined ? opts.colorGhostPlayhead : 'rgba(255,255,255,0.45)';
    const backgroundColor   = opts.backgroundColor    !== undefined ? opts.backgroundColor    : 'transparent';

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    ctx.clearRect(0, 0, W, H);

    if (backgroundColor !== 'transparent') {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, W, H);
    }

    const numPeaks = peaks.length;
    const barWidth = W / numPeaks;
    const fraction = Math.max(0, Math.min(1, playbackFraction || 0));
    const playheadX = Math.round(fraction * W);

    for (let i = 0; i < numPeaks; i++) {
      const x = i * barWidth;
      const barH = peaks[i] * H;
      const y = (H - barH) / 2;
      ctx.fillStyle = x < playheadX ? colorPlayed : colorUnplayed;
      ctx.fillRect(x, y, Math.max(1, barWidth - 1), barH);
    }

    // Draw ghost playhead line on hover if provided
    if (typeof opts.hoverFraction === 'number' && Number.isFinite(opts.hoverFraction) && opts.hoverFraction >= 0 && opts.hoverFraction <= 1) {
      const hoverX = Math.round(opts.hoverFraction * W);
      ctx.fillStyle = colorGhostPlayhead;
      ctx.fillRect(hoverX - 0.5, 0, 1.5, H);
    }

    // Draw 2px playhead line
    ctx.fillStyle = colorPlayhead;
    ctx.fillRect(playheadX - 1, 0, 2, H);
  }

  function calculateHoverSeekFraction(clientX, rect) {
    if (!rect || typeof rect.width !== 'number' || rect.width <= 0) return 0;
    const x = clientX - (rect.left || 0);
    return Math.max(0, Math.min(1, x / rect.width));
  }

  function calculateHoverSeekTime(clientX, rect, duration) {
    const frac = calculateHoverSeekFraction(clientX, rect);
    const dur = Math.max(0, Number(duration) || 0);
    return Math.max(0, Math.min(dur, frac * dur));
  }

  function formatHoverTime(seconds) {
    const sec = Math.max(0, Math.round(Number(seconds) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function formatWaveformStatus(numPeaks, isReady) {
    if (isReady && numPeaks > 0) {
      return 'Dạng sóng: ' + numPeaks + ' mẫu';
    }
    return 'Dạng sóng: đang tải...';
  }

  // --- Procedural Ambient Sound Synthesis & Volume Utilities (Pha D) ---

  function generatePinkNoiseBuffer(context, duration) {
    if (!context || typeof context.createBuffer !== 'function') return null;
    const sampleRate = (context && context.sampleRate) || 44100;
    const numFrames = Math.floor(Math.max(0, Number(duration) || 0) * sampleRate);
    const buffer = context.createBuffer(2, numFrames, sampleRate);
    if (numFrames === 0) return buffer;

    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      // Pre-warm filter registers
      for (let w = 0; w < 64; w++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        b6 = white * 0.115926;
      }
      for (let i = 0; i < numFrames; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        data[i] = Math.max(-1.0, Math.min(1.0, pink));
      }
    }
    return buffer;
  }

  function generateBrownNoiseBuffer(context, duration) {
    if (!context || typeof context.createBuffer !== 'function') return null;
    const sampleRate = (context && context.sampleRate) || 44100;
    const numFrames = Math.floor(Math.max(0, Number(duration) || 0) * sampleRate);
    const buffer = context.createBuffer(2, numFrames, sampleRate);
    if (numFrames === 0) return buffer;

    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let y = 0.0;
      // Pre-warm leaky integrator
      for (let w = 0; w < 64; w++) {
        const white = Math.random() * 2 - 1;
        y = (y + 0.02 * white) / 1.02;
      }
      for (let i = 0; i < numFrames; i++) {
        const white = Math.random() * 2 - 1;
        y = (y + 0.02 * white) / 1.02;
        data[i] = Math.max(-1.0, Math.min(1.0, y * 3.5));
      }
    }
    return buffer;
  }

  function generateCampfireCrackleBuffer(context, duration) {
    if (!context || typeof context.createBuffer !== 'function') return null;
    const sampleRate = (context && context.sampleRate) || 44100;
    const numFrames = Math.floor(Math.max(0, Number(duration) || 0) * sampleRate);
    const buffer = context.createBuffer(2, numFrames, sampleRate);
    if (numFrames === 0) return buffer;

    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let idx = 0;
      while (idx < numFrames) {
        // Inter-arrival interval between 15ms and 120ms
        const dt = 0.015 + Math.random() * 0.105;
        const intervalSamples = Math.floor(dt * sampleRate);
        idx += intervalSamples;
        if (idx >= numFrames) break;

        const isLoudPop = Math.random() < 0.15;
        const amplitude = isLoudPop ? (0.45 + Math.random() * 0.45) : (0.05 + Math.random() * 0.25);
        const tauDur = isLoudPop ? (0.008 + Math.random() * 0.020) : (0.002 + Math.random() * 0.007);
        const decaySamples = Math.floor(tauDur * sampleRate);
        const fRes = 300 + Math.random() * 2200;

        for (let j = 0; j < decaySamples && (idx + j) < numFrames; j++) {
          const t = j / sampleRate;
          const envelope = Math.exp(-t / (tauDur * 0.35));
          const snapNoise = (Math.random() * 2 - 1) * 0.7;
          const woodRing = Math.sin(2 * Math.PI * fRes * t) * 0.3;
          const sample = (snapNoise + woodRing) * amplitude * envelope;
          data[idx + j] = Math.max(-1.0, Math.min(1.0, data[idx + j] + sample));
        }
      }
    }
    return buffer;
  }

  function createAmbientChannel(context, type, options = {}) {
    if (!context) return null;
    const vol = (options && options.volume !== undefined) ? options.volume : 0.4;
    const gainNode = context.createGain ? context.createGain() : null;
    if (gainNode && gainNode.gain) gainNode.gain.value = vol;

    if (type === 'rain') {
      const buffer = generatePinkNoiseBuffer(context, 4.0);
      const source = context.createBufferSource ? context.createBufferSource() : null;
      let lp = null, hp = null;
      if (source) {
        source.buffer = buffer;
        source.loop = true;
      }
      if (context.createBiquadFilter) {
        lp = context.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1200;
        hp = context.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 200;
        if (source && gainNode) {
          source.connect(lp);
          lp.connect(hp);
          hp.connect(gainNode);
        }
      } else if (source && gainNode) {
        source.connect(gainNode);
      }
      if (source && typeof source.start === 'function') {
        try { source.start(0); } catch (_) {}
      }
      return {
        type: 'rain',
        source,
        gainNode,
        filters: { lp, hp },
        filter: lp,
        stop() {
          try { if (source && typeof source.stop === 'function') source.stop(); } catch (_) {}
          try { if (source && typeof source.disconnect === 'function') source.disconnect(); } catch (_) {}
        }
      };
    }

    if (type === 'campfire') {
      const emberBuffer = generateBrownNoiseBuffer(context, 4.0);
      const crackleBuffer = generateCampfireCrackleBuffer(context, 6.0);
      const emberSource = context.createBufferSource ? context.createBufferSource() : null;
      const crackleSource = context.createBufferSource ? context.createBufferSource() : null;
      if (emberSource) { emberSource.buffer = emberBuffer; emberSource.loop = true; }
      if (crackleSource) { crackleSource.buffer = crackleBuffer; crackleSource.loop = true; }
      if (emberSource && gainNode) emberSource.connect(gainNode);
      if (crackleSource && gainNode) crackleSource.connect(gainNode);
      if (emberSource && typeof emberSource.start === 'function') {
        try { emberSource.start(0); } catch (_) {}
      }
      if (crackleSource && typeof crackleSource.start === 'function') {
        try { crackleSource.start(0); } catch (_) {}
      }
      return {
        type: 'campfire',
        source: emberSource,
        emberSource,
        crackleSource,
        gainNode,
        stop() {
          try { if (emberSource && typeof emberSource.stop === 'function') emberSource.stop(); } catch (_) {}
          try { if (crackleSource && typeof crackleSource.stop === 'function') crackleSource.stop(); } catch (_) {}
          try { if (emberSource && typeof emberSource.disconnect === 'function') emberSource.disconnect(); } catch (_) {}
          try { if (crackleSource && typeof crackleSource.disconnect === 'function') crackleSource.disconnect(); } catch (_) {}
        }
      };
    }

    return {
      type,
      gainNode,
      stop() {
        try { if (gainNode && typeof gainNode.disconnect === 'function') gainNode.disconnect(); } catch (_) {}
      }
    };
  }

  function clampAmbientVolume(val, defaultVal = 40) {
    if (val === null || val === undefined || val === '') return defaultVal;
    const num = Number(val);
    if (!Number.isFinite(num) || Number.isNaN(num)) return defaultVal;
    return Math.max(0, Math.min(100, Math.round(num)));
  }

  function formatAmbientVolume(vol) {
    const clamped = clampAmbientVolume(vol, 0);
    return `${clamped}%`;
  }

  function formatAmbientSummary(rainEnabled, rainVol, campfireEnabled, campfireVol) {
    const rOn = Boolean(rainEnabled);
    const cOn = Boolean(campfireEnabled);
    if (!rOn && !cOn) return 'Đang tắt';
    const rText = `Mưa ${formatAmbientVolume(rainVol)}`;
    const cText = `Lửa trại ${formatAmbientVolume(campfireVol)}`;
    if (rOn && cOn) return `${rText} · ${cText}`;
    return rOn ? rText : cText;
  }

  // ── Roon Zone & Bridge Helpers ──

  function createZoneModel() {
    return [
      {
        id: 'zone_dsp',
        name: 'Phòng nghe Audiophile (PWA DSP)',
        type: 'local_dsp',
        isBitPerfect: false,
        state: 'stopped',
        description: 'Toàn bộ chuỗi xử lý DSP: EQ, Crossfeed, Tone Controls, ReplayGain & Ambient Mixer'
      },
      {
        id: 'zone_direct',
        name: 'Ngõ ra Trực tiếp (Bit-Perfect Direct)',
        type: 'local_direct',
        isBitPerfect: true,
        state: 'stopped',
        description: 'Bypass toàn bộ DSP, xuất âm thanh trực tiếp bit-transparent tới DAC'
      }
    ];
  }

  function formatRoonThreeLine(track, zone, signalPath) {
    if (!track) {
      return {
        line1: 'Chưa phát nhạc',
        line2: 'Sẵn sàng phát nhạc chất lượng cao',
        line3: zone ? (zone.name || zone.display_name || 'Phòng nghe Audiophile') : 'Phòng nghe Audiophile'
      };
    }
    const title = track.title || 'Không có tiêu đề';
    const artist = track.artist || 'Nghệ sĩ không xác định';
    const album = track.album || 'Không rõ album';
    let qualityStr = '';
    if (track.sampleRate || track.bits) {
      const rateKhz = track.sampleRate ? (track.sampleRate / 1000).toFixed(1) + ' kHz' : '';
      const bitsStr = track.bits ? track.bits + '-bit' : '';
      qualityStr = [bitsStr, rateKhz].filter(Boolean).join(' / ');
    } else if (track.isDsd) {
      qualityStr = 'DSD';
    } else {
      qualityStr = 'Lossless';
    }
    const bitPerfectTag = (zone && zone.isBitPerfect) ? ' · Bit-perfect' : '';
    const line3 = `${album} · ${qualityStr}${bitPerfectTag}`;
    return {
      line1: title,
      line2: artist,
      line3: line3
    };
  }

  function parseRoonCoreEndpoint(endpointStr) {
    if (!endpointStr || typeof endpointStr !== 'string') return null;
    const cleaned = endpointStr.trim().replace(/^ws:\/\/|^http:\/\//i, '').replace(/\/.*$/, '');
    if (!cleaned) return null;
    const parts = cleaned.split(':');
    const host = parts[0].trim();
    if (!host) return null;
    const port = parts[1] ? parseInt(parts[1], 10) : 9330;
    if (!Number.isFinite(port) || port <= 0 || port > 65535) return null;
    return {
      host,
      port,
      wsUrl: `ws://${host}:${port}/api`
    };
  }

  function createRoonMooMessage(verb, name, body, requestId) {
    const reqId = requestId !== undefined ? requestId : 1;
    const v = verb ? String(verb).toUpperCase() : 'REQUEST';
    const service = name || 'com.roonlabs.ping:1/ping';
    const jsonBody = typeof body === 'string' ? body : (body ? JSON.stringify(body) : '{}');
    return `MOO/1 ${v} ${service}\nRequest-Id: ${reqId}\nContent-Type: application/json\n\n${jsonBody}`;
  }

  function parseRoonMooMessage(rawText) {
    if (!rawText || typeof rawText !== 'string') return null;
    const headerEnd = rawText.indexOf('\n\n');
    const headersPart = headerEnd >= 0 ? rawText.substring(0, headerEnd) : rawText;
    const bodyPart = headerEnd >= 0 ? rawText.substring(headerEnd + 2) : '';
    const lines = headersPart.split('\n');
    const firstLine = lines[0] || '';
    const match = firstLine.match(/^MOO\/1\s+([A-Z]+)(?:\s+(.*))?$/);
    if (!match) return null;
    const verb = match[1];
    const name = match[2] || '';
    let requestId = null;
    let contentType = 'application/json';
    for (let i = 1; i < lines.length; i++) {
      const l = lines[i];
      const colon = l.indexOf(':');
      if (colon > 0) {
        const k = l.substring(0, colon).trim().toLowerCase();
        const val = l.substring(colon + 1).trim();
        if (k === 'request-id') requestId = val;
        if (k === 'content-type') contentType = val;
      }
    }
    let body = null;
    if (bodyPart) {
      if (contentType.includes('application/json')) {
        try { body = JSON.parse(bodyPart); } catch (_) { body = bodyPart; }
      } else {
        body = bodyPart;
      }
    }
    return { verb, name, requestId, contentType, body };
  }

  function formatRoonZoneStatus(zone) {
    if (!zone) return 'Không rõ';
    if (zone.is_paused || zone.state === 'paused') return 'Tạm dừng';
    if (zone.is_playing || zone.state === 'playing') return 'Đang phát';
    if (zone.state === 'loading') return 'Đang nạp';
    return 'Sẵn sàng';
  }

  // ── Roon Luxe UI Helpers (Focus Engine, Signal Path LED & Stages) ─────────

  function filterTracksByFocus(tracks, focusCriteria, options = {}) {
    if (!Array.isArray(tracks)) return [];
    if (!focusCriteria || focusCriteria === 'all' || (Array.isArray(focusCriteria) && focusCriteria.length === 0)) {
      return tracks;
    }
    const criteria = Array.isArray(focusCriteria) ? focusCriteria : [focusCriteria];
    const favs = options.favorites || new Set();

    return tracks.filter(track => {
      if (!track) return false;
      return criteria.every(crit => {
        if (!crit || crit === 'all') return true;
        if (crit === 'dsd') {
          return Boolean(track.isDsd || (track.format && track.format.toUpperCase().includes('DSD')) || (track.path && track.path.match(/\.(dsf|dff)$/i)));
        }
        if (crit === 'hires') {
          return !track.isDsd && ((track.sampleRate && track.sampleRate > 48000) || (track.bitDepth && track.bitDepth > 16));
        }
        if (crit === 'lossless') {
          return !track.isDsd &&
            (!track.bitDepth || track.bitDepth <= 16) &&
            (!track.sampleRate || track.sampleRate <= 48000) &&
            (!track.format || track.format.toUpperCase().includes('FLAC') || track.format.toUpperCase().includes('WAV') || track.format.toUpperCase().includes('ALAC') || track.format.toUpperCase().includes('LOSSLESS'));
        }
        if (crit === 'favorite') {
          return isTrackInFavorites(track, favs);
        }
        if (crit === 'fav-masterpiece') {
          const isFav = isTrackInFavorites(track, favs);
          const ratings = options.ratings || {};
          const uRating = Number(ratings[track.id] || ratings[String(track.id)] || track.rating || 0);
          return uRating === 5 || (isFav && uRating >= 4);
        }
        if (crit === 'fav-hires') {
          const isFav = isTrackInFavorites(track, favs);
          const fmt = (track.format || track.title || '').toString().toUpperCase();
          const isHiresFmt = fmt.includes('FLAC') || fmt.includes('DSD') || fmt.includes('DSF') || fmt.includes('DFF') || fmt.includes('WAV') || fmt.includes('ALAC') || (track.sampleRate && track.sampleRate > 48000);
          return isFav && isHiresFmt;
        }
        if (crit === 'fav-gems') {
          const isFav = isTrackInFavorites(track, favs);
          const stats = (options.playStats && (options.playStats[track.id] || options.playStats[String(track.id)])) || {};
          const pCount = Number(stats.playCount != null ? stats.playCount : (track.playCount != null ? track.playCount : 0));
          return isFav && pCount >= 3;
        }
        if (crit === 'fav-rediscover') {
          const isFav = isTrackInFavorites(track, favs);
          const stats = (options.playStats && (options.playStats[track.id] || options.playStats[String(track.id)])) || {};
          const pCount = Number(stats.playCount != null ? stats.playCount : (track.playCount != null ? track.playCount : 0));
          return isFav && pCount <= 1;
        }
        if (crit === 'cloud') {
          return track.source === 'google' || track.source === 'onedrive' || track.source === 'microsoft' || track.source === 'cloud';
        }
        if (crit === 'local') {
          return track.source === 'local' || !track.source;
        }
        if (crit === 'offline') {
          return canPlayOffline(track);
        }
        return true;
      });
    });
  }

  function countFocusCategories(tracks, favorites = new Set()) {
    if (!Array.isArray(tracks)) return { all: 0, dsd: 0, hires: 0, lossless: 0, favorite: 0, cloud: 0, local: 0, offline: 0 };
    const counts = { all: tracks.length, dsd: 0, hires: 0, lossless: 0, favorite: 0, cloud: 0, local: 0, offline: 0 };
    for (const track of tracks) {
      if (!track) continue;
      if (track.isDsd || (track.format && track.format.toUpperCase().includes('DSD')) || (track.path && track.path.match(/\.(dsf|dff)$/i))) {
        counts.dsd++;
      } else if ((track.sampleRate && track.sampleRate > 48000) || (track.bitDepth && track.bitDepth > 16)) {
        counts.hires++;
      } else if (!track.format || track.format.toUpperCase().includes('FLAC') || track.format.toUpperCase().includes('WAV') || track.format.toUpperCase().includes('ALAC') || track.format.toUpperCase().includes('LOSSLESS')) {
        counts.lossless++;
      }
      if (isTrackInFavorites(track, favorites)) {
        counts.favorite++;
      }
      if (track.source === 'google' || track.source === 'onedrive' || track.source === 'microsoft' || track.source === 'cloud') {
        counts.cloud++;
      } else {
        counts.local++;
      }
      if (canPlayOffline(track)) {
        counts.offline++;
      }
    }
    return counts;
  }

  function formatFocusBadge(criterion) {
    const labels = {
      all: 'Tất cả',
      dsd: 'DSD Audiophile',
      hires: 'Hi-Res Lossless',
      lossless: 'Lossless CD',
      favorite: 'Yêu thích',
      cloud: 'Đám mây',
      local: 'Tập tin máy',
      offline: 'Ngoại tuyến (Offline)'
    };
    return labels[criterion] || criterion || '';
  }

  function computeRoonSignalLed(qualityTier, isBitPerfect) {
    if (isBitPerfect || qualityTier === 'BIT-PERFECT') {
      return { color: 'purple', hex: '#a855f7', label: 'Bit-Perfect', stars: 5, pulse: true };
    }
    if (qualityTier === 'DSD') {
      return { color: 'purple', hex: '#c084fc', label: 'DSD Direct', stars: 5, pulse: true };
    }
    if (qualityTier === 'HI-RES') {
      return { color: 'green', hex: '#10b981', label: 'High Resolution', stars: 4, pulse: false };
    }
    if (qualityTier === 'ENHANCED') {
      return { color: 'blue', hex: '#3b82f6', label: 'Enhanced DSP', stars: 4, pulse: false };
    }
    if (qualityTier === 'LOSSLESS') {
      return { color: 'green', hex: '#34d399', label: 'Lossless CD', stars: 3, pulse: false };
    }
    return { color: 'yellow', hex: '#eab308', label: 'Standard Quality', stars: 2, pulse: false };
  }

  function buildRoonSignalPathStages(track, options = {}) {
    if (!track) return [];
    const stages = [];
    const isNativeBp = Boolean(options.isNativeBitPerfect && !track.isDsd);
    const isBypassed = Boolean(options.isDspBypassed || isNativeBp || (options.bitPerfectEnabled && !track.isDsd));
    const lockedBp = (options.bitPerfectLockedFormat && typeof options.bitPerfectLockedFormat === 'object')
      ? options.bitPerfectLockedFormat
      : null;

    // Stage 1: Source
    const sourceRateStr = track.sampleRate ? `${(track.sampleRate / 1000).toFixed(1)}kHz` : 'PCM';
    const sourceDepthStr = track.bitDepth ? `${track.bitDepth}-bit` : '';
    const sourceDesc = track.isDsd
      ? `DSD${track.dsdMultiplier || 64} · 1-bit / ${(track.sampleRate ? (track.sampleRate / 1000000).toFixed(2) : '2.82')}MHz`
      : `${track.format || 'FLAC'} ${sourceRateStr}${sourceDepthStr ? ` / ${sourceDepthStr}` : ''}`;
    stages.push({
      stage: 'source',
      name: 'Nguồn âm thanh',
      icon: 'file',
      status: track.isDsd ? 'dsd' : (track.sampleRate > 48000 || track.bitDepth > 16 ? 'hires' : 'lossless'),
      description: sourceDesc,
      subtext: track.title || 'Bài hát'
    });

    // Stage 2: Decoder
    stages.push({
      stage: 'decoder',
      name: 'Bộ giải mã',
      icon: 'cpu',
      status: 'bitperfect',
      description: track.isDsd
        ? 'DSD-to-PCM Audio Worker Engine'
        : (isNativeBp ? 'Android MediaCodec → AudioTrack Direct (Bit-Perfect)' : 'Trình giải mã Native Audio Web'),
      subtext: isNativeBp ? 'Bypass hoàn toàn tầng trộn Web Audio' : 'Bảo toàn nguyên vẹn bitstream'
    });

    // Stage 3: DSP
    stages.push({
      stage: 'dsp',
      name: 'Bộ xử lý DSP',
      icon: 'sliders',
      status: isBypassed ? 'bypassed' : 'enhanced',
      description: isBypassed ? 'Bit-Perfect Direct (Bypass hoàn toàn DSP)' : (options.dspSummary || 'PWA DSP Engine Active'),
      subtext: isBypassed ? 'Không can thiệp tín hiệu số' : (options.dspDetails || 'EQ & Headroom Management')
    });

    // Stage 4: Output
    const outRate = (isNativeBp && lockedBp && Number(lockedBp.sampleRate)) || options.outputSampleRate || 48000;
    const outDepth = (isNativeBp && lockedBp && Number(lockedBp.bitDepth)) || Number(track.bitDepth) || 16;
    const outDevName = (isNativeBp && lockedBp)
      ? String(lockedBp.deviceName || '').trim()
      : (isNativeBp && options.androidAudioDeviceName ? String(options.androidAudioDeviceName).trim() : '');
    const outRenderTelemetry = typeof options.renderTelemetry === 'string' && options.renderTelemetry.trim()
      ? options.renderTelemetry.trim()
      : (options.renderTelemetry && typeof options.renderTelemetry === 'object'
        ? formatVisualizerRenderTelemetry(options.renderTelemetry)
        : '');
    const outBaseSubtext = isNativeBp
      ? `${(lockedBp && lockedBp.mixerBitPerfect) ? 'USB DAC Bit-Perfect' : 'Direct PCM'} ${(outRate / 1000).toFixed(1)} kHz / ${outDepth}-bit`
      : `AudioContext ${(outRate / 1000).toFixed(1)} kHz`;
    stages.push({
      stage: 'output',
      name: 'Đầu ra & Vùng phát',
      icon: 'speaker',
      status: 'ready',
      description: outDevName || options.zoneName || 'Phòng nghe Audiophile',
      subtext: outRenderTelemetry
        ? `${outBaseSubtext} · ${outRenderTelemetry}`
        : outBaseSubtext
    });

    return stages;
  }

  // --- AutoEQ Headphone Profiles & Harman Target Compensation ---
  const AUTOEQ_PROFILES = {
    'none': {
      id: 'none',
      name: 'Không cân chỉnh (Bypass)',
      category: 'Direct',
      description: 'Phẳng / Không can thiệp đường cong tai nghe',
      preamp: 0,
      bands: []
    },
    'target-harman-2019': {
      id: 'target-harman-2019',
      name: 'Harman Target 2019',
      category: 'Target Curve',
      description: 'Chuẩn âm học toàn cầu: Sub-bass ấm áp, Vocal trong trẻo, Treble tự nhiên',
      preamp: -4.5,
      bands: [
        { type: 'lowshelf', frequency: 105, gain: 4.5, q: 0.71 },
        { type: 'peaking', frequency: 3000, gain: 2.0, q: 2.0 },
        { type: 'highshelf', frequency: 10000, gain: -0.5, q: 0.71 }
      ]
    },
    'target-diffuse-field': {
      id: 'target-diffuse-field',
      name: 'Diffuse Field Studio Reference',
      category: 'Target Curve',
      description: 'Chuẩn kiểm âm phòng thu phẳng: Tách bạch chi tiết micro-dynamics và không gian acoustic',
      preamp: -3.0,
      bands: [
        { type: 'lowshelf', frequency: 80, gain: -1.0, q: 0.71 },
        { type: 'peaking', frequency: 2800, gain: 3.0, q: 1.8 },
        { type: 'highshelf', frequency: 12000, gain: 1.5, q: 0.71 }
      ]
    },
    'target-warm-vocal': {
      id: 'target-warm-vocal',
      name: 'Vocal Warmth & Intimacy',
      category: 'Sound Signature',
      description: 'Tôn vinh giọng ca ngọt ngào, mid-forward ấm áp, kiểm soát triệt để tiếng chói sibilance',
      preamp: -3.0,
      bands: [
        { type: 'lowshelf', frequency: 150, gain: 1.5, q: 0.71 },
        { type: 'peaking', frequency: 1200, gain: 2.0, q: 1.5 },
        { type: 'peaking', frequency: 2500, gain: 2.5, q: 2.0 },
        { type: 'peaking', frequency: 6500, gain: -2.5, q: 2.5 }
      ]
    },
    'target-basshead-club': {
      id: 'target-basshead-club',
      name: 'Basshead Club Impact',
      category: 'Sound Signature',
      description: 'Dải trầm sub-bass sâu chắc khỏe cho EDM/Hip-hop, uy lực sàn diễn club',
      preamp: -6.0,
      bands: [
        { type: 'lowshelf', frequency: 65, gain: 6.0, q: 0.71 },
        { type: 'peaking', frequency: 140, gain: 2.5, q: 1.2 },
        { type: 'peaking', frequency: 400, gain: -1.5, q: 1.5 },
        { type: 'highshelf', frequency: 8000, gain: 1.0, q: 0.71 }
      ]
    },
    'target-treble-air': {
      id: 'target-treble-air',
      name: 'Acoustic Air & Soundstage',
      category: 'Sound Signature',
      description: 'Mở rộng âm trường 3D thoáng đãng, lấp lánh dải treble cao (Air band)',
      preamp: -3.0,
      bands: [
        { type: 'lowshelf', frequency: 120, gain: -1.0, q: 0.71 },
        { type: 'peaking', frequency: 3500, gain: 1.2, q: 2.0 },
        { type: 'highshelf', frequency: 10000, gain: 3.0, q: 0.71 },
        { type: 'peaking', frequency: 14000, gain: 2.0, q: 1.8 }
      ]
    },
    'sennheiser-hd600': {
      id: 'sennheiser-hd600',
      name: 'Sennheiser HD 600',
      category: 'Over-Ear Open',
      description: 'Cân chỉnh Harman Over-Ear: bù sub-bass, làm phẳng mid/treble',
      preamp: -4.5,
      bands: [
        { type: 'lowshelf', frequency: 50, gain: 4.5, q: 0.71 },
        { type: 'peaking', frequency: 190, gain: -1.5, q: 1.2 },
        { type: 'peaking', frequency: 1250, gain: -1.2, q: 2.0 },
        { type: 'peaking', frequency: 3200, gain: -2.0, q: 2.5 },
        { type: 'peaking', frequency: 5800, gain: 2.2, q: 3.0 },
        { type: 'highshelf', frequency: 10000, gain: 1.5, q: 0.71 }
      ]
    },
    'sennheiser-hd650': {
      id: 'sennheiser-hd650',
      name: 'Sennheiser HD 650 / 6XX',
      category: 'Over-Ear Open',
      description: 'Cân chỉnh Harman Over-Ear: bù sub-bass, giảm mờ mid-bass, mở rộng dải treble',
      preamp: -5.0,
      bands: [
        { type: 'lowshelf', frequency: 45, gain: 5.0, q: 0.71 },
        { type: 'peaking', frequency: 220, gain: -2.0, q: 1.1 },
        { type: 'peaking', frequency: 1300, gain: -1.0, q: 1.8 },
        { type: 'peaking', frequency: 3300, gain: -1.8, q: 2.2 },
        { type: 'peaking', frequency: 5600, gain: 3.0, q: 2.8 },
        { type: 'highshelf', frequency: 10500, gain: 2.0, q: 0.71 }
      ]
    },
    'ath-m50x': {
      id: 'ath-m50x',
      name: 'Audio-Technica ATH-M50x',
      category: 'Over-Ear Closed',
      description: 'Cân chỉnh Harman Over-Ear: giảm dải bass thừa, tăng vocal, làm mượt treble gắt',
      preamp: -3.5,
      bands: [
        { type: 'peaking', frequency: 180, gain: -3.5, q: 1.0 },
        { type: 'peaking', frequency: 400, gain: 1.5, q: 1.5 },
        { type: 'peaking', frequency: 1200, gain: -1.5, q: 2.0 },
        { type: 'peaking', frequency: 3100, gain: 3.0, q: 2.0 },
        { type: 'peaking', frequency: 9200, gain: -4.0, q: 3.0 }
      ]
    },
    'sony-wh1000xm4': {
      id: 'sony-wh1000xm4',
      name: 'Sony WH-1000XM4',
      category: 'Over-Ear ANC',
      description: 'Cân chỉnh Harman Over-Ear: gọt bass bloat, mở rộng vocal & độ trong trẻo soundstage',
      preamp: -4.0,
      bands: [
        { type: 'peaking', frequency: 150, gain: -5.0, q: 0.8 },
        { type: 'peaking', frequency: 700, gain: 1.8, q: 1.4 },
        { type: 'peaking', frequency: 2400, gain: 3.5, q: 1.8 },
        { type: 'peaking', frequency: 6500, gain: -2.5, q: 2.5 },
        { type: 'highshelf', frequency: 8500, gain: 3.0, q: 0.71 }
      ]
    },
    'beyer-dt770': {
      id: 'beyer-dt770',
      name: 'Beyerdynamic DT 770 Pro (80Ω)',
      category: 'Over-Ear Studio',
      description: 'Cân chỉnh Harman Over-Ear: triệt tiêu đỉnh gắt 6kHz/8.5kHz (Beyer peak), nâng vocal',
      preamp: -3.0,
      bands: [
        { type: 'lowshelf', frequency: 70, gain: -1.5, q: 0.71 },
        { type: 'peaking', frequency: 2200, gain: 2.5, q: 1.6 },
        { type: 'peaking', frequency: 6000, gain: -5.0, q: 3.0 },
        { type: 'peaking', frequency: 8500, gain: -4.0, q: 3.5 },
        { type: 'highshelf', frequency: 11000, gain: -1.5, q: 0.71 }
      ]
    },
    'airpods-pro': {
      id: 'airpods-pro',
      name: 'Apple AirPods Pro',
      category: 'In-Ear TWS',
      description: 'Cân chỉnh Harman In-Ear: làm mịn upper-midrange, cân bằng dải âm tự nhiên',
      preamp: -3.0,
      bands: [
        { type: 'lowshelf', frequency: 60, gain: 2.5, q: 0.71 },
        { type: 'peaking', frequency: 1800, gain: -2.0, q: 2.0 },
        { type: 'peaking', frequency: 4500, gain: 3.0, q: 2.5 },
        { type: 'peaking', frequency: 7500, gain: -3.0, q: 3.0 }
      ]
    },
    'hifiman-sundara': {
      id: 'hifiman-sundara',
      name: 'HiFiMan Sundara',
      category: 'Planar Magnetic',
      description: 'Cân chỉnh Harman Over-Ear: tăng lực sub-bass Planar, kiểm soát treble 9kHz',
      preamp: -4.5,
      bands: [
        { type: 'lowshelf', frequency: 45, gain: 4.5, q: 0.71 },
        { type: 'peaking', frequency: 1500, gain: -1.0, q: 2.0 },
        { type: 'peaking', frequency: 2200, gain: 1.5, q: 2.5 },
        { type: 'peaking', frequency: 9200, gain: -3.0, q: 3.0 },
        { type: 'highshelf', frequency: 12000, gain: 1.0, q: 0.71 }
      ]
    }
  };

  const PARAMETRIC_EQ_PRESETS = {
    'peq-sub-bass-slam': {
      id: 'peq-sub-bass-slam',
      name: 'Sub-Bass Slam & Depth',
      category: 'Parametric Preset',
      description: 'Gia cố dải siêu trầm 35Hz uy lực và cắt bỏ dải 250Hz chống đục âm',
      preamp: -4.0,
      bands: [
        { type: 'lowshelf', frequency: 35, gain: 4.0, q: 0.71 },
        { type: 'peaking', frequency: 80, gain: 2.5, q: 1.0 },
        { type: 'peaking', frequency: 250, gain: -1.5, q: 1.4 },
        { type: 'highshelf', frequency: 10000, gain: 0.5, q: 0.71 }
      ]
    },
    'peq-vocal-clarity': {
      id: 'peq-vocal-clarity',
      name: 'Vocal Clarity & Air',
      category: 'Parametric Preset',
      description: 'Đẩy giọng hát lên phía trước, dải cao 12kHz thoáng đãng và tự nhiên',
      preamp: -3.0,
      bands: [
        { type: 'lowshelf', frequency: 120, gain: -1.0, q: 0.71 },
        { type: 'peaking', frequency: 2800, gain: 2.5, q: 1.8 },
        { type: 'peaking', frequency: 5200, gain: 2.0, q: 2.0 },
        { type: 'highshelf', frequency: 12000, gain: 2.5, q: 0.71 }
      ]
    },
    'peq-acoustic-intimate': {
      id: 'peq-acoustic-intimate',
      name: 'Acoustic Guitar & Piano',
      category: 'Parametric Preset',
      description: 'Tôn vinh tiếng đàn mộc, độ ngân vang phím đàn và chi tiết dải cao mượt mà',
      preamp: -2.5,
      bands: [
        { type: 'lowshelf', frequency: 65, gain: 1.5, q: 0.71 },
        { type: 'peaking', frequency: 750, gain: -1.5, q: 1.5 },
        { type: 'peaking', frequency: 4200, gain: 2.2, q: 2.0 },
        { type: 'highshelf', frequency: 15000, gain: 2.5, q: 0.71 }
      ]
    },
    'peq-analog-tube': {
      id: 'peq-analog-tube',
      name: 'Vintage Tube Warmth',
      category: 'Parametric Preset',
      description: 'Mô phỏng chất âm ampli đèn analog ấm áp, mid mộc và treble dịu êm',
      preamp: -2.5,
      bands: [
        { type: 'lowshelf', frequency: 180, gain: 2.5, q: 0.71 },
        { type: 'peaking', frequency: 1200, gain: 1.2, q: 1.4 },
        { type: 'peaking', frequency: 3800, gain: -1.8, q: 2.0 },
        { type: 'highshelf', frequency: 8500, gain: -2.0, q: 0.71 }
      ]
    },
    'peq-de-esser': {
      id: 'peq-de-esser',
      name: 'Sibilance De-Esser',
      category: 'Parametric Preset',
      description: 'Triệt tiêu dải tần chói gắt 6-8.5kHz, giảm mỏi tai khi nghe lâu',
      preamp: 0.0,
      bands: [
        { type: 'peaking', frequency: 6200, gain: -4.0, q: 3.5 },
        { type: 'peaking', frequency: 8500, gain: -2.5, q: 3.0 }
      ]
    },
    'peq-orchestral': {
      id: 'peq-orchestral',
      name: 'Orchestral Grandeur',
      category: 'Parametric Preset',
      description: 'Mở rộng dải động cho dàn nhạc giao hưởng, phân tách bè trầm và bè bổng',
      preamp: -2.5,
      bands: [
        { type: 'lowshelf', frequency: 40, gain: 2.5, q: 0.71 },
        { type: 'peaking', frequency: 350, gain: -1.2, q: 1.5 },
        { type: 'peaking', frequency: 3000, gain: 1.5, q: 1.8 },
        { type: 'highshelf', frequency: 11000, gain: 2.0, q: 0.71 }
      ]
    }
  };

  Object.assign(AUTOEQ_PROFILES, PARAMETRIC_EQ_PRESETS);

  function getParametricEqPreset(id) {
    if (typeof id !== 'string') return null;
    const cleanId = id.startsWith('peq-') ? id : `peq-${id}`;
    const preset = PARAMETRIC_EQ_PRESETS[cleanId] || PARAMETRIC_EQ_PRESETS[id];
    if (!preset) return null;
    return {
      id: preset.id,
      name: preset.name,
      category: preset.category,
      description: preset.description,
      preamp: Number(preset.preamp) || 0,
      bands: preset.bands.map(b => ({
        type: b.type || 'peaking',
        frequency: Math.max(20, Math.min(20000, Number(b.frequency) || 1000)),
        gain: Math.max(-24, Math.min(24, Number(b.gain) || 0)),
        q: Math.max(0.1, Math.min(18, Number(b.q) || 1))
      }))
    };
  }

  function listParametricEqPresets() {
    return Object.keys(PARAMETRIC_EQ_PRESETS).map(key => ({
      id: PARAMETRIC_EQ_PRESETS[key].id,
      name: PARAMETRIC_EQ_PRESETS[key].name,
      category: PARAMETRIC_EQ_PRESETS[key].category,
      description: PARAMETRIC_EQ_PRESETS[key].description,
      preamp: PARAMETRIC_EQ_PRESETS[key].preamp,
      bandCount: PARAMETRIC_EQ_PRESETS[key].bands.length
    }));
  }

  function calculatePresetAutoPreamp(bands = []) {
    return calculateAutoEqPreamp(bands);
  }

  function formatParametricEqSummary(preset) {
    if (!preset || typeof preset !== 'object') return 'Không có cấu hình';
    const name = preset.name || preset.id || 'Preset';
    const bandCount = Array.isArray(preset.bands) ? preset.bands.length : 0;
    const preamp = Number(preset.preamp) || 0;
    return `${name} · ${bandCount} dải · Preamp ${preamp > 0 ? '+' : ''}${preamp.toFixed(1)} dB`;
  }

  function getAutoEqProfile(id) {
    if (typeof id !== 'string' || !AUTOEQ_PROFILES[id]) return null;
    const profile = AUTOEQ_PROFILES[id];
    return {
      id: profile.id,
      name: profile.name,
      category: profile.category,
      description: profile.description,
      preamp: profile.preamp,
      bands: profile.bands.map(b => ({
        type: b.type || 'peaking',
        frequency: Math.max(20, Math.min(20000, Number(b.frequency) || 1000)),
        gain: Math.max(-24, Math.min(24, Number(b.gain) || 0)),
        q: Math.max(0.1, Math.min(18, Number(b.q) || 1))
      }))
    };
  }

  function listAutoEqProfiles() {
    return Object.keys(AUTOEQ_PROFILES).map(key => ({
      id: AUTOEQ_PROFILES[key].id,
      name: AUTOEQ_PROFILES[key].name,
      category: AUTOEQ_PROFILES[key].category,
      description: AUTOEQ_PROFILES[key].description,
      preamp: AUTOEQ_PROFILES[key].preamp,
      bandCount: AUTOEQ_PROFILES[key].bands.length
    }));
  }

  function calculateAutoEqPreamp(bands = []) {
    if (!Array.isArray(bands) || bands.length === 0) return 0;
    let maxBoost = 0;
    for (const band of bands) {
      const g = Number(band && band.gain) || 0;
      if (g > maxBoost) maxBoost = g;
    }
    return maxBoost > 0 ? -Math.round(maxBoost * 10) / 10 : 0;
  }

  function formatAutoEqProfile(profile) {
    if (!profile || profile.id === 'none') return 'Không cân chỉnh (Bypass)';
    return `${profile.name} (${profile.category || 'Harman'}) · Preamp ${profile.preamp || 0} dB`;
  }

  function clampPhaseInvert(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value === 'true' || value === '1';
    if (typeof value === 'number') return value === -1 || value === 1 ? value === -1 : Boolean(value);
    return false;
  }

  function formatPhaseInvert(inverted) {
    return inverted ? 'Ø 180° (Đảo pha)' : '0° (Chuẩn)';
  }

  function cleanSearchQuery(title, artist) {
    const cleanTitle = String(title || '')
      .replace(/\.(mp3|flac|wav|m4a|dsf|dff|aac|ogg|opus)$/i, '')
      .replace(/\s*[\(\[](?:feat|ft|official|audio|video|lyrics|explicit|remastered|remaster|live)[^\)\]]*[\)\]]/gi, '')
      .replace(/^[0-9\.\-\s_]+/, '')
      .trim();
    const cleanArtist = String(artist || '')
      .replace(/\s*[\(\[](?:feat|ft)[^\)\]]*[\)\]]/gi, '')
      .trim();
    return { title: cleanTitle || String(title || ''), artist: cleanArtist || String(artist || '') };
  }

  function generateDeterministicWaveform(seed, count = 200) {
    const peaks = new Float32Array(count);
    let h = 0x811c9dc5;
    const str = String(seed || 'nocturne-audio-track');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    for (let i = 0; i < count; i++) {
      h ^= (i + 1);
      h = Math.imul(h, 0x01000193);
      const r1 = ((h >>> 0) % 1000) / 1000;
      const envelope = Math.sin((i / count) * Math.PI) * 0.5 + 0.35;
      const variation = (r1 * 0.45) - 0.15;
      peaks[i] = Math.max(0.12, Math.min(0.98, envelope + variation));
    }
    return peaks;
  }

  // ── Orynivo Audio Engine Utilities (CUE Sheet, Smart Playlist & Rating) ──

  function parseCueSheet(cueText, totalDuration = null) {
    const tracks = [];
    const cueFilesList = [];
    const cueFilesSeen = new Set();
    let globalTitle = '';
    let globalPerformer = '';
    let globalSongwriter = '';
    let globalFile = '';
    let globalGenre = '';
    let globalDate = '';
    const normCueFileKey = f => String(f || '').replace(/\\/g, '/').trim().toLowerCase();

    if (typeof cueText !== 'string' || !cueText.replace(/^\uFEFF/, '').trim()) {
      return Object.assign(tracks, {
        title: '',
        album: '',
        performer: '',
        artist: '',
        songwriter: '',
        file: '',
        files: cueFilesList,
        isMultiFile: false,
        genre: '',
        date: '',
        tracks
      });
    }

    const lines = cueText.replace(/^\uFEFF/, '').split(/\r?\n/);
    let currentTrack = null;
    let currentFile = '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      // REM lines (e.g. REM GENRE "Rock", REM DATE 1994)
      const remMatch = line.match(/^REM\s+(\S+)\s*(.*)$/i);
      if (remMatch) {
        const remKey = remMatch[1].toUpperCase();
        const remVal = remMatch[2].replace(/^["']|["']$/g, '').trim();
        if (remKey === 'GENRE') {
          if (!currentTrack) globalGenre = remVal;
          else currentTrack.genre = remVal;
        } else if (remKey === 'DATE' || remKey === 'YEAR') {
          if (!currentTrack) globalDate = remVal;
          else currentTrack.year = remVal;
        }
        continue;
      }

      // FILE "filename" TYPE
      const fileMatch = line.match(/^FILE\s+(?:"([^"]+)"|'([^']*)'|(\S+))\s*(.*)$/i);
      if (fileMatch) {
        const fileName = (fileMatch[1] || fileMatch[2] || fileMatch[3] || '').trim();
        currentFile = fileName;
        if (fileName) {
          const fk = normCueFileKey(fileName);
          if (!cueFilesSeen.has(fk)) {
            cueFilesSeen.add(fk);
            cueFilesList.push(fileName);
          }
        }
        if (!currentTrack && !globalFile) {
          globalFile = fileName;
        }
        continue;
      }

      // TRACK nn AUDIO
      const trackMatch = line.match(/^TRACK\s+(\d+)(?:\s+(\S+))?/i);
      if (trackMatch) {
        const trackNum = parseInt(trackMatch[1], 10);
        currentTrack = {
          number: trackNum,
          track: trackNum,
          title: '',
          performer: '',
          artist: '',
          album: '',
          file: currentFile || globalFile || '',
          offset: 0,
          startTime: 0,
          start: 0,
          duration: 0,
          hasNextInFile: false,
          indexes: {}
        };
        tracks.push(currentTrack);
        continue;
      }

      // Global or Per-Track properties
      if (!currentTrack) {
        const titleMatch = line.match(/^TITLE\s+(?:"([^"]+)"|'([^']*)'|(.*))$/i);
        if (titleMatch) {
          globalTitle = (titleMatch[1] || titleMatch[2] || titleMatch[3] || '').trim();
          continue;
        }

        const performerMatch = line.match(/^PERFORMER\s+(?:"([^"]+)"|'([^']*)'|(.*))$/i);
        if (performerMatch) {
          globalPerformer = (performerMatch[1] || performerMatch[2] || performerMatch[3] || '').trim();
          continue;
        }

        const songwriterMatch = line.match(/^SONGWRITER\s+(?:"([^"]+)"|'([^']*)'|(.*))$/i);
        if (songwriterMatch) {
          globalSongwriter = (songwriterMatch[1] || songwriterMatch[2] || songwriterMatch[3] || '').trim();
          continue;
        }
      } else {
        const titleMatch = line.match(/^TITLE\s+(?:"([^"]+)"|'([^']*)'|(.*))$/i);
        if (titleMatch) {
          currentTrack.title = (titleMatch[1] || titleMatch[2] || titleMatch[3] || '').trim();
          continue;
        }

        const performerMatch = line.match(/^PERFORMER\s+(?:"([^"]+)"|'([^']*)'|(.*))$/i);
        if (performerMatch) {
          currentTrack.performer = (performerMatch[1] || performerMatch[2] || performerMatch[3] || '').trim();
          continue;
        }

        const songwriterMatch = line.match(/^SONGWRITER\s+(?:"([^"]+)"|'([^']*)'|(.*))$/i);
        if (songwriterMatch) {
          currentTrack.songwriter = (songwriterMatch[1] || songwriterMatch[2] || songwriterMatch[3] || '').trim();
          continue;
        }

        // INDEX nn mm:ss:ff
        const indexMatch = line.match(/^INDEX\s+(\d+)\s+(\d{1,3}):(\d{2}):(\d{2})/i);
        if (indexMatch) {
          const idxNum = indexMatch[1];
          const mm = parseInt(indexMatch[2], 10);
          const ss = parseInt(indexMatch[3], 10);
          const ff = parseInt(indexMatch[4], 10);
          const offsetSeconds = mm * 60 + ss + ff / 75;
          currentTrack.indexes[idxNum] = offsetSeconds;

          if (idxNum === '01' || idxNum === '1') {
            // EAC noncompliant multi-file CUE: TRACK + INDEX 00 may appear in previous FILE,
            // followed by FILE "nn.flac" WAVE and then INDEX 01 00:00:00 in the new FILE.
            if (currentFile) {
              currentTrack.file = currentFile;
            }
            currentTrack.offset = offsetSeconds;
            currentTrack.startTime = offsetSeconds;
            currentTrack.start = offsetSeconds;
            currentTrack.index01 = offsetSeconds;
          } else if (idxNum === '00' || idxNum === '0') {
            currentTrack.index00 = offsetSeconds;
          }
          continue;
        }
      }
    }

    const isMultiFile = cueFilesList.length > 1;
    if (!globalFile && cueFilesList.length > 0) {
      globalFile = cueFilesList[0];
    }

    // Post-process tracks
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      if (!track.title) {
        track.title = `Track ${track.number}`;
      }
      if (!track.performer) {
        track.performer = globalPerformer || globalSongwriter || UNKNOWN_ARTIST;
      }
      track.artist = track.performer;
      track.album = globalTitle || UNKNOWN_ALBUM;
      if (!track.file) {
        track.file = globalFile;
      }
      if (globalGenre && !track.genre) {
        track.genre = globalGenre;
      }
      if (globalDate && !track.year) {
        track.year = globalDate;
      }

      // Calculate track duration only when consecutive tracks share the same backing FILE
      const next = (i < tracks.length - 1) ? tracks[i + 1] : null;
      const sameFileAsNext = Boolean(next && normCueFileKey(track.file) === normCueFileKey(next.file || globalFile));
      track.hasNextInFile = sameFileAsNext;
      if (sameFileAsNext) {
        const diff = next.offset - track.offset;
        track.duration = diff > 0 ? diff : 0;
      } else if (!isMultiFile && totalDuration != null && Number.isFinite(Number(totalDuration))) {
        track.duration = Math.max(0, Number(totalDuration) - track.offset);
      } else {
        track.duration = 0;
      }
    }

    tracks.title = globalTitle;
    tracks.album = globalTitle;
    tracks.performer = globalPerformer;
    tracks.artist = globalPerformer || globalSongwriter;
    tracks.songwriter = globalSongwriter;
    tracks.file = globalFile;
    tracks.files = cueFilesList;
    tracks.isMultiFile = isMultiFile;
    tracks.genre = globalGenre;
    tracks.date = globalDate;
    tracks.tracks = tracks;

    return tracks;
  }

  function evaluateSmartPlaylist(rules, track) {
    if (!rules || typeof rules !== 'object') return true;
    if (!track || typeof track !== 'object') return false;

    // rules.format: checks track.format / quality
    if (rules.format !== undefined && rules.format !== null && rules.format !== '') {
      const reqFormats = Array.isArray(rules.format) ? rules.format : [rules.format];
      const matched = reqFormats.some(fmt => {
        const f = String(fmt).toLowerCase().trim();
        if (!f || f === 'all') return true;

        if (f === 'dsd' || f.includes('dsd')) {
          if (track.isDsd) return true;
          if (track.qualityTier === 'dsd') return true;
          const fmtStr = String(track.format || '').toLowerCase();
          if (fmtStr.includes('dsd') || fmtStr === 'dsf' || fmtStr === 'dff') return true;
          const pathStr = String(track.path || track.file || track.url || track.name || '').toLowerCase();
          if (/\.(dsf|dff)$/i.test(pathStr)) return true;
          const qStr = String((track.quality && track.quality.label) || track.quality || track.qualityLabel || '').toLowerCase();
          if (qStr.includes('dsd')) return true;
          return false;
        }

        if (f === 'hires' || f === 'hi-res' || f.includes('hi-res') || f.includes('hires') || f === 'highres') {
          if (track.isHiRes) return true;
          if (track.qualityTier === 'highres') return true;
          if ((track.sampleRate && track.sampleRate > 48000) || (track.bitDepth && track.bitDepth > 16)) return true;
          const fmtStr = String(track.format || '').toLowerCase();
          if (fmtStr.includes('hi-res') || fmtStr.includes('hires')) return true;
          const qStr = String((track.quality && track.quality.label) || track.quality || track.qualityLabel || '').toLowerCase();
          if (qStr.includes('hi-res') || qStr.includes('hires')) return true;
          return false;
        }

        if (f === 'lossless') {
          if (track.qualityTier === 'lossless') return true;
          const fmtStr = String(track.format || '').toLowerCase();
          if (fmtStr.includes('lossless') || fmtStr.includes('flac') || fmtStr.includes('wav') || fmtStr.includes('alac')) return true;
          return false;
        }

        const fmtStr = String(track.format || '').toLowerCase();
        const qStr = String((track.quality && track.quality.label) || track.quality || track.qualityLabel || '').toLowerCase();
        const pathStr = String(track.path || track.file || track.url || track.name || '').toLowerCase();
        return fmtStr.includes(f) || qStr.includes(f) || pathStr.endsWith('.' + f);
      });
      if (!matched) return false;
    }

    // rules.favorite: checks isFavorite
    if (rules.favorite !== undefined && rules.favorite !== null) {
      const isFav = Boolean(track.isFavorite || track.favorite);
      if (Boolean(rules.favorite) !== isFav) {
        return false;
      }
    }

    // rules.minDuration / maxDuration: checks track.duration
    if (rules.minDuration !== undefined && rules.minDuration !== null) {
      const minDur = Number(rules.minDuration);
      const trackDur = Number(track.duration || 0);
      if (trackDur < minDur) return false;
    }
    if (rules.maxDuration !== undefined && rules.maxDuration !== null) {
      const maxDur = Number(rules.maxDuration);
      const trackDur = Number(track.duration || 0);
      if (trackDur > maxDur) return false;
    }

    // rules.artist: case-insensitive substring
    if (rules.artist !== undefined && rules.artist !== null && rules.artist !== '') {
      const reqArtist = String(rules.artist).toLowerCase().trim();
      const trackArtist = String(track.artist || track.performer || '').toLowerCase();
      if (!trackArtist.includes(reqArtist)) return false;
    }

    // rules.genre: case-insensitive substring
    if (rules.genre !== undefined && rules.genre !== null && rules.genre !== '') {
      const reqGenre = String(rules.genre).toLowerCase().trim();
      const trackGenre = String(track.genre || '').toLowerCase();
      if (!trackGenre.includes(reqGenre)) return false;
    }

    // rules.minRating: checks track.rating (1-5)
    if (rules.minRating !== undefined && rules.minRating !== null) {
      const minRating = Number(rules.minRating);
      const trackRating = Number(track.rating || 0);
      if (trackRating < minRating) return false;
    }

    if (rules.rating !== undefined && rules.rating !== null) {
      const reqRating = Number(rules.rating);
      const trackRating = Number(track.rating || 0);
      if (trackRating !== reqRating) return false;
    }

    if (rules.maxRating !== undefined && rules.maxRating !== null) {
      const maxRating = Number(rules.maxRating);
      const trackRating = Number(track.rating || 0);
      if (trackRating > maxRating) return false;
    }

    return true;
  }

  function clampRating(rating) {
    const num = Math.round(Number(rating));
    if (!Number.isFinite(num) || num < 0) return 0;
    if (num > 5) return 5;
    return num;
  }

  function formatRating(rating) {
    const stars = clampRating(rating);
    return '★'.repeat(stars) + '☆'.repeat(5 - stars);
  }

  // Pha B — Dynamic Range Meter (DR Score / Crest Factor = Peak_dB - RMS_dB)
  function calculateDynamicRange(peakDb, rmsDb) {
    const p = Number(peakDb), r = Number(rmsDb);
    if (!Number.isFinite(p) || !Number.isFinite(r) || p <= -90 || r <= -90) {
      return 0;
    }
    const diff = Math.max(0, p - r);
    return Math.round(diff * 10) / 10;
  }

  function formatDynamicRange(drScore) {
    const score = Math.max(0, Number(drScore) || 0);
    const rounded = Math.round(score);
    if (score === 0) {
      return { score: 0, label: 'DR --', grade: 'Chờ tín hiệu', color: 'text-zinc-500', badgeClass: 'border-white/10 bg-white/5 text-zinc-500' };
    }
    if (score >= 14) {
      return { score, label: `DR${rounded}`, grade: 'Audiophile Ref', color: 'text-emerald-400', badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' };
    }
    if (score >= 10) {
      return { score, label: `DR${rounded}`, grade: 'Tự nhiên', color: 'text-violet-400', badgeClass: 'border-violet-500/30 bg-violet-500/10 text-violet-300' };
    }
    if (score >= 7) {
      return { score, label: `DR${rounded}`, grade: 'Tiêu chuẩn', color: 'text-amber-400', badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-300' };
    }
    return { score, label: `DR${rounded}`, grade: 'Nén mạnh', color: 'text-rose-400', badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-300' };
  }

  // Pha B — Audio Buffer Lookahead & Gapless Transitions Monitor
  function calculateBufferLookahead(currentTime, bufferedRanges) {
    const cur = Number(currentTime);
    if (!Number.isFinite(cur) || cur < 0 || !bufferedRanges) return 0;
    const length = bufferedRanges.length !== undefined ? bufferedRanges.length : 0;
    if (length === 0) return 0;
    for (let i = 0; i < length; i++) {
      const start = typeof bufferedRanges.start === 'function' ? bufferedRanges.start(i) : (bufferedRanges[i] ? bufferedRanges[i][0] : 0);
      const end = typeof bufferedRanges.end === 'function' ? bufferedRanges.end(i) : (bufferedRanges[i] ? bufferedRanges[i][1] : 0);
      if (cur >= start - 0.25 && cur <= end + 0.1) {
        return Math.max(0, Math.round((end - cur) * 10) / 10);
      }
    }
    return 0;
  }

  function formatBufferLookahead(lookaheadSec, isGaplessReady) {
    const sec = Math.max(0, Number(lookaheadSec) || 0);
    if (sec <= 0) return 'Đang nạp luồng...';
    if (sec >= 10 || isGaplessReady) return `Đệm ${sec.toFixed(1)}s (Sẵn sàng Gapless)`;
    if (sec >= 3) return `Đang phát (${sec.toFixed(1)}s đệm)`;
    return `Đang nạp (${sec.toFixed(1)}s)`;
  }

  function calculateGaplessReadiness(currentAudio, standbyAudio, nextTrack, options = {}) {
    if (!nextTrack) {
      return {
        isReady: false,
        status: 'idle',
        bufferLeadSeconds: 0,
        qualityPercent: 0,
        label: 'Không có bài chờ'
      };
    }

    if (!standbyAudio) {
      return {
        isReady: false,
        status: 'standby_missing',
        bufferLeadSeconds: 0,
        qualityPercent: 0,
        label: 'Chưa khởi tạo deck chờ'
      };
    }

    let bufferLead = 0;
    try {
      if (standbyAudio.buffered && standbyAudio.buffered.length > 0) {
        const end = standbyAudio.buffered.end(standbyAudio.buffered.length - 1);
        const start = standbyAudio.buffered.start(0);
        bufferLead = Math.max(0, end - start);
      }
    } catch (e) {
      bufferLead = 0;
    }

    const readyState = Number(standbyAudio.readyState) || 0;
    const hasCachedBlob = !!(nextTrack.file || nextTrack.blob || nextTrack.firstSliceCached);

    const isReady = readyState >= 3 || bufferLead >= 3 || (hasCachedBlob && readyState >= 2);
    let qualityPercent = 0;
    if (isReady) {
      qualityPercent = Math.min(100, Math.round(70 + Math.min(30, bufferLead * 5)));
    } else if (readyState >= 2 || bufferLead > 0) {
      qualityPercent = Math.min(65, Math.round(30 + bufferLead * 10));
    } else {
      qualityPercent = hasCachedBlob ? 50 : 15;
    }

    let status = 'buffering';
    let label = 'Đang nạp đệm bài kế...';
    if (isReady) {
      status = 'ready';
      label = `Sẵn sàng phát liền mạch (Đệm trước: ${Math.round(bufferLead * 10) / 10}s)`;
    } else if (readyState === 0 && !hasCachedBlob) {
      status = 'idle';
      label = 'Chờ nạp trước';
    }

    return {
      isReady,
      status,
      bufferLeadSeconds: Math.round(bufferLead * 100) / 100,
      qualityPercent,
      label
    };
  }

  // ── Vũ Trường Ánh Sáng Thời Gian Thực (Audio-Reactive Ambient Stage) ──

  function calculateAudioEnergyBands(frequencyData, sampleRate = 44100, fftSize = 256) {
    if (!frequencyData || typeof frequencyData.length !== 'number' || frequencyData.length === 0) {
      return {
        bass: 0,
        vocal: 0,
        treble: 0,
        overall: 0,
        isBeatPulse: false
      };
    }

    const totalBins = frequencyData.length;
    const sRate = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
    const fSize = Number.isFinite(fftSize) && fftSize > 0 ? fftSize : totalBins * 2;
    const binHz = sRate / fSize;

    let bassSum = 0, bassCount = 0;
    let vocalSum = 0, vocalCount = 0;
    let trebleSum = 0, trebleCount = 0;
    let totalSum = 0;

    for (let i = 0; i < totalBins; i++) {
      const val = Number(frequencyData[i]) || 0;
      const normalized = Math.min(1, Math.max(0, val / 255));
      totalSum += normalized;

      const freq = i * binHz;
      if (freq >= 20 && freq <= 260) {
        bassSum += normalized;
        bassCount++;
      } else if (freq > 260 && freq <= 4000) {
        vocalSum += normalized;
        vocalCount++;
      } else if (freq > 4000) {
        trebleSum += normalized;
        trebleCount++;
      }
    }

    if (bassCount === 0 && totalBins > 0) {
      bassSum = (Number(frequencyData[0]) || 0) / 255;
      bassCount = 1;
    }

    const bass = bassCount > 0 ? Math.round((bassSum / bassCount) * 1000) / 1000 : 0;
    const vocal = vocalCount > 0 ? Math.round((vocalSum / vocalCount) * 1000) / 1000 : 0;
    const treble = trebleCount > 0 ? Math.round((trebleSum / trebleCount) * 1000) / 1000 : 0;
    const overall = totalBins > 0 ? Math.round((totalSum / totalBins) * 1000) / 1000 : 0;

    const isBeatPulse = bass >= 0.55 && bass > overall * 1.25;

    return {
      bass,
      vocal,
      treble,
      overall,
      isBeatPulse
    };
  }

  const AMBIENT_STAGE_MODES = {
    'reactive': {
      id: 'reactive',
      name: 'Vũ trường Ánh sáng (Audio-Reactive)',
      description: 'Hào quang phập phồng và chuyển động 60fps đồng bộ theo nhịp đập Bass và năng lượng Vocal.'
    },
    'subtle': {
      id: 'subtle',
      name: 'Phòng nghe Tinh tế (Audiophile Lounge)',
      description: 'Chuyển động êm dịu, dải sáng mềm mại, mang lại cảm giác thư thái không phân tâm.'
    },
    'static': {
      id: 'static',
      name: 'Tĩnh từ Bìa Album (Album Art Glow)',
      description: 'Cố định màu nền gradient trích xuất từ ảnh bìa mà không rung động theo âm thanh.'
    },
    'off': {
      id: 'off',
      name: 'Tắt hiệu ứng',
      description: 'Tắt hoàn toàn hào quang nền, tối giản giao diện theo phong cách Black Dark Mode.'
    }
  };

  function calculateAmbientPulseTransform(energy, mode = 'reactive', options = {}) {
    const selectedMode = AMBIENT_STAGE_MODES[mode] ? mode : 'reactive';
    const e = energy || { bass: 0, vocal: 0, treble: 0, overall: 0, isBeatPulse: false };
    const bass = Number.isFinite(e.bass) ? e.bass : 0;
    const vocal = Number.isFinite(e.vocal) ? e.vocal : 0;
    const overall = Number.isFinite(e.overall) ? e.overall : 0;

    if (selectedMode === 'off') {
      return {
        scale: 1,
        opacity: 0,
        blur: 0,
        brightness: 1,
        transform: 'scale(1)',
        filter: 'blur(0px) brightness(1)'
      };
    }

    if (selectedMode === 'static') {
      return {
        scale: 1,
        opacity: 0.35,
        blur: 24,
        brightness: 1,
        transform: 'scale(1)',
        filter: 'blur(24px) brightness(1)'
      };
    }

    if (selectedMode === 'subtle') {
      const scale = Math.round((1 + bass * 0.02) * 1000) / 1000;
      const opacity = Math.round((0.25 + overall * 0.2) * 1000) / 1000;
      const blur = Math.round(20 + vocal * 10);
      const brightness = Math.round((1 + vocal * 0.1) * 1000) / 1000;
      return {
        scale,
        opacity,
        blur,
        brightness,
        transform: `scale(${scale})`,
        filter: `blur(${blur}px) brightness(${brightness})`
      };
    }

    // Default: 'reactive'
    const beatMultiplier = e.isBeatPulse ? 1.2 : 1.0;
    const scale = Math.round((1 + bass * 0.05 * beatMultiplier) * 1000) / 1000;
    const opacity = Math.round((0.3 + overall * 0.45 * beatMultiplier) * 1000) / 1000;
    const blur = Math.round(18 + vocal * 16);
    const brightness = Math.round((1 + vocal * 0.25) * 1000) / 1000;

    return {
      scale,
      opacity: Math.min(0.9, opacity),
      blur,
      brightness,
      transform: `scale(${scale})`,
      filter: `blur(${blur}px) brightness(${brightness})`
    };
  }

  function formatAmbientStageSummary(mode = 'reactive', isPlaying = true) {
    const profile = AMBIENT_STAGE_MODES[mode] || AMBIENT_STAGE_MODES['reactive'];
    if (mode === 'off') return 'Ánh sáng nền: Tắt';
    if (!isPlaying) return `${profile.name} (Tạm dừng)`;
    return `${profile.name} · Đang phát`;
  }

  // ── Universal Audiophile Audio Seeker & Media Session CUE Sync ──

  function resolveCuePlaybackWindow(track, elementDuration) {
    const isCue = Boolean(track && track.cueStart !== undefined && track.cueStart !== null);
    if (!isCue) {
      const rawDur = Number(elementDuration) || 0;
      const declaredDur = Number(track && track.duration) > 0 ? Number(track.duration) : rawDur;
      const duration = Math.max(0, declaredDur);
      return { isCue: false, cueStart: 0, cueEnd: duration, duration };
    }

    const cueStart = Math.max(0, Number(track.cueStart) || 0);
    const rawDur = Number(elementDuration) || 0;
    const declaredDur = Number(track.duration) > 0
      ? Number(track.duration)
      : Math.max(0, rawDur - cueStart);
    const explicitCueEnd = Number(track.cueEnd);
    const hasExplicitCueEnd = Number.isFinite(explicitCueEnd) && explicitCueEnd > cueStart;
    const cueWindowDur = hasExplicitCueEnd ? explicitCueEnd - cueStart : Infinity;
    const duration = Math.max(0, Math.min(Math.max(0, declaredDur), cueWindowDur));
    const cueEnd = cueStart + duration;
    return { isCue: true, cueStart, cueEnd, duration };
  }

  function calculateTrackPlaybackPosition(elementCurrentTime, track, elementDuration) {
    const rawTime = Number(elementCurrentTime) || 0;
    const rawDur = Number(elementDuration) || 0;
    if (!track) {
      const fraction = rawDur > 0 ? Math.min(1, Math.max(0, rawTime / rawDur)) : 0;
      return {
        trackCurrentTime: Math.max(0, rawTime),
        trackDuration: Math.max(0, rawDur),
        progressFraction: Math.round(fraction * 1000) / 1000,
        isCue: false,
        cueStart: 0,
        cueEnd: null
      };
    }

    const cueWindow = resolveCuePlaybackWindow(track, rawDur);
    const isCue = cueWindow.isCue;
    const cueStart = cueWindow.cueStart;
    const cueEnd = isCue ? cueWindow.cueEnd : null;
    const trackDur = cueWindow.duration;

    const trackCurrentTime = isCue
      ? Math.max(0, Math.min(trackDur, rawTime - cueStart))
      : Math.max(0, Math.min(trackDur || rawDur, rawTime));

    const progressFraction = trackDur > 0 ? Math.min(1, Math.max(0, trackCurrentTime / trackDur)) : 0;

    return {
      trackCurrentTime: Math.round(trackCurrentTime * 100) / 100,
      trackDuration: Math.round(trackDur * 100) / 100,
      progressFraction: Math.round(progressFraction * 1000) / 1000,
      isCue,
      cueStart,
      cueEnd
    };
  }

  function calculateSeekTargetTime(targetSecondsOrFraction, track, elementDuration, options = {}) {
    const isFraction = Boolean(options.isFraction);
    const delta = Number(options.delta) || 0;
    const currentRaw = Number(options.currentRawTime) || 0;
    const rawDur = Number(elementDuration) || 0;

    const cueWindow = resolveCuePlaybackWindow(track, rawDur);
    const isCue = cueWindow.isCue;
    const cueStart = cueWindow.cueStart;
    const trackDur = cueWindow.duration;
    const cueEnd = cueWindow.cueEnd;

    let targetWithinTrack = 0;
    if (delta !== 0) {
      const currentTrackTime = isCue ? Math.max(0, currentRaw - cueStart) : currentRaw;
      targetWithinTrack = Math.min(trackDur, Math.max(0, currentTrackTime + delta));
    } else if (isFraction) {
      const fraction = Math.min(1, Math.max(0, Number(targetSecondsOrFraction) || 0));
      targetWithinTrack = fraction * trackDur;
    } else {
      targetWithinTrack = Math.min(trackDur, Math.max(0, Number(targetSecondsOrFraction) || 0));
    }

    const absoluteTarget = isCue
      ? Math.min(Math.max(cueStart, cueStart + targetWithinTrack), Math.max(cueStart, cueEnd - 0.15))
      : Math.min(Math.max(0, targetWithinTrack), rawDur > 0 ? Math.max(0, rawDur - 0.15) : targetWithinTrack);
    const boundedTrackTime = isCue
      ? Math.min(trackDur, Math.max(0, absoluteTarget - cueStart))
      : Math.min(trackDur, Math.max(0, absoluteTarget));

    return {
      targetAbsoluteTime: Math.round(absoluteTarget * 100) / 100,
      targetTrackTime: Math.round(boundedTrackTime * 100) / 100,
      isCue,
      cueStart,
      cueEnd,
      trackDuration: Math.round(trackDur * 100) / 100
    };
  }

  function resolveMediaSessionPositionState(element, track) {
    if (!element) return null;
    const rawTime = Number(element.currentTime) || 0;
    const rawDur = Number(element.duration) || 0;
    const pos = calculateTrackPlaybackPosition(rawTime, track, rawDur);
    if (!Number.isFinite(pos.trackDuration) || pos.trackDuration <= 0) return null;

    return {
      duration: pos.trackDuration,
      playbackRate: Number(element.playbackRate) || 1,
      position: Math.min(pos.trackCurrentTime, pos.trackDuration)
    };
  }

  // ── Mood & Genre Smart Filter Engine ──

  const GENRE_MOOD_DEFINITIONS = {
    genres: {
      'acoustic': { id: 'acoustic', name: 'Acoustic & Folk', keywords: ['acoustic', 'folk', 'guitar', 'unplugged', 'piano', 'mộc'] },
      'ballad': { id: 'ballad', name: 'Ballad & Trữ tình', keywords: ['ballad', 'trữ tình', 'nhạc nhẹ', 'slow', 'tình ca'] },
      'pop': { id: 'pop', name: 'Pop & Modern', keywords: ['pop', 'indie pop', 'synthpop', 'dance pop'] },
      'rock': { id: 'rock', name: 'Rock & Alternative', keywords: ['rock', 'metal', 'alternative', 'punk', 'indie rock'] },
      'electronic': { id: 'electronic', name: 'EDM & Electronic', keywords: ['edm', 'electronic', 'house', 'techno', 'synthwave', 'dance', 'remix'] },
      'classical': { id: 'classical', name: 'Classical & Symphony', keywords: ['classical', 'symphony', 'orchestra', 'cổ điển', 'instrumental', 'không lời'] },
      'jazz': { id: 'jazz', name: 'Jazz & Blues', keywords: ['jazz', 'blues', 'soul', 'r&b', 'bossa nova'] },
      'vocal': { id: 'vocal', name: 'Audiophile Vocal', keywords: ['vocal', 'audiophile', 'hi-end', 'giọng ca', 'singer'] }
    },
    moods: {
      'relax': { id: 'relax', name: 'Thư giãn & Êm dịu', description: 'Giai điệu nhẹ nhàng, sâu lắng để xả stress' },
      'energy': { id: 'energy', name: 'Tràn đầy Năng lượng', description: 'Tiết tấu sôi động, bùng nổ nhịp điệu' },
      'focus': { id: 'focus', name: 'Tập trung Làm việc', description: 'Không gian tĩnh lặng, tăng sự chú ý' },
      'midnight': { id: 'midnight', name: 'Đêm muộn & Trầm tư', description: 'Không gian đêm yên ắng, chất giọng ấm áp' }
    }
  };

  function detectTrackMoodAndGenre(track) {
    if (!track) return { genres: ['Pop & Modern'], moods: ['relax'] };
    const textToMatch = `${track.genre || ''} ${track.title || ''} ${track.album || ''} ${track.artist || ''}`.toLowerCase();
    
    const matchedGenres = [];
    for (const [id, def] of Object.entries(GENRE_MOOD_DEFINITIONS.genres)) {
      if (def.keywords.some(kw => textToMatch.includes(kw))) {
        matchedGenres.push(def.name);
      }
    }
    if (matchedGenres.length === 0) {
      if (track.isDsd || (track.sampleRate && track.sampleRate > 48000)) {
        matchedGenres.push('Audiophile Vocal');
      } else {
        matchedGenres.push('Pop & Modern');
      }
    }

    const matchedMoods = [];
    const dur = Number(track.duration) || 0;
    if (dur >= 240 || matchedGenres.some(g => g.includes('Classical') || g.includes('Jazz') || g.includes('Acoustic'))) {
      matchedMoods.push('relax');
    }
    if (matchedGenres.some(g => g.includes('Electronic') || g.includes('Rock') || g.includes('Pop'))) {
      matchedMoods.push('energy');
    }
    if (matchedMoods.length === 0) {
      matchedMoods.push('relax');
    }

    return {
      genres: matchedGenres,
      moods: matchedMoods
    };
  }

  function groupTracksByGenreMood(tracks) {
    if (!Array.isArray(tracks)) return [];
    const groupMap = new Map();

    for (const def of Object.values(GENRE_MOOD_DEFINITIONS.genres)) {
      groupMap.set(def.name, {
        key: `genre:${def.id}`,
        name: def.name,
        type: 'genre',
        tracks: [],
        cover: ''
      });
    }

    for (const [id, def] of Object.entries(GENRE_MOOD_DEFINITIONS.moods)) {
      groupMap.set(def.name, {
        key: `mood:${id}`,
        name: def.name,
        type: 'mood',
        tracks: [],
        cover: ''
      });
    }

    for (const track of tracks) {
      if (!track) continue;
      const detected = detectTrackMoodAndGenre(track);
      for (const gName of detected.genres) {
        const group = groupMap.get(gName);
        if (group) {
          group.tracks.push(track);
          if (!group.cover && track.cover) group.cover = track.cover;
        }
      }
      for (const mId of detected.moods) {
        const moodDef = GENRE_MOOD_DEFINITIONS.moods[mId];
        if (moodDef) {
          const group = groupMap.get(moodDef.name);
          if (group) {
            group.tracks.push(track);
            if (!group.cover && track.cover) group.cover = track.cover;
          }
        }
      }
    }

    return [...groupMap.values()].filter(g => g.tracks.length > 0);
  }

  // ── Subsonic / OpenSubsonic REST API & Self-Hosted Helpers ──

  function buildSubsonicUrl(endpoint, action, params = {}, authConfig = {}) {
    if (!endpoint) return '';
    let base = String(endpoint).trim();
    if (!/^https?:\/\//i.test(base)) {
      base = 'http://' + base;
    }
    base = base.replace(/\/+$/, '');

    let act = String(action || '').trim().replace(/^\/+/, '');
    let fullPath = '';
    if (base.endsWith('/rest')) {
      fullPath = base + '/' + (act.startsWith('rest/') ? act.slice(5) : act);
    } else if (act.startsWith('rest/')) {
      fullPath = base + '/' + act;
    } else {
      fullPath = base + '/rest/' + act;
    }

    const url = new URL(fullPath);
    url.pathname = url.pathname.replace(/\/+/g, '/');

    const auth = authConfig || {};
    const u = auth.u != null ? auth.u : (auth.user != null ? auth.user : auth.username);
    const p = auth.p != null ? auth.p : (auth.pass != null ? auth.pass : auth.password);
    const t = auth.t != null ? auth.t : auth.token;
    const s = auth.s != null ? auth.s : auth.salt;
    const v = auth.v || auth.version || '1.16.1';
    const c = auth.c || auth.client || 'nocturne';
    const f = auth.f || auth.format || 'json';

    if (u != null && u !== '') url.searchParams.set('u', String(u));
    if (t != null && t !== '') {
      url.searchParams.set('t', String(t));
      if (s != null && s !== '') url.searchParams.set('s', String(s));
    } else if (p != null && p !== '') {
      url.searchParams.set('p', String(p));
    }
    url.searchParams.set('v', String(v));
    url.searchParams.set('c', String(c));
    url.searchParams.set('f', String(f));

    if (params && typeof params === 'object') {
      for (const [key, val] of Object.entries(params)) {
        if (val != null) {
          url.searchParams.set(key, String(val));
        }
      }
    }

    return url.toString();
  }

  function parseSubsonicSong(entry, serverUrl, authConfig = {}) {
    if (!entry || typeof entry !== 'object') return null;
    const songId = entry.id != null ? String(entry.id) : '';
    const coverId = entry.coverArt != null ? String(entry.coverArt) : songId;

    const src = serverUrl && songId ? buildSubsonicUrl(serverUrl, 'stream.view', { id: songId }, authConfig) : '';
    const cover = serverUrl && coverId ? buildSubsonicUrl(serverUrl, 'getCoverArt.view', { id: coverId }, authConfig) : '';

    return {
      id: 'subsonic-' + songId,
      title: entry.title != null ? String(entry.title) : 'Unknown Title',
      artist: entry.artist != null ? String(entry.artist) : UNKNOWN_ARTIST,
      album: entry.album != null ? String(entry.album) : UNKNOWN_ALBUM,
      duration: Number(entry.duration) || 0,
      format: entry.suffix ? String(entry.suffix).toUpperCase() : 'FLAC',
      bitDepth: Number(entry.bitDepth) || 16,
      sampleRate: Number(entry.samplingRate || entry.sampleRate) || 44100,
      src,
      url: src,
      cover,
      year: entry.year != null ? Number(entry.year) : undefined,
      genre: entry.genre != null ? String(entry.genre) : '',
      source: 'Subsonic',
      trackNumber: entry.track != null ? Number(entry.track) : undefined,
      discNumber: entry.discNumber != null ? Number(entry.discNumber) : undefined,
      raw: entry
    };
  }

  function extractDecade(year) {
    if (year === null || year === undefined || year === '') return null;
    let y = NaN;
    if (typeof year === 'number') {
      y = year;
    } else if (typeof year === 'string') {
      const match = year.match(/\b(\d{4})\b/);
      if (match) {
        y = parseInt(match[1], 10);
      } else {
        y = parseInt(year.trim(), 10);
      }
    }
    if (!Number.isFinite(y) || y <= 0 || y < 1000 || y > 9999) {
      return null;
    }
    const decade = Math.floor(y / 10) * 10;
    return `${decade}s`;
  }

  function filterTracksByDecade(tracks, decade) {
    if (!Array.isArray(tracks)) return [];
    if (!decade || typeof decade !== 'string' || decade.trim() === '' || decade.trim().toLowerCase() === 'all') {
      return tracks.slice();
    }
    const target = decade.trim().toLowerCase();
    return tracks.filter(t => {
      if (!t || typeof t !== 'object') return false;
      if (t.decade && String(t.decade).trim().toLowerCase() === target) {
        return true;
      }
      const trackYear = t.year != null ? t.year : t.date;
      if (trackYear != null) {
        const dec = extractDecade(trackYear);
        if (dec && dec.toLowerCase() === target) {
          return true;
        }
      }
      return false;
    });
  }

  function isScrobbleEligible(playedSeconds, totalDuration) {
    const played = Number(playedSeconds);
    const total = Number(totalDuration);
    if (!Number.isFinite(played) || !Number.isFinite(total)) return false;
    if (total < 30) return false;
    if (played <= 0) return false;
    const threshold = Math.min(240, total * 0.5);
    return played >= threshold;
  }

  function buildListenBrainzPayload(track, listenType = 'single_listen', listenedAt) {
    const t = track || {};
    const type = listenType === 'playing_now' ? 'playing_now' : 'single_listen';

    const trackMetadata = {
      artist_name: t.artist != null ? String(t.artist) : UNKNOWN_ARTIST,
      track_name: t.title != null ? String(t.title) : 'Unknown Title',
      release_name: t.album != null ? String(t.album) : UNKNOWN_ALBUM,
      additional_info: {
        submission_client: 'Nocturne',
        submission_client_version: '1.0.0',
        media_player: 'Nocturne'
      }
    };

    if (Number.isFinite(Number(t.duration)) && Number(t.duration) > 0) {
      trackMetadata.additional_info.duration_ms = Math.round(Number(t.duration) * 1000);
    }
    if (t.trackNumber != null || t.track != null) {
      trackMetadata.additional_info.tracknumber = Number(t.trackNumber || t.track);
    }
    if (t.source) {
      trackMetadata.additional_info.music_service = String(t.source);
    }

    const listenItem = {
      track_metadata: trackMetadata
    };

    if (type !== 'playing_now') {
      let timestamp = listenedAt;
      if (timestamp instanceof Date) {
        timestamp = Math.floor(timestamp.getTime() / 1000);
      } else if (typeof timestamp === 'number' && Number.isFinite(timestamp)) {
        timestamp = timestamp > 1e11 ? Math.floor(timestamp / 1000) : Math.floor(timestamp);
      } else {
        timestamp = Math.floor(Date.now() / 1000);
      }
      listenItem.listened_at = timestamp;
    }

    return {
      listen_type: type,
      payload: [listenItem]
    };
  }

  // ── Jellyfin REST API & Self-Hosted Helpers (Finamp, Feishin, Tauon, Symfonium) ──

  function buildJellyfinUrl(endpoint, path = '', params = {}, apiKey = '') {
    if (!endpoint) return '';
    let base = String(endpoint).trim();
    if (!base) return '';
    if (!/^https?:\/\//i.test(base)) {
      base = 'http://' + base;
    }
    base = base.replace(/\/+$/, '');

    let cleanPath = String(path || '').trim();
    if (cleanPath && !cleanPath.startsWith('/')) {
      cleanPath = '/' + cleanPath;
    }

    try {
      const url = new URL(base + cleanPath);
      url.pathname = url.pathname.replace(/\/+/g, '/');

      if (params && typeof params === 'object') {
        for (const [key, val] of Object.entries(params)) {
          if (val !== undefined && val !== null) {
            url.searchParams.set(key, String(val));
          }
        }
      }

      const effectiveApiKey = (apiKey != null && apiKey !== '')
        ? String(apiKey)
        : (params && (params.api_key || params.apiKey || params.token || ''));
      if (effectiveApiKey) {
        url.searchParams.set('api_key', String(effectiveApiKey));
      }

      return url.toString();
    } catch (_e) {
      return '';
    }
  }

  function parseJellyfinItem(item, endpoint, apiKey) {
    if (!item || typeof item !== 'object') return null;

    const itemId = item.Id != null ? item.Id : (item.id != null ? item.id : '');
    const albumId = item.AlbumId != null ? item.AlbumId : (item.albumId != null ? item.albumId : itemId);

    const artistsList = Array.isArray(item.Artists) ? item.Artists : (Array.isArray(item.artists) ? item.artists : null);
    const artistsStr = artistsList && artistsList.length > 0 ? artistsList.join(', ') : null;
    const albumArtistFallback = item.AlbumArtist || item.albumArtist || (artistsList && artistsList[0]) || 'Unknown Artist';
    const artist = artistsStr || albumArtistFallback;
    const albumArtist = item.AlbumArtist || item.albumArtist || (artistsList && artistsList[0]) || 'Unknown Artist';

    const album = item.Album != null ? String(item.Album) : (item.album != null ? String(item.album) : '');
    const ticks = item.RunTimeTicks != null ? item.RunTimeTicks : item.runTimeTicks;
    const duration = ticks ? Math.round(Number(ticks) / 10000000) : 0;
    const container = item.Container || item.container || 'FLAC';

    const streams = item.MediaStreams || item.mediaStreams;
    const stream = Array.isArray(streams) ? streams[0] : null;
    const rawBitDepth = stream ? (stream.BitDepth != null ? stream.BitDepth : stream.bitDepth) : null;
    const bitDepth = Number(rawBitDepth) || 16;
    const rawSampleRate = stream ? (stream.SampleRate != null ? stream.SampleRate : stream.sampleRate) : null;
    const sampleRate = Number(rawSampleRate) || 44100;

    const src = endpoint && itemId ? buildJellyfinUrl(endpoint, '/Audio/' + itemId + '/stream', { static: true }, apiKey) : '';
    const cover = endpoint && (albumId || itemId) ? buildJellyfinUrl(endpoint, '/Items/' + (albumId || itemId) + '/Images/Primary', { maxWidth: 500, quality: 90 }, apiKey) : '';

    const year = item.ProductionYear != null ? Number(item.ProductionYear) : (item.productionYear != null ? Number(item.productionYear) : undefined);
    const genres = item.Genres || item.genres;
    const genre = (Array.isArray(genres) && genres[0]) ? String(genres[0]) : '';

    return {
      id: 'jellyfin-' + itemId,
      title: item.Name != null ? String(item.Name) : (item.name != null ? String(item.name) : 'Unknown Title'),
      artist,
      albumArtist,
      album,
      duration,
      format: String(container).toUpperCase(),
      bitDepth,
      sampleRate,
      src,
      url: src,
      cover,
      year,
      genre,
      source: 'Jellyfin',
      trackNumber: item.IndexNumber != null ? Number(item.IndexNumber) : (item.indexNumber != null ? Number(item.indexNumber) : undefined),
      discNumber: item.ParentIndexNumber != null ? Number(item.ParentIndexNumber) : (item.parentIndexNumber != null ? Number(item.parentIndexNumber) : undefined),
      raw: item
    };
  }

  function groupTracksByAlbumArtist(tracks) {
    if (!Array.isArray(tracks)) return [];
    const map = new Map();
    for (const track of tracks) {
      if (!track || typeof track !== 'object') continue;
      const albumArtist = (track.albumArtist && String(track.albumArtist).trim())
        || (track.artist && String(track.artist).trim())
        || 'Unknown Artist';
      if (!map.has(albumArtist)) {
        map.set(albumArtist, []);
      }
      map.get(albumArtist).push(track);
    }

    const list = [];
    for (const [artist, groupTracks] of map.entries()) {
      const group = {
        albumArtist: artist,
        artist: artist,
        label: artist,
        tracks: groupTracks
      };
      list.push(group);
      Object.defineProperty(list, artist, {
        value: groupTracks,
        enumerable: false,
        writable: true,
        configurable: true
      });
    }

    Object.defineProperty(list, 'get', {
      value: function (artist) {
        return list[artist];
      },
      enumerable: false,
      writable: true,
      configurable: true
    });

    Object.defineProperty(list, 'has', {
      value: function (artist) {
        return Boolean(list[artist]);
      },
      enumerable: false,
      writable: true,
      configurable: true
    });

    return list;
  }

  function calculatePlaybackRate(rate) {
    if (rate === null || rate === undefined || rate === '') {
      return 1.0;
    }
    let r = Number(rate);
    if (!Number.isFinite(r)) {
      return 1.0;
    }
    if (r < 0.5) r = 0.5;
    if (r > 2.0) r = 2.0;
    return Math.round(r * 100) / 100;
  }

  // ── Black Candy Self-Hosted Music Server & Smart Queue Helpers ──

  function buildBlackCandyAuthHeader(token) {
    const cleanToken = token != null ? String(token).trim() : '';
    return {
      'Authorization': `Token token=${cleanToken}`,
      'Accept': 'application/json'
    };
  }

  function buildBlackCandyUrl(endpoint, path = '', params = {}) {
    if (!endpoint) return '';
    let base = String(endpoint).trim();
    if (!base) return '';
    if (!/^https?:\/\//i.test(base)) {
      base = 'http://' + base;
    }
    base = base.replace(/\/+$/, '');

    let cleanPath = String(path || '').trim();
    if (cleanPath && !cleanPath.startsWith('/')) {
      cleanPath = '/' + cleanPath;
    }

    try {
      const url = new URL(base + cleanPath);
      url.pathname = url.pathname.replace(/\/+/g, '/');

      if (params && typeof params === 'object') {
        for (const [key, val] of Object.entries(params)) {
          if (val !== undefined && val !== null) {
            url.searchParams.set(key, String(val));
          }
        }
      }

      return url.toString();
    } catch (_e) {
      return '';
    }
  }

  function parseBlackCandySong(rawSong, endpoint, options = { transcode: false }) {
    if (!rawSong || typeof rawSong !== 'object') return null;

    const isTranscode = Boolean(options && options.transcode);
    const streamPath = isTranscode ? '/transcoded_stream/new' : '/stream/new';
    const songId = rawSong.id != null ? rawSong.id : '';

    const src = (endpoint && songId !== '')
      ? buildBlackCandyUrl(endpoint, streamPath, { song_id: songId })
      : '';

    const format = String(
      options && options.transcode ? (rawSong.format || 'mp3') : (rawSong.format || 'FLAC')
    ).toUpperCase();

    const imgUrls = rawSong.album_image_urls;
    const cover = imgUrls ? (imgUrls.large || imgUrls.medium || imgUrls.small) : null;

    return {
      id: `blackcandy-${songId}`,
      title: rawSong.name != null ? String(rawSong.name) : 'Unknown Title',
      artist: rawSong.artist_name || 'Unknown Artist',
      album: rawSong.album_name || 'Unknown Album',
      duration: Number(rawSong.duration) || 0,
      format,
      src,
      url: src,
      cover,
      isFavorited: Boolean(rawSong.is_favorited),
      lyricsUrl: rawSong.lyrics_url,
      source: 'Black Candy',
      raw: rawSong
    };
  }

  function parseLrcWithOffsetAndTags(lrcText) {
    if (typeof lrcText !== 'string') return [];

    const offsetMatch = lrcText.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
    const offsetMs = offsetMatch ? Number(offsetMatch[1]) : 0;
    const offsetSec = offsetMs / 1000;

    const entries = [];
    const lines = lrcText.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      const timestampRegex = /\[(\d{1,3}):(\d{2})(?:[.:](\d+))?\]/g;
      const timeMatches = [...line.matchAll(timestampRegex)];
      if (!timeMatches.length) {
        continue;
      }

      const cleanLyric = line
        .replace(/\[\d{1,3}:\d{2}(?:[.:]\d+)?\]/g, '')
        .replace(/\[[a-zA-Z_]+:[^\]]*\]/g, '')
        .replace(/<\d{1,3}:\d{2}(?:[.:]\d+)?>/g, '')
        .replace(/<[^>]+>/g, '')
        .trim();

      if (!cleanLyric) continue;

      let firstTimeMs = null;
      for (const match of timeMatches) {
        const minutes = Number(match[1]);
        const seconds = Number(match[2]);
        if (seconds >= 60) continue;
        const fractionSec = match[3] ? Number('0.' + match[3]) : 0;
        const rawSec = minutes * 60 + seconds + fractionSec + offsetSec;
        const totalSec = Math.max(0, Math.round(rawSec * 1000) / 1000);
        const timeMs = Math.max(0, totalSec * 1000);
        if (firstTimeMs === null) firstTimeMs = timeMs;

        const entry = { time: totalSec, text: cleanLyric };
        const words = parseKaraokeWords(line, timeMs, offsetMs, (timeMs - firstTimeMs) / 1000, false);
        Object.defineProperty(entry, 'words', {
          value: words,
          enumerable: false,
          writable: true,
          configurable: true
        });
        entries.push(entry);
      }
    }

    return entries.sort((a, b) => a.time - b.time);
  }

  function smartQueuePlayNext(queue, currentIndex, song) {
    if (!song) return Array.isArray(queue) ? queue.slice() : [];
    const list = Array.isArray(queue) ? (Object.isFrozen(queue) ? queue.slice() : queue) : [];

    const songId = (song && typeof song === 'object' && song.id != null) ? song.id : song;
    const existingIndex = list.findIndex(item => {
      if (item === song) return true;
      if (item && typeof item === 'object' && item.id != null) {
        return item.id === songId;
      }
      return item === song;
    });

    let targetIndex = Math.max(0, (Number.isInteger(currentIndex) ? currentIndex : 0) + 1);

    if (existingIndex !== -1) {
      const [removed] = list.splice(existingIndex, 1);
      if (existingIndex < targetIndex) {
        targetIndex = Math.max(0, targetIndex - 1);
      }
      if (targetIndex > list.length) targetIndex = list.length;
      list.splice(targetIndex, 0, removed);
    } else {
      if (targetIndex > list.length) targetIndex = list.length;
      list.splice(targetIndex, 0, song);
    }

    return list;
  }

  function smartQueueAppend(queue, song) {
    if (!song) return Array.isArray(queue) ? queue.slice() : [];
    const list = Array.isArray(queue) ? (Object.isFrozen(queue) ? queue.slice() : queue) : [];

    const songId = (song && typeof song === 'object' && song.id != null) ? song.id : song;
    const exists = list.some(item => {
      if (item === song) return true;
      if (item && typeof item === 'object' && item.id != null) {
        return item.id === songId;
      }
      return item === song;
    });

    if (!exists) {
      list.push(song);
    }

    return list;
  }

  function smartQueueReorder(queue, fromIndex, toIndex) {
    if (!Array.isArray(queue)) return [];
    const list = Object.isFrozen(queue) ? queue.slice() : queue;
    if (list.length <= 1) return list;

    const from = Number(fromIndex);
    const to = Number(toIndex);
    if (!Number.isInteger(from) || !Number.isInteger(to)) return list;
    if (from < 0 || from >= list.length) return list;

    const clampedTo = Math.max(0, Math.min(list.length - 1, to));
    if (from === clampedTo) return list;

    const [item] = list.splice(from, 1);
    list.splice(clampedTo, 0, item);
    return list;
  }

  function reorderQueueByIds(queueTrackIds, draggedId, targetId, dropPosition = 'before') {
    if (!Array.isArray(queueTrackIds)) return [];
    const list = queueTrackIds.map(String);
    const fromIdx = list.indexOf(String(draggedId));
    const toIdx = list.indexOf(String(targetId));
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return list;

    const [item] = list.splice(fromIdx, 1);
    let newTargetIdx = list.indexOf(String(targetId));
    if (dropPosition === 'after') {
      newTargetIdx += 1;
    }
    list.splice(newTargetIdx, 0, item);
    return list;
  }

  // ── Pha D — PWA Architecture: Persistent Playback Session & Position Restoration ──
  function stableFavoriteKey(track) {
    if (!track || typeof track !== 'object') return '';
    if (track.remoteId) return `${track.source || 'cloud'}:${String(track.remoteId)}`;
    if (track.isCue) {
      if (track.cueDedupKey) return `cue:${String(track.cueDedupKey)}`;
      const basePath = normalize(track.relativePath || track.webkitRelativePath || track.path || track.name).normalize('NFKC').toLocaleLowerCase('vi');
      const startSec = Number.isFinite(Number(track.cueStart)) ? Math.round(Number(track.cueStart) * 100) / 100 : 0;
      if (basePath) return `cue:${basePath}@${startSec}`;
    }
    const hk = historyTrackKey(track);
    if (hk) return hk;
    return track.id != null ? String(track.id) : '';
  }

  function isTrackInFavorites(track, favorites) {
    if (!track || typeof track !== 'object') return false;
    if (track.isFavorite) return true;
    if (!favorites || typeof favorites.has !== 'function') return false;
    if (track.id != null && (favorites.has(track.id) || favorites.has(String(track.id)))) return true;
    if (track.source && (track.remoteId || track.id != null)) {
      const legacyKey = `${track.source}:${track.remoteId || track.id}`;
      if (favorites.has(legacyKey)) return true;
    }
    if (track.source && track.targetRemoteId && favorites.has(`${track.source}:${String(track.targetRemoteId)}`)) return true;
    if (track.source && track.remoteShortcutId && favorites.has(`${track.source}:${String(track.remoteShortcutId)}`)) return true;
    const stableKey = stableFavoriteKey(track);
    if (stableKey && favorites.has(stableKey)) return true;
    if (!track.isCue) {
      const hk = historyTrackKey(track);
      if (hk && favorites.has(hk)) return true;
    }
    return false;
  }

  function normalizePathForMatching(rawPath) {
    return String(rawPath || '').replace(/\\/g, '/').trim().normalize('NFKC').toLowerCase();
  }

  function extractBaseNameForMatching(rawNameOrPath) {
    const clean = normalizePathForMatching(rawNameOrPath);
    if (!clean) return '';
    const slash = clean.lastIndexOf('/');
    const leaf = slash >= 0 ? clean.slice(slash + 1) : clean;
    return leaf.replace(/\.[^/.]+$/, '').trim();
  }

  function buildStableTrackRef(track) {
    if (!track || typeof track !== 'object') return null;
    const ref = {
      id: track.id != null ? String(track.id) : '',
      source: track.source ? String(track.source) : ''
    };
    if (track.remoteId) ref.remoteId = String(track.remoteId);
    if (track.remoteDriveId) ref.remoteDriveId = String(track.remoteDriveId);
    if (track.targetRemoteId) ref.targetRemoteId = String(track.targetRemoteId);
    if (track.remoteShortcutId) ref.remoteShortcutId = String(track.remoteShortcutId);
    if (track.path) ref.path = String(track.path);
    if (track.uri) ref.uri = String(track.uri);
    const rel = track.relativePath || track.webkitRelativePath || '';
    if (rel) ref.relativePath = String(rel);
    if (track.name) ref.name = String(track.name);
    if (Number(track.size) > 0) ref.size = Number(track.size);
    if (track.isCue) {
      ref.isCue = true;
      if (Number.isFinite(Number(track.cueStart))) ref.cueStart = Math.round(Number(track.cueStart) * 100) / 100;
      if (track.cueDedupKey) ref.cueDedupKey = String(track.cueDedupKey);
      if (track.cueFile) ref.cueFile = String(track.cueFile);
      if (track.parentFile) ref.parentFile = String(track.parentFile);
      if (track.cueFilePath) ref.cueFilePath = String(track.cueFilePath);
    }
    const meta = trackMetadata(track);
    if (meta.title && meta.title !== 'Bài hát không tên') ref.title = meta.title;
    if (meta.artist && meta.artist !== UNKNOWN_ARTIST) ref.artist = meta.artist;
    if (meta.album && meta.album !== UNKNOWN_ALBUM) ref.album = meta.album;
    const hk = historyTrackKey(track);
    if (hk) ref.historyKey = hk;
    return ref;
  }

  function matchTrackByStableRef(ref, tracks = []) {
    if (!ref || typeof ref !== 'object' || !Array.isArray(tracks) || tracks.length === 0) return null;
    const refId = ref.id != null ? String(ref.id) : '';
    if (refId) {
      const exact = tracks.find(t => t && String(t.id) === refId);
      if (exact) return exact;
    }

    const refSource = ref.source ? String(ref.source) : '';
    const refIsCue = Boolean(ref.isCue);
    const refCueStart = Number.isFinite(Number(ref.cueStart)) ? Number(ref.cueStart) : null;
    const cueCompatible = function (t) {
      if (refIsCue) {
        if (!t.isCue) return false;
        if (refCueStart !== null && Number.isFinite(Number(t.cueStart))) {
          return Math.abs(Number(t.cueStart) - refCueStart) <= 0.5;
        }
        return true;
      }
      return !t.isCue;
    };
    const pool = tracks.filter(t => {
      if (!t || typeof t !== 'object') return false;
      if (refSource && t.source && String(t.source) !== refSource) return false;
      return cueCompatible(t);
    });
    if (pool.length === 0) return null;

    const matchRemoteIdPool = function (candidateId) {
      const cid = candidateId ? String(candidateId) : '';
      if (!cid) return null;
      const directMatches = pool.filter(t => String(t.remoteId || '') === cid);
      if (directMatches.length === 1) return directMatches[0];
      if (directMatches.length > 1 && ref.remoteDriveId) {
        const driveMatch = directMatches.find(t => String(t.remoteDriveId || '') === String(ref.remoteDriveId));
        if (driveMatch) return driveMatch;
      }
      if (directMatches.length > 0) return directMatches[0];
      const aliasMatches = pool.filter(t => String(t.targetRemoteId || '') === cid || String(t.remoteShortcutId || '') === cid);
      if (aliasMatches.length === 1) return aliasMatches[0];
      if (aliasMatches.length > 1 && ref.remoteDriveId) {
        const driveAlias = aliasMatches.find(t => String(t.remoteDriveId || '') === String(ref.remoteDriveId));
        if (driveAlias) return driveAlias;
      }
      if (aliasMatches.length > 0) return aliasMatches[0];
      return null;
    };
    if (ref.remoteId) {
      const m = matchRemoteIdPool(ref.remoteId);
      if (m) return m;
    }
    if (ref.targetRemoteId) {
      const m = matchRemoteIdPool(ref.targetRemoteId);
      if (m) return m;
    }
    if (ref.remoteShortcutId) {
      const m = matchRemoteIdPool(ref.remoteShortcutId);
      if (m) return m;
    }
    if (refIsCue && ref.cueDedupKey) {
      const cueKeyMatch = pool.find(t => t.cueDedupKey && String(t.cueDedupKey) === String(ref.cueDedupKey));
      if (cueKeyMatch) return cueKeyMatch;
    }
    if (refIsCue && (ref.cueFile || ref.parentFile || ref.cueFilePath)) {
      const cueFileMatch = pool.find(t => {
        const sameCue = ref.cueFile && t.cueFile && String(t.cueFile) === String(ref.cueFile);
        const sameParent = ref.parentFile && t.parentFile && String(t.parentFile) === String(ref.parentFile);
        const sameCuePath = ref.cueFilePath && t.cueFilePath && normalizePathForMatching(t.cueFilePath) === normalizePathForMatching(ref.cueFilePath);
        if ((sameCue && sameParent) || sameCuePath) {
          if (refCueStart !== null && Number.isFinite(Number(t.cueStart))) {
            return Math.abs(Number(t.cueStart) - refCueStart) <= 0.5;
          }
          return true;
        }
        return false;
      });
      if (cueFileMatch) return cueFileMatch;
    }

    const refPathNorm = normalizePathForMatching(ref.path);
    const refRelNorm = normalizePathForMatching(ref.relativePath);
    if (refPathNorm) {
      const pathMatch = pool.find(t => normalizePathForMatching(t.path) === refPathNorm);
      if (pathMatch) return pathMatch;
    }
    if (ref.uri) {
      const uriMatch = pool.find(t => t.uri && String(t.uri) === String(ref.uri));
      if (uriMatch) return uriMatch;
    }
    if (refRelNorm) {
      const relMatch = pool.find(t => normalizePathForMatching(t.relativePath || t.webkitRelativePath) === refRelNorm);
      if (relMatch) return relMatch;
    }

    const refSize = Number(ref.size) || 0;
    const refBase = extractBaseNameForMatching(ref.name || ref.path || ref.relativePath);
    if (ref.historyKey) {
      const hkMatches = pool.filter(t => historyTrackKey(t) === ref.historyKey);
      if (hkMatches.length === 1) return hkMatches[0];
    }
    if (refSize > 0 && refBase) {
      const fileMatches = pool.filter(t => Number(t.size) === refSize && extractBaseNameForMatching(t.name || t.path || t.relativePath) === refBase);
      if (fileMatches.length === 1) return fileMatches[0];
    }

    const refTitleKey = ref.title ? metadataKey(ref.title) : '';
    const refArtistKey = ref.artist ? metadataKey(ref.artist) : '';
    const refAlbumKey = ref.album ? metadataKey(ref.album) : '';
    if (refTitleKey) {
      const metaMatches = pool.filter(t => {
        const m = normalizedTrackMetadata(t);
        if (m.title !== refTitleKey) return false;
        if (refArtistKey && m.artist !== refArtistKey) return false;
        if (refAlbumKey && m.album !== refAlbumKey) return false;
        return true;
      });
      if (metaMatches.length === 1) return metaMatches[0];
    }
    return null;
  }

  function savePlaybackSession(trackId, currentTime, queueTrackIds = [], extra = {}) {
    if (!trackId && trackId !== 0) return null;
    const session = {
      trackId: String(trackId),
      currentTime: Math.max(0, Math.round((Number(currentTime) || 0) * 100) / 100),
      queueTrackIds: Array.isArray(queueTrackIds) ? queueTrackIds.map(String) : [],
      updatedAt: Number(extra.updatedAt) || Date.now(),
      wasPlaying: Boolean(extra.wasPlaying)
    };
    if (extra.volume !== undefined && Number.isFinite(Number(extra.volume))) {
      session.volume = Math.max(0, Math.min(1, Number(extra.volume)));
    }
    if (extra.track && typeof extra.track === 'object') {
      const ref = buildStableTrackRef(extra.track);
      if (ref) session.trackRef = ref;
    }
    if (Array.isArray(extra.queueTracks) && extra.queueTracks.length > 0) {
      const refs = [];
      const limit = Math.min(extra.queueTracks.length, 200);
      for (let i = 0; i < limit; i++) {
        const qRef = buildStableTrackRef(extra.queueTracks[i]);
        if (qRef) refs.push(qRef);
      }
      if (refs.length > 0) session.queueTrackRefs = refs;
    }
    return JSON.stringify(session);
  }

  function restorePlaybackSession(rawSession, tracks = []) {
    if (!rawSession) return { isValid: false, track: null, trackId: null, currentTime: 0, queueTrackIds: [] };
    let data = rawSession;
    if (typeof rawSession === 'string') {
      try {
        data = JSON.parse(rawSession);
      } catch (_) {
        return { isValid: false, track: null, trackId: null, currentTime: 0, queueTrackIds: [] };
      }
    }
    if (!data || typeof data !== 'object') {
      return { isValid: false, track: null, trackId: null, currentTime: 0, queueTrackIds: [] };
    }
    const trackId = data.trackId != null ? String(data.trackId) : null;
    if (!trackId) {
      return { isValid: false, track: null, trackId: null, currentTime: 0, queueTrackIds: [] };
    }

    const trackList = Array.isArray(tracks) ? tracks : [];
    let foundTrack = trackList.find(t => t && String(t.id) === trackId) || null;
    if (!foundTrack && data.trackRef && typeof data.trackRef === 'object') {
      foundTrack = matchTrackByStableRef(data.trackRef, trackList);
    }
    if (!foundTrack) {
      return { isValid: false, track: null, trackId, currentTime: 0, queueTrackIds: [] };
    }

    const resolvedTrackId = String(foundTrack.id);
    const cueStart = (foundTrack.isCue && Number.isFinite(Number(foundTrack.cueStart)) && Number(foundTrack.cueStart) > 0)
      ? Number(foundTrack.cueStart)
      : 0;
    let pos = Math.max(0, Number(data.currentTime) || 0);
    if (cueStart > 0) {
      if (pos < cueStart) {
        pos = cueStart;
      } else if (foundTrack.duration && Number.isFinite(foundTrack.duration) && foundTrack.duration > 2) {
        const cueEnd = cueStart + foundTrack.duration;
        if (pos >= cueEnd - 2) {
          pos = cueStart;
        } else {
          pos = Math.min(pos, cueEnd);
        }
      }
    } else if (foundTrack.duration && Number.isFinite(foundTrack.duration) && foundTrack.duration > 2) {
      if (pos >= foundTrack.duration - 2) {
        pos = 0;
      } else {
        pos = Math.min(pos, foundTrack.duration);
      }
    }

    const idToRef = new Map();
    if (Array.isArray(data.queueTrackRefs)) {
      for (let i = 0; i < data.queueTrackRefs.length; i++) {
        const qRef = data.queueTrackRefs[i];
        if (qRef && qRef.id) idToRef.set(String(qRef.id), qRef);
      }
    }
    const validQueueIds = [];
    const seenQueueIds = new Set([resolvedTrackId]);
    const rawQueueIds = Array.isArray(data.queueTrackIds) ? data.queueTrackIds.map(String) : [];
    for (let i = 0; i < rawQueueIds.length; i++) {
      const qId = rawQueueIds[i];
      let matched = trackList.find(t => t && String(t.id) === qId) || null;
      if (!matched && idToRef.has(qId)) {
        matched = matchTrackByStableRef(idToRef.get(qId), trackList);
      }
      if (matched) {
        const liveId = String(matched.id);
        if (!seenQueueIds.has(liveId)) {
          seenQueueIds.add(liveId);
          validQueueIds.push(liveId);
        }
      }
    }
    if (rawQueueIds.length === 0 && Array.isArray(data.queueTrackRefs)) {
      for (let i = 0; i < data.queueTrackRefs.length; i++) {
        const matched = matchTrackByStableRef(data.queueTrackRefs[i], trackList);
        if (matched) {
          const liveId = String(matched.id);
          if (!seenQueueIds.has(liveId)) {
            seenQueueIds.add(liveId);
            validQueueIds.push(liveId);
          }
        }
      }
    }

    return {
      isValid: true,
      track: foundTrack,
      trackId: resolvedTrackId,
      remapped: resolvedTrackId !== trackId,
      currentTime: pos,
      queueTrackIds: validQueueIds,
      updatedAt: Number(data.updatedAt) || 0,
      wasPlaying: Boolean(data.wasPlaying),
      volume: data.volume !== undefined ? Number(data.volume) : undefined
    };
  }

  function formatResumePrompt(track, positionSeconds) {
    if (!track || typeof track !== 'object') return '';
    const title = track.title || 'bài hát';
    const cueStart = (track.isCue && Number.isFinite(Number(track.cueStart)) && Number(track.cueStart) > 0)
      ? Number(track.cueStart)
      : 0;
    const rawPos = Number(positionSeconds) || 0;
    const displayPos = (cueStart > 0 && rawPos >= cueStart) ? (rawPos - cueStart) : rawPos;
    const totalSecs = Math.max(0, Math.floor(displayPos));
    const m = Math.floor(totalSecs / 60);
    const s = totalSecs % 60;
    const sStr = s < 10 ? '0' + s : String(s);
    const timeStr = `${m}:${sStr}`;
    if (totalSecs > 0) {
      return `Tiếp tục nghe "${title}" tại ${timeStr}?`;
    }
    return `Tiếp tục phát "${title}"?`;
  }

  // ── Pha A — DSP Audio Engine: Peak Limiter & Anti-Clipping Profiles ──
  const LIMITER_PROFILES = {
    transparent: {
      id: 'transparent',
      name: 'Brickwall (Trong suốt)',
      threshold: -0.5,
      knee: 0,
      ratio: 20,
      attack: 0.001,
      release: 0.05,
      badge: 'BRICKWALL',
      description: 'Bảo vệ dải động -0.5 dBFS, phản hồi tức thì 1ms chống clipping tuyệt đối'
    },
    soft: {
      id: 'soft',
      name: 'Soft-Knee (Ấm áp)',
      threshold: -3.0,
      knee: 6,
      ratio: 12,
      attack: 0.003,
      release: 0.1,
      badge: 'SOFT-KNEE',
      description: 'Nén dốc thoai thoải -3 dBFS, chất âm mượt mà tương tự ampli đèn'
    },
    off: {
      id: 'off',
      name: 'Bỏ qua (Bypass)',
      threshold: 0,
      knee: 0,
      ratio: 1,
      attack: 0.01,
      release: 0.1,
      badge: 'BYPASS',
      description: 'Tuyến tính 100%, không can thiệp dải động (dành cho Zone Bit-Perfect)'
    }
  };

  function getLimiterProfile(mode) {
    if (!mode || typeof mode !== 'string') return LIMITER_PROFILES.transparent;
    return LIMITER_PROFILES[mode.toLowerCase()] || LIMITER_PROFILES.transparent;
  }

  function applyLimiterParams(node, mode, currentTime = 0) {
    if (!node || typeof node !== 'object') return false;
    const profile = getLimiterProfile(mode);
    const time = Math.max(0, Number(currentTime) || 0);

    const setParam = (param, val) => {
      if (!param) return;
      if (typeof param.setTargetAtTime === 'function') {
        try {
          param.setTargetAtTime(val, time, 0.015);
          return;
        } catch (_) {}
      }
      param.value = val;
    };

    setParam(node.threshold, profile.threshold);
    setParam(node.knee, profile.knee);
    setParam(node.ratio, profile.ratio);
    setParam(node.attack, profile.attack);
    setParam(node.release, profile.release);
    return true;
  }

  function formatLimiterSummary(mode) {
    const profile = getLimiterProfile(mode);
    if (profile.id === 'off') return 'Bỏ qua (Bypass)';
    return `${profile.name} (${profile.threshold} dBFS)`;
  }

  // ── Pha B — UI/UX: Audiophile FFT Spectrum Visualizer & Peak Hold Decay ──
  const VISUALIZER_THEMES = {
    cyber: {
      id: 'cyber',
      name: 'Neon Cyber',
      stops: [
        { offset: 0, color: '#38bdf8' },
        { offset: 0.5, color: '#818cf8' },
        { offset: 1, color: '#c084fc' }
      ],
      peakColor: '#f43f5e'
    },
    sunset: {
      id: 'sunset',
      name: 'Sunset Glow',
      stops: [
        { offset: 0, color: '#fbbf24' },
        { offset: 0.5, color: '#fb7185' },
        { offset: 1, color: '#e11d48' }
      ],
      peakColor: '#fde047'
    },
    aurora: {
      id: 'aurora',
      name: 'Aurora Borealis',
      stops: [
        { offset: 0, color: '#34d399' },
        { offset: 0.5, color: '#22d3ee' },
        { offset: 1, color: '#818cf8' }
      ],
      peakColor: '#a7f3d0'
    },
    monochrome: {
      id: 'monochrome',
      name: 'Classic Audiophile',
      stops: [
        { offset: 0, color: '#7c3aed' },
        { offset: 0.5, color: '#a78bfa' },
        { offset: 1, color: '#c4b5fd' }
      ],
      peakColor: '#ddd6fe'
    },
    emerald: {
      id: 'emerald',
      name: 'McIntosh Vintage Green',
      stops: [
        { offset: 0, color: '#059669' },
        { offset: 0.5, color: '#10b981' },
        { offset: 1, color: '#34d399' }
      ],
      peakColor: '#6ee7b7'
    },
    amber: {
      id: 'amber',
      name: 'Vacuum Tube Warmth',
      stops: [
        { offset: 0, color: '#d97706' },
        { offset: 0.5, color: '#f59e0b' },
        { offset: 1, color: '#fbbf24' }
      ],
      peakColor: '#fef08a'
    },
    ocean: {
      id: 'ocean',
      name: 'Pacific Hi-Res Blue',
      stops: [
        { offset: 0, color: '#0284c7' },
        { offset: 0.5, color: '#0ea5e9' },
        { offset: 1, color: '#38bdf8' }
      ],
      peakColor: '#bae6fd'
    },
    crimson: {
      id: 'crimson',
      name: 'Crimson Velvet Night',
      stops: [
        { offset: 0, color: '#991b1b' },
        { offset: 0.5, color: '#ef4444' },
        { offset: 1, color: '#fb7185' }
      ],
      peakColor: '#fecdd3'
    },
    amethyst: {
      id: 'amethyst',
      name: 'Deep Amethyst Glow',
      stops: [
        { offset: 0, color: '#581c87' },
        { offset: 0.5, color: '#8b5cf6' },
        { offset: 1, color: '#c084fc' }
      ],
      peakColor: '#f5d0fe'
    },
    neon_hologram: {
      id: 'neon_hologram',
      name: 'Neon Hologram Cyber',
      stops: [
        { offset: 0, color: '#06b6d4' },
        { offset: 0.5, color: '#ec4899' },
        { offset: 1, color: '#a855f7' }
      ],
      peakColor: '#67e8f9'
    },
    golden_ember: {
      id: 'golden_ember',
      name: 'Golden Tube Ember',
      stops: [
        { offset: 0, color: '#b45309' },
        { offset: 0.5, color: '#f59e0b' },
        { offset: 1, color: '#fef08a' }
      ],
      peakColor: '#ffffff'
    },
    emerald_matrix: {
      id: 'emerald_matrix',
      name: 'Emerald Matrix Hi-Tech',
      stops: [
        { offset: 0, color: '#064e3b' },
        { offset: 0.5, color: '#10b981' },
        { offset: 1, color: '#6ee7b7' }
      ],
      peakColor: '#a7f3d0'
    },
    solar_flare: {
      id: 'solar_flare',
      name: 'Solar Flare Warmth',
      stops: [
        { offset: 0, color: '#7c2d12' },
        { offset: 0.5, color: '#ea580c' },
        { offset: 1, color: '#fbbf24' }
      ],
      peakColor: '#fef08a'
    },
    aurora_borealis: {
      id: 'aurora_borealis',
      name: 'Aurora Borealis Arctic Light',
      stops: [
        { offset: 0, color: '#064e3b' },
        { offset: 0.5, color: '#0284c7' },
        { offset: 1, color: '#a855f7' }
      ],
      peakColor: '#f0abfc'
    },
    monochrome_studio: {
      id: 'monochrome_studio',
      name: 'Monochrome Studio Reference',
      stops: [
        { offset: 0, color: '#18181b' },
        { offset: 0.5, color: '#71717a' },
        { offset: 1, color: '#e4e4e7' }
      ],
      peakColor: '#ffffff'
    }
  };

  function hexToRgba(hex, alpha = 1) {
    if (typeof hex !== 'string') return `rgba(255, 255, 255, ${alpha})`;
    let clean = hex.replace('#', '');
    if (clean.length === 3) {
      clean = clean.split('').map(c => c + c).join('');
    }
    if (clean.length === 6) {
      const r = parseInt(clean.substring(0, 2), 16) || 0;
      const g = parseInt(clean.substring(2, 4), 16) || 0;
      const b = parseInt(clean.substring(4, 6), 16) || 0;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return `rgba(255, 255, 255, ${alpha})`;
  }

  function calculateVisualizerStrobe(energyOrData, prevStrobe = {}, options = {}) {
    let bass = 0;
    let isBeat = false;

    if (energyOrData && typeof energyOrData.bass === 'number') {
      bass = energyOrData.bass;
      isBeat = Boolean(energyOrData.isBeatPulse);
    } else if (Array.isArray(energyOrData) || (energyOrData && typeof energyOrData.length === 'number')) {
      const total = energyOrData.length;
      if (total > 0) {
        let sum = 0;
        const count = Math.min(total, 16);
        for (let i = 0; i < count; i++) {
          sum += (Number(energyOrData[i]) || 0) / 255;
        }
        bass = count > 0 ? (sum / count) : 0;
        isBeat = bass > 0.65;
      }
    }

    const threshold = Number(options.threshold) || 0.62;
    const decayRate = Number(options.decayRate) || 0.88;
    const prevIntensity = Number(prevStrobe && prevStrobe.intensity) || 0;

    let intensity = prevIntensity * decayRate;
    let isTriggered = false;

    if (bass >= threshold || isBeat) {
      const boost = Math.min(1.0, 0.4 + (bass - threshold) * 1.5);
      intensity = Math.min(1.0, intensity + boost);
      isTriggered = true;
    }

    if (intensity < 0.02) intensity = 0;

    const pulseScale = 1.0 + Math.min(0.08, intensity * 0.08);
    const flashOpacity = Math.min(0.3, intensity * 0.25);
    const flashColor = options.color || 'rgba(255, 255, 255, 0.2)';

    return {
      isStrobeTriggered: isTriggered || intensity > 0.35,
      intensity: Number(intensity.toFixed(3)),
      pulseScale: Number(pulseScale.toFixed(3)),
      flashOpacity: Number(flashOpacity.toFixed(3)),
      flashColor,
      bassEnergy: Number(bass.toFixed(3))
    };
  }

  function renderVisualizerBackdropGlow(context, options = {}) {
    if (!context || !options) return false;
    const width = Number(options.width) || 0;
    const height = Number(options.height) || 0;
    if (width <= 0 || height <= 0) return false;

    const strobe = options.strobe;
    const intensity = Number(strobe && strobe.intensity) || 0;
    if (intensity < 0.03) return false;

    const theme = getVisualizerTheme(options.theme);
    const color = (theme && theme.peakColor) || '#c084fc';

    try {
      if (typeof context.save === 'function') context.save();
      const centerX = width / 2;
      const centerY = height * 0.85;
      const radius = Math.max(width, height) * 0.75;

      const glowGrad = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
      const alpha = Math.min(0.28, intensity * 0.25);
      glowGrad.addColorStop(0, hexToRgba(color, alpha));
      glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      context.fillStyle = glowGrad;
      context.fillRect(0, 0, width, height);
      if (typeof context.restore === 'function') context.restore();
      return true;
    } catch (_) {
      return false;
    }
  }

  function formatVisualizerThemeSummary(themeId) {
    const theme = getVisualizerTheme(themeId);
    const stopsCount = Array.isArray(theme.stops) ? theme.stops.length : 0;
    return `${theme.name} · ${stopsCount} bậc màu · Đỉnh ${theme.peakColor}`;
  }

  function getVisualizerTheme(themeId) {
    if (!themeId || typeof themeId !== 'string') return VISUALIZER_THEMES.cyber;
    return VISUALIZER_THEMES[themeId.toLowerCase()] || VISUALIZER_THEMES.cyber;
  }

  function cycleVisualizerTheme(currentId, options = {}) {
    const keys = options.all
      ? Object.keys(VISUALIZER_THEMES)
      : ['cyber', 'sunset', 'aurora', 'monochrome'];
    const curIndex = keys.indexOf(String(currentId || '').toLowerCase());
    const nextIndex = (curIndex + 1) % keys.length;
    return keys[nextIndex];
  }

  function updateVisualizerPeaks(currentValues, previousPeaks, options = {}) {
    if (!Array.isArray(currentValues)) return [];
    const decayRate = Number(options.decayRate) || 0.025;
    const holdFrames = Number(options.holdFrames) || 6;
    const result = new Array(currentValues.length);

    for (let i = 0; i < currentValues.length; i++) {
      const val = Math.max(0, Math.min(1, Number(currentValues[i]) || 0));
      const prev = (Array.isArray(previousPeaks) && previousPeaks[i] && typeof previousPeaks[i] === 'object')
        ? previousPeaks[i]
        : { val: 0, hold: 0 };

      let peakVal = prev.val;
      let hold = prev.hold;

      if (val >= peakVal) {
        peakVal = val;
        hold = holdFrames;
      } else if (hold > 0) {
        hold--;
      } else {
        peakVal = Math.max(0, peakVal - decayRate);
      }

      result[i] = { val: peakVal, hold };
    }
    return result;
  }

  function calculateLogarithmicFrequencyBins(data, barsCount = 32, options = {}) {
    if (!data || data.length === 0) return new Float32Array(barsCount);
    const count = Math.max(4, Math.min(128, Number(barsCount) || 32));
    const result = new Float32Array(count);
    const dataLen = data.length;
    const minFreqIdx = Math.max(1, Math.floor(Number(options && options.minBin) || 1));
    const maxFreqIdx = Math.min(dataLen, Math.floor(Number(options && options.maxBin) || dataLen));

    for (let i = 0; i < count; i++) {
      const logStart = minFreqIdx * Math.pow(maxFreqIdx / minFreqIdx, i / count);
      const logEnd = minFreqIdx * Math.pow(maxFreqIdx / minFreqIdx, (i + 1) / count);

      const startIdx = Math.min(dataLen - 1, Math.floor(logStart));
      const endIdx = Math.min(dataLen - 1, Math.max(startIdx, Math.floor(logEnd)));

      let sum = 0;
      let binCount = 0;
      for (let j = startIdx; j <= endIdx; j++) {
        sum += (data[j] || 0) / 255;
        binCount++;
      }
      const avg = binCount > 0 ? (sum / binCount) : 0;
      const tilt = 1.0 + (i / count) * 0.25;
      result[i] = Math.max(0, Math.min(1, avg * tilt));
    }
    return result;
  }

  function calculateBallisticSpectrumDynamics(prevBins, newBins, options = {}) {
    if (!newBins || newBins.length === 0) return prevBins || new Float32Array(0);
    const len = newBins.length;
    const smoothed = new Float32Array(len);
    const attack = Math.max(0.1, Math.min(0.99, Number(options && options.attackRate) || 0.72));
    const decay = Math.max(0.1, Math.min(0.99, Number(options && options.decayRate) || 0.86));

    for (let i = 0; i < len; i++) {
      const prev = (prevBins && prevBins[i]) ? prevBins[i] : 0;
      const target = newBins[i] || 0;
      if (target >= prev) {
        smoothed[i] = prev + attack * (target - prev);
      } else {
        smoothed[i] = prev * decay;
      }
      if (smoothed[i] < 0.005) smoothed[i] = 0;
    }
    return smoothed;
  }

  function calculateBeatStrobeChromaticAura(strobeData, options = {}) {
    if (!strobeData || typeof strobeData !== 'object') {
      return {
        concentricRipples: [],
        chromaticOffsetDeg: 0,
        rimGlowAlpha: 0,
        isAuraActive: false,
        dominantEnergy: 0
      };
    }

    const bass = Number(strobeData.bassIntensity) || 0;
    const vocal = Number(strobeData.vocalIntensity) || 0;
    const treble = Number(strobeData.trebleIntensity) || 0;
    const sensitivity = Math.max(0.5, Math.min(2.5, Number(options && options.sensitivity) || 1.0));

    const effectiveBass = Math.min(1.0, bass * sensitivity);
    const isAuraActive = effectiveBass > 0.05 || vocal > 0.08 || !!strobeData.isStrobeTriggered;

    const concentricRipples = [];
    if (effectiveBass > 0.1) {
      concentricRipples.push({
        radiusMultiplier: 1.0 + effectiveBass * 0.15,
        alpha: Number(Math.min(0.4, effectiveBass * 0.35).toFixed(3)),
        colorHex: (options && options.primaryColor) || '#c084fc'
      });
      if (effectiveBass > 0.35) {
        concentricRipples.push({
          radiusMultiplier: 1.25 + effectiveBass * 0.25,
          alpha: Number(Math.min(0.25, effectiveBass * 0.22).toFixed(3)),
          colorHex: '#38bdf8'
        });
      }
    }

    const timeSec = Number(options && options.timeSeconds) || (Date.now() / 1000);
    const chromaticOffsetDeg = Math.round((timeSec * 45 + treble * 90) % 360);
    const rimGlowAlpha = Number(Math.min(0.5, (effectiveBass * 0.3 + vocal * 0.2)).toFixed(3));

    return {
      concentricRipples,
      chromaticOffsetDeg,
      rimGlowAlpha,
      isAuraActive,
      dominantEnergy: Math.max(effectiveBass, vocal, treble)
    };
  }

  function renderVisualizerSpectrum(context, options = {}) {
    if (!context || !options) return false;
    const width = Number(options.width) || 0;
    const height = Number(options.height) || 0;
    if (width <= 0 || height <= 0) return false;

    const bars = Math.max(4, Number(options.bars) || 32);
    const gap = Math.max(0, Number(options.gap) || 2);
    const data = options.data;
    const peaks = options.peaks || [];
    const theme = getVisualizerTheme(options.theme);
    const isMirror = options.mode === 'mirror';

    const barWidth = Math.max(1, (width - gap * (bars - 1)) / bars);

    let grad;
    try {
      grad = context.createLinearGradient(0, isMirror ? 0 : height, 0, isMirror ? height : 0);
      for (const stop of theme.stops) {
        grad.addColorStop(stop.offset, stop.color);
      }
    } catch (_) {
      grad = '#a78bfa';
    }

    context.fillStyle = grad;

    let computedBins = null;
    if (options.logarithmic && data && data.length > 0) {
      computedBins = calculateLogarithmicFrequencyBins(data, bars, options);
    }
    if (computedBins && options.ballistics && options.prevBins) {
      computedBins = calculateBallisticSpectrumDynamics(options.prevBins, computedBins, options);
    }

    for (let i = 0; i < bars; i++) {
      let normVal = 0;
      if (computedBins) {
        normVal = computedBins[i] || 0;
      } else if (data && data.length > 0) {
        const dataIndex = Math.min(data.length - 1, Math.floor(i * data.length / bars));
        normVal = Math.max(0, Math.min(1, (data[dataIndex] || 0) / 255));
      }

      const barHeight = Math.max(2, normVal * (isMirror ? height * 0.9 : height));
      const x = i * (barWidth + gap);
      const y = isMirror ? (height - barHeight) / 2 : (height - barHeight);

      if (typeof context.roundRect === 'function' && typeof context.fill === 'function') {
        if (typeof context.beginPath === 'function') context.beginPath();
        context.roundRect(x, y, barWidth, barHeight, 1.5);
        context.fill();
      } else if (typeof context.fillRect === 'function') {
        context.fillRect(x, y, barWidth, barHeight);
      }

      if (peaks && peaks[i] && Number.isFinite(peaks[i].val) && peaks[i].val > 0.05) {
        const peakHeight = peaks[i].val * (isMirror ? height * 0.9 : height);
        const peakY = isMirror ? (height - peakHeight) / 2 : (height - peakHeight);
        context.fillStyle = theme.peakColor;
        context.fillRect(x, Math.max(0, peakY - 1.5), barWidth, 1.5);
        context.fillStyle = grad;
      }
    }
    return options.returnBins ? (computedBins || true) : true;
  }

  function highlightSearchMatch(text, query, options = {}) {
    const str = String(text || '');
    if (!str) return '';
    const q = String(query || '').trim();
    const escape = options.escape !== false;
    const escapeFn = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    if (!q) return escape ? escapeFn(str) : str;

    const markClass = options.className || 'bg-violet-500/25 text-violet-200 font-medium rounded px-0.5';
    const tag = options.tag || 'mark';

    const chars = [...str];
    const unaccented = chars.map(ch => ch.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').replace(/đ/gi, 'd').toLowerCase()).join('');
    const queryUnaccented = q.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').replace(/đ/gi, 'd').toLowerCase();

    const tokens = [queryUnaccented];
    const words = queryUnaccented.split(/\s+/).filter(w => w.length >= 2);
    for (const w of words) {
      if (!tokens.includes(w)) tokens.push(w);
    }

    const intervals = [];
    for (const token of tokens) {
      let pos = 0;
      while (pos < unaccented.length) {
        const idx = unaccented.indexOf(token, pos);
        if (idx === -1) break;
        intervals.push([idx, idx + token.length]);
        pos = idx + Math.max(1, token.length);
      }
    }

    if (intervals.length === 0) {
      return escape ? escapeFn(str) : str;
    }

    intervals.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [intervals[0]];
    for (let i = 1; i < intervals.length; i++) {
      const prev = merged[merged.length - 1];
      const curr = intervals[i];
      if (curr[0] <= prev[1]) {
        prev[1] = Math.max(prev[1], curr[1]);
      } else {
        merged.push(curr);
      }
    }

    let result = '';
    let lastIndex = 0;
    for (const [start, end] of merged) {
      if (start > lastIndex) {
        const plain = str.slice(lastIndex, start);
        result += escape ? escapeFn(plain) : plain;
      }
      const matched = str.slice(start, end);
      const escapedMatched = escape ? escapeFn(matched) : matched;
      result += `<${tag} class="${markClass}">${escapedMatched}</${tag}>`;
      lastIndex = end;
    }
    if (lastIndex < str.length) {
      const remaining = str.slice(lastIndex);
      result += escape ? escapeFn(remaining) : remaining;
    }
    return result;
  }

  const SEARCH_HISTORY_KEY = 'nocturne-search-history';
  function getSearchHistory(storage = null, key = SEARCH_HISTORY_KEY) {
    try {
      const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!s) return [];
      const raw = s.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(item => typeof item === 'string' && item.trim().length > 0) : [];
    } catch (_) {
      return [];
    }
  }

  function addSearchHistory(query, storage = null, key = SEARCH_HISTORY_KEY, max = 8) {
    const q = String(query || '').trim();
    if (!q || q.length < 2) return getSearchHistory(storage, key);
    try {
      const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!s) return [q];
      const history = getSearchHistory(s, key);
      const filtered = history.filter(item => item.toLowerCase() !== q.toLowerCase());
      const next = [q, ...filtered].slice(0, Math.max(1, max));
      s.setItem(key, JSON.stringify(next));
      return next;
    } catch (_) {
      return [q];
    }
  }

  function clearSearchHistory(storage = null, key = SEARCH_HISTORY_KEY) {
    try {
      const s = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (s) s.removeItem(key);
      return true;
    } catch (_) {
      return false;
    }
  }

  function formatStorageBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '0 B';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatIndexedDbAuditStatus(snapshot = {}) {
    const rawState = String(snapshot.connectionState || 'unknown').toLowerCase();
    const stateLabels = {
      open: 'Đang kết nối',
      connecting: 'Đang kết nối',
      blocked: 'Đang chờ tab khác',
      closed: 'Đã đóng',
      error: 'Lỗi kết nối',
      unknown: 'Chưa xác định'
    };
    const connectionLabel = stateLabels[rawState] || stateLabels.unknown;
    const version = Math.max(0, Number(snapshot.version) || 0);
    const recoveryCount = Math.max(0, Math.floor(Number(snapshot.reconnectCount) || 0));
    const sliceCount = Math.max(0, Math.floor(Number(snapshot.sliceCount) || 0));
    const sliceBytes = Math.max(0, Number(snapshot.sliceBytes) || 0);
    const catalogCount = Math.max(0, Math.floor(Number(snapshot.catalogCount) || 0));
    return {
      connectionLabel,
      versionLabel: version > 0 ? `v${version}` : '—',
      recoveryLabel: `${recoveryCount} lần`,
      bufferLabel: `${sliceCount} lát · ${formatStorageBytes(sliceBytes)}`,
      catalogLabel: `${catalogCount} mục`,
      summary: `IndexedDB ${connectionLabel} · ${version > 0 ? `v${version}` : 'chưa có phiên bản'} · tự phục hồi ${recoveryCount} lần · đệm ${sliceCount} lát (${formatStorageBytes(sliceBytes)})`
    };
  }

  async function getStorageEstimate(storageManager) {
    const sm = storageManager || (typeof navigator !== 'undefined' && navigator && navigator.storage ? navigator.storage : null);
    if (!sm || typeof sm.estimate !== 'function') {
      return {
        usage: 0,
        quota: 0,
        percent: 0,
        formattedUsage: '0 B',
        formattedQuota: 'Không xác định',
        isLowSpace: false,
        supported: false
      };
    }
    try {
      const estimate = await sm.estimate();
      const usage = Number(estimate.usage) || 0;
      const quota = Number(estimate.quota) || 0;
      const percent = quota > 0 ? Math.round((usage / quota) * 1000) / 10 : 0;
      return {
        usage,
        quota,
        percent,
        formattedUsage: formatStorageBytes(usage),
        formattedQuota: formatStorageBytes(quota),
        isLowSpace: quota > 0 && (quota - usage < 100 * 1024 * 1024 || percent >= 90),
        supported: true
      };
    } catch (_) {
      return {
        usage: 0,
        quota: 0,
        percent: 0,
        formattedUsage: '0 B',
        formattedQuota: 'Không xác định',
        isLowSpace: false,
        supported: false
      };
    }
  }

  function auditOfflineStorage(tracks) {
    if (!Array.isArray(tracks)) {
      return { totalTracks: 0, offlineTracks: 0, offlinePercent: 0, localCount: 0, cachedCloudCount: 0, sliceCount: 0 };
    }
    let offlineCount = 0;
    let localCount = 0;
    let cachedCloudCount = 0;
    let sliceCount = 0;

    for (const track of tracks) {
      if (!track) continue;
      if (canPlayOffline(track)) {
        offlineCount++;
        if (track.source === 'local' || !track.source) {
          localCount++;
        } else if (track.file || track.blob) {
          cachedCloudCount++;
        } else if (track.firstSliceCached || track.hasCachedSlice) {
          sliceCount++;
        } else {
          localCount++;
        }
      }
    }
    const percent = tracks.length > 0 ? Math.round((offlineCount / tracks.length) * 1000) / 10 : 0;
    return {
      totalTracks: tracks.length,
      offlineTracks: offlineCount,
      offlinePercent: percent,
      localCount,
      cachedCloudCount,
      sliceCount
    };
  }

  // ── Pha D — PWA Architecture: Intelligent Offline Autoplay & Resilient Playback Protection ──
  function getOfflineTrackList(tracks) {
    if (!Array.isArray(tracks)) return [];
    return tracks.filter(t => canPlayOffline(t));
  }

  function shouldPreloadTrack(track, options = {}) {
    if (!track) return false;
    const isOffline = !!options.isOffline;
    if (isOffline && !canPlayOffline(track)) return false;
    return true;
  }

  function getNextPlayableTrack(tracks, currentIndex, direction = 1, options = {}) {
    if (!Array.isArray(tracks) || tracks.length === 0) {
      return { track: null, index: -1, wasFiltered: false };
    }

    const isOffline = !!options.isOffline;
    const shuffle = !!options.shuffle;
    const repeat = Number.isInteger(options.repeat) ? options.repeat : 0;
    const dir = direction >= 0 ? 1 : -1;

    // Case 1: Repeat One
    if (repeat === 2 && currentIndex >= 0 && currentIndex < tracks.length) {
      const cur = tracks[currentIndex];
      if (!isOffline || canPlayOffline(cur)) {
        return { track: cur, index: currentIndex, wasFiltered: false };
      }
    }

    // Case 2: Offline Mode Filtering
    if (isOffline) {
      const offlineIndices = [];
      for (let i = 0; i < tracks.length; i++) {
        if (canPlayOffline(tracks[i])) {
          offlineIndices.push(i);
        }
      }

      if (offlineIndices.length === 0) {
        return { track: null, index: -1, wasFiltered: true };
      }

      // Offline Shuffle
      if (shuffle) {
        const available = offlineIndices.filter(idx => idx !== currentIndex);
        if (available.length === 0) {
          return { track: tracks[offlineIndices[0]], index: offlineIndices[0], wasFiltered: true };
        }
        const pickedIdx = available[Math.floor(Math.random() * available.length)];
        return { track: tracks[pickedIdx], index: pickedIdx, wasFiltered: true };
      }

      // Offline Sequential
      let currentOfflinePos = offlineIndices.indexOf(currentIndex);
      if (currentOfflinePos === -1) {
        if (dir > 0) {
          const nextIdx = offlineIndices.find(idx => idx > currentIndex);
          const chosen = nextIdx !== undefined ? nextIdx : (repeat === 1 ? offlineIndices[0] : -1);
          return chosen >= 0
            ? { track: tracks[chosen], index: chosen, wasFiltered: true }
            : { track: null, index: -1, wasFiltered: true };
        } else {
          const prevIndices = offlineIndices.filter(idx => idx < currentIndex);
          const chosen = prevIndices.length > 0 ? prevIndices[prevIndices.length - 1] : (repeat === 1 ? offlineIndices[offlineIndices.length - 1] : -1);
          return chosen >= 0
            ? { track: tracks[chosen], index: chosen, wasFiltered: true }
            : { track: null, index: -1, wasFiltered: true };
        }
      }

      let nextOfflinePos = currentOfflinePos + dir;
      if (nextOfflinePos >= offlineIndices.length) {
        if (repeat === 1) nextOfflinePos = 0;
        else return { track: null, index: -1, wasFiltered: true };
      } else if (nextOfflinePos < 0) {
        if (repeat === 1) nextOfflinePos = offlineIndices.length - 1;
        else return { track: null, index: -1, wasFiltered: true };
      }

      const targetIdx = offlineIndices[nextOfflinePos];
      return { track: tracks[targetIdx], index: targetIdx, wasFiltered: true };
    }

    // Case 3: Online Normal Mode
    if (shuffle) {
      const available = tracks.map((_, i) => i).filter(i => i !== currentIndex);
      if (available.length === 0) {
        return { track: tracks[currentIndex] || null, index: currentIndex, wasFiltered: false };
      }
      const pickedIdx = available[Math.floor(Math.random() * available.length)];
      return { track: tracks[pickedIdx], index: pickedIdx, wasFiltered: false };
    }

    let nextIdx = currentIndex + dir;
    if (nextIdx >= tracks.length) {
      if (repeat === 1) nextIdx = 0;
      else return { track: null, index: -1, wasFiltered: false };
    } else if (nextIdx < 0) {
      if (repeat === 1) nextIdx = tracks.length - 1;
      else return { track: null, index: -1, wasFiltered: false };
    }

    return { track: tracks[nextIdx], index: nextIdx, wasFiltered: false };
  }

  // ── Pha D — Memory Leak Prevention & Multi-Tier Storage Quota Manager ──

  const STORAGE_TIERS = {
    TIER_1_CRITICAL: {
      id: 'tier1_critical',
      name: 'Thiết yếu & Trạng thái (Critical State)',
      description: 'Lịch sử phát, hàng đợi, yêu thích, cấu hình EQ/DSP',
      evictionPolicy: 'never'
    },
    TIER_2_MEDIA_CACHE: {
      id: 'tier2_media',
      name: 'Đệm Âm Thanh Lát Đầu (Audio Slices)',
      description: 'Lát FLAC/DSD 1MB trong IndexedDB để phát tức thì',
      evictionPolicy: 'lru'
    },
    TIER_3_ENRICHMENT: {
      id: 'tier3_enrichment',
      name: 'Siêu Dữ Liệu & Bìa (Metadata & Lyrics)',
      description: 'Lời bài hát LRCLIB, ảnh bìa album base64',
      evictionPolicy: 'volatile'
    }
  };

  function categorizeStorageItem(key, metadata = {}) {
    const k = String(key || '').toLowerCase();
    const store = String(metadata.store || '').toLowerCase();

    if (store === 'history' || k.startsWith('session:') || k.includes('history') || k.includes('settings') || k.includes('favorite')) {
      return 'tier1_critical';
    }
    if (store === 'slices' || k.startsWith('slice:') || k.includes('first_slice') || k.includes('dsd_slice') || metadata.isSlice) {
      return 'tier2_media';
    }
    if (store === 'cloud-catalog' || k.startsWith('cover:') || k.startsWith('lyrics:') || k.includes('lrc') || metadata.isCover || metadata.isLyrics) {
      return 'tier3_enrichment';
    }
    return 'tier3_enrichment';
  }

  function calculateStorageTierMetrics(items = []) {
    const safeItems = Array.isArray(items) ? items : [];
    const tierSummaries = {
      tier1_critical: { id: 'tier1_critical', name: STORAGE_TIERS.TIER_1_CRITICAL.name, count: 0, bytes: 0 },
      tier2_media: { id: 'tier2_media', name: STORAGE_TIERS.TIER_2_MEDIA_CACHE.name, count: 0, bytes: 0 },
      tier3_enrichment: { id: 'tier3_enrichment', name: STORAGE_TIERS.TIER_3_ENRICHMENT.name, count: 0, bytes: 0 }
    };

    let totalBytes = 0;
    let totalCount = 0;

    for (const item of safeItems) {
      if (!item) continue;
      const tier = item.tier || categorizeStorageItem(item.key, item);
      const target = tierSummaries[tier] || tierSummaries.tier3_enrichment;
      const size = Math.max(0, Number(item.size) || (typeof item.data === 'string' ? item.data.length : 0));
      target.count += 1;
      target.bytes += size;
      totalBytes += size;
      totalCount += 1;
    }

    for (const key of Object.keys(tierSummaries)) {
      tierSummaries[key].formattedBytes = formatStorageBytes(tierSummaries[key].bytes);
    }

    const healthScore = Math.max(20, Math.min(100, Math.round(100 - (totalBytes / (100 * 1024 * 1024)) * 50)));

    return {
      tiers: tierSummaries,
      totalBytes,
      totalCount,
      formattedTotalBytes: formatStorageBytes(totalBytes),
      healthScore
    };
  }

  function auditMemoryLeaks(trackedUrls, activeReferences = {}) {
    const urls = trackedUrls instanceof Set ? Array.from(trackedUrls) : (Array.isArray(trackedUrls) ? trackedUrls : []);
    const liveUrls = new Set();

    if (activeReferences.currentTrackUrl) liveUrls.add(activeReferences.currentTrackUrl);
    if (activeReferences.standbyTrackUrl) liveUrls.add(activeReferences.standbyTrackUrl);
    if (Array.isArray(activeReferences.queueUrls)) {
      for (const u of activeReferences.queueUrls) if (u) liveUrls.add(u);
    }
    if (Array.isArray(activeReferences.activeDeckUrls)) {
      for (const u of activeReferences.activeDeckUrls) if (u) liveUrls.add(u);
    }

    const leakedUrls = urls.filter(u => typeof u === 'string' && u.startsWith('blob:') && !liveUrls.has(u));

    return {
      totalTracked: urls.length,
      activeCount: urls.length - leakedUrls.length,
      leakedCount: leakedUrls.length,
      leakedUrls,
      hasLeaks: leakedUrls.length > 0
    };
  }

  function pruneUnreferencedObjectUrls(trackedUrlsSet, activeReferences = {}, revokeFn = (typeof URL !== 'undefined' && URL.revokeObjectURL ? URL.revokeObjectURL.bind(URL) : null)) {
    if (!trackedUrlsSet) return { revokedCount: 0, remainingCount: 0, revokedUrls: [] };
    const audit = auditMemoryLeaks(trackedUrlsSet, activeReferences);
    const revokedUrls = [];

    for (const url of audit.leakedUrls) {
      try {
        if (typeof revokeFn === 'function') revokeFn(url);
      } catch (_) {}
      if (trackedUrlsSet instanceof Set) trackedUrlsSet.delete(url);
      revokedUrls.push(url);
    }

    return {
      revokedCount: revokedUrls.length,
      remainingCount: trackedUrlsSet instanceof Set ? trackedUrlsSet.size : 0,
      revokedUrls
    };
  }

  function formatMemoryAuditSummary(auditOrPruneResult) {
    if (!auditOrPruneResult) return 'Bộ nhớ tối ưu';
    if (auditOrPruneResult.revokedCount !== undefined) {
      if (auditOrPruneResult.revokedCount === 0) return 'Bộ nhớ RAM sạch sẽ, không có ObjectURL rác.';
      return `Đã giải phóng ${auditOrPruneResult.revokedCount} Blob URL rác, còn lại ${auditOrPruneResult.remainingCount} URL đang dùng.`;
    }
    if (auditOrPruneResult.leakedCount === 0) return 'Tất cả Blob URL đều đang được tham chiếu.';
    return `Phát hiện ${auditOrPruneResult.leakedCount} Blob URL không dùng có thể giải phóng.`;
  }

  // ── Pha A — Parametric EQ Filter Coherence & Nyquist-Safe Audio Engine ──

  const STANDARD_EQ_FREQUENCIES = [
    20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160,
    200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600,
    2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000
  ];

  function sanitizeBiquadFilterParams(band, sampleRate = 44100) {
    if (!band || typeof band !== 'object') {
      return { type: 'peaking', frequency: 1000, gain: 0, q: 1 };
    }
    const supportedTypes = ['peaking', 'lowshelf', 'highshelf', 'lowpass', 'highpass', 'bandpass', 'notch', 'allpass'];
    const type = supportedTypes.includes(band.type) ? band.type : 'peaking';

    const sr = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
    const maxSafeFreq = Math.min(20000, Math.floor((sr / 2) - 50));
    const frequency = Math.max(20, Math.min(maxSafeFreq, Number(band.frequency) || 1000));
    const gain = Math.max(-24, Math.min(24, Number(band.gain) || 0));
    const q = Math.max(0.1, Math.min(18, Number(band.q) || 1));

    return { type, frequency, gain, q };
  }

  function calculateBiquadFrequencyResponse(band, frequencies = STANDARD_EQ_FREQUENCIES, sampleRate = 44100) {
    const sanitized = sanitizeBiquadFilterParams(band, sampleRate);
    const Fs = Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 44100;
    const f0 = sanitized.frequency;
    const gain = sanitized.gain;
    const Q = sanitized.q;
    const type = sanitized.type;

    const A = Math.pow(10, gain / 40);
    const w0 = (2 * Math.PI * f0) / Fs;
    const alpha = Math.sin(w0) / (2 * Q);
    const cosw0 = Math.cos(w0);

    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;

    switch (type) {
      case 'lowshelf': {
        const sqrtA2 = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) - (A - 1) * cosw0 + sqrtA2);
        b1 = 2 * A * ((A - 1) - (A + 1) * cosw0);
        b2 = A * ((A + 1) - (A - 1) * cosw0 - sqrtA2);
        a0 = (A + 1) + (A - 1) * cosw0 + sqrtA2;
        a1 = -2 * ((A - 1) + (A + 1) * cosw0);
        a2 = (A + 1) + (A - 1) * cosw0 - sqrtA2;
        break;
      }
      case 'highshelf': {
        const sqrtA2 = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) + (A - 1) * cosw0 + sqrtA2);
        b1 = -2 * A * ((A - 1) + (A + 1) * cosw0);
        b2 = A * ((A + 1) - (A - 1) * cosw0 - sqrtA2);
        a0 = (A + 1) - (A - 1) * cosw0 + sqrtA2;
        a1 = 2 * ((A - 1) - (A + 1) * cosw0);
        a2 = (A + 1) - (A - 1) * cosw0 - sqrtA2;
        break;
      }
      case 'lowpass': {
        b0 = (1 - cosw0) / 2;
        b1 = 1 - cosw0;
        b2 = (1 - cosw0) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cosw0;
        a2 = 1 - alpha;
        break;
      }
      case 'highpass': {
        b0 = (1 + cosw0) / 2;
        b1 = -(1 + cosw0);
        b2 = (1 + cosw0) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cosw0;
        a2 = 1 - alpha;
        break;
      }
      case 'peaking':
      default: {
        b0 = 1 + alpha * A;
        b1 = -2 * cosw0;
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
        a1 = -2 * cosw0;
        a2 = 1 - alpha / A;
        break;
      }
    }

    const b0_ = b0 / a0, b1_ = b1 / a0, b2_ = b2 / a0;
    const a1_ = a1 / a0, a2_ = a2 / a0;

    const freqs = Array.isArray(frequencies) && frequencies.length > 0 ? frequencies : STANDARD_EQ_FREQUENCIES;
    const response = [];

    for (const f of freqs) {
      const freqNum = Number(f) || 1000;
      const w = (2 * Math.PI * freqNum) / Fs;
      const c1 = Math.cos(w), s1 = Math.sin(w);
      const c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);

      const nr = b0_ + b1_ * c1 + b2_ * c2;
      const ni = -b1_ * s1 - b2_ * s2;
      const dr = 1 + a1_ * c1 + a2_ * c2;
      const di = -a1_ * s1 - a2_ * s2;

      const numMag2 = nr * nr + ni * ni;
      const denMag2 = dr * dr + di * di;
      const mag2 = denMag2 > 0 ? numMag2 / denMag2 : 1;
      const gainDb = mag2 > 0 ? 10 * Math.log10(mag2) : -100;

      response.push({
        frequency: freqNum,
        gainDb: Math.round(gainDb * 100) / 100
      });
    }

    return response;
  }

  function calculateCombinedEqCurve(bands = [], frequencies = STANDARD_EQ_FREQUENCIES, sampleRate = 44100) {
    const freqs = Array.isArray(frequencies) && frequencies.length > 0 ? frequencies : STANDARD_EQ_FREQUENCIES;
    const safeBands = Array.isArray(bands) ? bands.filter(b => b && (b.gain !== 0 || b.type === 'lowpass' || b.type === 'highpass')) : [];

    if (safeBands.length === 0) {
      return {
        frequencies: freqs,
        curve: freqs.map(f => ({ frequency: f, gainDb: 0 })),
        peakBoostDb: 0,
        peakCutDb: 0,
        recommendedPreampDb: 0
      };
    }

    const summedGains = new Float64Array(freqs.length);

    for (const band of safeBands) {
      const resp = calculateBiquadFrequencyResponse(band, freqs, sampleRate);
      for (let i = 0; i < freqs.length; i++) {
        summedGains[i] += resp[i].gainDb;
      }
    }

    let peakBoost = 0;
    let peakCut = 0;
    const curve = [];

    for (let i = 0; i < freqs.length; i++) {
      const g = Math.round(summedGains[i] * 100) / 100;
      curve.push({ frequency: freqs[i], gainDb: g });
      if (g > peakBoost) peakBoost = g;
      if (g < peakCut) peakCut = g;
    }

    peakBoost = Math.max(0, Math.round(peakBoost * 10) / 10);
    peakCut = Math.min(0, Math.round(peakCut * 10) / 10);
    const recommendedPreampDb = -peakBoost;

    return {
      frequencies: freqs,
      curve,
      peakBoostDb: peakBoost,
      peakCutDb: peakCut,
      recommendedPreampDb
    };
  }

  function formatEqCurveSummary(combinedCurve) {
    if (!combinedCurve || (!combinedCurve.peakBoostDb && !combinedCurve.peakCutDb)) {
      return 'Phẳng (0 dB)';
    }
    const boostStr = combinedCurve.peakBoostDb > 0 ? `+${combinedCurve.peakBoostDb.toFixed(1)} dB` : '0 dB';
    const cutStr = combinedCurve.peakCutDb < 0 ? `${combinedCurve.peakCutDb.toFixed(1)} dB` : '0 dB';
    return `Đỉnh: ${boostStr} · Trũng: ${cutStr}`;
  }

  // ── Pha B — Stereo Phase Correlation Meter & Soundstage Width Engine ──

  function calculateStereoPhaseCorrelation(leftData, rightData) {
    if (!leftData || !rightData || leftData.length === 0 || rightData.length === 0) {
      return {
        correlation: 1.0,
        phaseCategory: 'IN_PHASE',
        label: 'Đồng pha (In-Phase)',
        badgeClass: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
      };
    }

    const len = Math.min(leftData.length, rightData.length);
    const isByteLeft = leftData instanceof Uint8Array || (typeof leftData[0] === 'number' && leftData[0] >= 0 && leftData[0] <= 255 && !Array.from(leftData.slice(0, 10)).some(v => v < 0));
    const isByteRight = rightData instanceof Uint8Array || (typeof rightData[0] === 'number' && rightData[0] >= 0 && rightData[0] <= 255 && !Array.from(rightData.slice(0, 10)).some(v => v < 0));

    let sumLR = 0;
    let sumL2 = 0;
    let sumR2 = 0;

    for (let i = 0; i < len; i++) {
      const l = isByteLeft ? (leftData[i] - 128) / 128 : Number(leftData[i]) || 0;
      const r = isByteRight ? (rightData[i] - 128) / 128 : Number(rightData[i]) || 0;

      sumLR += l * r;
      sumL2 += l * l;
      sumR2 += r * r;
    }

    const denominator = Math.sqrt(sumL2 * sumR2);
    let correlation = 1.0;

    if (denominator > 1e-9) {
      correlation = sumLR / denominator;
      correlation = Math.max(-1.0, Math.min(1.0, Math.round(correlation * 100) / 100));
    } else {
      correlation = 1.0;
    }

    let phaseCategory = 'IN_PHASE';
    let label = 'Đồng pha (In-Phase)';
    let badgeClass = 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300';

    if (correlation >= 0.5) {
      phaseCategory = 'IN_PHASE';
      label = 'Đồng pha (In-Phase)';
      badgeClass = 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300';
    } else if (correlation >= 0.1) {
      phaseCategory = 'STEREO';
      label = 'Stereo mở rộng';
      badgeClass = 'border-cyan-400/30 bg-cyan-400/10 text-cyan-300';
    } else if (correlation >= -0.1) {
      phaseCategory = 'WIDE';
      label = 'Không gian rộng (Wide)';
      badgeClass = 'border-indigo-400/30 bg-indigo-400/10 text-indigo-300';
    } else {
      phaseCategory = 'PHASE_WARNING';
      label = 'Lệch pha (Anti-Phase)';
      badgeClass = 'border-rose-400/30 bg-rose-400/10 text-rose-300';
    }

    return {
      correlation,
      phaseCategory,
      label,
      badgeClass
    };
  }

  function calculateStereoSoundstageWidth(leftData, rightData) {
    if (!leftData || !rightData || leftData.length === 0 || rightData.length === 0) {
      return { widthPercent: 50, midEnergy: 0, sideEnergy: 0, label: 'Stereo chuẩn (50%)' };
    }

    const len = Math.min(leftData.length, rightData.length);
    const isByteLeft = leftData instanceof Uint8Array || (typeof leftData[0] === 'number' && leftData[0] >= 0 && leftData[0] <= 255 && !Array.from(leftData.slice(0, 10)).some(v => v < 0));
    const isByteRight = rightData instanceof Uint8Array || (typeof rightData[0] === 'number' && rightData[0] >= 0 && rightData[0] <= 255 && !Array.from(rightData.slice(0, 10)).some(v => v < 0));

    let sumMid2 = 0;
    let sumSide2 = 0;

    for (let i = 0; i < len; i++) {
      const l = isByteLeft ? (leftData[i] - 128) / 128 : Number(leftData[i]) || 0;
      const r = isByteRight ? (rightData[i] - 128) / 128 : Number(rightData[i]) || 0;

      const mid = (l + r) * 0.5;
      const side = (l - r) * 0.5;

      sumMid2 += mid * mid;
      sumSide2 += side * side;
    }

    const total = sumMid2 + sumSide2;
    const ratio = total > 1e-9 ? sumSide2 / total : 0.5;
    const widthPercent = Math.max(0, Math.min(100, Math.round(ratio * 200)));

    return {
      widthPercent,
      midEnergy: Math.round(sumMid2 * 100) / 100,
      sideEnergy: Math.round(sumSide2 * 100) / 100,
      label: widthPercent < 15 ? 'Đơn âm (Mono)' : (widthPercent > 70 ? 'Không gian 3D' : `Stereo (${widthPercent}%)`)
    };
  }

  function formatStereoCorrelationBadge(corr) {
    if (!corr) return 'Phase +1.0';
    const val = Number.isFinite(corr.correlation) ? corr.correlation : 1.0;
    const sign = val > 0 ? '+' : '';
    return `Phase ${sign}${val.toFixed(2)}`;
  }

  // Pha C — Động cơ bù trừ độ trễ lời bài hát thời gian thực (Lyrics Time Offset Calibration)
  function calculateLyricsOffsetTime(currentTime, offsetSeconds = 0) {
    const cur = Number(currentTime);
    const off = Number(offsetSeconds);
    const validCur = Number.isFinite(cur) ? cur : 0;
    const validOff = Number.isFinite(off) ? off : 0;
    return Math.max(0, validCur + validOff);
  }

  function clampLyricsOffset(offsetSeconds, min = -10, max = 10) {
    const off = Number(offsetSeconds);
    if (!Number.isFinite(off)) return 0;
    const clamped = Math.max(min, Math.min(max, off));
    return Math.round(clamped * 100) / 100;
  }

  function formatLyricsOffset(offsetSeconds) {
    const off = Number(offsetSeconds);
    if (!Number.isFinite(off) || Math.abs(off) < 0.001) return 'Chuẩn (0ms)';
    const ms = Math.round(off * 1000);
    const sign = ms > 0 ? '+' : '';
    return `${sign}${ms}ms`;
  }

  function calculateLyricsLineOpacity(lineIndex, activeIndex) {
    const l = Number(lineIndex);
    const a = Number(activeIndex);
    if (!Number.isFinite(l) || !Number.isFinite(a) || a < 0) return 0.6;
    if (l === a) return 1.0;
    const distance = Math.abs(l - a);
    if (distance === 1) return 0.65;
    if (distance === 2) return 0.45;
    return 0.25;
  }

  // Pha D — Quản Lý Bộ Đệm Âm Thanh LRU & Thích Ứng Hạn Ngạch Lưu Trữ (Adaptive Quota & LRU Audio Cache)
  function calculateAdaptiveCacheLimits(storageEstimate, isLowSpace = false) {
    const est = storageEstimate || {};
    const percent = Number(est.percent) || 0;
    const lowSpace = Boolean(isLowSpace || est.isLowSpace);

    if (lowSpace || percent >= 90) {
      return {
        maxEntries: 8,
        maxBytes: 8 * 1024 * 1024,
        mode: 'emergency_compaction',
        description: 'Chế độ tiết kiệm khẩn cấp: Đĩa sắp đầy (giới hạn 8 lát / 8 MB)'
      };
    }
    if (percent >= 75) {
      return {
        maxEntries: 14,
        maxBytes: 14 * 1024 * 1024,
        mode: 'conservative',
        description: 'Chế độ thận trọng: Dung lượng trung bình (giới hạn 14 lát / 14 MB)'
      };
    }
    return {
      maxEntries: FIRST_SLICE_CACHE_MAX_ENTRIES, // 20
      maxBytes: FIRST_SLICE_CACHE_MAX_BYTES,     // 20 MB
      mode: 'optimal',
      description: 'Chế độ tối ưu: Dung lượng dồi dào (giới hạn 20 lát / 20 MB)'
    };
  }

  function computeLruCacheEviction(entries, maxEntries = FIRST_SLICE_CACHE_MAX_ENTRIES, maxBytes = FIRST_SLICE_CACHE_MAX_BYTES, options = {}) {
    if (!Array.isArray(entries)) return { keysToEvict: [], freedBytes: 0, remainingCount: 0, remainingBytes: 0 };
    const limitCount = Number.isFinite(maxEntries) && maxEntries >= 0 ? Math.floor(maxEntries) : FIRST_SLICE_CACHE_MAX_ENTRIES;
    const limitTotal = Number.isFinite(maxBytes) && maxBytes >= 0 ? Math.floor(maxBytes) : FIRST_SLICE_CACHE_MAX_BYTES;
    const pinnedKeys = new Set(Array.isArray(options.pinnedKeys) ? options.pinnedKeys : (options.pinnedKeys ? [options.pinnedKeys] : []));

    const validEntries = entries.filter(e => e && typeof e.key === 'string' && e.key);
    if (!validEntries.length) return { keysToEvict: [], freedBytes: 0, remainingCount: 0, remainingBytes: 0 };

    const mapped = validEntries.map((e, index) => {
      const accessTime = Number.isFinite(e.lastAccessedAt) ? e.lastAccessedAt : (Number.isFinite(e.savedAt) ? e.savedAt : 0);
      const size = Number.isFinite(e.size) && e.size > 0 ? e.size : 0;
      const isPinned = pinnedKeys.has(e.key);
      return {
        key: e.key,
        size,
        accessTime,
        isPinned,
        index
      };
    });

    mapped.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? 1 : -1;
      return (a.accessTime - b.accessTime) || (a.index - b.index);
    });

    let currentTotalBytes = mapped.reduce((sum, item) => sum + item.size, 0);
    let currentCount = mapped.length;
    const keysToEvict = [];
    let freedBytes = 0;

    for (let i = 0; i < mapped.length; i++) {
      if (currentCount <= limitCount && currentTotalBytes <= limitTotal) break;
      const candidate = mapped[i];
      if (candidate.isPinned && !(options && options.allowEvictPinned)) {
        continue;
      }
      keysToEvict.push(candidate.key);
      freedBytes += candidate.size;
      currentTotalBytes -= candidate.size;
      currentCount--;
    }

    return {
      keysToEvict,
      freedBytes,
      remainingCount: currentCount,
      remainingBytes: Math.max(0, currentTotalBytes)
    };
  }

  function formatCacheTelemetry(isHit, latencyMs = 0, sizeBytes = 0) {
    const lat = Number(latencyMs) || 0;
    const bytes = Number(sizeBytes) || 0;
    if (isHit) {
      const sizeStr = bytes > 0 ? ` · ${formatStorageBytes(bytes)}` : '';
      return `Cache HIT${sizeStr} · ${lat < 1 ? '<1' : lat.toFixed(1)}ms`;
    }
    return `Cache MISS · Mạng (${lat > 0 ? lat.toFixed(1) + 'ms' : 'đang tải'})`;
  }

  function evaluateStorageHealth(storageMetrics, storageEstimate) {
    const est = storageEstimate || {};
    const percent = Number(est.percent) || 0;
    const isLowSpace = Boolean(est.isLowSpace);
    const score = storageMetrics && Number.isFinite(storageMetrics.healthScore) ? storageMetrics.healthScore : 90;

    let grade = 'A+';
    let statusLabel = 'Tối ưu';
    let badgeColor = 'text-emerald-400 border-emerald-400/30 bg-emerald-400/10';

    if (isLowSpace || percent >= 90 || score < 40) {
      grade = 'D';
      statusLabel = 'Nguy cơ đầy đĩa';
      badgeColor = 'text-rose-400 border-rose-400/30 bg-rose-400/10';
    } else if (percent >= 80 || score < 60) {
      grade = 'C';
      statusLabel = 'Cần dọn dẹp';
      badgeColor = 'text-amber-400 border-amber-400/30 bg-amber-400/10';
    } else if (percent >= 60 || score < 80) {
      grade = 'B';
      statusLabel = 'Khá';
      badgeColor = 'text-cyan-400 border-cyan-400/30 bg-cyan-400/10';
    }

    return {
      grade,
      score,
      statusLabel,
      badgeColor,
      summary: `Hạng ${grade} (${statusLabel}) · Bộ đệm dùng ${est.formattedUsage || '0 B'}`
    };
  }

  // Pha A — Động cơ Đo True Peak / Inter-Sample Peak & Bảo Vệ Headroom Chuẩn EBU R128 / ITU-R BS.1770
  function calculateInterSamplePeak(samples, oversampleFactor = 4) {
    if (!samples || !samples.length) {
      return { samplePeakDb: -96, truePeakDbtp: -96, interSampleOvershootDb: 0, isClipping: false };
    }
    const len = samples.length;
    const isByte = samples instanceof Uint8Array || (typeof samples[0] === 'number' && samples[0] >= 0 && samples[0] <= 255 && samples.some(v => v > 1.5));

    let sampleMax = 0;
    // Chuyển đổi và trích xuất mảng số thực chuẩn hóa [-1.0, 1.0]
    const pcm = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const v = isByte ? (samples[i] - 128) / 128 : Number(samples[i]) || 0;
      pcm[i] = v;
      const absV = Math.abs(v);
      if (absV > sampleMax) sampleMax = absV;
    }

    let truePeakMax = sampleMax;
    // Nội suy Hermite 4 điểm để phát hiện các đỉnh sóng giữa các mẫu số (Inter-Sample Peaks)
    for (let i = 1; i < len - 2; i++) {
      const p0 = pcm[i - 1];
      const p1 = pcm[i];
      const p2 = pcm[i + 1];
      const p3 = pcm[i + 2];

      const c0 = p1;
      const c1 = 0.5 * (p2 - p0);
      const c2 = p0 - 2.5 * p1 + 2.0 * p2 - 0.5 * p3;
      const c3 = 0.5 * (p3 - p0) + 1.5 * (p1 - p2);

      // Thử các bước nội suy 4x: t = 0.25, 0.5, 0.75
      for (let step = 1; step < oversampleFactor; step++) {
        const t = step / oversampleFactor;
        const interp = ((c3 * t + c2) * t + c1) * t + c0;
        const absInterp = Math.abs(interp);
        if (absInterp > truePeakMax) {
          truePeakMax = absInterp;
        }
      }
    }

    const samplePeakDb = sampleMax > 1e-5 ? Math.round(20 * Math.log10(sampleMax) * 100) / 100 : -96;
    const truePeakDbtp = truePeakMax > 1e-5 ? Math.round(20 * Math.log10(truePeakMax) * 100) / 100 : -96;
    const overshootDb = Math.max(0, Math.round((truePeakDbtp - samplePeakDb) * 100) / 100);

    return {
      samplePeakDb,
      truePeakDbtp,
      interSampleOvershootDb: overshootDb,
      isClipping: truePeakDbtp > 0.0
    };
  }

  function calculateTruePeakHeadroom(truePeakDbtp, targetMarginDbtp = -1.0) {
    const tp = Number(truePeakDbtp);
    const target = Number(targetMarginDbtp);
    const validTp = Number.isFinite(tp) ? tp : -96;
    const validTarget = Number.isFinite(target) ? target : -1.0;

    if (validTp <= validTarget) {
      return {
        targetMarginDbtp: validTarget,
        truePeakDbtp: validTp,
        recommendedAttenuationDb: 0,
        hasHeadroom: true
      };
    }

    const atten = Math.round((validTarget - validTp) * 100) / 100;
    return {
      targetMarginDbtp: validTarget,
      truePeakDbtp: validTp,
      recommendedAttenuationDb: atten,
      hasHeadroom: false
    };
  }

  function formatTruePeakBadge(truePeakDbtp) {
    const tp = Number(truePeakDbtp);
    if (!Number.isFinite(tp) || tp <= -90) return 'TP --';
    if (tp > 0.0) {
      return `TP +${tp.toFixed(1)} ⚠`;
    }
    const sign = tp > -0.05 && tp < 0.05 ? '' : (tp > 0 ? '+' : '');
    return `TP ${sign}${tp.toFixed(1)} dBTP`;
  }

  // Pha B — Cử Chỉ Vuốt Cảm Ứng Di Động (Mobile Touch Swipe Gestures) & Hiệu Ứng Đàn Hồi Vật Lý (Spring Physics)
  function calculateSwipeGesture(startX, startY, endX, endY, deltaMs, options = {}) {
    const sX = Number(startX) || 0;
    const sY = Number(startY) || 0;
    const eX = Number(endX) || 0;
    const eY = Number(endY) || 0;
    const dt = Math.max(1, Number(deltaMs) || 1);

    const deltaX = Math.round((eX - sX) * 10) / 10;
    const deltaY = Math.round((eY - sY) * 10) / 10;
    const distance = Math.round(Math.hypot(deltaX, deltaY) * 10) / 10;
    const velocity = Math.round((distance / dt) * 100) / 100; // px/ms

    const minDistance = Number.isFinite(options.minDistance) ? options.minDistance : 45;
    const maxCrossAxis = Number.isFinite(options.maxCrossAxis) ? options.maxCrossAxis : 85;
    const velocityThreshold = Number.isFinite(options.velocityThreshold) ? options.velocityThreshold : 0.25;

    let direction = 'none';

    // Horizontal swipe (Left / Right)
    if (Math.abs(deltaX) >= minDistance || (Math.abs(deltaX) >= minDistance * 0.65 && velocity >= velocityThreshold)) {
      if (Math.abs(deltaX) > Math.abs(deltaY) * 1.25 && Math.abs(deltaY) <= maxCrossAxis) {
        direction = deltaX < 0 ? 'swipe_left' : 'swipe_right';
      }
    }

    // Vertical swipe (Down: Dismiss / Up: Expand)
    if (direction === 'none') {
      if (Math.abs(deltaY) >= minDistance || (Math.abs(deltaY) >= minDistance * 0.65 && velocity >= velocityThreshold)) {
        if (Math.abs(deltaY) > Math.abs(deltaX) * 1.25 && Math.abs(deltaX) <= maxCrossAxis) {
          direction = deltaY > 0 ? 'swipe_down' : 'swipe_up';
        }
      }
    }

    return {
      direction,
      deltaX,
      deltaY,
      distance,
      velocity,
      isValidSwipe: direction !== 'none'
    };
  }

  function calculateSpringTransform(deltaX, deltaY, isHorizontal = true, maxDragPx = 180) {
    const dX = Number(deltaX) || 0;
    const dY = Number(deltaY) || 0;
    const maxDrag = Math.max(50, Number(maxDragPx) || 180);

    if (isHorizontal) {
      const sign = dX >= 0 ? 1 : -1;
      const raw = Math.abs(dX);
      const damped = Math.round(sign * Math.min(maxDrag, Math.pow(raw, 0.82) * 1.75) * 10) / 10;
      const rotateDeg = Math.round((damped / maxDrag) * 7.5 * 100) / 100;
      const progress = Math.min(1, Math.abs(damped) / maxDrag);
      const opacity = Math.round(Math.max(0.4, 1 - progress * 0.5) * 100) / 100;
      const scale = Math.round(Math.max(0.92, 1 - progress * 0.08) * 1000) / 1000;
      return {
        translateX: damped,
        translateY: 0,
        rotateDeg,
        scale,
        opacity,
        progress,
        cssTransform: `translate3d(${damped}px, 0, 0) scale(${scale}) rotate(${rotateDeg}deg)`
      };
    }

    // Vertical pull-down
    const dampedY = Math.round(Math.max(0, Math.min(maxDrag, Math.pow(Math.max(0, dY), 0.82) * 1.75)) * 10) / 10;
    const progress = Math.min(1, dampedY / maxDrag);
    const opacity = Math.round(Math.max(0.4, 1 - progress * 0.55) * 100) / 100;
    const scale = Math.round(Math.max(0.90, 1 - progress * 0.1) * 1000) / 1000;
    return {
      translateX: 0,
      translateY: dampedY,
      rotateDeg: 0,
      scale,
      opacity,
      progress,
      cssTransform: `translate3d(0, ${dampedY}px, 0) scale(${scale})`
    };
  }

  function formatSwipeHint(direction) {
    switch (direction) {
      case 'swipe_left':
        return 'Chuyển sang bài tiếp theo ➔';
      case 'swipe_right':
        return 'Quay lại bài trước ‹';
      case 'swipe_down':
        return 'Đóng màn hình ✕';
      case 'swipe_up':
        return 'Mở toàn màn hình ⛶';
      default:
        return '';
    }
  }

  // Pha B — Hiện Sóng Dao Động Ký Thời Gian Thực (Real-Time Oscilloscope Waveform)
  function renderVisualizerOscilloscope(context, options = {}) {
    if (!context || !options) return false;
    const width = Number(options.width) || 0;
    const height = Number(options.height) || 0;
    if (width <= 0 || height <= 0) return false;

    const data = options.data;
    if (!data || data.length === 0) return false;

    const theme = getVisualizerTheme(options.theme);
    const strokeWidth = Number.isFinite(options.strokeWidth) ? Math.max(1, options.strokeWidth) : 2;
    const glow = options.glow !== false;

    // Center reference line
    if (options.showCenterLine) {
      context.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(0, height / 2);
      context.lineTo(width, height / 2);
      context.stroke();
    }

    let grad;
    try {
      grad = context.createLinearGradient(0, 0, width, 0);
      for (const stop of theme.stops) {
        grad.addColorStop(stop.offset, stop.color);
      }
    } catch (_) {
      grad = theme.peakColor || '#a78bfa';
    }

    context.lineWidth = strokeWidth;
    context.strokeStyle = grad;
    context.lineCap = 'round';
    context.lineJoin = 'round';

    if (glow && typeof context.shadowBlur === 'number') {
      context.shadowBlur = 8;
      context.shadowColor = theme.peakColor || '#a78bfa';
    }

    context.beginPath();
    const sliceWidth = width / (data.length - 1);
    let x = 0;

    for (let i = 0; i < data.length; i++) {
      const v = (data[i] || 128) / 128.0; // 0..2, with 1.0 being center
      const y = (v * height) / 2;

      if (i === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
      x += sliceWidth;
    }

    context.stroke();

    // Reset shadow
    if (glow && typeof context.shadowBlur === 'number') {
      context.shadowBlur = 0;
    }

    return true;
  }

  // Pha B — Đo Lường Ballistics & Đồng Hồ VU Analog Kép (Dual Stereophonic Analog VU Meter)
  function calculateVuBallistics(currentLevel, previousLevel = 0, options = {}, outState = null) {
    const opts = options && typeof options === 'object' ? options : null;
    const raw = Math.max(0, Math.min(1, Number(currentLevel) || 0));
    const prev = Math.max(0, Math.min(1, Number(previousLevel) || 0));
    const attack = opts && Number.isFinite(opts.attack) ? Math.max(0.05, Math.min(1, opts.attack)) : 0.35;
    const decay = opts && Number.isFinite(opts.decay) ? Math.max(0.01, Math.min(0.5, opts.decay)) : 0.05;

    let level;
    if (raw > prev) {
      level = prev + (raw - prev) * attack;
    } else {
      level = Math.max(0, prev - decay);
    }

    const db = level > 0.001 ? Math.max(-40, 20 * Math.log10(level)) : -40;
    const isOverload = db >= -0.5;
    const norm = Math.min(1, Math.max(0, (db + 40) / 43));
    const needleAngle = -45 + norm * 90;

    const target = (outState && typeof outState === 'object')
      ? outState
      : (opts && opts.outState && typeof opts.outState === 'object' ? opts.outState : null);
    if (target) {
      target.level = Math.round(level * 1000) / 1000;
      target.db = Math.round(db * 10) / 10;
      target.needleAngle = Math.round(needleAngle * 10) / 10;
      target.isOverload = isOverload;
      return target;
    }
    return {
      level: Math.round(level * 1000) / 1000,
      db: Math.round(db * 10) / 10,
      needleAngle: Math.round(needleAngle * 10) / 10,
      isOverload
    };
  }

  function cycleVisualizerMode(currentMode) {
    const modes = ['spectrum', 'oscilloscope', 'vumeter'];
    const curIndex = modes.indexOf(String(currentMode || '').toLowerCase());
    const nextIndex = (curIndex + 1) % modes.length;
    return modes[nextIndex];
  }

  function formatVisualizerMode(mode) {
    switch (String(mode || '').toLowerCase()) {
      case 'oscilloscope':
        return 'Dao động ký thời gian thực (Oscilloscope)';
      case 'vumeter':
        return 'Đồng hồ VU Analog kép (Dual VU Meter)';
      case 'spectrum':
      default:
        return 'Phổ tần số FFT (Spectrum)';
    }
  }

  function renderVisualizerVuMeter(context, options = {}) {
    if (!context || !options) return false;
    const width = Number(options.width) || 0;
    const height = Number(options.height) || 0;
    if (width <= 0 || height <= 0) return false;

    const theme = getVisualizerTheme(options.theme);
    const leftAngle = Number.isFinite(options.leftAngle) ? options.leftAngle : -45;
    const rightAngle = Number.isFinite(options.rightAngle) ? options.rightAngle : leftAngle;
    const isOverloadLeft = !!options.isOverloadLeft;
    const isOverloadRight = !!options.isOverloadRight;

    context.clearRect(0, 0, width, height);

    const isDual = width >= 140;
    const channels = isDual ? [
      { label: 'L', angle: leftAngle, overload: isOverloadLeft, cx: width * 0.28, cy: height * 0.88, r: Math.min(width * 0.24, height * 0.75) },
      { label: 'R', angle: rightAngle, overload: isOverloadRight, cx: width * 0.72, cy: height * 0.88, r: Math.min(width * 0.24, height * 0.75) }
    ] : [
      { label: 'VU', angle: leftAngle, overload: isOverloadLeft || isOverloadRight, cx: width * 0.5, cy: height * 0.88, r: Math.min(width * 0.45, height * 0.78) }
    ];

    for (const ch of channels) {
      const { cx, cy, r, angle, label, overload } = ch;

      context.beginPath();
      context.arc(cx, cy, r, Math.PI * 1.25, Math.PI * 1.75);
      context.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      context.lineWidth = 3;
      context.stroke();

      context.beginPath();
      context.arc(cx, cy, r, Math.PI * 1.62, Math.PI * 1.75);
      context.strokeStyle = 'rgba(239, 68, 68, 0.8)';
      context.lineWidth = 3;
      context.stroke();

      const ticks = [-40, -20, -10, -5, 0, 3];
      for (const tDb of ticks) {
        const tNorm = (tDb + 40) / 43;
        const rad = (Math.PI * 1.25) + tNorm * (Math.PI * 0.5);
        const x1 = cx + Math.cos(rad) * (r - 2);
        const y1 = cy + Math.sin(rad) * (r - 2);
        const x2 = cx + Math.cos(rad) * (r + 4);
        const y2 = cy + Math.sin(rad) * (r + 4);

        context.beginPath();
        context.moveTo(x1, y1);
        context.lineTo(x2, y2);
        context.strokeStyle = tDb >= 0 ? 'rgba(239, 68, 68, 0.9)' : 'rgba(255, 255, 255, 0.25)';
        context.lineWidth = tDb === 0 ? 2 : 1;
        context.stroke();
      }

      context.fillStyle = 'rgba(255, 255, 255, 0.4)';
      context.font = '8px monospace';
      context.textAlign = 'center';
      context.fillText(label, cx, cy - r * 0.35);

      context.beginPath();
      context.arc(cx + r * 0.7, cy - r * 0.65, 3, 0, Math.PI * 2);
      context.fillStyle = overload ? '#ef4444' : 'rgba(239, 68, 68, 0.15)';
      context.fill();
      if (overload && typeof context.shadowBlur === 'number') {
        context.shadowBlur = 6;
        context.shadowColor = '#ef4444';
      }

      const needleRad = (Math.PI * 1.5) + (angle * (Math.PI / 180));
      const nx = cx + Math.cos(needleRad) * (r * 0.92);
      const ny = cy + Math.sin(needleRad) * (r * 0.92);

      context.beginPath();
      context.moveTo(cx, cy);
      context.lineTo(nx, ny);
      context.strokeStyle = overload ? '#f87171' : (theme.stops && theme.stops[0] ? theme.stops[0].color : '#38bdf8');
      context.lineWidth = 1.5;
      context.lineCap = 'round';
      context.stroke();

      context.beginPath();
      context.arc(cx, cy, 3, 0, Math.PI * 2);
      context.fillStyle = '#71717a';
      context.fill();

      if (typeof context.shadowBlur === 'number') context.shadowBlur = 0;
    }

    return true;
  }

  // Pha B — Acoustic Thermal Ballistics & 3D Soundstage Vector Constellation
  function calculateThermalBallistics(currentLevel, previousState = {}, options = {}) {
    const raw = Math.max(0, Math.min(1, Number(currentLevel) || 0));
    const prevLevel = Math.max(0, Math.min(1, Number(previousState.level) || 0));
    const prevTemp = Number.isFinite(previousState.temperatureC) ? previousState.temperatureC : 25;
    const prevThermalLoad = Math.max(0, Math.min(1, Number(previousState.thermalLoad) || 0));
    const prevPeakHold = Number.isFinite(previousState.peakHoldDb) ? previousState.peakHoldDb : -40;

    // Ballistics constants (DIN / IEC 60268-10 VU standard with thermal inertia)
    const attackRate = Number.isFinite(options.attack) ? Math.max(0.05, Math.min(1, options.attack)) : 0.38;
    const decayRate = Number.isFinite(options.decay) ? Math.max(0.01, Math.min(0.5, options.decay)) : 0.045;
    const thermalInertia = Number.isFinite(options.thermalInertia) ? Math.max(0.005, Math.min(0.2, options.thermalInertia)) : 0.025;
    const coolingRate = Number.isFinite(options.coolingRate) ? Math.max(0.002, Math.min(0.1, options.coolingRate)) : 0.012;

    let level;
    if (raw > prevLevel) {
      level = prevLevel + (raw - prevLevel) * attackRate;
    } else {
      level = Math.max(0, prevLevel - decayRate);
    }

    const db = level > 0.0005 ? Math.max(-40, Math.min(3, 20 * Math.log10(level))) : -40;
    const isOverload = db >= -0.2;
    const norm = Math.min(1, Math.max(0, (db + 40) / 43));
    const needleAngle = Math.round((-45 + norm * 90) * 10) / 10;

    // Thermal simulation: Power dissipation = level^2
    const instantaneousPower = raw * raw;
    let thermalLoad;
    if (instantaneousPower > prevThermalLoad) {
      thermalLoad = prevThermalLoad + (instantaneousPower - prevThermalLoad) * thermalInertia;
    } else {
      thermalLoad = Math.max(0, prevThermalLoad - coolingRate);
    }
    thermalLoad = Math.min(1, Math.max(0, thermalLoad));

    // Temperature in °C: ambient (25°C) to peak rated (85°C)
    const temperatureC = Math.round((25 + thermalLoad * 60) * 10) / 10;

    let thermalRating = 'cool';
    if (temperatureC >= 75) {
      thermalRating = 'hot';
    } else if (temperatureC >= 60) {
      thermalRating = 'warm';
    } else if (temperatureC >= 38) {
      thermalRating = 'optimal';
    }

    const isThermalWarning = temperatureC >= 75 || thermalLoad >= 0.85;

    // Peak hold calculation
    let peakHoldDb;
    if (db > prevPeakHold) {
      peakHoldDb = db;
    } else {
      peakHoldDb = Math.max(-40, prevPeakHold - 0.25);
    }

    return {
      level: Math.round(level * 1000) / 1000,
      db: Math.round(db * 10) / 10,
      needleAngle,
      thermalLoad: Math.round(thermalLoad * 1000) / 1000,
      temperatureC,
      thermalRating,
      isOverload,
      isThermalWarning,
      peakHoldDb: Math.round(peakHoldDb * 10) / 10
    };
  }

  function formatThermalBallisticsBadge(thermal) {
    if (!thermal) return '25°C · Tĩnh';
    const temp = Number.isFinite(thermal.temperatureC) ? thermal.temperatureC : 25;
    const rating = thermal.thermalRating || 'cool';
    const warning = thermal.isThermalWarning ? ' ⚠️' : '';
    switch (rating) {
      case 'hot':
        return `${temp.toFixed(0)}°C · Quá tải${warning}`;
      case 'warm':
        return `${temp.toFixed(0)}°C · Ấm`;
      case 'optimal':
        return `${temp.toFixed(0)}°C · Tối ưu`;
      case 'cool':
      default:
        return `${temp.toFixed(0)}°C · Mát mẻ`;
    }
  }

  const SOUNDSTAGE_RINGS_FRAC = [0.25, 0.5, 0.75, 1.0];
  const SOUNDSTAGE_SPOKE_ANGLES = [-45, -30, -15, 0, 15, 30, 45];
  const SOUNDSTAGE_FALLBACK_VECTORS = { azimuth: 0, depth: 0.5, spread: 50, airiness: 0.5 };

  function isByteTimeDomainSamples(data, len) {
    if (data instanceof Uint8Array || data instanceof Uint8ClampedArray) return true;
    if (
      data instanceof Float32Array ||
      data instanceof Float64Array ||
      data instanceof Int8Array ||
      data instanceof Int16Array ||
      data instanceof Int32Array
    ) {
      return false;
    }
    if (len <= 0 || typeof data[0] !== 'number' || data[0] < 0 || data[0] > 255) return false;
    const limit = len < 10 ? len : 10;
    let hasByteScaleValue = false;
    for (let i = 0; i < limit; i++) {
      const v = data[i];
      if (v < 0 || v > 255) return false;
      if (v > 1.000001) hasByteScaleValue = true;
    }
    if (hasByteScaleValue) return true;
    for (let i = 0; i < limit; i++) {
      if (!Number.isInteger(data[i])) return false;
    }
    return true;
  }

  function calculateSoundstageAcousticVectors(leftData, rightData, freqOrSampleRate = 44100, outVectors = null) {
    let freqBytes = null;
    let targetOut = (
      outVectors &&
      typeof outVectors === 'object' &&
      !Array.isArray(outVectors) &&
      !ArrayBuffer.isView(outVectors)
    )
      ? outVectors
      : null;

    if (typeof freqOrSampleRate === 'number') {
      // Legacy 3-argument sampleRate signature preserved
    } else if (
      freqOrSampleRate &&
      (freqOrSampleRate instanceof Uint8Array || ArrayBuffer.isView(freqOrSampleRate) || Array.isArray(freqOrSampleRate))
    ) {
      freqBytes = freqOrSampleRate;
    } else if (freqOrSampleRate && typeof freqOrSampleRate === 'object' && !targetOut) {
      targetOut = freqOrSampleRate;
    }

    const out = targetOut || {
      azimuth: 0,
      depth: 0.5,
      spread: 50,
      airiness: 0.5,
      correlation: 1,
      soundstageType: 'balanced',
      summary: 'Âm hình Cân bằng (Rộng 50%)'
    };

    if (!leftData || !rightData || leftData.length === 0 || rightData.length === 0) {
      out.azimuth = 0;
      out.depth = 0.5;
      out.spread = 50;
      out.airiness = 0.5;
      out.correlation = 1;
      out.soundstageType = 'balanced';
      out.summary = 'Âm hình Cân bằng (Rộng 50%)';
      return out;
    }

    const len = leftData.length < rightData.length ? leftData.length : rightData.length;
    const isByteLeft = isByteTimeDomainSamples(leftData, len);
    const isByteRight = isByteTimeDomainSamples(rightData, len);

    let sumL2 = 0, sumR2 = 0, sumMid2 = 0, sumSide2 = 0, sumDot = 0;
    let highFreqEnergy = 0, totalEnergy = 0;
    let prevL = 0;

    for (let i = 0; i < len; i++) {
      const l = isByteLeft ? (leftData[i] - 128) * 0.0078125 : (Number(leftData[i]) || 0);
      const r = isByteRight ? (rightData[i] - 128) * 0.0078125 : (Number(rightData[i]) || 0);

      const mid = (l + r) * 0.5;
      const side = (l - r) * 0.5;

      sumL2 += l * l;
      sumR2 += r * r;
      sumMid2 += mid * mid;
      sumSide2 += side * side;
      sumDot += l * r;

      if (i > 0) {
        const diff = l - prevL;
        highFreqEnergy += diff * diff;
      }
      prevL = l;
      totalEnergy += (l * l + r * r) * 0.5;
    }

    const totalLR = sumL2 + sumR2;
    let azimuth = 0;
    let correlation = 1;
    if (totalLR > 1e-9) {
      const panRatio = (sumR2 - sumL2) / totalLR;
      azimuth = Math.round(panRatio * 45 * 10) / 10;
      const rawCorr = (2 * sumDot) / totalLR;
      correlation = Math.max(-1, Math.min(1, Math.round(rawCorr * 1000) / 1000));
    }

    const totalMS = sumMid2 + sumSide2;
    const spreadRatio = totalMS > 1e-9 ? sumSide2 / totalMS : 0.5;
    const spread = Math.max(0, Math.min(100, Math.round(spreadRatio * 200)));
    const depth = Math.max(0.1, Math.min(1.0, Math.round((0.3 + spreadRatio * 0.7) * 100) / 100));
    const airRatio = totalEnergy > 1e-9 ? highFreqEnergy / totalEnergy : 0.3;
    let airiness = Math.max(0, Math.min(1, Math.round(Math.min(1, airRatio * 2.5) * 100) / 100));

    if (freqBytes && freqBytes.length >= 4) {
      const fl = freqBytes.length;
      const isFloatFreq = freqBytes instanceof Float32Array || freqBytes instanceof Float64Array;
      const hiStart = (fl * 0.6) | 0;
      let fTotal = 0;
      let fHigh = 0;
      for (let k = 0; k < fl; k++) {
        const fv = isFloatFreq ? (freqBytes[k] > 0 ? freqBytes[k] : 0) : (freqBytes[k] * 0.00392156862745098);
        fTotal += fv;
        if (k >= hiStart) fHigh += fv;
      }
      if (fTotal > 1e-6) {
        const hiCount = Math.max(1, fl - hiStart);
        const specAir = Math.min(1, (fHigh / hiCount) / Math.max(1e-6, fTotal / fl));
        airiness = Math.max(0, Math.min(1, Math.round((airiness * 0.6 + specAir * 0.4) * 100) / 100));
      }
    }

    let soundstageType = 'balanced';
    if (spread < 20) {
      soundstageType = 'intimate';
    } else if (spread > 75) {
      soundstageType = 'holographic';
    } else if (spread > 55) {
      soundstageType = 'wide';
    }

    out.azimuth = azimuth;
    out.depth = depth;
    out.spread = spread;
    out.airiness = airiness;
    out.correlation = correlation;
    out.soundstageType = soundstageType;
    out.summary = formatSoundstageVectorsSummary(out);
    return out;
  }

  function formatSoundstageVectorsSummary(vectors) {
    if (!vectors) return 'Âm hình Cân bằng';
    const type = vectors.soundstageType || 'balanced';
    const spread = vectors.spread !== undefined ? vectors.spread : 50;
    const az = Number.isFinite(vectors.azimuth) ? vectors.azimuth : 0;
    const azDir = Math.abs(az) < 3 ? 'Giữa' : (az > 0 ? `Lệch Phải ${az.toFixed(0)}°` : `Lệch Trái ${Math.abs(az).toFixed(0)}°`);

    switch (type) {
      case 'holographic':
        return `Không gian Holographic 3D (Rộng ${spread}% · ${azDir})`;
      case 'wide':
        return `Âm trường Rộng Mở (Rộng ${spread}% · ${azDir})`;
      case 'intimate':
        return `Âm hình Gần Gũi / Mono (Rộng ${spread}% · ${azDir})`;
      case 'balanced':
      default:
        return `Âm hình Stereo Chuẩn (Rộng ${spread}% · ${azDir})`;
    }
  }

  function renderAcousticSoundstageCanvas(context, vectors, options = {}) {
    if (!context) return false;
    const width = Number(options.width) || (context.canvas ? context.canvas.width : 0);
    const height = Number(options.height) || (context.canvas ? context.canvas.height : 0);
    if (width <= 0 || height <= 0) return false;

    const theme = getVisualizerTheme(options.theme || 'cyber');
    const primaryColor = (theme.stops && theme.stops[0]) ? theme.stops[0].color : '#a855f7';
    const secondaryColor = (theme.stops && theme.stops[1]) ? theme.stops[1].color : '#ec4899';
    const peakColor = theme.peakColor || '#c084fc';

    context.clearRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.65;
    const maxR = Math.min(width * 0.42, height * 0.55);

    // Draw polar grid rings
    for (let rIdx = 0; rIdx < SOUNDSTAGE_RINGS_FRAC.length; rIdx++) {
      const rFraction = SOUNDSTAGE_RINGS_FRAC[rIdx];
      context.beginPath();
      context.arc(cx, cy, maxR * rFraction, Math.PI, Math.PI * 2);
      context.strokeStyle = rFraction === 1.0 ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.06)';
      context.lineWidth = 1;
      context.stroke();
    }

    // Radial spokes (-45°, -30°, -15°, 0°, +15°, +30°, +45°)
    for (let aIdx = 0; aIdx < SOUNDSTAGE_SPOKE_ANGLES.length; aIdx++) {
      const deg = SOUNDSTAGE_SPOKE_ANGLES[aIdx];
      const rad = (deg - 90) * (Math.PI / 180);
      context.beginPath();
      context.moveTo(cx, cy);
      context.lineTo(cx + Math.cos(rad) * maxR, cy + Math.sin(rad) * maxR);
      context.strokeStyle = deg === 0 ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.05)';
      context.lineWidth = deg === 0 ? 1.5 : 1;
      context.stroke();

      if (Math.abs(deg) === 45 || deg === 0) {
        const lx = cx + Math.cos(rad) * (maxR + 14);
        const ly = cy + Math.sin(rad) * (maxR + 14);
        context.fillStyle = 'rgba(255, 255, 255, 0.35)';
        context.font = '9px monospace';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(deg === 0 ? 'C' : (deg < 0 ? 'L' : 'R'), lx, ly);
      }
    }

    // Sweet Spot / Listener position
    context.beginPath();
    context.arc(cx, cy, 4, 0, Math.PI * 2);
    context.fillStyle = '#94a3b8';
    context.fill();

    const safeVectors = vectors || SOUNDSTAGE_FALLBACK_VECTORS;
    const az = Number.isFinite(safeVectors.azimuth) ? safeVectors.azimuth : 0;
    const depth = Number.isFinite(safeVectors.depth) ? safeVectors.depth : 0.5;
    const spread = Number.isFinite(safeVectors.spread) ? safeVectors.spread : 50;

    const vectorRad = (az - 90) * (Math.PI / 180);
    const vectorR = maxR * Math.min(1.0, Math.max(0.15, depth));
    const vx = cx + Math.cos(vectorRad) * vectorR;
    const vy = cy + Math.sin(vectorRad) * vectorR;

    const spreadRadius = (spread / 100) * (maxR * 0.45);
    if (typeof context.save === 'function') context.save();
    context.beginPath();
    if (typeof context.ellipse === 'function') {
      context.ellipse(vx, vy, spreadRadius + 10, spreadRadius * 0.6 + 6, 0, 0, Math.PI * 2);
    } else {
      context.arc(vx, vy, spreadRadius + 10, 0, Math.PI * 2);
    }
    if (typeof context.createRadialGradient === 'function') {
      const grad = context.createRadialGradient(vx, vy, 0, vx, vy, spreadRadius + 12);
      grad.addColorStop(0, primaryColor + '66');
      grad.addColorStop(0.6, secondaryColor + '33');
      grad.addColorStop(1, 'transparent');
      context.fillStyle = grad;
      context.fill();
    }
    context.strokeStyle = peakColor + '88';
    context.lineWidth = 1.5;
    context.stroke();
    if (typeof context.restore === 'function') context.restore();

    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(vx, vy);
    context.strokeStyle = peakColor;
    context.lineWidth = 2;
    context.stroke();

    context.beginPath();
    context.arc(vx, vy, 5, 0, Math.PI * 2);
    context.fillStyle = '#ffffff';
    context.fill();

    return true;
  }

  // Pha C — Thống Kê Hàng Đợi Thông Minh & Phân Tích Định Dạng Audio
  function calculateQueueMetrics(queueTracks) {
    if (!Array.isArray(queueTracks) || queueTracks.length === 0) {
      return {
        totalTracks: 0,
        totalDurationSec: 0,
        formattedDuration: '0:00',
        formatBreakdown: {},
        highResCount: 0,
        highResPercentage: 0,
        estimatedSizeMb: 0
      };
    }

    const totalTracks = queueTracks.length;
    let totalDurationSec = 0;
    const formatBreakdown = {};
    let highResCount = 0;
    let estimatedBytes = 0;

    for (const track of queueTracks) {
      if (!track) continue;
      const dur = Number(track.duration);
      const trackDur = Number.isFinite(dur) && dur > 0 ? dur : 0;
      totalDurationSec += trackDur;

      const fmt = (track.format || (track.isDsd ? 'DSD' : (track.source || 'AUDIO'))).toUpperCase();
      formatBreakdown[fmt] = (formatBreakdown[fmt] || 0) + 1;

      const isHighRes = track.isDsd || (track.bitDepth && track.bitDepth >= 24) || (track.sampleRate && track.sampleRate >= 48000) || fmt === 'FLAC' || fmt === 'DSD';
      if (isHighRes) highResCount++;

      // Byte estimation: bytes per second based on quality
      let byteRate = 128 * 1024 / 8; // ~128kbps default (~16KB/s)
      if (track.isDsd) byteRate = 5644800 / 8; // DSD64 1-bit ~700KB/s
      else if (track.bitDepth >= 24 && track.sampleRate >= 96000) byteRate = (96000 * 24 * 2) / 8; // ~576KB/s
      else if (fmt === 'FLAC' || fmt === 'WAV') byteRate = (44100 * 16 * 2 * 0.6) / 8; // FLAC ~105KB/s
      else if (fmt === 'MP3' || fmt === 'AAC') byteRate = 320 * 1024 / 8; // ~40KB/s

      estimatedBytes += (trackDur > 0 ? trackDur : 210) * byteRate;
    }

    totalDurationSec = Math.round(totalDurationSec);
    const hrs = Math.floor(totalDurationSec / 3600);
    const mins = Math.floor((totalDurationSec % 3600) / 60);
    const secs = totalDurationSec % 60;
    let formattedDuration = '0:00';
    if (hrs > 0) {
      formattedDuration = `${hrs}h ${mins}m`;
    } else if (mins > 0) {
      formattedDuration = `${mins}m ${secs < 10 ? '0' : ''}${secs}s`;
    } else if (secs > 0) {
      formattedDuration = `0:${secs < 10 ? '0' : ''}${secs}`;
    }

    const highResPercentage = totalTracks > 0 ? Math.round((highResCount / totalTracks) * 100) : 0;
    const estimatedSizeMb = Math.round((estimatedBytes / (1024 * 1024)) * 10) / 10;

    return {
      totalTracks,
      totalDurationSec,
      formattedDuration,
      formatBreakdown,
      highResCount,
      highResPercentage,
      estimatedSizeMb
    };
  }

  function formatQueueSummaryBadge(metrics) {
    if (!metrics || !metrics.totalTracks) return 'Hàng đợi trống';
    const parts = [
      `${metrics.totalTracks} bài`,
      metrics.formattedDuration
    ];
    if (metrics.highResPercentage > 0) {
      parts.push(`Hi-Res ${metrics.highResPercentage}%`);
    }
    if (metrics.estimatedSizeMb > 0) {
      parts.push(`~${metrics.estimatedSizeMb >= 1000 ? (metrics.estimatedSizeMb / 1024).toFixed(1) + ' GB' : metrics.estimatedSizeMb + ' MB'}`);
    }
    return parts.join(' · ');
  }

  // Pha C — Tính Toán Tiến Trình Từng Từ Karaoke (Word-Level Karaoke Progress)
  function calculateLyricWordProgress(currentTime, wordTime, nextWordTime = null) {
    const cur = Number(currentTime);
    const start = Number(wordTime);
    if (!Number.isFinite(cur) || !Number.isFinite(start)) return 0;
    if (cur < start) return 0;

    const end = (Number.isFinite(Number(nextWordTime)) && Number(nextWordTime) > start)
      ? Number(nextWordTime)
      : start + 0.6; // default 600ms word duration

    if (cur >= end) return 1.0;
    const progress = (cur - start) / (end - start);
    return Math.max(0, Math.min(1, Math.round(progress * 1000) / 1000));
  }

  // Pha C — Xuất Chuẩn Định Dạng Lời Bài Hát .LRC (Standard LRC Exporter)
  function generateLrcExportContent(track, lyricsLines, options = {}) {
    const lines = [];
    const meta = track || {};
    const title = meta.title || 'Untitled';
    const artist = meta.artist || 'Unknown Artist';
    const album = meta.album && meta.album !== 'Unknown Album' ? meta.album : '';

    lines.push(`[ti:${title}]`);
    lines.push(`[ar:${artist}]`);
    if (album) lines.push(`[al:${album}]`);
    lines.push(`[by:Nocturne Audiophile Music Player]`);
    lines.push(`[re:Nocturne PWA]`);

    if (meta.duration && Number(meta.duration) > 0) {
      const dMin = Math.floor(meta.duration / 60);
      const dSec = Math.floor(meta.duration % 60);
      lines.push(`[length:${dMin < 10 ? '0' : ''}${dMin}:${dSec < 10 ? '0' : ''}${dSec}]`);
    }

    const offsetMs = Number(options.offsetMs) || 0;
    if (offsetMs !== 0) {
      lines.push(`[offset:${offsetMs}]`);
    }

    if (Array.isArray(lyricsLines)) {
      for (const item of lyricsLines) {
        if (!item) continue;
        const t = Number(item.time);
        const text = String(item.text || '').trim();
        if (Number.isFinite(t) && t >= 0) {
          const m = Math.floor(t / 60);
          const s = Math.floor(t % 60);
          const cs = Math.floor((t % 1) * 100);
          const padM = m < 10 ? '0' + m : m;
          const padS = s < 10 ? '0' + s : s;
          const padCs = cs < 10 ? '0' + cs : cs;
          lines.push(`[${padM}:${padS}.${padCs}]${text}`);
        } else if (text) {
          lines.push(text);
        }
      }
    }

    return lines.join('\n');
  }

  // Pha D — Bộ Sao Lưu & Phục Hồi Toàn Diện Cấu Hình Thư Viện PWA (Full Config Backup & Safe Restore)
  function exportAppConfiguration(configSource = {}) {
    const favorites = Array.isArray(configSource.favorites)
      ? configSource.favorites
      : (configSource.favorites instanceof Set ? Array.from(configSource.favorites) : []);

    const playlists = Array.isArray(configSource.playlists) ? configSource.playlists : [];
    const recentHistory = Array.isArray(configSource.recentHistory) ? configSource.recentHistory.slice(0, 50) : [];
    const trackRatings = (configSource.trackRatings && typeof configSource.trackRatings === 'object') ? configSource.trackRatings : {};
    const trackAnnotations = (configSource.trackAnnotations && typeof configSource.trackAnnotations === 'object') ? configSource.trackAnnotations : {};

    const normFiniteNum = (raw, fallback = 0) => {
      const n = Number(raw);
      if (!Number.isFinite(n)) return fallback;
      return Object.is(n, -0) ? 0 : n;
    };

    const settings = {
      crossfadeSeconds: normFiniteNum(configSource.crossfadeSeconds, 0),
      crossfadeCurve: configSource.crossfadeCurve || 'equal-power',
      autoEqProfile: configSource.autoEqProfile || 'none',
      visualizerTheme: configSource.visualizerTheme || 'cyber',
      visualizerMode: configSource.visualizerMode || 'spectrum',
      visualizerStrobeEnabled: configSource.visualizerStrobeEnabled !== false,
      ambientStageMode: configSource.ambientStageMode || 'reactive',
      limiterMode: configSource.limiterMode || 'transparent',
      roomAcousticProfile: configSource.roomAcousticProfile || 'bypass',
      roomAcousticWet: normFiniteNum(configSource.roomAcousticWet, 0.2),
      toneBass: normFiniteNum(configSource.toneBass, 0),
      toneTreble: normFiniteNum(configSource.toneTreble, 0),
      stereoBalance: normFiniteNum(configSource.stereoBalance, 0),
      crossfeed: normFiniteNum(configSource.crossfeed, 0),
      replayGainEnabled: Boolean(configSource.replayGainEnabled),
      subBassPunchProfile: configSource.subBassPunchProfile || 'off',
      subBassPunchIntensity: normFiniteNum(configSource.subBassPunchIntensity, 1.0),
      tubeEmulationProfile: configSource.tubeEmulationProfile || 'off',
      dsdUltrasonicFilter: configSource.dsdUltrasonicFilter || 'bypass',
      subBassPhaseProfile: configSource.subBassPhaseProfile || 'bypass'
    };

    if (configSource.eqBands !== undefined) {
      settings.eqBands = configSource.eqBands;
    }
    if (configSource.eqPresets !== undefined) {
      settings.eqPresets = configSource.eqPresets;
    }

    const baseConfig = {
      appName: 'Nocturne',
      version: 1,
      exportedAt: new Date().toISOString(),
      favorites,
      playlists,
      recentHistory,
      trackRatings,
      trackAnnotations,
      settings
    };

    if (configSource && configSource.sign === false) {
      return canonicalizeConfigPayloadSafe(baseConfig).value;
    }
    return signConfigurationBundle(baseConfig, { signedAt: baseConfig.exportedAt });
  }

  function validateAndParseConfiguration(jsonText, options = {}) {
    if (typeof jsonText !== 'string' || !jsonText.trim()) {
      return { isValid: false, signed: false, legacy: false, reason: 'corrupted_json', config: null, error: 'Dữ liệu sao lưu trống hoặc không hợp lệ.' };
    }

    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { isValid: false, signed: false, legacy: false, reason: 'corrupted_json', config: null, error: 'Định dạng JSON không phải là một đối tượng hợp lệ.' };
      }

      const verification = verifyConfigurationBundle(parsed, options);
      if (!verification.valid) {
        return {
          isValid: false,
          signed: verification.signed,
          legacy: verification.legacy,
          reason: verification.reason,
          config: null,
          error: verification.reason === 'checksum_mismatch'
            ? 'Lỗi kiểm tra toàn vẹn dữ liệu sao lưu (CRC32/SHA-256 checksum mismatch): File cấu hình đã bị hỏng hoặc chỉnh sửa.'
            : 'Lỗi kiểm tra toàn vẹn dữ liệu sao lưu.'
        };
      }

      const hasApp = parsed.appName === 'Nocturne';
      const hasCore = Array.isArray(parsed.favorites) || Array.isArray(parsed.playlists) || (parsed.settings && typeof parsed.settings === 'object') || (parsed.trackRatings && typeof parsed.trackRatings === 'object') || (parsed.trackAnnotations && typeof parsed.trackAnnotations === 'object');

      if (!hasApp && !hasCore) {
        return { isValid: false, signed: verification.signed, legacy: verification.legacy, reason: 'invalid_schema', config: null, error: 'File không chứa cấu hình hợp lệ của ứng dụng Nocturne.' };
      }

      const sanitized = {
        appName: 'Nocturne',
        version: Number(parsed.version) || 1,
        exportedAt: parsed.exportedAt || new Date().toISOString(),
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites.filter(id => typeof id === 'string' || typeof id === 'number') : [],
        playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
        recentHistory: Array.isArray(parsed.recentHistory) ? parsed.recentHistory : [],
        trackRatings: (parsed.trackRatings && typeof parsed.trackRatings === 'object') ? parsed.trackRatings : {},
        trackAnnotations: (parsed.trackAnnotations && typeof parsed.trackAnnotations === 'object') ? parsed.trackAnnotations : {},
        settings: (parsed.settings && typeof parsed.settings === 'object') ? parsed.settings : {}
      };

      return {
        isValid: true,
        signed: verification.signed,
        legacy: verification.legacy,
        integrity: verification.integrity,
        config: sanitized,
        error: null
      };
    } catch (e) {
      return { isValid: false, signed: false, legacy: false, reason: 'corrupted_json', config: null, error: `Lỗi phân tích cú pháp JSON: ${e.message}` };
    }
  }

  function mergeRestoredConfiguration(currentState, importedConfig, options = {}) {
    if (!currentState || !importedConfig || typeof importedConfig !== 'object') {
      return { restoredFavoritesCount: 0, restoredPlaylistsCount: 0, restoredRatingsCount: 0, restoredAnnotationsCount: 0, appliedSettingsCount: 0 };
    }

    let restoredFavoritesCount = 0;
    if (Array.isArray(importedConfig.favorites)) {
      if (currentState.favorites instanceof Set) {
        for (const fav of importedConfig.favorites) {
          if (!currentState.favorites.has(fav)) {
            currentState.favorites.add(fav);
            restoredFavoritesCount++;
          }
        }
      }
    }

    let restoredPlaylistsCount = 0;
    if (Array.isArray(importedConfig.playlists)) {
      restoredPlaylistsCount = importedConfig.playlists.length;
    }

    let restoredRatingsCount = 0;
    if (importedConfig.trackRatings && typeof importedConfig.trackRatings === 'object') {
      if (!currentState.trackRatings || typeof currentState.trackRatings !== 'object') {
        currentState.trackRatings = {};
      }
      for (const [tid, rating] of Object.entries(importedConfig.trackRatings)) {
        currentState.trackRatings[tid] = Number(rating);
        restoredRatingsCount++;
      }
    }

    let restoredAnnotationsCount = 0;
    if (importedConfig.trackAnnotations && typeof importedConfig.trackAnnotations === 'object') {
      if (!currentState.trackAnnotations || typeof currentState.trackAnnotations !== 'object') {
        currentState.trackAnnotations = {};
      }
      for (const [key, ann] of Object.entries(importedConfig.trackAnnotations)) {
        if (ann && typeof ann === 'object') {
          currentState.trackAnnotations[key] = normalizeTrackAnnotation(ann);
          restoredAnnotationsCount++;
        }
      }
    }

    let appliedSettingsCount = 0;
    if (importedConfig.settings && typeof importedConfig.settings === 'object') {
      const s = importedConfig.settings;
      if (s.crossfadeSeconds !== undefined) { currentState.crossfadeSeconds = Number(s.crossfadeSeconds); appliedSettingsCount++; }
      if (s.crossfadeCurve !== undefined) { currentState.crossfadeCurve = s.crossfadeCurve; appliedSettingsCount++; }
      if (s.autoEqProfile !== undefined) { currentState.autoEqProfile = s.autoEqProfile; appliedSettingsCount++; }
      if (s.visualizerTheme !== undefined) { currentState.visualizerTheme = s.visualizerTheme; appliedSettingsCount++; }
      if (s.visualizerMode !== undefined) { currentState.visualizerMode = s.visualizerMode; appliedSettingsCount++; }
      if (s.visualizerStrobeEnabled !== undefined) { currentState.visualizerStrobeEnabled = Boolean(s.visualizerStrobeEnabled); appliedSettingsCount++; }
      if (s.ambientStageMode !== undefined) { currentState.ambientStageMode = s.ambientStageMode; appliedSettingsCount++; }
      if (s.limiterMode !== undefined) { currentState.limiterMode = s.limiterMode; appliedSettingsCount++; }
      if (s.roomAcousticProfile !== undefined) { currentState.roomAcousticProfile = s.roomAcousticProfile; appliedSettingsCount++; }
      if (s.roomAcousticWet !== undefined) { currentState.roomAcousticWet = Number(s.roomAcousticWet); appliedSettingsCount++; }
      if (s.toneBass !== undefined) { currentState.toneBass = Number(s.toneBass); appliedSettingsCount++; }
      if (s.toneTreble !== undefined) { currentState.toneTreble = Number(s.toneTreble); appliedSettingsCount++; }
      if (s.stereoBalance !== undefined) { currentState.stereoBalance = Number(s.stereoBalance); appliedSettingsCount++; }
      if (s.crossfeed !== undefined) { currentState.crossfeed = Number(s.crossfeed); appliedSettingsCount++; }
      if (s.replayGainEnabled !== undefined) { currentState.replayGainEnabled = Boolean(s.replayGainEnabled); appliedSettingsCount++; }
      if (s.subBassPunchProfile !== undefined) { currentState.subBassPunchProfile = s.subBassPunchProfile; appliedSettingsCount++; }
      if (s.subBassPunchIntensity !== undefined) { currentState.subBassPunchIntensity = Number(s.subBassPunchIntensity); appliedSettingsCount++; }
      if (s.tubeEmulationProfile !== undefined) { currentState.tubeEmulationProfile = s.tubeEmulationProfile; appliedSettingsCount++; }
      if (s.dsdUltrasonicFilter !== undefined) { currentState.dsdUltrasonicFilter = s.dsdUltrasonicFilter; appliedSettingsCount++; }
      if (s.subBassPhaseProfile !== undefined) { currentState.subBassPhaseProfile = s.subBassPhaseProfile; appliedSettingsCount++; }
    }

    return {
      restoredFavoritesCount,
      restoredPlaylistsCount,
      restoredRatingsCount,
      restoredAnnotationsCount,
      appliedSettingsCount
    };
  }

  // Pha C — Hệ Thống Ghi Chú Bản Thu & Quản Lý Metadata Âm Nhạc Cá Nhân Hóa (Per-Track Audiophile Liner Notes & Custom Annotations)
  function buildTrackAnnotationKey(track) {
    if (!track) return 'unknown-track';
    if (typeof track === 'string') return track.trim() || 'unknown-track';
    if (track.id !== undefined && track.id !== null && String(track.id).trim() !== '') {
      return String(track.id).trim();
    }
    const artist = (track.artist || '').trim().toLowerCase();
    const album = (track.album || '').trim().toLowerCase();
    const title = (track.title || track.name || '').trim().toLowerCase();
    if (artist || album || title) {
      return `${artist} - ${album} - ${title}`;
    }
    return 'unknown-track';
  }

  function normalizeTrackAnnotation(rawAnnotation) {
    if (!rawAnnotation || typeof rawAnnotation !== 'object') {
      return {
        notes: '',
        gearRecommendation: '',
        masteringDetails: '',
        audiophileScore: 0,
        moodTags: [],
        personalRating: 0,
        venueYear: '',
        updatedAt: new Date().toISOString()
      };
    }

    const notes = typeof rawAnnotation.notes === 'string' ? rawAnnotation.notes.trim() : '';
    const gearRecommendation = typeof rawAnnotation.gearRecommendation === 'string' ? rawAnnotation.gearRecommendation.trim() : '';
    const masteringDetails = typeof rawAnnotation.masteringDetails === 'string' ? rawAnnotation.masteringDetails.trim() : '';
    const venueYear = typeof rawAnnotation.venueYear === 'string' ? rawAnnotation.venueYear.trim() : '';

    let audiophileScore = Number(rawAnnotation.audiophileScore);
    if (!Number.isFinite(audiophileScore) || audiophileScore < 0) audiophileScore = 0;
    if (audiophileScore > 100) audiophileScore = 100;
    audiophileScore = Math.round(audiophileScore);

    let personalRating = Number(rawAnnotation.personalRating);
    if (!Number.isFinite(personalRating) || personalRating < 0) personalRating = 0;
    if (personalRating > 5) personalRating = 5;
    personalRating = Math.round(personalRating * 2) / 2;

    let moodTags = [];
    if (Array.isArray(rawAnnotation.moodTags)) {
      const set = new Set();
      for (const tag of rawAnnotation.moodTags) {
        if (typeof tag === 'string' && tag.trim()) {
          set.add(tag.trim().toLowerCase());
        }
      }
      moodTags = Array.from(set);
    } else if (typeof rawAnnotation.moodTags === 'string') {
      moodTags = rawAnnotation.moodTags
        .split(/[,;\s]+/)
        .map(t => t.trim().toLowerCase())
        .filter(Boolean);
      moodTags = Array.from(new Set(moodTags));
    }

    let updatedAt = rawAnnotation.updatedAt;
    if (typeof updatedAt !== 'string' || isNaN(Date.parse(updatedAt))) {
      updatedAt = new Date().toISOString();
    }

    return {
      notes,
      gearRecommendation,
      masteringDetails,
      audiophileScore,
      moodTags,
      personalRating,
      venueYear,
      updatedAt
    };
  }

  function formatAnnotationSummary(annotation) {
    if (!annotation || typeof annotation !== 'object') {
      return 'Chưa có ghi chú';
    }
    const normalized = normalizeTrackAnnotation(annotation);
    const parts = [];

    if (normalized.personalRating > 0) {
      parts.push(`⭐ ${normalized.personalRating}/5`);
    }
    if (normalized.audiophileScore > 0) {
      parts.push(`🎯 ${normalized.audiophileScore}/100`);
    }
    if (normalized.gearRecommendation) {
      parts.push(`🎧 ${normalized.gearRecommendation}`);
    }
    if (normalized.masteringDetails) {
      parts.push(`💽 ${normalized.masteringDetails}`);
    }
    if (normalized.moodTags && normalized.moodTags.length > 0) {
      parts.push(`🏷️ ${normalized.moodTags.slice(0, 3).join(', ')}`);
    }
    if (normalized.venueYear) {
      parts.push(`🏛️ ${normalized.venueYear}`);
    }
    if (normalized.notes && parts.length === 0) {
      const truncated = normalized.notes.length > 40 ? normalized.notes.slice(0, 37) + '...' : normalized.notes;
      parts.push(`📝 ${truncated}`);
    }

    return parts.length > 0 ? parts.join(' | ') : 'Chưa có ghi chú';
  }

  function mergeTrackAnnotations(existingMap, incomingMap) {
    const merged = {};
    let addedCount = 0;
    let updatedCount = 0;

    if (existingMap && typeof existingMap === 'object') {
      for (const [key, val] of Object.entries(existingMap)) {
        if (val && typeof val === 'object') {
          merged[key] = normalizeTrackAnnotation(val);
        }
      }
    }

    if (incomingMap && typeof incomingMap === 'object') {
      for (const [key, val] of Object.entries(incomingMap)) {
        if (!val || typeof val !== 'object') continue;
        const normalizedIncoming = normalizeTrackAnnotation(val);
        if (!merged[key]) {
          merged[key] = normalizedIncoming;
          addedCount++;
        } else {
          const existingTime = Date.parse(merged[key].updatedAt) || 0;
          const incomingTime = Date.parse(normalizedIncoming.updatedAt) || 0;
          if (incomingTime >= existingTime) {
            merged[key] = normalizedIncoming;
            updatedCount++;
          }
        }
      }
    }

    return {
      merged,
      addedCount,
      updatedCount,
      totalCount: Object.keys(merged).length
    };
  }

  function filterTracksByAnnotationQuery(tracks, annotationsMap, query) {
    if (!Array.isArray(tracks)) return [];
    if (!query || typeof query !== 'string' || !query.trim()) {
      return [...tracks];
    }

    const q = query.trim().toLowerCase();
    const map = annotationsMap && typeof annotationsMap === 'object' ? annotationsMap : {};
    const scoreMatch = q.match(/^score\s*([><]=?|=)\s*(\d+)$/);

    return tracks.filter(track => {
      if (!track) return false;
      const key = buildTrackAnnotationKey(track);
      const ann = map[key] || map[track.id];
      if (!ann) return false;

      if (scoreMatch) {
        const op = scoreMatch[1];
        const targetScore = Number(scoreMatch[2]);
        const currentScore = Number(ann.audiophileScore) || 0;
        if (op === '>=') return currentScore >= targetScore;
        if (op === '>') return currentScore > targetScore;
        if (op === '<=') return currentScore <= targetScore;
        if (op === '<') return currentScore < targetScore;
        if (op === '=') return currentScore === targetScore;
      }

      const notes = (ann.notes || '').toLowerCase();
      const gear = (ann.gearRecommendation || '').toLowerCase();
      const mastering = (ann.masteringDetails || '').toLowerCase();
      const venue = (ann.venueYear || '').toLowerCase();
      const tags = Array.isArray(ann.moodTags) ? ann.moodTags.join(' ').toLowerCase() : '';

      return notes.includes(q) || gear.includes(q) || mastering.includes(q) || venue.includes(q) || tags.includes(q);
    });
  }

  function calculateAudioMemoryFootprint(activeTracksCount, cachedSlicesCount, options = {}) {
    const tCount = Math.max(0, Number(activeTracksCount) || 0);
    const cCount = Math.max(0, Number(cachedSlicesCount) || 0);
    const avgTrackBytes = Number(options.avgTrackBytes) || (10 * 1024 * 1024); // 10MB approx
    const sliceBytes = Number(options.sliceBytes) || (1024 * 1024); // 1MB per slice

    const totalEstimatedBytes = (tCount * avgTrackBytes) + (cCount * sliceBytes);
    const totalMb = Math.round((totalEstimatedBytes / (1024 * 1024)) * 10) / 10;

    let pressureTier = 'optimal';
    if (totalMb > 160) {
      pressureTier = 'critical';
    } else if (totalMb > 70) {
      pressureTier = 'elevated';
    }

    return {
      activeTracksCount: tCount,
      cachedSlicesCount: cCount,
      totalMb,
      pressureTier,
      isLowPressure: pressureTier === 'optimal'
    };
  }

  // Pha A — Động Cơ Mô Phỏng Không Gian Phòng & Xung Lực Tai Nghe Audiophile (Room Acoustics & IR Convolver Engine)
  const ROOM_ACOUSTIC_PROFILES = {
    bypass: {
      id: 'bypass',
      name: 'Bypass (Trực tiếp)',
      badge: 'BIT-PERFECT',
      rt60: 0,
      preDelayMs: 0,
      damping: 1.0,
      description: 'Âm thanh nguyên bản không gian phòng, giữ nguyên Bit-Perfect'
    },
    studio: {
      id: 'studio',
      name: 'Studio Control Room',
      badge: 'STUDIO',
      rt60: 0.28,
      preDelayMs: 8,
      damping: 0.75,
      description: 'Phòng thu tiêu âm chuẩn studio, âm hình cận cảnh sắc nét và kiểm soát phân rã chặt chẽ'
    },
    jazz_club: {
      id: 'jazz_club',
      name: 'Jazz Club Intimate',
      badge: 'JAZZ CLUB',
      rt60: 0.72,
      preDelayMs: 14,
      damping: 0.55,
      description: 'Không gian ấm cúng câu lạc bộ nhạc Jazz, âm thanh mộc mạc giàu nhạc tính'
    },
    concert_hall: {
      id: 'concert_hall',
      name: 'Symphony Concert Hall',
      badge: 'HALL',
      rt60: 1.85,
      preDelayMs: 24,
      damping: 0.35,
      description: 'Thính phòng giao hưởng tráng lệ, không gian âm thanh 3D sâu thẳm và âm hình mở rộng'
    },
    cathedral: {
      id: 'cathedral',
      name: 'Sacred Cathedral',
      badge: 'CATHEDRAL',
      rt60: 3.20,
      preDelayMs: 36,
      damping: 0.20,
      description: 'Đại giáo đường nguy nga, trường phản xạ âm thanh dày đặc vang vọng đa tầng'
    },
    vinyl_lounge: {
      id: 'vinyl_lounge',
      name: 'Audiophile Vinyl Lounge',
      badge: 'VINYL',
      rt60: 0.45,
      preDelayMs: 10,
      damping: 0.65,
      description: 'Phòng nghe đĩa than lót thảm len và gỗ sồi, tán âm ấm áp, giảm thiểu độ chói gắt'
    },
    chamber_music: {
      id: 'chamber_music',
      name: 'Chamber Music Salon',
      badge: 'CHAMBER',
      rt60: 1.25,
      preDelayMs: 18,
      damping: 0.45,
      description: 'Salon thính phòng bán cổ điển cho nhạc hòa tấu tứ tấu đàn dây và piano'
    }
  };

  function getRoomAcousticProfile(key) {
    if (!key || typeof key !== 'string') return ROOM_ACOUSTIC_PROFILES.bypass;
    return ROOM_ACOUSTIC_PROFILES[key] || ROOM_ACOUSTIC_PROFILES.bypass;
  }

  function listRoomAcousticProfiles() {
    return Object.values(ROOM_ACOUSTIC_PROFILES);
  }

  function clampAcousticWet(value, fallback = 0.2) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.min(1, num));
  }

  function calculateAcousticWetDry(profileKeyOrWet, wetLevel) {
    let profileKey = 'studio';
    let wet = 0.2;
    if (typeof profileKeyOrWet === 'string') {
      profileKey = profileKeyOrWet;
      wet = clampAcousticWet(wetLevel, 0.2);
    } else {
      wet = clampAcousticWet(profileKeyOrWet, 0.2);
    }
    if (profileKey === 'bypass') {
      return { dryGain: 1, wetGain: 0, wetLevel: 0 };
    }
    const angle = wet * (Math.PI / 2);
    const dryGain = Math.cos(angle);
    const wetGain = Math.sin(angle);
    return { dryGain, wetGain, wetLevel: wet };
  }

  function formatAcousticSummary(profileKey, wetLevel) {
    const profile = getRoomAcousticProfile(profileKey);
    if (profile.id === 'bypass') return 'Trực tiếp (Bit-Perfect)';
    const wetPct = Math.round(clampAcousticWet(wetLevel, 0.2) * 100);
    return `${profile.name} · ${wetPct}% Ướt · RT60 ${profile.rt60}s`;
  }

  function generateImpulseResponse(profileKey, sampleRate = 44100, options = {}) {
    const profile = getRoomAcousticProfile(profileKey);
    if (profile.id === 'bypass') return null;

    const rate = Math.max(8000, Math.min(768000, Number(sampleRate) || 44100));
    const rt60 = profile.rt60 || 0.5;
    const preDelaySamples = Math.round(((profile.preDelayMs || 10) / 1000) * rate);
    const lengthSamples = Math.min(Math.round(rt60 * rate * 1.2), rate * 5);
    const totalSamples = preDelaySamples + lengthSamples;

    const left = new Float32Array(totalSamples);
    const right = new Float32Array(totalSamples);

    const tauSamples = (rt60 * rate) / 6.907755;
    const damping = profile.damping || 0.5;

    const earlyReflEnd = Math.min(lengthSamples, Math.round(0.08 * rate));
    const seed = Number(options.seed) || 1337;
    let rnd = seed;
    const nextRandom = () => {
      rnd = (rnd * 1664525 + 1013904223) % 4294967296;
      return rnd / 4294967296;
    };

    let leftLp = 0;
    let rightLp = 0;
    const lpAlpha = Math.max(0.1, Math.min(0.95, 1 - damping * 0.7));

    for (let i = 0; i < lengthSamples; i++) {
      const idx = preDelaySamples + i;
      const decay = Math.exp(-i / tauSamples);

      const rawLeft = (nextRandom() * 2 - 1) * decay;
      const rawRight = (nextRandom() * 2 - 1) * decay;

      leftLp = leftLp + lpAlpha * (rawLeft - leftLp);
      rightLp = rightLp + lpAlpha * (rawRight - rightLp);

      let earlyBoostL = 1.0;
      let earlyBoostR = 1.0;
      if (i < earlyReflEnd && i % 47 === 0) earlyBoostL += 2.2;
      if (i < earlyReflEnd && i % 53 === 0) earlyBoostR += 2.2;

      left[idx] = leftLp * earlyBoostL;
      right[idx] = rightLp * earlyBoostR;
    }

    let maxPeak = 0;
    for (let i = 0; i < totalSamples; i++) {
      const absL = Math.abs(left[i]);
      const absR = Math.abs(right[i]);
      if (absL > maxPeak) maxPeak = absL;
      if (absR > maxPeak) maxPeak = absR;
    }
    if (maxPeak > 0) {
      const scale = 0.7 / maxPeak;
      for (let i = 0; i < totalSamples; i++) {
        left[i] *= scale;
        right[i] *= scale;
      }
    }

    return {
      sampleRate: rate,
      channels: 2,
      length: totalSamples,
      duration: totalSamples / rate,
      left,
      right
    };
  }

  function calculateAdaptiveRoomWetDry(roomProfile, trackEnergy, userWet = 0.2) {
    const profile = getRoomAcousticProfile(typeof roomProfile === 'string' ? roomProfile : ((roomProfile && roomProfile.id) || 'bypass'));
    const baseWet = clampAcousticWet(userWet, 0.2);
    if (profile.id === 'bypass' || baseWet <= 0) {
      return { wet: 0, dry: 1.0, wetGain: 0, dryGain: 1.0, rawWet: 0, profile: profile.id, isAdapted: false };
    }

    let adaptiveMultiplier = 1.0;
    if (trackEnergy && typeof trackEnergy === 'object') {
      const bassEnergy = Number(trackEnergy.bass) || 0;
      const crestFactor = Number(trackEnergy.crestFactor) || 10;
      if (bassEnergy > 0.75) {
        adaptiveMultiplier *= 0.85;
      }
      if (crestFactor >= 14) {
        adaptiveMultiplier = Math.min(1.15, adaptiveMultiplier * 1.1);
      }
    }

    const adaptedWet = clampAcousticWet(baseWet * adaptiveMultiplier, baseWet);
    const gains = calculateAcousticWetDry(profile.id, adaptedWet);
    return {
      wet: gains.wetGain,
      dry: gains.dryGain,
      wetGain: gains.wetGain,
      dryGain: gains.dryGain,
      rawWet: Number(adaptedWet.toFixed(3)),
      profile: profile.id,
      isAdapted: Math.abs(adaptedWet - baseWet) > 0.005
    };
  }

  function scheduleMultiTrackPreload(queue, currentIndex, options = {}) {
    if (!Array.isArray(queue) || queue.length === 0 || typeof currentIndex !== 'number' || currentIndex < 0 || currentIndex >= queue.length) {
      return {
        pipeline: [],
        totalEstimatedBytes: 0,
        networkTier: 'offline',
        allowedConcurrency: 0,
        timestamp: Date.now()
      };
    }

    const networkType = String(options.networkType || '4g').toLowerCase();
    const isSaveData = Boolean(options.saveData);
    const lookaheadCount = Math.max(1, Math.min(5, Number(options.lookaheadCount) || 3));
    const defaultSliceBytes = Number(options.sliceBytes) || (1024 * 1024);
    const dsdSliceBytes = Number(options.dsdSliceBytes) || (3 * 1024 * 1024);

    let networkTier = 'high-bandwidth';
    let allowedConcurrency = 2;

    if (isSaveData) {
      networkTier = 'constrained';
      allowedConcurrency = 1;
    } else if (networkType === 'slow-2g' || networkType === '2g') {
      networkTier = 'low-bandwidth';
      allowedConcurrency = 1;
    } else if (networkType === '3g') {
      networkTier = 'standard';
      allowedConcurrency = 1;
    } else if (networkType === 'offline') {
      networkTier = 'offline';
      allowedConcurrency = 0;
    } else {
      networkTier = 'high-bandwidth';
      allowedConcurrency = 2;
    }

    const pipeline = [];
    let totalEstimatedBytes = 0;

    for (let offset = 1; offset <= lookaheadCount; offset++) {
      const targetIndex = currentIndex + offset;
      if (targetIndex >= queue.length) break;
      const track = queue[targetIndex];
      if (!track) continue;

      const trackId = String(track.id || `track-${targetIndex}`);
      const title = String(track.title || 'Unknown');
      const artist = String(track.artist || UNKNOWN_ARTIST);
      const isDsd = Boolean(track.isDsd || (track.name && /\.(dsf|dff)$/i.test(track.name)));

      let priority = 'low';
      let preloadType = 'metadata';
      let estimatedBytes = 8192;
      let reason = '';

      if (networkTier === 'offline') {
        preloadType = 'skip';
        estimatedBytes = 0;
        reason = 'Ngoại tuyến, không thể tải trước mạng';
      } else if (isSaveData) {
        if (offset === 1) {
          priority = 'immediate';
          preloadType = 'metadata';
          estimatedBytes = 8192;
          reason = 'Chế độ tiết kiệm dữ liệu: chỉ nạp trước siêu dữ liệu bài kế';
        } else {
          preloadType = 'skip';
          estimatedBytes = 0;
          reason = 'Chế độ tiết kiệm dữ liệu: bỏ qua bài xa hơn';
        }
      } else if (networkTier === 'low-bandwidth') {
        if (offset === 1) {
          priority = 'immediate';
          preloadType = 'first-slice';
          estimatedBytes = isDsd ? dsdSliceBytes : defaultSliceBytes;
          reason = 'Băng thông 2G: chỉ nạp lát đầu bài kế tiếp';
        } else if (offset === 2) {
          priority = 'medium';
          preloadType = 'metadata';
          estimatedBytes = 8192;
          reason = 'Băng thông 2G: nạp trước siêu dữ liệu bài +2';
        } else {
          preloadType = 'skip';
          estimatedBytes = 0;
          reason = 'Băng thông thấp: hạn chế tải trước';
        }
      } else if (networkTier === 'standard') {
        if (offset === 1) {
          priority = 'immediate';
          preloadType = isDsd ? 'first-slice' : (track.file && track.file.size ? 'full' : 'first-slice');
          estimatedBytes = isDsd ? dsdSliceBytes : (track.file && track.file.size ? track.file.size : defaultSliceBytes * 4);
          reason = 'Băng thông 3G: nạp bài kế tiếp chuẩn bị chuyển deck';
        } else if (offset === 2) {
          priority = 'high';
          preloadType = 'first-slice';
          estimatedBytes = isDsd ? dsdSliceBytes : defaultSliceBytes;
          reason = 'Băng thông 3G: nạp đệm lát đầu bài +2';
        } else {
          priority = 'medium';
          preloadType = 'metadata';
          estimatedBytes = 16384;
          reason = 'Băng thông 3G: nạp siêu dữ liệu & bìa bài +3';
        }
      } else {
        if (offset === 1) {
          priority = 'immediate';
          preloadType = isDsd ? 'first-slice' : 'full';
          estimatedBytes = (track.file && track.file.size) || (isDsd ? dsdSliceBytes : 25 * 1024 * 1024);
          reason = 'Băng thông cao: nạp đầy đủ bài kế tiếp cho gapless 0ms';
        } else if (offset === 2) {
          priority = 'high';
          preloadType = 'first-slice';
          estimatedBytes = isDsd ? dsdSliceBytes : defaultSliceBytes;
          reason = 'Băng thông cao: nạp trước lát đầu bài +2 vào IndexedDB';
        } else if (offset === 3) {
          priority = 'medium';
          preloadType = 'metadata';
          estimatedBytes = 32768;
          reason = 'Băng thông cao: nạp trước siêu dữ liệu & lời nhạc bài +3';
        } else {
          priority = 'low';
          preloadType = 'metadata';
          estimatedBytes = 8192;
          reason = 'Nạp siêu dữ liệu nhìn trước';
        }
      }

      totalEstimatedBytes += estimatedBytes;
      pipeline.push({
        trackIndex: targetIndex,
        trackId,
        title,
        artist,
        offset,
        priority,
        preloadType,
        estimatedBytes,
        reason
      });
    }

    return {
      pipeline,
      totalEstimatedBytes,
      networkTier,
      allowedConcurrency,
      timestamp: Date.now()
    };
  }

  function defragmentCacheDatabase(entries, activeTracks, options = {}) {
    const rawEntries = Array.isArray(entries) ? entries : [];
    const tracks = Array.isArray(activeTracks) ? activeTracks : [];
    const maxAgeMs = Number(options.maxAgeMs) || (7 * 24 * 60 * 60 * 1000);
    const now = Number(options.now) || Date.now();

    const activeTrackIds = new Set();
    const activeUrls = new Set();
    const activeTitles = new Set();

    for (const t of tracks) {
      if (!t) continue;
      if (t.id) activeTrackIds.add(String(t.id));
      const hk = historyTrackKey(t);
      if (hk) activeTrackIds.add(hk);
      if (t.source && t.remoteId) activeTrackIds.add(String(t.source) + ':' + String(t.remoteId));
      if (t.url) activeUrls.add(String(t.url));
      if (t.title) activeTitles.add(metadataKey(t.title));
    }

    const orphanedKeys = [];
    const validEntries = [];
    let reclaimableBytes = 0;
    let validBytes = 0;

    for (const entry of rawEntries) {
      if (!entry) continue;
      const key = String(entry.key || entry.id || '');
      const size = Number(entry.size || entry.byteLength || (entry.blob && entry.blob.size) || 0);
      const timestamp = Number(entry.lastAccessedAt || entry.savedAt || entry.timestamp || entry.cachedAt || 0);

      const isExpired = timestamp > 0 && (now - timestamp > maxAgeMs);
      let isReferenced = false;

      if (entry.trackId && activeTrackIds.has(String(entry.trackId))) {
        isReferenced = true;
      } else if (entry.url && activeUrls.has(String(entry.url))) {
        isReferenced = true;
      } else if (key && (activeTrackIds.has(key) || activeUrls.has(key))) {
        isReferenced = true;
      } else if (entry.title && activeTitles.has(metadataKey(entry.title))) {
        isReferenced = true;
      }

      if (!isReferenced || isExpired) {
        orphanedKeys.push(key);
        reclaimableBytes += size;
      } else {
        validEntries.push(entry);
        validBytes += size;
      }
    }

    const totalEntries = rawEntries.length;
    const reclaimableCount = orphanedKeys.length;
    const validCount = validEntries.length;
    const fragmentationRatio = totalEntries > 0 ? Number((reclaimableCount / totalEntries).toFixed(4)) : 0;
    const integrityScore = totalEntries > 0 ? Math.round((validCount / totalEntries) * 100) : 100;

    const formattedReclaim = formatStorageBytes(reclaimableBytes);
    let summary = '';
    if (reclaimableCount > 0) {
      summary = `Phát hiện ${reclaimableCount} lát rác (${formattedReclaim.formatted}), độ toàn vẹn ${integrityScore}%`;
    } else {
      summary = `Bộ đệm IndexedDB tối ưu (độ toàn vẹn ${integrityScore}%, ${validCount} mục hợp lệ)`;
    }

    return {
      orphanedKeys,
      reclaimableCount,
      reclaimableBytes,
      validCount,
      validBytes,
      totalEntries,
      fragmentationRatio,
      integrityScore,
      summary
    };
  }

  function calculatePreloadReadiness(nextTrack, standbyAudio, options = {}) {
    if (!nextTrack) {
      return {
        readinessScore: 0,
        status: 'unbuffered',
        gaplessFeasible: false,
        bufferedSeconds: 0,
        label: 'Không có bài chờ'
      };
    }

    let bufferedSeconds = 0;
    try {
      if (standbyAudio && standbyAudio.buffered && standbyAudio.buffered.length > 0) {
        const end = standbyAudio.buffered.end(standbyAudio.buffered.length - 1);
        const start = standbyAudio.buffered.start(0);
        bufferedSeconds = Math.max(0, end - start);
      }
    } catch (_) {
      bufferedSeconds = 0;
    }
    if (typeof options.lookaheadSeconds === 'number' && options.lookaheadSeconds > bufferedSeconds) {
      bufferedSeconds = options.lookaheadSeconds;
    }

    const readyState = standbyAudio ? (Number(standbyAudio.readyState) || 0) : 0;
    const hasCachedBlob = Boolean(nextTrack.file || nextTrack.blob || nextTrack.firstSliceCached || options.firstSliceCached);

    let score = 0;
    if (hasCachedBlob) score += 40;

    if (readyState >= 4) {
      score += 40;
    } else if (readyState === 3) {
      score += 30;
    } else if (readyState === 2) {
      score += 15;
    } else if (readyState === 1) {
      score += 5;
    }

    if (bufferedSeconds >= 15) {
      score += 20;
    } else if (bufferedSeconds >= 10) {
      score += 15;
    } else if (bufferedSeconds >= 5) {
      score += 10;
    } else if (bufferedSeconds > 0) {
      score += 5;
    }

    if (options.isOffline && !hasCachedBlob) {
      score = Math.max(0, score - 50);
    }
    if (options.networkType === '2g' || options.networkType === 'slow-2g') {
      score = Math.max(0, score - 10);
    }

    score = Math.max(0, Math.min(100, Math.round(score)));

    let status = 'unbuffered';
    let label = 'Chưa nạp đệm';

    if (score >= 85) {
      status = 'instant';
      label = `Sẵn sàng phát 0 ms (${score}%)`;
    } else if (score >= 50) {
      status = 'buffered';
      label = `Đã đệm đủ (${bufferedSeconds.toFixed(1)}s)`;
    } else if (score >= 20) {
      status = 'streaming';
      label = `Đang nạp luồng (${score}%)`;
    } else {
      status = 'unbuffered';
      label = 'Chưa nạp đệm';
    }

    const gaplessFeasible = score >= 70;

    return {
      readinessScore: score,
      status,
      gaplessFeasible,
      bufferedSeconds,
      label
    };
  }

  function formatPreloadReadinessBadge(readiness) {
    if (!readiness || typeof readiness !== 'object') {
      return {
        text: 'Chưa đệm',
        colorClass: 'text-zinc-400 bg-zinc-800/80 border-zinc-700',
        isReady: false
      };
    }

    const status = readiness.status || 'unbuffered';
    const isReady = Boolean(readiness.gaplessFeasible || status === 'instant');

    switch (status) {
      case 'instant':
        return {
          text: `Gapless: ${readiness.label || 'Sẵn sàng 100%'}`,
          colorClass: 'text-emerald-300 bg-emerald-400/10 border-emerald-400/30',
          isReady: true
        };
      case 'buffered':
        return {
          text: `Đệm tốt: ${readiness.label || 'Đã nạp'}`,
          colorClass: 'text-cyan-300 bg-cyan-400/10 border-cyan-400/30',
          isReady: true
        };
      case 'streaming':
        return {
          text: `Đang nạp: ${readiness.label || 'Đang luồng'}`,
          colorClass: 'text-amber-300 bg-amber-400/10 border-amber-400/30',
          isReady: false
        };
      case 'unbuffered':
      default:
        return {
          text: 'Chưa đệm',
          colorClass: 'text-zinc-400 bg-zinc-800/80 border-zinc-700',
          isReady: false
        };
    }
  }

  // ── Pha E — Album Sequential Playback vs Songs Random Shuffle ──

  /**
   * Resolves the album playback queue when a track inside an album is clicked.
   * Returns currentTrack, clickedIndex, and remainingTracks strictly after clickedIndex
   * in order from top to bottom.
   *
   * @param {string|number|object} clickedTrackId - Identifier or track object of the clicked track
   * @param {Array<object>} albumTracks - Array of album tracks in sequential order
   * @param {object} [options={}] - Optional configurations
   * @returns {{ currentTrack: object|null, clickedIndex: number, remainingTracks: Array<object>, remainingTrackIds: Array<string|number> }}
   */
  function resolveAlbumPlaybackQueue(clickedTrackId, albumTracks, options = {}) {
    const list = Array.isArray(albumTracks) ? albumTracks : [];
    if (!list.length) {
      return {
        currentTrack: null,
        clickedIndex: -1,
        remainingTracks: [],
        remainingTrackIds: []
      };
    }

    const targetId = clickedTrackId && typeof clickedTrackId === 'object'
      ? (clickedTrackId.id != null ? clickedTrackId.id : (clickedTrackId._id != null ? clickedTrackId._id : (clickedTrackId.trackId != null ? clickedTrackId.trackId : clickedTrackId)))
      : clickedTrackId;

    const clickedIndex = list.findIndex(track => {
      if (!track) return false;
      const tid = typeof track === 'object'
        ? (track.id != null ? track.id : (track._id != null ? track._id : (track.trackId != null ? track.trackId : track)))
        : track;
      return tid != null && targetId != null && String(tid) === String(targetId);
    });

    if (clickedIndex < 0) {
      return {
        currentTrack: null,
        clickedIndex: -1,
        remainingTracks: [],
        remainingTrackIds: []
      };
    }

    const currentTrack = list[clickedIndex] || null;
    const remainingTracks = list.slice(clickedIndex + 1);
    const remainingTrackIds = remainingTracks.map(t => {
      if (!t) return null;
      return typeof t === 'object' && t ? (t.id != null ? t.id : (t._id != null ? t._id : (t.trackId != null ? t.trackId : t))) : t;
    });

    return {
      currentTrack,
      clickedIndex,
      remainingTracks,
      remainingTrackIds
    };
  }

  /**
   * Enforces sequential progression in album track order.
   * direction > 0 moves downwards (forward), direction < 0 moves upwards (backward).
   * Handles boundaries and repeat:
   *   repeat: 0 (stops at end)
   *   repeat: 1 (loops album)
   *   repeat: 2 (repeats current)
   *
   * @param {string|number|object} currentTrackId - Current track ID or object
   * @param {Array<object>} tracks - Sequential album tracks
   * @param {number} [direction=1] - Direction (+1 forward, -1 backward)
   * @param {object|number} [options={}] - Options object or repeat number
   * @returns {{ track: object|null, index: number, isEnd: boolean, isStart: boolean }}
   */
  function resolveNextSequentialTrack(currentTrackId, tracks, direction = 1, options = {}) {
    const list = Array.isArray(tracks) ? tracks : [];
    if (!list.length) {
      return {
        track: null,
        index: -1,
        isEnd: true,
        isStart: true
      };
    }

    const repeatMode = typeof options === 'number'
      ? options
      : Number((options && options.repeat != null) ? options.repeat : 0);
    const repeat = Number.isFinite(repeatMode) ? repeatMode : 0;
    const dir = Number(direction) >= 0 ? 1 : -1;
    const clamp = Boolean(options && typeof options === 'object' && options.clamp);

    const targetId = currentTrackId && typeof currentTrackId === 'object'
      ? (currentTrackId.id != null ? currentTrackId.id : (currentTrackId._id != null ? currentTrackId._id : (currentTrackId.trackId != null ? currentTrackId.trackId : currentTrackId)))
      : currentTrackId;

    const currentIndex = list.findIndex(track => {
      if (!track) return false;
      const tid = typeof track === 'object'
        ? (track.id != null ? track.id : (track._id != null ? track._id : (track.trackId != null ? track.trackId : track)))
        : track;
      return tid != null && targetId != null && String(tid) === String(targetId);
    });

    // repeat: 2 -> repeats current track
    if (repeat === 2) {
      const idx = currentIndex >= 0 ? currentIndex : 0;
      return {
        track: list[idx] || null,
        index: idx,
        isEnd: false,
        isStart: false
      };
    }

    // Current track not found in album tracks list
    if (currentIndex < 0) {
      const fallbackIdx = dir > 0 ? 0 : list.length - 1;
      return {
        track: list[fallbackIdx] || null,
        index: fallbackIdx,
        isEnd: dir > 0 ? list.length <= 1 : false,
        isStart: dir < 0 ? list.length <= 1 : true
      };
    }

    const nextIndex = currentIndex + dir;

    // Moving forward past end
    if (dir > 0 && nextIndex >= list.length) {
      if (repeat === 1) {
        // repeat: 1 -> loops album
        return {
          track: list[0] || null,
          index: 0,
          isEnd: false,
          isStart: false
        };
      }
      // repeat: 0 -> stops at end
      return {
        track: clamp ? list[list.length - 1] : null,
        index: clamp ? list.length - 1 : -1,
        isEnd: true,
        isStart: false
      };
    }

    // Moving backward past start
    if (dir < 0 && nextIndex < 0) {
      if (repeat === 1) {
        // repeat: 1 -> loops album
        const lastIdx = list.length - 1;
        return {
          track: list[lastIdx] || null,
          index: lastIdx,
          isEnd: false,
          isStart: false
        };
      }
      // repeat: 0 -> stops at start
      return {
        track: clamp ? list[0] : null,
        index: clamp ? 0 : -1,
        isEnd: false,
        isStart: true
      };
    }

    // Normal progression within bounds
    return {
      track: list[nextIndex] || null,
      index: nextIndex,
      isEnd: nextIndex === list.length - 1,
      isStart: nextIndex === 0
    };
  }

  /**
   * Returns true if playbackContext indicates sequential album playback should be enforced,
   * false otherwise (e.g. for songs list, playlist, or random shuffle).
   *
   * @param {object|null} playbackContext - Current playback context
   * @returns {boolean}
   */
  function shouldEnforceSequentialPlayback(playbackContext) {
    if (!playbackContext || typeof playbackContext !== 'object') return false;
    const type = String(playbackContext.type || '').trim().toLowerCase();
    return type === 'album';
  }

  /**
   * Formats playback context summary string.
   * e.g. "Album [Name] · Phát tuần tự bài 2/10" or "Danh sách bài hát · Tự do"
   *
   * @param {object|null} playbackContext - Current playback context
   * @param {object|null} [currentTrack=null] - Currently playing track
   * @param {object} [options={}] - Options (e.g. useBrackets)
   * @returns {string}
   */
  function formatPlaybackContextSummary(playbackContext, currentTrack = null, options = {}) {
    if (!playbackContext || typeof playbackContext !== 'object' || !shouldEnforceSequentialPlayback(playbackContext)) {
      if (playbackContext && typeof playbackContext === 'object' && playbackContext.name && playbackContext.type && playbackContext.type !== 'songs') {
        return `${playbackContext.name} · Tự do`;
      }
      return 'Danh sách bài hát · Tự do';
    }

    // Context is an album
    const rawName = playbackContext.name || playbackContext.album || (currentTrack && (currentTrack.album || currentTrack.albumName)) || '';
    const albumName = String(rawName).trim();
    let nameLabel = 'Album';
    if (albumName) {
      if (options.useBrackets || playbackContext.useBrackets) {
        nameLabel = albumName.startsWith('[') && albumName.endsWith(']') ? `Album ${albumName}` : `Album [${albumName}]`;
      } else {
        nameLabel = `Album ${albumName}`;
      }
    }

    // Determine total tracks
    let totalTracks = 0;
    if (Array.isArray(playbackContext.tracks)) {
      totalTracks = playbackContext.tracks.length;
    } else if (playbackContext.totalTracks != null && Number.isFinite(Number(playbackContext.totalTracks))) {
      totalTracks = Number(playbackContext.totalTracks);
    } else if (playbackContext.trackCount != null && Number.isFinite(Number(playbackContext.trackCount))) {
      totalTracks = Number(playbackContext.trackCount);
    } else if (currentTrack && currentTrack.totalTracks != null && Number.isFinite(Number(currentTrack.totalTracks))) {
      totalTracks = Number(currentTrack.totalTracks);
    }

    // Determine 1-based current track sequence number
    let currentNum = 0;
    if (playbackContext.currentIndex != null && Number.isFinite(Number(playbackContext.currentIndex)) && Number(playbackContext.currentIndex) >= 0) {
      currentNum = Number(playbackContext.currentIndex) + 1;
    } else if (playbackContext.index != null && Number.isFinite(Number(playbackContext.index)) && Number(playbackContext.index) >= 0) {
      currentNum = Number(playbackContext.index) + 1;
    } else if (currentTrack) {
      if (Array.isArray(playbackContext.tracks) && playbackContext.tracks.length) {
        const targetId = typeof currentTrack === 'object'
          ? (currentTrack.id != null ? currentTrack.id : (currentTrack._id != null ? currentTrack._id : (currentTrack.trackId != null ? currentTrack.trackId : currentTrack)))
          : currentTrack;
        const idx = playbackContext.tracks.findIndex(t => {
          if (!t) return false;
          const tid = typeof t === 'object' && t ? (t.id != null ? t.id : (t._id != null ? t._id : (t.trackId != null ? t.trackId : t))) : t;
          return tid != null && targetId != null && String(tid) === String(targetId);
        });
        if (idx >= 0) {
          currentNum = idx + 1;
        }
      }
      if (!currentNum) {
        const trackNo = currentTrack.trackNumber != null ? currentTrack.trackNumber : (currentTrack.track_no != null ? currentTrack.track_no : currentTrack.track);
        if (trackNo != null && Number.isFinite(Number(trackNo)) && Number(trackNo) > 0) {
          currentNum = Number(trackNo);
        }
      }
    }

    if (currentNum > 0 && totalTracks > 0) {
      return `${nameLabel} · Phát tuần tự bài ${currentNum}/${totalTracks}`;
    }
    if (currentNum > 0) {
      return `${nameLabel} · Phát tuần tự bài ${currentNum}`;
    }
    if (totalTracks > 0) {
      return `${nameLabel} · Phát tuần tự (${totalTracks} bài)`;
    }
    return `${nameLabel} · Phát tuần tự`;
  }

  // ── Pha C — Hệ Thống Chia Sẻ Danh Sách Phát & Đồng Bộ Hóa Đa Thiết Bị ──
  function buildShareablePlaylistPayload(playlistName, tracks, options = {}) {
    const list = Array.isArray(tracks) ? tracks : [];
    let totalDuration = 0;
    const cleanTracks = [];

    for (const t of list) {
      if (!t) continue;
      const meta = (typeof trackMetadata === 'function') ? trackMetadata(t) : t;
      const duration = Number(meta.duration || t.duration) || 0;
      totalDuration += duration;
      cleanTracks.push({
        id: String(t.id || ''),
        title: String(t.title || meta.title || t.name || 'Untitled').trim(),
        artist: String(t.artist || meta.artist || 'Unknown Artist').trim(),
        album: String(t.album || (meta.album && meta.album !== 'Unknown Album' ? meta.album : '')).trim(),
        duration: Math.round(duration),
        format: String(t.format || 'FLAC').toUpperCase(),
        sampleRate: Number(t.sampleRate) || 44100,
        bitDepth: Number(t.bitDepth) || 16
      });
    }

    const name = String(playlistName || options.name || 'Danh sách phát Nocturne').trim() || 'Danh sách phát Nocturne';
    const playlistBundle = {
      version: 1,
      app: 'nocturne',
      type: 'playlist',
      createdAt: options.createdAt || new Date().toISOString(),
      name,
      description: String(options.description || 'Được chia sẻ từ Nocturne Audiophile Web Player').trim(),
      trackCount: cleanTracks.length,
      totalDuration: Object.is(Math.round(totalDuration), -0) ? 0 : Math.round(totalDuration),
      tracks: cleanTracks
    };
    if (options && options.metadata !== undefined) {
      playlistBundle.metadata = canonicalizeConfigPayloadSafe(options.metadata).value;
    }
    if (options && options.sign === true) {
      return signConfigurationBundle(playlistBundle, { signedAt: playlistBundle.createdAt });
    }
    return playlistBundle;
  }

  function encodeShareablePlaylistLink(payload, baseUrl = '') {
    if (!payload || typeof payload !== 'object') return '';
    try {
      const safePayload = canonicalizeConfigPayloadSafe(payload).value;
      const jsonStr = JSON.stringify(safePayload);
      let base64 = '';
      if (typeof btoa === 'function') {
        base64 = btoa(unescape(encodeURIComponent(jsonStr)));
      } else if (typeof Buffer !== 'undefined') {
        base64 = Buffer.from(jsonStr, 'utf8').toString('base64');
      } else {
        base64 = encodeURIComponent(jsonStr);
      }
      const base = String(baseUrl || '').split('#')[0];
      return `${base}#playlist=${encodeURIComponent(base64)}`;
    } catch (_) {
      return '';
    }
  }

  function parseShareablePlaylistPayload(input) {
    if (!input || (typeof input !== 'string' && typeof input !== 'object')) {
      return { isValid: false, error: 'Dữ liệu danh sách phát rỗng hoặc không đúng định dạng.' };
    }

    let parsed = null;
    if (typeof input === 'object') {
      parsed = input;
    } else {
      let text = String(input).trim();
      if (text.includes('#playlist=')) {
        text = text.split('#playlist=')[1];
      } else if (text.startsWith('#playlist=')) {
        text = text.slice(10);
      }
      text = decodeURIComponent(text);

      try {
        parsed = JSON.parse(text);
      } catch (_) {
        try {
          let decoded = '';
          if (typeof atob === 'function') {
            decoded = decodeURIComponent(escape(atob(text)));
          } else if (typeof Buffer !== 'undefined') {
            decoded = Buffer.from(text, 'base64').toString('utf8');
          }
          parsed = JSON.parse(decoded);
        } catch (e) {
          return { isValid: false, error: 'Không thể giải mã gói dữ liệu playlist: ' + (e.message || e) };
        }
      }
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { isValid: false, error: 'Cấu trúc dữ liệu playlist không hợp lệ.' };
    }
    if (Object.prototype.hasOwnProperty.call(parsed, 'integrity') && parsed.integrity !== undefined) {
      const integrityCheck = verifyConfigurationBundle(parsed);
      if (!integrityCheck.valid) {
        return {
          isValid: false,
          signed: true,
          reason: integrityCheck.reason,
          error: 'Lỗi kiểm tra toàn vẹn gói danh sách phát (CRC32/SHA-256 checksum mismatch).'
        };
      }
    }
    if (parsed.type !== 'playlist' && !Array.isArray(parsed.tracks)) {
      return { isValid: false, error: 'Dữ liệu không phải là một danh sách phát Nocturne hợp lệ.' };
    }

    const tracks = Array.isArray(parsed.tracks) ? parsed.tracks.map(t => ({
      id: String(t.id || ''),
      title: String(t.title || t.name || 'Untitled').trim(),
      artist: String(t.artist || 'Unknown Artist').trim(),
      album: String(t.album || '').trim(),
      duration: Number(t.duration) || 0,
      format: String(t.format || 'FLAC').toUpperCase(),
      sampleRate: Number(t.sampleRate) || 44100,
      bitDepth: Number(t.bitDepth) || 16
    })) : [];

    const totalDuration = tracks.reduce((sum, t) => sum + (t.duration || 0), 0);

    return {
      isValid: true,
      playlist: {
        version: Number(parsed.version) || 1,
        app: parsed.app || 'nocturne',
        name: String(parsed.name || 'Danh sách phát chia sẻ').trim(),
        description: String(parsed.description || '').trim(),
        createdAt: parsed.createdAt || new Date().toISOString(),
        trackCount: tracks.length,
        totalDuration: Math.round(totalDuration),
        tracks
      }
    };
  }

  const M3U_AUDIO_EXT_RE = /\.(?:flac|dsf|dff|wav|mp3|m4a|alac|aiff?|aifc|aac|ogg|opus|ape|wv|wma|mka|caf|tta|mpc|tak)$/i;

  function decodeM3uPathSafe(rawPath) {
    let s = String(rawPath || '').trim();
    if (!s) return '';
    if (/^file:\/\//i.test(s)) {
      s = s.replace(/^file:\/\/(?:localhost)?/i, '');
      if (/^\/[a-zA-Z]:/.test(s)) s = s.slice(1);
    }
    if (s.indexOf('%') !== -1) {
      const safe = s.replace(/\+/g, '%2B').replace(/%(?![0-9a-fA-F]{2})/g, '%25');
      try { s = decodeURIComponent(safe); } catch (_) {}
    }
    return s.replace(/\\/g, '/');
  }

  function isEphemeralM3uUrl(value) {
    return /^(?:blob:|data:|https?:\/\/appassets\.androidplatform\.net)/i.test(String(value || '').trim());
  }

  function resolveM3uRelativePath(rawEntryPath, playlistDir) {
    const rawStr = String(rawEntryPath || '').trim();
    if (/^content:\/\//i.test(rawStr)) {
      const safRaw = decodeSafDocRelativePath(rawStr);
      if (safRaw) return safRaw;
    }
    const clean = decodeM3uPathSafe(rawEntryPath);
    if (!clean) return '';
    if (/^content:\/\//i.test(clean)) {
      const safClean = decodeSafDocRelativePath(clean);
      if (safClean) return safClean;
      return clean;
    }
    if (/^https?:\/\//i.test(clean)) return clean;
    const isAbs = clean.startsWith('/') || /^[a-zA-Z]:\//.test(clean);
    const baseDir = (!isAbs && playlistDir) ? decodeM3uPathSafe(playlistDir).replace(/\/+$/, '') : '';
    const combined = baseDir ? (baseDir + '/' + clean) : clean;
    const parts = combined.split('/');
    const stack = [];
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i];
      if (!seg || seg === '.') continue;
      if (seg === '..') {
        if (stack.length > 0 && stack[stack.length - 1] !== '..') stack.pop();
      } else {
        stack.push(seg);
      }
    }
    return (combined.startsWith('/') ? '/' : '') + stack.join('/');
  }

  function normalizePathKeyForM3u(p) {
    const resolved = resolveM3uRelativePath(p, '');
    return resolved.normalize('NFKC').toLowerCase().replace(/^\/+/, '');
  }

  function stripM3uStorageMountPrefix(normPath) {
    let p = String(normPath || '').replace(/^\/+/, '');
    if (!p) return '';
    p = p.replace(/^drive\/root:\//i, '');
    p = p.replace(/^storage\/emulated\/\d+\//, '');
    p = p.replace(/^sdcard\//, '');
    p = p.replace(/^mnt\/media_rw\/[^/]+\//, '');
    p = p.replace(/^storage\/[a-z0-9][a-z0-9._-]*\//, '');
    p = p.replace(/^[a-z]:\//, '');
    return p.replace(/^\/+/, '');
  }

  let transientM3uHints = null;
  function setM3uMatchHints(hints) {
    transientM3uHints = (hints && typeof hints === 'object') ? hints : null;
  }

  const M3U_GENERIC_FOLDERS = new Set([
    'music', 'audio', 'songs', 'tracks', 'downloads', 'download', 'library',
    'flac', 'dsd', 'wav', 'mp3', 'alac', 'aiff', 'hi-res', 'hires', 'lossless',
    'nhac', 'my drive', 'root', 'sd', 'sdcard', 'storage', 'media', 'external'
  ]);

  function matchPlaylistWithLibrary(importedTracks, libraryTracks, options = {}) {
    const activeHints = transientM3uHints;
    transientM3uHints = null;
    const imported = Array.isArray(importedTracks) ? importedTracks : [];
    const library = Array.isArray(libraryTracks) ? libraryTracks : [];
    const playlistDir = (options && typeof options.playlistDir === 'string') ? options.playlistDir : '';
    const norm = str => (typeof metadataKey === 'function' ? metadataKey(str) : String(str || '').toLowerCase().trim());
    const rawPlaylistName = (options && typeof options.playlistName === 'string') ? options.playlistName : (activeHints && typeof activeHints.playlistName === 'string' ? activeHints.playlistName : '');
    const rawFolderHint = (options && typeof options.folderHint === 'string') ? options.folderHint : (activeHints && typeof activeHints.folderHint === 'string' ? activeHints.folderHint : '');
    const playlistNameHint = rawPlaylistName ? norm(rawPlaylistName) : '';
    const folderHint = rawFolderHint ? rawFolderHint.normalize('NFKC').toLowerCase().trim() : '';

    const getTrackDisc = t => {
      if (!t || typeof t !== 'object') return null;
      const explicit = parseOrderNumber(t.discNumber != null ? t.discNumber : t.disc, null);
      if (explicit != null) return explicit;
      return extractDiscAndTrackFromPath(t).discNumber || null;
    };

    const matchedTracks = [];
    const unmatchedTracks = [];
    const libPathEntries = library.map(t => {
      if (!t) return { track: null, paths: [], fileName: '', baseName: '' };
      const rawPaths = [];
      const safRel = (typeof t.uri === 'string' && t.uri.indexOf('content://') === 0) ? decodeSafDocRelativePath(t.uri) : '';
      const cleanRemote = (typeof t.remotePath === 'string') ? t.remotePath.replace(/^\/drive\/root:\//i, '') : '';
      const pathCandidates = [t.path, t.relativePath, t.webkitRelativePath, cleanRemote, t.remotePath, safRel];
      for (let ci = 0; ci < pathCandidates.length; ci++) {
        if (!pathCandidates[ci]) continue;
        const np = normalizePathKeyForM3u(pathCandidates[ci]);
        if (np && rawPaths.indexOf(np) === -1) rawPaths.push(np);
        const sp = stripM3uStorageMountPrefix(np);
        if (sp && rawPaths.indexOf(sp) === -1) rawPaths.push(sp);
      }
      if (rawPaths.length === 0 && t.name) {
        const nameNorm = normalizePathKeyForM3u(t.name);
        if (nameNorm) rawPaths.push(nameNorm);
      }
      const primary = rawPaths[0] || normalizePathKeyForM3u(t.name) || '';
      const slash = primary.lastIndexOf('/');
      const fileName = slash >= 0 ? primary.slice(slash + 1) : primary;
      const baseName = fileName.replace(/\.[^/.]+$/, '');
      return { track: t, paths: rawPaths, fileName, baseName };
    });

    for (const item of imported) {
      if (!item) continue;
      const targetTitle = norm(item.title);
      const targetArtist = norm(item.artist);
      const targetAlbum = norm(item.album);

      let match = (item.id != null && item.id !== '') ? library.find(t => t && t.id === item.id) : null;

      let resolvedItemPath = '';
      let strippedItemPath = '';
      let itemPathCandidates = [];
      let itemSegments = [];
      let itemFileName = '';
      let itemBaseName = '';
      if (item.file) {
        resolvedItemPath = resolveM3uRelativePath(item.file, playlistDir).normalize('NFKC').toLowerCase().replace(/^\/+/, '');
        strippedItemPath = stripM3uStorageMountPrefix(resolvedItemPath);
        if (resolvedItemPath) itemPathCandidates.push(resolvedItemPath);
        if (strippedItemPath && strippedItemPath !== resolvedItemPath) itemPathCandidates.push(strippedItemPath);
        const primaryItemPath = strippedItemPath || resolvedItemPath;
        itemSegments = primaryItemPath.split('/').filter(Boolean);
        itemFileName = itemSegments.length ? itemSegments[itemSegments.length - 1] : '';
        itemBaseName = itemFileName.replace(/\.[^/.]+$/, '');
      }

      const itemDiscFromPath = item.file ? (extractDiscAndTrackFromPath({ path: strippedItemPath || resolvedItemPath, name: itemFileName }).discNumber || null) : null;
      const itemDisc = (item.discNumber != null ? parseOrderNumber(item.discNumber, null) : (item.disc != null ? parseOrderNumber(item.disc, null) : null)) || itemDiscFromPath;

      const itemParentSeg = itemSegments.length >= 2 ? itemSegments[itemSegments.length - 2] : '';
      const itemParentDiscInfo = itemParentSeg ? parseDiscSubfolderInfo(itemParentSeg) : { isDiscFolder: false, discNumber: null };
      const itemAlbumSeg = itemParentDiscInfo.isDiscFolder
        ? (itemSegments.length >= 3 ? itemSegments[itemSegments.length - 3] : '')
        : itemParentSeg;

      const hasExplicitFolderOrDiscConflict = entry => {
        if (!entry || !entry.track) return true;
        if (itemDisc != null) {
          const td = getTrackDisc(entry.track);
          if (td != null && td !== itemDisc) return true;
          if (itemDisc > 1 && td == null) return true;
        }
        if (itemSegments.length >= 2 && Array.isArray(entry.paths) && entry.paths.length > 0) {
          let sawNonGenericLibAlb = false;
          let matchedItemAlb = false;
          let matchedItemDiscDir = false;
          let sawLibDiscDir = false;
          for (let pi = 0; pi < entry.paths.length; pi++) {
            const libSegs = entry.paths[pi].split('/').filter(Boolean);
            if (libSegs.length < 2) continue;
            const libParentSeg = libSegs[libSegs.length - 2];
            const libParentDisc = parseDiscSubfolderInfo(libParentSeg);
            if (libParentDisc.isDiscFolder) {
              sawLibDiscDir = true;
              if (itemParentDiscInfo.isDiscFolder && libParentDisc.discNumber === itemParentDiscInfo.discNumber) {
                matchedItemDiscDir = true;
              }
            }
            const libAlbSeg = libParentDisc.isDiscFolder
              ? (libSegs.length >= 3 ? libSegs[libSegs.length - 3] : '')
              : libParentSeg;
            if (libAlbSeg && !M3U_GENERIC_FOLDERS.has(libAlbSeg) && !parseDiscSubfolderInfo(libAlbSeg).isDiscFolder) {
              sawNonGenericLibAlb = true;
              if (itemAlbumSeg && libAlbSeg === itemAlbumSeg) {
                matchedItemAlb = true;
              }
            }
          }
          if (itemParentDiscInfo.isDiscFolder && sawLibDiscDir && !matchedItemDiscDir) return true;
          if (itemAlbumSeg && !M3U_GENERIC_FOLDERS.has(itemAlbumSeg) && !parseDiscSubfolderInfo(itemAlbumSeg).isDiscFolder && sawNonGenericLibAlb && !matchedItemAlb) {
            return true;
          }
        }
        return false;
      };

      const scoreCandidate = (entry, suffixScore) => {
        if (!entry || !entry.track || hasExplicitFolderOrDiscConflict(entry)) return -Infinity;
        const t = entry.track;
        const meta = (typeof trackMetadata === 'function') ? trackMetadata(t) : t;
        let score = (suffixScore || 0) * 1000;
        if (itemDisc != null && getTrackDisc(t) === itemDisc) score += 200;
        const trackAlbNorm = norm(meta.album || t.album);
        if (targetAlbum && trackAlbNorm === targetAlbum) score += 100;
        if (playlistNameHint && (trackAlbNorm === playlistNameHint || entry.paths.some(p => p.indexOf(playlistNameHint) !== -1))) {
          score += 60;
        }
        if (folderHint && entry.paths.some(p => p.indexOf(folderHint) !== -1)) {
          score += 50;
        }
        const trackArtNorm = norm(meta.artist || t.artist);
        if (targetArtist && targetArtist !== 'unknown artist' && trackArtNorm === targetArtist) {
          score += 40;
        }
        const trackTitleNorm = norm(meta.title || t.name);
        if (targetTitle && trackTitleNorm === targetTitle) {
          score += 20;
        }
        return score;
      };

      const pickUniqueBest = scoredItems => {
        let bestScore = -Infinity;
        let secondScore = -Infinity;
        let bestTrack = null;
        for (let si = 0; si < scoredItems.length; si++) {
          const cur = scoredItems[si];
          if (!cur || !cur.track || cur.score === -Infinity) continue;
          if (cur.track === bestTrack) {
            if (cur.score > bestScore) bestScore = cur.score;
            continue;
          }
          if (cur.score > bestScore) {
            secondScore = bestScore;
            bestScore = cur.score;
            bestTrack = cur.track;
          } else if (cur.score > secondScore) {
            secondScore = cur.score;
          }
        }
        if (bestTrack && bestScore > -Infinity && (secondScore === -Infinity || bestScore > secondScore)) {
          return bestTrack;
        }
        return null;
      };

      if (!match && item.file) {
        if (itemPathCandidates.length > 0) {
          const exactHit = libPathEntries.find(e => e.track && e.paths.some(p => itemPathCandidates.indexOf(p) !== -1));
          if (exactHit && !hasExplicitFolderOrDiscConflict(exactHit)) match = exactHit.track;
        }
        if (!match && itemSegments.length >= 2) {
          let bestSuffix = 0;
          const suffixCandidates = [];
          for (let i = 0; i < libPathEntries.length; i++) {
            const entry = libPathEntries[i];
            if (!entry.track) continue;
            let entryMaxCommon = 0;
            for (let pi = 0; pi < entry.paths.length; pi++) {
              const libSegs = entry.paths[pi].split('/').filter(Boolean);
              let common = 0;
              while (
                common < itemSegments.length &&
                common < libSegs.length &&
                itemSegments[itemSegments.length - 1 - common] === libSegs[libSegs.length - 1 - common]
              ) {
                common++;
              }
              if (common > entryMaxCommon) entryMaxCommon = common;
            }
            if (entryMaxCommon >= 2) {
              if (entryMaxCommon > bestSuffix) bestSuffix = entryMaxCommon;
              suffixCandidates.push({ entry, suffixScore: entryMaxCommon });
            }
          }
          if (suffixCandidates.length > 0) {
            const scored = suffixCandidates.map(sc => ({
              track: sc.entry.track,
              score: scoreCandidate(sc.entry, sc.suffixScore)
            }));
            match = pickUniqueBest(scored);
          }
        }
        if (!match && itemFileName) {
          const fnHits = libPathEntries.filter(e => e.track && (e.fileName === itemFileName || (itemBaseName && e.baseName === itemBaseName)));
          if (fnHits.length === 1) {
            if (!hasExplicitFolderOrDiscConflict(fnHits[0])) {
              match = fnHits[0].track;
            }
          } else if (fnHits.length > 1) {
            const scoredFn = fnHits.map(e => ({ track: e.track, score: scoreCandidate(e, 0) }));
            match = pickUniqueBest(scoredFn);
          }
        }
      }

      if (!match && targetTitle) {
        const titleHits = [];
        for (let li = 0; li < libPathEntries.length; li++) {
          const entry = libPathEntries[li];
          const t = entry.track;
          if (!t || hasExplicitFolderOrDiscConflict(entry)) continue;
          const meta = (typeof trackMetadata === 'function') ? trackMetadata(t) : t;
          const title = norm(meta.title || t.name);
          const artist = norm(meta.artist);
          if (title === targetTitle) {
            if (!targetArtist || targetArtist === 'unknown artist' || artist === targetArtist) {
              titleHits.push(entry);
            }
          }
        }
        if (titleHits.length === 1) {
          match = titleHits[0].track;
        } else if (titleHits.length > 1) {
          match = pickUniqueBest(titleHits.map(e => ({ track: e.track, score: scoreCandidate(e, 0) })));
        }
      }

      if (!match && targetTitle && targetAlbum) {
        const titleAlbHits = [];
        for (let li = 0; li < libPathEntries.length; li++) {
          const entry = libPathEntries[li];
          const t = entry.track;
          if (!t || hasExplicitFolderOrDiscConflict(entry)) continue;
          const meta = (typeof trackMetadata === 'function') ? trackMetadata(t) : t;
          if (norm(meta.title || t.name) === targetTitle && norm(meta.album) === targetAlbum) {
            titleAlbHits.push(entry);
          }
        }
        if (titleAlbHits.length === 1) {
          match = titleAlbHits[0].track;
        } else if (titleAlbHits.length > 1) {
          match = pickUniqueBest(titleAlbHits.map(e => ({ track: e.track, score: scoreCandidate(e, 0) })));
        }
      }

      if (match) {
        matchedTracks.push({ imported: item, local: match });
      } else {
        unmatchedTracks.push(item);
      }
    }

    const total = imported.length;
    const matchedCount = matchedTracks.length;
    const matchRate = total > 0 ? Math.round((matchedCount / total) * 1000) / 10 : 0;
    const summary = total > 0
      ? `Đã khớp ${matchedCount}/${total} bài (${matchRate}%) trong thư viện của bạn`
      : 'Danh sách bài hát rỗng';

    return {
      matchedTracks,
      unmatchedTracks,
      matchedCount,
      totalCount: total,
      matchRate,
      summary
    };
  }

  function exportPlaylistM3u8(playlistName, tracks, options = {}) {
    const list = Array.isArray(tracks) ? tracks : [];
    const lines = [];
    lines.push('#EXTM3U');
    lines.push('#EXTENC:UTF-8');
    const name = String(playlistName || options.name || 'Nocturne Playlist').trim();
    lines.push(`#PLAYLIST:${name}`);

    for (const t of list) {
      if (!t) continue;
      const meta = (typeof trackMetadata === 'function') ? trackMetadata(t) : t;
      const duration = Math.round(Number(meta.duration || t.duration) || -1);
      const title = String(t.title || meta.title || t.name || 'Untitled').trim();
      const artist = String(t.artist || meta.artist || 'Unknown Artist').trim();
      const album = String(t.album || (meta.album && meta.album !== 'Unknown Album' && meta.album !== UNKNOWN_ALBUM ? meta.album : '')).trim();
      const format = String(t.format || '').toUpperCase();
      const rawDisc = t.discNumber != null ? parseOrderNumber(t.discNumber, null) : (t.disc != null ? parseOrderNumber(t.disc, null) : null);
      const pathOrder = (typeof extractDiscAndTrackFromPath === 'function') ? extractDiscAndTrackFromPath(t) : { discNumber: null };
      const discNo = (rawDisc != null && rawDisc > 0) ? rawDisc : (meta.discNumber || pathOrder.discNumber || null);

      lines.push(`#EXTINF:${duration},${artist} - ${title}`);
      if (album && album !== 'Unknown Album' && album !== UNKNOWN_ALBUM) lines.push(`#EXTALBUM:${album}`);
      if (discNo != null && discNo > 0) lines.push(`#EXTDISC:${discNo}`);
      if (format) lines.push(`#EXTFORMAT:${format}`);
      if (t.id) lines.push(`#EXTID:${t.id}`);

      const cleanRemote = (typeof t.remotePath === 'string' && t.remotePath.trim())
        ? t.remotePath.trim().replace(/^\/drive\/root:\//i, '')
        : '';
      const fileRel = (t.file && typeof t.file === 'object')
        ? (t.file.relativePath || t.file.webkitRelativePath || '')
        : '';
      const safRel = (typeof t.uri === 'string' && t.uri.indexOf('content://') === 0)
        ? decodeSafDocRelativePath(t.uri)
        : '';
      const candidates = [
        t.relativePath,
        t.webkitRelativePath,
        fileRel,
        cleanRemote,
        (!isEphemeralM3uUrl(t.path) ? t.path : ''),
        safRel,
        (!isEphemeralM3uUrl(t.url) ? t.url : ''),
        (t.file && typeof t.file === 'object' ? t.file.name : (typeof t.file === 'string' && !isEphemeralM3uUrl(t.file) ? t.file : '')),
        t.name
      ];
      let pathOrUrl = '';
      for (let ci = 0; ci < candidates.length; ci++) {
        const cand = String(candidates[ci] || '').trim();
        if (cand && !isEphemeralM3uUrl(cand)) {
          pathOrUrl = cand.replace(/\\/g, '/');
          break;
        }
      }
      if (!pathOrUrl) {
        const ext = format ? format.toLowerCase() : 'flac';
        pathOrUrl = `${artist} - ${title}.${ext}`;
      }
      lines.push(pathOrUrl);
    }

    return lines.join('\n') + '\n';
  }

  function parseM3u8Playlist(m3u8Text) {
    if (!m3u8Text || typeof m3u8Text !== 'string') {
      return { isValid: false, name: '', tracks: [], error: 'Nội dung M3U8 rỗng.' };
    }
    const cleanText = m3u8Text.replace(/^\uFEFF/, '');
    const lines = cleanText.split(/\r?\n/);
    const hasExtHeader = lines.some(l => l.trim().startsWith('#EXTM3U'));
    const hasAudioPaths = lines.some(l => {
      const t = l.trim();
      return t && !t.startsWith('#') && M3U_AUDIO_EXT_RE.test(decodeM3uPathSafe(t));
    });
    if (!hasExtHeader && !hasAudioPaths) {
      return { isValid: false, name: '', tracks: [], error: 'Tệp không chứa tiêu đề #EXTM3U hợp lệ.' };
    }

    let name = 'M3U8 Playlist';
    const tracks = [];
    let currentItem = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith('#PLAYLIST:')) {
        name = line.substring(10).trim() || name;
      } else if (line.startsWith('#EXTINF:')) {
        const afterColon = line.substring(8);
        const commaIdx = afterColon.indexOf(',');
        let duration = 0;
        let info = '';
        if (commaIdx >= 0) {
          duration = Math.round(Number(afterColon.substring(0, commaIdx).trim()) || 0);
          info = afterColon.substring(commaIdx + 1).trim();
        } else {
          info = afterColon.trim();
        }

        let artist = 'Unknown Artist';
        let title = info;
        if (info.includes(' - ')) {
          const parts = info.split(' - ');
          artist = parts[0].trim();
          title = parts.slice(1).join(' - ').trim();
        }

        currentItem = {
          duration: duration > 0 ? duration : 0,
          artist,
          title,
          album: '',
          discNumber: null,
          format: 'FLAC',
          file: ''
        };
      } else if (line.startsWith('#EXTALBUM:') && currentItem) {
        currentItem.album = line.substring(10).trim();
      } else if (line.startsWith('#EXTDISC:') && currentItem) {
        currentItem.discNumber = parseOrderNumber(line.substring(9).trim(), null);
      } else if (line.startsWith('#EXTFORMAT:') && currentItem) {
        currentItem.format = line.substring(11).trim().toUpperCase();
      } else if (line.startsWith('#EXTID:') && currentItem) {
        currentItem.id = line.substring(7).trim();
      } else if (!line.startsWith('#')) {
        const normFile = decodeM3uPathSafe(line);
        const extMatch = normFile.match(/\.([a-zA-Z0-9]+)$/);
        const inferredFmt = extMatch ? extMatch[1].toUpperCase() : 'FLAC';
        const baseName = normFile.slice(normFile.lastIndexOf('/') + 1);
        if (!currentItem) {
          const parsed = (typeof parseFilenameMetadata === 'function') ? parseFilenameMetadata(baseName) : null;
          currentItem = {
            duration: 0,
            artist: (parsed && parsed.artist) || 'Unknown Artist',
            title: (parsed && parsed.title) || baseName.replace(/\.[^/.]+$/, ''),
            album: (parsed && parsed.album && parsed.album !== UNKNOWN_ALBUM) ? parsed.album : '',
            discNumber: null,
            format: inferredFmt,
            file: normFile
          };
        } else {
          currentItem.file = normFile;
          if (!currentItem.format && inferredFmt) currentItem.format = inferredFmt;
        }
        if (currentItem.discNumber == null && typeof extractDiscAndTrackFromPath === 'function') {
          currentItem.discNumber = extractDiscAndTrackFromPath({ path: normFile, name: baseName }).discNumber || null;
        }
        tracks.push(currentItem);
        currentItem = null;
      }
    }

    return {
      isValid: true,
      name,
      trackCount: tracks.length,
      tracks
    };
  }

  // ── Pha D — PWA Architecture: Audio Stream Dynamic Chunking & Resilient Cache Engine ──
  function calculateAudioChunkRanges(totalBytes, chunkSize = 512 * 1024) {
    if (!Number.isFinite(totalBytes) || totalBytes <= 0) return [];
    const validChunk = (Number.isFinite(chunkSize) && chunkSize > 0) ? Math.floor(chunkSize) : 512 * 1024;
    const ranges = [];
    let start = 0;
    let index = 0;
    while (start < totalBytes) {
      const end = Math.min(start + validChunk - 1, totalBytes - 1);
      const size = end - start + 1;
      ranges.push({
        index,
        start,
        end,
        rangeHeader: `bytes=${start}-${end}`,
        size,
        total: totalBytes
      });
      start = end + 1;
      index++;
    }
    return ranges;
  }

  function shouldCacheAudioStream(url, contentType, size, options = {}) {
    if (!url || typeof url !== 'string') return { shouldCache: false, strategy: 'bypass', reason: 'Invalid URL' };
    const lowerType = (contentType || '').toLowerCase();
    const isLive = !!options.isLive || url.includes('.m3u8') || url.includes('/live/') || lowerType.includes('application/x-mpegurl');
    if (isLive) return { shouldCache: false, strategy: 'bypass', reason: 'Live stream or HLS manifest' };

    const validSize = Number.isFinite(size) && size > 0 ? size : 0;
    const maxCacheLimit = options.maxCacheLimit || 150 * 1024 * 1024;
    if (validSize > maxCacheLimit) {
      return { shouldCache: false, strategy: 'bypass', reason: 'Size exceeds single-track cache limit' };
    }

    const chunkThreshold = options.chunkThreshold || 5 * 1024 * 1024;
    if (validSize > 0 && validSize <= chunkThreshold) {
      return { shouldCache: true, strategy: 'full-cache', reason: 'Small audio file suitable for immediate complete caching' };
    }
    return { shouldCache: true, strategy: 'range-chunk', reason: 'Large audio stream suitable for dynamic byte-range caching' };
  }

  function formatStreamChunkStatus(loadedChunks, totalChunks, cachedBytes, totalBytes) {
    const loaded = Math.max(0, Number.isInteger(loadedChunks) ? loadedChunks : 0);
    const total = Math.max(0, Number.isInteger(totalChunks) ? totalChunks : 0);
    const bytes = Math.max(0, Number.isFinite(cachedBytes) ? cachedBytes : 0);
    const totalB = Math.max(0, Number.isFinite(totalBytes) ? totalBytes : 0);

    const mb = (bytes / (1024 * 1024)).toFixed(1);
    if (total === 0) return `Bộ đệm: ${mb} MB`;
    const percent = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 0;
    if (totalB > 0) {
      const totalMb = (totalB / (1024 * 1024)).toFixed(1);
      return `Nạp đệm: ${loaded}/${total} đoạn (${mb} / ${totalMb} MB · ${percent}%)`;
    }
    return `Nạp đệm: ${loaded}/${total} đoạn (${mb} MB · ${percent}%)`;
  }

  function buildServiceWorkerCacheManifest(routes, version = 'nocturne-v3.1.1') {
    const validRoutes = Array.isArray(routes) ? routes.filter(r => typeof r === 'string' && r.trim().length > 0) : [];
    const normalized = [...new Set(validRoutes.map(r => r.trim()))];
    return {
      version: String(version || 'nocturne-v2.1.1'),
      generatedAt: Date.now(),
      routes: normalized,
      count: normalized.length
    };
  }

  // ── Pha A — Audio Engine & DSP: Audiophile Sub-Bass Transient Punch & Low-Frequency Dyn…62152 tokens truncated…length; },
      get activeTimerCount() { return activeTimers.size; },
      enqueue,
      sleep: abortableSleep,
      waitRetryAfter: abortableSleep,
      waitForSpacing,
      advanceGeneration,
      supersede: advanceGeneration,
      setGeneration,
      cancelAll,
      getGeneration: currentGen,
      getStats() {
        return {
          pendingCount: pendingQueue.length,
          inFlightCount: activeEntry ? 1 : 0,
          activeTimerCount: activeTimers.size,
          generation: currentGen(),
          completedCount,
          abortedCount,
          evictedCount
        };
      }
    };

    return queueApi;
  }

  // ==========================================================================
  // UPG-04 — CRC32 (IEEE 802.3) + SHA-256 Signed Offline PWA Config & Playlist Verifier
  // ==========================================================================
  const CRC32_IEEE_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  const CONFIG_UTF8_ENCODER = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  function encodeUtf8BytesForIntegrity(str) {
    const s = String(str != null ? str : '');
    if (CONFIG_UTF8_ENCODER) {
      return CONFIG_UTF8_ENCODER.encode(s);
    }
    const out = [];
    for (let i = 0; i < s.length; i++) {
      let code = s.charCodeAt(i);
      if (code >= 0xd800 && code <= 0xdbff && i + 1 < s.length) {
        const low = s.charCodeAt(i + 1);
        if (low >= 0xdc00 && low <= 0xdfff) {
          code = ((code - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
          i++;
        }
      }
      if (code <= 0x7f) {
        out.push(code);
      } else if (code <= 0x7ff) {
        out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      } else if (code <= 0xffff) {
        out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
      } else {
        out.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f)
        );
      }
    }
    return Uint8Array.from(out);
  }

  function computeCrc32Hex(inputBytesOrString) {
    let bytes;
    if (inputBytesOrString === null || inputBytesOrString === undefined) {
      bytes = new Uint8Array(0);
    } else if (typeof inputBytesOrString === 'string') {
      bytes = encodeUtf8BytesForIntegrity(inputBytesOrString);
    } else if (inputBytesOrString instanceof Uint8Array) {
      bytes = inputBytesOrString;
    } else if (ArrayBuffer.isView(inputBytesOrString)) {
      bytes = new Uint8Array(
        inputBytesOrString.buffer,
        inputBytesOrString.byteOffset || 0,
        inputBytesOrString.byteLength || 0
      );
    } else if (inputBytesOrString instanceof ArrayBuffer) {
      bytes = new Uint8Array(inputBytesOrString);
    } else if (Array.isArray(inputBytesOrString)) {
      bytes = Uint8Array.from(inputBytesOrString);
    } else {
      bytes = encodeUtf8BytesForIntegrity(String(inputBytesOrString));
    }

    let crc = 0xFFFFFFFF;
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      crc = CRC32_IEEE_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    const finalCrc = (crc ^ 0xFFFFFFFF) >>> 0;
    return finalCrc.toString(16).padStart(8, '0');
  }

  // ==========================================================================
  // BUG-10 — Cycle-Safe DAG-Preserving & IEEE-754 Canonical Config Sanitizer
  // ==========================================================================
  const PRUNED_OBJECT_PROP_SENTINEL = Symbol('nocturne_pruned_cycle_prop');

  function normalizeSpecialConfigNumber(num, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    if (typeof num !== 'number') return num;
    if (Object.is(num, -0)) return 0;
    if (Number.isFinite(num)) return num;

    const nonFinitePolicy = typeof opts.nonFinitePolicy === 'string'
      ? opts.nonFinitePolicy
      : 'null';
    if (nonFinitePolicy === 'zero') {
      return 0;
    }
    if (nonFinitePolicy === 'clamp') {
      if (Number.isNaN(num)) {
        const nanFb = opts.clampNan !== undefined ? Number(opts.clampNan) : 0;
        return Number.isFinite(nanFb) ? (Object.is(nanFb, -0) ? 0 : nanFb) : 0;
      }
      if (num > 0) {
        const maxFb = opts.clampMax !== undefined ? Number(opts.clampMax) : Number.MAX_SAFE_INTEGER;
        return Number.isFinite(maxFb) ? (Object.is(maxFb, -0) ? 0 : maxFb) : Number.MAX_SAFE_INTEGER;
      }
      const minFb = opts.clampMin !== undefined ? Number(opts.clampMin) : -Number.MAX_SAFE_INTEGER;
      return Number.isFinite(minFb) ? (Object.is(minFb, -0) ? 0 : minFb) : -Number.MAX_SAFE_INTEGER;
    }
    return null;
  }

  function unboxPrimitiveWrapper(val) {
    if (val === null || typeof val !== 'object') return val;
    if (val instanceof Number || val instanceof String || val instanceof Boolean) {
      return val.valueOf();
    }
    return val;
  }

  function canonicalizeConfigPayloadSafe(value, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const cyclePolicy = typeof opts.cyclePolicy === 'string' ? opts.cyclePolicy : 'omit';
    const cycleSentinel = opts.cycleSentinel !== undefined ? String(opts.cycleSentinel) : '[Circular]';
    const nonFinitePolicy = typeof opts.nonFinitePolicy === 'string' ? opts.nonFinitePolicy : 'null';
    const mapPolicy = typeof opts.mapPolicy === 'string' ? opts.mapPolicy : 'object';
    const maxDepth = Number.isFinite(Number(opts.maxDepth)) && Number(opts.maxDepth) > 0
      ? Math.max(4, Math.floor(Number(opts.maxDepth)))
      : 256;

    const ancestors = new Set();
    const completedObjects = new WeakSet();
    const stats = {
      prunedCycleCount: 0,
      cyclePaths: [],
      sharedDagReuseCount: 0,
      normalizedNegZeroCount: 0,
      normalizedNonFiniteCount: 0,
      normalizedBigIntCount: 0,
      convertedSetCount: 0,
      convertedMapCount: 0,
      convertedTypedArrayCount: 0
    };

    function handleCycleDetected(pathStr, inArray) {
      if (cyclePolicy === 'throw') {
        throw new TypeError(`Circular reference detected at ${pathStr} in configuration bundle`);
      }
      stats.prunedCycleCount++;
      if (stats.cyclePaths.length < 64) {
        stats.cyclePaths.push(pathStr);
      }
      if (cyclePolicy === 'sentinel') {
        return { norm: cycleSentinel, json: JSON.stringify(cycleSentinel), omitProp: false };
      }
      if (cyclePolicy === 'null' || inArray) {
        const arrRepl = (inArray && opts.arrayCycleReplacement !== undefined)
          ? opts.arrayCycleReplacement
          : null;
        if (arrRepl === null) {
          return { norm: null, json: 'null', omitProp: false };
        }
        const sRepl = String(arrRepl);
        return { norm: sRepl, json: JSON.stringify(sRepl), omitProp: false };
      }
      // Default cyclePolicy === 'omit' on object property
      return { norm: PRUNED_OBJECT_PROP_SENTINEL, json: undefined, omitProp: true };
    }

    function walk(rawInput, pathStr, depth, inArray) {
      let val = unboxPrimitiveWrapper(rawInput);

      // Guard rawInput object in ancestors BEFORE calling custom .toJSON() in case .toJSON() returns `this`!
      let rawTracked = null;
      if (val !== null && typeof val === 'object') {
        if (ancestors.has(val)) {
          return handleCycleDetected(pathStr, inArray);
        }
        if (typeof val.toJSON === 'function') {
          ancestors.add(val);
          rawTracked = val;
          try {
            val = unboxPrimitiveWrapper(val.toJSON());
          } catch (_) {
            val = null;
          }
          if (val !== rawTracked && val !== null && typeof val === 'object' && ancestors.has(val)) {
            ancestors.delete(rawTracked);
            return handleCycleDetected(pathStr, inArray);
          }
          if (val === rawTracked) {
            ancestors.delete(rawTracked);
            return handleCycleDetected(pathStr, inArray);
          }
        }
      }

      try {
        if (val === null) {
          return { norm: null, json: 'null', omitProp: false };
        }

        const t = typeof val;
        if (t === 'boolean') {
          return { norm: val, json: val ? 'true' : 'false', omitProp: false };
        }
        if (t === 'string') {
          return { norm: val, json: JSON.stringify(val), omitProp: false };
        }
        if (t === 'number') {
          if (Object.is(val, -0)) {
            stats.normalizedNegZeroCount++;
            return { norm: 0, json: '0', omitProp: false };
          }
          if (!Number.isFinite(val)) {
            stats.normalizedNonFiniteCount++;
            const replaced = normalizeSpecialConfigNumber(val, opts);
            if (replaced === null) {
              return { norm: null, json: 'null', omitProp: false };
            }
            return { norm: replaced, json: JSON.stringify(replaced), omitProp: false };
          }
          return { norm: val, json: JSON.stringify(val), omitProp: false };
        }
        if (t === 'bigint') {
          stats.normalizedBigIntCount++;
          const dec = val.toString();
          return { norm: dec, json: JSON.stringify(dec), omitProp: false };
        }
        if (t === 'undefined' || t === 'function' || t === 'symbol') {
          if (inArray) {
            return { norm: null, json: 'null', omitProp: false };
          }
          return { norm: PRUNED_OBJECT_PROP_SENTINEL, json: undefined, omitProp: true };
        }

        if (depth > maxDepth) {
          if (inArray) return { norm: null, json: 'null', omitProp: false };
          return { norm: PRUNED_OBJECT_PROP_SENTINEL, json: undefined, omitProp: true };
        }

        if (ancestors.has(val)) {
          return handleCycleDetected(pathStr, inArray);
        }

        if (completedObjects.has(val)) {
          // Shared non-cyclic DAG node (e.g. diamond graph) — NOT a cycle! Preserve completely!
          stats.sharedDagReuseCount++;
        }

        ancestors.add(val);
        try {
          // 1. TypedArray / DataView / ArrayBuffer -> normalized JSON Array
          if (val instanceof ArrayBuffer) {
            stats.convertedTypedArrayCount++;
            const u8 = new Uint8Array(val);
            const normArr = new Array(u8.byteLength);
            const jsonItems = new Array(u8.byteLength);
            for (let i = 0; i < u8.byteLength; i++) {
              const b = u8[i];
              normArr[i] = b;
              jsonItems[i] = String(b);
            }
            return { norm: normArr, json: `[${jsonItems.join(',')}]`, omitProp: false };
          }

          if (ArrayBuffer.isView(val)) {
            stats.convertedTypedArrayCount++;
            if (val instanceof DataView) {
              const u8 = new Uint8Array(val.buffer, val.byteOffset || 0, val.byteLength || 0);
              const normArr = new Array(u8.byteLength);
              const jsonItems = new Array(u8.byteLength);
              for (let i = 0; i < u8.byteLength; i++) {
                const b = u8[i];
                normArr[i] = b;
                jsonItems[i] = String(b);
              }
              return { norm: normArr, json: `[${jsonItems.join(',')}]`, omitProp: false };
            }

            const len = val.length >>> 0;
            const normArr = new Array(len);
            const jsonItems = new Array(len);
            for (let i = 0; i < len; i++) {
              const elem = val[i];
              if (typeof elem === 'bigint') {
                stats.normalizedBigIntCount++;
                const dec = elem.toString();
                normArr[i] = dec;
                jsonItems[i] = JSON.stringify(dec);
              } else {
                const n = Number(elem);
                if (Object.is(n, -0)) {
                  stats.normalizedNegZeroCount++;
                  normArr[i] = 0;
                  jsonItems[i] = '0';
                } else if (!Number.isFinite(n)) {
                  stats.normalizedNonFiniteCount++;
                  const rep = normalizeSpecialConfigNumber(n, opts);
                  normArr[i] = rep;
                  jsonItems[i] = rep === null ? 'null' : JSON.stringify(rep);
                } else {
                  normArr[i] = n;
                  jsonItems[i] = JSON.stringify(n);
                }
              }
            }
            return { norm: normArr, json: `[${jsonItems.join(',')}]`, omitProp: false };
          }

          // 2. Set -> normalized Array
          if (val instanceof Set) {
            stats.convertedSetCount++;
            const rawItems = Array.from(val);
            const normArr = new Array(rawItems.length);
            const jsonItems = new Array(rawItems.length);
            for (let i = 0; i < rawItems.length; i++) {
              const child = walk(rawItems[i], `${pathStr}[${i}]`, depth + 1, true);
              normArr[i] = child.omitProp ? null : child.norm;
              jsonItems[i] = child.json === undefined ? 'null' : child.json;
            }
            return { norm: normArr, json: `[${jsonItems.join(',')}]`, omitProp: false };
          }

          // 3. Map -> deterministic sorted Object (default) or sorted [key, val] entries
          if (val instanceof Map) {
            stats.convertedMapCount++;
            if (mapPolicy === 'entries') {
              const pairs = [];
              let mIdx = 0;
              for (const [mk, mv] of val.entries()) {
                const kRes = walk(mk, `${pathStr}.key(${mIdx})`, depth + 1, true);
                const vRes = walk(mv, `${pathStr}.val(${mIdx})`, depth + 1, true);
                const kJson = kRes.json === undefined ? 'null' : kRes.json;
                const vJson = vRes.json === undefined ? 'null' : vRes.json;
                pairs.push({
                  kJson,
                  normPair: [kRes.omitProp ? null : kRes.norm, vRes.omitProp ? null : vRes.norm],
                  pairJson: `[${kJson},${vJson}]`
                });
                mIdx++;
              }
              pairs.sort((a, b) => (a.kJson < b.kJson ? -1 : (a.kJson > b.kJson ? 1 : 0)));
              return {
                norm: pairs.map(p => p.normPair),
                json: `[${pairs.map(p => p.pairJson).join(',')}]`,
                omitProp: false
              };
            }

            const entriesByKey = new Map();
            let mIdx = 0;
            for (const [mk, mv] of val.entries()) {
              let keyStr;
              if (typeof mk === 'string') {
                keyStr = mk;
              } else if (typeof mk === 'number') {
                if (Object.is(mk, -0)) {
                  stats.normalizedNegZeroCount++;
                  keyStr = '0';
                } else {
                  keyStr = String(mk);
                }
              } else if (typeof mk === 'bigint') {
                stats.normalizedBigIntCount++;
                keyStr = mk.toString();
              } else if (typeof mk === 'boolean' || mk === null) {
                keyStr = String(mk);
              } else if (typeof mk === 'symbol' || typeof mk === 'function' || mk === undefined) {
                mIdx++;
                continue;
              } else {
                const keyWalk = walk(mk, `${pathStr}.mapKey(${mIdx})`, depth + 1, true);
                keyStr = keyWalk.json !== undefined ? keyWalk.json : String(mk);
              }
              entriesByKey.set(keyStr, { rawVal: mv, idx: mIdx });
              mIdx++;
            }

            const sortedMapKeys = Array.from(entriesByKey.keys()).sort();
            const normObj = {};
            const jsonParts = [];
            for (let i = 0; i < sortedMapKeys.length; i++) {
              const k = sortedMapKeys[i];
              const entry = entriesByKey.get(k);
              const child = walk(entry.rawVal, `${pathStr}.${k}`, depth + 1, false);
              if (!child.omitProp && child.json !== undefined) {
                normObj[k] = child.norm;
                jsonParts.push(`${JSON.stringify(k)}:${child.json}`);
              }
            }
            return { norm: normObj, json: `{${jsonParts.join(',')}}`, omitProp: false };
          }

          // 4. Array
          if (Array.isArray(val)) {
            const len = val.length;
            const normArr = new Array(len);
            const jsonItems = new Array(len);
            for (let i = 0; i < len; i++) {
              const child = walk(val[i], `${pathStr}[${i}]`, depth + 1, true);
              normArr[i] = child.omitProp ? null : child.norm;
              jsonItems[i] = child.json === undefined ? 'null' : child.json;
            }
            return { norm: normArr, json: `[${jsonItems.join(',')}]`, omitProp: false };
          }

          // 5. RegExp / Error -> safe plain representation instead of empty `{}`
          if (val instanceof RegExp) {
            const s = val.toString();
            return { norm: s, json: JSON.stringify(s), omitProp: false };
          }

          // 6. Plain / Custom Object (sorted keys)
          const keys = Object.keys(val).sort();
          const normObj = {};
          const jsonParts = [];
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            const rawProp = val[k];
            if (rawProp === undefined || typeof rawProp === 'function' || typeof rawProp === 'symbol') {
              continue;
            }
            const child = walk(rawProp, `${pathStr}.${k}`, depth + 1, false);
            if (!child.omitProp && child.json !== undefined) {
              normObj[k] = child.norm;
              jsonParts.push(`${JSON.stringify(k)}:${child.json}`);
            }
          }
          return { norm: normObj, json: `{${jsonParts.join(',')}}`, omitProp: false };
        } finally {
          ancestors.delete(val);
          completedObjects.add(val);
        }
      } finally {
        if (rawTracked !== null) {
          ancestors.delete(rawTracked);
          completedObjects.add(rawTracked);
        }
      }
    }

    const rootWalk = walk(value, '$', 0, false);
    const normalizedRoot = rootWalk.omitProp ? undefined : rootWalk.norm;
    const canonicalJson = rootWalk.json === undefined ? 'null' : rootWalk.json;
    const canonicalBytes = encodeUtf8BytesForIntegrity(canonicalJson);
    const crc32 = computeCrc32Hex(canonicalBytes);
    const sha256 = sha256HexSync(canonicalBytes);

    return {
      value: normalizedRoot,
      canonicalJson,
      canonicalBytes,
      canonicalByteLength: canonicalBytes.byteLength,
      crc32,
      sha256,
      hasCycles: stats.prunedCycleCount > 0,
      stats
    };
  }

  function _needsSafeSubtreeNormalization(rootVal, ancestors = new Set()) {
    if (rootVal === null) return false;
    const t = typeof rootVal;
    if (t === 'boolean' || t === 'string') return false;
    if (t === 'number') {
      return Object.is(rootVal, -0) || !Number.isFinite(rootVal);
    }
    if (t === 'bigint' || t === 'function' || t === 'symbol' || t === 'undefined') {
      return true;
    }
    if (t !== 'object') return false;
    if (
      rootVal instanceof Set ||
      rootVal instanceof Map ||
      rootVal instanceof ArrayBuffer ||
      ArrayBuffer.isView(rootVal) ||
      rootVal instanceof Number ||
      rootVal instanceof String ||
      rootVal instanceof Boolean ||
      rootVal instanceof RegExp ||
      typeof rootVal.toJSON === 'function'
    ) {
      return true;
    }
    if (ancestors.has(rootVal)) {
      return true;
    }
    ancestors.add(rootVal);
    try {
      if (Array.isArray(rootVal)) {
        for (let i = 0; i < rootVal.length; i++) {
          if (_needsSafeSubtreeNormalization(rootVal[i], ancestors)) return true;
        }
        return false;
      }
      const keys = Object.keys(rootVal);
      for (let i = 0; i < keys.length; i++) {
        const v = rootVal[keys[i]];
        if (v === undefined || typeof v === 'function' || typeof v === 'symbol') return true;
        if (_needsSafeSubtreeNormalization(v, ancestors)) return true;
      }
      return false;
    } finally {
      ancestors.delete(rootVal);
    }
  }

  function sanitizeConfigBundleCow(cleanBundle, options = {}) {
    if (!_needsSafeSubtreeNormalization(cleanBundle, new Set())) {
      return cleanBundle;
    }
    return canonicalizeConfigPayloadSafe(cleanBundle, options).value;
  }

  function canonicalizeJsonValue(value, visited, options = {}) {
    const ancestors = visited instanceof Set ? visited : new Set();
    let val = unboxPrimitiveWrapper(value);
    let rawTracked = null;
    if (val !== null && typeof val === 'object') {
      if (ancestors.has(val)) {
        return undefined;
      }
      if (typeof val.toJSON === 'function') {
        ancestors.add(val);
        rawTracked = val;
        try {
          val = unboxPrimitiveWrapper(val.toJSON());
        } catch (_) {
          val = null;
        }
        if (val === rawTracked || (val !== null && typeof val === 'object' && ancestors.has(val))) {
          ancestors.delete(rawTracked);
          return undefined;
        }
      }
    }

    try {
      if (val === null) return 'null';

      const t = typeof val;
      if (t === 'boolean') return val ? 'true' : 'false';
      if (t === 'string') return JSON.stringify(val);
      if (t === 'number') {
        if (Object.is(val, -0)) return '0';
        if (!Number.isFinite(val)) {
          const rep = normalizeSpecialConfigNumber(val, options);
          return rep === null ? 'null' : JSON.stringify(rep);
        }
        return JSON.stringify(val);
      }
      if (t === 'bigint') {
        return JSON.stringify(val.toString());
      }
      if (t === 'undefined' || t === 'function' || t === 'symbol') {
        return undefined;
      }

      if (ancestors.has(val)) {
        return undefined;
      }

      if (
        val instanceof Map ||
        val instanceof ArrayBuffer ||
        ArrayBuffer.isView(val) ||
        val instanceof RegExp
      ) {
        return canonicalizeConfigPayloadSafe(val, options).canonicalJson;
      }

      ancestors.add(val);
      try {
        let arrCandidate = val;
        if (arrCandidate instanceof Set) {
          arrCandidate = Array.from(arrCandidate);
        }
        if (Array.isArray(arrCandidate)) {
          const items = new Array(arrCandidate.length);
          for (let i = 0; i < arrCandidate.length; i++) {
            const serializedElem = canonicalizeJsonValue(arrCandidate[i], ancestors, options);
            items[i] = serializedElem === undefined ? 'null' : serializedElem;
          }
          return `[${items.join(',')}]`;
        }

        const keys = Object.keys(val).sort();
        const parts = [];
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          const rawProp = val[k];
          if (rawProp === undefined || typeof rawProp === 'function' || typeof rawProp === 'symbol') {
            continue;
          }
          const serializedProp = canonicalizeJsonValue(rawProp, ancestors, options);
          if (serializedProp !== undefined) {
            parts.push(`${JSON.stringify(k)}:${serializedProp}`);
          }
        }
        return `{${parts.join(',')}}`;
      } finally {
        ancestors.delete(val);
      }
    } finally {
      if (rawTracked !== null) {
        ancestors.delete(rawTracked);
      }
    }
  }

  function stripBundleIntegrity(bundleObj) {
    const clean = {};
    const keys = Object.keys(bundleObj);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k !== 'integrity') {
        clean[k] = bundleObj[k];
      }
    }
    return clean;
  }

  function computeCanonicalBundleDigests(cleanBundle, options = {}) {
    if (_needsSafeSubtreeNormalization(cleanBundle, new Set())) {
      const safe = canonicalizeConfigPayloadSafe(cleanBundle, options);
      return {
        value: safe.value,
        canonicalJson: safe.canonicalJson,
        canonicalBytes: safe.canonicalBytes,
        canonicalByteLength: safe.canonicalByteLength,
        crc32: safe.crc32,
        sha256: safe.sha256
      };
    }
    const canonicalJson = canonicalizeJsonValue(cleanBundle, new Set(), options);
    const canonicalBytes = encodeUtf8BytesForIntegrity(canonicalJson);
    const crc32 = computeCrc32Hex(canonicalBytes);
    const sha256 = sha256HexSync(canonicalBytes);
    return {
      value: cleanBundle,
      canonicalJson,
      canonicalBytes,
      canonicalByteLength: canonicalBytes.byteLength,
      crc32,
      sha256
    };
  }

  function constantTimeHexEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  function signConfigurationBundle(payload, options = {}) {
    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload) ||
      ArrayBuffer.isView(payload) ||
      payload instanceof ArrayBuffer
    ) {
      throw new TypeError('Configuration bundle payload must be a non-null plain object');
    }

    const opts = options && typeof options === 'object' ? options : {};
    const cleanPayload = stripBundleIntegrity(payload);
    const digests = computeCanonicalBundleDigests(cleanPayload, opts);
    const safePayload = digests.value || cleanPayload;
    const signedAt = (typeof opts.signedAt === 'string' && opts.signedAt.trim())
      ? opts.signedAt.trim()
      : (typeof opts.nowFn === 'function' ? new Date(opts.nowFn()).toISOString() : new Date().toISOString());

    const integrity = {
      algorithm: 'crc32+sha256',
      crc32: digests.crc32,
      sha256: digests.sha256,
      canonicalByteLength: digests.canonicalByteLength,
      signedAt
    };

    return Object.assign({}, safePayload, { integrity });
  }

  function verifyConfigurationBundle(bundleOrJson, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const corrupted = errorMsg => ({
      valid: false,
      signed: false,
      legacy: false,
      reason: 'corrupted_json',
      bundle: null,
      integrity: null,
      error: errorMsg || 'Invalid or corrupted JSON configuration bundle'
    });

    if (bundleOrJson === null || bundleOrJson === undefined) {
      return corrupted('Empty configuration bundle input');
    }

    let parsed = null;
    if (typeof bundleOrJson === 'string') {
      const trimmed = bundleOrJson.trim();
      if (!trimmed) return corrupted('Empty JSON string');
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        return corrupted(err && err.message ? err.message : 'JSON parse error');
      }
    } else if (bundleOrJson instanceof Uint8Array || ArrayBuffer.isView(bundleOrJson) || bundleOrJson instanceof ArrayBuffer) {
      try {
        const view = bundleOrJson instanceof Uint8Array
          ? bundleOrJson
          : (ArrayBuffer.isView(bundleOrJson)
            ? new Uint8Array(bundleOrJson.buffer, bundleOrJson.byteOffset || 0, bundleOrJson.byteLength || 0)
            : new Uint8Array(bundleOrJson));
        if (view.byteLength === 0) return corrupted('Empty binary configuration buffer');
        const text = typeof TextDecoder === 'function'
          ? new TextDecoder('utf-8', { fatal: true }).decode(view)
          : String.fromCharCode(...view);
        if (!text.trim()) return corrupted('Empty decoded JSON string');
        parsed = JSON.parse(text);
      } catch (err) {
        return corrupted(err && err.message ? err.message : 'Binary UTF-8 JSON parse error');
      }
    } else if (typeof bundleOrJson === 'object' && !Array.isArray(bundleOrJson)) {
      parsed = bundleOrJson;
    } else {
      return corrupted('Unsupported configuration bundle type');
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return corrupted('Parsed JSON root must be an object');
    }

    const hasIntegrityField = Object.prototype.hasOwnProperty.call(parsed, 'integrity') && parsed.integrity !== undefined;
    const cleanBundle = stripBundleIntegrity(parsed);

    let digests;
    try {
      digests = computeCanonicalBundleDigests(cleanBundle);
    } catch (err) {
      return corrupted(err && err.message ? err.message : 'Failed to canonicalize bundle');
    }

    const computed = {
      crc32: digests.crc32,
      sha256: digests.sha256,
      canonicalByteLength: digests.canonicalByteLength
    };

    if (!hasIntegrityField) {
      if (opts.requireSignature === true) {
        return {
          valid: false,
          signed: false,
          legacy: true,
          reason: 'missing_signature',
          bundle: cleanBundle,
          integrity: null,
          computed
        };
      }
      return {
        valid: true,
        signed: false,
        legacy: true,
        reason: null,
        bundle: cleanBundle,
        integrity: null,
        computed
      };
    }

    const integrity = parsed.integrity;
    if (!integrity || typeof integrity !== 'object' || Array.isArray(integrity)) {
      return {
        valid: false,
        signed: true,
        legacy: false,
        reason: 'checksum_mismatch',
        bundle: null,
        integrity: null,
        computed
      };
    }

    const alg = String(integrity.algorithm || '').trim().toLowerCase();
    const expectedCrc32 = typeof integrity.crc32 === 'string' ? integrity.crc32.trim().toLowerCase() : '';
    const expectedSha256 = typeof integrity.sha256 === 'string' ? integrity.sha256.trim().toLowerCase() : '';
    const hasValidHexFormat = /^[0-9a-f]{8}$/.test(expectedCrc32) && /^[0-9a-f]{64}$/.test(expectedSha256);
    const algMatches = alg === 'crc32+sha256';
    const crcMatches = hasValidHexFormat && constantTimeHexEqual(expectedCrc32, digests.crc32);
    const shaMatches = hasValidHexFormat && constantTimeHexEqual(expectedSha256, digests.sha256);
    const lenMatches = integrity.canonicalByteLength === undefined ||
      (Number.isSafeInteger(Number(integrity.canonicalByteLength)) &&
        Number(integrity.canonicalByteLength) === digests.canonicalByteLength);

    if (!algMatches || !crcMatches || !shaMatches || !lenMatches) {
      return {
        valid: false,
        signed: true,
        legacy: false,
        reason: 'checksum_mismatch',
        bundle: null,
        integrity,
        computed
      };
    }

    return {
      valid: true,
      signed: true,
      legacy: false,
      reason: null,
      bundle: cleanBundle,
      integrity,
      computed
    };
  }

  // ==========================================================================
  // OPT-09 — Chunked Non-Blocking Streaming CRC32 + SHA-256 Backup Pipeline
  // ==========================================================================
  function normalizeIntegrityChunkBytes(chunk, byteOffset, byteLength) {
    let bytes;
    if (chunk === null || chunk === undefined) {
      return new Uint8Array(0);
    } else if (typeof chunk === 'string') {
      bytes = encodeUtf8BytesForIntegrity(chunk);
    } else if (chunk instanceof Uint8Array) {
      bytes = chunk;
    } else if (ArrayBuffer.isView(chunk)) {
      bytes = new Uint8Array(
        chunk.buffer,
        chunk.byteOffset || 0,
        chunk.byteLength || 0
      );
    } else if (chunk instanceof ArrayBuffer) {
      bytes = new Uint8Array(chunk);
    } else if (Array.isArray(chunk)) {
      bytes = Uint8Array.from(chunk);
    } else {
      bytes = encodeUtf8BytesForIntegrity(String(chunk));
    }

    if (byteOffset !== undefined || byteLength !== undefined) {
      const start = Math.max(0, Math.min(bytes.byteLength, Math.floor(Number(byteOffset) || 0)));
      const maxLen = bytes.byteLength - start;
      const len = byteLength !== undefined
        ? Math.max(0, Math.min(maxLen, Math.floor(Number(byteLength) || 0)))
        : maxLen;
      return bytes.subarray(start, start + len);
    }
    return bytes;
  }

  function createStreamingCrc32Hasher() {
    let crc = 0xFFFFFFFF;
    let totalBytes = 0;

    const hasher = {
      get byteLength() {
        return totalBytes;
      },
      getByteLength() {
        return totalBytes;
      },
      update(chunk, byteOffset, byteLength) {
        const bytes = normalizeIntegrityChunkBytes(chunk, byteOffset, byteLength);
        const len = bytes.byteLength;
        if (len === 0) return hasher;
        let c = crc;
        for (let i = 0; i < len; i++) {
          c = CRC32_IEEE_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
        }
        crc = c;
        totalBytes += len;
        return hasher;
      },
      digestUint32() {
        return (crc ^ 0xFFFFFFFF) >>> 0;
      },
      digestHex() {
        return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
      },
      reset() {
        crc = 0xFFFFFFFF;
        totalBytes = 0;
        return hasher;
      }
    };
    return hasher;
  }

  function createStreamingSha256Hasher() {
    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const carryBuf = new Uint8Array(64);
    const carryDv = new DataView(carryBuf.buffer);
    const w = new Uint32Array(64);
    const finalPad = new Uint8Array(128);
    const finalDv = new DataView(finalPad.buffer);
    let carryLen = 0;
    let totalBytes = 0;

    function compressState(dv, offset, s) {
      for (let i = 0; i < 16; i++) {
        w[i] = dv.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const x = w[i - 15];
        const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
        const y = w[i - 2];
        const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = s[0], b = s[1], c = s[2], d = s[3], e = s[4], f = s[5], g = s[6], h = s[7];
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      s[0] = (s[0] + a) >>> 0;
      s[1] = (s[1] + b) >>> 0;
      s[2] = (s[2] + c) >>> 0;
      s[3] = (s[3] + d) >>> 0;
      s[4] = (s[4] + e) >>> 0;
      s[5] = (s[5] + f) >>> 0;
      s[6] = (s[6] + g) >>> 0;
      s[7] = (s[7] + h) >>> 0;
    }

    const liveState = new Uint32Array([h0, h1, h2, h3, h4, h5, h6, h7]);
    const snapState = new Uint32Array(8);

    const hasher = {
      get byteLength() {
        return totalBytes;
      },
      getByteLength() {
        return totalBytes;
      },
      update(chunk, byteOffset, byteLength) {
        const bytes = normalizeIntegrityChunkBytes(chunk, byteOffset, byteLength);
        const len = bytes.byteLength;
        if (len === 0) return hasher;

        totalBytes += len;
        let pos = 0;

        if (carryLen > 0) {
          const needed = 64 - carryLen;
          if (len < needed) {
            carryBuf.set(bytes, carryLen);
            carryLen += len;
            return hasher;
          }
          carryBuf.set(bytes.subarray(0, needed), carryLen);
          compressState(carryDv, 0, liveState);
          carryLen = 0;
          pos = needed;
        }

        const fullEnd = len - 64;
        if (pos <= fullEnd) {
          const inputDv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          while (pos <= fullEnd) {
            compressState(inputDv, pos, liveState);
            pos += 64;
          }
        }

        if (pos < len) {
          carryLen = len - pos;
          carryBuf.set(bytes.subarray(pos, len), 0);
        }
        return hasher;
      },
      digestHex() {
        snapState.set(liveState);
        const padTotal = carryLen < 56 ? 64 : 128;
        finalPad.fill(0, 0, padTotal);
        if (carryLen > 0) {
          finalPad.set(carryBuf.subarray(0, carryLen), 0);
        }
        finalPad[carryLen] = 0x80;

        const highBits = Math.floor(totalBytes / 0x20000000) >>> 0;
        const lowBits = ((totalBytes & 0x1fffffff) * 8) >>> 0;
        finalDv.setUint32(padTotal - 8, highBits, false);
        finalDv.setUint32(padTotal - 4, lowBits, false);

        compressState(finalDv, 0, snapState);
        if (padTotal === 128) {
          compressState(finalDv, 64, snapState);
        }

        return (
          snapState[0].toString(16).padStart(8, '0') +
          snapState[1].toString(16).padStart(8, '0') +
          snapState[2].toString(16).padStart(8, '0') +
          snapState[3].toString(16).padStart(8, '0') +
          snapState[4].toString(16).padStart(8, '0') +
          snapState[5].toString(16).padStart(8, '0') +
          snapState[6].toString(16).padStart(8, '0') +
          snapState[7].toString(16).padStart(8, '0')
        );
      },
      reset() {
        liveState[0] = 0x6a09e667;
        liveState[1] = 0xbb67ae85;
        liveState[2] = 0x3c6ef372;
        liveState[3] = 0xa54ff53a;
        liveState[4] = 0x510e527f;
        liveState[5] = 0x9b05688c;
        liveState[6] = 0x1f83d9ab;
        liveState[7] = 0x5be0cd19;
        carryLen = 0;
        totalBytes = 0;
        return hasher;
      }
    };
    return hasher;
  }

  function createStreamingDualIntegrityHasher() {
    const crcHasher = createStreamingCrc32Hasher();
    const shaHasher = createStreamingSha256Hasher();

    const dual = {
      get byteLength() {
        return crcHasher.byteLength;
      },
      getByteLength() {
        return crcHasher.byteLength;
      },
      update(chunk, byteOffset, byteLength) {
        const bytes = normalizeIntegrityChunkBytes(chunk, byteOffset, byteLength);
        if (bytes.byteLength === 0) return dual;
        crcHasher.update(bytes);
        shaHasher.update(bytes);
        return dual;
      },
      digest() {
        const byteLength = crcHasher.byteLength;
        return {
          algorithm: 'crc32+sha256',
          crc32: crcHasher.digestHex(),
          sha256: shaHasher.digestHex(),
          byteLength,
          canonicalByteLength: byteLength
        };
      },
      reset() {
        crcHasher.reset();
        shaHasher.reset();
        return dual;
      }
    };
    return dual;
  }

  function createBackupStreamAbortError(reason) {
    if (reason instanceof Error && reason.name === 'AbortError') return reason;
    const msg = typeof reason === 'string' && reason.trim()
      ? reason.trim()
      : 'Chunked backup integrity stream aborted';
    const err = new Error(msg);
    err.name = 'AbortError';
    err.code = 'ABORT_ERR';
    return err;
  }

  function yieldBackupSliceWithAbort(signal, customYieldFn) {
    if (signal && signal.aborted) {
      return Promise.reject(createBackupStreamAbortError(signal.reason));
    }
    if (typeof customYieldFn === 'function') {
      return new Promise((resolve, reject) => {
        let settled = false;
        const onAbort = () => {
          if (settled) return;
          settled = true;
          if (signal && typeof signal.removeEventListener === 'function') {
            signal.removeEventListener('abort', onAbort);
          }
          reject(createBackupStreamAbortError(signal.reason));
        };
        if (signal && typeof signal.addEventListener === 'function') {
          signal.addEventListener('abort', onAbort, { once: true });
        }
        if (signal && signal.aborted) {
          onAbort();
          return;
        }
        Promise.resolve()
          .then(() => customYieldFn())
          .then(
            () => {
              if (settled) return;
              settled = true;
              if (signal && typeof signal.removeEventListener === 'function') {
                signal.removeEventListener('abort', onAbort);
              }
              if (signal && signal.aborted) {
                reject(createBackupStreamAbortError(signal.reason));
                return;
              }
              resolve();
            },
            err => {
              if (settled) return;
              settled = true;
              if (signal && typeof signal.removeEventListener === 'function') {
                signal.removeEventListener('abort', onAbort);
              }
              reject(err);
            }
          );
      });
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      let tid = null;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        if (tid !== null) clearTimeout(tid);
        if (signal && typeof signal.removeEventListener === 'function') {
          signal.removeEventListener('abort', onAbort);
        }
        reject(createBackupStreamAbortError(signal.reason));
      };
      if (signal && typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', onAbort, { once: true });
      }
      if (signal && signal.aborted) {
        onAbort();
        return;
      }
      tid = setTimeout(() => {
        if (settled) return;
        settled = true;
        if (signal && typeof signal.removeEventListener === 'function') {
          signal.removeEventListener('abort', onAbort);
        }
        resolve();
      }, 0);
    });
  }

  async function computeChunkedBackupIntegrityAsync(chunksOrSource, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const signal = opts.signal && typeof opts.signal === 'object' ? opts.signal : null;
    if (signal && signal.aborted) {
      throw createBackupStreamAbortError(signal.reason);
    }

    const nowFn = typeof opts.nowFn === 'function'
      ? opts.nowFn
      : () => (typeof performance === 'object' && performance && typeof performance.now === 'function' ? performance.now() : Date.now());
    const rawBudget = Number(opts.frameBudgetMs);
    const frameBudgetMs = Number.isFinite(rawBudget) && rawBudget > 0
      ? Math.min(8, Math.max(0.25, rawBudget))
      : 6;
    const chunkByteSize = Number.isFinite(Number(opts.chunkByteSize)) && Number(opts.chunkByteSize) > 0
      ? Math.max(1, Math.min(262144, Math.floor(Number(opts.chunkByteSize))))
      : 65536;
    const flushThresholdChars = Number.isFinite(Number(opts.flushThresholdChars)) && Number(opts.flushThresholdChars) > 0
      ? Math.max(256, Math.min(65536, Math.floor(Number(opts.flushThresholdChars))))
      : 16384;
    const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
    const customYieldFn = typeof opts.yieldFn === 'function' ? opts.yieldFn : null;

    const dualHasher = createStreamingDualIntegrityHasher();
    const startedAt = nowFn();
    let sliceStartMs = startedAt;
    let sliceCount = 1;
    let yieldCount = 0;
    let maxSliceDurationMs = 0;
    let processedItems = 0;
    const totalBytesHint = Number.isFinite(Number(opts.totalBytes)) && Number(opts.totalBytes) >= 0
      ? Math.floor(Number(opts.totalBytes))
      : null;
    const totalItemsHint = Number.isFinite(Number(opts.totalItems)) && Number(opts.totalItems) >= 0
      ? Math.floor(Number(opts.totalItems))
      : null;

    function notifyProgress(resolvedTotalBytes, resolvedTotalItems) {
      if (!onProgress) return;
      onProgress({
        processedBytes: dualHasher.byteLength,
        totalBytes: resolvedTotalBytes !== undefined ? resolvedTotalBytes : totalBytesHint,
        processedItems,
        totalItems: resolvedTotalItems !== undefined ? resolvedTotalItems : totalItemsHint,
        sliceCount,
        yieldCount,
        maxSliceDurationMs,
        elapsedMs: Math.max(0, nowFn() - startedAt)
      });
    }

    async function maybeYield(resolvedTotalBytes, resolvedTotalItems) {
      if (signal && signal.aborted) {
        throw createBackupStreamAbortError(signal.reason);
      }
      const now = nowFn();
      const sliceElapsed = Math.max(0, now - sliceStartMs);
      if (sliceElapsed >= frameBudgetMs) {
        if (sliceElapsed > maxSliceDurationMs) maxSliceDurationMs = sliceElapsed;
        yieldCount++;
        notifyProgress(resolvedTotalBytes, resolvedTotalItems);
        if (signal && signal.aborted) {
          throw createBackupStreamAbortError(signal.reason);
        }
        await yieldBackupSliceWithAbort(signal, customYieldFn);
        sliceCount++;
        sliceStartMs = nowFn();
      }
    }

    async function feedByteChunkSliced(bytes, resolvedTotalBytes, resolvedTotalItems) {
      const len = bytes.byteLength;
      if (len === 0) return;
      let offset = 0;
      while (offset < len) {
        if (signal && signal.aborted) {
          throw createBackupStreamAbortError(signal.reason);
        }
        const end = Math.min(len, offset + chunkByteSize);
        dualHasher.update(bytes.subarray(offset, end));
        offset = end;
        await maybeYield(resolvedTotalBytes, resolvedTotalItems);
      }
    }

    async function feedStringSliced(str, resolvedTotalBytes, resolvedTotalItems) {
      const len = str.length;
      if (len === 0) return;
      let offset = 0;
      while (offset < len) {
        if (signal && signal.aborted) {
          throw createBackupStreamAbortError(signal.reason);
        }
        let end = Math.min(len, offset + chunkByteSize);
        // Never split UTF-16 surrogate pairs across chunk boundaries!
        if (end < len) {
          const lastCode = str.charCodeAt(end - 1);
          if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
            const nextCode = str.charCodeAt(end);
            if (nextCode >= 0xdc00 && nextCode <= 0xdfff) {
              end--;
              if (end <= offset) end = Math.min(len, offset + 2);
            }
          }
        }
        dualHasher.update(encodeUtf8BytesForIntegrity(str.slice(offset, end)));
        offset = end;
        await maybeYield(resolvedTotalBytes, resolvedTotalItems);
      }
    }

    const isPlainBundleObject = Boolean(
      chunksOrSource !== null &&
      typeof chunksOrSource === 'object' &&
      !Array.isArray(chunksOrSource) &&
      !(chunksOrSource instanceof ArrayBuffer) &&
      !ArrayBuffer.isView(chunksOrSource) &&
      typeof chunksOrSource[Symbol.iterator] !== 'function' &&
      typeof chunksOrSource[Symbol.asyncIterator] !== 'function' &&
      typeof chunksOrSource.getReader !== 'function'
    );

    if (chunksOrSource === null || chunksOrSource === undefined) {
      // Empty input -> 0 bytes
    } else if (typeof chunksOrSource === 'string') {
      processedItems = 1;
      await feedStringSliced(chunksOrSource, totalBytesHint, 1);
    } else if (chunksOrSource instanceof ArrayBuffer || ArrayBuffer.isView(chunksOrSource)) {
      const view = normalizeIntegrityChunkBytes(chunksOrSource);
      processedItems = 1;
      await feedByteChunkSliced(view, view.byteLength, 1);
    } else if (isPlainBundleObject || opts.canonicalize === true) {
      // Streaming Canonical JSON Pipeline for 50,000+ track backup bundles (0 monolithic string allocation!)
      const rawRootTarget = isPlainBundleObject && opts.stripIntegrity !== false
        ? stripBundleIntegrity(chunksOrSource)
        : chunksOrSource;
      const rootTarget = sanitizeConfigBundleCow(rawRootTarget, opts);

      const textParts = [];
      let bufferedChars = 0;
      const visited = new Set();

      const flushTextPartsSync = () => {
        if (textParts.length === 0) return;
        const joined = textParts.length === 1 ? textParts[0] : textParts.join('');
        textParts.length = 0;
        bufferedChars = 0;
        dualHasher.update(encodeUtf8BytesForIntegrity(joined));
      };

      const isTimeToYield = () => {
        if (signal && signal.aborted) return true;
        return Math.max(0, nowFn() - sliceStartMs) >= frameBudgetMs;
      };

      const pushTokenSync = (tok) => {
        if (!tok) return;
        textParts.push(tok);
        bufferedChars += tok.length;
        if (bufferedChars >= flushThresholdChars) {
          flushTextPartsSync();
        }
      };

      const streamCanonicalNode = async (rawVal) => {
        if (signal && signal.aborted) {
          throw createBackupStreamAbortError(signal.reason);
        }
        let val = rawVal;
        if (val !== null && typeof val === 'object' && typeof val.toJSON === 'function') {
          val = val.toJSON();
        }
        if (val === null) {
          pushTokenSync('null');
          return;
        }
        const t = typeof val;
        if (t === 'boolean') {
          pushTokenSync(val ? 'true' : 'false');
          return;
        }
        if (t === 'string') {
          const jsonStr = JSON.stringify(val);
          if (jsonStr.length >= flushThresholdChars) {
            flushTextPartsSync();
            await feedStringSliced(jsonStr, totalBytesHint, totalItemsHint);
          } else {
            pushTokenSync(jsonStr);
            if (isTimeToYield()) await maybeYield(totalBytesHint, totalItemsHint);
          }
          return;
        }
        if (t === 'number') {
          if (!Number.isFinite(val)) {
            pushTokenSync('null');
          } else if (Object.is(val, -0)) {
            pushTokenSync('0');
          } else {
            pushTokenSync(JSON.stringify(val));
          }
          return;
        }
        if (t === 'bigint') {
          pushTokenSync(JSON.stringify(val.toString()));
          return;
        }
        if (t === 'undefined' || t === 'function' || t === 'symbol') {
          pushTokenSync('null');
          return;
        }

        if (visited.has(val)) {
          throw new TypeError('Circular reference cannot be canonicalized in configuration bundle');
        }
        visited.add(val);

        try {
          let arrCandidate = val;
          if (arrCandidate instanceof Set) {
            arrCandidate = Array.from(arrCandidate);
          }
          if (Array.isArray(arrCandidate)) {
            pushTokenSync('[');
            const arrLen = arrCandidate.length;
            for (let i = 0; i < arrLen; i++) {
              if (i > 0) pushTokenSync(',');
              let elem = arrCandidate[i];
              if (elem !== null && typeof elem === 'object' && typeof elem.toJSON === 'function') {
                elem = elem.toJSON();
              }
              const et = typeof elem;
              if (elem === undefined || et === 'function' || et === 'symbol') {
                pushTokenSync('null');
              } else if (elem === null || et !== 'object') {
                pushTokenSync(canonicalizeJsonValue(elem, visited));
              } else if (!Array.isArray(elem) && !(elem instanceof Set)) {
                // Fast-path for flat/small record objects (e.g. 50,000+ track items) unless containing nested large arrays
                const elemKeys = Object.keys(elem);
                let hasLargeNestedCollection = false;
                for (let ek = 0; ek < elemKeys.length; ek++) {
                  const sub = elem[elemKeys[ek]];
                  if ((Array.isArray(sub) && sub.length > 32) || (sub instanceof Set && sub.size > 32)) {
                    hasLargeNestedCollection = true;
                    break;
                  }
                }
                if (!hasLargeNestedCollection) {
                  pushTokenSync(canonicalizeJsonValue(elem, visited));
                } else {
                  await streamCanonicalNode(elem);
                }
              } else {
                await streamCanonicalNode(elem);
              }
              processedItems++;
              if ((i & 63) === 63 && isTimeToYield()) {
                flushTextPartsSync();
                await maybeYield(totalBytesHint, totalItemsHint || arrLen);
              }
            }
            pushTokenSync(']');
            return;
          }

          const keys = Object.keys(val).sort();
          pushTokenSync('{');
          let wroteAny = false;
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            let propVal = val[k];
            if (propVal === undefined || typeof propVal === 'function' || typeof propVal === 'symbol') {
              continue;
            }
            if (propVal !== null && typeof propVal === 'object' && typeof propVal.toJSON === 'function') {
              propVal = propVal.toJSON();
            }
            if (propVal === undefined || typeof propVal === 'function' || typeof propVal === 'symbol') {
              continue;
            }
            pushTokenSync((wroteAny ? ',' : '') + JSON.stringify(k) + ':');
            wroteAny = true;
            await streamCanonicalNode(propVal);
            if ((i & 63) === 63 && isTimeToYield()) {
              flushTextPartsSync();
              await maybeYield(totalBytesHint, totalItemsHint);
            }
          }
          pushTokenSync('}');
        } finally {
          visited.delete(val);
        }
      };

      await streamCanonicalNode(rootTarget);
      flushTextPartsSync();
    } else if (Array.isArray(chunksOrSource)) {
      const totalLen = chunksOrSource.length;
      for (let i = 0; i < totalLen; i++) {
        if (signal && signal.aborted) {
          throw createBackupStreamAbortError(signal.reason);
        }
        const item = chunksOrSource[i];
        processedItems++;
        if (typeof item === 'string') {
          if (item.length > chunkByteSize) {
            await feedStringSliced(item, totalBytesHint, totalLen);
          } else {
            dualHasher.update(encodeUtf8BytesForIntegrity(item));
            await maybeYield(totalBytesHint, totalLen);
          }
        } else if (item instanceof ArrayBuffer || ArrayBuffer.isView(item)) {
          const bytes = normalizeIntegrityChunkBytes(item);
          if (bytes.byteLength > chunkByteSize) {
            await feedByteChunkSliced(bytes, totalBytesHint, totalLen);
          } else {
            dualHasher.update(bytes);
            await maybeYield(totalBytesHint, totalLen);
          }
        } else if (item !== null && item !== undefined) {
          // Plain track / item object in chunk stream -> canonical JSON line or chunk
          const serialized = typeof item === 'object'
            ? canonicalizeJsonValue(item, new Set())
            : String(item);
          dualHasher.update(encodeUtf8BytesForIntegrity(serialized));
          await maybeYield(totalBytesHint, totalLen);
        }
      }
    } else if (typeof chunksOrSource.getReader === 'function') {
      const reader = chunksOrSource.getReader();
      try {
        while (true) {
          if (signal && signal.aborted) {
            throw createBackupStreamAbortError(signal.reason);
          }
          const { done, value } = await reader.read();
          if (done) break;
          processedItems++;
          if (typeof value === 'string') {
            await feedStringSliced(value, totalBytesHint, totalItemsHint);
          } else {
            const bytes = normalizeIntegrityChunkBytes(value);
            await feedByteChunkSliced(bytes, totalBytesHint, totalItemsHint);
          }
        }
      } finally {
        try {
          if (signal && signal.aborted && typeof reader.cancel === 'function') {
            await reader.cancel(signal.reason);
          } else if (typeof reader.releaseLock === 'function') {
            reader.releaseLock();
          }
        } catch (_) {}
      }
    } else if (typeof chunksOrSource[Symbol.asyncIterator] === 'function') {
      for await (const chunk of chunksOrSource) {
        if (signal && signal.aborted) {
          throw createBackupStreamAbortError(signal.reason);
        }
        processedItems++;
        if (typeof chunk === 'string') {
          await feedStringSliced(chunk, totalBytesHint, totalItemsHint);
        } else {
          const bytes = normalizeIntegrityChunkBytes(chunk);
          await feedByteChunkSliced(bytes, totalBytesHint, totalItemsHint);
        }
      }
    } else if (typeof chunksOrSource[Symbol.iterator] === 'function') {
      for (const chunk of chunksOrSource) {
        if (signal && signal.aborted) {
          throw createBackupStreamAbortError(signal.reason);
        }
        processedItems++;
        if (typeof chunk === 'string') {
          await feedStringSliced(chunk, totalBytesHint, totalItemsHint);
        } else {
          const bytes = normalizeIntegrityChunkBytes(chunk);
          await feedByteChunkSliced(bytes, totalBytesHint, totalItemsHint);
        }
      }
    } else {
      throw new TypeError('Unsupported input for computeChunkedBackupIntegrityAsync');
    }

    if (signal && signal.aborted) {
      throw createBackupStreamAbortError(signal.reason);
    }

    const finalSliceElapsed = Math.max(0, nowFn() - sliceStartMs);
    if (finalSliceElapsed > maxSliceDurationMs) {
      maxSliceDurationMs = finalSliceElapsed;
    }

    const digest = dualHasher.digest();
    const elapsedMs = Math.max(0, nowFn() - startedAt);
    notifyProgress(digest.byteLength, processedItems);

    return {
      algorithm: 'crc32+sha256',
      crc32: digest.crc32,
      sha256: digest.sha256,
      byteLength: digest.byteLength,
      canonicalByteLength: digest.canonicalByteLength,
      processedItems,
      sliceCount,
      yieldCount,
      frameBudgetMs,
      maxSliceDurationMs,
      elapsedMs
    };
  }

  async function signConfigurationBundleAsync(payload, options = {}) {
    if (
      !payload ||
      typeof payload !== 'object' ||
      Array.isArray(payload) ||
      ArrayBuffer.isView(payload) ||
      payload instanceof ArrayBuffer
    ) {
      throw new TypeError('Configuration bundle payload must be a non-null plain object');
    }

    const opts = options && typeof options === 'object' ? options : {};
    const rawCleanPayload = stripBundleIntegrity(payload);
    const safeCleanPayload = sanitizeConfigBundleCow(rawCleanPayload, opts);
    const digests = await computeChunkedBackupIntegrityAsync(safeCleanPayload, {
      ...opts,
      canonicalize: true,
      stripIntegrity: false
    });
    const signedAt = (typeof opts.signedAt === 'string' && opts.signedAt.trim())
      ? opts.signedAt.trim()
      : (typeof opts.nowFn === 'function' ? new Date(opts.nowFn()).toISOString() : new Date().toISOString());

    const integrity = {
      algorithm: 'crc32+sha256',
      crc32: digests.crc32,
      sha256: digests.sha256,
      canonicalByteLength: digests.canonicalByteLength,
      signedAt
    };

    return Object.assign({}, safeCleanPayload, { integrity });
  }

  async function verifyConfigurationBundleAsync(bundleOrJson, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const signal = opts.signal && typeof opts.signal === 'object' ? opts.signal : null;
    if (signal && signal.aborted) {
      throw createBackupStreamAbortError(signal.reason);
    }

    const corrupted = errorMsg => ({
      valid: false,
      signed: false,
      legacy: false,
      reason: 'corrupted_json',
      bundle: null,
      integrity: null,
      error: errorMsg || 'Invalid or corrupted JSON configuration bundle'
    });

    if (bundleOrJson === null || bundleOrJson === undefined) {
      return corrupted('Empty configuration bundle input');
    }

    let parsed = null;
    if (typeof bundleOrJson === 'string') {
      const trimmed = bundleOrJson.trim();
      if (!trimmed) return corrupted('Empty JSON string');
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        return corrupted(err && err.message ? err.message : 'JSON parse error');
      }
    } else if (typeof bundleOrJson === 'object' && !Array.isArray(bundleOrJson) && !ArrayBuffer.isView(bundleOrJson) && !(bundleOrJson instanceof ArrayBuffer)) {
      parsed = bundleOrJson;
    } else {
      return verifyConfigurationBundle(bundleOrJson, options);
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return corrupted('Parsed JSON root must be an object');
    }

    const hasIntegrityField = Object.prototype.hasOwnProperty.call(parsed, 'integrity') && parsed.integrity !== undefined;
    const cleanBundle = stripBundleIntegrity(parsed);

    let digests;
    try {
      digests = await computeChunkedBackupIntegrityAsync(cleanBundle, {
        ...opts,
        canonicalize: true,
        stripIntegrity: false
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      return corrupted(err && err.message ? err.message : 'Failed to canonicalize bundle asynchronously');
    }

    const computed = {
      crc32: digests.crc32,
      sha256: digests.sha256,
      canonicalByteLength: digests.canonicalByteLength,
      yieldCount: digests.yieldCount,
      sliceCount: digests.sliceCount
    };

    if (!hasIntegrityField) {
      if (opts.requireSignature === true) {
        return {
          valid: false,
          signed: false,
          legacy: true,
          reason: 'missing_signature',
          bundle: cleanBundle,
          integrity: null,
          computed
        };
      }
      return {
        valid: true,
        signed: false,
        legacy: true,
        reason: null,
        bundle: cleanBundle,
        integrity: null,
        computed
      };
    }

    const integrity = parsed.integrity;
    if (!integrity || typeof integrity !== 'object' || Array.isArray(integrity)) {
      return {
        valid: false,
        signed: true,
        legacy: false,
        reason: 'checksum_mismatch',
        bundle: null,
        integrity: null,
        computed
      };
    }

    const alg = String(integrity.algorithm || '').trim().toLowerCase();
    const expectedCrc32 = typeof integrity.crc32 === 'string' ? integrity.crc32.trim().toLowerCase() : '';
    const expectedSha256 = typeof integrity.sha256 === 'string' ? integrity.sha256.trim().toLowerCase() : '';
    const hasValidHexFormat = /^[0-9a-f]{8}$/.test(expectedCrc32) && /^[0-9a-f]{64}$/.test(expectedSha256);
    const algMatches = alg === 'crc32+sha256';
    const crcMatches = hasValidHexFormat && constantTimeHexEqual(expectedCrc32, digests.crc32);
    const shaMatches = hasValidHexFormat && constantTimeHexEqual(expectedSha256, digests.sha256);
    const lenMatches = integrity.canonicalByteLength === undefined ||
      (Number.isSafeInteger(Number(integrity.canonicalByteLength)) &&
        Number(integrity.canonicalByteLength) === digests.canonicalByteLength);

    if (!algMatches || !crcMatches || !shaMatches || !lenMatches) {
      return {
        valid: false,
        signed: true,
        legacy: false,
        reason: 'checksum_mismatch',
        bundle: null,
        integrity,
        computed
      };
    }

    return {
      valid: true,
      signed: true,
      legacy: false,
      reason: null,
      bundle: cleanBundle,
      integrity,
      computed
    };
  }

  // ==========================================================================
  // OPT-04 — OffscreenCanvas Safe Fallback & Adaptive FiiO DAP Frame Governor
  // ==========================================================================
  const GOVERNOR_TIER_DESKTOP = 'desktop_60fps';
  const GOVERNOR_TIER_FIIO_DAP = 'fiio_dap_30fps';
  const GOVERNOR_TIER_LOW_POWER = 'low_power_30fps';
  const GOVERNOR_TIER_IDLE_SILENCE = 'idle_silence_15fps';
  const GOVERNOR_TIER_PAUSED = 'paused_0fps';

  function createAdaptiveCanvasRenderGovernor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const desktopFps = Number(opts.desktopFps) > 0 ? Number(opts.desktopFps) : 60;
    const dapFps = Number(opts.dapFps) > 0 ? Number(opts.dapFps) : 30;
    const idleFps = Number(opts.idleFps) > 0 ? Number(opts.idleFps) : 15;
    const idleSilenceThresholdMs = Number.isFinite(Number(opts.idleSilenceThresholdMs)) && Number(opts.idleSilenceThresholdMs) >= 0
      ? Number(opts.idleSilenceThresholdMs)
      : 1500;
    const frameToleranceMs = Number.isFinite(Number(opts.frameToleranceMs)) && Number(opts.frameToleranceMs) >= 0
      ? Number(opts.frameToleranceMs)
      : 0.25;
    const silenceRmsThreshold = Number.isFinite(Number(opts.silenceRmsThreshold)) && Number(opts.silenceRmsThreshold) >= 0
      ? Number(opts.silenceRmsThreshold)
      : 0.0005;
    const silencePeakThreshold = Number.isFinite(Number(opts.silencePeakThreshold)) && Number(opts.silencePeakThreshold) >= 0
      ? Number(opts.silencePeakThreshold)
      : 0.001;
    const silenceEnergyThreshold = Number.isFinite(Number(opts.silenceEnergyThreshold)) && Number(opts.silenceEnergyThreshold) >= 0
      ? Number(opts.silenceEnergyThreshold)
      : 0.002;
    const silenceDbThreshold = Number.isFinite(Number(opts.silenceDbThreshold))
      ? Number(opts.silenceDbThreshold)
      : -66;

    const desktopIntervalMs = 1000 / desktopFps;
    const dapIntervalMs = 1000 / dapFps;
    const idleIntervalMs = 1000 / idleFps;

    const winRef = opts.window || (typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
    const docRef = opts.document || (winRef && winRef.document ? winRef.document : (typeof document !== 'undefined' ? document : null));
    const OffscreenCtor = opts.OffscreenCanvas !== undefined
      ? opts.OffscreenCanvas
      : (winRef && typeof winRef.OffscreenCanvas === 'function'
        ? winRef.OffscreenCanvas
        : (typeof OffscreenCanvas === 'function' ? OffscreenCanvas : null));

    const preferOffscreen = opts.preferOffscreen !== false;
    const surfaceCache = typeof WeakMap === 'function' ? new WeakMap() : null;

    let configuredFiioDapMode = opts.fiioDapMode !== undefined
      ? Boolean(opts.fiioDapMode)
      : getFiioDapMode(opts.storage, winRef);
    let configuredLowPowerMode = Boolean(opts.lowPowerMode || opts.batterySaver);
    let configuredDocumentHidden = Boolean(opts.documentHidden);
    let configuredModalOccluded = Boolean(opts.modalOccluded || opts.occluded);

    let lastRenderMs = -1;
    let silenceStartMs = -1;
    let primarySurface = null;

    // Pre-allocated zero-allocation state struct mutated in-place on hot path
    const govState = {
      targetFps: configuredDocumentHidden || configuredModalOccluded
        ? 0
        : ((configuredFiioDapMode || configuredLowPowerMode) ? dapFps : desktopFps),
      frameIntervalMs: configuredDocumentHidden || configuredModalOccluded
        ? Infinity
        : ((configuredFiioDapMode || configuredLowPowerMode) ? dapIntervalMs : desktopIntervalMs),
      tier: configuredDocumentHidden || configuredModalOccluded
        ? GOVERNOR_TIER_PAUSED
        : (configuredFiioDapMode ? GOVERNOR_TIER_FIIO_DAP : (configuredLowPowerMode ? GOVERNOR_TIER_LOW_POWER : GOVERNOR_TIER_DESKTOP)),
      renderedFrames: 0,
      skippedFrames: 0,
      pausedFrames: 0,
      lastRenderMs: -1,
      silentDurationMs: 0,
      fiioDapMode: configuredFiioDapMode,
      lowPowerMode: configuredLowPowerMode,
      documentHidden: configuredDocumentHidden,
      modalOccluded: configuredModalOccluded,
      isOffscreen: false,
      surfaceMode: 'uninitialized',
      fallbackReason: null
    };

    function acquire2dContextSafe(target, ctxAttrs) {
      if (!target || typeof target.getContext !== 'function') return null;
      try {
        const ctx = target.getContext('2d', ctxAttrs);
        if (ctx) return ctx;
      } catch (_) {
        // Fallback for older Android WebViews rejecting context attribute dictionaries
      }
      try {
        return target.getContext('2d');
      } catch (_) {
        return null;
      }
    }

    function resolveCanvasSurface(canvas, surfaceOptions = {}) {
      const sOpts = surfaceOptions && typeof surfaceOptions === 'object' ? surfaceOptions : {};
      if (canvas && typeof canvas === 'object' && surfaceCache && surfaceCache.has(canvas)) {
        const cached = surfaceCache.get(canvas);
        primarySurface = cached;
        govState.isOffscreen = cached.isOffscreen;
        govState.surfaceMode = cached.mode;
        govState.fallbackReason = cached.fallbackReason;
        return cached;
      }

      const wantOffscreen = sOpts.preferOffscreen !== undefined ? Boolean(sOpts.preferOffscreen) : preferOffscreen;
      const ctxAttrs = {
        alpha: sOpts.alpha !== undefined ? Boolean(sOpts.alpha) : (opts.alpha !== false),
        desynchronized: sOpts.desynchronized !== undefined
          ? Boolean(sOpts.desynchronized)
          : Boolean(opts.desynchronized)
      };

      let targetCanvas = null;
      let ctx = null;
      let isOffscreen = false;
      let mode = 'unavailable';
      let fallbackReason = null;

      if (canvas && typeof canvas === 'object') {
        if (OffscreenCtor && canvas instanceof OffscreenCtor) {
          ctx = acquire2dContextSafe(canvas, ctxAttrs);
          if (ctx) {
            targetCanvas = canvas;
            isOffscreen = true;
            mode = 'offscreen';
          } else {
            fallbackReason = 'offscreen_2d_context_unavailable';
          }
        } else if (wantOffscreen) {
          if (typeof canvas.transferControlToOffscreen === 'function') {
            try {
              const transferred = canvas.transferControlToOffscreen();
              const offCtx = acquire2dContextSafe(transferred, ctxAttrs);
              if (transferred && offCtx) {
                targetCanvas = transferred;
                ctx = offCtx;
                isOffscreen = true;
                mode = 'offscreen';
              } else {
                fallbackReason = 'offscreen_2d_context_null';
              }
            } catch (err) {
              fallbackReason = (err && (err.name || err.message))
                ? String(err.name || err.message)
                : 'transferControlToOffscreen_failed';
            }
          } else {
            fallbackReason = 'transferControlToOffscreen_unsupported';
          }
        } else {
          fallbackReason = 'offscreen_disabled_by_config';
        }

        if (!ctx) {
          const mainCtx = acquire2dContextSafe(canvas, ctxAttrs);
          if (mainCtx) {
            targetCanvas = canvas;
            ctx = mainCtx;
            isOffscreen = false;
            mode = wantOffscreen ? 'main-thread-fallback' : 'main-thread';
          } else if (!fallbackReason) {
            fallbackReason = 'canvas_2d_context_unavailable';
          }
        }
      } else {
        const initW = Math.max(1, Math.floor(Number(sOpts.width || opts.width) || 300));
        const initH = Math.max(1, Math.floor(Number(sOpts.height || opts.height) || 150));
        if (wantOffscreen && typeof OffscreenCtor === 'function') {
          try {
            const standaloneOffscreen = new OffscreenCtor(initW, initH);
            const offCtx = acquire2dContextSafe(standaloneOffscreen, ctxAttrs);
            if (offCtx) {
              targetCanvas = standaloneOffscreen;
              ctx = offCtx;
              isOffscreen = true;
              mode = 'offscreen';
            } else {
              fallbackReason = 'standalone_offscreen_2d_null';
            }
          } catch (err) {
            fallbackReason = (err && (err.name || err.message))
              ? String(err.name || err.message)
              : 'OffscreenCanvas_constructor_failed';
          }
        } else if (wantOffscreen) {
          fallbackReason = 'OffscreenCanvas_unsupported';
        }

        if (!ctx && docRef && typeof docRef.createElement === 'function') {
          try {
            const domCanvas = docRef.createElement('canvas');
            domCanvas.width = initW;
            domCanvas.height = initH;
            const domCtx = acquire2dContextSafe(domCanvas, ctxAttrs);
            if (domCtx) {
              targetCanvas = domCanvas;
              ctx = domCtx;
              isOffscreen = false;
              mode = wantOffscreen ? 'main-thread-fallback' : 'main-thread';
            }
          } catch (_) {
            if (!fallbackReason) fallbackReason = 'dom_canvas_creation_failed';
          }
        }
      }

      const surface = {
        canvas: canvas || targetCanvas,
        targetCanvas,
        ctx,
        isOffscreen,
        mode,
        fallbackReason,
        resize(width, height) {
          const w = Math.max(1, Math.floor(Number(width) || 1));
          const h = Math.max(1, Math.floor(Number(height) || 1));
          if (!targetCanvas) return false;
          try {
            if (targetCanvas.width !== w) targetCanvas.width = w;
            if (targetCanvas.height !== h) targetCanvas.height = h;
            return true;
          } catch (_) {
            return false;
          }
        }
      };

      if (canvas && typeof canvas === 'object' && surfaceCache) {
        surfaceCache.set(canvas, surface);
      }
      primarySurface = surface;
      govState.isOffscreen = isOffscreen;
      govState.surfaceMode = mode;
      govState.fallbackReason = fallbackReason;
      return surface;
    }

    if (opts.canvas) {
      resolveCanvasSurface(opts.canvas, opts);
    }

    function evaluateFrameTargetInPlace(nowMs, telemetry) {
      const t = telemetry && typeof telemetry === 'object' ? telemetry : null;
      const safeNow = Number.isFinite(nowMs) ? nowMs : 0;

      // 1. Resolve visibility & modal occlusion (0fps immediate pause)
      let docHidden = configuredDocumentHidden;
      if (t && t.documentHidden !== undefined) {
        docHidden = Boolean(t.documentHidden);
      } else if (typeof opts.isDocumentHiddenFn === 'function') {
        docHidden = Boolean(opts.isDocumentHiddenFn());
      } else if (docRef && (docRef.hidden === true || docRef.visibilityState === 'hidden')) {
        docHidden = true;
      }

      let occluded = configuredModalOccluded;
      if (t && (t.modalOccluded !== undefined || t.occluded !== undefined || t.surfaceVisible !== undefined)) {
        if (t.modalOccluded !== undefined) occluded = Boolean(t.modalOccluded);
        else if (t.occluded !== undefined) occluded = Boolean(t.occluded);
        else if (t.surfaceVisible === false) occluded = true;
      } else if (typeof opts.isOccludedFn === 'function') {
        occluded = Boolean(opts.isOccludedFn());
      }

      const fiioMode = (t && t.fiioDapMode !== undefined) ? Boolean(t.fiioDapMode) : configuredFiioDapMode;
      const lowPower = (t && (t.lowPowerMode !== undefined || t.batterySaver !== undefined))
        ? Boolean(t.lowPowerMode !== undefined ? t.lowPowerMode : t.batterySaver)
        : configuredLowPowerMode;

      govState.documentHidden = docHidden;
      govState.modalOccluded = occluded;
      govState.fiioDapMode = fiioMode;
      govState.lowPowerMode = lowPower;

      if (docHidden || occluded) {
        govState.targetFps = 0;
        govState.frameIntervalMs = Infinity;
        govState.tier = GOVERNOR_TIER_PAUSED;
        return 0;
      }

      // 2. Resolve audio silence / idle duration (> 1.5s -> 15fps)
      let silentDuration = 0;
      if (t && (t.silentDurationMs !== undefined || t.idleMs !== undefined)) {
        const explicitSilentMs = Number(t.silentDurationMs !== undefined ? t.silentDurationMs : t.idleMs);
        silentDuration = Number.isFinite(explicitSilentMs) && explicitSilentMs > 0 ? explicitSilentMs : 0;
        if (silentDuration > 0) {
          silenceStartMs = safeNow - silentDuration;
        } else {
          silenceStartMs = -1;
        }
      } else if (t) {
        let isCurrentlySilent = false;
        let hasSignalTelemetry = false;

        if (t.isSilent !== undefined) {
          hasSignalTelemetry = true;
          isCurrentlySilent = Boolean(t.isSilent);
        } else if (t.audioPaused === true || t.isAudioActive === false || t.playing === false) {
          hasSignalTelemetry = true;
          isCurrentlySilent = true;
        } else {
          const hasRms = t.rms !== undefined && Number.isFinite(t.rms);
          const hasPeak = t.peak !== undefined && Number.isFinite(t.peak);
          const hasEnergy = t.overallEnergy !== undefined && Number.isFinite(t.overallEnergy);
          const hasRmsDb = t.rmsDb !== undefined && Number.isFinite(t.rmsDb);

          if (hasRms || hasPeak || hasEnergy || hasRmsDb) {
            hasSignalTelemetry = true;
            const rmsQuiet = !hasRms || t.rms < silenceRmsThreshold;
            const peakQuiet = !hasPeak || t.peak < silencePeakThreshold;
            const energyQuiet = !hasEnergy || t.overallEnergy < silenceEnergyThreshold;
            const dbQuiet = !hasRmsDb || t.rmsDb <= silenceDbThreshold;
            isCurrentlySilent = rmsQuiet && peakQuiet && energyQuiet && dbQuiet;
          }
        }

        if (hasSignalTelemetry) {
          if (isCurrentlySilent) {
            if (silenceStartMs < 0 || safeNow < silenceStartMs) {
              silenceStartMs = safeNow;
            }
            silentDuration = safeNow - silenceStartMs;
          } else {
            silenceStartMs = -1;
            silentDuration = 0;
          }
        } else {
          silenceStartMs = -1;
          silentDuration = 0;
        }
      } else {
        silenceStartMs = -1;
        silentDuration = 0;
      }

      govState.silentDurationMs = silentDuration;

      if (silentDuration > idleSilenceThresholdMs) {
        govState.targetFps = idleFps;
        govState.frameIntervalMs = idleIntervalMs;
        govState.tier = GOVERNOR_TIER_IDLE_SILENCE;
        return idleFps;
      }

      if (fiioMode) {
        govState.targetFps = dapFps;
        govState.frameIntervalMs = dapIntervalMs;
        govState.tier = GOVERNOR_TIER_FIIO_DAP;
        return dapFps;
      }

      if (lowPower) {
        govState.targetFps = dapFps;
        govState.frameIntervalMs = dapIntervalMs;
        govState.tier = GOVERNOR_TIER_LOW_POWER;
        return dapFps;
      }

      govState.targetFps = desktopFps;
      govState.frameIntervalMs = desktopIntervalMs;
      govState.tier = GOVERNOR_TIER_DESKTOP;
      return desktopFps;
    }

    function resolveTargetFps(nowMs, telemetry) {
      return evaluateFrameTargetInPlace(nowMs, telemetry);
    }

    function shouldRenderFrame(nowMs, telemetry) {
      const safeNow = Number.isFinite(nowMs)
        ? nowMs
        : (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
      const fps = evaluateFrameTargetInPlace(safeNow, telemetry);

      if (fps <= 0) {
        govState.skippedFrames += 1;
        govState.pausedFrames += 1;
        return false;
      }

      const interval = govState.frameIntervalMs;
      if (lastRenderMs < 0 || safeNow < lastRenderMs) {
        lastRenderMs = safeNow;
        govState.lastRenderMs = safeNow;
        govState.renderedFrames += 1;
        return true;
      }

      const elapsed = safeNow - lastRenderMs;
      if (elapsed + frameToleranceMs >= interval) {
        lastRenderMs = safeNow;
        govState.lastRenderMs = safeNow;
        govState.renderedFrames += 1;
        return true;
      }

      govState.skippedFrames += 1;
      return false;
    }

    function setMode(patch = {}) {
      if (!patch || typeof patch !== 'object') return govState;
      if (patch.fiioDapMode !== undefined) configuredFiioDapMode = Boolean(patch.fiioDapMode);
      if (patch.lowPowerMode !== undefined) configuredLowPowerMode = Boolean(patch.lowPowerMode);
      if (patch.batterySaver !== undefined) configuredLowPowerMode = Boolean(patch.batterySaver);
      if (patch.documentHidden !== undefined) configuredDocumentHidden = Boolean(patch.documentHidden);
      if (patch.modalOccluded !== undefined) configuredModalOccluded = Boolean(patch.modalOccluded);
      if (patch.occluded !== undefined) configuredModalOccluded = Boolean(patch.occluded);
      evaluateFrameTargetInPlace(lastRenderMs >= 0 ? lastRenderMs : 0, null);
      return govState;
    }

    function reset() {
      lastRenderMs = -1;
      silenceStartMs = -1;
      govState.renderedFrames = 0;
      govState.skippedFrames = 0;
      govState.pausedFrames = 0;
      govState.lastRenderMs = -1;
      govState.silentDurationMs = 0;
      evaluateFrameTargetInPlace(0, null);
      return govState;
    }

    return {
      shouldRenderFrame,
      resolveTargetFps,
      resolveCanvasSurface,
      getSurface() { return primarySurface; },
      getState() { return govState; },
      setMode,
      reset
    };
  }

  // ==========================================================================
  // UPG-10 — Zero-Allocation Ring-Buffer FPS, p99 Frame-Time & Render Backend Telemetry Monitor
  // ==========================================================================
  const VISUALIZER_BACKEND_OFFSCREEN = 'OffscreenWorker';
  const VISUALIZER_BACKEND_MAIN_2D = 'MainThread2D';
  const VISUALIZER_BACKEND_DAP_ECO = 'DapEcoThrottled';

  function normalizeVisualizerRenderBackend(rawBackend, flags) {
    if (flags && typeof flags === 'object') {
      if (flags.fiioDapMode || flags.lowPowerMode || flags.dapEcoThrottled) {
        return VISUALIZER_BACKEND_DAP_ECO;
      }
      if (flags.isOffscreen || flags.offscreenWorker || flags.surfaceMode === 'offscreen') {
        return VISUALIZER_BACKEND_OFFSCREEN;
      }
    }
    if (typeof rawBackend === 'string') {
      const s = rawBackend.trim();
      if (
        s === VISUALIZER_BACKEND_OFFSCREEN ||
        s === 'offscreen' ||
        s === 'offscreen_worker' ||
        s === 'OffscreenCanvas'
      ) {
        return VISUALIZER_BACKEND_OFFSCREEN;
      }
      if (
        s === VISUALIZER_BACKEND_DAP_ECO ||
        s === 'dap' ||
        s === 'dap_eco' ||
        s === 'eco' ||
        s === 'fiio_dap_30fps' ||
        s === 'low_power_30fps' ||
        s === 'idle_silence_15fps'
      ) {
        return VISUALIZER_BACKEND_DAP_ECO;
      }
      if (
        s === VISUALIZER_BACKEND_MAIN_2D ||
        s === 'main' ||
        s === 'main_2d' ||
        s === '2d'
      ) {
        return VISUALIZER_BACKEND_MAIN_2D;
      }
    }
    return VISUALIZER_BACKEND_MAIN_2D;
  }

  function createVisualizerFpsMonitor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const rawWindow = Math.floor(Number(opts.windowSize) || 120);
    const windowSize = Math.max(8, Math.min(1024, rawWindow > 0 ? rawWindow : 120));
    const lockedTargetFps = Number(opts.targetFps) > 0 ? Number(opts.targetFps) : 0;
    const dapTargetFps = Number(opts.dapTargetFps) > 0 ? Number(opts.dapTargetFps) : 22;
    const dropThresholdMultiplier = Number.isFinite(Number(opts.dropThresholdMultiplier)) && Number(opts.dropThresholdMultiplier) > 1.05
      ? Number(opts.dropThresholdMultiplier)
      : 1.65;
    const pauseResetThresholdMs = Number.isFinite(Number(opts.pauseResetThresholdMs)) && Number(opts.pauseResetThresholdMs) >= 100
      ? Number(opts.pauseResetThresholdMs)
      : 2000;

    const ringDeltas = new Float64Array(windowSize);
    const sortedDeltas = new Float64Array(windowSize);

    let writeIndex = 0;
    let sampleCount = 0;
    let rollingSumMs = 0;
    let lastFrameMs = -1;
    let totalFrames = 0;
    let droppedFrames = 0;
    let throttledFrames = 0;
    let activeBackend = normalizeVisualizerRenderBackend(opts.backend, opts);

    // Pre-allocated single snapshot struct mutated in-place (0 per-frame heap allocations)
    const snapshot = {
      fps: 0,
      rollingFps: 0,
      instantFps: 0,
      avgFrameMs: 0,
      p99Ms: 0,
      p95Ms: 0,
      minFrameMs: 0,
      maxFrameMs: 0,
      droppedFrames: 0,
      throttledFrames: 0,
      totalFrames: 0,
      sampleCount: 0,
      windowSize,
      targetFps: activeBackend === VISUALIZER_BACKEND_DAP_ECO ? dapTargetFps : (lockedTargetFps || 60),
      backend: activeBackend,
      renderBackend: activeBackend,
      isHealthy: true
    };

    function syncBackendOnSnapshot() {
      snapshot.backend = activeBackend;
      snapshot.renderBackend = activeBackend;
      if (sampleCount === 0) {
        snapshot.targetFps = activeBackend === VISUALIZER_BACKEND_DAP_ECO
          ? dapTargetFps
          : (lockedTargetFps || 60);
      }
    }

    function setBackend(nextBackend) {
      activeBackend = normalizeVisualizerRenderBackend(nextBackend, null);
      syncBackendOnSnapshot();
      return activeBackend;
    }

    function updateBackendFlags(isOffscreen, isDapEcoThrottled) {
      if (isDapEcoThrottled) {
        activeBackend = VISUALIZER_BACKEND_DAP_ECO;
      } else if (isOffscreen) {
        activeBackend = VISUALIZER_BACKEND_OFFSCREEN;
      } else {
        activeBackend = VISUALIZER_BACKEND_MAIN_2D;
      }
      syncBackendOnSnapshot();
      return activeBackend;
    }

    function recordEcoSkip() {
      throttledFrames += 1;
      snapshot.throttledFrames = throttledFrames;
      return throttledFrames;
    }

    function resetGap() {
      lastFrameMs = -1;
      return snapshot;
    }

    function reset() {
      writeIndex = 0;
      sampleCount = 0;
      rollingSumMs = 0;
      lastFrameMs = -1;
      totalFrames = 0;
      droppedFrames = 0;
      throttledFrames = 0;
      ringDeltas.fill(0);
      sortedDeltas.fill(0);

      snapshot.fps = 0;
      snapshot.rollingFps = 0;
      snapshot.instantFps = 0;
      snapshot.avgFrameMs = 0;
      snapshot.p99Ms = 0;
      snapshot.p95Ms = 0;
      snapshot.minFrameMs = 0;
      snapshot.maxFrameMs = 0;
      snapshot.droppedFrames = 0;
      snapshot.throttledFrames = 0;
      snapshot.totalFrames = 0;
      snapshot.sampleCount = 0;
      snapshot.isHealthy = true;
      syncBackendOnSnapshot();
      return snapshot;
    }

    function recordFrame(nowMs, backendHint) {
      if (backendHint !== undefined && backendHint !== null) {
        if (typeof backendHint === 'string') {
          activeBackend = normalizeVisualizerRenderBackend(backendHint, null);
        } else if (typeof backendHint === 'object') {
          activeBackend = normalizeVisualizerRenderBackend(backendHint.backend, backendHint);
        }
        snapshot.backend = activeBackend;
        snapshot.renderBackend = activeBackend;
      }

      if (!Number.isFinite(nowMs)) {
        return snapshot;
      }

      if (lastFrameMs < 0) {
        lastFrameMs = nowMs;
        totalFrames += 1;
        snapshot.totalFrames = totalFrames;
        syncBackendOnSnapshot();
        return snapshot;
      }

      const dtMs = nowMs - lastFrameMs;
      if (dtMs <= 0) {
        lastFrameMs = nowMs;
        totalFrames += 1;
        snapshot.totalFrames = totalFrames;
        return snapshot;
      }

      if (dtMs > pauseResetThresholdMs) {
        // Long stream pause / background tab gap — reset anchor without polluting frame telemetry
        lastFrameMs = nowMs;
        totalFrames += 1;
        snapshot.totalFrames = totalFrames;
        return snapshot;
      }

      lastFrameMs = nowMs;
      totalFrames += 1;

      let oldVal = 0;
      let sortedCountBeforeInsert = sampleCount;
      if (sampleCount === windowSize) {
        oldVal = ringDeltas[writeIndex];
        let lo = 0;
        let hi = sampleCount - 1;
        let remIdx = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >>> 1;
          const mv = sortedDeltas[mid];
          if (mv === oldVal) {
            remIdx = mid;
            break;
          } else if (mv < oldVal) {
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        if (remIdx < 0) {
          remIdx = 0;
          for (let i = 0; i < sampleCount; i++) {
            if (sortedDeltas[i] === oldVal) {
              remIdx = i;
              break;
            }
          }
        }
        if (remIdx < sampleCount - 1) {
          sortedDeltas.copyWithin(remIdx, remIdx + 1, sampleCount);
        }
        sortedCountBeforeInsert = sampleCount - 1;
      }

      let ilo = 0;
      let ihi = sortedCountBeforeInsert;
      while (ilo < ihi) {
        const mid = (ilo + ihi) >>> 1;
        if (sortedDeltas[mid] <= dtMs) {
          ilo = mid + 1;
        } else {
          ihi = mid;
        }
      }
      if (ilo < sortedCountBeforeInsert) {
        sortedDeltas.copyWithin(ilo + 1, ilo, sortedCountBeforeInsert);
      }
      sortedDeltas[ilo] = dtMs;

      ringDeltas[writeIndex] = dtMs;
      writeIndex = (writeIndex + 1) % windowSize;
      if (sampleCount < windowSize) {
        sampleCount += 1;
      }

      if (writeIndex === 0) {
        let exactSum = 0;
        for (let i = 0; i < sampleCount; i++) {
          exactSum += ringDeltas[i];
        }
        rollingSumMs = exactSum;
      } else {
        rollingSumMs += dtMs - oldVal;
        if (rollingSumMs < 0) rollingSumMs = 0;
      }

      // Resolve effective target cadence (120Hz ProMotion / 60Hz Desktop / 22Hz DAP Eco)
      let effTargetFps = 60;
      if (activeBackend === VISUALIZER_BACKEND_DAP_ECO) {
        effTargetFps = dapTargetFps;
      } else if (lockedTargetFps > 0) {
        effTargetFps = lockedTargetFps;
      } else {
        const medianMs = sortedDeltas[sampleCount >>> 1];
        if (sampleCount >= 3 && medianMs > 0 && medianMs < 11.5) {
          effTargetFps = 120;
        } else {
          effTargetFps = 60;
        }
      }

      const expectedIntervalMs = 1000 / effTargetFps;
      if (dtMs > expectedIntervalMs * dropThresholdMultiplier) {
        const missed = Math.max(1, Math.round(dtMs / expectedIntervalMs) - 1);
        droppedFrames += missed;
      }

      const avgMs = rollingSumMs / sampleCount;
      const rawRollingFps = avgMs > 0 ? 1000 / avgMs : 0;
      const rawInstantFps = 1000 / dtMs;
      const p99Idx = Math.min(sampleCount - 1, Math.max(0, Math.ceil(sampleCount * 0.99) - 1));
      const p95Idx = Math.min(sampleCount - 1, Math.max(0, Math.ceil(sampleCount * 0.95) - 1));
      const rawP99 = sortedDeltas[p99Idx];
      const rawP95 = sortedDeltas[p95Idx];

      snapshot.fps = Math.round(rawRollingFps);
      snapshot.rollingFps = Math.round(rawRollingFps * 10) / 10;
      snapshot.instantFps = Math.round(rawInstantFps * 10) / 10;
      snapshot.avgFrameMs = Math.round(avgMs * 100) / 100;
      snapshot.p99Ms = Math.round(rawP99 * 100) / 100;
      snapshot.p95Ms = Math.round(rawP95 * 100) / 100;
      snapshot.minFrameMs = Math.round(sortedDeltas[0] * 100) / 100;
      snapshot.maxFrameMs = Math.round(sortedDeltas[sampleCount - 1] * 100) / 100;
      snapshot.droppedFrames = droppedFrames;
      snapshot.throttledFrames = throttledFrames;
      snapshot.totalFrames = totalFrames;
      snapshot.sampleCount = sampleCount;
      snapshot.targetFps = effTargetFps;
      snapshot.backend = activeBackend;
      snapshot.renderBackend = activeBackend;
      snapshot.isHealthy = rawP99 <= expectedIntervalMs * dropThresholdMultiplier;

      return snapshot;
    }

    function getSnapshot() {
      return snapshot;
    }

    return {
      recordFrame,
      recordEcoSkip,
      setBackend,
      updateBackendFlags,
      getSnapshot,
      resetGap,
      reset,
      ringDeltas,
      sortedDeltas
    };
  }

  function formatVisualizerRenderTelemetry(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') {
      return `-- FPS · ${VISUALIZER_BACKEND_MAIN_2D} · Chờ khung hình`;
    }
    const backend = normalizeVisualizerRenderBackend(snapshot.backend || snapshot.renderBackend, snapshot);
    const hasSamples = (Number(snapshot.sampleCount) > 0) || (Number(snapshot.rollingFps) > 0) || (Number(snapshot.fps) > 0);
    if (!hasSamples) {
      return `-- FPS · ${backend} · Chờ khung hình`;
    }
    const fpsVal = Math.max(
      0,
      Math.round(Number(snapshot.fps !== undefined ? snapshot.fps : snapshot.rollingFps) || 0)
    );
    const p99Val = Math.max(0, Number(snapshot.p99Ms) || 0).toFixed(1);
    const drops = Math.max(0, Math.floor(Number(snapshot.droppedFrames) || 0));
    return `${fpsVal} FPS · ${backend} · p99 ${p99Val}ms · Drop ${drops}`;
  }

  // ==========================================================================
  // BUG-05 — Safe ISO BMFF / MP4 / M4A / ALAC Atom Parser, 64-Bit Extended Boxes & Tail-moov Range 206 Detection
  // ==========================================================================
  const MP4_MAX_TAIL_RANGE_BYTES = 8 * 1024 * 1024; // 8 MiB safety ceiling (matches CloudMetadata.MAX_RANGE)
  const MP4_DEFAULT_TAIL_PROBE_BYTES = 262144;      // 256 KiB default moov probe when totalFileSize is unknown
  const MP4_MAX_ATOM_WALK_STEPS = 4096;
  const MP4_MAX_NESTING_DEPTH = 12;
  const MP4_AAC_SAMPLE_RATES = [
    96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350
  ];

  function parseSafeMp4AlacBoxMetadata(buffer, totalFileSize = 0) {
    const safeTotalSize = Number.isFinite(Number(totalFileSize)) && Number(totalFileSize) > 0
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(Number(totalFileSize)))
      : 0;

    const makeEmpty = (error, byteLength = 0, truncated = true) => ({
      valid: false,
      containerValid: false,
      format: 'M4A',
      container: 'MP4',
      codec: 'unknown',
      majorBrand: '',
      compatibleBrands: [],
      sampleRate: 0,
      channels: 0,
      bitDepth: 0,
      frameLength: 0,
      avgBitRate: 0,
      timescale: 0,
      durationUnits: 0,
      mdhdVersion: -1,
      durationSeconds: 0,
      alacCookie: null,
      hasFtyp: false,
      hasMoov: false,
      hasMdat: false,
      mdatBeforeMoov: false,
      mdatOffset: -1,
      mdatSize: 0,
      used64BitBox: false,
      corruptedBox: false,
      needsTailRange: false,
      recommendedTailOffset: -1,
      recommendedTailLength: 0,
      recommendedRangeHeader: null,
      atomsVisited: [],
      byteLength,
      totalFileSize: safeTotalSize,
      truncated,
      error
    });

    if (!buffer) return makeEmpty('empty_buffer', 0, true);

    let u8 = null;
    try {
      if (buffer instanceof Uint8Array) {
        u8 = buffer;
      } else if (ArrayBuffer.isView(buffer) && buffer.buffer instanceof ArrayBuffer) {
        u8 = new Uint8Array(buffer.buffer, buffer.byteOffset || 0, buffer.byteLength || 0);
      } else if (buffer instanceof ArrayBuffer) {
        u8 = new Uint8Array(buffer);
      } else if (Array.isArray(buffer)) {
        u8 = Uint8Array.from(buffer);
      } else {
        return makeEmpty('invalid_buffer_type', 0, true);
      }
    } catch (_) {
      return makeEmpty('invalid_buffer_view', 0, true);
    }

    const byteLength = u8.byteLength;
    if (byteLength === 0) return makeEmpty('empty_buffer', 0, true);
    if (byteLength < 8) return makeEmpty('truncated_mp4_box_header', byteLength, true);

    const view = new DataView(u8.buffer, u8.byteOffset, byteLength);
    const hasBytes = (offset, length) =>
      Number.isInteger(offset) && Number.isInteger(length) && offset >= 0 && length >= 0 && (offset + length) <= byteLength;

    const ascii = (offset, length) => {
      if (!hasBytes(offset, length)) return '';
      let out = '';
      for (let i = 0; i < length; i++) {
        out += String.fromCharCode(u8[offset + i]);
      }
      return out;
    };

    const isPrintableFourCC = fourCC => {
      if (!fourCC || fourCC.length !== 4) return false;
      for (let i = 0; i < 4; i++) {
        const c = fourCC.charCodeAt(i);
        // Allow standard printable ASCII 0x20..0x7E and QuickTime © (0xA9) prefix atoms
        if (!((c >= 0x20 && c <= 0x7e) || c === 0xa9)) return false;
      }
      return true;
    };

    const u16BE = off => hasBytes(off, 2) ? view.getUint16(off, false) : null;
    const u32BE = off => hasBytes(off, 4) ? view.getUint32(off, false) : null;
    const u64BE = off => {
      if (!hasBytes(off, 8)) return null;
      const hi = view.getUint32(off, false);
      const lo = view.getUint32(off + 4, false);
      const combined = hi * 4294967296 + lo;
      return Number.isSafeInteger(combined) ? combined : Number.MAX_SAFE_INTEGER;
    };

    let majorBrand = '';
    const compatibleBrands = [];
    let hasFtyp = false;
    let hasMoov = false;
    let hasMdat = false;
    let mdatBeforeMoov = false;
    let mdatOffset = -1;
    let mdatSize = 0;
    let mdatEndOffset = -1;
    let truncatedMoovOffset = -1;
    let truncatedMoovSize = 0;
    let used64BitBox = false;
    let corruptedBox = false;
    let truncated = false;
    let errorCode = null;
    let walkSteps = 0;
    const atomsVisited = [];

    // Movie-level fallback duration (mvhd)
    let mvhdTimescale = 0;
    let mvhdDurationUnits = 0;
    let mvhdVersion = -1;

    // Committed audio track metadata
    let bestAudio = null;
    let fallbackTrackDuration = null;

    function recordAtom(type) {
      if (atomsVisited.length < 64) {
        atomsVisited.push(type);
      }
    }

    function readBoxHeader(pos, parentLimit, depth) {
      if (pos + 8 > parentLimit || !hasBytes(pos, 8)) {
        if (pos < parentLimit) truncated = true;
        return null;
      }
      const size32 = u32BE(pos);
      const type = ascii(pos + 4, 4);

      if (!isPrintableFourCC(type)) {
        corruptedBox = true;
        errorCode = errorCode || 'invalid_mp4_fourcc';
        return null;
      }

      if (size32 === 1) {
        used64BitBox = true;
        if (pos + 16 > parentLimit || !hasBytes(pos, 16)) {
          truncated = true;
          errorCode = errorCode || 'truncated_mp4_largesize_header';
          return null;
        }
        const largeSize = u64BE(pos + 8);
        if (largeSize === null || largeSize < 16) {
          corruptedBox = true;
          errorCode = errorCode || 'invalid_mp4_largesize';
          return null;
        }
        return {
          type,
          headerSize: 16,
          boxSize: largeSize,
          bodyOffset: pos + 16,
          declaredEnd: pos + largeSize,
          isLargeSize: true,
          isUnboundedZero: false
        };
      }

      if (size32 === 0) {
        // Only top-level trailing 'mdat' after a valid 'moov' may legitimately carry size === 0 (to EOF).
        // Any other boxSize === 0 is treated as corrupted/unbounded and terminated immediately (0-loop guard).
        if (depth === 0 && type === 'mdat' && hasMoov) {
          const effectiveEnd = safeTotalSize > pos ? safeTotalSize : byteLength;
          const inferredSize = Math.max(8, effectiveEnd - pos);
          return {
            type,
            headerSize: 8,
            boxSize: inferredSize,
            bodyOffset: pos + 8,
            declaredEnd: effectiveEnd,
            isLargeSize: false,
            isUnboundedZero: true
          };
        }
        corruptedBox = true;
        errorCode = errorCode || 'invalid_mp4_box_size';
        return null;
      }

      if (size32 < 8) {
        corruptedBox = true;
        errorCode = errorCode || 'invalid_mp4_box_size';
        return null;
      }

      return {
        type,
        headerSize: 8,
        boxSize: size32,
        bodyOffset: pos + 8,
        declaredEnd: pos + size32,
        isLargeSize: false,
        isUnboundedZero: false
      };
    }

    function parseDurationHeaderBox(bodyOffset, availEnd) {
      const avail = availEnd - bodyOffset;
      if (avail < 20 || !hasBytes(bodyOffset, 20)) {
        truncated = true;
        return null;
      }
      const version = u8[bodyOffset];
      if (version === 1) {
        if (avail < 32 || !hasBytes(bodyOffset, 32)) {
          truncated = true;
          return null;
        }
        const ts = u32BE(bodyOffset + 20) || 0;
        const dur64 = u64BE(bodyOffset + 24);
        const validDur = (dur64 !== null && dur64 < Number.MAX_SAFE_INTEGER) ? dur64 : 0;
        return { version: 1, timescale: ts, durationUnits: validDur };
      }
      const ts = u32BE(bodyOffset + 12) || 0;
      const dur32 = u32BE(bodyOffset + 16);
      const validDur = (dur32 !== null && dur32 !== 0xffffffff) ? dur32 : 0;
      return { version: 0, timescale: ts, durationUnits: validDur };
    }

    function parseAlacMagicCookieBox(cookieBodyOffset, cookieAvailEnd, trackCtx) {
      const bodyLen = cookieAvailEnd - cookieBodyOffset;
      if (bodyLen < 24 || !hasBytes(cookieBodyOffset, Math.min(bodyLen, 28))) {
        truncated = true;
        return false;
      }
      // Standard ALACSpecificConfig FullBox has 4-byte version/flags (28+ bytes body, 36+ bytes total box);
      // raw 24-byte cookie (32-byte box) is also supported gracefully.
      const cfgOff = bodyLen >= 28 ? cookieBodyOffset + 4 : cookieBodyOffset;
      if (!hasBytes(cfgOff, 24)) {
        truncated = true;
        return false;
      }
      const frameLength = u32BE(cfgOff) || 0;
      const compatibleVersion = u8[cfgOff + 4];
      const bitDepth = u8[cfgOff + 5];
      const pb = u8[cfgOff + 6];
      const mb = u8[cfgOff + 7];
      const kb = u8[cfgOff + 8];
      const numChannels = u8[cfgOff + 9];
      const maxRun = u16BE(cfgOff + 10) || 0;
      const maxFrameBytes = u32BE(cfgOff + 12) || 0;
      const avgBitRate = u32BE(cfgOff + 16) || 0;
      const sampleRate = u32BE(cfgOff + 20) || 0;

      if (sampleRate > 0 && numChannels > 0 && bitDepth > 0) {
        trackCtx.codec = 'alac';
        trackCtx.sampleRate = sampleRate;
        trackCtx.channels = numChannels;
        trackCtx.bitDepth = bitDepth;
        trackCtx.frameLength = frameLength;
        trackCtx.avgBitRate = avgBitRate;
        trackCtx.alacCookie = {
          frameLength,
          compatibleVersion,
          bitDepth,
          pb,
          mb,
          kb,
          channels: numChannels,
          maxRun,
          maxFrameBytes,
          avgBitRate,
          sampleRate
        };
        return true;
      }
      return false;
    }

    function parseEsdsBox(esdsBody, esdsEnd, trackCtx) {
      // Scan ISO 14496-1 DecoderSpecificInfo tag (0x05) inside esds FullBox for AudioSpecificConfig sampleRate
      if (esdsEnd - esdsBody < 9 || !hasBytes(esdsBody, 9)) return;
      const limit = Math.min(byteLength, esdsEnd);
      for (let p = esdsBody + 4; p + 4 <= limit; p++) {
        if (u8[p] === 0x05) {
          let lenPos = p + 1;
          let descLen = 0;
          for (let k = 0; k < 4 && lenPos < limit; k++) {
            const b = u8[lenPos++];
            descLen = (descLen << 7) | (b & 0x7f);
            if ((b & 0x80) === 0) break;
          }
          if (descLen >= 2 && lenPos + 2 <= limit) {
            const b0 = u8[lenPos];
            const b1 = u8[lenPos + 1];
            let audioObjType = (b0 >> 3) & 0x1f;
            let freqIdx = ((b0 & 0x07) << 1) | ((b1 >> 7) & 0x01);
            let chanCfg = (b1 >> 3) & 0x0f;
            if (audioObjType === 31 && lenPos + 5 <= limit) {
              // Escape 6-bit audioObjectType
              freqIdx = ((b1 & 0x01) << 3) | ((u8[lenPos + 2] >> 5) & 0x07);
            }
            if (freqIdx === 0x0f && lenPos + 5 <= limit) {
              const explicitRate = ((b1 & 0x7f) << 17) | (u8[lenPos + 2] << 9) | (u8[lenPos + 3] << 1) | (u8[lenPos + 4] >> 7);
              if (explicitRate > 0) trackCtx.sampleRate = explicitRate;
            } else if (freqIdx >= 0 && freqIdx < MP4_AAC_SAMPLE_RATES.length) {
              trackCtx.sampleRate = MP4_AAC_SAMPLE_RATES[freqIdx];
            }
            if (chanCfg > 0 && chanCfg <= 8) {
              trackCtx.channels = chanCfg;
            }
            break;
          }
        }
      }
    }

    function parseDflaBox(dflaBody, dflaEnd, trackCtx) {
      // ISO 14496-12 FLACSpecificBox ('dfLa'): 4B version/flags + FLAC metadata blocks (block 0 = 34B STREAMINFO)
      const bodyLen = dflaEnd - dflaBody;
      if (bodyLen < 42 || !hasBytes(dflaBody, 42)) {
        truncated = true;
        return;
      }
      const blockPos = dflaBody + 4;
      const blockType = u8[blockPos] & 0x7f;
      const blockLen = (u8[blockPos + 1] << 16) | (u8[blockPos + 2] << 8) | u8[blockPos + 3];
      const si = blockPos + 4;
      if (blockType === 0 && blockLen >= 34 && hasBytes(si, 34)) {
        const sr = (u8[si + 10] << 12) | (u8[si + 11] << 4) | (u8[si + 12] >> 4);
        const ch = ((u8[si + 12] >> 1) & 0x07) + 1;
        const bd = (((u8[si + 12] & 0x01) << 4) | (u8[si + 13] >> 4)) + 1;
        if (sr > 0) trackCtx.sampleRate = sr;
        if (ch > 0) trackCtx.channels = ch;
        if (bd > 0) trackCtx.bitDepth = bd;
        trackCtx.codec = 'flac';
      }
    }

    function walkSampleEntryChildren(startPos, endLimit, trackCtx, depth) {
      let pos = startPos;
      while (pos + 8 <= endLimit && walkSteps < MP4_MAX_ATOM_WALK_STEPS && depth <= MP4_MAX_NESTING_DEPTH) {
        walkSteps += 1;
        const child = readBoxHeader(pos, endLimit, depth);
        if (!child) break;
        recordAtom(child.type);

        const childAvailEnd = Math.min(endLimit, child.declaredEnd);
        if (child.declaredEnd > endLimit) truncated = true;

        if (child.type === 'alac') {
          parseAlacMagicCookieBox(child.bodyOffset, childAvailEnd, trackCtx);
        } else if (child.type === 'wave') {
          walkSampleEntryChildren(child.bodyOffset, childAvailEnd, trackCtx, depth + 1);
        } else if (child.type === 'esds') {
          parseEsdsBox(child.bodyOffset, childAvailEnd, trackCtx);
        } else if (child.type === 'dfLa') {
          parseDflaBox(child.bodyOffset, childAvailEnd, trackCtx);
        }

        if (child.declaredEnd <= pos || child.declaredEnd > endLimit) break;
        pos = child.declaredEnd;
      }
    }

    function parseStsdBox(bodyOffset, availEnd, trackCtx, depth) {
      if (availEnd - bodyOffset < 8 || !hasBytes(bodyOffset, 8)) {
        truncated = true;
        return;
      }
      const entryCount = Math.min(16, u32BE(bodyOffset + 4) || 0);
      let entryPos = bodyOffset + 8;

      for (let i = 0; i < entryCount && entryPos + 8 <= availEnd && walkSteps < MP4_MAX_ATOM_WALK_STEPS; i++) {
        walkSteps += 1;
        const entry = readBoxHeader(entryPos, availEnd, depth + 1);
        if (!entry) break;
        recordAtom(entry.type);

        const entryAvailEnd = Math.min(availEnd, entry.declaredEnd);
        if (entry.declaredEnd > availEnd) truncated = true;

        const lowerType = entry.type.toLowerCase();
        const isAudioEntry = (
          entry.type === 'alac' ||
          entry.type === 'mp4a' ||
          entry.type === 'fLaC' ||
          lowerType === 'flac' ||
          entry.type === 'lpcm' ||
          entry.type === 'twos' ||
          entry.type === 'sowt' ||
          entry.type === 'in24' ||
          entry.type === 'in32'
        );

        if (isAudioEntry && entryAvailEnd - entry.bodyOffset >= 28 && hasBytes(entry.bodyOffset, 28)) {
          const eb = entry.bodyOffset;
          const soundVersion = u16BE(eb + 8) || 0;
          const aseChannels = u16BE(eb + 16) || 0;
          const aseSampleSize = u16BE(eb + 18) || 0;
          const aseSampleRateFixed = u32BE(eb + 24) || 0;
          const aseSampleRate = aseSampleRateFixed >>> 16;

          if (!trackCtx.codec) {
            trackCtx.codec = lowerType === 'flac' ? 'flac' : entry.type;
          }
          if (aseChannels > 0 && !trackCtx.channels) trackCtx.channels = aseChannels;
          if (aseSampleSize > 0 && !trackCtx.bitDepth) trackCtx.bitDepth = aseSampleSize;
          if (aseSampleRate > 0 && !trackCtx.sampleRate) trackCtx.sampleRate = aseSampleRate;

          let childOffset = eb + 28;
          if (soundVersion === 1 && eb + 44 <= entryAvailEnd) {
            childOffset = eb + 44;
          } else if (soundVersion === 2 && eb + 64 <= entryAvailEnd) {
            childOffset = eb + 64;
          }

          if (childOffset + 8 <= entryAvailEnd) {
            walkSampleEntryChildren(childOffset, entryAvailEnd, trackCtx, depth + 2);
          }
        }

        if (entry.declaredEnd <= entryPos || entry.declaredEnd > availEnd) break;
        entryPos = entry.declaredEnd;
      }
    }

    function walkContainer(startPos, limitEnd, depth, trackCtx) {
      let pos = startPos;
      while (pos < limitEnd && walkSteps < MP4_MAX_ATOM_WALK_STEPS && depth <= MP4_MAX_NESTING_DEPTH) {
        if (pos + 8 > limitEnd) {
          if (depth === 0 && pos < limitEnd) {
            truncated = true;
          }
          break;
        }

        walkSteps += 1;
        const box = readBoxHeader(pos, limitEnd, depth);
        if (!box) break;
        recordAtom(box.type);

        const availEnd = Math.min(limitEnd, box.declaredEnd);
        const overflowsBuffer = box.declaredEnd > limitEnd;
        if (overflowsBuffer) {
          truncated = true;
        }

        if (depth === 0 && box.type === 'ftyp') {
          hasFtyp = true;
          if (availEnd - box.bodyOffset >= 8 && hasBytes(box.bodyOffset, 8)) {
            majorBrand = ascii(box.bodyOffset, 4);
            for (let bOff = box.bodyOffset + 8; bOff + 4 <= availEnd; bOff += 4) {
              const cb = ascii(bOff, 4);
              if (cb) compatibleBrands.push(cb);
            }
          }
        } else if (depth === 0 && box.type === 'styp') {
          hasFtyp = true;
        } else if (box.type === 'mdat') {
          hasMdat = true;
          if (mdatOffset < 0) {
            mdatOffset = pos;
            mdatSize = box.boxSize;
            mdatEndOffset = box.declaredEnd;
          }
          if (!hasMoov) {
            mdatBeforeMoov = true;
          }
        } else if (box.type === 'moov') {
          hasMoov = true;
          if (overflowsBuffer) {
            truncatedMoovOffset = pos;
            truncatedMoovSize = box.boxSize;
          }
          walkContainer(box.bodyOffset, availEnd, depth + 1, null);
        } else if (box.type === 'mvhd') {
          const d = parseDurationHeaderBox(box.bodyOffset, availEnd);
          if (d && d.timescale > 0) {
            mvhdTimescale = d.timescale;
            mvhdDurationUnits = d.durationUnits;
            mvhdVersion = d.version;
          }
        } else if (box.type === 'trak') {
          const nextTrackCtx = {
            codec: '',
            sampleRate: 0,
            channels: 0,
            bitDepth: 0,
            frameLength: 0,
            avgBitRate: 0,
            timescale: 0,
            durationUnits: 0,
            mdhdVersion: -1,
            alacCookie: null
          };
          walkContainer(box.bodyOffset, availEnd, depth + 1, nextTrackCtx);
          if (nextTrackCtx.codec && nextTrackCtx.sampleRate > 0 && nextTrackCtx.channels > 0) {
            if (!bestAudio || (nextTrackCtx.codec === 'alac' && bestAudio.codec !== 'alac')) {
              bestAudio = nextTrackCtx;
            }
          } else if (nextTrackCtx.timescale > 0 && !fallbackTrackDuration) {
            fallbackTrackDuration = nextTrackCtx;
          }
        } else if (box.type === 'mdia' || box.type === 'minf' || box.type === 'stbl' || box.type === 'edts' || box.type === 'dinf' || box.type === 'udta') {
          walkContainer(box.bodyOffset, availEnd, depth + 1, trackCtx);
        } else if (box.type === 'meta') {
          // ISO 14496-12 'meta' is a FullBox (+4B version/flags) before child atoms
          if (availEnd - box.bodyOffset >= 12) {
            const probeIsoType = ascii(box.bodyOffset + 8, 4);
            const metaStart = isPrintableFourCC(probeIsoType) ? box.bodyOffset + 4 : box.bodyOffset;
            walkContainer(metaStart, availEnd, depth + 1, trackCtx);
          }
        } else if (box.type === 'mdhd') {
          const d = parseDurationHeaderBox(box.bodyOffset, availEnd);
          if (d && trackCtx) {
            trackCtx.timescale = d.timescale;
            trackCtx.durationUnits = d.durationUnits;
            trackCtx.mdhdVersion = d.version;
          }
        } else if (box.type === 'stsd' && trackCtx) {
          parseStsdBox(box.bodyOffset, availEnd, trackCtx, depth + 1);
        }
        // 'free', 'skip', 'wide', and unknown non-corrupt leaf atoms are skipped cleanly in O(1)

        if (overflowsBuffer || box.isUnboundedZero || box.declaredEnd <= pos) {
          break;
        }
        pos = box.declaredEnd;
      }
    }

    walkContainer(0, byteLength, 0, null);

    const isM4aBrand = majorBrand === 'M4A ' || majorBrand === 'M4B ' || compatibleBrands.includes('M4A ');
    const containerLabel = isM4aBrand ? 'M4A' : 'MP4';
    const containerRecognized = (hasFtyp || hasMoov) && !corruptedBox;

    // Resolve final audio parameters & duration
    let codec = bestAudio ? bestAudio.codec : 'unknown';
    let format = isM4aBrand ? 'M4A' : 'MP4';
    if (codec === 'alac') format = 'ALAC';
    else if (codec === 'flac') format = 'FLAC';
    else if (codec === 'mp4a') format = 'AAC';
    else if (codec === 'lpcm' || codec === 'twos' || codec === 'sowt' || codec === 'in24' || codec === 'in32') format = 'PCM';

    const sampleRate = bestAudio ? bestAudio.sampleRate : 0;
    const channels = bestAudio ? bestAudio.channels : 0;
    const bitDepth = bestAudio ? (bestAudio.bitDepth || (codec === 'mp4a' ? 16 : 0)) : 0;
    const frameLength = bestAudio ? bestAudio.frameLength : 0;
    const avgBitRate = bestAudio ? bestAudio.avgBitRate : 0;
    const alacCookie = bestAudio ? bestAudio.alacCookie : null;

    let timescale = 0;
    let durationUnits = 0;
    let mdhdVersion = -1;
    if (bestAudio && bestAudio.timescale > 0) {
      timescale = bestAudio.timescale;
      durationUnits = bestAudio.durationUnits;
      mdhdVersion = bestAudio.mdhdVersion;
    } else if (fallbackTrackDuration && fallbackTrackDuration.timescale > 0) {
      timescale = fallbackTrackDuration.timescale;
      durationUnits = fallbackTrackDuration.durationUnits;
      mdhdVersion = fallbackTrackDuration.mdhdVersion;
    } else if (mvhdTimescale > 0) {
      timescale = mvhdTimescale;
      durationUnits = mvhdDurationUnits;
      mdhdVersion = mvhdVersion;
    }
    const durationSeconds = (timescale > 0 && durationUnits > 0) ? (durationUnits / timescale) : 0;

    // Compute HTTP 206 Partial Content tail-moov Range coordinates when mdat precedes moov (faststart=false)
    // or when moov starts near the end of the head slice and was truncated before audio stsd/alac was reached.
    let needsTailRange = false;
    let recommendedTailOffset = -1;
    let recommendedTailLength = 0;
    let recommendedRangeHeader = null;

    if (!corruptedBox && containerRecognized && !bestAudio) {
      if (!hasMoov && mdatBeforeMoov && mdatEndOffset > byteLength) {
        needsTailRange = true;
        if (safeTotalSize > 0) {
          if (mdatEndOffset < safeTotalSize) {
            recommendedTailOffset = mdatEndOffset;
            recommendedTailLength = Math.min(safeTotalSize - mdatEndOffset, MP4_MAX_TAIL_RANGE_BYTES);
          } else {
            recommendedTailLength = Math.min(MP4_DEFAULT_TAIL_PROBE_BYTES, Math.max(0, safeTotalSize - byteLength));
            recommendedTailOffset = safeTotalSize - recommendedTailLength;
          }
        } else {
          recommendedTailOffset = mdatEndOffset;
          recommendedTailLength = MP4_DEFAULT_TAIL_PROBE_BYTES;
        }
        errorCode = errorCode || 'moov_at_tail_needs_range';
      } else if (hasMoov && truncatedMoovOffset >= 0 && truncatedMoovSize > 0 && (truncatedMoovOffset + truncatedMoovSize) > byteLength) {
        needsTailRange = true;
        recommendedTailOffset = truncatedMoovOffset;
        const maxAvail = safeTotalSize > truncatedMoovOffset ? (safeTotalSize - truncatedMoovOffset) : truncatedMoovSize;
        recommendedTailLength = Math.min(truncatedMoovSize, maxAvail, MP4_MAX_TAIL_RANGE_BYTES);
        errorCode = errorCode || 'truncated_moov_needs_range';
      }

      if (needsTailRange && recommendedTailOffset >= 0 && recommendedTailLength > 0) {
        recommendedRangeHeader = `bytes=${recommendedTailOffset}-${recommendedTailOffset + recommendedTailLength - 1}`;
      } else if (needsTailRange) {
        needsTailRange = false;
        recommendedTailOffset = -1;
        recommendedTailLength = 0;
      }
    }

    const valid = Boolean(!corruptedBox && bestAudio && sampleRate > 0 && channels > 0);
    if (!valid && !errorCode) {
      if (!hasFtyp && !hasMoov) {
        errorCode = 'unsupported_or_missing_mp4_atoms';
      } else if (!hasMoov) {
        errorCode = 'missing_moov_box';
      } else {
        errorCode = 'missing_mp4_audio_sample_entry';
      }
    }

    return {
      valid,
      containerValid: containerRecognized,
      format,
      container: containerLabel,
      codec,
      majorBrand,
      compatibleBrands,
      sampleRate,
      channels,
      bitDepth,
      frameLength,
      avgBitRate,
      timescale,
      durationUnits,
      mdhdVersion,
      durationSeconds,
      alacCookie,
      hasFtyp,
      hasMoov,
      hasMdat,
      mdatBeforeMoov,
      mdatOffset,
      mdatSize,
      used64BitBox,
      corruptedBox,
      needsTailRange,
      recommendedTailOffset,
      recommendedTailLength,
      recommendedRangeHeader,
      atomsVisited,
      byteLength,
      totalFileSize: safeTotalSize,
      truncated,
      error: valid ? null : errorCode
    };
  }

  // ── UPG-05: Fast Bounds-Safe Binary ReplayGain 2.0 & EBU R128 Extractor (FLAC VORBIS_COMMENT & DSF/ID3v2 TXXX) ──
  const SHARED_UTF8_DECODER = typeof TextDecoder === 'function' ? new TextDecoder('utf-8', { fatal: false }) : null;

  function decodeUtf8BoundsSafe(u8, start, end) {
    if (!u8 || start >= end || start < 0 || end > u8.byteLength) return '';
    const slice = u8.subarray(start, end);
    if (SHARED_UTF8_DECODER) {
      try {
        return SHARED_UTF8_DECODER.decode(slice);
      } catch (_) {
        // Fallback to pure-JS UTF-8 decoder below
      }
    }
    let out = '';
    let i = 0;
    const len = slice.length;
    while (i < len) {
      const b0 = slice[i++];
      if (b0 < 0x80) {
        out += String.fromCharCode(b0);
      } else if ((b0 & 0xe0) === 0xc0 && i < len) {
        const b1 = slice[i++] & 0x3f;
        out += String.fromCharCode(((b0 & 0x1f) << 6) | b1);
      } else if ((b0 & 0xf0) === 0xe0 && i + 1 < len) {
        const b1 = slice[i++] & 0x3f;
        const b2 = slice[i++] & 0x3f;
        out += String.fromCharCode(((b0 & 0x0f) << 12) | (b1 << 6) | b2);
      } else if ((b0 & 0xf8) === 0xf0 && i + 2 < len) {
        const b1 = slice[i++] & 0x3f;
        const b2 = slice[i++] & 0x3f;
        const b3 = slice[i++] & 0x3f;
        const cp = (((b0 & 0x07) << 18) | (b1 << 12) | (b2 << 6) | b3) - 0x10000;
        out += String.fromCharCode(0xd800 + ((cp >> 10) & 0x3ff), 0xdc00 + (cp & 0x3ff));
      } else {
        out += '\ufffd';
      }
    }
    return out;
  }

  function decodeLatin1BoundsSafe(u8, start, end) {
    if (!u8 || start >= end || start < 0 || end > u8.byteLength) return '';
    let out = '';
    for (let i = start; i < end; i++) {
      out += String.fromCharCode(u8[i]);
    }
    return out;
  }

  function decodeUtf16BoundsSafe(u8, start, end, littleEndian) {
    if (!u8 || start >= end || start < 0 || end > u8.byteLength) return '';
    const evenEnd = start + ((end - start) & ~1);
    let out = '';
    for (let p = start; p + 1 < evenEnd; p += 2) {
      const unit = littleEndian
        ? (u8[p] | (u8[p + 1] << 8))
        : ((u8[p] << 8) | u8[p + 1]);
      out += String.fromCharCode(unit);
    }
    return out;
  }

  function parseR128GainTag(rawVal, r128RefAdjustmentDb = 5.0) {
    if (rawVal === undefined || rawVal === null) return null;
    const refOffset = Number.isFinite(Number(r128RefAdjustmentDb)) ? Number(r128RefAdjustmentDb) : 5.0;
    if (typeof rawVal === 'number') {
      if (!Number.isFinite(rawVal)) return null;
      if (Number.isInteger(rawVal) && rawVal >= -32768 && rawVal <= 32767) {
        const r128Db = rawVal / 256;
        return { q78: rawVal, r128Db, replayGainDb: r128Db + refOffset, isQ78: true };
      }
      return { q78: Math.round(rawVal * 256), r128Db: rawVal, replayGainDb: rawVal + refOffset, isQ78: false };
    }
    if (typeof rawVal !== 'string') return null;
    const trimmed = rawVal.trim();
    if (!trimmed) return null;

    // RFC 7845 §5.2.1: Base-10 signed Q7.8 fixed-point integer in [-32768..32767] (1 dB = 256, referenced to -23 LUFS)
    if (/^[-+]?\d+$/.test(trimmed)) {
      const q78 = parseInt(trimmed, 10);
      if (Number.isSafeInteger(q78) && q78 >= -32768 && q78 <= 32767) {
        const r128Db = q78 / 256;
        return { q78, r128Db, replayGainDb: r128Db + refOffset, isQ78: true };
      }
    }

    // Fallback if a tagger wrote explicit floating-point dB / LU into R128_*_GAIN
    const floatMatch = trimmed.match(/^([-+]?\d+(?:\.\d+)?)\s*(?:dB|LU|LUFS)?$/i);
    if (floatMatch) {
      const r128Db = parseFloat(floatMatch[1]);
      if (Number.isFinite(r128Db)) {
        return { q78: Math.round(r128Db * 256), r128Db, replayGainDb: r128Db + refOffset, isQ78: false };
      }
    }
    return null;
  }

  function computeAntiClippingLinearGain(gainDb, peakLinear, preampDb = 0) {
    const gDb = Number.isFinite(Number(gainDb)) ? Number(gainDb) : 0;
    const preDb = Number.isFinite(Number(preampDb)) ? Number(preampDb) : 0;
    const totalDb = gDb + preDb;
    const desiredLinear = Math.pow(10, totalDb / 20);
    const rawPeak = (peakLinear === undefined || peakLinear === null || peakLinear === '')
      ? 1.0
      : Number(peakLinear);
    const safePeak = Number.isFinite(rawPeak) ? Math.max(rawPeak, 1e-6) : 1.0;
    return Math.min(desiredLinear, 1 / safePeak);
  }

  // ==========================================================================
  // BUG-11 — Bounds-Safe MP4/M4A/ALAC ilst + covr + Freeform (iTunNORM SoundCheck & ReplayGain) Parser
  // ==========================================================================
  function parseAppleSoundCheckItunNorm(rawItunNorm, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const preampDb = Number.isFinite(Number(opts.preampDb)) ? Number(opts.preampDb) : 0;
    const makeInvalid = () => ({
      valid: false,
      gainDb: 0,
      trackGain: 0,
      peak: 1.0,
      trackPeak: 1.0,
      hasPeak: false,
      linearGain: computeAntiClippingLinearGain(0, 1.0, preampDb),
      gainDb1000: null,
      gainDb2500: null,
      words: []
    });

    if (rawItunNorm === undefined || rawItunNorm === null) return makeInvalid();

    let text = '';
    if (typeof rawItunNorm === 'string') {
      text = rawItunNorm;
    } else if (rawItunNorm instanceof Uint8Array) {
      text = decodeLatin1BoundsSafe(rawItunNorm, 0, rawItunNorm.byteLength);
    } else if (ArrayBuffer.isView(rawItunNorm) && rawItunNorm.buffer instanceof ArrayBuffer) {
      const viewBytes = new Uint8Array(rawItunNorm.buffer, rawItunNorm.byteOffset || 0, rawItunNorm.byteLength || 0);
      text = decodeLatin1BoundsSafe(viewBytes, 0, viewBytes.byteLength);
    } else if (rawItunNorm instanceof ArrayBuffer) {
      const viewBytes = new Uint8Array(rawItunNorm);
      text = decodeLatin1BoundsSafe(viewBytes, 0, viewBytes.byteLength);
    } else {
      return makeInvalid();
    }

    const cleaned = text.replace(/^\ufeff/, '').replace(/\0+/g, '').trim();
    if (!cleaned) return makeInvalid();

    const tokens = cleaned.split(/\s+/);
    if (tokens.length < 2) return makeInvalid();
    for (let i = 0; i < tokens.length; i++) {
      if (!/^[0-9a-fA-F]{1,8}$/.test(tokens[i])) {
        return makeInvalid();
      }
    }

    const wordLimit = tokens.length < 10 ? tokens.length : 10;
    const words = [];
    for (let i = 0; i < wordLimit; i++) {
      words.push(parseInt(tokens[i], 16) >>> 0);
    }

    const w0 = words[0] || 0;
    const w1 = words[1] || 0;
    const w2 = words.length > 2 ? (words[2] || 0) : 0;
    const w3 = words.length > 3 ? (words[3] || 0) : 0;
    const w6 = words.length > 6 ? (words[6] || 0) : 0;
    const w7 = words.length > 7 ? (words[7] || 0) : 0;

    const max1000 = w0 >= w1 ? w0 : w1;
    const max2500 = w2 >= w3 ? w2 : w3;
    if (max1000 === 0 && max2500 === 0) {
      return makeInvalid();
    }

    const rawDb1000 = max1000 > 0 ? (-10 * Math.log10(max1000 / 1000)) : null;
    const rawDb2500 = max2500 > 0 ? (-10 * Math.log10(max2500 / 2500)) : null;
    // Use 1000-base primary word unless 1000-base is saturated (>= 0x7FFF) or zero while 2500-base is valid
    const chosenRawDb = (rawDb1000 !== null && !(max1000 >= 0x7fff && rawDb2500 !== null))
      ? rawDb1000
      : rawDb2500;

    if (!Number.isFinite(chosenRawDb)) return makeInvalid();

    const clampedDb = Math.max(-51, Math.min(51, chosenRawDb));
    const gainDb = Math.round(clampedDb * 100) / 100 || 0;
    const gainDb1000 = rawDb1000 !== null ? (Math.round(Math.max(-51, Math.min(51, rawDb1000)) * 100) / 100 || 0) : null;
    const gainDb2500 = rawDb2500 !== null ? (Math.round(Math.max(-51, Math.min(51, rawDb2500)) * 100) / 100 || 0) : null;

    const maxPeakRaw = w6 >= w7 ? w6 : w7;
    const hasPeak = maxPeakRaw > 0;
    const peak = hasPeak
      ? Math.min(2.0, Math.max(1e-6, Math.round((maxPeakRaw / 32768) * 1000000) / 1000000))
      : 1.0;

    const linearGain = computeAntiClippingLinearGain(gainDb, peak, preampDb);

    return {
      valid: true,
      gainDb,
      trackGain: gainDb,
      peak,
      trackPeak: peak,
      hasPeak,
      linearGain,
      gainDb1000,
      gainDb2500,
      words
    };
  }

  function detectCoverImageMimeMagic(u8, start, end, fallbackDataType = 0) {
    const len = end - start;
    if (len >= 3 && u8[start] === 0xff && u8[start + 1] === 0xd8 && u8[start + 2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      len >= 8 &&
      u8[start] === 0x89 &&
      u8[start + 1] === 0x50 &&
      u8[start + 2] === 0x4e &&
      u8[start + 3] === 0x47 &&
      u8[start + 4] === 0x0d &&
      u8[start + 5] === 0x0a &&
      u8[start + 6] === 0x1a &&
      u8[start + 7] === 0x0a
    ) {
      return 'image/png';
    }
    if (
      len >= 4 &&
      u8[start] === 0x89 &&
      u8[start + 1] === 0x50 &&
      u8[start + 2] === 0x4e &&
      u8[start + 3] === 0x47
    ) {
      return 'image/png';
    }
    if (
      len >= 12 &&
      u8[start] === 0x52 && u8[start + 1] === 0x49 && u8[start + 2] === 0x46 && u8[start + 3] === 0x46 &&
      u8[start + 8] === 0x57 && u8[start + 9] === 0x45 && u8[start + 10] === 0x42 && u8[start + 11] === 0x50
    ) {
      return 'image/webp';
    }
    if (
      len >= 4 &&
      u8[start] === 0x47 && u8[start + 1] === 0x49 && u8[start + 2] === 0x46 && u8[start + 3] === 0x38
    ) {
      return 'image/gif';
    }
    if (len >= 2 && u8[start] === 0x42 && u8[start + 1] === 0x4d) {
      return 'image/bmp';
    }
    if ((fallbackDataType & 0xffffff) === 14) return 'image/png';
    if ((fallbackDataType & 0xffffff) === 27) return 'image/bmp';
    return 'image/jpeg';
  }

  function parseMp4IlstMetadataSafe(buffer, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const preampDb = Number.isFinite(Number(opts.preampDb)) ? Number(opts.preampDb) : 0;
    const applyR128Plus5Db = opts.applyR128Plus5Db !== false;
    const r128RefOffsetDb = Number.isFinite(Number(opts.r128ReferenceOffsetDb))
      ? Number(opts.r128ReferenceOffsetDb)
      : (applyR128Plus5Db ? 5.0 : 0.0);
    const safeTotalSize = Number.isFinite(Number(opts.totalFileSize)) && Number(opts.totalFileSize) > 0
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(Number(opts.totalFileSize)))
      : 0;

    const neutralLinear = computeAntiClippingLinearGain(0, 1.0, preampDb);
    const makeEmpty = (error = 'empty_buffer', byteLength = 0, truncated = true) => ({
      valid: false,
      hasIlst: false,
      hasMoov: false,
      hasUdta: false,
      hasMeta: false,
      metaFormat: null,
      used64BitBox: false,
      usedZeroEofBox: false,
      corruptedBox: false,
      needsTailRange: false,
      recommendedTailOffset: -1,
      recommendedTailLength: 0,
      recommendedRangeHeader: null,
      title: '',
      artist: '',
      album: '',
      albumArtist: '',
      genre: '',
      year: '',
      lyrics: '',
      track: '',
      trackNumber: 0,
      totalTracks: 0,
      discNumber: 0,
      totalDiscs: 0,
      bpm: 0,
      picture: null,
      hasCover: false,
      coverMimeType: null,
      iTunNORM: null,
      itunNorm: null,
      hasReplayGain: false,
      hasTrackGain: false,
      hasAlbumGain: false,
      hasTrackPeak: false,
      hasAlbumPeak: false,
      replayGainSource: 'none',
      trackGain: 0,
      trackPeak: 1.0,
      albumGain: 0,
      albumPeak: 1.0,
      trackLinearGain: neutralLinear,
      albumLinearGain: neutralLinear,
      freeformTags: {},
      rawTags: {},
      byteLength,
      truncated,
      error
    });

    if (!buffer) return makeEmpty('empty_buffer', 0, true);

    let u8 = null;
    try {
      if (buffer instanceof Uint8Array) {
        u8 = buffer;
      } else if (ArrayBuffer.isView(buffer) && buffer.buffer instanceof ArrayBuffer) {
        u8 = new Uint8Array(buffer.buffer, buffer.byteOffset || 0, buffer.byteLength || 0);
      } else if (buffer instanceof ArrayBuffer) {
        u8 = new Uint8Array(buffer);
      } else if (Array.isArray(buffer)) {
        u8 = Uint8Array.from(buffer);
      } else {
        return makeEmpty('invalid_buffer_type', 0, true);
      }
    } catch (_) {
      return makeEmpty('invalid_buffer_view', 0, true);
    }

    const byteLength = u8.byteLength;
    if (byteLength === 0) return makeEmpty('empty_buffer', 0, true);
    if (byteLength < 8) return makeEmpty('truncated_mp4_header', byteLength, true);

    const view = new DataView(u8.buffer, u8.byteOffset, byteLength);
    const hasBytes = (off, len) =>
      Number.isInteger(off) && Number.isInteger(len) && off >= 0 && len >= 0 && (off + len) <= byteLength;

    const ascii = (off, len) => {
      if (!hasBytes(off, len)) return '';
      let out = '';
      for (let i = 0; i < len; i++) {
        out += String.fromCharCode(u8[off + i]);
      }
      return out;
    };

    const isValidAtomType = fourCC => {
      if (!fourCC || fourCC.length !== 4) return false;
      for (let i = 0; i < 4; i++) {
        const c = fourCC.charCodeAt(i);
        if (!((c >= 0x20 && c <= 0x7e) || c === 0xa9)) return false;
      }
      return true;
    };

    const u16BE = off => hasBytes(off, 2) ? view.getUint16(off, false) : null;
    const u32BE = off => hasBytes(off, 4) ? view.getUint32(off, false) : null;
    const u64BE = off => {
      if (!hasBytes(off, 8)) return null;
      const hi = view.getUint32(off, false);
      const lo = view.getUint32(off + 4, false);
      const combined = hi * 4294967296 + lo;
      return Number.isSafeInteger(combined) ? combined : Number.MAX_SAFE_INTEGER;
    };

    let hasIlst = false;
    let hasMoov = false;
    let hasFtyp = false;
    let hasMdat = false;
    let mdatEndOffset = -1;
    let truncatedMoovOffset = -1;
    let truncatedMoovSize = 0;
    let hasUdta = false;
    let hasMeta = false;
    let metaFormat = null;
    let used64BitBox = false;
    let usedZeroEofBox = false;
    let corruptedBox = false;
    let truncated = false;
    let walkSteps = 0;

    let title = '';
    let artist = '';
    let album = '';
    let albumArtist = '';
    let genre = '';
    let year = '';
    let lyrics = '';
    let trackNumber = 0;
    let totalTracks = 0;
    let discNumber = 0;
    let totalDiscs = 0;
    let bpm = 0;
    let picture = null;
    let iTunNormRaw = null;
    let parsedItunNorm = null;

    let rgTrackGain = null;
    let rgTrackPeak = null;
    let rgAlbumGain = null;
    let rgAlbumPeak = null;
    let r128Track = null;
    let r128Album = null;

    const freeformTags = {};
    const rawTags = {};

    function readAtomHeader(pos, limitEnd) {
      if (pos + 8 > limitEnd || !hasBytes(pos, 8)) {
        if (pos < limitEnd) truncated = true;
        return null;
      }
      const size32 = u32BE(pos);
      const type = ascii(pos + 4, 4);
      if (!isValidAtomType(type)) {
        corruptedBox = true;
        return null;
      }

      if (size32 === 1) {
        used64BitBox = true;
        if (pos + 16 > limitEnd || !hasBytes(pos, 16)) {
          truncated = true;
          return null;
        }
        const largeSize = u64BE(pos + 8);
        if (largeSize === null || largeSize < 16) {
          corruptedBox = true;
          return null;
        }
        return {
          type,
          headerSize: 16,
          boxSize: largeSize,
          bodyOffset: pos + 16,
          declaredEnd: pos + largeSize,
          isZeroEof: false
        };
      }

      if (size32 === 0) {
        usedZeroEofBox = true;
        const effectiveEnd = limitEnd;
        return {
          type,
          headerSize: 8,
          boxSize: Math.max(8, effectiveEnd - pos),
          bodyOffset: pos + 8,
          declaredEnd: effectiveEnd,
          isZeroEof: true
        };
      }

      if (size32 < 8) {
        corruptedBox = true;
        return null;
      }

      return {
        type,
        headerSize: 8,
        boxSize: size32,
        bodyOffset: pos + 8,
        declaredEnd: pos + size32,
        isZeroEof: false
      };
    }

    function decodeTextFromDataAtom(dataBodyOffset, dataAvailEnd) {
      if (dataAvailEnd - dataBodyOffset < 8 || !hasBytes(dataBodyOffset, 8)) {
        truncated = true;
        return '';
      }
      const typeIndicator = u32BE(dataBodyOffset) & 0x00ffffff;
      const valStart = dataBodyOffset + 8;
      const valEnd = Math.min(byteLength, dataAvailEnd);
      if (valEnd <= valStart) return '';

      let str = '';
      if (typeIndicator === 2) {
        // UTF-16BE (with optional BOM)
        let p = valStart;
        let le = false;
        if (valEnd - p >= 2) {
          if (u8[p] === 0xfe && u8[p + 1] === 0xff) {
            le = false;
            p += 2;
          } else if (u8[p] === 0xff && u8[p + 1] === 0xfe) {
            le = true;
            p += 2;
          }
        }
        str = decodeUtf16BoundsSafe(u8, p, valEnd, le);
      } else {
        str = decodeUtf8BoundsSafe(u8, valStart, valEnd);
      }
      return str.replace(/^\ufeff/, '').replace(/\0+$/g, '').trim();
    }

    function recordReplayGainCandidate(rawName, rawValue) {
      if (!rawName || rawValue === undefined || rawValue === null) return;
      const cleanName = String(rawName).replace(/^\ufeff/, '').replace(/\0+/g, '').trim();
      const cleanVal = String(rawValue).replace(/^\ufeff/, '').replace(/\0+/g, '').trim();
      if (!cleanName || !cleanVal) return;

      const upperKey = cleanName.toUpperCase().replace(/[\s-]+/g, '_');
      if (rawTags[upperKey] === undefined) {
        rawTags[upperKey] = cleanVal;
      }

      if (upperKey === 'ITUNNORM') {
        if (iTunNormRaw === null) iTunNormRaw = cleanVal;
        if (!parsedItunNorm) {
          const parsed = parseAppleSoundCheckItunNorm(cleanVal, { preampDb });
          if (parsed.valid) parsedItunNorm = parsed;
        }
      } else if (upperKey === 'REPLAYGAIN_TRACK_GAIN' && rgTrackGain === null) {
        const g = parseGainString(cleanVal);
        if (g !== null) rgTrackGain = g;
      } else if (upperKey === 'REPLAYGAIN_TRACK_PEAK' && rgTrackPeak === null) {
        const p = parsePeakString(cleanVal);
        if (p !== null) rgTrackPeak = p;
      } else if (upperKey === 'REPLAYGAIN_ALBUM_GAIN' && rgAlbumGain === null) {
        const g = parseGainString(cleanVal);
        if (g !== null) rgAlbumGain = g;
      } else if (upperKey === 'REPLAYGAIN_ALBUM_PEAK' && rgAlbumPeak === null) {
        const p = parsePeakString(cleanVal);
        if (p !== null) rgAlbumPeak = p;
      } else if (upperKey === 'R128_TRACK_GAIN' && r128Track === null) {
        const r = parseR128GainTag(cleanVal, r128RefOffsetDb);
        if (r !== null) r128Track = r;
      } else if (upperKey === 'R128_ALBUM_GAIN' && r128Album === null) {
        const r = parseR128GainTag(cleanVal, r128RefOffsetDb);
        if (r !== null) r128Album = r;
      }
    }

    function parseFreeformItem(bodyStart, bodyEnd) {
      let pos = bodyStart;
      let meanStr = '';
      let nameStr = '';
      const dataValues = [];

      while (pos + 8 <= bodyEnd && walkSteps < MP4_MAX_ATOM_WALK_STEPS) {
        walkSteps += 1;
        const sub = readAtomHeader(pos, bodyEnd);
        if (!sub) break;
        const subAvailEnd = Math.min(bodyEnd, sub.declaredEnd);
        if (sub.declaredEnd > bodyEnd) truncated = true;

        if (sub.type === 'mean') {
          const mStart = subAvailEnd - sub.bodyOffset >= 4 ? sub.bodyOffset + 4 : sub.bodyOffset;
          if (subAvailEnd > mStart && hasBytes(mStart, subAvailEnd - mStart)) {
            meanStr = decodeUtf8BoundsSafe(u8, mStart, subAvailEnd).replace(/\0+$/g, '').trim();
          }
        } else if (sub.type === 'name') {
          const nStart = subAvailEnd - sub.bodyOffset >= 4 ? sub.bodyOffset + 4 : sub.bodyOffset;
          if (subAvailEnd > nStart && hasBytes(nStart, subAvailEnd - nStart)) {
            nameStr = decodeUtf8BoundsSafe(u8, nStart, subAvailEnd).replace(/\0+$/g, '').trim();
          }
        } else if (sub.type === 'data') {
          const val = decodeTextFromDataAtom(sub.bodyOffset, subAvailEnd);
          if (val) dataValues.push(val);
        }

        if (sub.isZeroEof || sub.declaredEnd <= pos || sub.declaredEnd > bodyEnd) break;
        pos = sub.declaredEnd;
      }

      if (nameStr && dataValues.length > 0) {
        const joined = dataValues.join('; ');
        const compoundKey = `${meanStr || 'com.apple.iTunes'}:${nameStr}`;
        if (freeformTags[compoundKey] === undefined) {
          freeformTags[compoundKey] = joined;
        }
        recordReplayGainCandidate(nameStr, joined);
      }
    }

    function parseIlstItem(itemType, bodyStart, bodyEnd) {
      if (itemType === '----') {
        parseFreeformItem(bodyStart, bodyEnd);
        return;
      }

      let pos = bodyStart;
      let handledDataChild = false;
      while (pos + 8 <= bodyEnd && walkSteps < MP4_MAX_ATOM_WALK_STEPS) {
        walkSteps += 1;
        const sub = readAtomHeader(pos, bodyEnd);
        if (!sub) break;
        const subAvailEnd = Math.min(bodyEnd, sub.declaredEnd);
        if (sub.declaredEnd > bodyEnd) truncated = true;

        if (sub.type === 'data') {
          handledDataChild = true;
          const dBody = sub.bodyOffset;
          if (subAvailEnd - dBody < 8 || !hasBytes(dBody, 8)) {
            truncated = true;
            break;
          }
          const dataType = u32BE(dBody) & 0x00ffffff;
          const valStart = dBody + 8;
          const valEnd = Math.min(byteLength, subAvailEnd);

          if (itemType === 'covr') {
            if (valEnd > valStart && !picture) {
              const mime = detectCoverImageMimeMagic(u8, valStart, valEnd, dataType);
              const imgBytes = u8.slice(valStart, valEnd);
              picture = {
                format: mime,
                data: imgBytes,
                byteLength: imgBytes.byteLength,
                dataType
              };
            }
          } else if (itemType === 'trkn') {
            if (valEnd - valStart >= 4 && hasBytes(valStart, 4)) {
              const tNum = u16BE(valStart + 2) || 0;
              const tTot = (valEnd - valStart >= 6 && hasBytes(valStart + 4, 2)) ? (u16BE(valStart + 4) || 0) : 0;
              if (tNum > 0 && !trackNumber) trackNumber = tNum;
              if (tTot > 0 && !totalTracks) totalTracks = tTot;
            }
          } else if (itemType === 'disk') {
            if (valEnd - valStart >= 4 && hasBytes(valStart, 4)) {
              const dNum = u16BE(valStart + 2) || 0;
              const dTot = (valEnd - valStart >= 6 && hasBytes(valStart + 4, 2)) ? (u16BE(valStart + 4) || 0) : 0;
              if (dNum > 0 && !discNumber) discNumber = dNum;
              if (dTot > 0 && !totalDiscs) totalDiscs = dTot;
            }
          } else if (itemType === 'tmpo') {
            if (valEnd - valStart >= 2 && hasBytes(valStart, 2) && !bpm) {
              bpm = u16BE(valStart) || 0;
            }
          } else {
            const textVal = decodeTextFromDataAtom(dBody, subAvailEnd);
            if (textVal) {
              if (itemType === '\xa9nam' && !title) title = textVal;
              else if (itemType === '\xa9ART' && !artist) artist = textVal;
              else if (itemType === 'aART' && !albumArtist) albumArtist = textVal;
              else if (itemType === '\xa9alb' && !album) album = textVal;
              else if (itemType === '\xa9day' && !year) year = textVal;
              else if (itemType === '\xa9gen' && !genre) genre = textVal;
              else if (itemType === '\xa9lyr' && !lyrics) lyrics = textVal;
            }
          }
        }

        if (sub.isZeroEof || sub.declaredEnd <= pos || sub.declaredEnd > bodyEnd) break;
        pos = sub.declaredEnd;
      }

      // Fallback for non-standard bare 'covr' payload containing raw JPEG/PNG magic without inner 'data' atom
      if (itemType === 'covr' && !handledDataChild && !picture && bodyEnd - bodyStart >= 4 && hasBytes(bodyStart, 4)) {
        if (
          (u8[bodyStart] === 0xff && u8[bodyStart + 1] === 0xd8) ||
          (u8[bodyStart] === 0x89 && u8[bodyStart + 1] === 0x50 && u8[bodyStart + 2] === 0x4e && u8[bodyStart + 3] === 0x47)
        ) {
          const mime = detectCoverImageMimeMagic(u8, bodyStart, bodyEnd, 0);
          const imgBytes = u8.slice(bodyStart, bodyEnd);
          picture = {
            format: mime,
            data: imgBytes,
            byteLength: imgBytes.byteLength,
            dataType: 0
          };
        }
      }
    }

    function walkIlst(ilstStart, ilstEnd) {
      hasIlst = true;
      let pos = ilstStart;
      while (pos + 8 <= ilstEnd && walkSteps < MP4_MAX_ATOM_WALK_STEPS) {
        walkSteps += 1;
        const item = readAtomHeader(pos, ilstEnd);
        if (!item) break;
        const itemAvailEnd = Math.min(ilstEnd, item.declaredEnd);
        if (item.declaredEnd > ilstEnd) truncated = true;

        parseIlstItem(item.type, item.bodyOffset, itemAvailEnd);

        if (item.isZeroEof || item.declaredEnd <= pos || item.declaredEnd > ilstEnd) break;
        pos = item.declaredEnd;
      }
    }

    function resolveMetaChildrenStart(metaBodyOffset, metaAvailEnd) {
      const avail = metaAvailEnd - metaBodyOffset;
      if (avail < 8 || !hasBytes(metaBodyOffset, 8)) {
        if (avail > 0) truncated = true;
        return -1;
      }
      // Probe whether 'meta' is a bare QuickTime container (valid child box header right at metaBodyOffset)
      // or an ISO 14496-12 FullBox (+4B version/flags followed by child box header at metaBodyOffset + 4).
      const bareSize32 = u32BE(metaBodyOffset);
      const bareType = ascii(metaBodyOffset + 4, 4);
      const isBareChild = (
        isValidAtomType(bareType) &&
        ((bareSize32 >= 8 && metaBodyOffset + bareSize32 <= metaAvailEnd + MP4_MAX_TAIL_RANGE_BYTES) || bareSize32 === 1)
      );
      if (isBareChild) {
        metaFormat = 'bare_container';
        return metaBodyOffset;
      }
      if (avail >= 12 && hasBytes(metaBodyOffset + 4, 8)) {
        const fullBoxChildType = ascii(metaBodyOffset + 8, 4);
        if (isValidAtomType(fullBoxChildType)) {
          metaFormat = 'full_box';
          return metaBodyOffset + 4;
        }
      }
      return -1;
    }

    function walkAtoms(startPos, limitEnd, depth) {
      let pos = startPos;
      while (pos + 8 <= limitEnd && walkSteps < MP4_MAX_ATOM_WALK_STEPS && depth <= MP4_MAX_NESTING_DEPTH) {
        walkSteps += 1;
        const box = readAtomHeader(pos, limitEnd);
        if (!box) break;
        const availEnd = Math.min(limitEnd, box.declaredEnd);
        const overflows = box.declaredEnd > limitEnd;
        if (overflows) truncated = true;

        if (depth === 0 && (box.type === 'ftyp' || box.type === 'styp')) {
          hasFtyp = true;
        } else if (box.type === 'mdat') {
          hasMdat = true;
          if (!hasMoov && mdatEndOffset < 0) {
            mdatEndOffset = box.declaredEnd;
          }
        } else if (box.type === 'moov') {
          hasMoov = true;
          if (overflows && truncatedMoovOffset < 0) {
            truncatedMoovOffset = pos;
            truncatedMoovSize = box.boxSize;
          }
          walkAtoms(box.bodyOffset, availEnd, depth + 1);
        } else if (box.type === 'udta') {
          hasUdta = true;
          walkAtoms(box.bodyOffset, availEnd, depth + 1);
        } else if (box.type === 'trak') {
          walkAtoms(box.bodyOffset, availEnd, depth + 1);
        } else if (box.type === 'meta') {
          hasMeta = true;
          const metaStart = resolveMetaChildrenStart(box.bodyOffset, availEnd);
          if (metaStart >= 0 && metaStart < availEnd) {
            walkAtoms(metaStart, availEnd, depth + 1);
          }
        } else if (box.type === 'ilst') {
          walkIlst(box.bodyOffset, availEnd);
        }

        if (overflows || box.isZeroEof || box.declaredEnd <= pos) break;
        pos = box.declaredEnd;
      }
    }

    walkAtoms(0, byteLength, 0);

    // Resolve ReplayGain precedence: explicit ReplayGain 2.0 > EBU R128 > Apple SoundCheck iTunNORM
    let resolvedTrackGain = null;
    let resolvedAlbumGain = null;
    let resolvedTrackPeak = rgTrackPeak;
    let resolvedAlbumPeak = rgAlbumPeak;
    let replayGainSource = 'none';

    if (rgTrackGain !== null) {
      resolvedTrackGain = rgTrackGain;
      replayGainSource = 'replaygain';
    } else if (r128Track !== null) {
      resolvedTrackGain = r128Track.replayGainDb;
      replayGainSource = 'r128';
    } else if (parsedItunNorm && parsedItunNorm.valid) {
      resolvedTrackGain = parsedItunNorm.gainDb;
      if (resolvedTrackPeak === null && parsedItunNorm.hasPeak) {
        resolvedTrackPeak = parsedItunNorm.peak;
      }
      replayGainSource = 'itunnorm';
    }

    if (rgAlbumGain !== null) {
      resolvedAlbumGain = rgAlbumGain;
      if (replayGainSource === 'none') replayGainSource = 'replaygain';
    } else if (r128Album !== null) {
      resolvedAlbumGain = r128Album.replayGainDb;
      if (replayGainSource === 'none') replayGainSource = 'r128';
    }

    const hasTrackGain = resolvedTrackGain !== null;
    const hasAlbumGain = resolvedAlbumGain !== null;
    const hasReplayGain = hasTrackGain || hasAlbumGain;
    const hasTrackPeak = resolvedTrackPeak !== null;
    const hasAlbumPeak = resolvedAlbumPeak !== null;

    const finalTrackGain = hasTrackGain ? resolvedTrackGain : (hasAlbumGain ? resolvedAlbumGain : 0);
    const finalAlbumGain = hasAlbumGain ? resolvedAlbumGain : (hasTrackGain ? resolvedTrackGain : 0);
    const finalTrackPeak = hasTrackPeak ? resolvedTrackPeak : 1.0;
    const finalAlbumPeak = hasAlbumPeak ? resolvedAlbumPeak : finalTrackPeak;

    const trackLinearGain = computeAntiClippingLinearGain(hasReplayGain ? finalTrackGain : 0, finalTrackPeak, preampDb);
    const albumLinearGain = computeAntiClippingLinearGain(hasReplayGain ? finalAlbumGain : 0, finalAlbumPeak, preampDb);

    // Compute tail Range recommendation if mdat precedes moov or moov was truncated before ilst
    let needsTailRange = false;
    let recommendedTailOffset = -1;
    let recommendedTailLength = 0;
    let recommendedRangeHeader = null;

    if (!hasIlst && !corruptedBox) {
      if (!hasMoov && hasFtyp && hasMdat && mdatEndOffset > byteLength) {
        needsTailRange = true;
        if (safeTotalSize > 0 && mdatEndOffset < safeTotalSize) {
          recommendedTailOffset = mdatEndOffset;
          recommendedTailLength = Math.min(safeTotalSize - mdatEndOffset, MP4_MAX_TAIL_RANGE_BYTES);
        } else if (safeTotalSize > byteLength) {
          recommendedTailLength = Math.min(MP4_DEFAULT_TAIL_PROBE_BYTES, safeTotalSize - byteLength);
          recommendedTailOffset = safeTotalSize - recommendedTailLength;
        } else {
          recommendedTailOffset = mdatEndOffset;
          recommendedTailLength = MP4_DEFAULT_TAIL_PROBE_BYTES;
        }
      } else if (hasMoov && truncatedMoovOffset >= 0 && truncatedMoovSize > 0 && (truncatedMoovOffset + truncatedMoovSize) > byteLength) {
        needsTailRange = true;
        recommendedTailOffset = truncatedMoovOffset;
        const maxAvail = safeTotalSize > truncatedMoovOffset ? (safeTotalSize - truncatedMoovOffset) : truncatedMoovSize;
        recommendedTailLength = Math.min(truncatedMoovSize, maxAvail, MP4_MAX_TAIL_RANGE_BYTES);
      }
      if (needsTailRange && recommendedTailOffset >= 0 && recommendedTailLength > 0) {
        recommendedRangeHeader = `bytes=${recommendedTailOffset}-${recommendedTailOffset + recommendedTailLength - 1}`;
      } else {
        needsTailRange = false;
        recommendedTailOffset = -1;
        recommendedTailLength = 0;
      }
    }

    const trackStr = trackNumber > 0
      ? (totalTracks > 0 ? `${trackNumber}/${totalTracks}` : String(trackNumber))
      : '';
    const containerRecognized = hasIlst || hasMoov || hasUdta || hasMeta || hasFtyp;
    const valid = Boolean(containerRecognized && !corruptedBox);

    let err = null;
    if (!valid) {
      err = corruptedBox ? 'corrupted_mp4_atom' : 'unsupported_or_missing_mp4_ilst';
    } else if (!hasIlst && needsTailRange) {
      err = 'moov_or_ilst_needs_tail_range';
    }

    return {
      valid,
      hasIlst,
      hasMoov,
      hasUdta,
      hasMeta,
      metaFormat,
      used64BitBox,
      usedZeroEofBox,
      corruptedBox,
      needsTailRange,
      recommendedTailOffset,
      recommendedTailLength,
      recommendedRangeHeader,
      title,
      artist,
      album,
      albumArtist,
      genre,
      year,
      lyrics,
      track: trackStr,
      trackNumber,
      totalTracks,
      discNumber,
      totalDiscs,
      bpm,
      picture,
      hasCover: Boolean(picture && picture.byteLength > 0),
      coverMimeType: picture ? picture.format : null,
      iTunNORM: iTunNormRaw,
      itunNorm: parsedItunNorm,
      hasReplayGain,
      hasTrackGain,
      hasAlbumGain,
      hasTrackPeak,
      hasAlbumPeak,
      replayGainSource,
      trackGain: finalTrackGain,
      trackPeak: finalTrackPeak,
      albumGain: finalAlbumGain,
      albumPeak: finalAlbumPeak,
      hasRva2: Boolean(rawTags.RVA2_TRACK_GAIN || rawTags.RVA2_ALBUM_GAIN),
      rva2TrackGain: rawTags.RVA2_TRACK_GAIN || null,
      rva2AlbumGain: rawTags.RVA2_ALBUM_GAIN || null,
      rva2TrackPeak: rawTags.RVA2_TRACK_PEAK || null,
      rva2AlbumPeak: rawTags.RVA2_ALBUM_PEAK || null,
      trackLinearGain,
      albumLinearGain,
      freeformTags,
      rawTags,
      byteLength,
      truncated,
      error: err
    };
  }

  function decodeRva2FramePayload(payloadBytes) {
    if (!payloadBytes) return null;
    var u8 = (payloadBytes instanceof Uint8Array)
      ? payloadBytes
      : (payloadBytes.buffer instanceof ArrayBuffer
        ? new Uint8Array(payloadBytes.buffer, payloadBytes.byteOffset || 0, payloadBytes.byteLength)
        : (ArrayBuffer.isView(payloadBytes) ? new Uint8Array(payloadBytes.buffer) : null));
    if (!u8 || u8.byteLength < 4) return null;
    var len = u8.byteLength;
    var nulIdx = -1;
    for (var i = 0; i < len; i++) {
      if (u8[i] === 0x00) {
        nulIdx = i;
        break;
      }
    }
    if (nulIdx < 0) return null;

    var identification = decodeLatin1BoundsSafe(u8, 0, nulIdx).trim();
    var isAlbum = identification.toLowerCase().indexOf('album') !== -1;
    var scope = isAlbum ? 'album' : 'track';

    var pos = nulIdx + 1;
    var masterGain = null;
    var masterPeak = null;
    var firstGain = null;
    var firstPeak = null;
    var channels = [];

    while (pos + 4 <= len) {
      var channelType = u8[pos];
      var rawAdj = (u8[pos + 1] << 8) | u8[pos + 2];
      var signedAdj = (rawAdj >= 0x8000) ? (rawAdj - 0x10000) : rawAdj;
      var gainDb = signedAdj / 512.0;
      var peakBits = u8[pos + 3];
      var peakBytes = Math.ceil(peakBits / 8);
      pos += 4;

      var peak = null;
      if (peakBits > 0 && peakBytes > 0) {
        if (pos + peakBytes > len) break;
        var rawPeak = 0;
        for (var b = 0; b < peakBytes; b++) {
          rawPeak = (rawPeak * 256) + u8[pos + b];
        }
        var maxVal = Math.pow(2, peakBits) - 1;
        if (maxVal > 0) {
          peak = rawPeak / maxVal;
        }
        pos += peakBytes;
      }

      channels.push({
        channelType: channelType,
        gainDb: gainDb,
        peak: peak,
        peakBits: peakBits
      });

      if (channelType === 1) { // 1 = Master volume
        masterGain = gainDb;
        masterPeak = peak;
      } else if (firstGain === null) {
        firstGain = gainDb;
        firstPeak = peak;
      }
    }

    var effectiveGain = (masterGain !== null) ? masterGain : firstGain;
    var effectivePeak = (masterPeak !== null) ? masterPeak : firstPeak;

    if (effectiveGain === null) return null;

    return {
      identification: identification,
      scope: scope,
      gainDb: effectiveGain,
      peak: effectivePeak,
      channels: channels
    };
  }

  function extractBinaryReplayGainTags(buffer, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const preampDb = Number.isFinite(Number(opts.preampDb)) ? Number(opts.preampDb) : 0;
    const applyR128Plus5Db = opts.applyR128Plus5Db !== false;
    const r128RefOffsetDb = Number.isFinite(Number(opts.r128ReferenceOffsetDb))
      ? Number(opts.r128ReferenceOffsetDb)
      : (applyR128Plus5Db ? 5.0 : 0.0);

    const makeEmpty = (error = 'empty_buffer', byteLength = 0, truncated = true, format = 'UNKNOWN') => {
      const neutralLinear = computeAntiClippingLinearGain(0, 1.0, preampDb);
      return {
        valid: false,
        format,
        source: 'none',
        id3Version: null,
        id3Offset: -1,
        needsTailId3Range: false,
        hasReplayGain: false,
        hasTrackGain: false,
        hasAlbumGain: false,
        hasTrackPeak: false,
        hasAlbumPeak: false,
        hasR128: false,
        hasR128TrackGain: false,
        hasR128AlbumGain: false,
        r128ReferenceAdjusted: false,
        trackGain: 0,
        trackPeak: 1.0,
        albumGain: 0,
        albumPeak: 1.0,
        r128TrackGainQ78: null,
        r128AlbumGainQ78: null,
        r128TrackGainDb: null,
        r128AlbumGainDb: null,
        trackLinearGain: neutralLinear,
        albumLinearGain: neutralLinear,
        rawTags: {},
        truncated,
        byteLength,
        error
      };
    };

    if (!buffer) return makeEmpty('empty_buffer', 0, true);

    let u8 = null;
    try {
      if (buffer instanceof Uint8Array) {
        u8 = buffer;
      } else if (ArrayBuffer.isView(buffer) && buffer.buffer instanceof ArrayBuffer) {
        u8 = new Uint8Array(buffer.buffer, buffer.byteOffset || 0, buffer.byteLength || 0);
      } else if (buffer instanceof ArrayBuffer) {
        u8 = new Uint8Array(buffer);
      } else if (Array.isArray(buffer)) {
        u8 = Uint8Array.from(buffer);
      } else {
        return makeEmpty('invalid_buffer_type', 0, true);
      }
    } catch (_) {
      return makeEmpty('invalid_buffer_view', 0, true);
    }

    const byteLength = u8.byteLength;
    if (byteLength === 0) return makeEmpty('empty_buffer', 0, true);

    const view = new DataView(u8.buffer, u8.byteOffset, byteLength);
    const hasBytes = (offset, length) =>
      Number.isInteger(offset) && Number.isInteger(length) && offset >= 0 && length >= 0 && (offset + length) <= byteLength;

    const ascii = (offset, length) => {
      if (!hasBytes(offset, length)) return '';
      let out = '';
      for (let i = 0; i < length; i++) {
        out += String.fromCharCode(u8[offset + i]);
      }
      return out;
    };

    const u32LE = off => hasBytes(off, 4) ? view.getUint32(off, true) : null;
    const u32BE = off => hasBytes(off, 4) ? view.getUint32(off, false) : null;
    const u64LE = off => {
      if (!hasBytes(off, 8)) return null;
      const lo = view.getUint32(off, true);
      const hi = view.getUint32(off + 4, true);
      const combined = hi * 4294967296 + lo;
      return Number.isSafeInteger(combined) ? combined : Number.MAX_SAFE_INTEGER;
    };
    const syncsafe32 = off => {
      if (!hasBytes(off, 4)) return null;
      return ((u8[off] & 0x7f) << 21) | ((u8[off + 1] & 0x7f) << 14) | ((u8[off + 2] & 0x7f) << 7) | (u8[off + 3] & 0x7f);
    };

    const RECOGNIZED_KEYS = new Set([
      'REPLAYGAIN_TRACK_GAIN',
      'REPLAYGAIN_TRACK_PEAK',
      'REPLAYGAIN_ALBUM_GAIN',
      'REPLAYGAIN_ALBUM_PEAK',
      'RVA2_TRACK_GAIN',
      'RVA2_TRACK_PEAK',
      'RVA2_ALBUM_GAIN',
      'RVA2_ALBUM_PEAK',
      'R128_TRACK_GAIN',
      'R128_ALBUM_GAIN',
      'REPLAYGAIN_REFERENCE_LOUDNESS'
    ]);

    const rawTags = {};
    let rgTrackGain = null;
    let rgTrackPeak = null;
    let rgAlbumGain = null;
    let rgAlbumPeak = null;
    let r128Track = null;
    let r128Album = null;

    function recordKeyValue(rawKey, rawValue, sourceTag) {
      if (!rawKey || rawValue === undefined || rawValue === null) return false;
      const normKey = String(rawKey)
        .replace(/^\ufeff/, '')
        .replace(/\0+$/g, '')
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, '_');
      if (!RECOGNIZED_KEYS.has(normKey)) return false;

      const cleanVal = String(rawValue).replace(/^\ufeff/, '').replace(/\0+$/g, '').trim();
      if (!cleanVal) return false;

      if (rawTags[normKey] === undefined) {
        rawTags[normKey] = cleanVal;
      }

      if ((normKey === 'REPLAYGAIN_TRACK_GAIN' || normKey === 'RVA2_TRACK_GAIN') && rgTrackGain === null) {
        const g = parseGainString(cleanVal);
        if (g !== null) {
          rgTrackGain = g;
          return Boolean(sourceTag);
        }
      } else if ((normKey === 'REPLAYGAIN_TRACK_PEAK' || normKey === 'RVA2_TRACK_PEAK') && rgTrackPeak === null) {
        const p = parsePeakString(cleanVal);
        if (p !== null) {
          rgTrackPeak = p;
          return Boolean(sourceTag);
        }
      } else if ((normKey === 'REPLAYGAIN_ALBUM_GAIN' || normKey === 'RVA2_ALBUM_GAIN') && rgAlbumGain === null) {
        const g = parseGainString(cleanVal);
        if (g !== null) {
          rgAlbumGain = g;
          return Boolean(sourceTag);
        }
      } else if ((normKey === 'REPLAYGAIN_ALBUM_PEAK' || normKey === 'RVA2_ALBUM_PEAK') && rgAlbumPeak === null) {
        const p = parsePeakString(cleanVal);
        if (p !== null) {
          rgAlbumPeak = p;
          return Boolean(sourceTag);
        }
      } else if (normKey === 'R128_TRACK_GAIN' && r128Track === null) {
        const r = parseR128GainTag(cleanVal, r128RefOffsetDb);
        if (r !== null) {
          r128Track = r;
          return Boolean(sourceTag);
        }
      } else if (normKey === 'R128_ALBUM_GAIN' && r128Album === null) {
        const r = parseR128GainTag(cleanVal, r128RefOffsetDb);
        if (r !== null) {
          r128Album = r;
          return Boolean(sourceTag);
        }
      }
      return false;
    }

    function deunsynchronizeBytes(bytes, start, end) {
      let hasUnsyncPair = false;
      for (let i = start; i + 1 < end; i++) {
        if (bytes[i] === 0xff && bytes[i + 1] === 0x00) {
          hasUnsyncPair = true;
          break;
        }
      }
      if (!hasUnsyncPair) return bytes.subarray(start, end);
      const out = new Uint8Array(end - start);
      let w = 0;
      for (let i = start; i < end; i++) {
        const b = bytes[i];
        out[w++] = b;
        if (b === 0xff && i + 1 < end && bytes[i + 1] === 0x00) {
          i++;
        }
      }
      return out.subarray(0, w);
    }

    function decodeTxxxFramePayload(payloadBytes) {
      const len = payloadBytes.byteLength;
      if (len < 2) return null;
      const encoding = payloadBytes[0];

      // 0x00: ISO-8859-1 | 0x03: UTF-8 (single 0x00 separator)
      if (encoding === 0x00 || encoding === 0x03) {
        let nulIdx = -1;
        for (let i = 1; i < len; i++) {
          if (payloadBytes[i] === 0x00) {
            nulIdx = i;
            break;
          }
        }
        if (nulIdx < 0) return null;
        let valEnd = len;
        while (valEnd > nulIdx + 1 && payloadBytes[valEnd - 1] === 0x00) {
          valEnd--;
        }
        const key = encoding === 0x03
          ? decodeUtf8BoundsSafe(payloadBytes, 1, nulIdx)
          : decodeLatin1BoundsSafe(payloadBytes, 1, nulIdx);
        const value = encoding === 0x03
          ? decodeUtf8BoundsSafe(payloadBytes, nulIdx + 1, valEnd)
          : decodeLatin1BoundsSafe(payloadBytes, nulIdx + 1, valEnd);
        return { key, value };
      }

      // 0x01: UTF-16 with BOM | 0x02: UTF-16BE without BOM (aligned 2-byte 0x00 0x00 separator)
      if (encoding === 0x01 || encoding === 0x02) {
        let p = 1;
        let descLE = encoding !== 0x02;
        if (encoding === 0x01 && p + 2 <= len) {
          if (payloadBytes[p] === 0xff && payloadBytes[p + 1] === 0xfe) {
            descLE = true;
            p += 2;
          } else if (payloadBytes[p] === 0xfe && payloadBytes[p + 1] === 0xff) {
            descLE = false;
            p += 2;
          }
        }

        let sep = -1;
        for (let k = p; k + 1 < len; k += 2) {
          if (payloadBytes[k] === 0x00 && payloadBytes[k + 1] === 0x00) {
            sep = k;
            break;
          }
        }
        if (sep < 0) return null;

        const key = decodeUtf16BoundsSafe(payloadBytes, p, sep, descLE);
        let vStart = sep + 2;
        let valLE = descLE;
        if (encoding === 0x01 && vStart + 2 <= len) {
          if (payloadBytes[vStart] === 0xff && payloadBytes[vStart + 1] === 0xfe) {
            valLE = true;
            vStart += 2;
          } else if (payloadBytes[vStart] === 0xfe && payloadBytes[vStart + 1] === 0xff) {
            valLE = false;
            vStart += 2;
          }
        }

        let vEnd = vStart + ((len - vStart) & ~1);
        while (vEnd >= vStart + 2 && payloadBytes[vEnd - 2] === 0x00 && payloadBytes[vEnd - 1] === 0x00) {
          vEnd -= 2;
        }
        const value = decodeUtf16BoundsSafe(payloadBytes, vStart, vEnd, valLE);
        return { key, value };
      }

      return null;
    }

    function parseId3v2At(id3Start) {
      if (!hasBytes(id3Start, 10) || ascii(id3Start, 3) !== 'ID3') {
        return { ok: false, truncated: !hasBytes(id3Start, 10), nextOffset: id3Start, version: null, matchedAny: false };
      }
      const verMajor = u8[id3Start + 3];
      const verRev = u8[id3Start + 4];
      const flags = u8[id3Start + 5];
      if (verMajor === 0xff || verRev === 0xff) {
        return { ok: false, truncated: false, nextOffset: id3Start, version: null, matchedAny: false };
      }

      const tagBodySize = syncsafe32(id3Start + 6);
      const footerBytes = (verMajor === 4 && (flags & 0x10) !== 0) ? 10 : 0;
      const declaredEnd = id3Start + 10 + tagBodySize;
      const nextOffset = declaredEnd + footerBytes;
      let id3Truncated = declaredEnd > byteLength;

      const versionStr = `2.${verMajor}.${verRev}`;
      if (verMajor < 2 || verMajor > 4) {
        return { ok: true, truncated: id3Truncated, nextOffset, version: versionStr, matchedAny: false };
      }

      const availEnd = Math.min(byteLength, declaredEnd);
      const tagUnsync = (flags & 0x80) !== 0;
      const hasExtHeader = (flags & 0x40) !== 0;

      // In ID3v2.2 / ID3v2.3, tag-level unsynchronisation applies to the entire tag body stream
      let bodyBytes = u8;
      let pos = id3Start + 10;
      let bodyLimit = availEnd;

      if (tagUnsync && verMajor <= 3 && pos < availEnd) {
        bodyBytes = deunsynchronizeBytes(u8, pos, availEnd);
        pos = 0;
        bodyLimit = bodyBytes.byteLength;
      }

      const bodyView = new DataView(bodyBytes.buffer, bodyBytes.byteOffset, bodyBytes.byteLength);
      const hasBody = (off, len) => off >= 0 && len >= 0 && (off + len) <= bodyLimit;

      if (hasExtHeader && verMajor >= 3) {
        if (!hasBody(pos, 4)) {
          return { ok: true, truncated: true, nextOffset, version: versionStr, matchedAny: false };
        }
        const extSize = verMajor === 4
          ? (((bodyBytes[pos] & 0x7f) << 21) | ((bodyBytes[pos + 1] & 0x7f) << 14) | ((bodyBytes[pos + 2] & 0x7f) << 7) | (bodyBytes[pos + 3] & 0x7f))
          : bodyView.getUint32(pos, false);
        const extTotal = verMajor === 4 ? extSize : (4 + extSize);
        if (extTotal < 6 || !hasBody(pos, extTotal)) {
          return { ok: true, truncated: true, nextOffset, version: versionStr, matchedAny: false };
        }
        pos += extTotal;
      }

      let matchedAny = false;
      let frameSteps = 0;

      while (pos < bodyLimit && frameSteps < 2048) {
        frameSteps++;
        if (bodyBytes[pos] === 0x00) {
          // Reached ID3 padding
          break;
        }

        if (verMajor === 2) {
          if (!hasBody(pos, 6)) {
            id3Truncated = true;
            break;
          }
          const fid = decodeLatin1BoundsSafe(bodyBytes, pos, pos + 3);
          if (!/^[A-Z0-9]{3}$/.test(fid)) break;
          const fSize = (bodyBytes[pos + 3] << 16) | (bodyBytes[pos + 4] << 8) | bodyBytes[pos + 5];
          if (fSize <= 0) break;
          const fStart = pos + 6;
          if (!hasBody(fStart, fSize)) {
            id3Truncated = true;
            break;
          }
          if (fid === 'TXX') {
            const parsed = decodeTxxxFramePayload(bodyBytes.subarray(fStart, fStart + fSize));
            if (parsed && recordKeyValue(parsed.key, parsed.value, true)) {
              matchedAny = true;
            }
          }
          pos = fStart + fSize;
        } else {
          if (!hasBody(pos, 10)) {
            id3Truncated = true;
            break;
          }
          const fid = decodeLatin1BoundsSafe(bodyBytes, pos, pos + 4);
          if (!/^[A-Z0-9]{3}[A-Z0-9 ]$/.test(fid)) break;

          let fSize = 0;
          if (verMajor === 4) {
            const b0 = bodyBytes[pos + 4];
            const b1 = bodyBytes[pos + 5];
            const b2 = bodyBytes[pos + 6];
            const b3 = bodyBytes[pos + 7];
            fSize = ((b0 | b1 | b2 | b3) & 0x80) !== 0
              ? bodyView.getUint32(pos + 4, false)
              : (((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f));
          } else {
            fSize = bodyView.getUint32(pos + 4, false);
          }

          if (fSize <= 0) break;
          const flag2 = bodyBytes[pos + 9];
          const fStart = pos + 10;
          const fEnd = fStart + fSize;
          if (fEnd > bodyLimit) {
            id3Truncated = true;
            break;
          }

          if (fid === 'TXXX' || fid === 'RVA2') {
            const isCompressed = verMajor === 4 ? (flag2 & 0x08) !== 0 : (flag2 & 0x80) !== 0;
            const isEncrypted = verMajor === 4 ? (flag2 & 0x04) !== 0 : (flag2 & 0x40) !== 0;
            const hasGroup = verMajor === 4 ? (flag2 & 0x40) !== 0 : (flag2 & 0x20) !== 0;
            const hasDataLen = verMajor === 4 && (flag2 & 0x01) !== 0;
            const frameUnsync = verMajor === 4 && ((flag2 & 0x02) !== 0 || tagUnsync);

            if (!isCompressed && !isEncrypted) {
              let pOff = fStart;
              if (hasGroup) pOff += 1;
              if (hasDataLen) pOff += 4;
              if (pOff < fEnd) {
                const payloadSlice = frameUnsync
                  ? deunsynchronizeBytes(bodyBytes, pOff, fEnd)
                  : bodyBytes.subarray(pOff, fEnd);
                if (fid === 'TXXX') {
                  const parsed = decodeTxxxFramePayload(payloadSlice);
                  if (parsed) {
                    if (recordKeyValue(parsed.key, parsed.value, true)) {
                      matchedAny = true;
                    }
                  } else {
                    id3Truncated = true;
                  }
                } else if (fid === 'RVA2') {
                  const parsed = decodeRva2FramePayload(payloadSlice);
                  if (parsed) {
                    if (parsed.scope === 'album') {
                      if (recordKeyValue('RVA2_ALBUM_GAIN', parsed.gainDb.toFixed(2) + ' dB', true)) {
                        matchedAny = true;
                      }
                      if (parsed.peak !== null && recordKeyValue('RVA2_ALBUM_PEAK', parsed.peak.toFixed(6), true)) {
                        matchedAny = true;
                      }
                    } else {
                      if (recordKeyValue('RVA2_TRACK_GAIN', parsed.gainDb.toFixed(2) + ' dB', true)) {
                        matchedAny = true;
                      }
                      if (parsed.peak !== null && recordKeyValue('RVA2_TRACK_PEAK', parsed.peak.toFixed(6), true)) {
                        matchedAny = true;
                      }
                    }
                  } else {
                    id3Truncated = true;
                  }
                }
              }
            }
          }

          pos = fEnd;
        }
      }

      return { ok: true, truncated: id3Truncated, nextOffset, version: versionStr, matchedAny };
    }

    let containerFormat = 'UNKNOWN';
    let source = 'none';
    let id3Version = null;
    let id3Offset = -1;
    let needsTailId3Range = false;
    let truncated = false;
    let validContainer = false;
    let errorCode = null;

    let baseOffset = 0;
    if (hasBytes(0, 3) && ascii(0, 3) === 'ID3') {
      id3Offset = 0;
      const leadId3 = parseId3v2At(0);
      if (!leadId3.ok) {
        return makeEmpty('truncated_id3_header', byteLength, leadId3.truncated, 'ID3');
      }
      validContainer = true;
      containerFormat = 'ID3';
      id3Version = leadId3.version;
      if (leadId3.matchedAny) source = 'id3v2';
      if (leadId3.truncated) truncated = true;
      baseOffset = leadId3.nextOffset;
    }

    if (hasBytes(baseOffset, 4)) {
      const magic = ascii(baseOffset, 4);

      // 1. FLAC VORBIS_COMMENT (Block Type 4, little-endian UTF-8 KEY=VALUE)
      if (magic === 'fLaC') {
        validContainer = true;
        containerFormat = 'FLAC';
        let pos = baseOffset + 4;

        for (let b = 0; b < 256; b++) {
          if (!hasBytes(pos, 4)) {
            truncated = true;
            break;
          }
          const headerByte = u8[pos];
          const isLast = (headerByte & 0x80) !== 0;
          const blockType = headerByte & 0x7f;
          const blockLen = (u8[pos + 1] << 16) | (u8[pos + 2] << 8) | u8[pos + 3];
          const bodyOffset = pos + 4;
          const declaredEnd = bodyOffset + blockLen;

          if (blockType === 127) {
            errorCode = 'invalid_flac_block_type_127';
            break;
          }

          if (blockType === 4) {
            const availEnd = Math.min(byteLength, declaredEnd);
            if (declaredEnd > byteLength) {
              truncated = true;
            }
            let vPos = bodyOffset;
            if (vPos + 4 > availEnd) {
              truncated = true;
            } else {
              const vendorLen = u32LE(vPos);
              vPos += 4;
              if (vendorLen > availEnd - vPos) {
                truncated = true;
              } else {
                vPos += vendorLen;
                if (vPos + 4 > availEnd) {
                  truncated = true;
                } else {
                  const commentCount = u32LE(vPos);
                  vPos += 4;
                  const safeCount = Math.min(commentCount, 4096);
                  for (let c = 0; c < safeCount; c++) {
                    if (vPos + 4 > availEnd) {
                      truncated = true;
                      break;
                    }
                    const cLen = u32LE(vPos);
                    vPos += 4;
                    if (cLen > availEnd - vPos) {
                      truncated = true;
                      break;
                    }
                    const comment = decodeUtf8BoundsSafe(u8, vPos, vPos + cLen);
                    vPos += cLen;
                    const eqIdx = comment.indexOf('=');
                    if (eqIdx > 0) {
                      const cKey = comment.slice(0, eqIdx);
                      const cVal = comment.slice(eqIdx + 1);
                      if (recordKeyValue(cKey, cVal, true)) {
                        source = 'vorbis_comment';
                      }
                    }
                  }
                }
              }
            }
          }

          if (declaredEnd > byteLength) {
            truncated = true;
            break;
          }
          pos = declaredEnd;
          if (isLast) break;
        }
      } else if (magic === 'DSD ') {
        // 2. Sony DSF ('DSD ' chunk offset 20 -> 64-bit LE pointer to trailing ID3v2 metadata chunk)
        containerFormat = 'DSF';
        if (!hasBytes(baseOffset, 28)) {
          return makeEmpty('truncated_dsf_header', byteLength, true, 'DSF');
        }
        validContainer = true;
        const rawMetaPtr = u64LE(baseOffset + 20);
        if (rawMetaPtr !== null && rawMetaPtr > 0) {
          const targetOffset = (baseOffset > 0 && hasBytes(baseOffset + rawMetaPtr, 3) && ascii(baseOffset + rawMetaPtr, 3) === 'ID3')
            ? (baseOffset + rawMetaPtr)
            : rawMetaPtr;
          id3Offset = targetOffset;

          if (targetOffset >= byteLength) {
            truncated = true;
            needsTailId3Range = true;
          } else {
            const dsfId3 = parseId3v2At(targetOffset);
            if (!dsfId3.ok) {
              truncated = dsfId3.truncated;
              if (!dsfId3.truncated) errorCode = 'invalid_dsf_id3_header';
            } else {
              id3Version = dsfId3.version;
              if (dsfId3.matchedAny) source = 'dsf_id3v2';
              if (dsfId3.truncated) truncated = true;
            }
          }
        } else {
          id3Offset = 0;
        }
      } else if (magic === 'RIFF' || magic === 'RIFX' || magic === 'RF64' || magic === 'BW64') {
        // 3. WAV / RF64 container: scan chunks for 'id3 ' / 'ID3 ' chunk
        if (hasBytes(baseOffset, 12) && ascii(baseOffset + 8, 4) === 'WAVE') {
          validContainer = true;
          containerFormat = (magic === 'RF64' || magic === 'BW64') ? 'RF64' : 'WAV';
          var isRifx = magic === 'RIFX';
          var wPos = baseOffset + 12;
          var chunkSteps = 0;
          while (wPos < byteLength && chunkSteps < 512) {
            chunkSteps++;
            if (!hasBytes(wPos, 8)) {
              truncated = true;
              break;
            }
            var chunkId = ascii(wPos, 4);
            var chunkSize = isRifx ? view.getUint32(wPos + 4, false) : view.getUint32(wPos + 4, true);
            var bodyOffset = wPos + 8;
            if (chunkId.toLowerCase() === 'id3 ' || chunkId === 'ID3 ') {
              if (hasBytes(bodyOffset, 10)) {
                id3Offset = bodyOffset;
                var wavId3 = parseId3v2At(bodyOffset);
                if (wavId3.ok) {
                  id3Version = wavId3.version;
                  if (wavId3.matchedAny) source = 'wav_id3v2';
                  if (wavId3.truncated) truncated = true;
                }
              } else {
                truncated = true;
              }
            }
            if (chunkSize <= 0) break;
            var nextPos = bodyOffset + chunkSize + (chunkSize & 1);
            if (nextPos <= wPos) break;
            if (nextPos > byteLength) {
              truncated = true;
              break;
            }
            wPos = nextPos;
          }
        }
      } else if (magic === 'FORM') {
        // 4. AIFF / AIFC container: scan chunks for 'ID3 ' / 'id3 ' chunk
        if (hasBytes(baseOffset, 12)) {
          var formType = ascii(baseOffset + 8, 4);
          if (formType === 'AIFF' || formType === 'AIFC') {
            validContainer = true;
            containerFormat = formType === 'AIFC' ? 'AIFC' : 'AIFF';
            var aPos = baseOffset + 12;
            var aChunkSteps = 0;
            while (aPos < byteLength && aChunkSteps < 512) {
              aChunkSteps++;
              if (!hasBytes(aPos, 8)) {
                truncated = true;
                break;
              }
              var aChunkId = ascii(aPos, 4);
              var aChunkSize = view.getUint32(aPos + 4, false); // AIFF is big-endian
              var aBodyOffset = aPos + 8;
              if (aChunkId === 'ID3 ' || aChunkId.toLowerCase() === 'id3 ') {
                if (hasBytes(aBodyOffset, 10)) {
                  id3Offset = aBodyOffset;
                  var aiffId3 = parseId3v2At(aBodyOffset);
                  if (aiffId3.ok) {
                    id3Version = aiffId3.version;
                    if (aiffId3.matchedAny) source = 'aiff_id3v2';
                    if (aiffId3.truncated) truncated = true;
                  }
                } else {
                  truncated = true;
                }
              }
              if (aChunkSize <= 0) break;
              var aNextPos = aBodyOffset + aChunkSize + (aChunkSize & 1);
              if (aNextPos <= aPos) break;
              if (aNextPos > byteLength) {
                truncated = true;
                break;
              }
              aPos = aNextPos;
            }
          }
        }
      } else if (hasBytes(baseOffset + 4, 4)) {
        const boxFourCC = ascii(baseOffset + 4, 4);
        if (
          boxFourCC === 'ftyp' ||
          boxFourCC === 'styp' ||
          boxFourCC === 'moov' ||
          boxFourCC === 'udta' ||
          boxFourCC === 'meta' ||
          boxFourCC === 'ilst' ||
          boxFourCC === 'wide'
        ) {
          const mp4Slice = baseOffset > 0 ? u8.subarray(baseOffset) : u8;
          const mp4Ilst = parseMp4IlstMetadataSafe(mp4Slice, {
            preampDb,
            applyR128Plus5Db,
            r128ReferenceOffsetDb: r128RefOffsetDb,
            totalFileSize: opts.totalFileSize
          });
          if (mp4Ilst.valid) {
            validContainer = true;
            containerFormat = 'M4A';
            if (mp4Ilst.truncated) truncated = true;
            Object.assign(rawTags, mp4Ilst.rawTags);
            if (mp4Ilst.hasReplayGain) {
              if (mp4Ilst.hasTrackGain) rgTrackGain = mp4Ilst.trackGain;
              if (mp4Ilst.hasAlbumGain) rgAlbumGain = mp4Ilst.albumGain;
              if (mp4Ilst.hasTrackPeak) rgTrackPeak = mp4Ilst.trackPeak;
              if (mp4Ilst.hasAlbumPeak) rgAlbumPeak = mp4Ilst.albumPeak;
              source = mp4Ilst.replayGainSource === 'itunnorm' ? 'mp4_itunnorm' : 'mp4_ilst';
            }
          }
        }
      }
    } else if (!validContainer) {
      return makeEmpty('truncated_magic_header', byteLength, true, 'UNKNOWN');
    }

    if (!validContainer) {
      return makeEmpty('unsupported_container', byteLength, false, 'UNKNOWN');
    }

    const hasRgTrack = rgTrackGain !== null;
    const hasRgAlbum = rgAlbumGain !== null;
    const hasR128TrackGain = r128Track !== null;
    const hasR128AlbumGain = r128Album !== null;
    const hasR128 = hasR128TrackGain || hasR128AlbumGain;

    let resolvedTrackGain = null;
    let resolvedAlbumGain = null;
    let r128ReferenceAdjusted = false;

    if (hasRgTrack) {
      resolvedTrackGain = rgTrackGain;
    } else if (hasR128TrackGain) {
      resolvedTrackGain = r128Track.replayGainDb;
      if (r128RefOffsetDb !== 0) r128ReferenceAdjusted = true;
    }

    if (hasRgAlbum) {
      resolvedAlbumGain = rgAlbumGain;
    } else if (hasR128AlbumGain) {
      resolvedAlbumGain = r128Album.replayGainDb;
      if (r128RefOffsetDb !== 0) r128ReferenceAdjusted = true;
    }

    const hasTrackGain = resolvedTrackGain !== null;
    const hasAlbumGain = resolvedAlbumGain !== null;
    const hasReplayGain = hasTrackGain || hasAlbumGain;
    const hasTrackPeak = rgTrackPeak !== null;
    const hasAlbumPeak = rgAlbumPeak !== null;

    const finalTrackGain = hasTrackGain ? resolvedTrackGain : (hasAlbumGain ? resolvedAlbumGain : 0);
    const finalAlbumGain = hasAlbumGain ? resolvedAlbumGain : (hasTrackGain ? resolvedTrackGain : 0);
    const finalTrackPeak = hasTrackPeak ? rgTrackPeak : 1.0;
    const finalAlbumPeak = hasAlbumPeak ? rgAlbumPeak : finalTrackPeak;

    const trackLinearGain = computeAntiClippingLinearGain(hasReplayGain ? finalTrackGain : 0, finalTrackPeak, preampDb);
    const albumLinearGain = computeAntiClippingLinearGain(hasReplayGain ? finalAlbumGain : 0, finalAlbumPeak, preampDb);

    if (source === 'none' && hasReplayGain) {
      source = containerFormat === 'FLAC' ? 'vorbis_comment' : (containerFormat === 'DSF' ? 'dsf_id3v2' : 'id3v2');
    }

    return {
      valid: true,
      format: containerFormat,
      source,
      id3Version,
      id3Offset,
      needsTailId3Range,
      hasReplayGain,
      hasTrackGain,
      hasAlbumGain,
      hasTrackPeak,
      hasAlbumPeak,
      hasR128,
      hasR128TrackGain,
      hasR128AlbumGain,
      r128ReferenceAdjusted,
      trackGain: finalTrackGain,
      trackPeak: finalTrackPeak,
      albumGain: finalAlbumGain,
      albumPeak: finalAlbumPeak,
      hasRva2: Boolean(rawTags.RVA2_TRACK_GAIN || rawTags.RVA2_ALBUM_GAIN),
      rva2TrackGain: rawTags.RVA2_TRACK_GAIN || null,
      rva2AlbumGain: rawTags.RVA2_ALBUM_GAIN || null,
      rva2TrackPeak: rawTags.RVA2_TRACK_PEAK || null,
      rva2AlbumPeak: rawTags.RVA2_ALBUM_PEAK || null,
      r128TrackGainQ78: hasR128TrackGain ? r128Track.q78 : null,
      r128AlbumGainQ78: hasR128AlbumGain ? r128Album.q78 : null,
      r128TrackGainDb: hasR128TrackGain ? r128Track.r128Db : null,
      r128AlbumGainDb: hasR128AlbumGain ? r128Album.r128Db : null,
      trackLinearGain,
      albumLinearGain,
      rawTags,
      truncated,
      byteLength,
      error: errorCode
    };
  }

  // ── OPT-05: Zero-Copy 64KB Head Slice Reader & Unified Source Fingerprinter (FileSystemFileHandle / Blob / Cloud Range 206) ──
  function createHeadSliceAbortError(reason) {
    if (reason instanceof Error) return reason;
    if (typeof DOMException === 'function') {
      try {
        return new DOMException(String(reason || 'The operation was aborted.'), 'AbortError');
      } catch (_) {}
    }
    const err = new Error(String(reason || 'The operation was aborted.'));
    err.name = 'AbortError';
    return err;
  }

  function readHeaderCaseInsensitive(headersObj, targetName) {
    if (!headersObj || !targetName) return null;
    const lowerTarget = String(targetName).toLowerCase();
    if (typeof headersObj.get === 'function') {
      const d1 = headersObj.get(targetName);
      const direct = d1 != null ? d1 : headersObj.get(lowerTarget);
      if (direct !== null && direct !== undefined) return String(direct);
    }
    if (typeof headersObj.forEach === 'function') {
      let matched = null;
      headersObj.forEach((v, k) => {
        if (matched === null && String(k).toLowerCase() === lowerTarget && v !== undefined && v !== null) {
          matched = String(v);
        }
      });
      if (matched !== null) return matched;
    }
    if (typeof headersObj === 'object') {
      for (const [k, v] of Object.entries(headersObj)) {
        if (String(k).toLowerCase() === lowerTarget && v !== undefined && v !== null) {
          return String(v);
        }
      }
    }
    return null;
  }

  function parseContentRangeTotalBytes(contentRangeValue) {
    if (!contentRangeValue || typeof contentRangeValue !== 'string') return null;
    // Matches "bytes 0-65535/314572800" or "bytes */314572800"
    const m = contentRangeValue.trim().match(/^bytes\s+(?:\d+\s*-\s*\d+|\*)\s*\/\s*(\d+|\*)/i);
    if (!m || m[1] === '*') return null;
    const total = Number(m[1]);
    return Number.isSafeInteger(total) && total >= 0 ? total : null;
  }

  function mergeRequestHeaders(baseHeaders, rangeHeaderValue) {
    const out = {};
    if (baseHeaders) {
      if (typeof baseHeaders.forEach === 'function') {
        baseHeaders.forEach((val, key) => {
          out[key] = val;
        });
      } else if (Array.isArray(baseHeaders)) {
        for (const pair of baseHeaders) {
          if (Array.isArray(pair) && pair.length >= 2) out[String(pair[0])] = String(pair[1]);
        }
      } else if (typeof baseHeaders === 'object') {
        for (const [k, v] of Object.entries(baseHeaders)) {
          if (v !== undefined && v !== null) out[k] = String(v);
        }
      }
    }
    // Remove any pre-existing case variant of 'range' so our explicit 64KB Range header is authoritative
    for (const key of Object.keys(out)) {
      if (key.toLowerCase() === 'range') delete out[key];
    }
    out.Range = rangeHeaderValue;
    return out;
  }

  async function readHeadSlice64kZeroCopy(source, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const maxBytes = (Number.isFinite(Number(opts.maxBytes)) && Number(opts.maxBytes) > 0)
      ? Math.min(FINGERPRINT_SAMPLE_BYTES, Math.floor(Number(opts.maxBytes)))
      : FINGERPRINT_SAMPLE_BYTES;

    const externalSignal = opts.signal || (source && typeof source === 'object' ? source.signal : null) || null;
    if (externalSignal && externalSignal.aborted) {
      throw createHeadSliceAbortError(externalSignal.reason);
    }

    const srcSize = source && typeof source === 'object' ? (source.knownSize != null ? source.knownSize : source.fileSize) : undefined;
    const rawKnownSize = opts.knownSize != null ? opts.knownSize : (opts.fileSize != null ? opts.fileSize : srcSize);
    const hasExplicitKnownSize = rawKnownSize !== undefined && rawKnownSize !== null && Number.isFinite(Number(rawKnownSize)) && Number(rawKnownSize) >= 0;
    const explicitKnownSize = hasExplicitKnownSize ? Math.floor(Number(rawKnownSize)) : null;

    if (!source) {
      return {
        bytes: new Uint8Array(0),
        byteLength: 0,
        fileSize: explicitKnownSize !== null ? explicitKnownSize : 0,
        sourceType: 'empty',
        zeroCopy: true,
        status: 0,
        rangeHonored: false,
        streamCancelled: false,
        contentRange: null
      };
    }

    // 1. Uint8Array — strictly zero-copy subarray view sharing the exact backing ArrayBuffer & byteOffset
    if (source instanceof Uint8Array) {
      const sliceLen = Math.min(maxBytes, source.byteLength);
      const bytes = source.byteLength <= maxBytes ? source : source.subarray(0, sliceLen);
      const fileSize = explicitKnownSize !== null ? explicitKnownSize : source.byteLength;
      return {
        bytes,
        byteLength: bytes.byteLength,
        fileSize,
        sourceType: 'typedarray',
        zeroCopy: true,
        status: 0,
        rangeHonored: false,
        streamCancelled: false,
        contentRange: null
      };
    }

    // 2. ArrayBuffer — strictly zero-copy Uint8Array view without copying bytes
    if (source instanceof ArrayBuffer) {
      const sliceLen = Math.min(maxBytes, source.byteLength);
      const bytes = new Uint8Array(source, 0, sliceLen);
      const fileSize = explicitKnownSize !== null ? explicitKnownSize : source.byteLength;
      return {
        bytes,
        byteLength: bytes.byteLength,
        fileSize,
        sourceType: 'arraybuffer',
        zeroCopy: true,
        status: 0,
        rangeHonored: false,
        streamCancelled: false,
        contentRange: null
      };
    }

    // 3. Other ArrayBufferView (DataView, Int8Array, Int16Array, etc.) — zero-copy view preserving byteOffset
    if (ArrayBuffer.isView(source) && source.buffer instanceof ArrayBuffer) {
      const sliceLen = Math.min(maxBytes, source.byteLength);
      const bytes = new Uint8Array(source.buffer, source.byteOffset || 0, sliceLen);
      const fileSize = explicitKnownSize !== null ? explicitKnownSize : source.byteLength;
      return {
        bytes,
        byteLength: bytes.byteLength,
        fileSize,
        sourceType: 'view',
        zeroCopy: true,
        status: 0,
        rangeHonored: false,
        streamCancelled: false,
        contentRange: null
      };
    }

    // 4. FileSystemFileHandle (or { handle / fileHandle } wrapper) -> getFile() then .slice(0, 65536).arrayBuffer()
    const fileHandle = (typeof source === 'object' && typeof source.getFile === 'function')
      ? source
      : (typeof source === 'object' && source.handle && typeof source.handle.getFile === 'function'
          ? source.handle
          : (typeof source === 'object' && source.fileHandle && typeof source.fileHandle.getFile === 'function' ? source.fileHandle : null));

    if (fileHandle) {
      const file = await fileHandle.getFile();
      if (externalSignal && externalSignal.aborted) {
        throw createHeadSliceAbortError(externalSignal.reason);
      }
      const fileSize = (file && Number.isFinite(Number(file.size)) && Number(file.size) >= 0)
        ? Math.floor(Number(file.size))
        : (explicitKnownSize !== null ? explicitKnownSize : 0);

      let bytes;
      if (file && typeof file.slice === 'function') {
        const headBlob = file.slice(0, maxBytes);
        if (headBlob instanceof Uint8Array) {
          bytes = headBlob.byteLength <= maxBytes ? headBlob : headBlob.subarray(0, maxBytes);
        } else if (headBlob && typeof headBlob.arrayBuffer === 'function') {
          const ab = await headBlob.arrayBuffer();
          bytes = new Uint8Array(ab, 0, Math.min(maxBytes, ab.byteLength));
        } else {
          bytes = new Uint8Array(0);
        }
      } else if (file && typeof file.arrayBuffer === 'function') {
        const ab = await file.arrayBuffer();
        bytes = new Uint8Array(ab, 0, Math.min(maxBytes, ab.byteLength));
      } else {
        bytes = new Uint8Array(0);
      }

      return {
        bytes,
        byteLength: bytes.byteLength,
        fileSize: fileSize || bytes.byteLength,
        sourceType: 'file_handle',
        zeroCopy: true,
        status: 0,
        rangeHonored: false,
        streamCancelled: false,
        contentRange: null
      };
    }

    // 5. File / Blob (or { file / blob } wrapper) -> .slice(0, 65536).arrayBuffer() without materializing full file
    const blobTarget = (typeof source === 'object' && (typeof source.slice === 'function' || typeof source.arrayBuffer === 'function' || typeof source.stream === 'function') && !source.url)
      ? source
      : (typeof source === 'object' && source.blob && (typeof source.blob.slice === 'function' || typeof source.blob.arrayBuffer === 'function')
          ? source.blob
          : (typeof source === 'object' && source.file && (typeof source.file.slice === 'function' || typeof source.file.arrayBuffer === 'function') ? source.file : null));

    if (blobTarget) {
      const fileSize = (Number.isFinite(Number(blobTarget.size)) && Number(blobTarget.size) >= 0)
        ? Math.floor(Number(blobTarget.size))
        : (explicitKnownSize !== null ? explicitKnownSize : 0);

      let bytes;
      if (typeof blobTarget.slice === 'function') {
        const headSlice = blobTarget.slice(0, maxBytes);
        if (headSlice instanceof Uint8Array) {
          bytes = headSlice.byteLength <= maxBytes ? headSlice : headSlice.subarray(0, maxBytes);
        } else if (headSlice && typeof headSlice.arrayBuffer === 'function') {
          const ab = await headSlice.arrayBuffer();
          bytes = new Uint8Array(ab, 0, Math.min(maxBytes, ab.byteLength));
        } else {
          bytes = new Uint8Array(0);
        }
      } else if (typeof blobTarget.stream === 'function') {
        const stream = blobTarget.stream();
        const reader = stream && typeof stream.getReader === 'function' ? stream.getReader() : null;
        if (reader) {
          const acc = new Uint8Array(maxBytes);
          let offset = 0;
          try {
            while (offset < maxBytes) {
              const { done, value } = await reader.read();
              if (done || !value) break;
              const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
              const take = Math.min(chunk.byteLength, maxBytes - offset);
              acc.set(chunk.subarray(0, take), offset);
              offset += take;
              if (offset >= maxBytes) {
                try { await reader.cancel('head_slice_64k_complete'); } catch (_) {}
                break;
              }
            }
          } finally {
            try { reader.releaseLock(); } catch (_) {}
          }
          bytes = offset === maxBytes ? acc : acc.subarray(0, offset);
        } else {
          bytes = new Uint8Array(0);
        }
      } else {
        const ab = await blobTarget.arrayBuffer();
        bytes = new Uint8Array(ab, 0, Math.min(maxBytes, ab.byteLength));
      }

      return {
        bytes,
        byteLength: bytes.byteLength,
        fileSize: fileSize || bytes.byteLength,
        sourceType: 'blob',
        zeroCopy: true,
        status: 0,
        rangeHonored: false,
        streamCancelled: false,
        contentRange: null
      };
    }

    // 6. Remote Cloud URL (string URL or { url, fetchFn, headers, knownSize, signal })
    const url = typeof source === 'string'
      ? source.trim()
      : (typeof source === 'object' && typeof source.url === 'string' ? source.url.trim() : '');

    if (url) {
      const fetchFn = (typeof source === 'object' && typeof source.fetchFn === 'function' ? source.fetchFn : null)
        || (typeof opts.fetchFn === 'function' ? opts.fetchFn : null)
        || (typeof globalThis === 'object' && globalThis && typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);

      if (typeof fetchFn !== 'function') {
        throw new Error('No fetch implementation available for Cloud Range head slice.');
      }

      const streamAbortController = typeof AbortController === 'function' ? new AbortController() : null;
      let onExternalAbort = null;
      if (externalSignal && streamAbortController) {
        if (externalSignal.aborted) {
          throw createHeadSliceAbortError(externalSignal.reason);
        }
        onExternalAbort = () => {
          try { streamAbortController.abort(externalSignal.reason); } catch (_) {}
        };
        if (typeof externalSignal.addEventListener === 'function') {
          externalSignal.addEventListener('abort', onExternalAbort, { once: true });
        }
      }

      const baseHeaders = (typeof source === 'object' && source.headers) ? source.headers : opts.headers;
      const reqHeaders = mergeRequestHeaders(baseHeaders, `bytes=0-${maxBytes - 1}`);

      try {
        const response = await fetchFn(url, {
          method: 'GET',
          headers: reqHeaders,
          signal: streamAbortController ? streamAbortController.signal : externalSignal || undefined
        });

        if (!response || (!response.ok && response.status !== 206)) {
          const status = response ? response.status : 0;
          throw new Error(`Cloud head slice HTTP error: ${status}`);
        }

        const status = Number(response.status) || 200;
        const isPartial206 = status === 206;
        const rawContentRange = readHeaderCaseInsensitive(response.headers, 'content-range');
        const rangeTotalBytes = parseContentRangeTotalBytes(rawContentRange);
        const rawContentLength = readHeaderCaseInsensitive(response.headers, 'content-length');
        const parsedContentLength = (rawContentLength !== null && /^\d+$/.test(rawContentLength.trim()))
          ? Number(rawContentLength.trim())
          : null;

        let bytes = null;
        let streamCancelled = false;

        if (response.body && typeof response.body.getReader === 'function') {
          const reader = response.body.getReader();
          let firstChunk = null;
          let scratch = null;
          let collected = 0;
          let hitEof = false;

          try {
            while (collected < maxBytes) {
              if (externalSignal && externalSignal.aborted) {
                try { await reader.cancel(externalSignal.reason); } catch (_) {}
                throw createHeadSliceAbortError(externalSignal.reason);
              }
              const step = await reader.read();
              if (!step || step.done) {
                hitEof = true;
                break;
              }
              const val = step.value;
              if (!val) continue;
              const chunk = val instanceof Uint8Array
                ? val
                : (ArrayBuffer.isView(val) ? new Uint8Array(val.buffer, val.byteOffset || 0, val.byteLength || 0) : new Uint8Array(val));
              if (chunk.byteLength === 0) continue;

              if (collected === 0 && chunk.byteLength >= maxBytes) {
                // Zero-copy fast path when initial network chunk already covers 64KB!
                firstChunk = chunk.byteLength === maxBytes ? chunk : chunk.subarray(0, maxBytes);
                collected = maxBytes;
                break;
              }

              if (!scratch) {
                scratch = new Uint8Array(maxBytes);
                if (firstChunk) {
                  scratch.set(firstChunk, 0);
                  firstChunk = null;
                }
              }
              const take = Math.min(chunk.byteLength, maxBytes - collected);
              scratch.set(chunk.subarray(0, take), collected);
              collected += take;
            }

            // Immediately cancel underlying stream when a rogue server returned 200 OK instead of 206 Partial Content
            // (or when a stream still has unread bytes past 64KB) so the remaining multi-hundred-MB body is never downloaded!
            if ((!isPartial206 && !hitEof) || (!hitEof && collected >= maxBytes)) {
              streamCancelled = true;
              try { await reader.cancel('head_slice_64k_complete'); } catch (_) {}
              if (!isPartial206 && streamAbortController) {
                try { streamAbortController.abort(); } catch (_) {}
              }
            }
          } finally {
            try { reader.releaseLock(); } catch (_) {}
          }

          if (firstChunk) {
            bytes = firstChunk;
          } else if (scratch) {
            bytes = collected === maxBytes ? scratch : scratch.subarray(0, collected);
          } else {
            bytes = new Uint8Array(0);
          }
        } else if (typeof response.arrayBuffer === 'function') {
          const ab = await response.arrayBuffer();
          bytes = new Uint8Array(ab, 0, Math.min(maxBytes, ab.byteLength));
          if (!isPartial206 && typeof response.cancel === 'function') {
            streamCancelled = true;
            try { await response.cancel(); } catch (_) {}
          }
        } else {
          bytes = new Uint8Array(0);
        }

        let resolvedFileSize;
        if (rangeTotalBytes !== null) {
          resolvedFileSize = rangeTotalBytes;
        } else if (!isPartial206 && parsedContentLength !== null && Number.isSafeInteger(parsedContentLength) && parsedContentLength >= bytes.byteLength) {
          resolvedFileSize = parsedContentLength;
        } else if (explicitKnownSize !== null) {
          resolvedFileSize = explicitKnownSize;
        } else if (parsedContentLength !== null && Number.isSafeInteger(parsedContentLength) && parsedContentLength > bytes.byteLength) {
          resolvedFileSize = parsedContentLength;
        } else {
          resolvedFileSize = bytes.byteLength;
        }

        return {
          bytes,
          byteLength: bytes.byteLength,
          fileSize: resolvedFileSize,
          sourceType: 'cloud_range',
          zeroCopy: true,
          status,
          rangeHonored: isPartial206,
          streamCancelled,
          contentRange: rawContentRange
        };
      } finally {
        if (externalSignal && onExternalAbort && typeof externalSignal.removeEventListener === 'function') {
          externalSignal.removeEventListener('abort', onExternalAbort);
        }
      }
    }

    const fallbackU8 = normalizeFingerprintHeadBytes(source);
    const slicedFallback = fallbackU8.byteLength <= maxBytes ? fallbackU8 : fallbackU8.subarray(0, maxBytes);
    return {
      bytes: slicedFallback,
      byteLength: slicedFallback.byteLength,
      fileSize: explicitKnownSize !== null ? explicitKnownSize : fallbackU8.byteLength,
      sourceType: 'fallback',
      zeroCopy: true,
      status: 0,
      rangeHonored: false,
      streamCancelled: false,
      contentRange: null
    };
  }

  async function computeSourceFingerprint64kAsync(source, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const slice = await readHeadSlice64kZeroCopy(source, opts);
    const fp = await computeAudioFingerprint64kAsync(slice.bytes, slice.fileSize);
    const replayGain = (opts.withReplayGain || opts.extractReplayGain)
      ? extractBinaryReplayGainTags(slice.bytes, opts)
      : null;
    const out = Object.assign({}, fp, {
      sourceType: slice.sourceType,
      zeroCopy: slice.zeroCopy,
      status: slice.status,
      rangeHonored: slice.rangeHonored,
      streamCancelled: slice.streamCancelled,
      contentRange: slice.contentRange
    });
    if (replayGain) {
      out.replayGain = replayGain;
      out.hasReplayGain = Boolean(replayGain.hasReplayGain);
    }
    return out;
  }

  async function readHeadSliceReplayGainAndFingerprintAsync(source, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const slice = await readHeadSlice64kZeroCopy(source, opts);
    const fpPromise = computeAudioFingerprint64kAsync(slice.bytes, slice.fileSize);
    const replayGain = extractBinaryReplayGainTags(slice.bytes, opts);
    const fp = await fpPromise;

    return {
      fingerprint: fp,
      fingerprintKey: fp.fingerprintKey,
      hashHex: fp.hashHex,
      sampledBytes: fp.sampledBytes,
      fileSize: slice.fileSize,
      byteLength: slice.byteLength,
      sourceType: slice.sourceType,
      zeroCopy: slice.zeroCopy,
      status: slice.status,
      rangeHonored: slice.rangeHonored,
      streamCancelled: slice.streamCancelled,
      contentRange: slice.contentRange,
      replayGain: replayGain,
      hasReplayGain: Boolean(replayGain && replayGain.hasReplayGain),
      trackGain: replayGain ? replayGain.trackGain : 0,
      albumGain: replayGain ? replayGain.albumGain : 0,
      trackPeak: replayGain ? replayGain.trackPeak : 1.0,
      albumPeak: replayGain ? replayGain.albumPeak : 1.0,
      slice: slice
    };
  }

  // ── OPT-12: Prioritized Background Fingerprint & ReplayGain Queue for FiiO DAP (Now Playing -> Up Next -> Library) ──
  const FINGERPRINT_PRIORITY_TIERS = Object.freeze({
    CURRENT: { score: 300, name: 'current', label: 'Đang phát' },
    NEXT: { score: 200, name: 'next', label: 'Kế tiếp' },
    QUEUE: { score: 100, name: 'queue', label: 'Hàng đợi' },
    LIBRARY: { score: 10, name: 'library', label: 'Thư viện' }
  });

  function calculateFingerprintPriorityScore(track, context) {
    if (!track) return 0;
    const ctx = (context && typeof context === 'object') ? context : {};
    const tid = String(track.id !== undefined && track.id !== null ? track.id : track);
    const currentId = ctx.currentId !== undefined && ctx.currentId !== null ? String(ctx.currentId) : null;
    if (currentId && tid === currentId) {
      return FINGERPRINT_PRIORITY_TIERS.CURRENT.score;
    }

    const q = Array.isArray(ctx.queue) ? ctx.queue : [];
    const qIndex = q.findIndex(function(t) {
      const qid = String(t && (t.id !== undefined && t.id !== null ? t.id : t));
      return qid === tid;
    });

    if (qIndex >= 0) {
      if (qIndex === 0 || (currentId && qIndex === 1)) {
        return FINGERPRINT_PRIORITY_TIERS.NEXT.score;
      }
      return Math.max(15, FINGERPRINT_PRIORITY_TIERS.QUEUE.score - qIndex);
    }

    return FINGERPRINT_PRIORITY_TIERS.LIBRARY.score;
  }

  function createPrioritizedFingerprintQueue(options) {
    const opts = (options && typeof options === 'object') ? options : {};
    const maxConcurrent = Math.max(1, Math.min(4, Number(opts.maxConcurrent) || 1));
    const defaultPlayingThrottleMs = Number(opts.playingThrottleMs) >= 0 ? Number(opts.playingThrottleMs) : 250;
    const defaultIdleThrottleMs = Number(opts.idleThrottleMs) >= 0 ? Number(opts.idleThrottleMs) : 10;
    const cacheStore = opts.cacheStore || null;
    const nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : function() { return Date.now(); };
    const setTimer = typeof opts.setTimer === 'function' ? opts.setTimer : function(fn, ms) { return setTimeout(fn, ms); };
    const clearTimer = typeof opts.clearTimer === 'function' ? opts.clearTimer : function(id) { clearTimeout(id); };
    const onProcessed = typeof opts.onProcessed === 'function' ? opts.onProcessed : null;

    let currentId = opts.currentId !== undefined && opts.currentId !== null ? String(opts.currentId) : null;
    let queue = Array.isArray(opts.queue) ? opts.queue.slice() : [];
    let isAudioPlaying = Boolean(opts.isAudioPlaying);
    let paused = Boolean(opts.paused);

    const pendingMap = new Map();
    let activeCount = 0;
    let completedCount = 0;
    let skippedCount = 0;
    let scheduledTimerId = null;

    function getContext() {
      return { currentId: currentId, queue: queue, isAudioPlaying: isAudioPlaying };
    }

    function recomputePriorities() {
      const ctx = getContext();
      pendingMap.forEach(function(entry) {
        entry.priority = calculateFingerprintPriorityScore(entry.track, ctx);
      });
    }

    function getSortedPending() {
      const entries = [];
      pendingMap.forEach(function(val) { entries.push(val); });
      entries.sort(function(a, b) { return b.priority - a.priority; });
      return entries;
    }

    function scheduleDrain() {
      if (paused || scheduledTimerId !== null || activeCount >= maxConcurrent || pendingMap.size === 0) {
        return;
      }
      const sorted = getSortedPending();
      if (sorted.length === 0) return;

      const top = sorted[0];
      const isUrgent = top.priority >= FINGERPRINT_PRIORITY_TIERS.CURRENT.score;
      const delayMs = isUrgent
        ? 0
        : (isAudioPlaying ? defaultPlayingThrottleMs : defaultIdleThrottleMs);

      scheduledTimerId = setTimer(function() {
        scheduledTimerId = null;
        drainOne();
      }, delayMs);
    }

    async function drainOne() {
      if (paused || activeCount >= maxConcurrent || pendingMap.size === 0) {
        return;
      }
      const sorted = getSortedPending();
      if (sorted.length === 0) return;

      const top = sorted[0];
      const tid = String(top.track.id !== undefined && top.track.id !== null ? top.track.id : top.track);
      pendingMap.delete(tid);
      activeCount++;

      const existingFp = top.track.audioFingerprint || top.track.fingerprint;
      if (existingFp && top.track.hasReplayGain) {
        skippedCount++;
        activeCount--;
        if (typeof top.resolve === 'function') {
          top.resolve({ fingerprint: existingFp, cached: true, skipped: true });
        }
        scheduleDrain();
        return;
      }

      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      top.abortController = abortCtrl;

      try {
        const source = top.track.fileHandle || top.track.file || top.track.blob || top.track.buffer || top.track.url || top.track;
        const res = await readHeadSliceReplayGainAndFingerprintAsync(source, {
          signal: abortCtrl ? abortCtrl.signal : null,
          extractReplayGain: true,
          totalFileSize: top.track.size || top.track.fileSize
        });

        if (res && res.fingerprintKey) {
          top.track.audioFingerprint = res.fingerprintKey;
          top.track.fingerprint = res.fingerprintKey;
          top.track.fingerprintKey = res.fingerprintKey;
          if (res.hasReplayGain && !top.track.hasReplayGain) {
            top.track.replayGain = res.replayGain;
            top.track.hasReplayGain = true;
            top.track.trackGain = res.trackGain;
            top.track.albumGain = res.albumGain;
          }
          if (cacheStore && typeof cacheStore.set === 'function') {
            try {
              await cacheStore.set(res.fingerprintKey, {
                trackId: tid,
                fingerprintKey: res.fingerprintKey,
                hashHex: res.hashHex,
                replayGain: res.replayGain
              });
            } catch (_) {}
          }
        }

        completedCount++;
        if (typeof onProcessed === 'function') {
          try { onProcessed(top.track, res); } catch (_) {}
        }
        if (typeof top.resolve === 'function') {
          top.resolve(res);
        }
      } catch (err) {
        if (typeof top.reject === 'function') {
          top.reject(err);
        }
      } finally {
        activeCount--;
        scheduleDrain();
      }
    }

    return {
      enqueue: function(track, enqueueOpts) {
        if (!track) return Promise.reject(new Error('Invalid track'));
        const tid = String(track.id !== undefined && track.id !== null ? track.id : track);
        if (pendingMap.has(tid)) {
          return pendingMap.get(tid).promise;
        }
        const ctx = getContext();
        const pOpts = (enqueueOpts && typeof enqueueOpts === 'object') ? enqueueOpts : {};
        const priority = pOpts.priority !== undefined
          ? Number(pOpts.priority)
          : calculateFingerprintPriorityScore(track, ctx);

        let resFn = null;
        let rejFn = null;
        const promise = new Promise(function(resolve, reject) {
          resFn = resolve;
          rejFn = reject;
        });

        pendingMap.set(tid, {
          track: track,
          priority: priority,
          resolve: resFn,
          reject: rejFn,
          promise: promise,
          abortController: null,
          enqueuedAt: nowFn()
        });

        scheduleDrain();
        return promise;
      },

      enqueueBatch: function(tracks, enqueueOpts) {
        const self = this;
        const arr = Array.isArray(tracks) ? tracks : [];
        return arr.map(function(t) { return self.enqueue(t, enqueueOpts); });
      },

      updateContext: function(newContext) {
        const nCtx = (newContext && typeof newContext === 'object') ? newContext : {};
        if (nCtx.currentId !== undefined) {
          currentId = nCtx.currentId !== null ? String(nCtx.currentId) : null;
        }
        if (Array.isArray(nCtx.queue)) {
          queue = nCtx.queue.slice();
        }
        if (typeof nCtx.isAudioPlaying === 'boolean') {
          isAudioPlaying = nCtx.isAudioPlaying;
        }
        recomputePriorities();
        scheduleDrain();
      },

      cancel: function(trackId) {
        if (trackId === undefined || trackId === null) return false;
        const tid = String(trackId);
        if (pendingMap.has(tid)) {
          const entry = pendingMap.get(tid);
          if (entry.abortController && typeof entry.abortController.abort === 'function') {
            try { entry.abortController.abort('cancelled'); } catch (_) {}
          }
          if (typeof entry.reject === 'function') {
            entry.reject(new Error('Task cancelled'));
          }
          pendingMap.delete(tid);
          return true;
        }
        return false;
      },

      clear: function() {
        pendingMap.forEach(function(entry) {
          if (entry.abortController && typeof entry.abortController.abort === 'function') {
            try { entry.abortController.abort('cleared'); } catch (_) {}
          }
          if (typeof entry.resolve === 'function') {
            entry.resolve({ cleared: true, cancelled: true });
          }
        });
        pendingMap.clear();
        if (scheduledTimerId !== null) {
          clearTimer(scheduledTimerId);
          scheduledTimerId = null;
        }
      },

      pause: function() {
        paused = true;
        if (scheduledTimerId !== null) {
          clearTimer(scheduledTimerId);
          scheduledTimerId = null;
        }
      },

      resume: function() {
        if (paused) {
          paused = false;
          scheduleDrain();
        }
      },

      isPaused: function() {
        return paused;
      },

      getPendingCount: function() {
        return pendingMap.size;
      },

      getStats: function() {
        const sorted = getSortedPending();
        const topPriority = sorted.length > 0 ? sorted[0].priority : 0;
        return {
          pendingCount: pendingMap.size,
          activeCount: activeCount,
          completedCount: completedCount,
          skippedCount: skippedCount,
          isAudioPlaying: isAudioPlaying,
          isThrottled: isAudioPlaying && topPriority < FINGERPRINT_PRIORITY_TIERS.CURRENT.score,
          topPriority: topPriority,
          paused: paused
        };
      }
    };
  }

  function formatFingerprintQueueTelemetry(stats) {
    if (!stats || typeof stats !== 'object') return 'Hàng đợi băm: Không hoạt động';
    const pending = stats.pendingCount || 0;
    const completed = stats.completedCount || 0;
    const skipped = stats.skippedCount || 0;
    const throttled = stats.isThrottled ? ' · ⏸ Tiết lưu thẻ nhớ DAP' : '';
    const status = stats.paused ? 'Tạm dừng' : (pending > 0 ? `Đang xử lý (${pending} chờ)` : 'Nhàn rỗi');
    return `Băm vân tay: ${status} · Đã xong: ${completed} · Bỏ qua: ${skipped}${throttled}`;
  }

  // ── BUG-06: Multi-Tab PWA IndexedDB versionchange Auto-Close & Transparent Reconnect Manager ──
  function isIdbClosingStateError(err) {
    if (!err) return false;
    const name = String(err.name || '');
    const msg = String(err.message || err);
    return name === 'InvalidStateError' || /InvalidStateError|connection is closing|database.*is closed|closing/i.test(msg);
  }

  function isIdbVersionDowngradeError(err) {
    if (!err) return false;
    const name = String(err.name || '');
    const msg = String(err.message || err);
    return name === 'VersionError' || /VersionError|less than the existing version/i.test(msg);
  }

  function createResilientIndexedDbManager(config = {}) {
    const cfg = config && typeof config === 'object' ? config : {};
    const dbName = String(cfg.dbName || cfg.name || 'nocturne-db');
    const rawVer = cfg.version !== undefined ? cfg.version : cfg.dbVersion;
    const initialVersion = (rawVer !== undefined && rawVer !== null && Number.isFinite(Number(rawVer)) && Number(rawVer) > 0)
      ? Math.max(1, Math.floor(Number(rawVer)))
      : null;

    const idbFactory = cfg.indexedDB !== undefined
      ? cfg.indexedDB
      : (typeof globalThis === 'object' && globalThis && globalThis.indexedDB ? globalThis.indexedDB : null);

    const onUpgradeNeeded = typeof cfg.onUpgradeNeeded === 'function' ? cfg.onUpgradeNeeded : null;
    const onVersionChange = typeof cfg.onVersionChange === 'function' ? cfg.onVersionChange : null;
    const onBlocked = typeof cfg.onBlocked === 'function' ? cfg.onBlocked : null;
    const onClose = typeof cfg.onClose === 'function' ? cfg.onClose : null;
    const blockedTimeoutMs = (Number.isFinite(Number(cfg.blockedTimeoutMs)) && Number(cfg.blockedTimeoutMs) > 0)
      ? Math.floor(Number(cfg.blockedTimeoutMs))
      : 0;

    let activeDb = null;
    let dbPromise = null;
    let effectiveVersion = initialVersion;
    let openCount = 0;
    let versionChangeCount = 0;
    let blockedCount = 0;
    let closeCount = 0;
    let reopenCount = 0;

    function attachDbLifecycleGuards(db) {
      if (!db || typeof db !== 'object' || db.__nocturneResilientBound) return db;
      try {
        Object.defineProperty(db, '__nocturneResilientBound', {
          value: true,
          configurable: true,
          enumerable: false
        });
      } catch (_) {}

      const prevVersionChange = typeof db.onversionchange === 'function' ? db.onversionchange : null;
      const prevClose = typeof db.onclose === 'function' ? db.onclose : null;
      let handledVersionChange = false;
      let handledClose = false;

      const handleVersionChange = (event) => {
        if (handledVersionChange) return;
        handledVersionChange = true;
        versionChangeCount++;

        if (event && typeof event.newVersion === 'number' && Number.isFinite(event.newVersion) && event.newVersion > 0) {
          if (effectiveVersion === null || event.newVersion > effectiveVersion) {
            effectiveVersion = Math.floor(event.newVersion);
          }
        } else if (event && event.newVersion === null) {
          effectiveVersion = initialVersion;
        }

        try {
          if (typeof db.close === 'function') db.close();
        } catch (_) {}

        if (activeDb === db) activeDb = null;
        dbPromise = null;

        if (prevVersionChange) {
          try { prevVersionChange.call(db, event); } catch (_) {}
        }
        if (onVersionChange) {
          try { onVersionChange(event, db); } catch (_) {}
        }
      };

      const handleClose = (event) => {
        if (handledClose) return;
        handledClose = true;
        closeCount++;

        if (activeDb === db) activeDb = null;
        dbPromise = null;

        if (prevClose) {
          try { prevClose.call(db, event); } catch (_) {}
        }
        if (onClose) {
          try { onClose(event, db); } catch (_) {}
        }
      };

      try { db.onversionchange = handleVersionChange; } catch (_) {}
      try { db.onclose = handleClose; } catch (_) {}

      if (typeof db.addEventListener === 'function') {
        try { db.addEventListener('versionchange', handleVersionChange); } catch (_) {}
        try { db.addEventListener('close', handleClose); } catch (_) {}
      }

      return db;
    }

    function openInternal(useExplicitVersion) {
      return new Promise((resolve, reject) => {
        if (!idbFactory || typeof idbFactory.open !== 'function') {
          reject(new Error('IndexedDB is not available in this environment.'));
          return;
        }

        let settled = false;
        let blockedTimer = null;
        const clearBlockedTimer = () => {
          if (blockedTimer !== null) {
            clearTimeout(blockedTimer);
            blockedTimer = null;
          }
        };

        let req;
        try {
          req = (useExplicitVersion && effectiveVersion !== null)
            ? idbFactory.open(dbName, effectiveVersion)
            : idbFactory.open(dbName);
        } catch (err) {
          if (useExplicitVersion && effectiveVersion !== null && isIdbVersionDowngradeError(err)) {
            effectiveVersion = null;
            openInternal(false).then(resolve, reject);
            return;
          }
          reject(err);
          return;
        }

        req.onupgradeneeded = (event) => {
          const db = (event && event.target && event.target.result) || req.result;
          if (db && onUpgradeNeeded) {
            onUpgradeNeeded(db, event, req);
          }
        };

        req.onblocked = (event) => {
          blockedCount++;
          if (onBlocked) {
            try { onBlocked(event, req); } catch (_) {}
          }
          if (blockedTimeoutMs > 0 && blockedTimer === null && !settled) {
            blockedTimer = setTimeout(() => {
              if (settled) return;
              settled = true;
              dbPromise = null;
              const blockedErr = new Error(`IndexedDB open("${dbName}") blocked beyond ${blockedTimeoutMs}ms.`);
              blockedErr.name = 'BlockedError';
              reject(blockedErr);
            }, blockedTimeoutMs);
          }
        };

        req.onsuccess = () => {
          clearBlockedTimer();
          if (settled) {
            const lateDb = req.result;
            if (lateDb && typeof lateDb.close === 'function') {
              try { lateDb.close(); } catch (_) {}
            }
            return;
          }
          settled = true;
          const db = req.result || null;
          if (db) {
            if (typeof db.version === 'number' && Number.isFinite(db.version) && db.version > 0) {
              if (effectiveVersion === null || db.version > effectiveVersion) {
                effectiveVersion = Math.floor(db.version);
              }
            }
            attachDbLifecycleGuards(db);
            activeDb = db;
            openCount++;
          } else {
            dbPromise = null;
          }
          resolve(db);
        };

        req.onerror = () => {
          clearBlockedTimer();
          if (settled) return;
          const err = req.error || new Error(`Failed to open IndexedDB "${dbName}".`);
          if (useExplicitVersion && effectiveVersion !== null && isIdbVersionDowngradeError(err)) {
            effectiveVersion = null;
            openInternal(false).then(resolve, (fallbackErr) => {
              settled = true;
              dbPromise = null;
              reject(fallbackErr);
            });
            return;
          }
          settled = true;
          dbPromise = null;
          reject(err);
        };
      });
    }

    function open() {
      if (activeDb) return Promise.resolve(activeDb);
      if (dbPromise) return dbPromise;
      const p = openInternal(true).catch(err => {
        if (dbPromise === p) dbPromise = null;
        throw err;
      });
      dbPromise = p;
      return p;
    }

    function close() {
      const current = activeDb;
      activeDb = null;
      dbPromise = null;
      if (current && typeof current.close === 'function') {
        try { current.close(); } catch (_) {}
      }
    }

    async function runTransaction(storeNames, mode = 'readonly', executorFn) {
      if (typeof mode === 'function') {
        executorFn = mode;
        mode = 'readonly';
      }
      if (typeof executorFn !== 'function') {
        throw new TypeError('runTransaction requires an executor function.');
      }

      let db = await open();
      try {
        const tx = db.transaction(storeNames, mode);
        return await executorFn(tx, db);
      } catch (err) {
        if (!isIdbClosingStateError(err)) {
          throw err;
        }
        // Connection is closing / closed due to concurrent multi-tab versionchange or browser eviction:
        // close stale handle, reset cached promise, and transparently re-open once!
        if (db && typeof db.close === 'function') {
          try { db.close(); } catch (_) {}
        }
        if (activeDb === db) activeDb = null;
        dbPromise = null;
        reopenCount++;

        const freshDb = await open();
        const retryTx = freshDb.transaction(storeNames, mode);
        return await executorFn(retryTx, freshDb);
      }
    }

    return {
      dbName,
      open,
      getDb: open,
      close,
      runTransaction,
      withTransaction: runTransaction,
      attachDbLifecycleGuards,
      isOpen() {
        return Boolean(activeDb);
      },
      getStats() {
        return {
          dbName,
          configuredVersion: initialVersion,
          effectiveVersion,
          isOpen: Boolean(activeDb),
          openCount,
          versionChangeCount,
          blockedCount,
          closeCount,
          reopenCount
        };
      }
    };
  }

  // ── BUG-13: Cross-tab cache invalidation with BroadcastChannel + storage fallback ──
  // The player keeps audio slices in IndexedDB and lightweight metadata in
  // localStorage. Both stores are shared by tabs, but browser events do not
  // expose every IndexedDB mutation. This small transport carries only cache
  // invalidation metadata, never audio, lyrics, tokens, or cover bytes.
  function createCrossTabCacheSync(config = {}) {
    const cfg = config && typeof config === 'object' ? config : {};
    const root = cfg.root && typeof cfg.root === 'object'
      ? cfg.root
      : (typeof globalThis === 'object' && globalThis ? globalThis : null);
    const channelName = String(cfg.channelName || 'nocturne-cache-sync-v1');
    const schemaVersion = Number.isFinite(Number(cfg.schemaVersion)) ? Number(cfg.schemaVersion) : 1;
    const maxAgeMs = Number.isFinite(Number(cfg.maxAgeMs)) && Number(cfg.maxAgeMs) > 0
      ? Number(cfg.maxAgeMs)
      : 10 * 60 * 1000;
    const configuredSource = cfg.sourceId != null ? String(cfg.sourceId) : '';
    const makeSourceId = () => {
      let random = '';
      try {
        if (root && root.crypto && typeof root.crypto.getRandomValues === 'function') {
          const bytes = new Uint32Array(2);
          root.crypto.getRandomValues(bytes);
          random = String(bytes[0]) + String(bytes[1]);
        }
      } catch (_) {}
      if (!random) random = String(Math.random()).slice(2);
      return 'tab-' + Date.now().toString(36) + '-' + random;
    };
    const sourceId = configuredSource || makeSourceId();
    const listeners = new Set();
    const BroadcastChannelCtor = cfg.BroadcastChannel !== undefined
      ? cfg.BroadcastChannel
      : (root && root.BroadcastChannel ? root.BroadcastChannel : null);
    const storage = cfg.storage !== undefined
      ? cfg.storage
      : (root && root.localStorage ? root.localStorage : null);
    const storageKey = channelName + ':event';
    let channel = null;
    let closed = false;
    let messageCount = 0;
    let ignoredCount = 0;

    const isValidMessage = (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const msg = raw.message && typeof raw.message === 'object' ? raw.message : raw;
      if (msg.sourceId && String(msg.sourceId) === sourceId) return null;
      if (String(msg.channelName || channelName) !== channelName) return null;
      if (Number(msg.schemaVersion || 0) !== schemaVersion) return null;
      const kind = String(msg.kind || '').trim();
      if (!kind) return null;
      const timestamp = Number(msg.timestamp) || 0;
      if (timestamp > 0 && Math.abs(Date.now() - timestamp) > maxAgeMs) return null;
      return {
        channelName,
        schemaVersion,
        sourceId: String(msg.sourceId || ''),
        kind,
        timestamp: timestamp || Date.now(),
        payload: msg.payload && typeof msg.payload === 'object' ? msg.payload : {}
      };
    };

    const dispatch = (event) => {
      if (closed) return;
      const normalized = isValidMessage(event && event.data !== undefined ? event.data : event);
      if (!normalized) {
        ignoredCount++;
        return;
      }
      messageCount++;
      listeners.forEach(listener => {
        try { listener(normalized); } catch (_) {}
      });
    };

    if (typeof BroadcastChannelCtor === 'function') {
      try {
        channel = new BroadcastChannelCtor(channelName);
        channel.onmessage = dispatch;
      } catch (_) {
        channel = null;
      }
    }

    const storageListener = event => {
      if (!event || event.key !== storageKey || !event.newValue) return;
      try { dispatch(JSON.parse(event.newValue)); } catch (_) { ignoredCount++; }
    };
    if (storage && typeof storage.addEventListener === 'function') {
      try { storage.addEventListener('storage', storageListener); } catch (_) {}
    } else if (root && typeof root.addEventListener === 'function') {
      try { root.addEventListener('storage', storageListener); } catch (_) {}
    }

    const publish = (kind, payload) => {
      if (closed) return false;
      const message = {
        channelName,
        schemaVersion,
        sourceId,
        kind: String(kind || '').trim(),
        timestamp: Date.now(),
        payload: payload && typeof payload === 'object' ? payload : {}
      };
      if (!message.kind) return false;
      let delivered = false;
      if (channel && typeof channel.postMessage === 'function') {
        try { channel.postMessage(message); delivered = true; } catch (_) {}
      }
      if (!delivered && storage && typeof storage.setItem === 'function') {
        try {
          storage.setItem(storageKey, JSON.stringify(message));
          delivered = true;
        } catch (_) {}
      }
      return delivered;
    };

    const subscribe = listener => {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    };

    const close = () => {
      if (closed) return;
      closed = true;
      listeners.clear();
      if (storage && typeof storage.removeEventListener === 'function') {
        try { storage.removeEventListener('storage', storageListener); } catch (_) {}
      } else if (root && typeof root.removeEventListener === 'function') {
        try { root.removeEventListener('storage', storageListener); } catch (_) {}
      }
      if (channel && typeof channel.close === 'function') {
        try { channel.close(); } catch (_) {}
      }
      channel = null;
    };

    return {
      channelName,
      sourceId,
      publish,
      subscribe,
      close,
      isSupported() {
        return Boolean(channel || (storage && typeof storage.setItem === 'function'));
      },
      getStats() {
        return { channelName, sourceId, isOpen: !closed, hasBroadcastChannel: Boolean(channel), messageCount, ignoredCount };
      }
    };
  }

  // ==========================================================================
  // UPG-06 — Custom Keymap Export/Import & MediaSession Seek Step Sync
  // ==========================================================================
  const SEEK_STEP_FINE_MIN = 1;
  const SEEK_STEP_FINE_MAX = 30;
  const SEEK_STEP_FINE_DEFAULT = 5;
  const SEEK_STEP_COARSE_MIN = 5;
  const SEEK_STEP_COARSE_MAX = 120;
  const SEEK_STEP_COARSE_DEFAULT = 10;

  const DEFAULT_CUSTOM_KEYMAP_BINDINGS = Object.freeze({
    togglePlayPause: 'Space',
    seekBackwardFine: 'ArrowLeft',
    seekForwardFine: 'ArrowRight',
    seekBackwardCoarse: 'j',
    seekForwardCoarse: 'k',
    toggleMute: 'm',
    toggleLyrics: 'l',
    focusSearch: 'f'
  });

  const CANONICAL_KEYMAP_ACTIONS = Object.freeze({
    toggleplaypause: 'togglePlayPause',
    playpause: 'togglePlayPause',
    play_pause: 'togglePlayPause',
    seekbackwardfine: 'seekBackwardFine',
    seekbackward: 'seekBackwardFine',
    seekleft: 'seekBackwardFine',
    arrowleftseek: 'seekBackwardFine',
    seekforwardfine: 'seekForwardFine',
    seekforward: 'seekForwardFine',
    seekright: 'seekForwardFine',
    arrowrightseek: 'seekForwardFine',
    seekbackwardcoarse: 'seekBackwardCoarse',
    seekbackcoarse: 'seekBackwardCoarse',
    seekbackwardlarge: 'seekBackwardCoarse',
    seekforwardcoarse: 'seekForwardCoarse',
    seekaheadcoarse: 'seekForwardCoarse',
    seekforwardlarge: 'seekForwardCoarse',
    togglemute: 'toggleMute',
    mute: 'toggleMute',
    togglelyrics: 'toggleLyrics',
    lyrics: 'toggleLyrics',
    focussearch: 'focusSearch',
    search: 'focusSearch',
    focussearchalt: 'focusSearchAlt',
    nexttrack: 'nextTrack',
    previoustrack: 'previousTrack',
    prevtrack: 'previousTrack',
    volumeup: 'volumeUp',
    volumedown: 'volumeDown',
    togglequeue: 'toggleQueue',
    toggleminiplayer: 'toggleMiniPlayer',
    cycleeqpreset: 'cycleEqPreset',
    togglecrossfade: 'toggleCrossfade'
  });

  const RESERVED_DANGEROUS_KEYS_LOWER = new Set([
    'tab', 'escape', 'esc', 'enter', 'return', 'backspace', 'delete', 'del', 'insert',
    'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12',
    'f13', 'f14', 'f15', 'f16', 'f17', 'f18', 'f19', 'f20', 'f21', 'f22', 'f23', 'f24',
    'shift', 'control', 'ctrl', 'alt', 'altgraph', 'meta', 'os', 'super', 'hyper', 'win',
    'cmd', 'command', 'capslock', 'numlock', 'scrolllock', 'contextmenu', 'printscreen',
    'pause', 'dead', 'unidentified', 'process', 'compose', 'kanamode', 'convert', 'nonconvert',
    'browserback', 'browserforward', 'browserrefresh', 'browserstop', 'browserhome',
    'browserfavorites', 'browsersearch', 'power', 'sleep', 'wakeup', 'fn', 'fnlock'
  ]);

  const ASCII_LOWER_CHARS = Object.freeze([
    'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm',
    'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z'
  ]);

  const CUSTOM_KEYMAP_WEAK_CACHE = typeof WeakMap === 'function' ? new WeakMap() : null;

  function clampSeekStepFine(val) {
    if (val === undefined || val === null || val === '' || typeof val === 'boolean') {
      return SEEK_STEP_FINE_DEFAULT;
    }
    const num = Number(val);
    if (!Number.isFinite(num)) return SEEK_STEP_FINE_DEFAULT;
    return Math.min(SEEK_STEP_FINE_MAX, Math.max(SEEK_STEP_FINE_MIN, num));
  }

  function clampSeekStepCoarse(val) {
    if (val === undefined || val === null || val === '' || typeof val === 'boolean') {
      return SEEK_STEP_COARSE_DEFAULT;
    }
    const num = Number(val);
    if (!Number.isFinite(num)) return SEEK_STEP_COARSE_DEFAULT;
    return Math.min(SEEK_STEP_COARSE_MAX, Math.max(SEEK_STEP_COARSE_MIN, num));
  }

  function normalizeCustomShortcutKeyToken(rawKey) {
    if (typeof rawKey !== 'string') {
      return { ok: false, reason: 'invalid_key', normalizedKey: null };
    }
    if (rawKey === ' ') {
      return { ok: true, reason: null, normalizedKey: 'Space' };
    }
    if (rawKey === '\t') {
      return { ok: false, reason: 'reserved_key', normalizedKey: 'Tab' };
    }
    if (rawKey === '\r' || rawKey === '\n') {
      return { ok: false, reason: 'reserved_key', normalizedKey: 'Enter' };
    }
    if (rawKey === '\x1b') {
      return { ok: false, reason: 'reserved_key', normalizedKey: 'Escape' };
    }

    const trimmed = rawKey.trim();
    if (!trimmed) {
      return { ok: false, reason: 'invalid_key', normalizedKey: null };
    }

    const lower = trimmed.toLowerCase();
    if (lower === 'space' || lower === 'spacebar') {
      return { ok: true, reason: null, normalizedKey: 'Space' };
    }
    if (lower === 'arrowleft' || lower === 'left') {
      return { ok: true, reason: null, normalizedKey: 'ArrowLeft' };
    }
    if (lower === 'arrowright' || lower === 'right') {
      return { ok: true, reason: null, normalizedKey: 'ArrowRight' };
    }
    if (lower === 'arrowup' || lower === 'up') {
      return { ok: true, reason: null, normalizedKey: 'ArrowUp' };
    }
    if (lower === 'arrowdown' || lower === 'down') {
      return { ok: true, reason: null, normalizedKey: 'ArrowDown' };
    }
    if (lower === 'home') {
      return { ok: true, reason: null, normalizedKey: 'Home' };
    }
    if (lower === 'end') {
      return { ok: true, reason: null, normalizedKey: 'End' };
    }
    if (lower === 'pageup') {
      return { ok: true, reason: null, normalizedKey: 'PageUp' };
    }
    if (lower === 'pagedown') {
      return { ok: true, reason: null, normalizedKey: 'PageDown' };
    }

    if (RESERVED_DANGEROUS_KEYS_LOWER.has(lower)) {
      const displayReserved = /^f\d+$/.test(lower)
        ? lower.toUpperCase()
        : trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      return { ok: false, reason: 'reserved_key', normalizedKey: displayReserved };
    }

    // Reject dangerous modifier chords (e.g. Ctrl+W, Ctrl+R, Alt+F4, Meta+Q, Shift+Tab)
    if (trimmed.length > 1 && trimmed.includes('+')) {
      const parts = lower.split('+').map(p => p.trim()).filter(Boolean);
      for (let i = 0; i < parts.length; i++) {
        if (RESERVED_DANGEROUS_KEYS_LOWER.has(parts[i])) {
          return { ok: false, reason: 'reserved_key', normalizedKey: trimmed };
        }
      }
      return { ok: false, reason: 'invalid_key', normalizedKey: trimmed };
    }

    // Single printable non-control character
    if (trimmed.length === 1) {
      const code = trimmed.charCodeAt(0);
      if (code <= 0x1f || code === 0x7f) {
        return { ok: false, reason: 'reserved_key', normalizedKey: trimmed };
      }
      if (code >= 65 && code <= 90) {
        return { ok: true, reason: null, normalizedKey: ASCII_LOWER_CHARS[code - 65] };
      }
      return { ok: true, reason: null, normalizedKey: trimmed };
    }

    return { ok: false, reason: 'invalid_key', normalizedKey: trimmed };
  }

  function buildKeymapFrozenDescriptors(bindings, keyToAction, fineStep, coarseStep) {
    const baseMap = Object.create(null);
    const shiftMap = Object.create(null);
    const keys = Object.keys(keyToAction);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const canonicalAction = keyToAction[key];
      if (canonicalAction === 'seekBackwardFine') {
        baseMap[key] = Object.freeze({ action: 'seek', key, deltaSeconds: -fineStep, preventDefault: true });
        shiftMap[key] = Object.freeze({ action: 'seek', key, deltaSeconds: -coarseStep, preventDefault: true });
      } else if (canonicalAction === 'seekForwardFine') {
        baseMap[key] = Object.freeze({ action: 'seek', key, deltaSeconds: fineStep, preventDefault: true });
        shiftMap[key] = Object.freeze({ action: 'seek', key, deltaSeconds: coarseStep, preventDefault: true });
      } else if (canonicalAction === 'seekBackwardCoarse') {
        const desc = Object.freeze({ action: 'seek', key, deltaSeconds: -coarseStep, preventDefault: true });
        baseMap[key] = desc;
        shiftMap[key] = desc;
      } else if (canonicalAction === 'seekForwardCoarse') {
        const desc = Object.freeze({ action: 'seek', key, deltaSeconds: coarseStep, preventDefault: true });
        baseMap[key] = desc;
        shiftMap[key] = desc;
      } else {
        const mappedAction = canonicalAction === 'focusSearchAlt' ? 'focusSearch' : canonicalAction;
        const desc = Object.freeze({ action: mappedAction, key, deltaSeconds: 0, preventDefault: true });
        baseMap[key] = desc;
        shiftMap[key] = desc;
      }
    }
    if (!keyToAction['/'] && bindings.focusSearch !== null && bindings.focusSearchAlt === undefined) {
      baseMap['/'] = SHORTCUT_SEARCH_SLASH;
      shiftMap['/'] = SHORTCUT_SEARCH_SLASH;
    }
    return { baseMap, shiftMap };
  }

  function normalizeCustomKeymapConfig(rawKeymap) {
    if (rawKeymap && typeof rawKeymap === 'object' && rawKeymap._isNormalizedCustomKeymap === true) {
      return rawKeymap;
    }

    const conflicts = [];
    const rejectedReservedKeys = [];
    const invalidEntries = [];
    const errors = [];

    let rawBindingsSource = null;
    let rawSeekSource = null;

    if (rawKeymap !== null && rawKeymap !== undefined) {
      if (typeof rawKeymap !== 'object' || Array.isArray(rawKeymap)) {
        errors.push('Custom keymap configuration must be a plain object.');
      } else {
        if (rawKeymap.seekSteps && typeof rawKeymap.seekSteps === 'object' && !Array.isArray(rawKeymap.seekSteps)) {
          rawSeekSource = rawKeymap.seekSteps;
        } else if (
          rawKeymap.seekStepFineSec !== undefined ||
          rawKeymap.seekStepCoarseSec !== undefined ||
          rawKeymap.arrowSeekSeconds !== undefined ||
          rawKeymap.jkSeekSeconds !== undefined
        ) {
          rawSeekSource = rawKeymap;
        }

        if (rawKeymap.bindings && typeof rawKeymap.bindings === 'object' && !Array.isArray(rawKeymap.bindings)) {
          rawBindingsSource = rawKeymap.bindings;
        } else if (rawKeymap.keymap && typeof rawKeymap.keymap === 'object' && !Array.isArray(rawKeymap.keymap)) {
          rawBindingsSource = rawKeymap.keymap;
        } else {
          rawBindingsSource = rawKeymap;
        }
      }
    }

    const fineRaw = rawSeekSource
      ? (rawSeekSource.seekStepFineSec !== undefined
        ? rawSeekSource.seekStepFineSec
        : (rawSeekSource.fine !== undefined ? rawSeekSource.fine : rawSeekSource.arrowSeekSeconds))
      : undefined;
    const coarseRaw = rawSeekSource
      ? (rawSeekSource.seekStepCoarseSec !== undefined
        ? rawSeekSource.seekStepCoarseSec
        : (rawSeekSource.coarse !== undefined ? rawSeekSource.coarse : rawSeekSource.jkSeekSeconds))
      : undefined;

    const seekStepFineSec = clampSeekStepFine(fineRaw);
    const seekStepCoarseSec = clampSeekStepCoarse(coarseRaw);

    const META_WRAPPER_KEYS = new Set([
      'schema', 'version', 'exportedAt', 'signedAt', 'integrity',
      'seekSteps', 'seekStepFineSec', 'seekStepCoarseSec', 'arrowSeekSeconds', 'jkSeekSeconds',
      'bindings', 'keymap', 'name', 'profileName', 'description'
    ]);

    const explicitAssignments = Object.create(null);
    const explicitKeyOwners = Object.create(null);
    const explicitUnboundActions = new Set();

    if (rawBindingsSource) {
      const entryKeys = Object.keys(rawBindingsSource);
      for (let i = 0; i < entryKeys.length; i++) {
        const rawAction = entryKeys[i];
        if (rawBindingsSource === rawKeymap && META_WRAPPER_KEYS.has(rawAction)) {
          continue;
        }
        const canonicalAction = CANONICAL_KEYMAP_ACTIONS[String(rawAction).toLowerCase().trim()];
        if (!canonicalAction) {
          invalidEntries.push({ action: rawAction, rawKey: rawBindingsSource[rawAction], reason: 'unknown_action' });
          errors.push(`Unknown player shortcut action "${rawAction}".`);
          continue;
        }

        const rawVal = rawBindingsSource[rawAction];
        if (rawVal === null || rawVal === false) {
          explicitUnboundActions.add(canonicalAction);
          explicitAssignments[canonicalAction] = null;
          continue;
        }

        const parsedKey = normalizeCustomShortcutKeyToken(rawVal);
        if (!parsedKey.ok) {
          if (parsedKey.reason === 'reserved_key') {
            rejectedReservedKeys.push({
              action: canonicalAction,
              rawKey: rawVal,
              normalizedKey: parsedKey.normalizedKey,
              reason: 'reserved_key'
            });
            errors.push(`Key "${parsedKey.normalizedKey || rawVal}" is a browser/OS reserved key and cannot be bound to "${canonicalAction}".`);
          } else {
            invalidEntries.push({
              action: canonicalAction,
              rawKey: rawVal,
              reason: 'invalid_key'
            });
            errors.push(`Invalid key "${String(rawVal)}" for action "${canonicalAction}".`);
          }
          continue;
        }

        const normKey = parsedKey.normalizedKey;
        const priorOwner = explicitKeyOwners[normKey];
        if (priorOwner && priorOwner !== canonicalAction) {
          conflicts.push({
            action: canonicalAction,
            conflictingWith: priorOwner,
            key: normKey,
            reason: 'duplicate_key'
          });
          errors.push(`Conflicting key "${normKey}": assigned to both "${priorOwner}" and "${canonicalAction}".`);
          continue;
        }

        explicitKeyOwners[normKey] = canonicalAction;
        explicitAssignments[canonicalAction] = normKey;
      }
    }

    const bindings = {};
    const defaultActions = Object.keys(DEFAULT_CUSTOM_KEYMAP_BINDINGS);
    for (let i = 0; i < defaultActions.length; i++) {
      const act = defaultActions[i];
      if (explicitUnboundActions.has(act)) {
        bindings[act] = null;
      } else if (explicitAssignments[act] !== undefined) {
        bindings[act] = explicitAssignments[act];
      } else {
        const defKey = DEFAULT_CUSTOM_KEYMAP_BINDINGS[act];
        // Vacate default key if an explicit custom override claimed it for another action
        bindings[act] = (explicitKeyOwners[defKey] && explicitKeyOwners[defKey] !== act) ? null : defKey;
      }
    }

    const customActionNames = Object.keys(explicitAssignments);
    for (let i = 0; i < customActionNames.length; i++) {
      const act = customActionNames[i];
      if (!(act in bindings)) {
        bindings[act] = explicitAssignments[act];
      }
    }

    const keyToAction = Object.create(null);
    const finalActions = Object.keys(bindings);
    for (let i = 0; i < finalActions.length; i++) {
      const act = finalActions[i];
      const key = bindings[act];
      if (typeof key === 'string' && key) {
        keyToAction[key] = act;
      }
    }

    let isDefault = seekStepFineSec === SEEK_STEP_FINE_DEFAULT && seekStepCoarseSec === SEEK_STEP_COARSE_DEFAULT;
    if (isDefault) {
      if (finalActions.length !== defaultActions.length) {
        isDefault = false;
      } else {
        for (let i = 0; i < defaultActions.length; i++) {
          const act = defaultActions[i];
          if (bindings[act] !== DEFAULT_CUSTOM_KEYMAP_BINDINGS[act]) {
            isDefault = false;
            break;
          }
        }
      }
    }

    const valid =
      errors.length === 0 &&
      conflicts.length === 0 &&
      rejectedReservedKeys.length === 0 &&
      invalidEntries.length === 0;

    const seekSteps = Object.freeze({
      seekStepFineSec,
      seekStepCoarseSec
    });
    const frozenBindings = Object.freeze(bindings);
    const descriptors = buildKeymapFrozenDescriptors(frozenBindings, keyToAction, seekStepFineSec, seekStepCoarseSec);

    const result = {
      valid,
      isValid: valid,
      isDefault,
      bindings: frozenBindings,
      keyToAction,
      seekSteps,
      seekStepFineSec,
      seekStepCoarseSec,
      conflicts,
      rejectedReservedKeys,
      invalidEntries,
      errors
    };

    Object.defineProperty(result, '_isNormalizedCustomKeymap', {
      value: true,
      enumerable: false
    });
    Object.defineProperty(result, '_descriptors', {
      value: descriptors,
      enumerable: false
    });

    return result;
  }

  function exportCustomKeymapBundle(keymap, seekStepOptions) {
    const opts = seekStepOptions && typeof seekStepOptions === 'object' && !Array.isArray(seekStepOptions)
      ? seekStepOptions
      : {};

    let rawInput = {};
    if (keymap && typeof keymap === 'object' && !Array.isArray(keymap)) {
      const baseBindings = keymap.bindings && typeof keymap.bindings === 'object'
        ? keymap.bindings
        : keymap;
      const mergedSeek = Object.assign(
        {},
        keymap.seekSteps && typeof keymap.seekSteps === 'object' ? keymap.seekSteps : {},
        opts.seekSteps && typeof opts.seekSteps === 'object' ? opts.seekSteps : opts
      );
      rawInput = {
        bindings: baseBindings,
        seekSteps: mergedSeek
      };
    } else if (keymap !== undefined && keymap !== null) {
      throw new TypeError('Custom keymap must be an object or null/undefined.');
    } else {
      rawInput = {
        bindings: DEFAULT_CUSTOM_KEYMAP_BINDINGS,
        seekSteps: opts.seekSteps && typeof opts.seekSteps === 'object' ? opts.seekSteps : opts
      };
    }

    const normalized = normalizeCustomKeymapConfig(rawInput);
    if (!normalized.valid && opts.allowSanitized !== true) {
      const err = new Error(normalized.errors[0] || 'Invalid custom keymap configuration');
      err.code = normalized.rejectedReservedKeys.length > 0
        ? 'RESERVED_KEY_REJECTED'
        : (normalized.conflicts.length > 0 ? 'KEYMAP_CONFLICT' : 'INVALID_KEYMAP');
      err.conflicts = normalized.conflicts;
      err.rejectedReservedKeys = normalized.rejectedReservedKeys;
      err.details = normalized;
      throw err;
    }

    const exportedAt = (typeof opts.exportedAt === 'string' && opts.exportedAt.trim())
      ? opts.exportedAt.trim()
      : new Date().toISOString();

    const unsignedBundle = {
      schema: 'nocturne.custom-keymap.v1',
      version: 1,
      exportedAt,
      bindings: Object.assign({}, normalized.bindings),
      seekSteps: {
        seekStepFineSec: normalized.seekStepFineSec,
        seekStepCoarseSec: normalized.seekStepCoarseSec
      }
    };

    return signConfigurationBundle(unsignedBundle, { signedAt: exportedAt });
  }

  function importCustomKeymapBundle(jsonOrObj) {
    const makeFailure = (reason, errorMsg, extra = {}) => ({
      valid: false,
      isValid: false,
      signed: Boolean(extra.signed),
      reason,
      config: null,
      bindings: null,
      seekSteps: extra.seekSteps || {
        seekStepFineSec: SEEK_STEP_FINE_DEFAULT,
        seekStepCoarseSec: SEEK_STEP_COARSE_DEFAULT
      },
      seekStepFineSec: extra.seekSteps ? extra.seekSteps.seekStepFineSec : SEEK_STEP_FINE_DEFAULT,
      seekStepCoarseSec: extra.seekSteps ? extra.seekSteps.seekStepCoarseSec : SEEK_STEP_COARSE_DEFAULT,
      conflicts: extra.conflicts || [],
      rejectedReservedKeys: extra.rejectedReservedKeys || [],
      errors: extra.errors || [errorMsg],
      error: errorMsg
    });

    if (jsonOrObj === null || jsonOrObj === undefined) {
      return makeFailure('corrupted_json', 'Empty custom keymap bundle input');
    }

    let parsed = null;
    if (typeof jsonOrObj === 'string') {
      const trimmed = jsonOrObj.trim();
      if (!trimmed) {
        return makeFailure('corrupted_json', 'Empty JSON string');
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        return makeFailure('corrupted_json', err && err.message ? err.message : 'Invalid JSON syntax');
      }
    } else if (jsonOrObj instanceof Uint8Array || ArrayBuffer.isView(jsonOrObj) || jsonOrObj instanceof ArrayBuffer) {
      try {
        const view = jsonOrObj instanceof Uint8Array
          ? jsonOrObj
          : (ArrayBuffer.isView(jsonOrObj)
            ? new Uint8Array(jsonOrObj.buffer, jsonOrObj.byteOffset || 0, jsonOrObj.byteLength || 0)
            : new Uint8Array(jsonOrObj));
        if (view.byteLength === 0) {
          return makeFailure('corrupted_json', 'Empty binary keymap bundle');
        }
        const text = typeof TextDecoder === 'function'
          ? new TextDecoder('utf-8', { fatal: true }).decode(view)
          : String.fromCharCode(...view);
        parsed = JSON.parse(text);
      } catch (err) {
        return makeFailure('corrupted_json', err && err.message ? err.message : 'Corrupted binary keymap bundle');
      }
    } else if (typeof jsonOrObj === 'object' && !Array.isArray(jsonOrObj)) {
      parsed = jsonOrObj;
    } else {
      return makeFailure('corrupted_json', 'Custom keymap bundle must be a JSON string or plain object');
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return makeFailure('corrupted_json', 'Decoded custom keymap bundle must be a plain object');
    }

    const hasIntegrity = Object.prototype.hasOwnProperty.call(parsed, 'integrity') && parsed.integrity !== undefined;
    if (hasIntegrity) {
      const verified = verifyConfigurationBundle(parsed);
      if (!verified.valid) {
        return makeFailure(verified.reason || 'checksum_mismatch', verified.error || 'Keymap bundle integrity verification failed', {
          signed: true
        });
      }
    }

    const normalized = normalizeCustomKeymapConfig(parsed);
    if (!normalized.valid) {
      const reason = normalized.rejectedReservedKeys.length > 0
        ? 'reserved_key'
        : (normalized.conflicts.length > 0 ? 'duplicate_key' : 'invalid_keybinding');
      return makeFailure(reason, normalized.errors[0] || 'Invalid custom keymap configuration', {
        signed: hasIntegrity,
        seekSteps: normalized.seekSteps,
        conflicts: normalized.conflicts,
        rejectedReservedKeys: normalized.rejectedReservedKeys,
        errors: normalized.errors
      });
    }

    return {
      valid: true,
      isValid: true,
      signed: hasIntegrity,
      reason: null,
      config: normalized,
      bindings: normalized.bindings,
      seekSteps: normalized.seekSteps,
      seekStepFineSec: normalized.seekStepFineSec,
      seekStepCoarseSec: normalized.seekStepCoarseSec,
      conflicts: [],
      rejectedReservedKeys: [],
      errors: [],
      error: null
    };
  }

  function getCachedNormalizedKeymap(rawKeymap) {
    if (!rawKeymap || typeof rawKeymap !== 'object') {
      return normalizeCustomKeymapConfig(null);
    }
    if (rawKeymap._isNormalizedCustomKeymap === true) {
      return rawKeymap;
    }
    if (CUSTOM_KEYMAP_WEAK_CACHE) {
      const cached = CUSTOM_KEYMAP_WEAK_CACHE.get(rawKeymap);
      if (cached) return cached;
      const computed = normalizeCustomKeymapConfig(rawKeymap);
      CUSTOM_KEYMAP_WEAK_CACHE.set(rawKeymap, computed);
      return computed;
    }
    return normalizeCustomKeymapConfig(rawKeymap);
  }

  // Keep the user shortcut descriptor and MediaSession seek preference in one
  // lazy, process-local snapshot. Opening the Listening Room can happen many
  // times during a session, so parsing the same localStorage JSON on every
  // open only adds work and can make low-power Android WebViews stutter.
  const CUSTOM_KEYMAP_STORAGE_KEY = 'nocturne-custom-keymap-v1';
  const MEDIA_SESSION_SEEK_STEPS_STORAGE_KEY = 'nocturne-media-session-seek-steps-v1';

  function readShortcutSeekSteps(rawValue) {
    if (rawValue === null || rawValue === undefined || rawValue === '') return null;
    let value = rawValue;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return null;
      try {
        value = JSON.parse(trimmed);
      } catch (_) {
        const numeric = Number(trimmed);
        return Number.isFinite(numeric) && numeric > 0
          ? { seekStepFineSec: clampSeekStepFine(numeric), seekStepCoarseSec: clampSeekStepCoarse(numeric) }
          : null;
      }
    }
    if (typeof value === 'number') {
      return Number.isFinite(value) && value > 0
        ? { seekStepFineSec: clampSeekStepFine(value), seekStepCoarseSec: clampSeekStepCoarse(value) }
        : null;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const source = value.seekSteps && typeof value.seekSteps === 'object' ? value.seekSteps : value;
    const fine = source.seekStepFineSec !== undefined
      ? source.seekStepFineSec
      : (source.fine !== undefined ? source.fine : source.arrowSeekSeconds);
    const coarse = source.seekStepCoarseSec !== undefined
      ? source.seekStepCoarseSec
      : (source.coarse !== undefined ? source.coarse : (source.seekStepSec !== undefined ? source.seekStepSec : source.jkSeekSeconds));
    if (fine === undefined && coarse === undefined) return null;
    return {
      seekStepFineSec: clampSeekStepFine(fine),
      seekStepCoarseSec: clampSeekStepCoarse(coarse)
    };
  }

  function createShortcutPreferenceCache(storage) {
    const store = storage && typeof storage.getItem === 'function' ? storage : null;
    let snapshot = null;
    let jsonParseCount = 0;

    const readStorage = key => {
      if (!store) return null;
      try { return store.getItem(key); } catch (_) { return null; }
    };

    const get = () => {
      if (snapshot) return snapshot;

      const rawKeymap = readStorage(CUSTOM_KEYMAP_STORAGE_KEY);
      const rawSeekSteps = readStorage(MEDIA_SESSION_SEEK_STEPS_STORAGE_KEY);
      let importedKeymap = null;
      if (rawKeymap) {
        let parsedKeymap = rawKeymap;
        try {
          parsedKeymap = JSON.parse(rawKeymap);
          jsonParseCount++;
        } catch (_) {
          parsedKeymap = null;
        }
        if (parsedKeymap !== null) {
          try {
            const imported = importCustomKeymapBundle(parsedKeymap);
            if (imported && imported.valid && imported.config) importedKeymap = imported.config;
          } catch (_) {}
        }
      }

      const customKeymap = importedKeymap || normalizeCustomKeymapConfig(null);
      let parsedSeekSteps = rawSeekSteps;
      if (rawSeekSteps && typeof rawSeekSteps === 'string') {
        try {
          parsedSeekSteps = JSON.parse(rawSeekSteps);
          jsonParseCount++;
        } catch (_) {
          parsedSeekSteps = rawSeekSteps;
        }
      }
      let seekSteps = readShortcutSeekSteps(parsedSeekSteps);
      const keymapSteps = customKeymap && customKeymap.seekSteps ? {
        seekStepFineSec: clampSeekStepFine(customKeymap.seekSteps.seekStepFineSec),
        seekStepCoarseSec: clampSeekStepCoarse(customKeymap.seekSteps.seekStepCoarseSec)
      } : null;
      const rawStepSource = parsedSeekSteps && typeof parsedSeekSteps === 'object'
        ? (parsedSeekSteps.seekSteps && typeof parsedSeekSteps.seekSteps === 'object' ? parsedSeekSteps.seekSteps : parsedSeekSteps)
        : null;
      const numericRawStep = (typeof parsedSeekSteps === 'number' || (typeof parsedSeekSteps === 'string' && Number.isFinite(Number(parsedSeekSteps))))
        ? true
        : false;
      const rawHasFine = numericRawStep || Boolean(rawStepSource && Object.prototype.hasOwnProperty.call(rawStepSource, 'seekStepFineSec'));
      const rawHasCoarse = numericRawStep || Boolean(rawStepSource && (
        Object.prototype.hasOwnProperty.call(rawStepSource, 'seekStepCoarseSec') ||
        Object.prototype.hasOwnProperty.call(rawStepSource, 'seekStepSec') ||
        Object.prototype.hasOwnProperty.call(rawStepSource, 'coarse') ||
        Object.prototype.hasOwnProperty.call(rawStepSource, 'jkSeekSeconds')
      ));
      if (seekSteps && keymapSteps) {
        seekSteps = {
          seekStepFineSec: rawHasFine ? seekSteps.seekStepFineSec : keymapSteps.seekStepFineSec,
          seekStepCoarseSec: rawHasCoarse ? seekSteps.seekStepCoarseSec : keymapSteps.seekStepCoarseSec
        };
      } else if (!seekSteps && keymapSteps) {
        seekSteps = keymapSteps;
      }
      if (!seekSteps) {
        seekSteps = {
          seekStepFineSec: SEEK_STEP_FINE_DEFAULT,
          seekStepCoarseSec: SEEK_STEP_COARSE_DEFAULT
        };
      }

      const normalizedSteps = Object.freeze({
        seekStepFineSec: clampSeekStepFine(seekSteps.seekStepFineSec),
        seekStepCoarseSec: clampSeekStepCoarse(seekSteps.seekStepCoarseSec)
      });
      snapshot = Object.freeze({
        customKeymap,
        seekSteps: normalizedSteps,
        mediaSessionSeekStepSec: normalizedSteps.seekStepCoarseSec,
        loadedFromStorage: Boolean(rawKeymap || rawSeekSteps)
      });
      return snapshot;
    };

    return Object.freeze({
      get,
      invalidate() { snapshot = null; },
      getStats() { return { cached: Boolean(snapshot), jsonParseCount }; }
    });
  }

  function normalizeKeyboardEventKeyFast(rawKey, rawCode) {
    if (rawCode === 'Space' || rawKey === ' ' || rawKey === 'Spacebar') {
      return 'Space';
    }
    if (
      rawKey === 'ArrowLeft' ||
      rawKey === 'ArrowRight' ||
      rawKey === 'ArrowUp' ||
      rawKey === 'ArrowDown' ||
      rawKey === 'Home' ||
      rawKey === 'End' ||
      rawKey === 'PageUp' ||
      rawKey === 'PageDown'
    ) {
      return rawKey;
    }
    if (rawKey.length === 1) {
      const code = rawKey.charCodeAt(0);
      if (code <= 0x1f || code === 0x7f) return null;
      if (code >= 65 && code <= 90) return ASCII_LOWER_CHARS[code - 65];
      return rawKey;
    }
    return null;
  }

  function resolveCustomPlayerKeyboardShortcut(eventLike, context, primaryTarget, activeElement) {
    const rawKey = typeof eventLike.key === 'string' ? eventLike.key : '';
    const rawCode = typeof eventLike.code === 'string' ? eventLike.code : '';
    const eventKey = normalizeKeyboardEventKeyFast(rawKey, rawCode);
    if (!eventKey) return null;

    if (eventKey === 'Space') {
      if (!(context && context.allowInteractiveSpace === true) && (isInteractiveButtonTarget(primaryTarget) || isInteractiveButtonTarget(activeElement))) {
        return null;
      }
    }

    const normMap = getCachedNormalizedKeymap(context.customKeymap);

    const seekOverride = context.seekSteps && typeof context.seekSteps === 'object' ? context.seekSteps : null;
    const hasExplicitStepOverride = Boolean(
      seekOverride ||
      context.arrowSeekSeconds !== undefined ||
      context.jkSeekSeconds !== undefined
    );

    if (!hasExplicitStepOverride) {
      if (context.kAction === 'togglePlayPause' && eventKey === 'k' && normMap.bindings.seekForwardCoarse === 'k') {
        return SHORTCUT_PLAY_PAUSE;
      }
      const table = eventLike.shiftKey ? normMap._descriptors.shiftMap : normMap._descriptors.baseMap;
      return table[eventKey] || null;
    }

    const fineCandidate = seekOverride
      ? (seekOverride.seekStepFineSec !== undefined
        ? seekOverride.seekStepFineSec
        : (seekOverride.fine !== undefined ? seekOverride.fine : seekOverride.arrowSeekSeconds))
      : context.arrowSeekSeconds;
    const coarseCandidate = seekOverride
      ? (seekOverride.seekStepCoarseSec !== undefined
        ? seekOverride.seekStepCoarseSec
        : (seekOverride.coarse !== undefined ? seekOverride.coarse : seekOverride.jkSeekSeconds))
      : context.jkSeekSeconds;

    const fineStep = fineCandidate !== undefined ? clampSeekStepFine(fineCandidate) : normMap.seekStepFineSec;
    const coarseStep = coarseCandidate !== undefined ? clampSeekStepCoarse(coarseCandidate) : normMap.seekStepCoarseSec;

    if (fineStep === normMap.seekStepFineSec && coarseStep === normMap.seekStepCoarseSec) {
      if (context.kAction === 'togglePlayPause' && eventKey === 'k' && normMap.bindings.seekForwardCoarse === 'k') {
        return SHORTCUT_PLAY_PAUSE;
      }
      const table = eventLike.shiftKey ? normMap._descriptors.shiftMap : normMap._descriptors.baseMap;
      return table[eventKey] || null;
    }

    const canonicalAction = normMap.keyToAction[eventKey] ||
      (eventKey === '/' && normMap.bindings.focusSearch !== null && normMap.bindings.focusSearchAlt === undefined
        ? 'focusSearch'
        : null);
    if (!canonicalAction) return null;

    if (canonicalAction === 'seekBackwardFine') {
      return { action: 'seek', key: eventKey, deltaSeconds: -(eventLike.shiftKey ? coarseStep : fineStep), preventDefault: true };
    }
    if (canonicalAction === 'seekForwardFine') {
      return { action: 'seek', key: eventKey, deltaSeconds: eventLike.shiftKey ? coarseStep : fineStep, preventDefault: true };
    }
    if (canonicalAction === 'seekBackwardCoarse') {
      return { action: 'seek', key: eventKey, deltaSeconds: -coarseStep, preventDefault: true };
    }
    if (canonicalAction === 'seekForwardCoarse') {
      if (context.kAction === 'togglePlayPause' && eventKey === 'k' && normMap.bindings.seekForwardCoarse === 'k') {
        return SHORTCUT_PLAY_PAUSE;
      }
      return { action: 'seek', key: eventKey, deltaSeconds: coarseStep, preventDefault: true };
    }

    const table = eventLike.shiftKey ? normMap._descriptors.shiftMap : normMap._descriptors.baseMap;
    return table[eventKey] || {
      action: canonicalAction === 'focusSearchAlt' ? 'focusSearch' : canonicalAction,
      key: eventKey,
      deltaSeconds: 0,
      preventDefault: true
    };
  }

  function computeMediaSessionSeekOffset(details, configuredSeekStepSec, currentTime, duration) {
    let direction = 1;
    if (typeof details === 'string') {
      const lower = details.toLowerCase();
      if (lower.includes('back') || lower === 'rewind') direction = -1;
    } else if (details && typeof details === 'object') {
      if (typeof details.action === 'string') {
        const lowerAct = details.action.toLowerCase();
        if (lowerAct.includes('back') || lowerAct === 'rewind') direction = -1;
      } else if (typeof details.direction === 'string') {
        const lowerDir = details.direction.toLowerCase();
        if (lowerDir.startsWith('back') || lowerDir === ' -1' || lowerDir === 'left') direction = -1;
      } else if (Number.isFinite(Number(details.seekOffset)) && Number(details.seekOffset) < 0) {
        direction = -1;
      } else if (Number.isFinite(Number(configuredSeekStepSec)) && Number(configuredSeekStepSec) < 0) {
        direction = -1;
      }
    } else if (Number.isFinite(Number(configuredSeekStepSec)) && Number(configuredSeekStepSec) < 0) {
      direction = -1;
    }

    const osRawOffset = (details && typeof details === 'object' && details.seekOffset !== undefined && details.seekOffset !== null && typeof details.seekOffset !== 'boolean')
      ? Number(details.seekOffset)
      : NaN;
    const usedOsSeekOffset = Number.isFinite(osRawOffset) && Math.abs(osRawOffset) > 0;

    let stepSec = SEEK_STEP_COARSE_DEFAULT;
    let source = 'default_seek_step';

    if (usedOsSeekOffset) {
      stepSec = Math.abs(osRawOffset);
      source = 'os_seek_offset';
    } else if (configuredSeekStepSec && typeof configuredSeekStepSec === 'object') {
      const candidate = configuredSeekStepSec.seekStepCoarseSec !== undefined
        ? configuredSeekStepSec.seekStepCoarseSec
        : (configuredSeekStepSec.seekStepSec !== undefined
          ? configuredSeekStepSec.seekStepSec
          : configuredSeekStepSec.seekStepFineSec);
      const num = Number(candidate);
      if (Number.isFinite(num) && Math.abs(num) > 0) {
        stepSec = Math.min(SEEK_STEP_COARSE_MAX, Math.max(SEEK_STEP_FINE_MIN, Math.abs(num)));
        source = 'configured_seek_step';
      }
    } else if (configuredSeekStepSec !== undefined && configuredSeekStepSec !== null && configuredSeekStepSec !== '' && typeof configuredSeekStepSec !== 'boolean') {
      const num = Number(configuredSeekStepSec);
      if (Number.isFinite(num) && Math.abs(num) > 0) {
        stepSec = Math.min(SEEK_STEP_COARSE_MAX, Math.max(SEEK_STEP_FINE_MIN, Math.abs(num)));
        source = 'configured_seek_step';
      }
    }

    const rawCurrent = Number(currentTime);
    const safeCurrent = Number.isFinite(rawCurrent) ? Math.max(0, rawCurrent) : 0;

    const rawDuration = (duration === undefined || duration === null || typeof duration === 'boolean')
      ? NaN
      : Number(duration);
    const hasFiniteDuration = Number.isFinite(rawDuration) && rawDuration >= 0;
    const upperBound = hasFiniteDuration ? rawDuration : Infinity;

    const clampedCurrent = Math.min(upperBound, safeCurrent);
    const signedOffsetSec = direction * stepSec;
    const unclampedTarget = clampedCurrent + signedOffsetSec;
    const targetTime = Math.min(upperBound, Math.max(0, unclampedTarget));
    const appliedDeltaSec = targetTime - clampedCurrent;

    return {
      action: direction < 0 ? 'seekbackward' : 'seekforward',
      direction,
      stepSec,
      seekOffset: stepSec,
      signedOffsetSec,
      appliedDeltaSec,
      currentTime: clampedCurrent,
      targetTime,
      duration: hasFiniteDuration ? rawDuration : null,
      usedOsSeekOffset,
      source,
      clamped: targetTime !== unclampedTarget,
      clampedAtZero: targetTime === 0 && unclampedTarget < 0,
      clampedAtDuration: hasFiniteDuration && targetTime === rawDuration && unclampedTarget > rawDuration
    };
  }

  // ==========================================================================
  // OPT-06 — Multi-Provider Cold-Start Session Expiry Vault & Zero-Waste Wakeup
  // ==========================================================================
  const MULTI_PROVIDER_VAULT_DEFAULT_KEY = 'nocturne-multi-provider-session-vault-v1';
  const MULTI_PROVIDER_SAFETY_MARGIN_MS = 5 * 60 * 1000; // 5 minutes
  const MULTI_PROVIDER_CLOCK_SKEW_TOLERANCE_MS = 60 * 1000; // 60 seconds
  const MULTI_PROVIDER_MAX_OAUTH_HORIZON_MS = 365 * 24 * 60 * 60 * 1000; // 1 year sanity ceiling

  const MULTI_PROVIDER_CANONICAL_IDS = Object.freeze([
    'google',
    'microsoft',
    'subsonic',
    'jellyfin',
    'blackcandy'
  ]);

  const MULTI_PROVIDER_ALIASES = Object.freeze({
    google: 'google',
    gdrive: 'google',
    google_drive: 'google',
    googledrive: 'google',
    microsoft: 'microsoft',
    onedrive: 'microsoft',
    entra: 'microsoft',
    msal: 'microsoft',
    microsoft_entra: 'microsoft',
    subsonic: 'subsonic',
    navidrome: 'subsonic',
    jellyfin: 'jellyfin',
    blackcandy: 'blackcandy',
    black_candy: 'blackcandy'
  });

  const OAUTH_SESSION_PROVIDERS = new Set(['google', 'microsoft']);
  const STATIC_SERVER_PROVIDERS = new Set(['subsonic', 'jellyfin', 'blackcandy']);
  const UNCONFIGURED_STATUSES = new Set(['unconfigured', 'disconnected', 'revoked', 'logged_out', 'cleared']);

  function normalizeSessionProviderId(rawProvider) {
    if (typeof rawProvider !== 'string') return null;
    const key = rawProvider.toLowerCase().trim();
    return MULTI_PROVIDER_ALIASES[key] || null;
  }

  function normalizeVaultEpochMs(rawValue, allowNull = false) {
    if (rawValue === null || rawValue === undefined || rawValue === '' || typeof rawValue === 'boolean') {
      return allowNull ? null : 0;
    }
    const num = Number(rawValue);
    if (!Number.isFinite(num) || num <= 0) {
      return allowNull ? null : 0;
    }
    // Auto-normalize Unix seconds (1e9 .. 1e11) to milliseconds
    if (num >= 1e9 && num < 1e11) {
      return Math.floor(num * 1000);
    }
    return Math.floor(num);
  }

  function sanitizeAccountHint(rawHint) {
    if (typeof rawHint !== 'string') return '';
    const trimmed = rawHint.trim();
    if (!trimmed) return '';
    // Never persist accidental long bearer tokens inside accountHint
    if (/^(?:Bearer\s+|ya29\.|eyJ[A-Za-z0-9_-]{20,})/i.test(trimmed)) {
      return '';
    }
    return trimmed.length > 128 ? trimmed.slice(0, 128) : trimmed;
  }

  function createStorageAdapter(storageLike) {
    const fallbackMap = new Map();
    if (!storageLike || typeof storageLike !== 'object') {
      return {
        get(key) {
          return fallbackMap.has(key) ? fallbackMap.get(key) : null;
        },
        set(key, val) {
          fallbackMap.set(key, String(val));
        },
        remove(key) {
          fallbackMap.delete(key);
        }
      };
    }

    if (typeof storageLike.getItem === 'function' && typeof storageLike.setItem === 'function') {
      return {
        get(key) {
          try {
            return storageLike.getItem(key);
          } catch (_) {
            return fallbackMap.has(key) ? fallbackMap.get(key) : null;
          }
        },
        set(key, val) {
          const str = String(val);
          fallbackMap.set(key, str);
          try {
            storageLike.setItem(key, str);
          } catch (_) {}
        },
        remove(key) {
          fallbackMap.delete(key);
          try {
            if (typeof storageLike.removeItem === 'function') {
              storageLike.removeItem(key);
            } else {
              storageLike.setItem(key, '');
            }
          } catch (_) {}
        }
      };
    }

    if (storageLike instanceof Map) {
      return {
        get(key) {
          return storageLike.has(key) ? storageLike.get(key) : null;
        },
        set(key, val) {
          storageLike.set(key, String(val));
        },
        remove(key) {
          storageLike.delete(key);
        }
      };
    }

    return {
      get(key) {
        return Object.prototype.hasOwnProperty.call(storageLike, key) ? storageLike[key] : null;
      },
      set(key, val) {
        storageLike[key] = String(val);
      },
      remove(key) {
        delete storageLike[key];
      }
    };
  }

  function sanitizePersistedProviderEntry(provider, rawEntry) {
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      return null;
    }
    const accessTokenPresent = Boolean(rawEntry.accessTokenPresent);
    const expiresAt = normalizeVaultEpochMs(rawEntry.expiresAt, true);
    const verifiedAt = normalizeVaultEpochMs(rawEntry.verifiedAt, false);
    const accountHint = sanitizeAccountHint(rawEntry.accountHint);
    const rawStatus = typeof rawEntry.lastStatus === 'string' && rawEntry.lastStatus.trim()
      ? rawEntry.lastStatus.toLowerCase().trim()
      : (accessTokenPresent ? 'connected' : 'unconfigured');

    const defaultRefreshCapable = OAUTH_SESSION_PROVIDERS.has(provider)
      ? !UNCONFIGURED_STATUSES.has(rawStatus) && (accessTokenPresent || Boolean(accountHint) || rawStatus === 'expired' || rawStatus === 'refresh_required')
      : false;
    const refreshCapable = typeof rawEntry.refreshCapable === 'boolean'
      ? rawEntry.refreshCapable
      : defaultRefreshCapable;

    return {
      accessTokenPresent,
      expiresAt,
      verifiedAt,
      accountHint,
      lastStatus: rawStatus,
      refreshCapable
    };
  }

  function createMultiProviderSessionVault(storageLike, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const storageKey = typeof opts.storageKey === 'string' && opts.storageKey.trim()
      ? opts.storageKey.trim()
      : MULTI_PROVIDER_VAULT_DEFAULT_KEY;

    const rawSafetyMargin = opts.safetyMarginMs !== undefined ? opts.safetyMarginMs : opts.leadTimeMs;
    const safetyMarginMs = Number.isFinite(Number(rawSafetyMargin)) && Number(rawSafetyMargin) >= 0
      ? Math.floor(Number(rawSafetyMargin))
      : MULTI_PROVIDER_SAFETY_MARGIN_MS;

    const clockSkewToleranceMs = Number.isFinite(Number(opts.clockSkewToleranceMs)) && Number(opts.clockSkewToleranceMs) >= 0
      ? Math.floor(Number(opts.clockSkewToleranceMs))
      : MULTI_PROVIDER_CLOCK_SKEW_TOLERANCE_MS;

    const explicitClockSkewBufferMs = Number.isFinite(Number(opts.clockSkewMs)) && Number(opts.clockSkewMs) > 0
      ? Math.floor(Number(opts.clockSkewMs))
      : 0;

    const maxOAuthHorizonMs = Number.isFinite(Number(opts.maxOAuthHorizonMs)) && Number(opts.maxOAuthHorizonMs) > 0
      ? Math.floor(Number(opts.maxOAuthHorizonMs))
      : MULTI_PROVIDER_MAX_OAUTH_HORIZON_MS;

    const nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : () => Date.now();
    const adapter = createStorageAdapter(storageLike);

    let storageReads = 0;
    let storageParses = 0;
    let storageWrites = 0;
    let corruptRecoveries = 0;
    let hydrated = false;
    let updatedAt = 0;
    let providersLedger = Object.create(null);

    function resetEmptyLedger() {
      updatedAt = 0;
      providersLedger = Object.create(null);
    }

    function hydrateOnce() {
      if (hydrated) return;
      hydrated = true;
      storageReads++;

      const raw = adapter.get(storageKey);
      if (raw === null || raw === undefined || raw === '') {
        resetEmptyLedger();
        return;
      }

      if (typeof raw !== 'string') {
        corruptRecoveries++;
        resetEmptyLedger();
        if (opts.repairCorruptedOnRead !== false) {
          adapter.remove(storageKey);
        }
        return;
      }

      storageParses++;
      let parsed = null;
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        corruptRecoveries++;
        resetEmptyLedger();
        if (opts.repairCorruptedOnRead !== false) {
          adapter.remove(storageKey);
        }
        return;
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        corruptRecoveries++;
        resetEmptyLedger();
        if (opts.repairCorruptedOnRead !== false) {
          adapter.remove(storageKey);
        }
        return;
      }

      const rawProviders = parsed.providers && typeof parsed.providers === 'object' && !Array.isArray(parsed.providers)
        ? parsed.providers
        : null;
      if (!rawProviders) {
        corruptRecoveries++;
        resetEmptyLedger();
        if (opts.repairCorruptedOnRead !== false) {
          adapter.remove(storageKey);
        }
        return;
      }

      updatedAt = normalizeVaultEpochMs(parsed.updatedAt, false);
      const nextLedger = Object.create(null);
      for (let i = 0; i < MULTI_PROVIDER_CANONICAL_IDS.length; i++) {
        const pid = MULTI_PROVIDER_CANONICAL_IDS[i];
        if (Object.prototype.hasOwnProperty.call(rawProviders, pid)) {
          const clean = sanitizePersistedProviderEntry(pid, rawProviders[pid]);
          if (clean) {
            nextLedger[pid] = clean;
          }
        }
      }
      providersLedger = nextLedger;
    }

    function persistLedger(nowOverride) {
      const ts1 = normalizeVaultEpochMs(nowOverride, true);
      const ts = ts1 != null ? ts1 : normalizeVaultEpochMs(nowFn(), false);
      updatedAt = ts;
      const serializedProviders = {};
      for (let i = 0; i < MULTI_PROVIDER_CANONICAL_IDS.length; i++) {
        const pid = MULTI_PROVIDER_CANONICAL_IDS[i];
        const entry = providersLedger[pid];
        if (entry) {
          serializedProviders[pid] = {
            accessTokenPresent: entry.accessTokenPresent,
            expiresAt: entry.expiresAt,
            verifiedAt: entry.verifiedAt,
            accountHint: entry.accountHint,
            lastStatus: entry.lastStatus,
            refreshCapable: entry.refreshCapable
          };
        }
      }
      const compactJson = JSON.stringify({
        v: 1,
        updatedAt: ts,
        providers: serializedProviders
      });
      storageWrites++;
      adapter.set(storageKey, compactJson);
    }

    function recordSession(provider, sessionPatch = {}, nowOverride) {
      hydrateOnce();
      const pid = normalizeSessionProviderId(provider);
      if (!pid) {
        throw new TypeError(`Unsupported session vault provider: "${String(provider)}"`);
      }
      const patch = sessionPatch && typeof sessionPatch === 'object' ? sessionPatch : {};
      const nm1 = normalizeVaultEpochMs(nowOverride, true);
      const nowMs = nm1 != null ? nm1 : normalizeVaultEpochMs(nowFn(), false);
      const prev = providersLedger[pid] || null;

      const accessTokenPresent = patch.accessTokenPresent !== undefined
        ? Boolean(patch.accessTokenPresent)
        : (patch.accessToken !== undefined ? Boolean(patch.accessToken) : (prev ? prev.accessTokenPresent : false));

      const verifiedAt = patch.verifiedAt !== undefined
        ? normalizeVaultEpochMs(patch.verifiedAt, false)
        : (accessTokenPresent ? nowMs : (prev ? prev.verifiedAt : nowMs));

      let expiresAt = prev ? prev.expiresAt : null;
      if (patch.expiresAt !== undefined) {
        expiresAt = normalizeVaultEpochMs(patch.expiresAt, true);
      } else if (patch.expiresInSec !== undefined && Number.isFinite(Number(patch.expiresInSec)) && Number(patch.expiresInSec) > 0) {
        expiresAt = verifiedAt + Math.floor(Number(patch.expiresInSec) * 1000);
      } else if (STATIC_SERVER_PROVIDERS.has(pid) && expiresAt === null) {
        expiresAt = null;
      }

      const accountHint = patch.accountHint !== undefined
        ? sanitizeAccountHint(patch.accountHint)
        : (prev ? prev.accountHint : '');

      const lastStatus = typeof patch.lastStatus === 'string' && patch.lastStatus.trim()
        ? patch.lastStatus.toLowerCase().trim()
        : (accessTokenPresent ? 'connected' : (prev ? prev.lastStatus : 'unconfigured'));

      const refreshCapable = typeof patch.refreshCapable === 'boolean'
        ? patch.refreshCapable
        : (OAUTH_SESSION_PROVIDERS.has(pid)
          ? (!UNCONFIGURED_STATUSES.has(lastStatus) && (accessTokenPresent || Boolean(accountHint) || (prev ? prev.refreshCapable : false)))
          : false);

      const entry = {
        accessTokenPresent,
        expiresAt,
        verifiedAt,
        accountHint,
        lastStatus,
        refreshCapable
      };

      providersLedger[pid] = entry;
      persistLedger(nowMs);
      return Object.assign({}, entry);
    }

    function clearProvider(provider, nowOverride) {
      hydrateOnce();
      const pid = normalizeSessionProviderId(provider);
      if (!pid) return false;
      const had = Boolean(providersLedger[pid]);
      delete providersLedger[pid];
      persistLedger(nowOverride);
      return had;
    }

    function clearAll() {
      hydrated = true;
      resetEmptyLedger();
      adapter.remove(storageKey);
    }

    function getProviderSession(provider) {
      hydrateOnce();
      const pid = normalizeSessionProviderId(provider);
      if (!pid || !providersLedger[pid]) return null;
      return Object.assign({}, providersLedger[pid]);
    }

    function evaluateColdStartDetail(provider, nowOverride) {
      hydrateOnce();
      const pid = normalizeSessionProviderId(provider);
      const rawNow = nowOverride !== undefined ? Number(nowOverride) : Number(nowFn());
      const nowMs = Number.isFinite(rawNow) && rawNow > 0 ? Math.floor(rawNow) : Date.now();

      if (!pid) {
        return {
          provider: null,
          action: 'skip_unconfigured',
          remainingMs: null,
          clockSkewDetected: false,
          entry: null
        };
      }

      const entry = providersLedger[pid] || null;
      if (!entry || UNCONFIGURED_STATUSES.has(entry.lastStatus)) {
        return {
          provider: pid,
          action: 'skip_unconfigured',
          remainingMs: null,
          clockSkewDetected: false,
          entry: entry ? Object.assign({}, entry) : null
        };
      }

      const effectiveMarginMs = safetyMarginMs + explicitClockSkewBufferMs;
      const backwardClockSkew = entry.verifiedAt > 0 && (nowMs + clockSkewToleranceMs < entry.verifiedAt);

      // Personal static-token servers: Subsonic, Jellyfin, BlackCandy
      if (STATIC_SERVER_PROVIDERS.has(pid)) {
        if (!entry.accessTokenPresent) {
          return {
            provider: pid,
            action: entry.refreshCapable ? 'silent_refresh' : 'skip_unconfigured',
            remainingMs: null,
            clockSkewDetected: backwardClockSkew,
            entry: Object.assign({}, entry)
          };
        }

        if (entry.expiresAt === null || entry.expiresAt === 0) {
          return {
            provider: pid,
            action: 'static_credentials_ready',
            remainingMs: Infinity,
            clockSkewDetected: backwardClockSkew,
            entry: Object.assign({}, entry)
          };
        }

        const remainingMs = entry.expiresAt - nowMs;
        if (!backwardClockSkew && remainingMs > effectiveMarginMs) {
          return {
            provider: pid,
            action: 'static_credentials_ready',
            remainingMs,
            clockSkewDetected: false,
            entry: Object.assign({}, entry)
          };
        }

        return {
          provider: pid,
          action: entry.refreshCapable ? 'silent_refresh' : (remainingMs > 0 && !backwardClockSkew ? 'static_credentials_ready' : 'skip_unconfigured'),
          remainingMs,
          clockSkewDetected: backwardClockSkew,
          entry: Object.assign({}, entry)
        };
      }

      // OAuth 2.0 providers: Google Drive & Microsoft Entra
      if (!entry.accessTokenPresent) {
        return {
          provider: pid,
          action: entry.refreshCapable ? 'silent_refresh' : 'skip_unconfigured',
          remainingMs: entry.expiresAt ? entry.expiresAt - nowMs : null,
          clockSkewDetected: backwardClockSkew,
          entry: Object.assign({}, entry)
        };
      }

      if (entry.expiresAt === null || entry.expiresAt <= 0) {
        return {
          provider: pid,
          action: entry.refreshCapable ? 'silent_refresh' : 'skip_unconfigured',
          remainingMs: 0,
          clockSkewDetected: backwardClockSkew,
          entry: Object.assign({}, entry)
        };
      }

      const remainingMs = entry.expiresAt - nowMs;
      const absurdFutureHorizon = remainingMs > maxOAuthHorizonMs;
      const clockSkewDetected = backwardClockSkew || absurdFutureHorizon;

      if (clockSkewDetected) {
        return {
          provider: pid,
          action: entry.refreshCapable ? 'silent_refresh' : 'skip_unconfigured',
          remainingMs,
          clockSkewDetected: true,
          entry: Object.assign({}, entry)
        };
      }

      if (remainingMs > effectiveMarginMs) {
        return {
          provider: pid,
          action: 'reuse_cached_token',
          remainingMs,
          clockSkewDetected: false,
          entry: Object.assign({}, entry)
        };
      }

      if (entry.refreshCapable) {
        return {
          provider: pid,
          action: 'silent_refresh',
          remainingMs,
          clockSkewDetected: false,
          entry: Object.assign({}, entry)
        };
      }

      return {
        provider: pid,
        action: 'skip_unconfigured',
        remainingMs,
        clockSkewDetected: false,
        entry: Object.assign({}, entry)
      };
    }

    function evaluateColdStartAction(provider, nowMs) {
      return evaluateColdStartDetail(provider, nowMs).action;
    }

    function evaluateAllColdStartActions(nowMs) {
      hydrateOnce();
      const summary = {};
      for (let i = 0; i < MULTI_PROVIDER_CANONICAL_IDS.length; i++) {
        const pid = MULTI_PROVIDER_CANONICAL_IDS[i];
        summary[pid] = evaluateColdStartDetail(pid, nowMs).action;
      }
      return summary;
    }

    function reloadFromStorage() {
      hydrated = false;
      hydrateOnce();
      return getSnapshot();
    }

    function getSnapshot() {
      hydrateOnce();
      const copy = {};
      for (let i = 0; i < MULTI_PROVIDER_CANONICAL_IDS.length; i++) {
        const pid = MULTI_PROVIDER_CANONICAL_IDS[i];
        if (providersLedger[pid]) {
          copy[pid] = Object.assign({}, providersLedger[pid]);
        }
      }
      return {
        version: 1,
        storageKey,
        updatedAt,
        providers: copy
      };
    }

    // Eager single-parse hydration on vault initialization
    hydrateOnce();

    return {
      storageKey,
      safetyMarginMs,
      clockSkewToleranceMs,
      recordSession,
      updateProvider: recordSession,
      setProviderSession: recordSession,
      clearProvider,
      removeProvider: clearProvider,
      clearAll,
      getProviderSession,
      getSnapshot,
      reloadFromStorage,
      evaluateColdStartAction,
      evaluateColdStartDetail,
      evaluateAllColdStartActions,
      getStats() {
        return {
          storageKey,
          safetyMarginMs,
          clockSkewToleranceMs,
          storageReads,
          storageParses,
          storageWrites,
          corruptRecoveries
        };
      }
    };
  }

  // ==========================================================================
  // UPG-14 — Session Vault diagnostics for cold-start visibility
  const SESSION_VAULT_PROVIDER_LABELS = Object.freeze({
    google: 'Google Drive',
    microsoft: 'Microsoft OneDrive / Entra',
    subsonic: 'Subsonic / Navidrome',
    jellyfin: 'Jellyfin',
    blackcandy: 'Black Candy'
  });

  const SESSION_VAULT_ACTION_LABELS = Object.freeze({
    reuse_cached_token: 'Dùng token đã lưu',
    silent_refresh: 'Tự làm mới khi khởi động',
    static_credentials_ready: 'Thông tin máy chủ sẵn sàng',
    skip_unconfigured: 'Chưa cấu hình'
  });

  function normalizeSessionVaultNowMs(nowMs) {
    const numeric = Number(nowMs);
    return Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : Date.now();
  }

  function formatSessionVaultExpiry(expiresAt, nowMs) {
    const normalized = normalizeVaultEpochMs(expiresAt, true);
    if (normalized === null || normalized === 0) return 'Không đặt hạn';
    const remainingMs = normalized - normalizeSessionVaultNowMs(nowMs);
    if (remainingMs <= 0) return 'Đã hết hạn';
    const totalMinutes = Math.max(1, Math.ceil(remainingMs / 60000));
    if (totalMinutes < 60) return `Còn ${totalMinutes} phút`;
    const totalHours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (totalHours < 24) return minutes ? `Còn ${totalHours} giờ ${minutes} phút` : `Còn ${totalHours} giờ`;
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    return hours ? `Còn ${days} ngày ${hours} giờ` : `Còn ${days} ngày`;
  }

  function formatSessionVaultColdStartAction(action) {
    const key = typeof action === 'string' ? action.trim() : '';
    return SESSION_VAULT_ACTION_LABELS[key] || 'Chưa rõ trạng thái';
  }

  function buildSessionVaultDiagnostics(vaultOrSnapshot, nowMs) {
    const now = normalizeSessionVaultNowMs(nowMs);
    const source = vaultOrSnapshot && typeof vaultOrSnapshot === 'object' ? vaultOrSnapshot : null;
    const snapshot = source && typeof source.getSnapshot === 'function'
      ? source.getSnapshot()
      : (source && source.providers && typeof source.providers === 'object' ? source : { providers: {} });
    const providers = snapshot && snapshot.providers && typeof snapshot.providers === 'object' ? snapshot.providers : {};
    const rows = [];
    for (let i = 0; i < MULTI_PROVIDER_CANONICAL_IDS.length; i++) {
      const provider = MULTI_PROVIDER_CANONICAL_IDS[i];
      const entry = providers[provider] && typeof providers[provider] === 'object' ? providers[provider] : null;
      const detail = source && typeof source.evaluateColdStartDetail === 'function'
        ? source.evaluateColdStartDetail(provider, now)
        : {
            provider,
            action: entry && entry.accessTokenPresent ? (STATIC_SERVER_PROVIDERS.has(provider) ? 'static_credentials_ready' : 'reuse_cached_token') : 'skip_unconfigured',
            remainingMs: entry && entry.expiresAt ? Number(entry.expiresAt) - now : null,
            clockSkewDetected: false,
            entry
          };
      const detailEntry = detail && detail.entry && typeof detail.entry === 'object' ? detail.entry : entry;
      const expiresAt = detailEntry && detailEntry.expiresAt != null ? normalizeVaultEpochMs(detailEntry.expiresAt, true) : null;
      const status = detailEntry && typeof detailEntry.lastStatus === 'string' && detailEntry.lastStatus.trim()
        ? detailEntry.lastStatus.trim()
        : 'unconfigured';
      rows.push({
        provider,
        displayName: SESSION_VAULT_PROVIDER_LABELS[provider] || provider,
        status,
        action: detail && detail.action ? detail.action : 'skip_unconfigured',
        actionLabel: formatSessionVaultColdStartAction(detail && detail.action),
        expiresAt,
        expiresLabel: formatSessionVaultExpiry(expiresAt, now),
        remainingMs: detail && detail.remainingMs != null ? detail.remainingMs : null,
        coldStart: true,
        accountHint: detailEntry && typeof detailEntry.accountHint === 'string' ? detailEntry.accountHint : '',
        accessTokenPresent: Boolean(detailEntry && detailEntry.accessTokenPresent),
        clockSkewDetected: Boolean(detail && detail.clockSkewDetected)
      });
    }
    return rows;
  }

  // ===========================================================================
  // OPT-14 — Cross-tab refresh lease for Session Vault silent refresh
  // ===========================================================================
  const SESSION_VAULT_REFRESH_LEASE_KEY = 'nocturne-multi-provider-session-refresh-lease-v1';
  const SESSION_VAULT_REFRESH_LEASE_MS = 15000;

  function createSessionVaultRefreshCoordinator(storageLike, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const adapter = createStorageAdapter(storageLike);
    const storageKey = typeof opts.storageKey === 'string' && opts.storageKey.trim()
      ? opts.storageKey.trim()
      : SESSION_VAULT_REFRESH_LEASE_KEY;
    const ownerId = typeof opts.ownerId === 'string' && opts.ownerId.trim()
      ? opts.ownerId.trim()
      : `tab-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
    const leaseMs = Number.isFinite(Number(opts.leaseMs)) && Number(opts.leaseMs) > 0
      ? Math.floor(Number(opts.leaseMs))
      : SESSION_VAULT_REFRESH_LEASE_MS;
    const nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : () => Date.now();
    let acquireCount = 0;
    let deniedCount = 0;
    let releaseCount = 0;

    function normalizeNow(nowOverride) {
      const raw = nowOverride !== undefined ? Number(nowOverride) : Number(nowFn());
      return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : Date.now();
    }

    function normalizeProvider(provider) {
      return normalizeSessionProviderId(provider);
    }

    function readLease() {
      const raw = adapter.get(storageKey);
      if (typeof raw !== 'string' || !raw) return null;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        const provider = normalizeProvider(parsed.provider);
        const expiresAt = normalizeVaultEpochMs(parsed.expiresAt, false);
        const acquiredAt = normalizeVaultEpochMs(parsed.acquiredAt, false);
        const owner = typeof parsed.ownerId === 'string' ? parsed.ownerId : '';
        if (!provider || !owner || !expiresAt) return null;
        return { provider, ownerId: owner, acquiredAt, expiresAt };
      } catch (_) {
        return null;
      }
    }

    function getLease(nowOverride) {
      const lease = readLease();
      if (!lease) return null;
      const now = normalizeNow(nowOverride);
      return lease.expiresAt > now ? Object.assign({}, lease) : null;
    }

    function tryAcquire(provider, nowOverride) {
      const pid = normalizeProvider(provider);
      if (!pid) return { acquired: false, provider: null, reason: 'unsupported_provider' };
      const now = normalizeNow(nowOverride);
      const current = getLease(now);
      if (current && current.ownerId !== ownerId) {
        deniedCount++;
        return { acquired: false, provider: pid, reason: 'held_by_other_tab', lease: current };
      }
      const next = { v: 1, provider: pid, ownerId, acquiredAt: now, expiresAt: now + leaseMs };
      adapter.set(storageKey, JSON.stringify(next));
      const confirmed = getLease(now);
      const acquired = Boolean(confirmed && confirmed.ownerId === ownerId && confirmed.provider === pid);
      if (acquired) acquireCount++;
      else deniedCount++;
      return { acquired, provider: pid, reason: acquired ? 'acquired' : 'lost_race', lease: confirmed };
    }

    function release(provider, nowOverride) {
      const pid = normalizeProvider(provider);
      const current = getLease(nowOverride);
      if (!pid || !current || current.provider !== pid || current.ownerId !== ownerId) return false;
      adapter.remove(storageKey);
      releaseCount++;
      return true;
    }

    function handleStorageEvent(event) {
      return Boolean(event && event.key === storageKey);
    }

    return {
      storageKey,
      ownerId,
      leaseMs,
      tryAcquire,
      acquire: tryAcquire,
      release,
      getLease,
      isHeldByOther(provider, nowOverride) {
        const lease = getLease(nowOverride);
        const pid = normalizeProvider(provider);
        return Boolean(lease && lease.provider === pid && lease.ownerId !== ownerId);
      },
      handleStorageEvent,
      getStats() {
        return { storageKey, ownerId, leaseMs, acquireCount, deniedCount, releaseCount };
      }
    };
  }

  // BUG-07 — SampleRate-Invariant RT60 Impulse Synthesis & Convolver Reconciler
  // ==========================================================================
  const IR_REFERENCE_SAMPLE_RATE = 48000;
  const DEFAULT_EARLY_REFLECTION_OFFSETS_MS = Object.freeze([
    Object.freeze({ offsetMs: 0.0, gainL: 0.42, gainR: 0.38 }),
    Object.freeze({ offsetMs: 7.3, gainL: -0.31, gainR: 0.27 }),
    Object.freeze({ offsetMs: 13.7, gainL: 0.26, gainR: -0.29 }),
    Object.freeze({ offsetMs: 21.4, gainL: 0.21, gainR: 0.18 }),
    Object.freeze({ offsetMs: 31.9, gainL: -0.16, gainR: 0.19 }),
    Object.freeze({ offsetMs: 44.6, gainL: 0.13, gainR: -0.14 })
  ]);

  function createMulberry32Prng(seedValue = 0x9e3779b9) {
    let state = (Number(seedValue) >>> 0) || 0x9e3779b9;
    return function nextFloatMinusOneToOne() {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
    };
  }

  function resolveImpulsePresetSpec(presetParams) {
    if (!presetParams) return null;
    if (typeof presetParams === 'string') {
      const profile = getRoomAcousticProfile(presetParams);
      if (!profile || profile.id === 'bypass' || !(profile.rt60 > 0)) {
        return null;
      }
      return {
        id: profile.id,
        name: profile.name || profile.id,
        rt60Sec: Math.max(0.05, Math.min(10.0, Number(profile.rt60) || 1.2)),
        preDelayMs: Math.max(0, Math.min(500, Number(profile.preDelayMs) || 0)),
        damping: Math.max(0, Math.min(1, Number(profile.damping != null ? profile.damping : 0.4))),
        durationSec: null,
        earlyReflections: null,
        tailGain: 0.085,
        earlyScale: 1.0
      };
    }

    if (typeof presetParams !== 'object' || Array.isArray(presetParams)) {
      return null;
    }
    if (presetParams.id === 'bypass' || presetParams.bypass === true) {
      return null;
    }

    const baseProfile = (typeof presetParams.profile === 'string' || typeof presetParams.id === 'string')
      ? ROOM_ACOUSTIC_PROFILES[presetParams.profile || presetParams.id] || null
      : null;

    const rawRt60 = presetParams.rt60Sec !== undefined
      ? presetParams.rt60Sec
      : (presetParams.rt60 !== undefined ? presetParams.rt60 : (baseProfile ? baseProfile.rt60 : 1.2));
    if (rawRt60 === 0 || Number(rawRt60) <= 0) {
      return null;
    }
    const rt60Sec = Math.max(0.05, Math.min(10.0, Number(rawRt60) || 1.2));

    const rawPreDelay = presetParams.preDelayMs !== undefined
      ? presetParams.preDelayMs
      : (baseProfile ? baseProfile.preDelayMs : 0);
    const preDelayMs = Math.max(0, Math.min(500, Number.isFinite(Number(rawPreDelay)) ? Number(rawPreDelay) : 0));

    const rawDuration = presetParams.durationSec !== undefined ? presetParams.durationSec : presetParams.duration;
    const durationSec = (rawDuration !== undefined && rawDuration !== null && Number.isFinite(Number(rawDuration)) && Number(rawDuration) > 0)
      ? Math.max(0.05, Math.min(12.0, Number(rawDuration)))
      : null;

    const rawDamping = presetParams.damping !== undefined
      ? presetParams.damping
      : (baseProfile ? baseProfile.damping : 0.4);
    const damping = Math.max(0, Math.min(1, Number.isFinite(Number(rawDamping)) ? Number(rawDamping) : 0.4));

    const customEarly = Array.isArray(presetParams.earlyReflections)
      ? presetParams.earlyReflections
      : (Array.isArray(presetParams.earlyTaps) ? presetParams.earlyTaps : null);

    const tailGain = Number.isFinite(Number(presetParams.tailGain)) && Number(presetParams.tailGain) >= 0
      ? Number(presetParams.tailGain)
      : 0.085;

    const earlyScale = Number.isFinite(Number(presetParams.earlyScale)) && Number(presetParams.earlyScale) >= 0
      ? Number(presetParams.earlyScale)
      : 1.0;

    return {
      id: String(presetParams.id || presetParams.profile || 'custom'),
      name: String(presetParams.name || (baseProfile && baseProfile.name) || 'Custom Acoustic Space'),
      rt60Sec,
      preDelayMs,
      damping,
      durationSec,
      earlyReflections: customEarly,
      tailGain,
      earlyScale
    };
  }

  function synthesizeSampleRateInvariantImpulseResponse(presetParams, sampleRate = 48000, prngSeed = 0x9e3779b9) {
    const spec = resolveImpulsePresetSpec(presetParams);
    if (!spec) return null;

    const sr = Math.max(8000, Math.min(768000, Math.round(Number(sampleRate) || 48000)));
    const rt60Sec = spec.rt60Sec;
    const preDelayMs = spec.preDelayMs;
    const preDelaySec = preDelayMs * 0.001;

    // Default physical duration aligned to 10ms (0.01s) grid so frames / sampleRate === durationSec
    // holds identically across 44.1kHz, 48kHz, 88.2kHz, 96kHz, 176.4kHz, 192kHz, 352.8kHz, and 384kHz!
    const targetDurationSec = spec.durationSec !== null
      ? spec.durationSec
      : Math.min(10.0, Math.ceil((preDelaySec + rt60Sec) * 100) / 100);

    const totalFrames = Math.max(1, Math.round(targetDurationSec * sr));
    const exactDurationSec = totalFrames / sr;
    const preDelayFrames = Math.min(totalFrames, Math.round(preDelayMs * 0.001 * sr));

    const left = new Float32Array(totalFrames);
    const right = new Float32Array(totalFrames);

    // Energy-normalized gain compensation so discrete convolution loudness is invariant across sample rates:
    // sum_{n} h_tail[n]^2 ~ (sr * int E(t)^2 dt) * (1 / sqrt(sr / 48000))^2 = 48000 * int E(t)^2 dt
    const gainCompensation = 1 / Math.sqrt(sr / IR_REFERENCE_SAMPLE_RATE);
    const diffuseScale = spec.tailGain * gainCompensation;
    const prng = createMulberry32Prng(prngSeed);
    const invSr = 1 / sr;
    const negThreeOverRt60 = -3 / rt60Sec;

    for (let i = preDelayFrames; i < totalFrames; i++) {
      const tSec = (i - preDelayFrames) * invSr;
      const rt60Envelope = Math.pow(10, negThreeOverRt60 * tSec);
      const envGain = rt60Envelope * diffuseScale;
      left[i] = prng() * envGain;
      right[i] = prng() * envGain;
    }

    // Synthesize deterministic stereo early reflections at exact millisecond tap positions:
    // frameIndex = Math.round(tapMs * 0.001 * sampleRate)
    const rawTaps = spec.earlyReflections !== null
      ? spec.earlyReflections
      : DEFAULT_EARLY_REFLECTION_OFFSETS_MS.map(def => {
          const tapMs = preDelayMs + def.offsetMs;
          const relSec = def.offsetMs * 0.001;
          const roomAtten = Math.pow(10, negThreeOverRt60 * relSec);
          return {
            tapMs,
            gainL: def.gainL * roomAtten * spec.earlyScale,
            gainR: def.gainR * roomAtten * spec.earlyScale
          };
        });

    const resolvedEarlyReflections = [];
    for (let t = 0; t < rawTaps.length; t++) {
      const item = rawTaps[t];
      let tapMs = 0;
      let gainL = 0.35;
      let gainR = 0.35;

      if (typeof item === 'number') {
        tapMs = item;
        const relSec = Math.max(0, tapMs - preDelayMs) * 0.001;
        const atten = Math.pow(10, negThreeOverRt60 * relSec) * spec.earlyScale;
        gainL = (t % 2 === 0 ? 0.36 : -0.28) * atten;
        gainR = (t % 2 === 0 ? 0.32 : 0.26) * atten;
      } else if (item && typeof item === 'object') {
        const candidateMs = item.tapMs !== undefined
          ? item.tapMs
          : (item.delayMs !== undefined ? item.delayMs : item.timeMs);
        tapMs = Number(candidateMs);
        const baseGain = Number.isFinite(Number(item.gain)) ? Number(item.gain) : 0.35;
        const rawGL = item.gainL != null ? item.gainL : item.leftGain;
        gainL = Number.isFinite(Number(rawGL))
          ? Number(rawGL)
          : baseGain;
        const rawGR = item.gainR != null ? item.gainR : item.rightGain;
        gainR = Number.isFinite(Number(rawGR))
          ? Number(rawGR)
          : baseGain;
      } else {
        continue;
      }

      if (!Number.isFinite(tapMs) || tapMs < 0) continue;
      const frameIndex = Math.round(tapMs * 0.001 * sr);
      if (frameIndex < 0 || frameIndex >= totalFrames) continue;

      left[frameIndex] += gainL;
      right[frameIndex] += gainR;
      resolvedEarlyReflections.push({
        tapMs,
        frameIndex,
        gainL,
        gainR
      });
    }

    // Safety ceiling only if custom caller gains exceed 1.0 full-scale
    let maxPeak = 0;
    let energyL = 0;
    let energyR = 0;
    for (let i = 0; i < totalFrames; i++) {
      const lv = left[i];
      const rv = right[i];
      const absL = Math.abs(lv);
      const absR = Math.abs(rv);
      if (absL > maxPeak) maxPeak = absL;
      if (absR > maxPeak) maxPeak = absR;
      energyL += lv * lv;
      energyR += rv * rv;
    }

    if (maxPeak > 0.999) {
      const clampScale = 0.999 / maxPeak;
      energyL = 0;
      energyR = 0;
      for (let i = 0; i < totalFrames; i++) {
        left[i] *= clampScale;
        right[i] *= clampScale;
        energyL += left[i] * left[i];
        energyR += right[i] * right[i];
      }
      maxPeak = 0.999;
    }

    return {
      profileId: spec.id,
      sampleRate: sr,
      channels: 2,
      length: totalFrames,
      frames: totalFrames,
      duration: exactDurationSec,
      durationSec: exactDurationSec,
      rt60Sec,
      preDelayMs,
      preDelayFrames,
      gainCompensation,
      prngSeed: (Number(prngSeed) >>> 0) || 0x9e3779b9,
      earlyReflections: resolvedEarlyReflections,
      energyL,
      energyR,
      totalEnergy: energyL + energyR,
      maxPeak,
      left,
      right
    };
  }

  function buildImpulsePresetSignature(spec, prngSeed) {
    if (!spec) return 'bypass';
    const tapsKey = Array.isArray(spec.earlyReflections)
      ? JSON.stringify(spec.earlyReflections)
      : 'default_taps';
    return `${spec.id}|rt60:${spec.rt60Sec}|pd:${spec.preDelayMs}|dur:${spec.durationSec != null ? spec.durationSec : 'auto'}|tg:${spec.tailGain}|es:${spec.earlyScale}|seed:${(Number(prngSeed) >>> 0) || 0x9e3779b9}|${tapsKey}`;
  }

  function reconcileConvolverImpulseForSampleRate(convolverState, activeContext, presetParams) {
    if (!convolverState || typeof convolverState !== 'object' || !activeContext || typeof activeContext !== 'object') {
      return {
        valid: false,
        bypassed: false,
        regenerated: false,
        recreatedNode: false,
        reason: 'missing_context_or_convolver',
        targetSampleRate: null,
        bufferSampleRate: null
      };
    }

    const targetSampleRate = Math.max(8000, Math.min(768000, Math.round(Number(activeContext.sampleRate) || 48000)));
    const isWrapperState = Object.prototype.hasOwnProperty.call(convolverState, 'convolver') ||
      Object.prototype.hasOwnProperty.call(convolverState, 'dryGain') ||
      Object.prototype.hasOwnProperty.call(convolverState, 'wetGain');

    let convolverNode = isWrapperState ? convolverState.convolver : convolverState;
    let recreatedNode = false;

    // Detect cross-AudioContext ConvolverNode mismatch and recreate cleanly when wrapper state allows
    if (convolverNode && convolverNode.context && convolverNode.context !== activeContext) {
      if (isWrapperState && typeof activeContext.createConvolver === 'function') {
        try {
          if (typeof convolverNode.disconnect === 'function') convolverNode.disconnect();
        } catch (_) {}
        const freshConvolver = activeContext.createConvolver();
        freshConvolver.normalize = false;
        if (convolverState.input && typeof convolverState.input.connect === 'function') {
          try { convolverState.input.connect(freshConvolver); } catch (_) {}
        }
        if (convolverState.wetGain && typeof freshConvolver.connect === 'function') {
          try { freshConvolver.connect(convolverState.wetGain); } catch (_) {}
        }
        convolverState.convolver = freshConvolver;
        convolverNode = freshConvolver;
        recreatedNode = true;
      } else {
        return {
          valid: false,
          bypassed: false,
          regenerated: false,
          recreatedNode: false,
          reason: 'convolver_context_mismatch',
          targetSampleRate,
          bufferSampleRate: convolverNode.buffer ? convolverNode.buffer.sampleRate : null
        };
      }
    }

    if (!convolverNode) {
      return {
        valid: false,
        bypassed: false,
        regenerated: false,
        recreatedNode,
        reason: 'missing_convolver_node',
        targetSampleRate,
        bufferSampleRate: null
      };
    }

    const effectivePreset = presetParams !== undefined
      ? presetParams
      : (isWrapperState && convolverState.activeProfile ? convolverState.activeProfile : 'bypass');
    const prngSeed = (isWrapperState && convolverState.prngSeed !== undefined)
      ? convolverState.prngSeed
      : (effectivePreset && typeof effectivePreset === 'object' && effectivePreset.prngSeed !== undefined
        ? effectivePreset.prngSeed
        : 0x9e3779b9);

    const spec = resolveImpulsePresetSpec(effectivePreset);
    if (!spec) {
      convolverNode.buffer = null;
      if (isWrapperState) {
        convolverState.activeProfile = 'bypass';
        convolverState.bufferSampleRate = null;
        convolverState._impulseSignature = 'bypass';
        convolverState.lastImpulseMeta = null;
      }
      return {
        valid: true,
        bypassed: true,
        regenerated: false,
        recreatedNode,
        reason: null,
        targetSampleRate,
        bufferSampleRate: null,
        lastImpulseMeta: null
      };
    }

    const signature = buildImpulsePresetSignature(spec, prngSeed);
    const existingBuffer = convolverNode.buffer || null;
    const previousSampleRate = existingBuffer && Number.isFinite(Number(existingBuffer.sampleRate))
      ? Number(existingBuffer.sampleRate)
      : (isWrapperState ? convolverState.bufferSampleRate || null : null);

    const prevSig = isWrapperState ? convolverState._impulseSignature : convolverNode._impulseSignature;
    if (
      !recreatedNode &&
      existingBuffer &&
      Number(existingBuffer.sampleRate) === targetSampleRate &&
      prevSig === signature
    ) {
      return {
        valid: true,
        bypassed: false,
        regenerated: false,
        recreatedNode: false,
        reason: null,
        previousSampleRate,
        targetSampleRate,
        bufferSampleRate: targetSampleRate,
        length: existingBuffer.length,
        durationSec: existingBuffer.length / targetSampleRate,
        rt60Sec: spec.rt60Sec,
        audioBuffer: existingBuffer,
        lastImpulseMeta: isWrapperState ? (convolverState.lastImpulseMeta || null) : null
      };
    }

    const irData = synthesizeSampleRateInvariantImpulseResponse(effectivePreset, targetSampleRate, prngSeed);
    if (!irData) {
      convolverNode.buffer = null;
      if (isWrapperState) convolverState.lastImpulseMeta = null;
      return {
        valid: true,
        bypassed: true,
        regenerated: false,
        recreatedNode,
        reason: null,
        targetSampleRate,
        bufferSampleRate: null,
        lastImpulseMeta: null
      };
    }

    const earlyReflectionDelayMs = Array.isArray(irData.earlyReflections) && irData.earlyReflections.length
      ? irData.earlyReflections.reduce((min, reflection) => {
        const tapMs = Number(reflection && reflection.tapMs);
        return Number.isFinite(tapMs) ? Math.min(min, tapMs) : min;
      }, Infinity)
      : null;

    let audioBuffer = null;
    if (typeof activeContext.createBuffer === 'function') {
      audioBuffer = activeContext.createBuffer(2, irData.length, targetSampleRate);
      if (typeof audioBuffer.copyToChannel === 'function') {
        audioBuffer.copyToChannel(irData.left, 0);
        audioBuffer.copyToChannel(irData.right, 1);
      } else if (typeof audioBuffer.getChannelData === 'function') {
        audioBuffer.getChannelData(0).set(irData.left);
        audioBuffer.getChannelData(1).set(irData.right);
      }
    } else {
      audioBuffer = {
        numberOfChannels: 2,
        length: irData.length,
        sampleRate: targetSampleRate,
        duration: irData.durationSec,
        _channels: [irData.left, irData.right],
        getChannelData(ch) {
          return this._channels[ch];
        }
      };
    }

    // BUG-15: replacing the buffer on a live ConvolverNode can create a hard
    // discontinuity in the wet path.  Keep the old convolver alive briefly and
    // crossfade its wet gain into a parallel node when the wrapper has enough
    // graph information to do so.  The fallback preserves the old behavior for
    // bare nodes and minimal test/native contexts without GainNode factories.
    let crossfaded = false;
    const crossfadeMs = 120;
    if (
      isWrapperState && !recreatedNode && existingBuffer &&
      typeof activeContext.createConvolver === 'function' &&
      typeof activeContext.createGain === 'function' &&
      convolverState.input && convolverState.output && convolverState.wetGain
    ) {
      let nextConvolver = null;
      let nextWetGain = null;
      try {
        nextConvolver = activeContext.createConvolver();
        nextWetGain = activeContext.createGain();
        nextConvolver.normalize = false;
        nextConvolver.buffer = audioBuffer;
        convolverState.input.connect(nextConvolver);
        nextConvolver.connect(nextWetGain);
        nextWetGain.connect(convolverState.output);

        const now = Number.isFinite(Number(activeContext.currentTime))
          ? Number(activeContext.currentTime)
          : 0;
        const wetTarget = calculateAcousticWetDry(spec.id, convolverState.wet).wetGain;
        const oldWetParam = convolverState.wetGain.gain;
        const newWetParam = nextWetGain.gain;
        if (newWetParam && typeof newWetParam.setValueAtTime === 'function') {
          newWetParam.setValueAtTime(0, now);
        } else if (newWetParam) {
          newWetParam.value = 0;
        }
        if (newWetParam && typeof newWetParam.setTargetAtTime === 'function') {
          newWetParam.setTargetAtTime(wetTarget, now, 0.015);
        } else if (newWetParam && typeof newWetParam.setValueAtTime === 'function') {
          newWetParam.setValueAtTime(wetTarget, now);
        } else if (newWetParam) {
          newWetParam.value = wetTarget;
        }
        if (oldWetParam && typeof oldWetParam.setTargetAtTime === 'function') {
          oldWetParam.setTargetAtTime(0, now, 0.015);
        } else if (oldWetParam && typeof oldWetParam.setValueAtTime === 'function') {
          oldWetParam.setValueAtTime(0, now);
        } else if (oldWetParam) {
          oldWetParam.value = 0;
        }

        const oldConvolver = convolverNode;
        const oldWetGain = convolverState.wetGain;
        const cleanup = () => {
          try { if (oldConvolver && typeof oldConvolver.disconnect === 'function') oldConvolver.disconnect(); } catch (_) {}
          try { if (oldWetGain && typeof oldWetGain.disconnect === 'function') oldWetGain.disconnect(); } catch (_) {}
        };
        if (typeof setTimeout === 'function') {
          const timer = setTimeout(cleanup, crossfadeMs);
          if (timer && typeof timer.unref === 'function') timer.unref();
        }
        convolverState.convolver = nextConvolver;
        convolverState.wetGain = nextWetGain;
        crossfaded = true;
      } catch (_) {
        try { if (nextConvolver && typeof nextConvolver.disconnect === 'function') nextConvolver.disconnect(); } catch (_) {}
        try { if (nextWetGain && typeof nextWetGain.disconnect === 'function') nextWetGain.disconnect(); } catch (_) {}
      }
    }
    if (!crossfaded) {
      convolverNode.normalize = false;
      convolverNode.buffer = audioBuffer;
    }

    if (isWrapperState) {
      convolverState.activeProfile = spec.id;
      convolverState.bufferSampleRate = targetSampleRate;
      convolverState._impulseSignature = signature;
      convolverState.lastImpulseMeta = {
        profileId: spec.id,
        sampleRate: targetSampleRate,
        length: irData.length,
        frames: irData.frames || irData.length,
        durationSec: irData.durationSec,
        rt60Sec: irData.rt60Sec,
        earlyReflectionDelayMs: Number.isFinite(earlyReflectionDelayMs) ? earlyReflectionDelayMs : null,
        gainCompensation: Number.isFinite(Number(irData.gainCompensation)) ? Number(irData.gainCompensation) : null
      };
    } else {
      convolverNode._impulseSignature = signature;
    }

    return {
      valid: true,
      bypassed: false,
      regenerated: true,
      recreatedNode,
      reason: null,
      previousSampleRate,
      targetSampleRate,
      bufferSampleRate: targetSampleRate,
      length: irData.length,
      durationSec: irData.durationSec,
      rt60Sec: irData.rt60Sec,
      crossfaded,
      crossfadeMs: crossfaded ? crossfadeMs : 0,
      lastImpulseMeta: isWrapperState ? convolverState.lastImpulseMeta : null,
      audioBuffer,
      irData
    };
  }

  // ==========================================================================
  // UPG-07 — SampleRate-Aware RBJ Cookbook Biquad & Cascade Magnitude/Phase EQ
  // ==========================================================================
  const EQ_CASCADE_SCRATCH_MAX_BANDS = 128;
  const EQ_SCRATCH_B0 = new Float64Array(EQ_CASCADE_SCRATCH_MAX_BANDS);
  const EQ_SCRATCH_B1 = new Float64Array(EQ_CASCADE_SCRATCH_MAX_BANDS);
  const EQ_SCRATCH_B2 = new Float64Array(EQ_CASCADE_SCRATCH_MAX_BANDS);
  const EQ_SCRATCH_A1 = new Float64Array(EQ_CASCADE_SCRATCH_MAX_BANDS);
  const EQ_SCRATCH_A2 = new Float64Array(EQ_CASCADE_SCRATCH_MAX_BANDS);
  const EQ_FREQUENCY_GRID_CACHE_MAX_ENTRIES = 8;
  const EQ_FREQUENCY_GRID_CACHE = new Map();

  function getParametricEqFrequencyGrid(sampleRate, pointCount, minFreqHz, maxFreqHz) {
    const key = `${sampleRate}|${pointCount}|${minFreqHz}|${maxFreqHz}`;
    const cached = EQ_FREQUENCY_GRID_CACHE.get(key);
    if (cached) {
      // LRU refresh keeps the hot sample-rate/grid combinations resident.
      EQ_FREQUENCY_GRID_CACHE.delete(key);
      EQ_FREQUENCY_GRID_CACHE.set(key, cached);
      return { grid: cached, cacheHit: true };
    }

    const frequenciesHz = new Float64Array(pointCount);
    const cosW = new Float64Array(pointCount);
    const sinW = new Float64Array(pointCount);
    const cos2W = new Float64Array(pointCount);
    const sin2W = new Float64Array(pointCount);
    const logRatio = Math.log(maxFreqHz / minFreqHz);
    const invSpan = pointCount > 1 ? 1 / (pointCount - 1) : 0;
    const twoPiOverFs = (2 * Math.PI) / sampleRate;

    for (let i = 0; i < pointCount; i++) {
      const frequency = pointCount > 1
        ? minFreqHz * Math.exp(logRatio * (i * invSpan))
        : minFreqHz;
      frequenciesHz[i] = frequency;
      const w = frequency * twoPiOverFs;
      const c1 = Math.cos(w);
      const s1 = Math.sin(w);
      cosW[i] = c1;
      sinW[i] = s1;
      cos2W[i] = 2 * c1 * c1 - 1;
      sin2W[i] = 2 * s1 * c1;
    }
    frequenciesHz[0] = minFreqHz;
    if (pointCount > 1) frequenciesHz[pointCount - 1] = maxFreqHz;

    const grid = { frequenciesHz, cosW, sinW, cos2W, sin2W };
    EQ_FREQUENCY_GRID_CACHE.set(key, grid);
    while (EQ_FREQUENCY_GRID_CACHE.size > EQ_FREQUENCY_GRID_CACHE_MAX_ENTRIES) {
      const oldestKey = EQ_FREQUENCY_GRID_CACHE.keys().next().value;
      EQ_FREQUENCY_GRID_CACHE.delete(oldestKey);
    }
    return { grid, cacheHit: false };
  }

  function normalizeCookbookSampleRate(sampleRate) {
    const parsed = Number(sampleRate);
    if (!Number.isFinite(parsed) || parsed <= 0) return 48000;
    return Math.max(8000, Math.min(768000, parsed));
  }

  function computeBiquadCoefficientsCookbook(filterSpec, sampleRate = 48000) {
    const Fs = normalizeCookbookSampleRate(sampleRate);
    const nyquistHz = Fs * 0.5;
    const maxSafeFreqHz = Fs * 0.495;
    const minSafeFreqHz = Math.min(1, maxSafeFreqHz);

    const spec = filterSpec && typeof filterSpec === 'object' ? filterSpec : {};
    const rawType = typeof spec.type === 'string' ? spec.type.trim().toLowerCase() : 'peaking';
    const type = VALID_BIQUAD_TYPES.has(rawType) ? rawType : 'peaking';

    const rawFreqInput = spec.frequency !== undefined
      ? spec.frequency
      : (spec.freqHz !== undefined ? spec.freqHz : spec.f0);
    const parsedFreq = Number(rawFreqInput);
    const baseFreq = Number.isFinite(parsedFreq)
      ? parsedFreq
      : Math.min(1000, maxSafeFreqHz);
    const f0 = Math.max(minSafeFreqHz, Math.min(maxSafeFreqHz, baseFreq));
    const clampedToNyquist = Number.isFinite(parsedFreq) && parsedFreq > maxSafeFreqHz;

    const rawGainInput = spec.gain !== undefined ? spec.gain : spec.gainDb;
    const parsedGain = Number(rawGainInput);
    const gain = Number.isFinite(parsedGain) ? Math.max(-40, Math.min(40, parsedGain)) : 0;

    const defaultQ = (type === 'lowshelf' || type === 'highshelf' || type === 'lowpass' || type === 'highpass')
      ? Math.SQRT1_2
      : 1.0;
    const rawQInput = spec.q !== undefined ? spec.q : spec.Q;
    const parsedQ = Number(rawQInput);
    const Q = Number.isFinite(parsedQ) && parsedQ > 0
      ? Math.max(0.025, Math.min(40, parsedQ))
      : defaultQ;

    if (spec.bypass === true || spec.enabled === false) {
      return {
        type,
        frequency: f0,
        gain,
        q: Q,
        sampleRate: Fs,
        nyquistHz,
        maxSafeFreqHz,
        clampedToNyquist,
        bypassed: true,
        b0: 1,
        b1: 0,
        b2: 0,
        a0: 1,
        a1: 0,
        a2: 0,
        rawA0: 1,
        polesStable: true
      };
    }

    const w0 = (2 * Math.PI * f0) / Fs;
    const cosw0 = Math.cos(w0);
    const sinw0 = Math.sin(w0);
    const alpha = sinw0 / (2 * Q);
    const A = Math.pow(10, gain / 40);

    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;

    switch (type) {
      case 'lowpass': {
        const oneMinusCos = 1 - cosw0;
        b0 = oneMinusCos * 0.5;
        b1 = oneMinusCos;
        b2 = oneMinusCos * 0.5;
        a0 = 1 + alpha;
        a1 = -2 * cosw0;
        a2 = 1 - alpha;
        break;
      }
      case 'highpass': {
        const onePlusCos = 1 + cosw0;
        b0 = onePlusCos * 0.5;
        b1 = -onePlusCos;
        b2 = onePlusCos * 0.5;
        a0 = 1 + alpha;
        a1 = -2 * cosw0;
        a2 = 1 - alpha;
        break;
      }
      case 'bandpass': {
        // RBJ constant 0 dB peak gain bandpass: H(s) = (s/Q) / (s^2 + s/Q + 1)
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
        a0 = 1 + alpha;
        a1 = -2 * cosw0;
        a2 = 1 - alpha;
        break;
      }
      case 'notch': {
        b0 = 1;
        b1 = -2 * cosw0;
        b2 = 1;
        a0 = 1 + alpha;
        a1 = -2 * cosw0;
        a2 = 1 - alpha;
        break;
      }
      case 'allpass': {
        b0 = 1 - alpha;
        b1 = -2 * cosw0;
        b2 = 1 + alpha;
        a0 = 1 + alpha;
        a1 = -2 * cosw0;
        a2 = 1 - alpha;
        break;
      }
      case 'lowshelf': {
        const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) - (A - 1) * cosw0 + twoSqrtAAlpha);
        b1 = 2 * A * ((A - 1) - (A + 1) * cosw0);
        b2 = A * ((A + 1) - (A - 1) * cosw0 - twoSqrtAAlpha);
        a0 = (A + 1) + (A - 1) * cosw0 + twoSqrtAAlpha;
        a1 = -2 * ((A - 1) + (A + 1) * cosw0);
        a2 = (A + 1) + (A - 1) * cosw0 - twoSqrtAAlpha;
        break;
      }
      case 'highshelf': {
        const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
        b0 = A * ((A + 1) + (A - 1) * cosw0 + twoSqrtAAlpha);
        b1 = -2 * A * ((A - 1) + (A + 1) * cosw0);
        b2 = A * ((A + 1) + (A - 1) * cosw0 - twoSqrtAAlpha);
        a0 = (A + 1) - (A - 1) * cosw0 + twoSqrtAAlpha;
        a1 = 2 * ((A - 1) - (A + 1) * cosw0);
        a2 = (A + 1) - (A - 1) * cosw0 - twoSqrtAAlpha;
        break;
      }
      case 'peaking':
      default: {
        b0 = 1 + alpha * A;
        b1 = -2 * cosw0;
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
        a1 = -2 * cosw0;
        a2 = 1 - alpha / A;
        break;
      }
    }

    const invA0 = Math.abs(a0) > 1e-18 ? (1 / a0) : 1;
    const b0n = b0 * invA0;
    const b1n = b1 * invA0;
    const b2n = b2 * invA0;
    const a1n = a1 * invA0;
    const a2n = a2 * invA0;
    const polesStable = Math.abs(a2n) < 1 && Math.abs(a1n) < 1 + a2n;

    return {
      type,
      frequency: f0,
      gain,
      q: Q,
      sampleRate: Fs,
      nyquistHz,
      maxSafeFreqHz,
      clampedToNyquist,
      bypassed: false,
      b0: b0n,
      b1: b1n,
      b2: b2n,
      a0: 1,
      a1: a1n,
      a2: a2n,
      rawA0: a0,
      polesStable
    };
  }

  function resolveReusableFloat32Slice(candidate, length) {
    if (candidate instanceof Float32Array && candidate.length >= length) {
      return candidate.length === length ? candidate : candidate.subarray(0, length);
    }
    return new Float32Array(length);
  }

  function evaluateParametricEqResponseCurve(bands, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const sampleRate = normalizeCookbookSampleRate(opts.sampleRate !== undefined ? opts.sampleRate : 48000);
    const nyquistHz = sampleRate * 0.5;
    const maxSafeFreqHz = sampleRate * 0.495;

    const rawBands = Array.isArray(bands)
      ? bands
      : (bands && typeof bands === 'object' && Array.isArray(bands.bands) ? bands.bands : []);

    const outBuffers = opts.outBuffers && typeof opts.outBuffers === 'object' ? opts.outBuffers : null;
    const customFreqs = (opts.frequencies && (Array.isArray(opts.frequencies) || ArrayBuffer.isView(opts.frequencies)) && opts.frequencies.length > 0)
      ? opts.frequencies
      : ((opts.frequenciesHz && (Array.isArray(opts.frequenciesHz) || ArrayBuffer.isView(opts.frequenciesHz)) && opts.frequenciesHz.length > 0)
        ? opts.frequenciesHz
        : null);

    let pointCount;
    if (customFreqs) {
      pointCount = customFreqs.length;
    } else {
      const explicitPoints = opts.pointCount !== undefined
        ? opts.pointCount
        : (opts.numPoints !== undefined ? opts.numPoints : opts.points);
      if (explicitPoints !== undefined && Number.isFinite(Number(explicitPoints)) && Number(explicitPoints) >= 2) {
        pointCount = Math.min(4096, Math.floor(Number(explicitPoints)));
      } else if (outBuffers && outBuffers.frequenciesHz instanceof Float32Array && outBuffers.frequenciesHz.length >= 2) {
        pointCount = Math.min(4096, outBuffers.frequenciesHz.length);
      } else {
        pointCount = 128;
      }
    }

    const frequenciesHz = resolveReusableFloat32Slice(outBuffers ? outBuffers.frequenciesHz : null, pointCount);
    const magnitudeDb = resolveReusableFloat32Slice(outBuffers ? outBuffers.magnitudeDb : null, pointCount);
    const phaseDeg = resolveReusableFloat32Slice(outBuffers ? outBuffers.phaseDeg : null, pointCount);
    let frequencyGrid = null;
    let frequencyGridCacheHit = false;

    if (customFreqs) {
      for (let i = 0; i < pointCount; i++) {
        const f = Number(customFreqs[i]);
        frequenciesHz[i] = Number.isFinite(f) ? Math.max(0, Math.min(nyquistHz, f)) : 0;
      }
    } else {
      const rawMin = opts.minFreqHz !== undefined ? Number(opts.minFreqHz) : 20;
      const minFreqHz = Math.max(1, Math.min(maxSafeFreqHz, Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 20));
      const rawMax = opts.maxFreqHz !== undefined ? Number(opts.maxFreqHz) : 20000;
      const clampedMax = Math.min(Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 20000, maxSafeFreqHz);
      const maxFreqHz = Math.max(minFreqHz, clampedMax);
      const cachedGrid = getParametricEqFrequencyGrid(sampleRate, pointCount, minFreqHz, maxFreqHz);
      frequencyGrid = cachedGrid.grid;
      frequencyGridCacheHit = cachedGrid.cacheHit;
      frequenciesHz.set(frequencyGrid.frequenciesHz);
    }

    // Compile active biquad stages into scratch arrays (falls back to dynamic TypedArrays only if > 128 bands)
    const cap = rawBands.length <= EQ_CASCADE_SCRATCH_MAX_BANDS ? EQ_CASCADE_SCRATCH_MAX_BANDS : rawBands.length;
    const b0Arr = cap === EQ_CASCADE_SCRATCH_MAX_BANDS ? EQ_SCRATCH_B0 : new Float64Array(cap);
    const b1Arr = cap === EQ_CASCADE_SCRATCH_MAX_BANDS ? EQ_SCRATCH_B1 : new Float64Array(cap);
    const b2Arr = cap === EQ_CASCADE_SCRATCH_MAX_BANDS ? EQ_SCRATCH_B2 : new Float64Array(cap);
    const a1Arr = cap === EQ_CASCADE_SCRATCH_MAX_BANDS ? EQ_SCRATCH_A1 : new Float64Array(cap);
    const a2Arr = cap === EQ_CASCADE_SCRATCH_MAX_BANDS ? EQ_SCRATCH_A2 : new Float64Array(cap);

    let activeBandCount = 0;
    for (let k = 0; k < rawBands.length; k++) {
      const band = rawBands[k];
      if (!band || typeof band !== 'object') continue;
      if (band.enabled === false || band.bypass === true) continue;
      const t = typeof band.type === 'string' ? band.type.trim().toLowerCase() : 'peaking';
      const g = Number(band.gain !== undefined ? band.gain : band.gainDb) || 0;
      if ((t === 'peaking' || t === 'lowshelf' || t === 'highshelf') && g === 0) {
        continue;
      }
      const coeffs = computeBiquadCoefficientsCookbook(band, sampleRate);
      b0Arr[activeBandCount] = coeffs.b0;
      b1Arr[activeBandCount] = coeffs.b1;
      b2Arr[activeBandCount] = coeffs.b2;
      a1Arr[activeBandCount] = coeffs.a1;
      a2Arr[activeBandCount] = coeffs.a2;
      activeBandCount++;
    }

    const headroomMarginDb = opts.headroomMarginDb !== undefined && Number.isFinite(Number(opts.headroomMarginDb))
      ? Math.max(0, Number(opts.headroomMarginDb))
      : 0;

    if (activeBandCount === 0) {
      magnitudeDb.fill(0);
      phaseDeg.fill(0);
      const flatResult = opts.outResult && typeof opts.outResult === 'object' ? opts.outResult : {};
      flatResult.frequenciesHz = frequenciesHz;
      flatResult.magnitudeDb = magnitudeDb;
      flatResult.phaseDeg = phaseDeg;
      flatResult.peakBoostDb = 0;
      flatResult.maxCutDb = 0;
      flatResult.peakCutDb = 0;
      flatResult.recommendedPreampDb = 0;
      flatResult.nyquistHz = nyquistHz;
      flatResult.maxSafeFreqHz = maxSafeFreqHz;
      flatResult.sampleRate = sampleRate;
      flatResult.pointCount = pointCount;
      flatResult.activeBandCount = 0;
      flatResult.frequencyGridCacheHit = frequencyGridCacheHit;
      return flatResult;
    }

    const twoPiOverFs = (2 * Math.PI) / sampleRate;
    const radToDeg = 180 / Math.PI;
    let maxDb = -Infinity;
    let minDb = Infinity;

    for (let i = 0; i < pointCount; i++) {
      const w = frequenciesHz[i] * twoPiOverFs;
      const c1 = frequencyGrid ? frequencyGrid.cosW[i] : Math.cos(w);
      const s1 = frequencyGrid ? frequencyGrid.sinW[i] : Math.sin(w);
      const c2 = frequencyGrid ? frequencyGrid.cos2W[i] : (2 * c1 * c1 - 1);
      const s2 = frequencyGrid ? frequencyGrid.sin2W[i] : (2 * s1 * c1);

      let hRe = 1.0;
      let hIm = 0.0;

      for (let k = 0; k < activeBandCount; k++) {
        const b0 = b0Arr[k];
        const b1 = b1Arr[k];
        const b2 = b2Arr[k];
        const a1 = a1Arr[k];
        const a2 = a2Arr[k];

        const nr = b0 + b1 * c1 + b2 * c2;
        const ni = -(b1 * s1 + b2 * s2);
        const dr = 1 + a1 * c1 + a2 * c2;
        const di = -(a1 * s1 + a2 * s2);

        const denMag2 = dr * dr + di * di;
        if (denMag2 > 1e-30) {
          const invDen = 1 / denMag2;
          const hkRe = (nr * dr + ni * di) * invDen;
          const hkIm = (ni * dr - nr * di) * invDen;
          const nextRe = hRe * hkRe - hIm * hkIm;
          const nextIm = hRe * hkIm + hIm * hkRe;
          hRe = nextRe;
          hIm = nextIm;
        }
      }

      const mag2 = hRe * hRe + hIm * hIm;
      const db = mag2 > 1e-24 ? (10 * Math.log10(mag2)) : -240;
      let deg = Math.atan2(hIm, hRe) * radToDeg;
      if (Math.abs(deg) < 1e-11) deg = 0;

      magnitudeDb[i] = db;
      phaseDeg[i] = deg;

      const f32Db = magnitudeDb[i];
      if (f32Db > maxDb) maxDb = f32Db;
      if (f32Db < minDb) minDb = f32Db;
    }

    const peakBoostDb = maxDb > 0 ? maxDb : 0;
    const maxCutDb = minDb < 0 ? minDb : 0;
    const recommendedPreampDb = peakBoostDb > 0 ? -(peakBoostDb + headroomMarginDb) : 0;

    const result = opts.outResult && typeof opts.outResult === 'object' ? opts.outResult : {};
    result.frequenciesHz = frequenciesHz;
    result.magnitudeDb = magnitudeDb;
    result.phaseDeg = phaseDeg;
    result.peakBoostDb = peakBoostDb;
    result.maxCutDb = maxCutDb;
    result.peakCutDb = maxCutDb;
    result.recommendedPreampDb = recommendedPreampDb;
    result.nyquistHz = nyquistHz;
    result.maxSafeFreqHz = maxSafeFreqHz;
    result.sampleRate = sampleRate;
    result.pointCount = pointCount;
    result.activeBandCount = activeBandCount;
    result.frequencyGridCacheHit = frequencyGridCacheHit;
    return result;
  }

  // ==========================================================================
  // UPG-11 — Automatic HTTP 206 Tail-moov Range Probe & Track Metadata Enricher
  // ==========================================================================
  const ISO_BMFF_TOP_ATOMS = new Set(['ftyp', 'styp', 'moov', 'mdat', 'wide', 'free', 'skip']);

  function isIsoBmffHeadBytes(u8) {
    if (!(u8 instanceof Uint8Array) || u8.byteLength < 8) return false;
    let base = 0;
    if (u8.byteLength >= 10 && u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) {
      const id3Size = ((u8[6] & 0x7f) << 21) | ((u8[7] & 0x7f) << 14) | ((u8[8] & 0x7f) << 7) | (u8[9] & 0x7f);
      base = 10 + id3Size + ((u8[5] & 0x10) ? 10 : 0);
    }
    if (base + 8 > u8.byteLength) return false;
    const fourCC = String.fromCharCode(u8[base + 4], u8[base + 5], u8[base + 6], u8[base + 7]);
    return ISO_BMFF_TOP_ATOMS.has(fourCC);
  }

  function encodePictureToDataUrl(picture) {
    if (!picture || !picture.data) return null;
    const raw = picture.data instanceof Uint8Array ? picture.data : new Uint8Array(picture.data);
    if (raw.byteLength === 0 || raw.byteLength > 5 * 1024 * 1024) return null;
    const mime = String(picture.format || 'image/jpeg').trim() || 'image/jpeg';
    try {
      if (typeof Buffer === 'function' && typeof Buffer.from === 'function') {
        const b64 = Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength).toString('base64');
        return `data:${mime};base64,${b64}`;
      }
      if (typeof btoa === 'function') {
        let binary = '';
        for (let i = 0; i < raw.byteLength; i += 0x8000) {
          binary += String.fromCharCode(...raw.subarray(i, i + 0x8000));
        }
        return `data:${mime};base64,${btoa(binary)}`;
      }
    } catch (_) {}
    return null;
  }

  function buildMp4UnifiedMetadataSummary(tech, ilst) {
    const validTech = Boolean(tech && tech.valid);
    const validIlst = Boolean(ilst && ilst.valid);
    const hasIlst = Boolean(ilst && ilst.hasIlst);
    const picture = (ilst && ilst.picture) || null;
    const cover = encodePictureToDataUrl(picture);
    const summary = {
      valid: Boolean(validTech || hasIlst),
      hasMoov: Boolean((tech && tech.hasMoov) || (ilst && ilst.hasMoov)),
      hasIlst,
      format: validTech && tech.format ? tech.format : null,
      codec: validTech && tech.codec && tech.codec !== 'unknown' ? tech.codec : null,
      sampleRate: validTech && tech.sampleRate > 0 ? tech.sampleRate : 0,
      bitDepth: validTech && tech.bitDepth > 0 ? tech.bitDepth : 0,
      channels: validTech && tech.channels > 0 ? tech.channels : 0,
      duration: validTech && tech.durationSeconds > 0 ? tech.durationSeconds : 0,
      durationSeconds: validTech && tech.durationSeconds > 0 ? tech.durationSeconds : 0,
      alacCookie: (validTech && tech.alacCookie) || null,
      title: (validIlst && ilst.title) || '',
      artist: (validIlst && ilst.artist) || '',
      album: (validIlst && ilst.album) || '',
      albumArtist: (validIlst && ilst.albumArtist) || '',
      genre: (validIlst && ilst.genre) || '',
      year: (validIlst && ilst.year) || '',
      lyrics: (validIlst && ilst.lyrics) || '',
      track: (validIlst && ilst.track) || '',
      trackNumber: (validIlst && ilst.trackNumber) || 0,
      totalTracks: (validIlst && ilst.totalTracks) || 0,
      disc: (validIlst && ilst.disc) || '',
      discNumber: (validIlst && ilst.discNumber) || 0,
      totalDiscs: (validIlst && ilst.totalDiscs) || 0,
      picture,
      cover,
      hasCover: Boolean(picture && picture.byteLength > 0),
      coverMimeType: (validIlst && ilst.coverMimeType) || null,
      iTunNORM: (validIlst && ilst.iTunNORM) || null,
      itunNorm: (validIlst && ilst.itunNorm) || null,
      hasReplayGain: Boolean(validIlst && ilst.hasReplayGain),
      replayGainSource: (validIlst && ilst.replayGainSource) || 'none'
    };
    if (validIlst && ilst.hasReplayGain) {
      summary.replayGainTrackGain = ilst.trackGain;
      summary.replayGainTrackPeak = ilst.trackPeak;
      if (ilst.hasAlbumGain) {
        summary.replayGainAlbumGain = ilst.albumGain;
        summary.replayGainAlbumPeak = ilst.albumPeak;
      }
    }
    return summary;
  }

  function applyMp4SliceMetadataToTrack(track, moovMeta) {
    if (!track || typeof track !== 'object' || !moovMeta || typeof moovMeta !== 'object') return false;
    let changed = false;
    if (moovMeta.title || moovMeta.artist || moovMeta.album) {
      const resolved = resolveTrackMetadata(moovMeta, {
        title: track.title,
        artist: track.artist,
        album: track.album
      });
      if (resolved.title && resolved.title !== track.title) { track.title = resolved.title; changed = true; }
      if (resolved.artist && resolved.artist !== track.artist) { track.artist = resolved.artist; changed = true; }
      if (resolved.album && resolved.album !== track.album) { track.album = resolved.album; changed = true; }
    }
    if (moovMeta.albumArtist && !track.albumArtist) { track.albumArtist = moovMeta.albumArtist; changed = true; }
    if (moovMeta.track && !track.track) { track.track = moovMeta.track; changed = true; }
    if (moovMeta.trackNumber && !track.trackNumber) { track.trackNumber = moovMeta.trackNumber; changed = true; }
    if (moovMeta.disc && !track.disc) { track.disc = moovMeta.disc; changed = true; }
    if (moovMeta.discNumber && !track.discNumber) { track.discNumber = moovMeta.discNumber; changed = true; }
    if (moovMeta.genre && !track.genre) { track.genre = moovMeta.genre; changed = true; }
    if (moovMeta.year && !track.year) { track.year = moovMeta.year; changed = true; }
    if (moovMeta.lyrics && !track.lyricsText) { track.lyricsText = moovMeta.lyrics; changed = true; }

    if (moovMeta.sampleRate > 0 && !track.sampleRate) { track.sampleRate = moovMeta.sampleRate; changed = true; }
    if (moovMeta.bitDepth > 0 && !track.bitDepth) { track.bitDepth = moovMeta.bitDepth; changed = true; }
    if (moovMeta.channels > 0 && !track.channels) { track.channels = moovMeta.channels; changed = true; }
    if (moovMeta.duration > 0 && !track.duration) { track.duration = moovMeta.duration; changed = true; }
    if (moovMeta.format === 'ALAC' && (!track.format || String(track.format).toUpperCase() === 'M4A')) {
      track.format = 'ALAC';
      changed = true;
    }

    if (moovMeta.iTunNORM && !track.iTunNORM) { track.iTunNORM = moovMeta.iTunNORM; changed = true; }
    if (moovMeta.replayGainTrackGain !== undefined && track.replayGainTrackGain === undefined) {
      track.replayGainTrackGain = moovMeta.replayGainTrackGain;
      changed = true;
    }
    if (moovMeta.replayGainTrackPeak !== undefined && track.replayGainTrackPeak === undefined) {
      track.replayGainTrackPeak = moovMeta.replayGainTrackPeak;
      changed = true;
    }
    if (moovMeta.replayGainAlbumGain !== undefined && track.replayGainAlbumGain === undefined) {
      track.replayGainAlbumGain = moovMeta.replayGainAlbumGain;
      changed = true;
    }
    if (moovMeta.replayGainAlbumPeak !== undefined && track.replayGainAlbumPeak === undefined) {
      track.replayGainAlbumPeak = moovMeta.replayGainAlbumPeak;
      changed = true;
    }
    if (moovMeta.cover && !track.cover) {
      track.cover = moovMeta.cover;
      changed = true;
    }
    if (moovMeta.hasIlst || moovMeta.title || moovMeta.artist || moovMeta.album || moovMeta.cover) {
      track.metadataLoaded = true;
      changed = true;
    }
    return changed;
  }

  async function readResponseUint8BytesSafe(resp) {
    if (resp && typeof resp.arrayBuffer === 'function') {
      return new Uint8Array(await resp.arrayBuffer());
    }
    if (resp && typeof resp.blob === 'function') {
      const b = await resp.blob();
      if (b && typeof b.arrayBuffer === 'function') {
        return new Uint8Array(await b.arrayBuffer());
      }
    }
    return new Uint8Array(0);
  }

  async function probeMp4TailMoovRangeAsync(url, headMetaOrRange, options = {}, _provider = 'Cloud') {
    const opts = options && typeof options === 'object' ? options : {};
    let rangeHeader = null;
    let totalFileSize = Number(opts.expectedTotalBytes) || 0;

    if (typeof headMetaOrRange === 'string') {
      rangeHeader = headMetaOrRange.trim();
    } else if (headMetaOrRange && typeof headMetaOrRange === 'object') {
      if (headMetaOrRange.needsTailRange === false) {
        return {
          probed: false,
          ok: false,
          rangeHeader: null,
          status: 0,
          bytesRead: 0,
          moovFound: false,
          tech: null,
          ilst: null,
          metadata: null,
          error: 'tail_range_not_needed'
        };
      }
      if (typeof headMetaOrRange.recommendedRangeHeader === 'string') {
        rangeHeader = headMetaOrRange.recommendedRangeHeader.trim();
      }
      if (Number(headMetaOrRange.totalFileSize) > 0 && !totalFileSize) {
        totalFileSize = Number(headMetaOrRange.totalFileSize);
      }
    }

    const rangeMatch = rangeHeader ? rangeHeader.match(/^bytes=(\d+)-(\d+)$/i) : null;
    if (!url || !rangeMatch) {
      return {
        probed: false,
        ok: false,
        rangeHeader: rangeHeader || null,
        status: 0,
        bytesRead: 0,
        moovFound: false,
        tech: null,
        ilst: null,
        metadata: null,
        error: 'invalid_tail_range_header'
      };
    }

    const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) {
      return {
        probed: false,
        ok: false,
        rangeHeader,
        status: 0,
        bytesRead: 0,
        moovFound: false,
        tech: null,
        ilst: null,
        metadata: null,
        error: 'fetch_unavailable'
      };
    }

    const buildReqOpts = targetRange => {
      const req = { ...opts, headers: { ...(opts.headers || {}), Range: targetRange } };
      delete req.expectedTotalBytes;
      delete req.autoProbeTailMoov;
      delete req.fetch;
      return req;
    };

    const fetchRangeSlice = async targetRange => {
      const reqOpts = buildReqOpts(targetRange);
      const guard = createAudioFetchTimeoutGuard(reqOpts, FETCH_AUDIO_TAIL_PROBE_TIMEOUT_MS, _provider || 'Cloud');
      try {
        const resp = await guard.raceWithTimeout(fetchFn(url, guard.fetchOptions));
        if (!resp || resp.status !== 206) {
          try { if (resp && resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
          return { ok: false, status: (resp && resp.status) || 0, bytes: null, contentRange: '' };
        }
        const contentType = (readHeaderCaseInsensitive(resp.headers, 'content-type') || '').split(';')[0].trim().toLowerCase();
        if (
          contentType &&
          !contentType.startsWith('audio/') &&
          !['application/octet-stream', 'application/mp4', 'video/mp4', 'binary/octet-stream'].includes(contentType)
        ) {
          try { if (resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
          return { ok: false, status: resp.status, bytes: null, contentRange: '', error: `invalid_content_type:${contentType}` };
        }
        const contentRange = readHeaderCaseInsensitive(resp.headers, 'content-range') || '';
        const bytes = await guard.raceWithTimeout(readResponseUint8BytesSafe(resp), function () {
          try { if (resp && resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
        });
        return { ok: bytes.byteLength > 0, status: resp.status, bytes, contentRange };
      } catch (err) {
        if (err && (err.isTimeout === true || err.name === 'TimeoutError')) {
          return { ok: false, status: 0, bytes: null, contentRange: '', error: 'tail_range_timeout' };
        }
        throw err;
      } finally {
        guard.cleanup();
      }
    };

    try {
      let currentStart = Number(rangeMatch[1]);
      let activeRangeHeader = rangeHeader;
      const sliceRes = await fetchRangeSlice(activeRangeHeader);
      if (!sliceRes.ok || !sliceRes.bytes) {
        return {
          probed: true,
          ok: false,
          rangeHeader: activeRangeHeader,
          status: sliceRes.status,
          bytesRead: 0,
          moovFound: false,
          tech: null,
          ilst: null,
          metadata: null,
          error: sliceRes.error || `tail_range_http_${sliceRes.status}`
        };
      }

      if (!totalFileSize && sliceRes.contentRange) {
        const tm = sliceRes.contentRange.match(/\/(\d+)\s*$/);
        if (tm) totalFileSize = Number(tm[1]) || 0;
      }

      let tailBytes = sliceRes.bytes;
      let remainingBytes = totalFileSize > currentStart ? (totalFileSize - currentStart) : tailBytes.byteLength;
      let tech = parseSafeMp4AlacBoxMetadata(tailBytes, remainingBytes);

      // Optional 1-hop widen if totalFileSize was initially unknown and moov exceeded the 256 KiB default probe
      if (
        !tech.valid &&
        tech.needsTailRange &&
        tech.recommendedTailOffset >= 0 &&
        tech.recommendedTailLength > tailBytes.byteLength
      ) {
        const nextStart = currentStart + tech.recommendedTailOffset;
        const maxAvail = totalFileSize > nextStart ? (totalFileSize - nextStart) : tech.recommendedTailLength;
        const nextLen = Math.min(tech.recommendedTailLength, maxAvail, MP4_MAX_TAIL_RANGE_BYTES);
        if (nextLen > tailBytes.byteLength) {
          const widenRange = `bytes=${nextStart}-${nextStart + nextLen - 1}`;
          const widenRes = await fetchRangeSlice(widenRange);
          if (widenRes.ok && widenRes.bytes && widenRes.bytes.byteLength > 0) {
            currentStart = nextStart;
            activeRangeHeader = widenRange;
            tailBytes = widenRes.bytes;
            remainingBytes = totalFileSize > currentStart ? (totalFileSize - currentStart) : tailBytes.byteLength;
            tech = parseSafeMp4AlacBoxMetadata(tailBytes, remainingBytes);
          }
        }
      }

      const ilst = parseMp4IlstMetadataSafe(tailBytes, { totalFileSize: remainingBytes });
      const metadata = buildMp4UnifiedMetadataSummary(tech, ilst);
      const moovFound = Boolean((tech && tech.hasMoov) || (ilst && ilst.hasMoov));

      return {
        probed: true,
        ok: Boolean(moovFound || metadata.valid),
        rangeHeader: activeRangeHeader,
        status: 206,
        bytesRead: tailBytes.byteLength,
        moovFound,
        tech,
        ilst,
        metadata,
        error: (moovFound || metadata.valid) ? null : 'tail_moov_not_found'
      };
    } catch (err) {
      return {
        probed: true,
        ok: false,
        rangeHeader,
        status: (err && err.status) || 0,
        bytesRead: 0,
        moovFound: false,
        tech: null,
        ilst: null,
        metadata: null,
        error: (err && err.message) || String(err)
      };
    }
  }

  // ==========================================================================
  // OPT-11 — Coalesced HTTP 206 DSF Tail ID3v2 Extractor & Deduplicating LRU Cache
  // ==========================================================================
  const DSF_TAIL_MAX_RANGE_BYTES = 8 * 1024 * 1024;
  const DSF_TAIL_DEFAULT_RANGE_BYTES = 4 * 1024 * 1024;
  const DSF_TAIL_CACHE_STORAGE_KEY = 'nocturne.dsfTailId3Cache.v1';

  function deunsyncId3Slice(bytes, start, end) {
    let hasPair = false;
    for (let i = start; i + 1 < end; i++) {
      if (bytes[i] === 0xff && bytes[i + 1] === 0x00) {
        hasPair = true;
        break;
      }
    }
    if (!hasPair) return bytes.subarray(start, end);
    const out = new Uint8Array(end - start);
    let w = 0;
    for (let i = start; i < end; i++) {
      const b = bytes[i];
      out[w++] = b;
      if (b === 0xff && i + 1 < end && bytes[i + 1] === 0x00) i++;
    }
    return out.subarray(0, w);
  }

  function decodeId3TextString(bytes, start, end, encoding) {
    if (!bytes || start >= end || start < 0 || end > bytes.byteLength) return '';
    let raw = '';
    if (encoding === 0x00) {
      raw = decodeLatin1BoundsSafe(bytes, start, end);
    } else if (encoding === 0x03) {
      raw = decodeUtf8BoundsSafe(bytes, start, end);
    } else if (encoding === 0x01 || encoding === 0x02) {
      let s = start;
      let le = encoding !== 0x02;
      if (encoding === 0x01 && s + 2 <= end) {
        if (bytes[s] === 0xff && bytes[s + 1] === 0xfe) {
          le = true;
          s += 2;
        } else if (bytes[s] === 0xfe && bytes[s + 1] === 0xff) {
          le = false;
          s += 2;
        }
      }
      const evenEnd = s + ((end - s) & ~1);
      raw = decodeUtf16BoundsSafe(bytes, s, evenEnd, le);
    } else {
      raw = decodeUtf8BoundsSafe(bytes, start, end);
    }
    return raw.replace(/^\ufeff/, '').replace(/\0+$/g, '').replace(/\0+/g, ' / ').trim();
  }

  function findId3Terminator(bytes, start, end, encoding) {
    if (encoding === 0x01 || encoding === 0x02) {
      let p = start;
      if (encoding === 0x01 && p + 2 <= end) {
        if ((bytes[p] === 0xff && bytes[p + 1] === 0xfe) || (bytes[p] === 0xfe && bytes[p + 1] === 0xff)) {
          p += 2;
        }
      }
      for (let i = p; i + 1 < end; i += 2) {
        if (bytes[i] === 0x00 && bytes[i + 1] === 0x00) return { termStart: i, afterTerm: i + 2 };
      }
      return { termStart: end, afterTerm: end };
    }
    for (let i = start; i < end; i++) {
      if (bytes[i] === 0x00) return { termStart: i, afterTerm: i + 1 };
    }
    return { termStart: end, afterTerm: end };
  }

  function extractDsfTailId3Metadata(buffer, options = {}) {
    const empty = (error = 'empty_buffer', byteLength = 0, truncated = true) => ({
      valid: false,
      id3Version: null,
      title: '',
      artist: '',
      album: '',
      albumArtist: '',
      track: '',
      disc: '',
      year: '',
      genre: '',
      lyrics: '',
      picture: null,
      cover: null,
      hasCover: false,
      coverMimeType: null,
      hasReplayGain: false,
      replayGainSource: 'none',
      byteLength,
      truncated,
      error
    });

    if (!buffer) return empty('empty_buffer', 0, true);
    let u8 = null;
    try {
      if (buffer instanceof Uint8Array) u8 = buffer;
      else if (ArrayBuffer.isView(buffer) && buffer.buffer instanceof ArrayBuffer) {
        u8 = new Uint8Array(buffer.buffer, buffer.byteOffset || 0, buffer.byteLength || 0);
      } else if (buffer instanceof ArrayBuffer) u8 = new Uint8Array(buffer);
      else if (Array.isArray(buffer)) u8 = Uint8Array.from(buffer);
      else return empty('invalid_buffer_type', 0, true);
    } catch (_) {
      return empty('invalid_buffer_view', 0, true);
    }

    const byteLength = u8.byteLength;
    if (byteLength < 10) return empty('truncated_id3_header', byteLength, true);

    let id3Start = 0;
    if (
      byteLength >= 28 &&
      u8[0] === 0x44 && u8[1] === 0x53 && u8[2] === 0x44 && u8[3] === 0x20
    ) {
      const dv = new DataView(u8.buffer, u8.byteOffset, byteLength);
      const lo = dv.getUint32(20, true);
      const hi = dv.getUint32(24, true);
      const ptr = hi * 4294967296 + lo;
      if (!Number.isSafeInteger(ptr) || ptr <= 0 || ptr + 10 > byteLength) {
        return empty('dsf_tail_id3_outside_slice', byteLength, true);
      }
      id3Start = ptr;
    }

    if (u8[id3Start] !== 0x49 || u8[id3Start + 1] !== 0x44 || u8[id3Start + 2] !== 0x33) {
      return empty('missing_id3_magic', byteLength, false);
    }

    const verMajor = u8[id3Start + 3];
    const verRev = u8[id3Start + 4];
    const flags = u8[id3Start + 5];
    if (verMajor < 2 || verMajor > 4 || verRev === 0xff) {
      return empty('unsupported_id3_version', byteLength, false);
    }

    const tagBodySize =
      ((u8[id3Start + 6] & 0x7f) << 21) |
      ((u8[id3Start + 7] & 0x7f) << 14) |
      ((u8[id3Start + 8] & 0x7f) << 7) |
      (u8[id3Start + 9] & 0x7f);
    const declaredEnd = id3Start + 10 + tagBodySize;
    let truncated = declaredEnd > byteLength;
    const availEnd = Math.min(byteLength, declaredEnd);
    const tagUnsync = (flags & 0x80) !== 0;
    const hasExtHeader = (flags & 0x40) !== 0;
    const id3Version = `2.${verMajor}.${verRev}`;

    let bodyBytes = u8;
    let pos = id3Start + 10;
    let bodyLimit = availEnd;

    if (tagUnsync && verMajor <= 3 && pos < availEnd) {
      bodyBytes = deunsyncId3Slice(u8, pos, availEnd);
      pos = 0;
      bodyLimit = bodyBytes.byteLength;
    }

    const bodyView = new DataView(bodyBytes.buffer, bodyBytes.byteOffset, bodyBytes.byteLength);
    if (hasExtHeader && verMajor >= 3) {
      if (pos + 4 > bodyLimit) return empty('truncated_id3_ext_header', byteLength, true);
      const extSize = verMajor === 4
        ? (((bodyBytes[pos] & 0x7f) << 21) | ((bodyBytes[pos + 1] & 0x7f) << 14) | ((bodyBytes[pos + 2] & 0x7f) << 7) | (bodyBytes[pos + 3] & 0x7f))
        : bodyView.getUint32(pos, false);
      const extTotal = verMajor === 4 ? extSize : (4 + extSize);
      if (extTotal < 6 || pos + extTotal > bodyLimit) return empty('truncated_id3_ext_header', byteLength, true);
      pos += extTotal;
    }

    let title = '';
    let artist = '';
    let album = '';
    let albumArtist = '';
    let track = '';
    let disc = '';
    let year = '';
    let genre = '';
    let lyrics = '';
    let picture = null;

    let steps = 0;
    while (pos < bodyLimit && steps < 2048) {
      steps++;
      if (bodyBytes[pos] === 0x00) break;

      let fid = '';
      let fSize = 0;
      let fStart = 0;
      let flag2 = 0;

      if (verMajor === 2) {
        if (pos + 6 > bodyLimit) { truncated = true; break; }
        fid = decodeLatin1BoundsSafe(bodyBytes, pos, pos + 3);
        if (!/^[A-Z0-9]{3}$/.test(fid)) break;
        fSize = (bodyBytes[pos + 3] << 16) | (bodyBytes[pos + 4] << 8) | bodyBytes[pos + 5];
        if (fSize <= 0) break;
        fStart = pos + 6;
      } else {
        if (pos + 10 > bodyLimit) { truncated = true; break; }
        fid = decodeLatin1BoundsSafe(bodyBytes, pos, pos + 4);
        if (!/^[A-Z0-9]{3}[A-Z0-9 ]$/.test(fid)) break;
        if (verMajor === 4) {
          const b0 = bodyBytes[pos + 4], b1 = bodyBytes[pos + 5], b2 = bodyBytes[pos + 6], b3 = bodyBytes[pos + 7];
          fSize = ((b0 | b1 | b2 | b3) & 0x80) !== 0
            ? bodyView.getUint32(pos + 4, false)
            : (((b0 & 0x7f) << 21) | ((b1 & 0x7f) << 14) | ((b2 & 0x7f) << 7) | (b3 & 0x7f));
        } else {
          fSize = bodyView.getUint32(pos + 4, false);
        }
        if (fSize <= 0) break;
        flag2 = bodyBytes[pos + 9];
        fStart = pos + 10;
      }

      const fEnd = fStart + fSize;
      if (fEnd > bodyLimit) { truncated = true; break; }

      const isCompressed = verMajor >= 3 && (verMajor === 4 ? (flag2 & 0x08) !== 0 : (flag2 & 0x80) !== 0);
      const isEncrypted = verMajor >= 3 && (verMajor === 4 ? (flag2 & 0x04) !== 0 : (flag2 & 0x40) !== 0);
      if (!isCompressed && !isEncrypted) {
        let pOff = fStart;
        if (verMajor >= 3) {
          const hasGroup = verMajor === 4 ? (flag2 & 0x40) !== 0 : (flag2 & 0x20) !== 0;
          const hasDataLen = verMajor === 4 && (flag2 & 0x01) !== 0;
          if (hasGroup) pOff += 1;
          if (hasDataLen) pOff += 4;
        }
        if (pOff < fEnd) {
          const frameUnsync = verMajor === 4 && ((flag2 & 0x02) !== 0 || tagUnsync);
          const payload = frameUnsync ? deunsyncId3Slice(bodyBytes, pOff, fEnd) : bodyBytes.subarray(pOff, fEnd);
          const pLen = payload.byteLength;

          if (pLen >= 2) {
            const enc = payload[0];
            if ((fid === 'TIT2' || fid === 'TT2') && !title) {
              title = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'TPE1' || fid === 'TP1') && !artist) {
              artist = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'TPE2' || fid === 'TP2') && !albumArtist) {
              albumArtist = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'TALB' || fid === 'TAL') && !album) {
              album = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'TRCK' || fid === 'TRK') && !track) {
              track = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'TPOS' || fid === 'TPA') && !disc) {
              disc = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'TYER' || fid === 'TDRC' || fid === 'TYE') && !year) {
              year = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'TCON' || fid === 'TCO') && !genre) {
              genre = decodeId3TextString(payload, 1, pLen, enc);
            } else if ((fid === 'USLT' || fid === 'ULT') && !lyrics && pLen > 4) {
              const descTerm = findId3Terminator(payload, 4, pLen, enc);
              if (descTerm.afterTerm < pLen) {
                lyrics = decodeId3TextString(payload, descTerm.afterTerm, pLen, enc);
              }
            } else if ((fid === 'APIC' || fid === 'PIC') && !picture) {
              if (fid === 'PIC' && pLen > 6) {
                const imgFmt = decodeLatin1BoundsSafe(payload, 1, 4).toUpperCase();
                const descTerm = findId3Terminator(payload, 5, pLen, enc);
                if (descTerm.afterTerm < pLen) {
                  const imgSlice = payload.slice(descTerm.afterTerm, pLen);
                  const mime = sniffCoverMimeType(imgSlice, 0, imgSlice.byteLength, imgFmt === 'PNG' ? 14 : 13);
                  picture = { format: mime, data: imgSlice, byteLength: imgSlice.byteLength };
                }
              } else if (fid === 'APIC' && pLen > 4) {
                const mimeTerm = findId3Terminator(payload, 1, pLen, 0x00);
                const rawMime = decodeLatin1BoundsSafe(payload, 1, mimeTerm.termStart).trim().toLowerCase();
                const picTypePos = mimeTerm.afterTerm;
                if (picTypePos + 1 < pLen) {
                  const descTerm = findId3Terminator(payload, picTypePos + 1, pLen, enc);
                  if (descTerm.afterTerm < pLen) {
                    const imgSlice = payload.slice(descTerm.afterTerm, pLen);
                    const fallbackType = rawMime.includes('png') ? 14 : 13;
                    const mime = (rawMime && rawMime.startsWith('image/'))
                      ? rawMime
                      : sniffCoverMimeType(imgSlice, 0, imgSlice.byteLength, fallbackType);
                    picture = { format: mime, data: imgSlice, byteLength: imgSlice.byteLength };
                  }
                }
              }
            }
          }
        }
      }

      pos = fEnd;
    }

    const id3ViewForRg = id3Start > 0 ? u8.subarray(id3Start) : u8;
    const rg = extractBinaryReplayGainTags(id3ViewForRg, options);
    const cover = encodePictureToDataUrl(picture);
    const out = {
      valid: true,
      id3Version,
      title,
      artist,
      album,
      albumArtist,
      track,
      trackNumber: parseOrderNumber(track, null),
      disc,
      discNumber: parseOrderNumber(disc, null),
      year,
      genre,
      lyrics,
      picture,
      cover,
      hasCover: Boolean(picture && picture.byteLength > 0),
      coverMimeType: picture ? picture.format : null,
      hasReplayGain: Boolean(rg && rg.hasReplayGain),
      replayGainSource: (rg && rg.hasReplayGain) ? rg.source : 'none',
      byteLength,
      truncated,
      error: null
    };
    if (rg && rg.hasReplayGain) {
      out.trackGain = rg.trackGain;
      out.trackPeak = rg.trackPeak;
      out.albumGain = rg.albumGain;
      out.albumPeak = rg.albumPeak;
      out.replayGainTrackGain = rg.trackGain;
      out.replayGainTrackPeak = rg.trackPeak;
      if (rg.hasAlbumGain) {
        out.replayGainAlbumGain = rg.albumGain;
        out.replayGainAlbumPeak = rg.albumPeak;
      }
    }
    return out;
  }

  function resolveDsfSourceIdentity(sourceOrId) {
    if (typeof sourceOrId === 'string') return sourceOrId.trim();
    if (sourceOrId && typeof sourceOrId === 'object') {
      const idVal = sourceOrId.remoteId || sourceOrId.url || sourceOrId.id || '';
      return String(idVal).trim();
    }
    return '';
  }

  function buildDsfTailCacheKey(sourceOrId, fileSize, metadataPointer) {
    const identity = resolveDsfSourceIdentity(sourceOrId);
    const sz = Math.max(
      0,
      Math.floor(Number(fileSize !== undefined ? fileSize : (sourceOrId && (sourceOrId.fileSize != null ? sourceOrId.fileSize : sourceOrId.size))) || 0)
    );
    const ptr = Math.max(
      0,
      Math.floor(Number(metadataPointer !== undefined ? metadataPointer : (sourceOrId && sourceOrId.metadataPointer)) || 0)
    );
    if (!identity || sz <= 0 || ptr <= 0) return '';
    return `${identity}:${sz}:${ptr}`;
  }

  function serializeDsfCacheMetadata(meta, maxCoverChars) {
    if (!meta || typeof meta !== 'object') return null;
    const copy = { ...meta };
    delete copy.picture;
    if (typeof copy.cover === 'string' && copy.cover.length > maxCoverChars) {
      copy.cover = null;
      copy.hasCover = false;
    }
    return copy;
  }

  function createDsfTailMetadataCache(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const maxEntries = Math.max(1, Math.floor(Number(opts.maxEntries) || 256));
    const maxPersistentEntries = Math.max(1, Math.min(maxEntries, Math.floor(Number(opts.maxPersistentEntries) || 128)));
    const maxPersistentCoverChars = Math.max(0, Math.floor(Number(opts.maxPersistentCoverChars) || 350000));
    const ttlMs = Number(opts.ttlMs) > 0 ? Number(opts.ttlMs) : (7 * 24 * 60 * 60 * 1000);
    const nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : Date.now;
    const storageKey = String(opts.storageKey || DSF_TAIL_CACHE_STORAGE_KEY);
    const persistEnabled = opts.persist !== false;
    const storage = persistEnabled
      ? (opts.storage || (typeof globalThis === 'object' && globalThis && globalThis.localStorage ? globalThis.localStorage : null))
      : null;

    const entries = new Map();
    const headerIndex = new Map(); // `${identity}:${fileSize}` -> { metadataPointer, sampleRate, channels, durationSeconds, dsdRateLabel }
    const inflight = new Map();
    let hydrated = false;

    const stats = {
      hits: 0,
      misses: 0,
      coalescedWaiters: 0,
      networkFetches: 0,
      evictions: 0,
      invalidations: 0,
      persistedWrites: 0
    };

    function hydrateOnce() {
      if (hydrated) return;
      hydrated = true;
      if (!storage || typeof storage.getItem !== 'function') return;
      try {
        const raw = storage.getItem(storageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const now = nowFn();
        if (parsed && Array.isArray(parsed.entries)) {
          for (const item of parsed.entries) {
            if (!item || typeof item.key !== 'string' || !item.value) continue;
            const savedAt = Number(item.savedAt) || now;
            if (now - savedAt > ttlMs) continue;
            entries.set(item.key, { value: item.value, savedAt });
            while (entries.size > maxEntries) {
              entries.delete(entries.keys().next().value);
            }
          }
        }
        if (parsed && Array.isArray(parsed.headers)) {
          for (const h of parsed.headers) {
            if (h && typeof h.hKey === 'string' && h.info) {
              headerIndex.set(h.hKey, h.info);
              while (headerIndex.size > maxEntries) {
                headerIndex.delete(headerIndex.keys().next().value);
              }
            }
          }
        }
      } catch (_) {}
    }

    function persistSnapshot() {
      if (!storage || typeof storage.setItem !== 'function') return;
      try {
        const all = Array.from(entries.entries());
        const tailSlice = all.slice(Math.max(0, all.length - maxPersistentEntries));
        const serializedEntries = tailSlice.map(([key, rec]) => ({
          key,
          savedAt: rec.savedAt,
          value: serializeDsfCacheMetadata(rec.value, maxPersistentCoverChars)
        }));
        const allHeaders = Array.from(headerIndex.entries());
        const serializedHeaders = allHeaders
          .slice(Math.max(0, allHeaders.length - maxPersistentEntries))
          .map(([hKey, info]) => ({ hKey, info }));
        storage.setItem(storageKey, JSON.stringify({ v: 1, entries: serializedEntries, headers: serializedHeaders }));
        stats.persistedWrites++;
      } catch (_) {}
    }

    function extractIdentityPrefixFromKey(key) {
      // Key format: `${identity}:${fileSize}:${metadataPointer}` (split from rightmost 2 colons because URLs contain `https://`)
      const lastColon = key.lastIndexOf(':');
      if (lastColon <= 0) return '';
      const prevColon = key.lastIndexOf(':', lastColon - 1);
      if (prevColon <= 0) return '';
      return key.slice(0, prevColon);
    }

    function get(key) {
      hydrateOnce();
      if (!key || typeof key !== 'string') {
        stats.misses++;
        return null;
      }
      const rec = entries.get(key);
      if (!rec) {
        stats.misses++;
        return null;
      }
      if (nowFn() - rec.savedAt > ttlMs) {
        entries.delete(key);
        stats.misses++;
        return null;
      }
      entries.delete(key);
      entries.set(key, rec);
      stats.hits++;
      return rec.value;
    }

    function set(key, value) {
      hydrateOnce();
      if (!key || typeof key !== 'string' || !value) return false;
      const idPrefix = extractIdentityPrefixFromKey(key);
      if (idPrefix) {
        const prefixWithSep = `${idPrefix}:`;
        for (const existingKey of Array.from(entries.keys())) {
          if (existingKey !== key && existingKey.startsWith(prefixWithSep)) {
            if (extractIdentityPrefixFromKey(existingKey) === idPrefix) {
              entries.delete(existingKey);
              stats.invalidations++;
            }
          }
        }
      }
      if (entries.has(key)) entries.delete(key);
      entries.set(key, { value, savedAt: nowFn() });
      while (entries.size > maxEntries) {
        const lruKey = entries.keys().next().value;
        entries.delete(lruKey);
        stats.evictions++;
      }
      persistSnapshot();
      return true;
    }

    function setHeaderInfo(sourceOrId, fileSize, info) {
      hydrateOnce();
      const identity = resolveDsfSourceIdentity(sourceOrId);
      const sz = Math.max(0, Math.floor(Number(fileSize) || 0));
      if (!identity || sz <= 0 || !info || typeof info !== 'object') return false;
      const hKey = `${identity}:${sz}`;
      const prefix = `${identity}:`;
      for (const existingHKey of Array.from(headerIndex.keys())) {
        if (existingHKey !== hKey && existingHKey.startsWith(prefix)) {
          const tail = existingHKey.slice(prefix.length);
          if (/^\d+$/.test(tail)) headerIndex.delete(existingHKey);
        }
      }
      if (headerIndex.has(hKey)) headerIndex.delete(hKey);
      headerIndex.set(hKey, { ...info });
      while (headerIndex.size > maxEntries) {
        headerIndex.delete(headerIndex.keys().next().value);
      }
      persistSnapshot();
      return true;
    }

    function getHeaderInfo(sourceOrId, fileSize) {
      hydrateOnce();
      const identity = resolveDsfSourceIdentity(sourceOrId);
      const sz = Math.max(0, Math.floor(Number(fileSize) || 0));
      if (!identity || sz <= 0) return null;
      const hKey = `${identity}:${sz}`;
      const info = headerIndex.get(hKey);
      if (!info) return null;
      headerIndex.delete(hKey);
      headerIndex.set(hKey, info);
      return info;
    }

    function invalidateSource(sourceOrId) {
      hydrateOnce();
      const identity = resolveDsfSourceIdentity(sourceOrId);
      if (!identity) return 0;
      const prefix = `${identity}:`;
      let removed = 0;
      for (const k of Array.from(entries.keys())) {
        if (k.startsWith(prefix) && extractIdentityPrefixFromKey(k) === identity) {
          entries.delete(k);
          removed++;
        }
      }
      for (const hk of Array.from(headerIndex.keys())) {
        if (hk.startsWith(prefix) && /^\d+$/.test(hk.slice(prefix.length))) {
          headerIndex.delete(hk);
        }
      }
      if (removed > 0) {
        stats.invalidations += removed;
        persistSnapshot();
      }
      return removed;
    }

    async function coalesce(key, producerFn) {
      const cached = get(key);
      if (cached !== null) {
        return { metadata: cached, fromCache: true, coalesced: false, key };
      }
      const existingPromise = inflight.get(key);
      if (existingPromise) {
        stats.coalescedWaiters++;
        const sharedVal = await existingPromise;
        return { metadata: sharedVal, fromCache: false, coalesced: true, key };
      }
      const p = (async () => {
        stats.networkFetches++;
        const computed = await producerFn();
        if (computed && computed.valid !== false) {
          set(key, computed);
        }
        return computed;
      })();
      inflight.set(key, p);
      try {
        const val = await p;
        return { metadata: val, fromCache: false, coalesced: false, key };
      } finally {
        if (inflight.get(key) === p) inflight.delete(key);
      }
    }

    return {
      buildKey: buildDsfTailCacheKey,
      get,
      set,
      has(key) {
        hydrateOnce();
        return entries.has(key);
      },
      delete(key) {
        hydrateOnce();
        const deleted = entries.delete(key);
        if (deleted) persistSnapshot();
        return deleted;
      },
      setHeaderInfo,
      getHeaderInfo,
      invalidateSource,
      clear() {
        hydrated = true;
        entries.clear();
        headerIndex.clear();
        if (storage && typeof storage.removeItem === 'function') {
          try { storage.removeItem(storageKey); } catch (_) {}
        }
      },
      coalesce,
      get size() {
        hydrateOnce();
        return entries.size;
      },
      getStats() {
        hydrateOnce();
        return {
          size: entries.size,
          headerIndexSize: headerIndex.size,
          maxEntries,
          inflightCount: inflight.size,
          ...stats
        };
      }
    };
  }

  let sharedDsfTailMetadataCacheInstance = null;
  function getSharedDsfTailMetadataCache() {
    if (!sharedDsfTailMetadataCacheInstance) {
      sharedDsfTailMetadataCacheInstance = createDsfTailMetadataCache();
    }
    return sharedDsfTailMetadataCacheInstance;
  }

  async function fetchDsfTailId3CoalescedAsync(source, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const src = source && typeof source === 'object' ? source : {};
    const url = String(src.url || opts.url || '').trim();
    const fileSize = Math.floor(Number(src.fileSize != null ? src.fileSize : (src.size != null ? src.size : opts.fileSize)) || 0);
    const metadataPointer = Math.floor(Number(src.metadataPointer != null ? src.metadataPointer : opts.metadataPointer) || 0);
    const cache = opts.cache && typeof opts.cache.coalesce === 'function'
      ? opts.cache
      : getSharedDsfTailMetadataCache();

    const key = buildDsfTailCacheKey(src, fileSize, metadataPointer);
    if (!key || fileSize <= 0 || metadataPointer <= 0 || metadataPointer >= fileSize) {
      return {
        valid: false,
        key: key || null,
        rangeHeader: null,
        fromCache: false,
        coalesced: false,
        metadata: null,
        error: 'invalid_dsf_tail_parameters'
      };
    }

    const maxSpan = Math.min(
      DSF_TAIL_MAX_RANGE_BYTES,
      Math.max(1024, Math.floor(Number(opts.maxTailBytes) || DSF_TAIL_DEFAULT_RANGE_BYTES))
    );
    const endByte = Math.min(fileSize - 1, metadataPointer + maxSpan - 1);
    const rangeHeader = `bytes=${metadataPointer}-${endByte}`;

    // Fast 0-RTT cache hit even before checking fetchFn!
    if (typeof cache.has === 'function' && cache.has(key)) {
      const immediateHit = cache.get(key);
      if (immediateHit !== null) {
        return {
          valid: Boolean(immediateHit && immediateHit.valid),
          key,
          rangeHeader,
          fromCache: true,
          coalesced: false,
          metadata: immediateHit,
          error: null
        };
      }
    }

    if (!url) {
      return {
        valid: false,
        key,
        rangeHeader,
        fromCache: false,
        coalesced: false,
        metadata: null,
        error: 'missing_dsf_url'
      };
    }

    const fetchFn = typeof opts.fetch === 'function' ? opts.fetch : (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) {
      return {
        valid: false,
        key,
        rangeHeader,
        fromCache: false,
        coalesced: false,
        metadata: null,
        error: 'fetch_unavailable'
      };
    }

    const coalescedRes = await cache.coalesce(key, async () => {
      let headers;
      if (typeof Headers === 'function' && opts.headers instanceof Headers) {
        headers = new Headers(opts.headers);
        headers.set('Range', rangeHeader);
      } else {
        headers = { ...(opts.headers || {}), Range: rangeHeader };
      }
      const req = { ...opts, method: 'GET', headers };
      delete req.cache;
      delete req.fetch;
      delete req.maxTailBytes;
      delete req.fileSize;
      delete req.metadataPointer;
      delete req.preampDb;

      const resp = await fetchFn(url, req);
      if (!resp || resp.status !== 206) {
        try { if (resp && resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
        const err = new Error(`DSF tail ID3 byte range unavailable (HTTP ${(resp && resp.status) || 'no response'}).`);
        err.status = (resp && resp.status) || 0;
        throw err;
      }

      const contentRange = readHeaderCaseInsensitive(resp.headers, 'content-range');
      if (contentRange) {
        const crMatch = contentRange.match(/^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i);
        if (
          !crMatch ||
          Number(crMatch[1]) !== metadataPointer ||
          Number(crMatch[2]) !== endByte ||
          (crMatch[3] !== '*' && Number(crMatch[3]) !== fileSize)
        ) {
          try { if (resp.body && typeof resp.body.cancel === 'function') resp.body.cancel(); } catch (_) {}
          throw new Error('Cloud provider returned a mismatched DSF Content-Range.');
        }
      }

      const bytes = await readResponseUint8BytesSafe(resp);
      if (bytes.byteLength === 0) {
        throw new Error('Cloud provider returned an empty DSF ID3 byte range.');
      }
      const parsed = extractDsfTailId3Metadata(bytes, { preampDb: opts.preampDb });
      return {
        ...parsed,
        rangeHeader,
        metadataPointer,
        fileSize,
        bytesRead: bytes.byteLength
      };
    });

    const meta = coalescedRes.metadata;
    return {
      valid: Boolean(meta && meta.valid),
      key,
      rangeHeader,
      fromCache: coalescedRes.fromCache,
      coalesced: coalescedRes.coalesced,
      metadata: meta,
      error: (meta && meta.error) || null
    };
  }

  function decodeUtf8SliceSafe(bytes, start, end) {
    const sub = bytes.subarray(start, end);
    if (typeof TextDecoder === 'function') {
      try {
        return new TextDecoder('utf-8').decode(sub).replace(/\0+$/g, '');
      } catch (_) {}
    }
    let out = '';
    for (let i = 0; i < sub.length; i += 8192) {
      out += String.fromCharCode.apply(null, Array.from(sub.subarray(i, Math.min(sub.length, i + 8192))));
    }
    try {
      return decodeURIComponent(escape(out)).replace(/\0+$/g, '');
    } catch (_) {
      return out.replace(/\0+$/g, '');
    }
  }

  function decodeBase64ToUint8Safe(b64) {
    const cleaned = String(b64 || '').replace(/\s+/g, '');
    if (!cleaned) return null;
    try {
      if (typeof atob === 'function') {
        const bin = atob(cleaned);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
        return out;
      }
      if (typeof Buffer === 'function') {
        return new Uint8Array(Buffer.from(cleaned, 'base64'));
      }
    } catch (_) {}
    return null;
  }

  function parseFlacPictureBytesSafe(bytes, off, len) {
    if (!bytes || off < 0 || len < 32 || off + len > bytes.byteLength) return null;
    const end = off + len;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = off;
    const pictureType = dv.getUint32(pos, false);
    pos += 4;
    if (pos + 4 > end) return null;
    const mimeLen = dv.getUint32(pos, false);
    pos += 4;
    if (mimeLen > 256 || pos + mimeLen + 4 > end) return null;
    const mimeRaw = decodeUtf8SliceSafe(bytes, pos, pos + mimeLen).trim() || 'image/jpeg';
    pos += mimeLen;
    const descLen = dv.getUint32(pos, false);
    pos += 4;
    if (descLen > 65536 || pos + descLen + 20 > end) return null;
    pos += descLen + 16; // width(4) + height(4) + depth(4) + colors(4)
    const dataLen = dv.getUint32(pos, false);
    pos += 4;
    if (dataLen <= 16 || dataLen > 8 * 1024 * 1024 || pos + dataLen > end) return null;
    const imgBytes = bytes.slice(pos, pos + dataLen);
    return {
      pictureType,
      isFront: pictureType === 3,
      picture: {
        format: mimeRaw,
        data: imgBytes
      }
    };
  }

  function parseFlacMetadataSafe(inputBuffer, options) {
    const empty = { valid: false, format: 'FLAC', lastBlockReached: false, nextBlockOffset: 0, truncatedBlockEnd: 0 };
    if (!inputBuffer) return empty;
    let bytes;
    if (inputBuffer instanceof Uint8Array) {
      bytes = inputBuffer;
    } else if (ArrayBuffer.isView(inputBuffer)) {
      bytes = new Uint8Array(inputBuffer.buffer, inputBuffer.byteOffset, inputBuffer.byteLength);
    } else if (inputBuffer instanceof ArrayBuffer) {
      bytes = new Uint8Array(inputBuffer);
    } else {
      return empty;
    }
    const len = bytes.byteLength;
    if (len < 42) return empty;

    let pos = 0;
    if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33 && len >= 14) {
      const flags = bytes[5];
      const tagSize = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
      pos = 10 + tagSize + ((flags & 0x10) ? 10 : 0);
    }
    if (pos + 4 > len) return empty;
    if (bytes[pos] !== 0x66 || bytes[pos + 1] !== 0x4c || bytes[pos + 2] !== 0x61 || bytes[pos + 3] !== 0x43) {
      return empty;
    }
    pos += 4;

    const result = {
      valid: true,
      format: 'FLAC',
      sampleRate: 0,
      bitDepth: 0,
      channels: 0,
      totalSamples: 0,
      durationSeconds: 0,
      title: '',
      artist: '',
      album: '',
      albumArtist: '',
      track: '',
      trackNumber: null,
      discNumber: null,
      year: null,
      genre: '',
      lyrics: '',
      picture: null,
      hasReplayGain: false,
      replayGainTrackGain: undefined,
      replayGainTrackPeak: undefined,
      replayGainAlbumGain: undefined,
      replayGainAlbumPeak: undefined,
      rawComments: {},
      lastBlockReached: false,
      nextBlockOffset: pos,
      truncatedBlockEnd: 0
    };

    const dv = new DataView(bytes.buffer, bytes.byteOffset, len);
    let fallbackPic = null;
    let frontPic = null;
    const vorbisComments = {};
    let blockGuard = 0;

    while (pos + 4 <= len && blockGuard < 128) {
      blockGuard++;
      const hdr = bytes[pos];
      const isLast = (hdr & 0x80) !== 0;
      const blockType = hdr & 0x7f;
      const blockLen = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
      const dataStart = pos + 4;
      const dataEnd = dataStart + blockLen;

      result.nextBlockOffset = pos;
      if (blockLen < 0 || dataEnd > len) {
        result.truncatedBlockEnd = dataEnd;
        break;
      }

      if (blockType === 0 && blockLen >= 34) {
        const b10 = bytes[dataStart + 10];
        const b11 = bytes[dataStart + 11];
        const b12 = bytes[dataStart + 12];
        const b13 = bytes[dataStart + 13];
        const b14 = bytes[dataStart + 14];
        const b15 = bytes[dataStart + 15];
        const b16 = bytes[dataStart + 16];
        const b17 = bytes[dataStart + 17];
        result.sampleRate = ((b10 & 0xff) << 12) | ((b11 & 0xff) << 4) | ((b12 & 0xf0) >>> 4);
        result.channels = ((b12 >>> 1) & 0x07) + 1;
        result.bitDepth = (((b12 & 0x01) << 4) | ((b13 & 0xf0) >>> 4)) + 1;
        const hi4 = b13 & 0x0f;
        const lo32 = (((b14 & 0xff) * 16777216) + (((b15 & 0xff) << 16) | ((b16 & 0xff) << 8) | (b17 & 0xff))) >>> 0;
        result.totalSamples = (hi4 * 4294967296) + lo32;
        if (result.sampleRate > 0 && result.totalSamples > 0) {
          result.durationSeconds = result.totalSamples / result.sampleRate;
        }
      } else if (blockType === 4 && blockLen >= 8) {
        let vp = dataStart;
        const vendorLen = dv.getUint32(vp, true);
        vp += 4;
        if (vp + vendorLen + 4 <= dataEnd) {
          vp += vendorLen;
          const count = dv.getUint32(vp, true);
          vp += 4;
          for (let i = 0; i < count && vp + 4 <= dataEnd; i++) {
            const itemLen = dv.getUint32(vp, true);
            vp += 4;
            if (vp + itemLen > dataEnd) break;
            const entry = decodeUtf8SliceSafe(bytes, vp, vp + itemLen);
            vp += itemLen;
            const eq = entry.indexOf('=');
            if (eq > 0) {
              const rawKey = entry.slice(0, eq).trim().toUpperCase();
              const val = entry.slice(eq + 1).trim();
              if (rawKey === 'METADATA_BLOCK_PICTURE') {
                if (!frontPic && val) {
                  const picBytes = decodeBase64ToUint8Safe(val);
                  if (picBytes) {
                    const parsedPic = parseFlacPictureBytesSafe(picBytes, 0, picBytes.byteLength);
                    if (parsedPic) {
                      if (parsedPic.isFront) frontPic = parsedPic.picture;
                      else if (!fallbackPic) fallbackPic = parsedPic.picture;
                    }
                  }
                }
              } else {
                vorbisComments[rawKey] = val;
                if (!result.rawComments[rawKey]) result.rawComments[rawKey] = val;
              }
            }
          }
        }
      } else if (blockType === 6 && blockLen >= 32) {
        const parsedPic = parseFlacPictureBytesSafe(bytes, dataStart, blockLen);
        if (parsedPic) {
          if (parsedPic.isFront) frontPic = parsedPic.picture;
          else if (!fallbackPic) fallbackPic = parsedPic.picture;
        }
      }

      pos = dataEnd;
      result.nextBlockOffset = pos;
      if (isLast) {
        result.lastBlockReached = true;
        break;
      }
    }

    if (vorbisComments.TITLE) result.title = vorbisComments.TITLE;
    if (vorbisComments.ARTIST) result.artist = vorbisComments.ARTIST;
    else if (vorbisComments.PERFORMER) result.artist = vorbisComments.PERFORMER;
    if (vorbisComments.ALBUM) result.album = vorbisComments.ALBUM;
    if (vorbisComments.ALBUMARTIST) result.albumArtist = vorbisComments.ALBUMARTIST;
    else if (vorbisComments['ALBUM ARTIST']) result.albumArtist = vorbisComments['ALBUM ARTIST'];
    if (vorbisComments.TRACKNUMBER) {
      result.track = vorbisComments.TRACKNUMBER;
      const tn = parseInt(String(vorbisComments.TRACKNUMBER).split('/')[0], 10);
      if (Number.isFinite(tn) && tn > 0) result.trackNumber = tn;
    } else if (vorbisComments.TRACK) {
      result.track = vorbisComments.TRACK;
      const tn = parseInt(String(vorbisComments.TRACK).split('/')[0], 10);
      if (Number.isFinite(tn) && tn > 0) result.trackNumber = tn;
    }
    if (vorbisComments.DISCNUMBER || vorbisComments.DISC) {
      const dn = parseInt(String(vorbisComments.DISCNUMBER || vorbisComments.DISC).split('/')[0], 10);
      if (Number.isFinite(dn) && dn > 0) result.discNumber = dn;
    }
    if (vorbisComments.DATE || vorbisComments.YEAR) {
      const ym = /\b(\d{4})\b/.exec(String(vorbisComments.DATE || vorbisComments.YEAR));
      if (ym) result.year = parseInt(ym[1], 10);
    }
    if (vorbisComments.GENRE) result.genre = vorbisComments.GENRE;
    if (vorbisComments.LYRICS || vorbisComments.UNSYNCEDLYRICS) {
      result.lyrics = vorbisComments.LYRICS || vorbisComments.UNSYNCEDLYRICS;
    }

    const rg = parseReplayGain(vorbisComments);
    if (rg && rg.hasReplayGain) {
      result.hasReplayGain = true;
      if (rg.hasTrackGain) result.replayGainTrackGain = rg.trackGain;
      result.replayGainTrackPeak = rg.trackPeak;
      if (rg.hasAlbumGain) result.replayGainAlbumGain = rg.albumGain;
      result.replayGainAlbumPeak = rg.albumPeak;
    }
    if (frontPic || fallbackPic) {
      result.picture = frontPic || fallbackPic;
    }
    if (options && options.includeComments === false) {
      delete result.rawComments;
    }
    return result;
  }

  function isDiscSubfolderName(name) {
    return parseDiscSubfolderInfo(name).isDiscFolder;
  }

  function resolveFolderCoverWithDiscFallback(coverMap, dirPath) {
    if (!coverMap) return null;
    const normDir = String(dirPath || '').replace(/\\/g, '/').replace(/\/+$/, '');
    const readMap = function (key) {
      if (typeof coverMap.get === 'function') {
        return coverMap.has(key) ? coverMap.get(key) : null;
      }
      return Object.prototype.hasOwnProperty.call(coverMap, key) ? coverMap[key] : null;
    };
    const exact = readMap(normDir);
    if (exact) return exact;
    if (!normDir) return null;
    const slash = normDir.lastIndexOf('/');
    const leaf = slash >= 0 ? normDir.slice(slash + 1) : normDir;
    if (!isDiscSubfolderName(leaf)) return null;
    const parentDir = slash > 0 ? normDir.slice(0, slash) : '';
    return readMap(parentDir) || null;
  }

  function isSkippableLocalDirectoryName(name) {
    const clean = String(name || '').trim();
    if (!clean) return true;
    if (clean.charAt(0) === '.') return true;
    const lower = clean.toLowerCase();
    return (
      lower === '$recycle.bin' ||
      lower === 'system volume information' ||
      lower === '@eadir' ||
      lower === '__macosx' ||
      lower === 'node_modules' ||
      lower === 'thumbs.db' ||
      lower === 'lost+found'
    );
  }

  return {UNKNOWN_ARTIST, UNKNOWN_ALBUM, normalizeSearchKey: metadataKey, parseFilenameMetadata, resolveTrackMetadata, normalizeAudioBlob, fetchAudioBlob, fetchAudioFirstSlice, FIRST_SLICE_BYTES, flacFirstFrameOffset, FIRST_SLICE_FRAME_ALLOWANCE_BYTES, FIRST_SLICE_MAX_BYTES, fetchAudioRetryDelayMs, isFetchAudioRetryable, trackMetadata, historyTrackKey, metadataOptions, filterTracks, groupTracks, compareTrackQuality, groupTrackVersions, parseLyrics, parseKaraokeWords, lyricWordAt, lyricLineAt, shouldScrollLyricIntoView, parseCloudConfig, PRELOAD_LEAD_SECONDS, shouldPreloadNext, clampSeekTime, CROSSFADE_MAX_SECONDS, crossfadeGains, calculateCrossfadeGains, CROSSFADE_CURVE_PROFILES, formatCrossfadeSummary, clampCrossfadeSeconds, shouldAutoCrossfade, resolveEffectiveTrackTiming, MAX_CLOUD_CATALOG_ENTRIES, pruneCatalogEntries, MAX_CATALOG_COVER_TOTAL_CHARS, capCatalogCovers, prepareRestoredCatalog, FIRST_SLICE_CACHE_MAX_ENTRIES, FIRST_SLICE_CACHE_MAX_BYTES, DSD_FIRST_SLICE_CACHE_MAX_BYTES, sliceCacheMetaMatches, pruneSliceCacheEntries, peakRmsFromTimeDomain, queueDisplayOrder, clampBalance, formatBalance, CROSSFEED_CUTOFF_HZ, CROSSFEED_DELAY_S, CROSSFEED_MAX_GAIN, clampCrossfeed, crossfeedCrossGain, formatCrossfeed, computeSignalPath, selectRoonRadioTrack, extractDominantColors, parseReplayGain, computeReplayGainMultiplier, formatReplayGain, summarizeAlbum, formatAlbumDuration, DEFAULT_SLEEP_FADEOUT_MS, calculateSleepFadeGain, formatSleepRemaining, formatSleepCountdownCompact, calculateAlbumRemainingSeconds, extendSleepTimer, calculateAdaptiveSleepStage, isOnlineState, formatNetworkStatus, canPlayOffline, TONE_BASS_FREQ_HZ, TONE_TREBLE_FREQ_HZ, TONE_GAIN_MIN_DB, TONE_GAIN_MAX_DB, clampToneGain, formatToneGain, formatToneSummary, generateWaveformPeaks, renderWaveformCanvas, calculateHoverSeekFraction, calculateHoverSeekTime, formatHoverTime, formatWaveformStatus, generatePinkNoiseBuffer, generateBrownNoiseBuffer, generateCampfireCrackleBuffer, createAmbientChannel, clampAmbientVolume, formatAmbientVolume, formatAmbientSummary, createZoneModel, formatRoonThreeLine, parseRoonCoreEndpoint, createRoonMooMessage, parseRoonMooMessage, formatRoonZoneStatus, filterTracksByFocus, countFocusCategories, formatFocusBadge, computeRoonSignalLed, buildRoonSignalPathStages, AUTOEQ_PROFILES, getAutoEqProfile, listAutoEqProfiles, calculateAutoEqPreamp, formatAutoEqProfile, clampPhaseInvert, formatPhaseInvert, cleanSearchQuery, generateDeterministicWaveform, parseCueSheet, evaluateSmartPlaylist, clampRating, formatRating, calculateDynamicRange, formatDynamicRange, calculateBufferLookahead, formatBufferLookahead, calculateGaplessReadiness, buildSubsonicUrl, parseSubsonicSong, extractDecade, filterTracksByDecade, isScrobbleEligible, buildListenBrainzPayload, buildJellyfinUrl, parseJellyfinItem, groupTracksByAlbumArtist, calculatePlaybackRate, buildBlackCandyAuthHeader, buildBlackCandyUrl, parseBlackCandySong, parseLrcWithOffsetAndTags, smartQueuePlayNext, smartQueueAppend, smartQueueReorder, reorderQueueByIds, savePlaybackSession, restorePlaybackSession, formatResumePrompt, LIMITER_PROFILES, getLimiterProfile, applyLimiterParams, formatLimiterSummary, VISUALIZER_THEMES, getVisualizerTheme, cycleVisualizerTheme, updateVisualizerPeaks, renderVisualizerSpectrum, matchSearchQuery, scoreSearchMatch, highlightSearchMatch, SEARCH_HISTORY_KEY, getSearchHistory, addSearchHistory, clearSearchHistory, formatStorageBytes, formatIndexedDbAuditStatus, getStorageEstimate, auditOfflineStorage, getOfflineTrackList, shouldPreloadTrack, getNextPlayableTrack, calculateAudioEnergyBands, AMBIENT_STAGE_MODES, calculateAmbientPulseTransform, formatAmbientStageSummary, resolveCuePlaybackWindow, calculateTrackPlaybackPosition, calculateSeekTargetTime, resolveMediaSessionPositionState, GENRE_MOOD_DEFINITIONS, detectTrackMoodAndGenre, groupTracksByGenreMood, STORAGE_TIERS, categorizeStorageItem, calculateStorageTierMetrics, auditMemoryLeaks, pruneUnreferencedObjectUrls, formatMemoryAuditSummary, STANDARD_EQ_FREQUENCIES, sanitizeBiquadFilterParams, calculateBiquadFrequencyResponse, calculateCombinedEqCurve, formatEqCurveSummary, calculateStereoPhaseCorrelation, calculateStereoSoundstageWidth, formatStereoCorrelationBadge, calculateLyricsOffsetTime, clampLyricsOffset, formatLyricsOffset, calculateLyricsLineOpacity, calculateAdaptiveCacheLimits, computeLruCacheEviction, formatCacheTelemetry, evaluateStorageHealth, calculateInterSamplePeak, calculateTruePeakHeadroom, formatTruePeakBadge, calculateSwipeGesture, calculateSpringTransform, formatSwipeHint, renderVisualizerOscilloscope, calculateQueueMetrics, formatQueueSummaryBadge, calculateLyricWordProgress, generateLrcExportContent, exportAppConfiguration, validateAndParseConfiguration, mergeRestoredConfiguration, calculateAudioMemoryFootprint, ROOM_ACOUSTIC_PROFILES, getRoomAcousticProfile, listRoomAcousticProfiles, clampAcousticWet, calculateAcousticWetDry, formatAcousticSummary, generateImpulseResponse, calculateVuBallistics, cycleVisualizerMode, formatVisualizerMode, renderVisualizerVuMeter, scheduleMultiTrackPreload, defragmentCacheDatabase, calculatePreloadReadiness, formatPreloadReadinessBadge, PARAMETRIC_EQ_PRESETS, getParametricEqPreset, listParametricEqPresets, calculatePresetAutoPreamp, formatParametricEqSummary, hexToRgba, calculateVisualizerStrobe, renderVisualizerBackdropGlow, formatVisualizerThemeSummary, resolveAlbumPlaybackQueue, resolveNextSequentialTrack, shouldEnforceSequentialPlayback, formatPlaybackContextSummary, buildShareablePlaylistPayload, encodeShareablePlaylistLink, parseShareablePlaylistPayload, matchPlaylistWithLibrary, exportPlaylistM3u8, parseM3u8Playlist, calculateAudioChunkRanges, shouldCacheAudioStream, formatStreamChunkStatus, buildServiceWorkerCacheManifest, SUB_BASS_PUNCH_PROFILES, getSubBassPunchProfile, calculateSubBassPunchParams, formatSubBassPunchSummary, calculateLowFrequencyTransientDecay, calculateThermalBallistics, formatThermalBallisticsBadge, calculateSoundstageAcousticVectors, formatSoundstageVectorsSummary, renderAcousticSoundstageCanvas, ACOUSTIC_TAG_TAXONOMY, autoTagTrackAcoustics, CONTEXTUAL_PLAYLIST_PRESETS, recommendContextualPlaylist, formatContextualRecommendationBadge, calculateNetworkThroughputAdaptiveProfile, calculateThrottlingBackoff, evaluateLookaheadBufferPipeline, formatLookaheadPipelineTelemetry, LOUDNESS_STANDARDS, getLoudnessStandard, listLoudnessStandards, calculateTruePeakAutoGuard, estimateLoudnessLUFS, calculateDynamicReplayGain, formatDynamicReplayGainSummary, STAGE_AURA_PRESETS, getStageAuraPreset, listStageAuraPresets, calculateMultiBandStrobe, renderMultiBandAmbientAura, formatMultiBandAuraSummary, cleanLyricsSearchKey, calculateStringSimilarity, scoreLyricsCandidateMatch, normalizeAndSanitizeLrc, createLyricsVaultEntry, validateLyricsVaultEntry, formatLyricsVaultTelemetry, scheduleQueueLyricsPreload, FORMAT_CODES, REVERSE_FORMAT_CODES, SOURCE_CODES, REVERSE_SOURCE_CODES, compressLibraryTrackIndex, decompressLibraryTrackIndex, buildLibraryInvertedIndex, queryInvertedIndex, batchProcessLibraryScan, evaluateLibraryIndexHealth, formatLibraryIndexHealthReport, CROSSFEED_PRESETS, getCrossfeedPreset, listCrossfeedPresets, calculateCrossfeedMatrixParams, formatCrossfeedMatrixSummary, calculateAdaptiveRoomWetDry, calculateLogarithmicFrequencyBins, calculateBallisticSpectrumDynamics, calculateBeatStrobeChromaticAura, BPM_TEMPO_TIERS, getTempoTier, estimateTrackBpmFromEnergyHistory, formatTempoEnergyBadge, sequenceHarmonicBpmQueue, filterTracksByBpmTier, computeLibraryDifferentialDelta, mergeDifferentialCatalog, formatDifferentialSyncTelemetry, estimateOfflineStorageAvailability, formatStorageCapacityForecast, TUBE_EMULATION_PROFILES, getTubeEmulationProfile, listTubeEmulationProfiles, generateTubeTransferCurve, formatTubeEmulationSummary, calculateMiniHudScrubFraction, calculateMiniHudScrubTime, renderMiniHudWaveformScrubber, calculateVuGravityBallistics, formatVuBallisticsTelemetry, calculateSonicSimilarityScore, generateSonicFlowQueue, formatSonicFlowBadge, filterTracksBySonicRange, evaluateAudioMemoryBudget, compressChunkMetadataMap, decompressChunkMetadataMap, formatAudioMemoryBudgetTelemetry, DSD_ULTRASONIC_FILTERS, getDsdUltrasonicFilter, listDsdUltrasonicFilters, calculateUltrasonicFilterResponse, formatDsdUltrasonicFilterTelemetry, calculateSpatialVectorSpectrogram, formatSpatialVectorTelemetry, renderSpatialVectorCanvas, calculateTrackEngagementRating, categorizeFavoritesByMoodQuality, formatTrackEngagementTelemetry, calculatePrefetchPriorityScore, evaluateCachePipelineConcurrency, scheduleOfflineQueuePrefetch, formatPrefetchQueueTelemetry, computePrefetchBackoffDelayMs, shouldYieldBackgroundPrefetch, SUB_BASS_PHASE_PROFILES, getSubBassPhaseProfile, listSubBassPhaseProfiles, calculateSubBassPhaseParams, generateBassExciterTransferCurve, formatSubBassPhaseTelemetry, POLAR_RADAR_MODES, getPolarRadarMode, calculatePolarRadarSoundstage, formatPolarRadarTelemetry, renderPolarRadarCanvas, createOptimisticTrackState, formatSelectionLatency, canStartInstantPlayback, scheduleNonBlockingTask, buildAlbumKey, propagateAlbumCovers, resolveTrackCover, extractFolderArtCandidates, extractTrackDirectory, instantResolveTrackCover, instantPropagateCovers, createFiioTrack, buildFiioCoverUrl, inferFiioFolderMetadata, enrichFiioTrackMetadata, parseFiioScanResults, isFiioDapEnvironment, getFiioDapMode, formatFiioScanTelemetry, parseCloudAuthTokenInput, diagnoseCloudAuthError, buildTrackAnnotationKey, normalizeTrackAnnotation, formatAnnotationSummary, mergeTrackAnnotations, filterTracksByAnnotationQuery, safeRevokeObjectUrlRegistry, createAbortableTrackLoader, validateBinaryAudioHeaderBounds, computeLrclibRetryDelayMs, parseLyricsfileYaml, serializeLyricsfileYaml, findActiveLyricStateBinary, createZeroAllocFrameScratchpad, parseSafeAudioContainerMetadata, parseAudioBinaryHeaderSafe: parseSafeAudioContainerMetadata, probeMp4TailMoovRangeAsync, applyMp4SliceMetadataToTrack, extractDsfTailId3Metadata, buildDsfTailCacheKey, createDsfTailMetadataCache, getSharedDsfTailMetadataCache, fetchDsfTailId3CoalescedAsync, computeAudioFingerprint64k, computeAudioFingerprint64kAsync, computeFastFingerprintKey, createFingerprintLyricsCacheStore, createProactiveOAuthTokenRefreshScheduler, isEditableKeyboardTarget, resolvePlayerKeyboardShortcut, validateAndClampAudioGraphParams, reconcileAudioNodeGraphForSampleRate, verifyLrclibPowTarget, solveLrclibChallengeSync, solveLrclibChallengeAsync, reconcileLyricDurationWithAudio, buildLrclibPublishPayload, createTypedLyricBufferPool, createTypedLyricSegmentIndex, createAbortableSequentialRequestQueue, computeCrc32Hex, normalizeSpecialConfigNumber, canonicalizeConfigPayloadSafe, signConfigurationBundle, verifyConfigurationBundle, createStreamingCrc32Hasher, createStreamingSha256Hasher, createStreamingDualIntegrityHasher, computeChunkedBackupIntegrityAsync, signConfigurationBundleAsync, verifyConfigurationBundleAsync, createAdaptiveCanvasRenderGovernor, createVisualizerFpsMonitor, formatVisualizerRenderTelemetry, parseSafeMp4AlacBoxMetadata, parseAppleSoundCheckItunNorm, parseMp4IlstMetadataSafe, computeAntiClippingLinearGain, extractBinaryReplayGainTags, decodeRva2FramePayload, readHeadSlice64kZeroCopy, computeSourceFingerprint64kAsync, readHeadSliceReplayGainAndFingerprintAsync, FINGERPRINT_PRIORITY_TIERS, calculateFingerprintPriorityScore, createPrioritizedFingerprintQueue, formatFingerprintQueueTelemetry, createResilientIndexedDbManager, createCrossTabCacheSync, normalizeCustomKeymapConfig, exportCustomKeymapBundle, importCustomKeymapBundle, createShortcutPreferenceCache, computeMediaSessionSeekOffset, createMultiProviderSessionVault, formatSessionVaultExpiry, formatSessionVaultColdStartAction, buildSessionVaultDiagnostics, createSessionVaultRefreshCoordinator, synthesizeSampleRateInvariantImpulseResponse, reconcileConvolverImpulseForSampleRate, computeBiquadCoefficientsCookbook, evaluateParametricEqResponseCurve, createPreallocatedPowAsciiScratchpad, createLrclibPowWorkerRunner, estimatePowTargetExpectedHashes, formatPowProgressStatus, createPowProgressController, classifyLyricVocalRole, resolveMultiVoiceLyricLanes, getSharedLyricSegmentCoordinator, createPreloadLifecycleController, parseOrderNumber, extractDiscAndTrackFromPath, getTrackOrderInfo, compareAlbumTracks, sortAlbumTracks, parseFlacMetadataSafe, scoreFolderCoverFilename, primaryArtistName, isCompilationArtistName, resolveTrackCollectionArtist, buildLibraryCollections, isDiscSubfolderName, parseDiscSubfolderInfo, stripAlbumDiscSuffix, decodeSafDocRelativePath, resolveFolderCoverWithDiscFallback, isSkippableLocalDirectoryName, FETCH_AUDIO_SLICE_TIMEOUT_MS, FETCH_AUDIO_FULL_TIMEOUT_MS, FETCH_AUDIO_TAIL_PROBE_TIMEOUT_MS, stableFavoriteKey, isTrackInFavorites, buildStableTrackRef, matchTrackByStableRef, deduplicateCatalogCovers, resolveM3uRelativePath, setM3uMatchHints};
});



