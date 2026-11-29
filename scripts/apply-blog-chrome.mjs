// Apply portfolio chrome to generated blog output without modifying blogOps-owned source.
import assert from 'node:assert/strict';
import {optimizeFontLink,fixArticleLinkNames} from './optimize-font-loading.mjs';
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
      // Optional fonts retain the existing design when available before first paint,
      // but never replace fallback text late and shift the entire journal.
      output = fixArticleLinkNames(optimizeFontLink(output));
      assert.ok(!/https:\/\/fonts\.googleapis\.com\/css2\?[^"<>]*display=swap/.test(output), path + ': late font swapping remains');
      assert.ok(output.includes(assetTags), path + ': shared assets missing');
      assert.ok(output.includes('class="brand site-brand"'), path + ': shared brand missing');
      assert.equal(output.split(button).length, 2, path + ': expected one shared theme button');
      assert.ok(!output.includes('<select id="theme"'), path + ': old selector remains');
      if (!check) writeFileSync(path, output);
      count++;
    }
  }
}
visit(join(root, 'blog'));
assert.ok(count > 0, 'No blog HTML pages found');
console.log('PASS shared portfolio theme and brand on ' + count + ' blog pages' + (check ? ' (dry run)' : ''));
