const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../content.js'), 'utf8');

function extractFunction(name) {
  const marker = `  function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `missing function ${name}`);
  const nextMarker = '\n  function ';
  let end = source.indexOf(nextMarker, start + marker.length);
  if (end < 0) {
    end = source.indexOf('\n\n  void start();', start);
  }
  assert.ok(end > start, `missing end for function ${name}`);
  return source.slice(start, end);
}

function createHarness({ scrollY = 0, feedRoute = true, readerEnabled = true, readerActive = true, drawerOpen = false, layoutTransitionInProgress = false, activeDetailStatusId = '', activeDetailImagePreviewController = null, reducedMotion = false } = {}) {
  const button = {
    dataset: { visible: 'false' },
    attributes: {},
    tabIndex: -1,
    blurred: false,
    setAttribute(k, v) { this.attributes[k] = String(v); },
    blur() { this.blurred = true; }
  };
  const root = {
    querySelector(sel) {
      return sel === '[data-reader-back-to-top]' ? button : null;
    }
  };
  const scrollCalls = [];
  const state = {
    feedRoute,
    readerEnabled,
    readerActive,
    drawerOpen,
    layoutTransitionInProgress,
    activeDetailStatusId,
    activeDetailImagePreviewController
  };
  const context = vm.createContext({
    BACK_TO_TOP_THRESHOLD_PX: 480,
    isFeedRoute: () => state.feedRoute,
    get settings() { return { readerEnabled: state.readerEnabled }; },
    get readerActive() { return state.readerActive; },
    get drawerOpen() { return state.drawerOpen; },
    get layoutTransitionInProgress() { return state.layoutTransitionInProgress; },
    get activeDetailStatusId() { return state.activeDetailStatusId; },
    get activeDetailImagePreviewController() { return state.activeDetailImagePreviewController; },
    getControls: () => ({ root, backToTopButton: button }),
    document: { activeElement: button, documentElement: { scrollTop: scrollY }, body: { scrollTop: 0 } },
    window: {
      scrollY,
      pageYOffset: scrollY,
      matchMedia: () => ({ matches: reducedMotion }),
      scrollTo(opts) { scrollCalls.push({ ...opts }); }
    }
  });
  for (const fn of ['getPageScrollTop', 'shouldShowBackToTop', 'updateBackToTopState', 'scrollPageToTop']) {
    vm.runInContext(extractFunction(fn), context);
  }
  return { context, button, state, scrollCalls };
}

test('back-to-top stays hidden below threshold and shows past threshold', () => {
  const h = createHarness({ scrollY: 479 });
  h.context.updateBackToTopState();
  assert.equal(h.button.dataset.visible, 'false');
  assert.equal(h.button.tabIndex, -1);
  assert.equal(h.button.blurred, true);

  h.context.window.scrollY = 480;
  h.context.window.pageYOffset = 480;
  h.context.updateBackToTopState();
  assert.equal(h.button.dataset.visible, 'true');
  assert.equal(h.button.tabIndex, 0);
});

test('back-to-top hides when drawer, detail, preview, or non-feed route is active', () => {
  for (const patch of [
    { feedRoute: false },
    { readerEnabled: false },
    { readerActive: false },
    { drawerOpen: true },
    { layoutTransitionInProgress: true },
    { activeDetailStatusId: '123' },
    { activeDetailImagePreviewController: {} }
  ]) {
    const h = createHarness({ scrollY: 900, ...patch });
    h.context.updateBackToTopState();
    assert.equal(h.button.dataset.visible, 'false');
    assert.equal(h.button.attributes['aria-hidden'], 'true');
  }
});

test('scrollPageToTop uses smooth scroll by default and auto under reduced motion', () => {
  const h = createHarness({ scrollY: 1200, reducedMotion: false });
  h.context.scrollPageToTop();
  assert.deepEqual(h.scrollCalls, [{ top: 0, left: 0, behavior: 'smooth' }]);

  const hReduced = createHarness({ scrollY: 1200, reducedMotion: true });
  hReduced.context.scrollPageToTop();
  assert.deepEqual(hReduced.scrollCalls, [{ top: 0, left: 0, behavior: 'auto' }]);
});
