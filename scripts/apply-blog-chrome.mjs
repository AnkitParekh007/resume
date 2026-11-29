// Apply portfolio chrome to generated blog output without modifying blogOps-owned source.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const check = process.argv[2] === '--check';
const root = check ? '.' : process.argv[2];
assert.ok(root, 'Usage: node scripts/apply-blog-chrome.mjs --check|<staged-site>');
const read = path => readFileSync(join(root, path), 'utf8');
const button = read('index.html').match(/<button class="btn-theme" data-site-theme[\s\S]*?<\/button>/)?.[0];
assert.ok(button, 'Shared theme button missing from portfolio');
assert.ok(read('open-source-projects/index.html').includes(button), 'Projects theme control differs');
const assetTags = '<link rel="stylesheet" href="/css/site-header.css"><script src="/js/site-theme.js"></script>';
const previousTheme = '<script src="/blog/assets/theme.js"></script>';
const previousControl = /<label class="sr-only" for="theme">Color theme<\/label><select id="theme"[^>]*>[\s\S]*?<\/select>/g;
let count = 0;
function visit(directory) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) visit(path);
    else if (item.isFile() && item.name === 'index.html') {
      const input = readFileSync(path, 'utf8');
      // Support already normalized output; fail on unexpected generator markup instead of silently deploying inconsistent controls.
      let output = input;
      if (!input.includes(button)) {
        assert.equal([...input.matchAll(previousControl)].length, 1, path + ': expected one generated theme selector');
        assert.equal(input.split(previousTheme).length, 2, path + ': expected one generated theme script');
        output = input.replace(previousControl, () => button).replace(previousTheme, assetTags);
      }
      output = output.replace('<a class="brand" href="/"><span class="brand-mark"', '<a class="brand site-brand" href="/"><span class="brand-mark"');
      assert.ok(output.includes(assetTags), path + ': shared assets missing');
      assert.ok(output.includes('class="brand site-brand"'), path + ': shared brand missing');
      assert.equal(output.split(button).length, 2, path + ': expected one shared theme button');
      assert.ok(!output.includes('<select id="theme"'), path + ': old selector remains');
      // These UX refinements apply on every publication, without editing BlogOps articles.
      const uxCSS = '<link rel="stylesheet" href="/css/blog-ux.css">';
      if (!output.includes(uxCSS)) output = output.replace('</head>', uxCSS + '</head>');
      if (path === join(root, 'blog', 'index.html')) {
        output = output.replace('<h1>Engineering Insights</h1>', '<h1>Blog</h1>');
        output = output.replace('Engineering journal / Ankit Parekh', 'Engineering Insights / Ankit Parekh');
        // The most recent reviewed article is featured; no editorial ranking is implied.
        output = output.replace('<div class="cards"><article class="card">', '<div class="cards"><article class="card blog-featured">');
        assert.ok(output.includes('<h1>Blog</h1>'), path + ': blog heading');
      }
      output = output.replace(/<article class="card(?: blog-featured)?">[\s\S]*?<\/article>/g, card => {
        const summary = card.match(/<p class="card-summary">An engineering article in the [\s\S]*?<\/p>/);
        if (!summary) return card;
        const href = card.match(/<h2><a href="(\/blog\/articles\/\d{4}-\d{2}-\d{2}-[a-z0-9-]+\/)">/)?.[1];
        if (!href) return card;
        const article = read(href.slice(1) + 'index.html');
        const first = article.match(/<div class="prose">[\s\S]*?<p>([\s\S]*?)<\/p>/)?.[1];
        if (!first) return card;
        // Escape after decoding the common entities. Only a text excerpt is inserted.
        const cleaned = first.replace(/<[^>]*>/g,' ').replace(/&(?:amp|quot|apos|lt|gt|#39);/g, e => ({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&#39;':"'"}[e])).replace(/\s+/g,' ').trim();
        if (!cleaned) return card;
        let excerpt = '';
        for (const word of cleaned.split(' ')) {
          if ((excerpt + ' ' + word).trim().length > 180) break;
          excerpt = (excerpt + ' ' + word).trim();
        }
        if (!excerpt) return card;
        if (excerpt !== cleaned) excerpt = excerpt.replace(/[,;:]$/, '') + '…';
        const safe = excerpt.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
        return card.replace(summary[0], () => '<p class="card-summary">' + safe + '</p>');
      });
      assert.ok(output.includes(uxCSS), path + ': blog UX stylesheet');
      if (!check) writeFileSync(path, output);
      count++;
    }
  }
}
visit(join(root, 'blog'));
assert.ok(count > 0, 'No blog HTML pages found');
console.log('PASS shared portfolio theme and brand on ' + count + ' blog pages' + (check ? ' (dry run)' : ''));
