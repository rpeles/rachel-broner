/* לוח הקבלות. הכול קורה בדפדפן: אין שליחה לשרת, והנתונים נשמרים רק ב-localStorage של המשתמשת. */
(function () {
  "use strict";

  var KEY = "receipts-board-v1";
  var MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
  var COMMON = [["טלפון"], ["אינטרנט"], ["שכירות"], ["חשמל", 1], ["ארנונה", 1], ["ביטוח"], ["תוכנות"], ["רואה חשבון"], ["דלק"]];
  var WORDS = "subject:(קבלה OR הקבלה OR קבלות OR חשבונית OR חשבוניות OR receipt OR invoice)";
  // A new board opens on the year of the month that just ended (in January: last year).
  var FIRST = 2015, START = (function () { var n = new Date(); return n.getMonth() === 0 ? n.getFullYear() - 1 : n.getFullYear(); })(), LAST = Math.max(2027, new Date().getFullYear());

  var $ = function (id) { return document.getElementById(id); };
  var demo = false, justFilled = null;

  function blank() { return { year: START, mode: "self", rowsBy: {}, marks: {}, receipts: [] }; }
  /* לכל שנה רשימת הוצאות משלה, כדי ששינוי בשנה אחת לא ייצור "חסרים" בשנה אחרת */
  function cur() { return st.rowsBy[st.year] || (st.rowsBy[st.year] = []); }
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.rows)) { s.rowsBy = {}; s.rowsBy[START] = s.rows; delete s.rows; s.year = START; } if (s && s.rowsBy && Array.isArray(s.receipts) && s.marks) return s; } catch (e) { /* מתחילות מחדש */ }
    return blank();
  }
  function save() { if (demo) return; try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* הדפדפן חוסם שמירה */ } }
  var st = load();

  /* ---------- עזרים ---------- */
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function fill(node, kids) { node.textContent = ""; kids.forEach(function (c) { if (c) node.appendChild(c); }); }
  function norm(s) { return String(s || "").replace(/["'׳״.,()\-]/g, "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function label(r) { return r.company ? r.name + " (" + r.company + ")" : r.name; }
  function ymd(y, m, d) { var t = new Date(y, m - 1, d); return t.getFullYear() + "/" + (t.getMonth() + 1) + "/" + t.getDate(); }
  function gmail(q) { return "https://mail.google.com/mail/u/0/#search/" + encodeURIComponent(q); }
  function monthLink(y, m) { return gmail(WORDS + " after:" + ymd(y, m, 1) + " before:" + ymd(y, m + 1, 1)); }
  /* חיפוש לפי ספק: עד ה-20 בחודש שאחרי, כי חשבונות מגיעים באיחור */
  function rowLink(r, y, p) { return gmail('"' + (r.company || r.name).replace(/"/g, "") + '" after:' + ymd(y, p.from, 1) + " before:" + ymd(y, p.to + 1, 20)); }

  function uid() { return Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36); }
  function pad(n) { return ("0" + n).slice(-2); }
  function toast(t) { $("toast").textContent = t; clearTimeout(toast.t); toast.t = setTimeout(function () { $("toast").textContent = ""; }, 6000); }

  /* ---------- הקבצים עצמם: נשמרים ב-IndexedDB של הדפדפן, ולא נשלחים לשום מקום ---------- */
  var MAX = 25 * 1024 * 1024, own = [], files = own, target = null, dbp = null;
  function db() {
    if (!dbp) dbp = new Promise(function (ok, no) {
      var q = indexedDB.open(KEY, 1);
      q.onupgradeneeded = function () { q.result.createObjectStore("files", { keyPath: "id" }); };
      q.onsuccess = function () { ok(q.result); };
      q.onerror = function () { no(q.error); };
    });
    return dbp;
  }
  function store(work) {
    if (demo) return Promise.resolve();
    return db().then(function (d) {
      return new Promise(function (ok, no) {
        var t = d.transaction("files", "readwrite"), q = work(t.objectStore("files"));
        t.oncomplete = function () { ok(q && q.result); };
        t.onerror = t.onabort = function () { no(t.error); };
      });
    });
  }
  function rowById(y, id) { return (st.rowsBy[y] || []).filter(function (r) { return r.id === id; })[0] || null; }
  function filesIn(y, rid, a, b) { return files.filter(function (f) { return f.y === y && f.rid === rid && f.m >= a && f.m <= b; }); }
  function othersIn(y, m) { return files.filter(function (f) { return f.y === y && f.m === m && !rowById(y, f.rid); }); }
  function yearFiles() { return files.filter(function (f) { return f.y === st.year; }).sort(function (a, b) { return a.m - b.m; }); }
  /* rid ריק = קבלה שלא שייכת להוצאה קבועה */
  function keep(file, y, m, rid) {
    if (file.size > MAX) return "big";
    if (files.some(function (f) { return f.y === y && f.m === m && f.rid === rid && f.name === file.name && f.blob.size === file.size; })) return "dup";
    var f = { id: uid(), y: y, m: m, rid: rid, name: file.name, blob: file };
    files.push(f);
    store(function (s) { s.put(f); }).catch(function () { toast("הדפדפן לא הצליח לשמור את הקבצים. כדאי להוריד אותם בשלב 4 לפני שסוגרים את הדף."); });
    return "ok";
  }
  function attach(list, t) {
    var big = 0, n = 0;
    Array.prototype.forEach.call(list, function (file) { var r = keep(file, t.y, t.m, t.rid); if (r === "big") big++; else n++; });
    var r = rowById(t.y, t.rid);
    if (r && n) periods(r).forEach(function (p) { if (p.from <= t.m && p.to >= t.m) delete st.marks[key(t.y, r, p)]; });
    if (big) toast(big === 1 ? "קובץ אחד גדול מדי (מעל 25MB) ולא צורף." : big + " קבצים גדולים מדי (מעל 25MB) ולא צורפו.");
    draw();
  }
  function drop(f) { files.splice(files.indexOf(f), 1); store(function (s) { s.delete(f.id); }).catch(function () { /* לא היה שמור */ }); draw(); }

  /* ---------- קובץ ZIP אחד, עם תיקייה לכל חודש ---------- */
  function safe(s) { return String(s).replace(/[\\\/:*?"<>|\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80).replace(/[. ]+$/, ""); }
  function entries() {
    var used = {};
    return yearFiles().map(function (f) {
      var r = rowById(f.y, f.rid), dot = f.name.lastIndexOf("."), ext = dot > 0 ? f.name.slice(dot).toLowerCase().replace(/[^.a-z0-9]/g, "") : "";
      var base = r ? safe(r.name + " " + r.company) : safe(dot > 0 ? f.name.slice(0, dot) : f.name);
      if (r && r.bi) base += " " + periods(r).filter(function (p) { return p.from <= f.m && p.to >= f.m; })[0].name;
      var path = pad(f.m) + " " + MONTHS[f.m - 1] + "/" + (base || "קבלה"), full = path + ext, i = 2;
      while (used[full.toLowerCase()]) full = path + " " + (i++) + ext;
      used[full.toLowerCase()] = 1;
      return { path: full, blob: f.blob };
    });
  }
  var TABLE = null;
  function crc(b) {
    if (!TABLE) { TABLE = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABLE[n] = c >>> 0; } }
    var x = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) x = TABLE[(x ^ b[i]) & 255] ^ (x >>> 8);
    return (x ^ 0xFFFFFFFF) >>> 0;
  }
  function bytes(fields) {   // [גודל, ערך], little-endian
    var v = new DataView(new ArrayBuffer(fields.reduce(function (t, f) { return t + f[0]; }, 0))), o = 0;
    fields.forEach(function (f) { if (f[0] === 2) v.setUint16(o, f[1], true); else v.setUint32(o, f[1], true); o += f[0]; });
    return v.buffer;
  }
  function zip(list) {
    var now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
    return Promise.all(list.map(function (e) { return e.blob.arrayBuffer(); })).then(function (bufs) {
      var body = [], dir = [], off = 0, dirSize = 0;
      bufs.forEach(function (buf, i) {
        var name = new TextEncoder().encode(list[i].path), n = buf.byteLength;
        /* 0x0800 = שמות קבצים ב-UTF-8, כדי שהעברית תוצג נכון */
        var common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc(new Uint8Array(buf))], [4, n], [4, n], [2, name.length], [2, 0]];
        body.push(bytes([[4, 0x04034b50]].concat(common)), name, buf);
        dir.push(bytes([[4, 0x02014b50], [2, 20]].concat(common, [[2, 0], [2, 0], [2, 0], [4, 0], [4, off]])), name);
        off += 30 + name.length + n; dirSize += 46 + name.length;
      });
      return new Blob(body.concat(dir, [bytes([[4, 0x06054b50], [2, 0], [2, 0], [2, list.length], [2, list.length], [4, dirSize], [4, off], [2, 0]])]), { type: "application/zip" });
    });
  }
  function saveAs(blob, name) {
    var a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ---------- חודשים, תקופות ומצבים ---------- */
  function isOver(y, m) { var n = new Date(); return y * 12 + m < n.getFullYear() * 12 + n.getMonth() + 1; }
  function periods(r) {
    var out = [];
    for (var m = 1; m <= 12; m += r.bi ? 2 : 1) out.push(r.bi ? { from: m, to: m + 1, name: MONTHS[m - 1] + "-" + MONTHS[m] } : { from: m, to: m, name: MONTHS[m - 1] });
    return out;
  }
  function rowOf(rc) {
    var k = norm(rc.k), s = norm(rc.s), hit = null;
    var rows = st.rowsBy[rc.y] || [];
    rows.forEach(function (r) { if (!hit && k && k === norm(r.name)) hit = r; });
    rows.forEach(function (r) { var c = norm(r.company); if (!hit && c.length > 1 && s.indexOf(c) !== -1) hit = r; });
    return hit;
  }
  function key(y, r, p) { return y + "|" + r.id + "|" + p.from; }
  /* 0 חסר, 1 יש, 2 לא הייתה הוצאה. סימון ידני גובר על מה שהגיע מה-AI. */
  function stateOf(y, r, p) {
    var manual = st.marks[key(y, r, p)];
    if (manual !== undefined) return manual;
    if (filesIn(y, r.id, p.from, p.to).length) return 1;
    return st.receipts.some(function (rc) { return rc.y === y && rc.m >= p.from && rc.m <= p.to && rowOf(rc) === r; }) ? 1 : 0;
  }
  function gaps() {
    return cur().map(function (r) {
      return { r: r, ps: periods(r).filter(function (p) { return isOver(st.year, p.to) && stateOf(st.year, r, p) === 0; }) };
    }).filter(function (g) { return g.ps.length; });
  }

  /* ---------- שלב 1 ---------- */
  function addRow(name, bi) {
    name = name.trim();
    if (!name || cur().some(function (r) { return norm(r.name) === norm(name); })) return;
    cur().push({ id: "r" + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name: name, company: "", bi: !!bi });
  }
  function removeRow(r) {
    st.rowsBy[st.year] = cur().filter(function (x) { return x !== r; });
    Object.keys(st.marks).forEach(function (k) { if (k.indexOf(st.year + "|" + r.id + "|") === 0) delete st.marks[k]; });
  }
  function drawRows() {
    fill($("chips"), COMMON.map(function (c) {
      var r = cur().filter(function (x) { return x.name === c[0]; })[0];
      return el("button", { type: "button", class: "chip", "aria-pressed": r ? "true" : "false", "data-k": "chip" + c[0], text: c[0], onclick: function () { if (r) removeRow(r); else addRow(c[0], c[1]); draw(); } });
    }));
    fill($("rows"), cur().map(function (r) {
      return el("div", { class: "row" }, [
        el("span", { class: "row__n", text: r.name }),
        el("input", { type: "text", maxlength: 40, value: r.company, placeholder: "שם החברה, אם רוצים", "aria-label": "שם החברה של " + r.name, autocomplete: "off", oninput: function (e) { r.company = e.target.value.trim(); drawBoard(); } }),
        el("label", { class: "bi" }, [el("input", { type: "checkbox", checked: r.bi, "data-k": "bi" + r.id, onchange: function (e) {
          r.bi = e.target.checked;
          Object.keys(st.marks).forEach(function (k) { if (k.indexOf(st.year + "|" + r.id + "|") === 0) delete st.marks[k]; });
          draw();
        } }), "פעם בחודשיים"]),
        el("button", { type: "button", class: "link", "aria-label": "להסיר את " + r.name, text: "להסיר", onclick: function () { removeRow(r); draw(); } })
      ]);
    }).concat(cur().length ? [el("p", { class: "rows__tip", text: "כדאי לכתוב את שם החברה. כך החיפוש של קבלה חסרה יהיה מדויק יותר. הרשימה הזאת שייכת רק ל-" + st.year + ". שינוי כאן לא משפיע על שנים אחרות." })] : []));
  }

  /* ---------- שלב 2 ---------- */
  function monthFull(y, m) {
    var here = cur().map(function (r) { return { r: r, p: periods(r).filter(function (p) { return p.to === m; })[0] }; }).filter(function (x) { return x.p; });
    return here.length > 0 && here.every(function (x) { return stateOf(y, x.r, x.p) !== 0; });
  }
  function clip(y, m, rid, n, what) {
    return el("button", { type: "button", class: "clip" + (n ? " clip--has" : ""), "data-k": "clip" + y + "|" + m + "|" + rid, title: "לצרף קבלה",
      "aria-label": "לצרף קבלה: " + what + (n ? ". צורפו " + n : ""),
      onclick: function () { target = { y: y, m: m, rid: rid }; $("pick").value = ""; $("pick").click(); } },
    [el("span", { class: "clip__i", "aria-hidden": "true" }), n ? el("span", { class: "clip__n", "aria-hidden": "true", text: n }) : null]);
  }
  function drawMonths() {
    var y = st.year;
    fill($("months"), MONTHS.map(function (name, i) {
      var m = i + 1, over = isOver(y, m), full = monthFull(y, m);
      var lines = cur().map(function (r) {
        var p = periods(r).filter(function (x) { return x.to === m; })[0];
        if (!p) return null;
        var s = stateOf(y, r, p), id = key(y, r, p);
        return el("li", { class: "line", "data-rid": r.id }, [el("button", {
          type: "button", class: "mark", "data-s": s, "data-k": id,
          "aria-label": r.name + ", " + p.name + ": " + ["אין עדיין", "יש", "לא הייתה הוצאה"][s],
          onclick: function () { var was = monthFull(y, m), next = (s + 1) % 3; delete st.marks[id]; if (stateOf(y, r, p) !== next) st.marks[id] = next; justFilled = !was && monthFull(y, m) ? m : null; draw(); }
        }, [
          el("span", { class: "mark__t" }, [r.name, r.bi ? el("small", { text: p.name }) : null]),
          el("span", { class: "box", "aria-hidden": "true", text: ["", "✓", "–"][s] })
        ]), clip(y, m, r.id, filesIn(y, r.id, p.from, p.to).length, r.name + ", " + p.name)]);
      });
      lines.push(el("li", { class: "line" }, [el("span", { class: "line__other", text: "קבלות אחרות" }), clip(y, m, "", othersIn(y, m).length, "קבלות אחרות, " + name)]));
      var more = st.receipts.filter(function (rc) { return rc.y === y && rc.m === m && !rowOf(rc); }).length;
      return el("li", { class: "slip" + (full ? " slip--full" : "") + (over ? "" : " slip--wait"), "data-m": m }, [
        el("div", { class: "slip__paper" }, [
          el("h3", { class: "slip__month", text: name }),
          el("a", { class: "slip__gmail", href: monthLink(y, m), target: "_blank", rel: "noopener", "aria-label": "לחפש בג'ימייל קבלות של " + name + " " + y, text: "לחפש בג'ימייל" }),
          el("ul", {}, lines),
          more ? el("p", { class: "slip__more", text: more === 1 ? "ברשימה מה-AI: עוד קבלה אחת" : "ברשימה מה-AI: עוד " + more + " קבלות" }) : null,
          over ? null : el("p", { class: "slip__wait", text: "החודש עוד לא נגמר" }),
          el("div", { class: "slip__pad" })
        ]),
        full ? el("span", { class: "stamp" + (justFilled === m ? " pop" : ""), text: "הכול כאן" }) : null
      ]);
    }));
    justFilled = null;
  }

  function promptText() {
    var kinds = cur().map(function (r) { return r.name; }).concat(["אחר"]).join(", ");
    return "מצורפות קבלות וחשבוניות של העסק שלי. נא להכין מהן רשימה.\n" +
      "כל קבלה בשורה אחת, בדיוק בסדר הזה, עם הסימן | בין החלקים:\n" +
      "תאריך | ספק | סכום | סוג | שם הקובץ\n\n" +
      "תאריך: מה שכתוב על הקבלה, בצורה 31/01/" + st.year + "\n" +
      "סכום: הסכום הכולל ששולם. אם זה לא בשקלים, להוסיף את סימן המטבע\n" +
      "סוג: רק אחד מאלה: " + kinds + "\n" +
      "שם הקובץ: השם המדויק של הקובץ שצירפתי, כולל הסיומת\n\n" +
      "פרט שלא ברור: לכתוב ? ולא לנחש.\n" +
      "בלי כותרת, בלי הסברים ובלי שורות נוספות.";
  }

  /* ---------- קריאת התשובה של ה-AI ---------- */
  function parseDate(s) {
    var a = /(^|\D)(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})(\D|$)/.exec(s), d, m, y;
    if (a) { y = +a[2]; m = +a[3]; d = +a[4]; }
    else { a = /(^|\D)(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4}|\d{2})(\D|$)/.exec(s); if (!a) return null; d = +a[2]; m = +a[3]; y = +a[4]; if (y < 100) y += 2000; }
    return m >= 1 && m <= 12 && d >= 1 && d <= 31 ? { y: y, m: m, d: d } : null;
  }
  function parseSum(s) {
    var n = /-?\d[\d,]*(\.\d+)?/.exec(s || "");
    var cur = /\$|USD|דולר/i.test(s) ? "$" : /€|EUR|יורו/i.test(s) ? "€" : /£|GBP/i.test(s) ? "£" : "₪";
    return { a: n ? parseFloat(n[0].replace(/,/g, "")) : null, c: cur };
  }
  function readAnswer(text) {
    var res = { added: 0, dup: 0, bad: 0, other: 0, years: {} };
    text.replace(/[‎‏‪-‮⁦-⁩]/g, "").split(/\r?\n/).forEach(function (line) {
      var l = line.trim().replace(/^\|/, "").replace(/\|$/, "").replace(/\*\*/g, "");
      if (!l || /^[\s|:\-–—`]+$/.test(l) || !/[|\t;]/.test(l)) { if (parseDate(l)) res.bad++; return; }
      var c = l.split(l.indexOf("|") !== -1 ? "|" : l.indexOf("\t") !== -1 ? "\t" : ";").map(function (x) { return x.trim(); });
      var di = -1, date = null;
      c.forEach(function (x, i) { if (!date) { date = parseDate(x); if (date) di = i; } });
      if (!date) { if (!/תאריך/.test(l)) res.bad++; return; }
      var rest = c.slice(di + 1);
      if (rest.length < 2 || !rest[0]) { res.bad++; return; }
      if (date.y < FIRST || date.y > LAST) { res.other++; return; }
      var sum = parseSum(rest[1]);
      var rc = { y: date.y, m: date.m, d: date.d, s: rest[0].slice(0, 80), a: sum.a, c: sum.c, k: (rest[2] || "אחר").slice(0, 40), f: (rest[3] || "").replace(/`/g, "").slice(0, 200) };
      var same = st.receipts.filter(function (x) { return x.y === rc.y && x.m === rc.m && x.d === rc.d && x.a === rc.a && norm(x.s) === norm(rc.s); })[0];
      if (same) { res.dup++; if (rc.f) same.f = rc.f; return; }
      st.receipts.push(rc); res.added++;
      if (rc.y !== st.year) res.years[rc.y] = (res.years[rc.y] || 0) + 1;
    });
    return res;
  }
  function fillMessage(r) {
    if (!r.added && !r.dup && !r.bad && !r.other) return "לא מצאתי כאן קבלות. כדאי לבדוק שהעתקת את כל התשובה, עם השורות והסימן |.";
    var t = [r.added === 1 ? "נוספה קבלה אחת ללוח." : r.added ? "נוספו " + r.added + " קבלות ללוח." : "לא נוספו קבלות חדשות."];
    Object.keys(r.years).forEach(function (y) { t.push(r.years[y] === 1 ? "אחת מהן נכנסה ללוח של " + y + "." : r.years[y] + " מהן נכנסו ללוח של " + y + "."); });
    if (r.dup) t.push(r.dup === 1 ? "אחת כבר הייתה כאן." : r.dup + " כבר היו כאן.");
    if (r.other) t.push(r.other === 1 ? "לאחת השנה לא נראית נכונה, והיא לא נכנסה." : "ל-" + r.other + " השנה לא נראית נכונה, והן לא נכנסו.");
    if (r.bad) t.push(r.bad === 1 ? "שורה אחת לא הייתה ברורה, וצריך לסמן אותה לבד." : r.bad + " שורות לא היו ברורות, וצריך לסמן אותן לבד.");
    return t.join(" ");
  }
  function money(a, c) { return a === null ? "לא ברור" : c + a.toLocaleString("he-IL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function ofYear() { return st.receipts.filter(function (x) { return x.y === st.year; }).sort(function (a, b) { return a.m - b.m || a.d - b.d; }); }
  function day(x) { return ("0" + x.d).slice(-2) + "/" + ("0" + x.m).slice(-2) + "/" + x.y; }
  function drawList() {
    var rs = ofYear();
    if (!rs.length) { fill($("list"), []); return; }
    var open = $("list").querySelector("details"); open = open && open.open;
    var total = rs.reduce(function (t, x) { return t + (x.c === "₪" && x.a !== null ? x.a : 0); }, 0);
    var out = rs.filter(function (x) { return x.c !== "₪" || x.a === null; }).length;
    fill($("list"), [el("details", { open: open }, [
      el("summary", { text: "הקבלות שנקלטו: " + rs.length }),
      el("div", { class: "tbl" }, [el("table", {}, [
        el("thead", {}, [el("tr", {}, ["תאריך", "ספק", "סכום", "סוג", ""].map(function (h) { return el("th", { text: h }); }))]),
        el("tbody", {}, rs.map(function (x) {
          return el("tr", {}, [el("td", { text: day(x) }), el("td", { text: x.s }), el("td", { class: "sum", text: money(x.a, x.c) }), el("td", { text: x.k }),
            el("td", {}, [el("button", { type: "button", class: "link", "aria-label": "למחוק את הקבלה של " + x.s + " מ-" + day(x), text: "למחוק", onclick: function () { st.receipts.splice(st.receipts.indexOf(x), 1); draw(); } })])]);
        }))
      ])]),
      el("p", { class: "note", text: "סך הכול בשקלים: " + money(total, "₪") + "." + (out ? " לא כולל " + (out === 1 ? "קבלה אחת" : out + " קבלות") + " במטבע אחר או בלי סכום ברור." : "") }),
      el("button", { type: "button", class: "btn btn--small btn--line", text: "להוריד לאקסל", onclick: download })
    ])]);
  }
  function cell(v) { v = String(v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
  function csv() {
    return "﻿" + [["תאריך", "ספק", "סכום", "מטבע", "סוג"].map(cell).join(",")].concat(ofYear().map(function (x) {
      return [cell(day(x)), cell(x.s), x.a === null ? "" : x.a, cell(x.c), cell(x.k)].join(",");
    })).join("\r\n");
  }
  function download() {
    saveAs(new Blob([csv()], { type: "text/csv;charset=utf-8" }), "קבלות-" + st.year + ".csv");
  }

  function drawFiles() {
    var fs = yearFiles(), box = $("fileList"), open = box.querySelector("details"); open = open && open.open;
    $("zipBtn").hidden = !fs.length;
    $("zipText").textContent = fs.length ? (fs.length === 1 ? "אספת קבלה אחת" : "אספת " + fs.length + " קבלות") + " מ-" + st.year + ". הן יורדות יחד, עם תיקייה לכל חודש ושם ברור לכל קבלה." : "צירפת קבצים עם האטב? הם ייאספו כאן, ותוכלי להוריד את כולם בקובץ אחד, מסודר לפי חודשים.";
    fill(box, fs.length ? [el("details", { open: open }, [el("summary", { text: "הקבצים שנאספו" }), el("div", { class: "tbl" }, [el("table", {}, [
      el("thead", {}, [el("tr", {}, ["חודש", "הוצאה", "קובץ", ""].map(function (h) { return el("th", { text: h }); }))]),
      el("tbody", {}, fs.map(function (f) {
        var r = rowById(f.y, f.rid);
        return el("tr", {}, [el("td", { text: MONTHS[f.m - 1] }), el("td", { text: r ? r.name : "אחר" }), el("td", {}, [el("bdi", { text: f.name })]),
          el("td", {}, [el("button", { type: "button", class: "link", "aria-label": "להסיר את הקובץ " + f.name, text: "להסיר", onclick: function () { drop(f); } })])]);
      }))
    ])])])] : []);
  }

  /* ---------- שלבים 3 ו-4 ---------- */
  function names(ps) { return ps.map(function (p) { return p.name; }).join(", "); }
  function drawMissing() {
    var g = gaps(), n = g.reduce(function (t, x) { return t + x.ps.length; }, 0), kids;
    var started = cur().some(function (r) { return periods(r).some(function (p) { return isOver(st.year, p.to); }); });
    if (!cur().length) kids = [el("p", { class: "hint", text: "כאן יופיעו הקבלות שחסרות לך. מתחילות בשלב 1, בבחירת ההוצאות הקבועות." })];
    else if (!started) kids = [el("p", { class: "hint", text: "עוד לא נגמר חודש ב-" + st.year + ", אז אין מה שיחסר." })];
    else if (!n) kids = [el("p", { class: "big big--ok", text: "לא חסר כלום. כל הקבלות הקבועות כאן." })];
    else kids = [el("p", { class: "big", text: n === 1 ? "חסרה לך קבלה אחת" : "חסרות לך " + n + " קבלות" }),
      el("p", { class: "hint", text: "לחיצה על חודש מחפשת את הקבלה הזאת בג'ימייל. לא נמצאה? העתיקי בקשה מוכנה ושלחי לספק." })
    ].concat(g.map(function (x) {
      return el("div", { class: "gap" }, [
        el("p", {}, [el("b", { text: label(x.r) + ":" })].concat(x.ps.map(function (p) { return el("a", { href: rowLink(x.r, st.year, p), target: "_blank", rel: "noopener", text: p.name }); }))),
        el("button", { type: "button", class: "btn btn--small btn--line", "data-k": "ask" + x.r.id, "aria-label": "להעתיק בקשה לספק: " + x.r.name, text: "להעתיק בקשה לספק", onclick: function (e) {
          copy("שלום,\nחסרה לי הקבלה על " + x.r.name + " עבור " + names(x.ps) + " " + st.year + ".\nאשמח לקבל אותה במייל חוזר.\nתודה", e.currentTarget);
        } })
      ]);
    }));
    fill($("missing"), kids);
  }
  function driveLink() { var v = (st.drive || {})[st.year] || ""; return /^https:\/\/drive\.google\.com\/\S+$/.test(v) ? v : ""; }
  function mailText() {
    var g = gaps(), link = driveLink(), zipToo = yearFiles().length > 0;
    return "שלום,\n" + (link ? "הקבלות של העסק לשנת " + st.year + " נמצאות בתיקייה הזאת:\n" + link + (zipToo ? "\nמצורף גם קובץ עם קבלות נוספות." : "") : (zipToo ? "מצורפות הקבלות של העסק לשנת " : "שלחתי לך במיילים את הקבלות של העסק לשנת ") + st.year + ".") + "\n" +
      (g.length ? "\nעוד חסרות לי, ואשלים בהמשך:\n" + g.map(function (x) { return label(x.r) + ": " + names(x.ps); }).join("\n") + "\n" : "") +
      "\nאם חסר עוד משהו, אשמח לדעת.\nתודה";
  }

  /* ---------- הדפסה ---------- */
  function drawPrint() {
    var y = st.year, rows = cur().map(function (r) {
      return el("tr", {}, [el("th", { text: label(r) })].concat(periods(r).map(function (p) { return el("td", { colspan: r.bi ? 2 : null, text: ["", "✓", "–"][stateOf(y, r, p)] }); })));
    });
    function empty(t, c) { return el("tr", { class: c || null }, [el("th", { text: t })].concat(MONTHS.map(function () { return el("td"); }))); }
    while (rows.length < 9) rows.push(empty(""));
    rows.push(empty("נשלח לרואה החשבון", "last"));
    fill($("print"), [
      el("h1", { text: "הקבלות של " + y }),
      el("p", { text: "סימון ✓ = יש קבלה. קו = לא הייתה הוצאה. משבצת ריקה = חסרה קבלה." }),
      el("table", {}, [el("thead", {}, [el("tr", {}, [el("th", { text: "הוצאה" })].concat(MONTHS.map(function (m) { return el("th", { text: m }); })))]), el("tbody", {}, rows)]),
      el("p", { text: "מתנה מרחל ברונר, מפתחת מערכות לעסקים. טלפון: 053-359-7303 מייל: rachel@rachelbroner.co.il" })
    ]);
  }

  /* ---------- ציור ---------- */
  function drawBoard() {
    document.querySelectorAll("#yNow, [data-y]").forEach(function (n) { n.textContent = st.year; });
    $("yPrev").disabled = st.year <= FIRST; $("yNext").disabled = st.year >= LAST;
    document.querySelectorAll("[data-mode]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === st.mode)); });
    $("selfHelp").hidden = st.mode !== "self"; $("aiHelp").hidden = st.mode !== "ai";
    $("prompt").value = promptText();
    $("noRows").hidden = cur().length > 0;
    document.querySelectorAll("[data-ex]").forEach(function (n) { n.textContent = cur().length ? cur()[0].name : "טלפון"; });
    drawMonths(); drawList(); drawMissing(); drawFiles(); drawPrint();
    var raw = (st.drive || {})[st.year] || "", linked = !!driveLink();
    if (document.activeElement !== $("drive")) $("drive").value = raw;
    $("driveMsg").textContent = raw && !linked ? "זה לא נראה כמו קישור לתיקייה בדרייב. הוא צריך להתחיל ב-https://drive.google.com" : "";
    $("mailHint").textContent = yearFiles().length ? "גם המייל כבר כתוב. להעתיק, לצרף את הקובץ שירד, ולשלוח." : linked ? "גם המייל כבר כתוב. להעתיק ולשלוח." : "שלחת את הקבלות חודש אחרי חודש? זה המייל שסוגר את השנה ומסכם מה עוד חסר. להעתיק ולשלוח.";
    $("mail").value = mailText(); $("mail").rows = $("mail").value.split("\n").length + 1;
    $("demoBar").hidden = !demo; $("wipeBox").hidden = demo;
    save();
  }
  function draw() {
    var f = document.activeElement && document.activeElement.getAttribute("data-k");
    drawRows(); drawBoard();
    if (f) { var n = document.querySelector('[data-k="' + CSS.escape(f) + '"]'); if (n) n.focus({ preventScroll: true }); }
  }

  /* ---------- תזכורת ביומן: יום ראשון הראשון בכל חודש, כדי שלא תיפול על שבת ---------- */
  function firstSunday() {
    var n = new Date();
    for (var i = 0; i < 3; i++) {
      var d = new Date(n.getFullYear(), n.getMonth() + i, 1);
      d.setDate(1 + (7 - d.getDay()) % 7);
      if (d > n) return d;
    }
  }
  function calendarLink() {
    var d = firstSunday(), day = d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate());
    var text = "כמה דקות לקבלות של החודש שנגמר: לחפש בג'ימייל, להעביר לרואה החשבון ולסמן בלוח." + (location.protocol === "https:" ? "\n" + location.origin + location.pathname : "");
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent("הקבלות של החודש שנגמר") +
      "&dates=" + day + "T100000/" + day + "T101500&ctz=Asia/Jerusalem&recur=" + encodeURIComponent("RRULE:FREQ=MONTHLY;BYDAY=1SU") + "&details=" + encodeURIComponent(text);
  }
  $("cal").href = calendarLink();

  /* ---------- פעולות ---------- */
  function copy(text, btn) {
    var old = btn.dataset.t || btn.textContent; btn.dataset.t = old;
    function done(ok) { btn.textContent = ok ? "הועתק ✓" : "לא הצליח. סמני והעתיקי לבד"; clearTimeout(btn._t); btn._t = setTimeout(function () { btn.textContent = old; }, 2200); }
    function legacy() {
      var t = el("textarea", { class: "offscreen" }); t.value = text; document.body.appendChild(t); t.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { /* אין הרשאה */ } t.remove(); btn.focus({ preventScroll: true }); done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, legacy); else legacy();
  }
  document.querySelectorAll("[data-copy]").forEach(function (b) { b.addEventListener("click", function () { copy($(b.dataset.copy).value, b); }); });
  function go(step) {
    var from = cur(); st.year += step;
    if (!cur().length) st.rowsBy[st.year] = JSON.parse(JSON.stringify(from));   // שנה חדשה מתחילה עם אותן הוצאות
    $("fillMsg").textContent = $("bulkMsg").textContent = $("zipMsg").textContent = ""; draw();
  }
  $("yPrev").addEventListener("click", function () { go(-1); });
  $("yNext").addEventListener("click", function () { go(1); });
  document.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { st.mode = b.dataset.mode; draw(); }); });
  $("addForm").addEventListener("submit", function (e) { e.preventDefault(); addRow($("addName").value); $("addName").value = ""; draw(); });
  $("fillBtn").addEventListener("click", function () {
    var r = readAnswer($("paste").value);
    $("fillMsg").textContent = fillMessage(r);
    if (r.added && !r.bad) $("paste").value = "";
    draw();
  });
  $("pick").addEventListener("change", function (e) { if (target && e.target.files.length) attach(e.target.files, target); });
  function bare(s) { return s.trim().toLowerCase().replace(/\.[a-z0-9]{2,5}$/, ""); }
  $("bulk").addEventListener("change", function (e) {
    var ok = 0, lost = [];
    Array.prototype.forEach.call(e.target.files, function (file) {
      var rc = st.receipts.filter(function (x) { return x.f && bare(x.f) === bare(file.name); })[0], r = rc && rowOf(rc);
      if (!rc || keep(file, rc.y, rc.m, r ? r.id : "") === "big") lost.push(file.name); else ok++;
    });
    $("bulkMsg").textContent = (ok === 1 ? "קבלה אחת נכנסה למקום. " : ok ? ok + " קבלות נכנסו למקום. " : "") +
      (lost.length ? "לא ידעתי לאן לשים: " + lost.join(", ") + ". אפשר לצרף אותן לבד, עם האטב בחודש המתאים." : "");
    e.target.value = ""; draw();
  });
  $("zipBtn").addEventListener("click", function () {
    zip(entries()).then(function (b) {
      saveAs(b, "קבלות-" + st.year + ".zip");
      var mb = b.size / 1048576;
      $("zipMsg").textContent = "הקובץ ירד לתיקיית ההורדות." + (mb > 18 ? " הוא גדול (" + Math.round(mb) + "MB). אם המייל לא מקבל אותו, מעלים אותו לדרייב ושולחים קישור." : "");
    }, function () { $("zipMsg").textContent = "אחד הקבצים לא נפתח. כדאי להסיר אותו מהרשימה ולצרף שוב."; });
  });
  /* גרירת קבצים ישר לחודש. בכל מקום אחר בדף הגרירה לא עושה כלום, כדי שהדפדפן לא יעזוב את הלוח */
  document.addEventListener("dragover", function (e) { e.preventDefault(); mark(e.target); });
  document.addEventListener("dragleave", function (e) { if (!e.relatedTarget) mark(null); });
  document.addEventListener("drop", function (e) {
    e.preventDefault(); mark(null);
    var slip = e.target.closest && e.target.closest("[data-m]"), line = e.target.closest && e.target.closest("[data-rid]");
    if (slip && e.dataTransfer.files.length) attach(e.dataTransfer.files, { y: st.year, m: +slip.dataset.m, rid: line ? line.dataset.rid : "" });
  });
  function mark(t) { var on = t && t.closest && t.closest("[data-m]"); document.querySelectorAll(".slip--drop").forEach(function (n) { if (n !== on) n.classList.remove("slip--drop"); }); if (on) on.classList.add("slip--drop"); }

  $("drive").addEventListener("input", function (e) { st.drive = st.drive || {}; st.drive[st.year] = e.target.value.trim(); drawBoard(); });
  $("printBtn").addEventListener("click", function () { window.print(); });

  function drawWipe(ask) {
    fill($("wipeBox"), ask ? [document.createTextNode("למחוק הכול? אי אפשר לשחזר. "),
      el("button", { type: "button", class: "link", id: "wipeYes", text: "כן, למחוק", onclick: function () { st = blank(); own.length = 0; store(function (s) { s.clear(); }).catch(function () { /* לא היה שמור */ }); try { localStorage.removeItem(KEY); } catch (e) { /* בלי */ } $("paste").value = ""; $("fillMsg").textContent = $("bulkMsg").textContent = $("zipMsg").textContent = ""; drawWipe(false); draw(); } }),
      document.createTextNode(" "),
      el("button", { type: "button", class: "link", text: "לא, להשאיר", onclick: function () { drawWipe(false); } })
    ] : [el("button", { type: "button", class: "link", id: "wipe", text: "למחוק את כל מה שרשמתי", onclick: function () { drawWipe(true); $("wipeYes").focus(); } })]);
  }

  /* ---------- דוגמה: נתונים מומצאים, לא נשמרים ולא נוגעים בלוח האמיתי ---------- */
  $("demoBtn").addEventListener("click", function () {
    demo = true; st = blank(); files = []; $("zipMsg").textContent = "";
    COMMON.slice(0, 6).forEach(function (c) { if (c[0] !== "ארנונה") addRow(c[0], c[1]); });
    cur()[0].company = "טלפון לדוגמה"; cur()[4].company = "ביטוח לדוגמה";
    var skip = { "טלפון": [3, 7], "חשמל": [9], "ביטוח": [10] };
    cur().forEach(function (r) { periods(r).forEach(function (p) { if (isOver(2026, p.to)) st.marks[key(2026, r, p)] = (skip[r.name] || []).indexOf(p.from) === -1 ? 1 : 0; }); });
    cur().forEach(function (r) { periods(r).forEach(function (p) { if (st.marks[key(2026, r, p)]) keep(new File(["קבלה מומצאת, לדוגמה בלבד"], "דוגמה.txt"), 2026, p.to, r.id); }); });
    draw(); $("demoBar").scrollIntoView();
  });
  $("demoExit").addEventListener("click", function () { demo = false; st = load(); files = own; $("fillMsg").textContent = $("bulkMsg").textContent = $("zipMsg").textContent = ""; $("paste").value = ""; draw(); window.scrollTo(0, 0); });

  drawWipe(false);
  draw();
  store(function (s) { return s.getAll(); }).then(function (all) { Array.prototype.push.apply(own, all || []); draw(); }, function () { /* הדפדפן לא שומר קבצים */ });
})();
