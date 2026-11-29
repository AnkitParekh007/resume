import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync('js/site-theme.js','utf8');
function setup({saved,palette,dark=false,blocked=false}={}) {
  const dataset={},style={},events={},mediaEvents={};
  const values=new Map([['theme',saved],['portfolio.palette',palette]]);
  const media={matches:dark,addEventListener:(key,fn)=>{mediaEvents[key]=fn;}};
  const storage={getItem:key=>{if(blocked)throw Error('blocked');return values.get(key);},setItem:(key,val)=>{if(blocked)throw Error('blocked');values.set(key,val);}};
  // The head script resolves tokens before DOMContentLoaded; interaction is covered in real Chromium.
  runInNewContext(source,{document:{documentElement:{dataset,style},readyState:'loading',addEventListener:()=>{}},window:{matchMedia:()=>media,addEventListener:(key,fn)=>{events[key]=fn;}},localStorage:storage});
  return {dataset,style,media,events,mediaEvents,values};
}
test('first paint defaults to Aurora and follows system changes',()=>{
  const s=setup({dark:true});
  assert.equal(s.dataset.theme,'dark');assert.equal(s.style.colorScheme,'dark');
  assert.equal(s.dataset.themePreference,'system');assert.equal(s.dataset.palette,'aurora');
  s.media.matches=false;s.mediaEvents.change();assert.equal(s.dataset.theme,'light');
});
test('legacy explicit theme persists and palette syncs across tabs and navigation',()=>{
  const s=setup({saved:'light',palette:'graphite',dark:true});
  assert.equal(s.dataset.theme,'light');assert.equal(s.dataset.palette,'graphite');
  s.media.matches=false;s.mediaEvents.change();assert.equal(s.dataset.theme,'light');
  s.values.set('theme','dark');s.values.set('portfolio.palette','forest');s.events.storage({key:'portfolio.palette'});
  assert.equal(s.dataset.theme,'dark');assert.equal(s.dataset.palette,'forest');
  s.values.set('theme','system');s.events.pageshow();assert.equal(s.dataset.theme,'light');
});
test('invalid and blocked storage use safe defaults',()=>{
  const bad=setup({saved:'invalid',palette:'invalid',dark:false});
  assert.equal(bad.dataset.themePreference,'system');assert.equal(bad.dataset.palette,'aurora');
  const blocked=setup({blocked:true,dark:true});
  assert.equal(blocked.dataset.theme,'dark');assert.equal(blocked.dataset.palette,'aurora');
});

test('robot motion preference defaults to system and persists independently of the palette',()=>{
  const s=setup();
  assert.equal(s.dataset.robotMotion,'system');
  s.values.set('portfolio.robotMotion','off');
  s.events.storage({key:'portfolio.robotMotion'});
  assert.equal(s.dataset.robotMotion,'off');
  s.values.set('portfolio.robotMotion','invalid');
  s.events.pageshow();
  assert.equal(s.dataset.robotMotion,'system');
});
