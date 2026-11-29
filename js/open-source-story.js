/* Progressive enhancements for the in-page Open Source Projects route. */
(function () {
  'use strict';
  var page = document.getElementById('open-source-projects');
  if (!page) return;
  var elements = Array.prototype.slice.call(page.querySelectorAll('.reveal'));
  var motion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!motion?.matches && 'IntersectionObserver' in window) {
    page.classList.add('js');
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -5% 0px' });
    elements.forEach(function (element) { observer.observe(element); });
    // Focus and motion preference changes must reveal content permanently.
    page.addEventListener('focusin', function (event) {
      var element = event.target.closest('.reveal');
      if (element) { element.classList.add('in-view'); observer.unobserve(element); }
    });
    motion?.addEventListener('change', function (event) {
      if (event.matches) { observer.disconnect(); page.classList.remove('js'); elements.forEach(function (el) { el.classList.add('in-view'); }); }
    });
  } else {
    elements.forEach(function (element) { element.classList.add('in-view'); });
  }
  var progress = page.querySelector('#reading-progress');
  var queued = false;
  function update() {
    queued = false;
    if (page.hidden || !progress) return;
    var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = 'scaleX(' + Math.min(1, Math.max(0, window.scrollY/maxScroll)).toFixed(4) + ')';
  }
  function queue() {
    if (queued) return;
    queued = true;
    window.requestAnimationFrame(update);
  }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  queue();
}());
