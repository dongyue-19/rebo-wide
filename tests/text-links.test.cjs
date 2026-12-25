const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require.resolve('../content.js'), 'utf8');

function section(start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.ok(from >= 0 && to > from, `missing section ${start} .. ${end}`);
  return source.slice(from, to);
}

function createContainer() {
  return {
    childNodes: [],
    get textContent() {
      return this.childNodes.map((node) => (typeof node === 'string' ? node : node.textContent || '')).join('');
    },
    append(...nodes) {
      this.childNodes.push(...nodes);
    }
  };
}

function harness() {
  const context = vm.createContext({
    URL,
    window: { location: { origin: 'https://weibo.com', href: 'https://weibo.com/' } },
    getProfileUrl: () => '',
    isWeiboImageLink: () => false,
    createCommentImagePreview: () => ({ type: 'image-preview' }),
    getCommentEmoji: (token) => (token === '[微笑]' ? { src: 'https://face.t.sinajs.cn/smile.png' } : null),
    createRichEmoji: (src, alt) => ({ tagName: 'IMG', src, alt, textContent: '' }),
    createRichLink: (href, textContent = '') => ({ tagName: 'A', href, textContent })
  });
  vm.runInContext(
    [
      section('  function getSafeLinkHref(', '  function getRichTextAnchorInfo('),
      section('  function getMentionProfiles(', '  function appendRichStatusText(')
    ].join('\n'),
    context
  );
  return context;
}

test('plain-text short URL stops before Chinese punctuation and text', () => {
  const h = harness();
  const container = createContainer();
  const text = '关于“资本家宁愿把牛奶倒掉也不给穷人喝”在中文互联网已经有不少介绍，比如这篇文章：http://t.cn/AXQDirbF。而“白宫把奶酪免费发给穷人吃”是这样的';

  h.appendPlainTextWithLinks(container, text);

  const links = container.childNodes.filter((node) => node?.tagName === 'A');
  assert.equal(links.length, 1);
  assert.equal(links[0].href, 'http://t.cn/AXQDirbF');
  assert.equal(links[0].textContent, 'http://t.cn/AXQDirbF');
  assert.equal(
    container.childNodes.at(-1),
    '。而“白宫把奶酪免费发给穷人吃”是这样的'
  );
});

test('short URL matches url_struct across http/https and prevents duplicate trailing 网页链接', () => {
  const h = harness();
  const container = createContainer();
  const status = {
    url_struct: [
      {
        short_url: 'https://t.cn/AXQDirbF',
        long_url: 'https://example.com/milk-article',
        url_title: '网页链接'
      }
    ]
  };
  const linkContext = h.createStatusLinkContext(status);
  const text = '比如这篇文章：http://t.cn/AXQDirbF。而“白宫把奶酪免费发给穷人吃”是这样的';

  h.appendPlainTextWithLinks(container, text, false, null, status, linkContext);
  h.appendUnrenderedStatusLinks(container, linkContext);

  const links = container.childNodes.filter((node) => node?.tagName === 'A');
  assert.equal(links.length, 1);
  assert.equal(links[0].href, 'https://example.com/milk-article');
  assert.equal(links[0].textContent, '网页链接');
  assert.equal(container.textContent, '比如这篇文章：网页链接。而“白宫把奶酪免费发给穷人吃”是这样的');
});

test('URL trims trailing ASCII punctuation and unbalanced parentheses while preserving balanced ones', () => {
  const h = harness();
  const container = createContainer();

  h.appendPlainTextWithLinks(container, '见 (https://example.com/wiki/Milk_(1930)). 以及 HTTP://t.cn/AbC123, 后续');

  const links = container.childNodes.filter((node) => node?.tagName === 'A');
  assert.deepEqual(
    links.map((link) => ({ href: link.href, text: link.textContent })),
    [
      { href: 'https://example.com/wiki/Milk_(1930)', text: 'https://example.com/wiki/Milk_(1930)' },
      { href: 'http://t.cn/AbC123', text: 'HTTP://t.cn/AbC123' }
    ]
  );
  assert.equal(container.textContent, '见 (https://example.com/wiki/Milk_(1930)). 以及 HTTP://t.cn/AbC123, 后续');
});

