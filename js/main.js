/* ==========================================================================
   main.js — ניווט, אנימציות חשיפה, CTA דביק, טופס
   ללא תלויות חיצוניות.
   ========================================================================== */

(function () {
  'use strict';

  var CFG = window.SITE_CONFIG || {};
  var $  = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* שתי הדרכים לבקש פחות תנועה שקולות לגמרי: הגדרת מערכת ההפעלה,
     והכפתור בפוטר (js/motion.js מסמן אותו במחלקה על <html> עוד לפני
     הציור הראשון). בלי השורה השנייה, מי שעצר תנועה היה עדיין מקבל את
     מסע העבודה מצויר מאפס במקום את התמונה הסופית. */
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
                     document.documentElement.classList.contains('no-motion');

  /* שליחת אירוע לסטטיסטיקות. הכינוי המקומי מבטיח שהכול ממשיך לעבוד גם אם
     analytics.js נחסם על ידי חוסם פרסומות, נכשל בטעינה או נמחק. */
  var track = window.track || function () {};

  /* ======================================================================
     שנה בפוטר
     ====================================================================== */
  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ======================================================================
     פרטי קשר מהקונפיג
     ====================================================================== */
  function buildWhatsappUrl(text) {
    return 'https://wa.me/' + (CFG.phoneIntl || '') + '?text=' + encodeURIComponent(text || '');
  }

  /* קישורי הוואטסאפ (הבועה הצפה והפוטר) מסומנים ב-data-wa. הכתובת כתובה מלאה גם ב-HTML
     עצמו, כדי שהם יעבדו גם אם הקובץ הזה נכשל בטעינה; כאן רק מיישרים אותם לקונפיג. */
  $$('[data-wa]').forEach(function (el) {
    el.href = buildWhatsappUrl(CFG.whatsappGreeting);
  });

  var linkPhone = $('#linkPhone');
  if (linkPhone && CFG.phone) linkPhone.href = 'tel:' + CFG.phone;

  var linkMail = $('#linkMail');
  if (linkMail && CFG.email) linkMail.href = 'mailto:' + CFG.email;

  /* ======================================================================
     ניווט — צל בגלילה
     ====================================================================== */
  var nav = $('#nav');

  function onScroll() {
    if (nav) nav.classList.toggle('is-stuck', window.scrollY > 8);
    updateStickyCta();
    updateActiveLink();
  }

  /* ======================================================================
     תפריט מובייל
     ====================================================================== */
  var toggle = $('#navToggle');
  var menu   = $('#mobileMenu');

  /* כשהתפריט פתוח, כל השאר לא קיים: לא ב-Tab ולא לקורא מסך.
     inert עושה את שניהם בבת אחת; aria-hidden הוא גיבוי לדפדפנים ישנים. */
  var behindMenu = [$('#main'), $('.footer')].filter(Boolean);

  function setMenu(open) {
    if (!toggle || !menu) return;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'סגירת תפריט' : 'פתיחת תפריט');
    menu.classList.toggle('is-open', open);
    document.body.classList.toggle('is-locked', open);

    behindMenu.forEach(function (el) {
      if (open) {
        el.setAttribute('inert', '');
        el.setAttribute('aria-hidden', 'true');
      } else {
        el.removeAttribute('inert');
        el.removeAttribute('aria-hidden');
      }
    });
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      setMenu(toggle.getAttribute('aria-expanded') !== 'true');
    });
  }

  $$('.mobile-menu__link, .mobile-menu .btn').forEach(function (link) {
    link.addEventListener('click', function () { setMenu(false); });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    setMenu(false);
    if (typeof closeLightbox === 'function') closeLightbox();
  });

  /* ======================================================================
     אנימציות חשיפה (§26 — עדינות בלבד)
     ====================================================================== */
  var revealEls = $$('.reveal');

  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ======================================================================
     סימון הקישור הפעיל בניווט
     ====================================================================== */
  var navLinks = $$('.nav__link');
  var watched  = navLinks
    .map(function (l) { return document.getElementById(l.getAttribute('href').slice(1)); })
    .filter(Boolean);

  /* נבחר סקשן אחד בלבד: האחרון שהתחיל מעל קו ה-40% של המסך.
     חישוב ישיר במקום IntersectionObserver — כששני סקשנים נחתכים יחד,
     תצפית מבוססת-אירועים יכלה להשאיר שני קישורים מסומנים. */
  function updateActiveLink() {
    if (!watched.length) return;
    var line = window.innerHeight * 0.4;
    var current = null;

    watched.forEach(function (sec) {
      if (sec.getBoundingClientRect().top <= line) current = sec;
    });

    // בתחתית הדף מסמנים תמיד את הסקשן האחרון
    if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 4) {
      current = watched[watched.length - 1];
    }

    navLinks.forEach(function (l) {
      l.classList.toggle('is-active', !!current && l.getAttribute('href') === '#' + current.id);
    });
  }

  /* ======================================================================
     CTA דביק במובייל — מופיע אחרי ה-Hero, נעלם באזור הטופס
     ====================================================================== */
  var stickyCta = $('#stickyCta');
  var hero      = $('#top');

  /* אזורים שבהם ה-CTA הדביק מסתתר: הטופס — כי הוא כבר מוביל לשם —
     ורצועת הניוזלטר, שיש בה כפתור אדום משלה ושניהם היו מתנגשים על המסך. */
  var ctaFreeZones = $$('#contact, .newsletter-bar');

  function updateStickyCta() {
    if (!stickyCta) return;
    var pastHero = hero ? window.scrollY > (hero.offsetHeight * 0.7) : window.scrollY > 400;
    var inFreeZone = ctaFreeZones.some(function (el) {
      var r = el.getBoundingClientRect();
      return r.top < window.innerHeight && r.bottom > 0;
    });
    stickyCta.classList.toggle('is-visible', pastHero && !inFreeZone);
  }

  /* גלגלי הרקע מסתובבים עם הגלילה, וממשיכים רגע קצר אחרי שעוצרים.
     "עצירת תנועה" או העדפת המערכת לפחות תנועה — הם עומדים במקום. */
  var bgGears = $$('.bg-gears');
  var gearTurn = window.scrollY, gearFrame = 0;

  function turnGears() {
    var gap = window.scrollY - gearTurn;
    gearTurn = Math.abs(gap) < .5 ? window.scrollY : gearTurn + gap * .12;
    bgGears.forEach(function (el) {
      el.style.setProperty('--turn', (gearTurn * .12).toFixed(2) + 'deg');
    });
    gearFrame = gearTurn === window.scrollY ? 0 : requestAnimationFrame(turnGears);
  }

  function onGearScroll() {
    if (gearFrame || document.documentElement.classList.contains('no-motion') ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gearFrame = requestAnimationFrame(turnGears);
  }

  if (bgGears.length) window.addEventListener('scroll', onGearScroll, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', updateStickyCta);
  onScroll();

  /* ======================================================================
     הפתק המתחלף שבפתיח — משרד, עסק, מוסד, וחוזר חלילה.
     הפתקים עצמם כתובים ב-index.html; כאן רק ההחלפה. הסימון של המשימות הוא
     אנימציית CSS שמתחילה מחדש בכל פעם שפתק יוצא מ-hidden.
     ====================================================================== */
  (function rotateNotes() {
    var todo = $('#todo');
    if (!todo) return;
    var notes = $$('.todo__paper', todo);
    if (notes.length < 2) return;

    var EVERY = 5000;   // כל כמה זמן הפתק מתחלף (באלפיות שנייה). הסימון עצמו לוקח כ-2 שניות
    var LEAVE = 600;    // משך התלישה — תואם ל-todo-leave ב-sections.css
    var at = 0;
    var hover = false;

    todo.addEventListener('mouseenter', function () { hover = true; });
    todo.addEventListener('mouseleave', function () { hover = false; });

    // בודקים בכל פעם מחדש: אפשר לעצור תנועה מהפוטר גם באמצע הביקור
    function shouldWait() {
      var r = todo.getBoundingClientRect();
      return hover || document.hidden || r.bottom < 0 || r.top > window.innerHeight ||
             document.documentElement.classList.contains('no-motion') ||
             window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    setInterval(function () {
      if (shouldWait()) return;
      var old = notes[at];
      at = (at + 1) % notes.length;
      notes[at].hidden = false;
      old.classList.add('is-leaving');
      setTimeout(function () {
        old.hidden = true;
        old.classList.remove('is-leaving');
      }, LEAVE);
    }, EVERY);
  })();

  /* ======================================================================
     מסע העבודה — הסמן נוסע במסלול מתפתל בין תחנות של גלגלי שיניים.

     שני דברים חייבים להיות מדויקים כדי שהתחנה תיצבע בדיוק כשהסמן מגיע:
     1. התחנות והסמן נמדדים על אותו סרגל — אורך המסלול בפועל.
     2. תנועת הסמן לינארית. עם האטה, מיקומו לא פרופורציונלי לזמן,
        והצביעה הייתה מתרחשת אחרי שהוא כבר עבר.
     ====================================================================== */
  (function buildFlow() {
    var stage = $('#flowStage');
    var path  = $('#flowPath');
    if (!stage || !path || !path.getTotalLength) return;

    var STAGES = ['אפיון', 'תכנון', 'בנייה', 'בדיקות', 'תיקונים', 'הטמעה', 'ליווי'];
    var N   = STAGES.length;
    var DUR = 11;      // אורך הלולאה בשניות
    var T0  = 5;       // אחוז שבו הסמן יוצא לדרך
    var T1  = 70;      // אחוז שבו הוא נוחת על המטרה
    var SPAN = 0.88;   // התחנות תופסות 88% מהמסלול; השאר מוביל לסיום

    var VB_W = 360, VB_H = 520;
    var len = path.getTotalLength();

    // הסמן נשאר על המסלול בכל רוחב — ראו .flow__scale ב-sections.css
    function fitCursor() { stage.style.setProperty('--flow-k', stage.offsetWidth / VB_W); }
    fitCursor();
    window.addEventListener('resize', fitCursor);

    var css = '';

    // צורת גלגל השיניים של התחנה — 9 שיניים, טבעת חלולה עם טבור
    var GEAR = 'M38.73,21.19L42.91,22.15A19,19 0 0 1 42.91,25.85L38.73,26.81A15,15 0 0 1 37.09,31.32L39.68,34.73A19,19 0 0 1 37.29,37.57L33.48,35.62A15,15 0 0 1 29.33,38.02L29.11,42.30A19,19 0 0 1 25.46,42.94L23.79,39.00A15,15 0 0 1 19.07,38.17L16.15,41.30A19,19 0 0 1 12.94,39.45L14.20,35.35A15,15 0 0 1 11.12,31.68L6.87,32.21A19,19 0 0 1 5.60,28.73L9.19,26.40A15,15 0 0 1 9.19,21.60L5.60,19.27A19,19 0 0 1 6.87,15.79L11.12,16.32A15,15 0 0 1 14.20,12.65L12.94,8.55A19,19 0 0 1 16.15,6.70L19.07,9.83A15,15 0 0 1 23.79,9.00L25.46,5.06A19,19 0 0 1 29.11,5.70L29.33,9.98A15,15 0 0 1 33.48,12.38L37.29,10.43A19,19 0 0 1 39.68,13.27L37.09,16.68A15,15 0 0 1 38.73,21.19Z';

    STAGES.forEach(function (name, i) {
      var frac = i / (N - 1) * SPAN;              // מיקום התחנה על המסלול
      var at   = T0 + (T1 - T0) * frac;           // הרגע שבו הסמן נמצא שם
      var pt   = path.getPointAtLength(len * frac);

      var el = document.createElement('div');
      el.className = 'flow__st ' + (pt.x > VB_W / 2 ? 'flow__st--left' : 'flow__st--right');
      el.style.left = (pt.x / VB_W * 100) + '%';
      el.style.top  = (pt.y / VB_H * 100) + '%';
      el.innerHTML =
        '<svg class="flow__gear" viewBox="0 0 48 48" aria-hidden="true">' +
        '<path class="ring" d="' + GEAR + '"/><circle class="hub" cx="24" cy="24" r="4.5"/></svg>' +
        '<span class="flow__lbl">' + name + '</span>';
      stage.appendChild(el);

      // מספר הסיבובים מעוגל לשלם, אחרת סוף הלולאה קופץ ביחס להתחלה
      var turns = Math.max(1, Math.round(DUR * (100 - at) / 100 / 3.2));
      var pre   = (at - 0.4).toFixed(2);

      css += '@keyframes flow-spin-' + i + '{0%,' + at.toFixed(2) + '%{transform:rotate(0deg)}' +
             '100%{transform:rotate(' + (turns * 360) + 'deg)}}';
      // הצבעים תואמים לערכה הבהירה (tokens.css): אפור לפני שהסמן הגיע, אדום ושחור אחרי
      css += '@keyframes flow-ring-' + i + '{0%,' + pre + '%{stroke:rgba(20,21,26,.25);fill:rgba(20,21,26,.03)}' +
             at.toFixed(2) + '%{stroke:#F04A50;fill:rgba(224,38,45,.25)}' +
             (at + 3).toFixed(2) + '%,100%{stroke:#E0262D;fill:rgba(224,38,45,.14)}}';
      css += '@keyframes flow-hub-' + i + '{0%,' + pre + '%{fill:rgba(20,21,26,.25)}' +
             at.toFixed(2) + '%,100%{fill:#E0262D}}';
      css += '@keyframes flow-lbl-' + i + '{0%,' + pre + '%{color:#6B6E79}' +
             at.toFixed(2) + '%,100%{color:#14151A}}';

      var ease = 'cubic-bezier(.22,.61,.36,1)';
      el.querySelector('.flow__gear').style.animation = 'flow-spin-' + i + ' ' + DUR + 's linear infinite';
      el.querySelector('.ring').style.animation       = 'flow-ring-' + i + ' ' + DUR + 's ' + ease + ' infinite';
      el.querySelector('.hub').style.animation        = 'flow-hub-'  + i + ' ' + DUR + 's ' + ease + ' infinite';
      el.querySelector('.flow__lbl').style.animation  = 'flow-lbl-'  + i + ' ' + DUR + 's ' + ease + ' infinite';
    });

    // המסלול נצבע ולינארית, בדיוק בקצב הסמן
    path.style.strokeDasharray  = len;
    path.style.strokeDashoffset = len;
    css += '.flow__prog{animation:flow-draw ' + DUR + 's linear infinite}';
    css += '@keyframes flow-draw{0%,' + T0 + '%{stroke-dashoffset:' + len + '}' +
           T1 + '%,100%{stroke-dashoffset:0}}';

    var d = path.getAttribute('d');
    css += '.flow__cursor{offset-path:path("' + d + '");offset-rotate:0deg;offset-anchor:87.5% 4.8%;' +
           'animation:flow-move ' + DUR + 's linear infinite}';
    css += '@keyframes flow-move{0%{offset-distance:0%;opacity:0}3%{opacity:1}' +
           T0 + '%{offset-distance:0%}' + T1 + '%,95%{offset-distance:100%;opacity:1}' +
           '100%{offset-distance:100%;opacity:0}}';

    css += '.flow__fin{animation:flow-fin ' + DUR + 's cubic-bezier(.22,.61,.36,1) infinite}';
    css += '@keyframes flow-fin{0%,72%{opacity:0;transform:scale(.7)}84%{opacity:1;transform:scale(1.06)}' +
           '90%,100%{opacity:1;transform:scale(1)}}';
    css += '.flow__pulse{animation:flow-pulse ' + DUR + 's cubic-bezier(.22,.61,.36,1) infinite}';
    css += '@keyframes flow-pulse{0%,74%{opacity:0;transform:scale(.8)}80%{opacity:.85;transform:scale(1)}' +
           '92%,100%{opacity:0;transform:scale(1.5)}}';
    css += '.flow__mark svg{animation:flow-turn ' + DUR + 's linear infinite}';
    css += '@keyframes flow-turn{0%,72%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}';

    if (reduceMotion) return;   // בלי תנועה — ה-CSS הסטטי כבר מציג את התמונה הסופית
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  })();

  /* ======================================================================
     Lightbox — הגדלת צילומי מסך של פרויקטים
     ====================================================================== */
  var lightbox      = $('#lightbox');
  var lightboxImg   = $('#lightboxImg');
  var lightboxFrame = $('#lightboxFrame');
  var lightboxCap   = $('#lightboxCaption');
  var lightboxX     = $('#lightboxClose');
  var lastFocused   = null;
  var demoId        = null;   // איזה דמו פתוח כרגע, לצורך מדידת זמן הצפייה
  var demoAt        = 0;

  function openLightbox(trigger) {
    if (!lightbox) return;
    lastFocused = trigger;

    var demo = trigger.getAttribute('data-demo');
    if (demo) {
      lightbox.setAttribute('data-kind', 'demo');
      lightboxFrame.src = demo;
      demoId = demo.replace(/^demos\//, '').replace(/\.html$/, '');
      demoAt = Date.now();
      track('demo', { id: demoId });
    } else {
      lightbox.setAttribute('data-kind', 'image');
      lightboxImg.src = trigger.getAttribute('data-zoom');
      lightboxImg.alt = trigger.querySelector('img') ? trigger.querySelector('img').alt : '';
    }

    lightboxCap.textContent = trigger.getAttribute('data-caption') || '';
    lightbox.classList.add('is-open');
    document.body.classList.add('is-locked');
    // אלמנט שזה עתה יצא מ-visibility:hidden אינו בר-מיקוד עד שמחושבת לו פריסה.
    // קריאת offsetHeight מאלצת reflow סינכרוני; ה-timeout הוא רשת ביטחון.
    void lightbox.offsetHeight;
    lightboxX.focus();
    if (document.activeElement !== lightboxX) {
      setTimeout(function () { lightboxX.focus(); }, 50);
    }
  }

  function closeLightbox() {
    if (!lightbox || !lightbox.classList.contains('is-open')) return;
    lightbox.classList.remove('is-open');
    document.body.classList.remove('is-locked');

    if (demoId) {
      track('demo_end', { id: demoId, sec: Math.round((Date.now() - demoAt) / 1000) });
      demoId = null;
    }

    if (lastFocused && lastFocused.focus) lastFocused.focus();
    // משחררים את המדיה רק אחרי אנימציית היציאה.
    // איפוס ה-iframe חשוב במיוחד — אחרת הדמו ממשיך לרוץ ברקע.
    setTimeout(function () {
      if (lightbox.classList.contains('is-open')) return;
      lightboxImg.src = '';
      lightboxFrame.src = '';
      lightbox.removeAttribute('data-kind');
    }, 300);
  }

  $$('[data-zoom], [data-demo]').forEach(function (btn) {
    btn.addEventListener('click', function () { openLightbox(btn); });
  });

  /* מלכודת פוקוס — חלון מודאלי חייב להחזיק את הפוקוס בתוכו.
     בתצוגת תמונה יש תחנה אחת (כפתור הסגירה), ובתצוגת דמו שתיים:
     הכפתור וה-iframe. Tab מהאחרונה חוזר לראשונה, ו-Shift+Tab להפך. */
  function trapStops() {
    var stops = [lightboxX];
    if (lightbox.getAttribute('data-kind') === 'demo') stops.push(lightboxFrame);
    return stops;
  }

  function onLightboxKeydown(e) {
    if (e.key !== 'Tab' || !lightbox.classList.contains('is-open')) return;
    var stops = trapStops();
    var first = stops[0];
    var last  = stops[stops.length - 1];

    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  if (lightbox) {
    lightboxX.addEventListener('click', closeLightbox);
    // לחיצה על הרקע סוגרת; לחיצה על התמונה עצמה לא
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) closeLightbox();
    });
    document.addEventListener('keydown', onLightboxKeydown);

    /* רשת הביטחון של המלכודת. ה-Tab האחרון בתוך ה-iframe של הדמו מתרחש
       במסמך אחר ולכן לא מגיע להאזנת המקלדת שלמעלה — הדפדפן פשוט מעביר
       את הפוקוס אל האלמנט הבא בדף שמאחור. כאן אנחנו מזהים כל מיקוד
       שנחת מחוץ לחלון בזמן שהוא פתוח, ומחזירים אותו פנימה. */
    document.addEventListener('focusin', function (e) {
      if (!lightbox.classList.contains('is-open')) return;
      if (lightbox.contains(e.target)) return;

      /* קריאה ל-focus() בתוך טיפול באירוע מיקוד מתבטלת — הדפדפן ממשיך
         להשלים את המעבר שכבר התחיל. דוחים לסבב הבא, ובודקים שוב את המצב
         שם: אם בינתיים החלון נסגר, לא חוטפים את הפוקוס מהמשתמש. */
      setTimeout(function () {
        if (lightbox.classList.contains('is-open') &&
            !lightbox.contains(document.activeElement)) {
          lightboxX.focus();
        }
      }, 0);
    });
  }

  /* ======================================================================
     הרשמה לניוזלטר מהרצועה
     השרת מחזיר תשובה אמיתית (CORS פתוח לאתר הזה), כך שהודעת ההצלחה
     מוצגת רק כשהבקשה באמת התקבלה. הניוזלטר חסום או נפל — קישור לדף ההרשמה.
     ====================================================================== */
  var newsForm = $('#newsForm');
  if (newsForm && window.fetch) {
    newsForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('#newsBtn'), box = $('#newsStatus'), label = btn.textContent;

      function show(ok, text) {
        box.className = 'form__status is-shown ' + (ok ? 'is-ok' : 'is-error');
        box.textContent = text;
      }

      btn.disabled = true;
      btn.textContent = 'רק רגע…';
      box.className = 'form__status';

      fetch(newsForm.action + 'api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: $('#newsEmail').value.trim() })
      }).then(function (res) {
        return res.json().then(function (data) { return { ok: res.ok, error: data.error }; });
      }).then(function (r) {
        if (!r.ok) { show(false, r.error || 'משהו השתבש, נסו שוב.'); return; }
        newsForm.classList.add('is-done');
        show(true, 'כמעט סיימנו. שלחנו לכם מייל, ולחיצה על הקישור שבו משלימה את ההרשמה. לא רואים? כדאי להציץ גם בספאם.');
        try { localStorage.setItem('promoNewsletter', JSON.stringify({ joined: true })); } catch (err) {}
        track('news_join');
      }).catch(function () {
        show(false, 'ההרשמה לא עברה. אפשר להירשם גם ');
        var a = document.createElement('a');
        a.href = newsForm.action;
        a.textContent = 'בדף ההרשמה';
        box.appendChild(a);
      }).then(function () {
        btn.disabled = false;
        btn.textContent = label;
      });
    });
  }

  /* ======================================================================
     חלון קופץ — הזמנה לניוזלטר
     נפתח פעם אחת, אחרי כמה שניות בדף. מי שסגר לא יראה אותו שוב חודש,
     ומי שלחץ "אני בפנים" לא יראה אותו יותר בכלל.
     ====================================================================== */
  (function setupPromo() {
    var promo = $('#promo');
    if (!promo || typeof promo.showModal !== 'function') return;   // דפדפן ישן — מוותרים בשקט

    var DELAY      = 10000;                   // כמה זמן בדף לפני שהחלון קופץ
    var SNOOZE     = 30 * 24 * 60 * 60 * 1000;  // אחרי סגירה — חודש שקט
    var KEY        = 'promoNewsletter';

    /* localStorage עלול להיחסם (גלישה פרטית, הגדרות פרטיות). במקרה כזה
       עדיף לא להציג בכלל מאשר להציג את החלון בכל כניסה מחדש. */
    function load() {
      try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return null; }
    }
    function save(v) {
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
    }

    var state = load();
    if (!state || state.joined || (state.closedAt && Date.now() - state.closedAt < SNOOZE)) return;

    /* לא קופצים באמצע משהו: כשהתפריט או צילום מסך פתוחים, כשממלאים את
       טופס הפנייה, או כשרצועת הניוזלטר כבר מול העיניים. מנסים שוב קצת אחר כך. */
    function isBusy() {
      if (document.body.classList.contains('is-locked')) return true;
      if (form && form.contains(document.activeElement)) return true;
      var bar = $('.newsletter-bar');
      if (bar) {
        var r = bar.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) return true;
      }
      return false;
    }

    function open() {
      var now = load();
      if (now && now.joined) return;   // נרשמו בינתיים בשדה שברצועה
      if (isBusy()) { setTimeout(open, 5000); return; }
      promo.showModal();
      document.body.classList.add('is-locked');
      track('promo_open');
    }

    // close נורה בכל דרך סגירה: X, "אולי בפעם אחרת", Esc ולחיצה על הרקע
    promo.addEventListener('close', function () {
      document.body.classList.remove('is-locked');
      var now = load();
      if (!now || !now.joined) {
        save({ closedAt: Date.now() });
        track('promo_close');
      }
    });

    $('#promoClose').addEventListener('click', function () { promo.close(); });
    $('#promoLater').addEventListener('click', function () { promo.close(); });

    /* לחיצה על הרקע — ב-<dialog> היא נרשמת כלחיצה על החלון עצמו, וכך גם
       לחיצה על השוליים הריקים שבתוך הכרטיס. לכן בודקים לפי המיקום אם
       הלחיצה נפלה מחוץ לכרטיס. */
    promo.addEventListener('click', function (e) {
      if (e.target !== promo) return;
      var r = promo.getBoundingClientRect();
      var outside = e.clientX < r.left || e.clientX > r.right ||
                    e.clientY < r.top  || e.clientY > r.bottom;
      if (outside) promo.close();
    });

    $('#promoCta').addEventListener('click', function () {
      save({ joined: true });
      track('promo_join');
      promo.close();
    });

    setTimeout(open, DELAY);
  })();

  /* ======================================================================
     טופס
     ====================================================================== */
  var form      = $('#leadForm');
  var statusBox = $('#formStatus');
  var submitBtn = $('#submitBtn');

  if (form) {

    var REQUIRED_TEXT = ['fullName', 'message'];

    function showStatus(type, html) {
      if (!statusBox) return;
      statusBox.className = 'form__status is-shown ' + (type === 'ok' ? 'is-ok' : 'is-error');
      statusBox.innerHTML = html;
    }

    function clearStatus() {
      if (statusBox) statusBox.className = 'form__status';
    }

    function setFieldError(name, hasError) {
      var input = form.elements[name];
      var el = input && input.length ? input[0] : input;
      var wrapper = el && el.closest ? el.closest('.field, .fieldset') : null;
      var errorEl = form.querySelector('[data-error-for="' + name + '"]');

      if (wrapper) wrapper.classList.toggle('has-error', hasError);
      if (errorEl) errorEl.style.display = hasError ? 'block' : 'none';
      if (el && el.setAttribute && !el.length) {
        el.setAttribute('aria-invalid', hasError ? 'true' : 'false');
      }
    }

    function isValidEmail(v) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
    }

    function isValidPhone(v) {
      var digits = v.replace(/\D/g, '');
      return digits.length >= 9 && digits.length <= 15;
    }

    /* focusin ולא input — כדי לספור גם מי שנגע בטופס ונטש בלי להקליד כלום */
    var formStarted = false;
    form.addEventListener('focusin', function () {
      if (formStarted) return;
      formStarted = true;
      track('form_start');
    });

    function validate() {
      var ok = true;
      var firstBad = null;

      REQUIRED_TEXT.forEach(function (name) {
        var el = form.elements[name];
        var value = (el.value || '').trim();
        var bad = !value;


        setFieldError(name, bad);
        if (bad) { ok = false; firstBad = firstBad || el; }
      });

      // מספיק טלפון או מייל — מה שנוח לפונה. מה שנכתב חייב להיות תקין.
      var tel  = form.elements.phone;
      var mail = form.elements.email;
      var hasTel  = !!tel.value.trim();
      var hasMail = !!mail.value.trim();
      var telBad  = hasTel ? !isValidPhone(tel.value) : !hasMail;
      var mailBad = hasMail && !isValidEmail(mail.value);
      setFieldError('phone', telBad);
      setFieldError('email', mailBad);
      if (telBad)  { ok = false; firstBad = firstBad || tel; }
      if (mailBad) { ok = false; firstBad = firstBad || mail; }

      if (firstBad && firstBad.focus) firstBad.focus();
      return ok;
    }

    function collect() {
      return {
        fullName:     form.elements.fullName.value.trim(),
        phone:        form.elements.phone.value.trim(),
        email:        form.elements.email.value.trim(),
        message:      form.elements.message.value.trim(),
        source:       'landing-page',
        pageUrl:      window.location.href,
        submittedAt:  new Date().toISOString()
      };
    }

    function asPlainText(d) {
      return [
        'פנייה חדשה מהאתר',
        '',
        'שם: ' + d.fullName,
        d.phone ? 'טלפון: ' + d.phone : '',
        d.email ? 'אימייל: ' + d.email : '',
        '',
        'במה אפשר לעזור: ' + d.message
      ].filter(function (line, i, arr) {
        return !(line === '' && arr[i - 1] === '');
      }).join('\n');
    }

    /* גיבוי אם השליחה נכשלה: קישור מייל מוכן עם כל הפרטים,
       כדי שפנייה לא תלך לאיבוד גם כשהשרת לא זמין. */
    function buildMailtoUrl(d) {
      return 'mailto:' + (CFG.email || '') +
             '?subject=' + encodeURIComponent('פנייה מהאתר — ' + d.fullName) +
             '&body=' + encodeURIComponent(asPlainText(d));
    }

    function fallbackHtml(d) {
      return '<a href="' + buildMailtoUrl(d) + '"><strong>שליחה במייל</strong></a>' +
             (CFG.phone ? ' או בטלפון <a href="tel:' + CFG.phone + '" dir="ltr">' + CFG.phone + '</a>' : '') + '.';
    }

    /* שליחה לשרת שמעביר את הפנייה למייל.
       ניסיון ראשון: fetch רגיל (מחזיר סטטוס אמיתי אם השרת מגדיר CORS).
       גיבוי: no-cors — עובד מול Make / n8n / Google Apps Script שלא מחזירים CORS.
       ב-no-cors התשובה אטומה, ולכן אי אפשר לדעת אם השרת קיבל — זה המחיר
       של שליחה מדף סטטי בלי שרת משלנו. */
    function sendToWebhook(url, data) {
      var body = JSON.stringify(data);

      return fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return true;
      }).catch(function () {
        return fetch(url, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: body
        }).then(function () { return true; });
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearStatus();

      // מלכודת ספאם — בוט שמילא את השדה המוסתר
      if (form.elements.company_website && form.elements.company_website.value) return;

      if (!validate()) {
        showStatus('error', 'חסרים כמה פרטים — סימנתי אותם למעלה.');
        // אילו שדות נכשלו — נקרא ישירות מהסימון ש-setFieldError כבר עשה ב-DOM
        track('form_error', {
          f: $$('[data-error-for]', form)
               .filter(function (el) { return el.style.display === 'block'; })
               .map(function (el) { return el.getAttribute('data-error-for'); })
               .join(',')
        });
        return;
      }

      var data = collect();

      // אין כתובת שליחה מוגדרת → לא מעמידים פנים שנשלח, ומציעים דרך חלופית
      if (!CFG.webhookUrl) {
        showStatus('error',
          '<strong>הטופס עדיין לא מחובר.</strong><br>' +
          'בינתיים אפשר ליצור קשר ישירות: ' + fallbackHtml(data));
        return;
      }

      submitBtn.classList.add('is-loading');
      submitBtn.disabled = true;
      var originalLabel = submitBtn.textContent;
      submitBtn.textContent = 'שולח…';

      sendToWebhook(CFG.webhookUrl, data)
        .then(function () {
          form.reset();
          showStatus('ok', '<strong>תודה, הפנייה התקבלה.</strong><br>אחזור אליכם באופן אישי בהקדם.');
          track('form_sent');
        })
        .catch(function () {
          showStatus('error',
            'משהו השתבש בשליחה. אפשר ' + fallbackHtml(data));
        })
        .finally(function () {
          submitBtn.classList.remove('is-loading');
          submitBtn.disabled = false;
          submitBtn.textContent = originalLabel;
        });
    });

    // ניקוי שגיאה תוך כדי הקלדה
    form.addEventListener('input', function (e) {
      var name = e.target.name;
      if (REQUIRED_TEXT.indexOf(name) > -1) setFieldError(name, false);
      if (name === 'email' || name === 'phone') { setFieldError('email', false); setFieldError('phone', false); }
    });

  }

})();
