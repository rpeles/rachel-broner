/* המזכירה האישית לקבלות: הדף רק בונה קישורים לג'ימייל וליומן של גוגל. לא שומר כלום ולא שולח כלום. */
(function () {
  "use strict";

  var MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
  // [שם, משולם פעם בחודשיים]
  var COMMON = [["טלפון"], ["אינטרנט"], ["שכירות"], ["חשמל", 1], ["ארנונה", 1], ["ביטוח"], ["תוכנות"], ["רואה חשבון"], ["דלק"]];
  var WORDS = "subject:(קבלה OR הקבלה OR קבלות OR חשבונית OR חשבוניות OR receipt OR invoice)";
  var LABEL = "קבלות", SENT = "נשלחה";

  var $ = function (id) { return document.getElementById(id); };
  var items = COMMON.map(function (c) { return { name: c[0], bi: !!c[1], on: false, mine: false }; });

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "/" + (d.getMonth() + 1) + "/" + d.getDate(); }
  function gmail(q) { return "https://mail.google.com/mail/u/0/#search/" + encodeURIComponent(q); }

  /* ג'ימייל קורא תאריכים לפי שעון קליפורניה, ולכן מתחילים יום קודם: עדיף כמה שעות מיותרות מקבלה שנופלת בחוץ */
  function startDate() { var v = $("start").value.split("-"); return new Date(+v[0], +v[1] - 1, 1); }
  function pendingQuery() { var d = startDate(); d.setDate(0); return "label:" + LABEL + " -label:" + SENT + " after:" + ymd(d); }
  function yearQuery(y) { return "label:" + LABEL + " after:" + (y - 1) + "/12/31 before:" + (y + 1) + "/1/1"; }

  /* ---------- היומן ---------- */
  function firstSunday() {
    var n = new Date();
    for (var i = 0; i < 3; i++) {
      var d = new Date(n.getFullYear(), n.getMonth() + i, 1, 10);
      d.setDate(1 + (7 - d.getDay()) % 7);
      if (d > n) return d;
    }
  }
  function calendarLink() {
    var d = firstSunday(), day = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
    var list = items.filter(function (it) { return it.on; }).map(function (it) { return it.name + (it.bi ? " (פעם בחודשיים)" : ""); });
    var text = "הקבלות שעוד לא נשלחו:\n" + gmail(pendingQuery()) + "\n\n" +
      (list.length ? "לבדוק שהגיעו: " + list.join(", ") + ".\n\n" : "") +
      "לסמן את כולן, שלוש הנקודות ⋮, \"העברה כקובץ מצורף\" ולשלוח לרואה החשבון. אחר כך סמל התוויות: \"" + SENT + "\"." +
      (location.protocol === "https:" ? "\n\nההסבר המלא: " + location.origin + location.pathname : "");
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("הקבלות של החודש שנגמר") +
      "&dates=" + day + "T100000/" + day + "T101500&ctz=Asia/Jerusalem&recur=" + encodeURIComponent("RRULE:FREQ=MONTHLY;BYDAY=1SU") +
      "&details=" + encodeURIComponent(text);
  }

  function update() {
    $("cal").href = calendarLink();
    $("tryNow").href = gmail(pendingQuery());
  }

  /* ---------- מה צריך להגיע ---------- */
  function drawChips() {
    var box = $("chips");
    box.textContent = "";
    items.forEach(function (it, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = it.name;
      b.setAttribute("aria-pressed", it.on ? "true" : "false");
      if (it.mine) b.title = "ללחוץ כדי להסיר";
      b.addEventListener("click", function () {
        if (it.mine) items.splice(i, 1); else it.on = !it.on;
        drawChips();
        update();
        var again = box.children[Math.min(i, box.children.length - 1)];
        if (again) again.focus();
      });
      box.appendChild(b);
    });
  }
  $("addForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = $("addName").value.replace(/\s+/g, " ").trim();
    if (!v) return;
    var same = items.filter(function (it) { return it.name === v; })[0];
    if (same) same.on = true; else items.push({ name: v, bi: false, on: true, mine: true });
    $("addName").value = "";
    drawChips();
    update();
  });

  /* ---------- מאיזה חודש: ברירת המחדל היא החודש שנגמר ---------- */
  (function () {
    var sel = $("start"), n = new Date();
    for (var i = 0; i < 13; i++) {
      var d = new Date(n.getFullYear(), n.getMonth() - i, 1), o = document.createElement("option");
      o.value = d.getFullYear() + "-" + (d.getMonth() + 1);
      o.textContent = MONTHS[d.getMonth()] + " " + d.getFullYear();
      if (i === 1) o.selected = true;
      sel.appendChild(o);
    }
    sel.addEventListener("change", update);
  })();

  /* ---------- שנה שלמה ---------- */
  (function () {
    var box = $("years"), y = new Date().getFullYear();
    for (var k = y; k > y - 4; k--) {
      var a = document.createElement("a");
      a.className = "btn btn--small btn--line";
      a.href = gmail(yearQuery(k));
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = "הקבלות של " + k;
      box.appendChild(a);
    }
  })();

  /* ---------- חמישה שלבים: רואים אחד בכל פעם, ומה שהושלם מקבל ✓ בפס ההתקדמות ---------- */
  var stages = [].slice.call(document.querySelectorAll(".stage")), cells = [].slice.call(document.querySelectorAll(".cell"));
  var cur = 1, done = {}, calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function show(n, from) {
    cur = n;
    stages.forEach(function (s) { var on = +s.getAttribute("data-step") === n; s.classList.toggle("is-on", on); s.hidden = false; });
    cells.forEach(function (c) {
      var k = +c.getAttribute("data-go"), box = c.querySelector(".cell__box");
      c.classList.toggle("is-done", !!done[k]);
      box.textContent = done[k] ? "✓" : k;
      if (k === n) c.setAttribute("aria-current", "step"); else c.removeAttribute("aria-current");
      c.setAttribute("aria-label", "שלב " + k + ": " + c.querySelector(".cell__name").textContent + (done[k] ? ", הושלם" : ""));
      if (k === from && !calm) { box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop"); }
    });
    var all = Object.keys(done).length === 5;
    $("count").textContent = n === 6 ? "חמישה מתוך חמישה" : "שלב " + n + " מתוך 5";
    $("trackStamp").hidden = !all;
    $("wiz").classList.toggle("is-end", n === 6);
    if (n === 6 && !calm) { var st = $("trackStamp"); st.classList.remove("thump"); void st.offsetWidth; st.classList.add("thump"); }
    var head = document.querySelector('.stage[data-step="' + n + '"] h2');
    if (from !== undefined && head) {
      var top = $("wiz").getBoundingClientRect().top;
      if (top < 0) $("wiz").scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
      head.focus({ preventScroll: true });
    }
  }
  function nextDateText() {
    var d = firstSunday();
    return " (בפעם הראשונה ב-" + d.getDate() + " ב" + MONTHS[d.getMonth()] + ")";
  }

  document.documentElement.classList.add("js");
  stages.forEach(function (s) {
    var n = +s.getAttribute("data-step");
    var nx = s.querySelector("[data-next]"), bk = s.querySelector("[data-back]");
    if (nx) nx.addEventListener("click", function () {
      done[n] = true;
      // הבא בתור: השלב הפתוח הראשון אחרי זה, ואם אין, שלב שדילגו עליו. כשהכול מוכן: הסיום
      var after = 0, first = 0;
      for (var k = 1; k <= 5; k++) if (!done[k]) { if (!first) first = k; if (k > n && !after) after = k; }
      show(after || first || 6, n);
    });
    if (bk) bk.addEventListener("click", function () { show(n - 1, -1); });
  });
  cells.forEach(function (c) { c.addEventListener("click", function () { show(+c.getAttribute("data-go"), -1); }); });

  $("filterLink").href = gmail(WORDS);
  $("seeAll").href = gmail("label:" + LABEL);
  $("nextDate").textContent = nextDateText();
  drawChips();
  update();
  show(1);
})();
