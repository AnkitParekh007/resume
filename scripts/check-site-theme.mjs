import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const source = readFileSync('js/site-theme.js','utf8');
function setup({saved, dark=false, blocked=false}={}) {
  const dataset = {}, sun = {}, moon = {}, events = {}, mediaEvents = {}, buttonEvents = {};
  let value = saved;
  const button = {
    querySelector: selector => selector.includes('sun') ? sun : moon,
    setAttribute: (key,val) => { button[key]=val; },
    addEventListener: (key,fn) => { buttonEvents[key]=fn; },
  };
  const media = {matches:dark,addEventListener:(key,fn)=>{mediaEvents[key]=fn;}};
  const storage = {getItem:()=>{if(blocked)throw Error('blocked');return value;},setItem:(_key,val)=>{if(blocked)throw Error('blocked');value=val;}};
  runInNewContext(source,{document:{documentElement:{dataset},readyState:'complete',querySelectorAll:()=>[button]},window:{matchMedia:()=>media,addEventListener:(key,fn)=>{events[key]=fn;}},localStorage:storage});
  return {dataset,sun,moon,button,media,events,mediaEvents,click:()=>buttonEvents.click(),getSaved:()=>value,setSaved:v=>{value=v;}};
}
test('system default, accessible action and persistent toggles',()=>{
  const s=setup({dark:true});
  assert.equal(s.sun.hidden,false);assert.equal(s.moon.hidden,true);
  assert.equal(s.button['aria-label'],'Switch to light theme');
  s.click();assert.equal(s.dataset.theme,'light');assert.equal(s.getSaved(),'light');
  assert.equal(s.moon.hidden,false);s.click();assert.equal(s.getSaved(),'dark');
});
test('saved selection overrides system and syncs across tabs / navigation',()=>{
  const s=setup({saved:'light',dark:true});
  assert.equal(s.dataset.theme,'light');assert.equal(s.sun.hidden,true);
  s.setSaved('dark');s.events.storage({key:'theme'});assert.equal(s.sun.hidden,false);
  s.setSaved(null);s.media.matches=false;s.events.pageshow();assert.equal(s.dataset.theme,undefined);assert.equal(s.moon.hidden,false);
  s.media.matches=true;s.mediaEvents.change();assert.equal(s.sun.hidden,false);
});
test('storage failure does not break theme button',()=>{
  const s=setup({blocked:true});s.click();assert.equal(s.dataset.theme,'dark');assert.equal(s.sun.hidden,false);
});
