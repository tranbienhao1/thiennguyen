const base = require('@playwright/test');

function attachPageEvidence(page, evidence) {
  const expectedThirdPartyResponses = [];
  function isExpectedThirdPartyMetadataUrl(rawUrl) {
    try {
      const url = new URL(rawUrl);
      const host = url.hostname.toLowerCase();
      return (host === 'itunes.apple.com' && url.pathname === '/search') ||
        ((host === 'vi.wikipedia.org' || host === 'en.wikipedia.org') && url.pathname.indexOf('/api/rest_v1/page/summary/') === 0);
    } catch (_) {
      return false;
    }
  }
  function isExpectedGisBrowserWarning(text) {
    return text === 'Cross-Origin-Opener-Policy policy would block the window.closed call.' ||
      text === 'Cross-Origin-Opener-Policy policy would block the window.postMessage call.' ||
      text === 'Permissions policy violation: unload is not allowed in this document.';
  }
  page.on('console', message => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (isExpectedGisBrowserWarning(text) && (page.url().indexOf('accounts.google.com') >= 0 || text.indexOf('window.closed') >= 0)) {
      evidence.expectedConsoleErrors.push({ text, url: page.url(), reason: 'Google GIS popup browser warning' });
      return;
    }
    const genericResourceFailure = /^Failed to load resource: the server responded with a status of (403|404|429|503) \(\)$/i.test(text);
    if (genericResourceFailure && expectedThirdPartyResponses.length) {
      const first = expectedThirdPartyResponses.shift();
      evidence.expectedConsoleErrors.push({ text, url: first });
      return;
    }
    evidence.consoleErrors.push({ text, url: page.url() });
  });
  page.on('pageerror', error => {
    evidence.pageErrors.push({ message: error.message, stack: error.stack || '', url: page.url() });
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      const detail = { status: response.status(), url: response.url(), method: response.request().method() };
      if (isExpectedThirdPartyMetadataUrl(response.url())) {
        evidence.expectedHttpErrors.push(detail);
        expectedThirdPartyResponses.push(response.url());
      } else {
        evidence.httpErrors.push(detail);
      }
    }
  });
  page.on('requestfailed', request => {
    evidence.requestFailures.push({ url: request.url(), method: request.method(), failure: request.failure()?.errorText || 'unknown' });
  });
}

const test = base.test.extend({
  evidence: async ({ page, context }, use, testInfo) => {
    const evidence = {
      observedAt: new Date().toISOString(),
      consoleErrors: [],
      expectedConsoleErrors: [],
      pageErrors: [],
      httpErrors: [],
      expectedHttpErrors: [],
      requestFailures: []
    };
    attachPageEvidence(page, evidence);
    context.on('page', popup => attachPageEvidence(popup, evidence));
    await use(evidence);
    await testInfo.attach('browser-evidence', {
      body: JSON.stringify(evidence, null, 2),
      contentType: 'application/json'
    });
  }
});

const { expect } = base;

function assertBrowserClean(evidence, label) {
  expect(evidence.consoleErrors, `${label}: console.error`).toEqual([]);
  expect(evidence.pageErrors, `${label}: pageerror`).toEqual([]);
  expect(evidence.httpErrors, `${label}: HTTP responses >= 400`).toEqual([]);
  expect(evidence.requestFailures, `${label}: failed network requests`).toEqual([]);
}

async function assertUsable(locator, label) {
  await expect(locator, `${label}: visible`).toBeVisible();
  await expect(locator, `${label}: enabled`).toBeEnabled();
  const box = await locator.boundingBox();
  expect(box, `${label}: has a clickable box`).not.toBeNull();
  expect(box.width, `${label}: width`).toBeGreaterThan(0);
  expect(box.height, `${label}: height`).toBeGreaterThan(0);
}

module.exports = { test, expect, assertBrowserClean, assertUsable };

