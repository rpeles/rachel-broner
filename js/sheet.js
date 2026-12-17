/* יומן הנוכחות לדוגמה שבחלק המוסדות. שמות מומצאים; שום דבר לא נשמר ולא נשלח. */
(function () {
  'use strict';
  var sheet = document.getElementById('sheet');
  var msg   = document.getElementById('sheetMsg');
  if (!sheet || !msg) return;

  var MIN = 80;   // אחוז הנוכחות שמתחתיו השורה מסומנת, והתלמידה נכנסת למייל של סוף הקורס

  function update(row) {
    var cells = row.querySelectorAll('.sheet__cell');
    var here  = row.querySelectorAll('.sheet__cell[aria-pressed="true"]').length;
    var pct   = Math.round(here / cells.length * 100);
    row.querySelector('.sheet__pct').textContent = pct + '%';
    row.classList.toggle('is-low', pct < MIN);
    return pct;
  }

  sheet.querySelectorAll('tbody tr').forEach(update);

  sheet.addEventListener('click', function (e) {
    var cell = e.target.closest('.sheet__cell');
    if (!cell) return;
    cell.setAttribute('aria-pressed', String(cell.getAttribute('aria-pressed') !== 'true'));

    var row  = cell.closest('tr');
    var low  = update(row) < MIN;
    msg.classList.toggle('is-alert', low);
    msg.textContent = low
      ? 'הנוכחות נרשמה במערכת. בסיום הקורס המנהלת מקבלת מייל עם כל הבנות שלא עברו את ה-' + MIN + '%.'
      : 'נרשם. האחוזים והדוח התעדכנו לבד.';
  });
})();
