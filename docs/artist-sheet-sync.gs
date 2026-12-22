/**
 * Live artist spreadsheet for MiamiVerse ARtWalk (Google Apps Script).
 * Setup is in docs/ARTIST_REGISTRY.md. Columns A to V are refreshed from the database every 5 minutes.
 * Put your own review columns (scores, notes, decisions) to the RIGHT of column V: they are never touched.
 */
const COLUMNS = ['id', 'submitted', 'updated', 'status', 'type', 'name', 'contact', 'email', 'phone', 'neighborhood',
  'mediums', 'work_title', 'work_description', 'links', 'images', 'bio', 'affiliations', 'causes', 'nonprofits',
  'languages', 'registry_opt_in', 'source'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('ARtWalk').addItem('Sync now', 'sync').addItem('Turn on auto-sync', 'install').addToUi();
}

function install() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sync').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(5).create();
  sync();
}

function sync() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const res = UrlFetchApp.fetch(props.getProperty('API_URL'), {
      headers: { Authorization: 'Bearer ' + props.getProperty('API_TOKEN') }, muteHttpExceptions: true,
    });
    if (res.getResponseCode() !== 200) throw new Error('Sync failed: HTTP ' + res.getResponseCode());
    const rows = JSON.parse(res.getContentText()).rows;

    const ss = SpreadsheetApp.getActive();
    const sheet = ss.getSheetByName('Artists') || ss.insertSheet('Artists');
    sheet.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]).setFontWeight('bold');
    sheet.setFrozenRows(1);

    const last = sheet.getLastRow();
    const rowOf = {};
    if (last > 1) sheet.getRange(2, 1, last - 1, 1).getValues().forEach((v, i) => { if (v[0]) rowOf[v[0]] = i + 2; });
    let next = Math.max(last, 1) + 1;
    rows.forEach(r => {
      const values = COLUMNS.map(c => safe(r[c]));
      sheet.getRange(rowOf[r.id] || next++, 1, 1, COLUMNS.length).setValues([values]);
    });
  } finally {
    lock.releaseLock();
  }
}

/** Stops text typed into the public form from running as a spreadsheet formula. */
function safe(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}
