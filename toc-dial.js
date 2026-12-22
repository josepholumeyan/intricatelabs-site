/* toc-dial.js
   Phone-only replacement for the "On this page" box.
   A half-circle peeks from the right edge. Press it and slide up or down:
   it grows, shows a tick for each section, and the page follows your finger.
   It reads the sections from the existing .doc-toc links, so there is nothing
   to configure per page. Above 860px wide the normal contents box stays. */
(function () {
  'use strict';

  var R = 84;   // disc radius when open
  var r = 66;   // radius of the ring the ticks sit on

  var CSS = '\
.tocdial{position:fixed;right:env(safe-area-inset-right,0px);top:50%;width:0;height:0;z-index:60;display:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}\
.tocdial--abs{position:absolute;right:0;display:block}\
@media (max-width:860px){.tocdial{display:block}.has-dial .doc-toc{display:none}}\
.tocdial__disc{position:absolute;right:-84px;top:-84px;width:168px;height:168px;border-radius:50%;box-sizing:border-box;background:#1b1822;border:1px solid rgba(244,180,64,.45);box-shadow:0 6px 24px rgba(0,0,0,.55);transform:scale(.36);transition:transform .22s cubic-bezier(.2,.8,.2,1),background .2s;pointer-events:none}\
.tocdial.is-active .tocdial__disc{transform:scale(1);background:#221e2b}\
.tocdial__tick{position:absolute;width:6px;height:6px;border-radius:50%;background:rgba(200,204,208,.45);opacity:0;transition:opacity .15s,transform .15s}\
.tocdial.is-active .tocdial__tick{opacity:1}\
.tocdial__tick.is-cur{background:#F4B440;transform:scale(1.7)}\
.tocdial__num{position:absolute;right:7px;top:-9px;font:600 12px/18px Inter,system-ui,sans-serif;color:#F4B440;pointer-events:none}\
.tocdial__label{position:absolute;right:108px;top:-18px;max-width:min(62vw,240px);padding:8px 12px;border-radius:12px;background:#F4B440;color:#0E0D12;font:600 14px/1.25 Inter,system-ui,sans-serif;opacity:0;transform:translateX(8px);transition:opacity .15s,transform .15s;pointer-events:none}\
.tocdial.is-active .tocdial__label{opacity:1;transform:none}\
.tocdial__hit{position:absolute;right:0;top:-60px;width:60px;height:120px;border-radius:60px 0 0 60px;touch-action:none;cursor:grab}\
.tocdial.is-active .tocdial__hit{top:-110px;height:220px;width:110px}\
.tocdial__hit:focus-visible{outline:2px solid #F4B440}\
@media (prefers-reduced-motion:reduce){.tocdial__disc,.tocdial__tick,.tocdial__label{transition:none}}';

  function make(cls, parent) {
    var e = document.createElement('div');
    e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }

  function init(o) {
    o = o || {};
    var root = o.root || document;
    var scroller = o.scroller || null;          // null = the window scrolls
    var host = o.host || document.body;
    var offset = o.offset == null ? 80 : o.offset; // room for the sticky header

    var items = [].slice.call(root.querySelectorAll('.doc-toc a[href^="#"]'))
      .map(function (a) {
        return { el: document.getElementById(a.getAttribute('href').slice(1)), label: a.textContent.trim() };
      })
      .filter(function (i) { return i.el; });
    var n = items.length;
    if (n < 2) return;

    if (!document.getElementById('tocdial-css')) {
      var st = document.createElement('style');
      st.id = 'tocdial-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    document.documentElement.classList.add('has-dial');

    var w = make('tocdial' + (o.host ? ' tocdial--abs' : ''));
    var disc = make('tocdial__disc', w);
    var label = make('tocdial__label', w);
    var num = make('tocdial__num', w);
    var hit = make('tocdial__hit', w);
    hit.setAttribute('role', 'slider');
    hit.setAttribute('tabindex', '0');
    hit.setAttribute('aria-label', 'Jump to section');
    hit.setAttribute('aria-orientation', 'vertical');
    hit.setAttribute('aria-valuemin', '1');
    hit.setAttribute('aria-valuemax', String(n));

    // tick positions: spread along the left arc of the disc
    var step = Math.min(24, 130 / (n - 1));
    var ticks = items.map(function (it, i) {
      var phi = (i - (n - 1) / 2) * step * Math.PI / 180;
      var t = make('tocdial__tick', disc);
      t.style.left = (R - r * Math.cos(phi) - 3) + 'px';
      t.style.top = (R + r * Math.sin(phi) - 3) + 'px';
      it.ty = r * Math.sin(phi);                // y relative to the disc centre
      return t;
    });
    host.appendChild(w);

    var cur = -1, dragging = false;

    function setCur(i) {
      if (i === cur) return;
      if (cur >= 0) ticks[cur].classList.remove('is-cur');
      cur = i;
      ticks[i].classList.add('is-cur');
      num.textContent = i + 1;
      label.textContent = items[i].label;
      label.style.top = (items[i].ty - 18) + 'px';
      hit.setAttribute('aria-valuenow', String(i + 1));
      hit.setAttribute('aria-valuetext', items[i].label);
    }

    function pos(el) {
      var t = el.getBoundingClientRect().top;
      return scroller ? t - scroller.getBoundingClientRect().top : t;
    }

    function go(i) {
      var d = pos(items[i].el) - offset;
      if (scroller) scroller.scrollTo({ top: scroller.scrollTop + d, behavior: 'instant' });
      else window.scrollTo({ top: window.scrollY + d, behavior: 'instant' });
    }

    function spy() {
      if (dragging) return;
      var c = 0, i;
      for (i = 0; i < n; i++) if (pos(items[i].el) <= offset + 40) c = i;
      var atEnd = scroller
        ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
        : window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atEnd) c = n - 1;
      setCur(c);
    }

    function pick(e) {
      var dy = e.clientY - w.getBoundingClientRect().top;
      var best = 0, bd = 1e9, i, d;
      for (i = 0; i < n; i++) {
        d = Math.abs(items[i].ty - dy);
        if (d < bd) { bd = d; best = i; }
      }
      if (best !== cur) { setCur(best); go(best); }
    }

    hit.addEventListener('pointerdown', function (e) {
      dragging = true;
      w.classList.add('is-active');
      try { hit.setPointerCapture(e.pointerId); } catch (x) {}
      pick(e);
      e.preventDefault();
    });
    hit.addEventListener('pointermove', function (e) { if (dragging) pick(e); });
    function end() {
      if (!dragging) return;
      dragging = false;
      w.classList.remove('is-active');
    }
    hit.addEventListener('pointerup', end);
    hit.addEventListener('pointercancel', end);

    hit.addEventListener('keydown', function (e) {
      var k = e.key, i = cur;
      if (k === 'ArrowDown' || k === 'ArrowRight') i = Math.min(n - 1, cur + 1);
      else if (k === 'ArrowUp' || k === 'ArrowLeft') i = Math.max(0, cur - 1);
      else if (k === 'Home') i = 0;
      else if (k === 'End') i = n - 1;
      else return;
      e.preventDefault();
      setCur(i);
      go(i);
    });

    (scroller || window).addEventListener('scroll', spy, { passive: true });
    window.addEventListener('resize', spy);
    spy();
  }

  window.TocDial = init;
  if (!window.__noAutoDial && document.querySelector('.doc-toc')) init();
})();