test('URL does not swallow adjacent Weibo hashtag or emoji tokens', () => {
  const h = harness();
  const container = createContainer();

  h.appendPlainTextWithLinks(container, '看这里http://t.cn/AXQDirbF#历史科普#[微笑]');

  const links = container.childNodes.filter((node) => node?.tagName === 'A');
  const emojis = container.childNodes.filter((node) => node?.tagName === 'IMG');
  assert.equal(links.length, 2);
  assert.equal(links[0].href, 'http://t.cn/AXQDirbF');
  assert.equal(links[1].textContent, '#历史科普#');
  assert.equal(emojis.length, 1);
  assert.equal(emojis[0].alt, '[微笑]');
});

test('stripPlainTextUrls preserves trailing Chinese punctuation and text for video posts', () => {
  const h = harness();
  assert.equal(
    h.stripPlainTextUrls('看这个视频：http://t.cn/AXQDirbF。后面还有正文'),
    '看这个视频：。后面还有正文'
  );
});

test('repost does not append unrendered 网页链接 carried over from retweeted_status', () => {
  const h = harness();
  const repostContainer = createContainer();
  const originalStatus = {
    text_raw: '原博附带链接：http://t.cn/AXQDirbF',
    url_struct: [
      {
        short_url: 'http://t.cn/AXQDirbF',
        long_url: 'https://example.com/milk-article',
        url_title: '网页链接'
      }
    ]
  };
  const repostStatus = {
    text_raw: '说得很有道理',
    url_struct: originalStatus.url_struct,
    retweeted_status: originalStatus
  };

  const repostContext = h.createStatusLinkContext(repostStatus);
  h.appendPlainTextWithLinks(repostContainer, repostStatus.text_raw, false, null, repostStatus, repostContext);
  h.appendUnrenderedStatusLinks(repostContainer, repostContext);

  assert.equal(repostContainer.childNodes.filter((node) => node?.tagName === 'A').length, 0);
  assert.equal(repostContainer.textContent, '说得很有道理');

  const originalContainer = createContainer();
  const originalContext = h.createStatusLinkContext(originalStatus);
  h.appendPlainTextWithLinks(originalContainer, originalStatus.text_raw, false, null, originalStatus, originalContext);
  h.appendUnrenderedStatusLinks(originalContainer, originalContext);

  const originalLinks = originalContainer.childNodes.filter((node) => node?.tagName === 'A');
  assert.equal(originalLinks.length, 1);
  assert.equal(originalLinks[0].href, 'https://example.com/milk-article');
});

test('repost still renders links explicitly written by the repost author', () => {
  const h = harness();
  const repostContainer = createContainer();
  const repostStatus = {
    text_raw: '补充一篇相关报道：http://t.cn/OwnLink1',
    url_struct: [
      {
        short_url: 'http://t.cn/OwnLink1',
        long_url: 'https://example.com/repost-own',
        url_title: '网页链接'
      },
      {
        short_url: 'http://t.cn/OrigLink2',
        long_url: 'https://example.com/original-only',
        url_title: '网页链接'
      }
    ],
    retweeted_status: {
      text_raw: '原博 http://t.cn/OrigLink2'
    }
  };

  const repostContext = h.createStatusLinkContext(repostStatus);
  h.appendPlainTextWithLinks(repostContainer, repostStatus.text_raw, false, null, repostStatus, repostContext);
  h.appendUnrenderedStatusLinks(repostContainer, repostContext);

  const links = repostContainer.childNodes.filter((node) => node?.tagName === 'A');
  assert.equal(links.length, 1);
  assert.equal(links[0].href, 'https://example.com/repost-own');
  assert.equal(repostContainer.textContent, '补充一篇相关报道：网页链接');
});
