(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var seg = function (v, a, b) { return clamp((v - a) / (b - a), 0, 1); };
  var smooth = function (v) { return v * v * (3 - 2 * v); };
  var mix = function (a, b, k) { return a + (b - a) * k; };
  var motion = matchMedia('(prefers-reduced-motion: reduce)');
  var calm = motion.matches;
  if (calm) root.classList.add('calm');
  if (motion.addEventListener) motion.addEventListener('change', function () { location.reload(); });

  /* ---------- пёс ---------- */
  var N = 40, LAST = N - 1;
  var hero = $('[data-hero]'), stage = $('.stage'), rig = $('.main', hero), canvas = $('canvas', rig), ctx = canvas.getContext('2d');
  var title = $('.title'), olds = title.querySelectorAll('.old'), news = title.querySelectorAll('.new');
  var hint = $('.hint'), bow = $('.bow', rig), glow2 = $('.glow2'), shadow = $('.dogshadow', rig);
  var sc = $('.scissors'), scOpen = $('.open', sc), scClosed = $('.closed', sc);
  var frames = new Array(N), drawn = '', lastFrame = 0;
  var small = matchMedia('(max-width: 759px)').matches;

  function load(i) {
    return new Promise(function (done) {
      var im = new Image();
      // первый и последний кадр стоят на экране подолгу, их берём чёткими всегда
      im.src = 'images/' + (small && i !== 0 && i !== LAST ? 'dog-m/' : 'dog/') + (i < 10 ? '0' : '') + i + '.webp';
      im.onerror = function () { done(false); };
      im.onload = function () {
        var ok = function () { frames[i] = im; drawn = ''; draw(lastFrame); done(true); };
        im.decode ? im.decode().then(ok, ok) : ok();
      };
    });
  }
  function near(i, step) { while (i >= 0 && i < N) { if (frames[i]) return i; i += step; } return -1; }

  // f дробный: соседние загруженные кадры плавно перетекают друг в друга
  function draw(f) {
    lastFrame = f;
    var a = near(Math.floor(f), -1), b = near(Math.ceil(f), 1);
    if (a < 0) a = b;
    if (b < 0) b = a;
    if (a < 0) return;
    var k = a === b ? 0 : Math.round((f - a) / (b - a) * 16) / 16;
    var key = a + '/' + b + '/' + k;
    if (key === drawn) return;
    if (!drawn) $('.poster', rig).style.visibility = 'hidden';
    drawn = key;
    var w = canvas.width;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, w);
    if (k < 1) { ctx.globalAlpha = 1 - k; ctx.drawImage(frames[a], 0, 0, w, w); }
    if (k > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k; ctx.drawImage(frames[b], 0, 0, w, w); }
  }

  var S = 0, W = 0.88, half = 0;
  function measure() {
    S = rig.offsetWidth; W = $('.table', rig).getBoundingClientRect().width / S;
    half = Math.min(S * 0.52, stage.offsetWidth / 2 - S * 0.06);
    var px = Math.min(900, Math.round(S * Math.min(devicePixelRatio || 1, 2)));
    if (canvas.width !== px) { canvas.width = canvas.height = px; drawn = ''; draw(lastFrame); }
  }

  /* Ножницы. t = доля стрижки. Кончики лезвий держатся на линии среза,
     у лап ножницы заходят сверху, чтобы не лечь на столик и кнопку;
     морда (t 0.2-0.42) стрижётся сбоку, пересечения идут над головой, по груди и по лапам. */
  var BLADE = 0.193;            // от оси до кончика, в долях S
  var wide = matchMedia('(min-aspect-ratio:5/4) and (min-width:760px)');
  function sideAt(t) {          // 1 справа, -1 слева
    var s = 1;
    s = mix(s, -1, smooth(seg(t, 0.09, 0.19)));
    if (wide.matches) return mix(s, 1, smooth(seg(t, 0.62, 0.73)));   // справа на груди стоит слово, обходим его слева
    s = mix(s, 1, smooth(seg(t, 0.42, 0.51)));
    s = mix(s, -1, smooth(seg(t, 0.56, 0.65)));
    s = mix(s, 1, smooth(seg(t, 0.71, 0.81)));
    return s;
  }
  function lineAt(t) { return 0.08 + (t - 0.08) / 0.8 * 0.86; }
  function reach(y) {           // где бок пса на этой высоте
    return y < 0.2 ? mix(0.13, 0.25, seg(y, 0.06, 0.2)) : y < 0.5 ? 0.25 : mix(0.25, 0.29, seg(y, 0.5, 0.75));
  }
  function tip(t) {
    var y = clamp(lineAt(t), 0.1, 0.88);
    return { x: 0.5 + sideAt(t) * reach(y), y: y };
  }
  function moveScissors(p, t) {
    var s = sideAt(t), q = tip(t), out = smooth(seg(p, 0.655, 0.74)), wait = 1 - smooth(seg(p, 0.02, 0.12));
    var ang = -s * mix(66, 114, seg(q.y, 0.5, 0.78)), r = ang * Math.PI / 180;
    // пересекая пса, ножницы идут лезвиями вверх и ближе к срезу
    var x = q.x - Math.sin(r) * BLADE, y = q.y + Math.cos(r) * BLADE;
    var px = clamp(x * S, S / 2 - half, S / 2 + half), py = y * S;
    px += wait * S * (stage.offsetWidth > S ? 0.05 : 0.02); py += wait * S * 0.13;
    ang += wait * 22 + out * 40;
    px += out * (stage.offsetWidth / 2 + S * 0.2 - half); py += out * S * 0.04;
    var cutting = t > 0.03 && t < 0.92;
    var shut = cutting && (t * 15) % 1 > 0.55;
    ang += shut ? -s * 3 : 0;
    sc.style.transform = 'translate3d(' + (px - 0.496 * 0.32 * S).toFixed(1) + 'px,' + (py - 0.47 * 0.32 * 9 / 7 * S).toFixed(1) + 'px,0) rotate(' + ang.toFixed(2) + 'deg)';
    sc.style.opacity = out > 0.98 ? 0 : 1;
    scOpen.style.visibility = shut ? 'hidden' : 'visible';
    scClosed.style.visibility = shut ? 'visible' : 'hidden';
  }

  /* Клочки: [t отрыва, где лягут по x, наклон] */
  var tuftData = [[0.12, 0.27, 70], [0.2, 0.19, -60], [0.3, 0.37, 105], [0.4, 0.3, -95], [0.51, 0.58, 80], [0.6, 0.75, -75], [0.7, 0.48, 98], [0.79, 0.68, -110]];
  var tufts = calm ? [] : tuftData.map(function (d, i) {
    var im = new Image();
    im.src = 'images/tuft-' + (i % 2 + 1) + '.webp'; im.alt = '';
    $('.tufts').appendChild(im);
    return { el: im, t: d[0], x: d[1], r: d[2], lie: 0.62 + (i % 3) * 0.12 };
  });
  function moveTufts(p, t) {
    var off = smooth(seg(p, 0.72, 0.8));
    tufts.forEach(function (f, i) {
      f.from = tip(f.t);
      var k = seg(t, f.t, f.t + 0.14 + (0.92 - f.from.y) * 0.16);
      if (k <= 0 || off >= 1) { f.el.style.opacity = 0; return; }
      // лежат на передней половине круглого столика
      var dx = (f.x - 0.5) * 1.3, toX = 0.5 + dx * W, toY = 0.915 + 0.0867 * W * f.lie * Math.sqrt(1 - 4 * dx * dx);
      var fall = k * k * (1.6 - 0.6 * k), sway = Math.sin(k * Math.PI * 2.5 + i) * 0.035 * (1 - k);
      var x = mix(f.from.x, toX, smooth(k)) + sway, y = mix(f.from.y, toY, fall);
      var dir = f.x < 0.5 ? -1 : 1;
      x += dir * off * 0.1; y += off * off * 0.5;
      f.el.style.opacity = Math.min(1, k * 12) * (1 - seg(off, 0.25, 0.7));
      f.el.style.transform = 'translate3d(' + ((x - 0.035) * S).toFixed(1) + 'px,' + ((y - 0.061) * S).toFixed(1) + 'px,0) rotate(' + (mix(0, f.r, smooth(k)) + dir * off * 120).toFixed(1) + 'deg) scale(' + mix(0.7, 1, seg(k, 0, 0.3)).toFixed(3) + ')';
    });
  }

  var typeKey = -1;
  function setType(k) {
    var step = Math.round(k * LAST);
    if (step === typeKey) return;
    typeKey = step; k = step / LAST;
    title.style.fontWeight = Math.round(mix(900, 400, k));
    title.style.fontVariationSettings = '"SHRP" ' + Math.round(k * 100);
  }
  function swap(k) {
    [0, 1].forEach(function (i) {
      var a = smooth(seg(k, i * 0.2, 0.8 + i * 0.2)), b = a;
      olds[i].style.transform = 'translateY(' + (-115 * a) + '%)';
      olds[i].style.visibility = a >= 1 ? 'hidden' : 'visible';
      news[i].style.transform = 'translateY(' + (115 * (1 - b)) + '%)';
      news[i].style.visibility = b <= 0 ? 'hidden' : 'visible';
    });
  }
  function setBow(k) {
    var e = 1 - Math.pow(1 - k, 3);
    bow.style.opacity = Math.min(1, k * 4);
    bow.style.transform = 'translate3d(0,' + (-(1 - e) * 0.16 * S).toFixed(1) + 'px,0) scale(' + mix(1.15, 1, e).toFixed(3) + ')';
    glow2.style.opacity = e;
  }

  function render(p) {
    var t = 0.13 * smooth(seg(p, 0.05, 0.12)) + 0.87 * seg(p, 0.08, 0.72);   // первые кадры почти одинаковые, проходим их быстро
    draw(t * LAST);
    setType(t);
    hint.style.opacity = 1 - seg(p, 0.01, 0.06);
    shadow.style.transform = 'scaleX(' + mix(1, 0.86, t).toFixed(3) + ')';
    moveScissors(p, t);
    moveTufts(p, t);
    swap(seg(p, 0.72, 0.8));
    setBow(seg(p, 0.8, 0.88));
  }

  /* ---------- шерсть и расчёска ---------- */
  var fur = $('.fur'), svg = $('svg', fur), comb = $('.comb', fur), lines = [], furW = 0, furH = 0, furKey = null;
  var tones = ['#FFFFFF', '#E6FAF2', '#FFFFFF', '#D2F3E6', '#F6FFFB'];
  for (var i = 0; i < 24; i++) {
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke', tones[i * 3 % 5]);
    svg.appendChild(path);
    lines.push({ el: path, a: 7 + (i * 7 % 10), f: 0.017 + (i * 5 % 9) * 0.0022, ph: i * 2.4 });
  }
  function furSize() {
    furW = fur.clientWidth; furH = fur.clientHeight; furKey = null;
    lines.forEach(function (l) { l.el.setAttribute('stroke-width', (furH / 24 * 0.86).toFixed(1)); });
  }
  function drawFur(k) {
    var cx = mix(-0.02 * furW - 40, furW - (furW > 999 ? 130 : 46), k), key = Math.round(cx);
    if (key === furKey) return;
    furKey = key;
    comb.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,0,0) rotate(90deg)';
    var step = 13;
    lines.forEach(function (l, i) {
      var y0 = (i + 0.5) / 24 * furH, d = '';
      for (var x = -step; x <= furW + step; x += step) {
        var w = calm ? 0 : smooth(seg(x, cx - 30, cx + 60));
        var y = y0 + w * l.a * (Math.sin(x * l.f + l.ph) + 0.6 * Math.sin(x * l.f * 2.3 + l.ph * 1.7));
        d += (d ? 'L' : 'M') + x + ' ' + y.toFixed(1);
      }
      l.el.setAttribute('d', d);
    });
  }

  /* ---------- прокрутка ---------- */
  var cur = -1, furCur = -1, raf = 0, before = 0, heroTop = 0, heroLen = 1, furTop = 0, vh = 0;
  function layout() {
    vh = innerHeight;
    measure();
    heroTop = hero.offsetTop - (parseFloat(getComputedStyle(root).getPropertyValue('--bar')) || 0);
    heroLen = Math.max(1, hero.offsetHeight - stage.offsetHeight);
    furTop = fur.getBoundingClientRect().top + scrollY;
    furSize();
  }
  function tick(now) {
    raf = 0;
    var dt = Math.min(50, now - before || 16), ease = 1 - Math.pow(0.85, dt / 16.7);
    before = now;
    var target = clamp((scrollY - heroTop) / heroLen, 0, 1);
    var furMid = furTop - scrollY + furH / 2, furT = clamp((0.85 - furMid / vh) / 0.5, 0, 1);
    cur = cur < 0 || Math.abs(target - cur) < 0.0003 ? target : mix(cur, target, ease);
    furCur = furCur < 0 || Math.abs(furT - furCur) < 0.0005 ? furT : mix(furCur, furT, ease);
    render(cur);
    if (furMid > -furH && furMid < vh + furH) drawFur(furCur);
    if (cur !== target || furCur !== furT) raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf) { before = performance.now() - 16; raf = requestAnimationFrame(tick); } }

  if (calm) {
    var toggle = $('.toggle'), after = true;
    var show = function () {
      lastFrame = after ? LAST : 0; drawn = ''; draw(lastFrame);
      setType(after ? 1 : 0); swap(after ? 1 : 0); setBow(after ? 1 : 0);
      toggle.textContent = after ? 'Показать до стрижки' : 'Показать после';
    };
    toggle.hidden = false;
    $('.poster', rig).style.visibility = 'hidden';
    toggle.addEventListener('click', function () { after = !after; show(); });
    var fit = function () { measure(); show(); furSize(); drawFur(1); };
    fit();
    load(LAST).then(function () { show(); return load(0); }).then(show);
    addEventListener('resize', fit);
  } else {
    layout(); wake();
    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', function () { layout(); wake(); });
    addEventListener('load', function () { layout(); wake(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layout(); wake(); });
    if (window.ResizeObserver) new ResizeObserver(function () { layout(); wake(); }).observe(document.body);
    var order = [], j, rest = [];
    for (j = 4; j < LAST; j += 4) order.push(j);
    for (j = 1; j < LAST; j++) if (j % 4) rest.push(j);
    var slow = navigator.connection && navigator.connection.saveData;
    load(0).then(function () { return load(LAST); }).then(function () {
      var queue = slow ? order : order.concat(rest);
      var next = function () { if (queue.length) load(queue.shift()).then(next); };
      for (var n = 0; n < 4; n++) next();
    });
  }

  /* ---------- сообщение ---------- */
  var form = $('#form'), msg = $('#msg'), send = $('#send'), status = $('#status'), again = $('#again'), side = $('.side');
  var shown = {};
  send.textContent = 'Скопировать и открыть Direct';

  function picked(name) {
    return [].map.call(form.querySelectorAll('input[name="' + name + '"]:checked'), function (x) { return x.value; });
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function parts() {
    var pet = picked('pet')[0], size = picked('size')[0], need = picked('need'), when = picked('day').concat(picked('time'));
    var note = form.elements.note.value.replace(/\s+/g, ' ').trim();
    var who = [pet, size && 'размер ' + size].filter(Boolean).join(', ');
    return {
      hi: 'Здравствуйте! Хочу записать питомца на груминг.',
      who: who && cap(who) + '.',
      note: note && (/[.!?…]$/.test(note) ? note : note + '.'),
      need: need[0] === '?' ? 'Пока не знаю, что нужно, посоветуйте.' : need.length ? 'Нужно: ' + need.join(', ') + '.' : '',
      when: when.length ? 'Удобно: ' + when.join(', ') + '.' : '',
      ask: 'Подскажите цену и свободное время.'
    };
  }
  function build(first) {
    var p = parts();
    msg.textContent = '';
    Object.keys(p).forEach(function (k) {
      if (!p[k]) return;
      if (msg.childNodes.length) msg.appendChild(document.createTextNode(' '));
      var s = document.createElement('span');
      s.textContent = p[k];
      if (!first && shown[k] !== p[k]) s.className = 'fresh';
      msg.appendChild(s);
    });
    shown = p;
    side.classList.remove('copied');
    status.textContent = ''; again.hidden = true;
  }
  form.addEventListener('change', function (e) {
    var x = e.target;
    if (x.name === 'need' && x.checked) {
      form.querySelectorAll('input[name="need"]').forEach(function (o) { if (o !== x && (x.value === '?' || o.value === '?')) o.checked = false; });
    }
    if (x.name !== 'note') build();
  });
  form.elements.note.addEventListener('input', function () { build(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  build(true);

  function copyNow(text) {
    var ta = document.createElement('textarea'), ok = false;
    ta.value = text; ta.readOnly = true;
    ta.style.cssText = 'position:fixed;left:0;top:50%;width:1px;height:1px;opacity:0;font-size:16px';
    document.body.appendChild(ta);
    ta.focus({ preventScroll: true }); ta.select(); ta.setSelectionRange(0, text.length);
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    send.focus({ preventScroll: true });
    return ok;
  }
  function good(link) {
    side.classList.remove('copied'); void side.offsetWidth; side.classList.add('copied');
    status.textContent = 'Скопировано. Вставьте текст в чат и отправьте.';
    again.hidden = !link;
  }
  function bad() {
    side.classList.remove('copied');
    status.textContent = 'Не получилось скопировать. Выделите текст в сообщении и скопируйте вручную.';
    again.hidden = false;
    msg.focus({ preventScroll: true });
    var r = document.createRange(), sel = getSelection();
    r.selectNodeContents(msg); sel.removeAllRanges(); sel.addRange(r);
  }
  send.addEventListener('click', function (e) {
    var text = msg.textContent;
    if (copyNow(text)) { good(false); return; }   // ссылка откроется сама
    e.preventDefault();
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { good(true); }, bad);
    else bad();
  });
})();
