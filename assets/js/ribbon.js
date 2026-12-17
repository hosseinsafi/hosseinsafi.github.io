/* Simulation Lab ribbon (main page).
   The ribbon is a native horizontal scroller, so touch swiping, momentum and
   trackpad scrolling are handled by the browser. This script only:
     1. advances it slowly right-to-left when nobody is interacting,
     2. keeps the loop seamless (the cards appear three times; we stay in the middle copy),
     3. steps aside while the visitor touches, swipes, hovers with a mouse or uses the keyboard.
   With prefers-reduced-motion it does nothing: the row stays still and can be swiped. */
(function () {
  var el = document.querySelector('.exhibits.ribbon');
  if (!el || !window.requestAnimationFrame) return;
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var SPEED = 30;          // px per second
  var RESUME_AFTER = 1500; // ms of no interaction before auto-scroll resumes

  el.classList.add('is-looping');            // reveals the two hidden copies
  var sets = el.querySelectorAll('.ribbon-set');
  if (sets.length < 3) return;
  var setW = 0, pos = 0, expected = -1, last = 0;
  var touching = false, hovering = false, focused = false, visible = true;
  var idleUntil = 0, settleTimer = 0;

  function measure() { setW = sets[1].getBoundingClientRect().width; }
  // Keep the scroll position inside the middle copy; the copies are identical,
  // so jumping by exactly one set width is invisible.
  function normalise(x) {
    if (setW <= 0) return x;
    while (x < setW * 0.5) x += setW;
    while (x >= setW * 1.5) x -= setW;
    return x;
  }
  function jumpTo(x) { pos = x; expected = x; el.scrollLeft = x; }

  measure();
  jumpTo(setW);

  function now() { return (window.performance && performance.now()) || Date.now(); }
  function userInteracted() { idleUntil = now() + RESUME_AFTER; }

  // Touch and pen: pause while the finger is down; the browser does the swipe.
  el.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') { touching = true; userInteracted(); } }, { passive: true });
  el.addEventListener('touchstart', function () { touching = true; userInteracted(); }, { passive: true });
  function release() { touching = false; userInteracted(); }
  el.addEventListener('touchend', release, { passive: true });
  el.addEventListener('touchcancel', release, { passive: true });
  el.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') release(); }, { passive: true });

  // Any scroll we did not cause (swipe, momentum, trackpad, wheel) counts as interaction.
  // Once scrolling settles, quietly re-centre into the middle copy.
  el.addEventListener('scroll', function () {
    if (Math.abs(el.scrollLeft - expected) > 3) {
      userInteracted();
      clearTimeout(settleTimer);
      settleTimer = setTimeout(function () {
        if (!touching) jumpTo(normalise(el.scrollLeft));
      }, 160);
    }
  }, { passive: true });

  // Hover pause only for real mouse pointers (on phones a tap would "stick" as hover).
  if (window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    el.addEventListener('mouseenter', function () { hovering = true; });
    el.addEventListener('mouseleave', function () { hovering = false; userInteracted(); });
  }
  el.addEventListener('focusin', function () { focused = true; });
  el.addEventListener('focusout', function () { focused = false; userInteracted(); });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) { visible = entries[0].isIntersecting; }).observe(el);
  }
  window.addEventListener('resize', function () {
    var ratio = setW ? (el.scrollLeft / setW) : 1;
    measure();
    jumpTo(normalise(ratio * setW));
  });

  var wasPaused = false;
  function frame(t) {
    var dt = last ? Math.min((t - last) / 1000, 0.05) : 0;
    last = t;
    var paused = touching || hovering || focused || !visible || now() < idleUntil;
    if (!paused) {
      if (wasPaused) pos = normalise(el.scrollLeft);   // continue from where the visitor left it
      pos += SPEED * dt;
      if (pos >= setW * 1.5) pos -= setW;
      expected = pos;
      el.scrollLeft = pos;
    }
    wasPaused = paused;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
