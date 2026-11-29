/* Category filters for the engineering gallery. The original storytelling script owns theme, reveal and scroll progress. */
(function () {
  'use strict';
  var root = document.getElementById('featured');
  if (!root) return;
  var buttons = Array.prototype.slice.call(root.querySelectorAll('[data-filter]'));
  var cards = Array.prototype.slice.call(root.querySelectorAll('[data-categories]'));
  var groups = Array.prototype.slice.call(root.querySelectorAll('[data-project-group]'));
  var liveRegion = document.getElementById('filter-status');

  var search = document.getElementById('project-search');
  var empty = document.getElementById('project-empty');
  var activeFilter = 'all';
  // Match visible project descriptions and technologies, not hidden details or URLs.
  var searchText = cards.map(function(card) { return card.textContent.toLowerCase().replace(/\s+/g, ' '); });
  function applyFilter(filter) {
    activeFilter = filter;
    var terms = search ? search.value.toLowerCase().trim().split(/\s+/).filter(Boolean) : [];
    var shown = 0;
    cards.forEach(function (card, index) {
      var categories = (card.getAttribute('data-categories') || '').split(/\s+/);
      var visible = (filter === 'all' || categories.indexOf(filter) !== -1) && terms.every(function(term) { return searchText[index].includes(term); });
      card.hidden = !visible;
      if (visible) shown++;
    });
    groups.forEach(function (group) {
      group.hidden = !group.querySelector('[data-categories]:not([hidden])');
    });
    buttons.forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    });
    if (empty) empty.hidden = shown !== 0;
    if (liveRegion) liveRegion.textContent = shown + ' project' + (shown === 1 ? '' : 's') + ' shown';
  }

  buttons.forEach(function (button) {
    button.addEventListener('click', function () {
      applyFilter(button.dataset.filter);
    });
  });
  if (search) search.addEventListener('input', function() { applyFilter(activeFilter); });
  applyFilter('all');
}());
