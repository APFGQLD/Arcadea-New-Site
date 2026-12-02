/**
 * Webinar room tracking → Google Sheet.
 * Paste into Extensions → Apps Script on a new Google Sheet, then Deploy → New deployment →
 * Web app (Execute as: Me, Who has access: Anyone). Put the /exec URL in CONFIG.trackingUrl.
 *
 * Sheets it maintains:
 *   Viewers: one row per email, kept up to date (furthest point reached, completed, CTA clicks…)
 *   Log:     one row per join / completion / CTA click (heartbeats are not logged)
 */

const VIEWER_HEADERS = [
  'Email', 'Name', 'Phone', 'First joined', 'Last seen', 'Visits',
  'Watched (h:mm:ss)', 'Watched %', 'Completed', 'CTA clicks', 'Last CTA',
  'UTM source', 'UTM medium', 'UTM campaign', 'UTM content', 'Video', 'Watched (s)', 'Duration (s)',
];
const LOG_HEADERS = ['Time', 'Event', 'Email', 'Name', 'Detail', 'Watched %', 'UTM source', 'UTM campaign', 'Referrer', 'User agent'];

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out_('bad json'); }
  const email = clean_(d.email).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return out_('no email');

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const viewers = sheet_(ss, 'Viewers', VIEWER_HEADERS);
    const now = new Date();
    const watched = Math.max(0, Math.floor(Number(d.watchedSeconds) || 0));
    const duration = Math.max(0, Math.floor(Number(d.durationSeconds) || 0));

    // Find this viewer's row (column A = email).
    const last = viewers.getLastRow();
    let row = 0;
    if (last > 1) {
      const emails = viewers.getRange(2, 1, last - 1, 1).getValues();
      for (let i = 0; i < emails.length; i++) {
        if (String(emails[i][0]).toLowerCase() === email) { row = i + 2; break; }
      }
    }
    let r;
    if (!row) {
      row = last + 1;
      r = [email, clean_(d.name), clean_(d.phone), now, now, 0, '', 0, 'No', 0, '',
           clean_(d.utm_source), clean_(d.utm_medium), clean_(d.utm_campaign), clean_(d.utm_content), clean_(d.video), 0, 0];
    } else {
      r = viewers.getRange(row, 1, 1, VIEWER_HEADERS.length).getValues()[0];
    }
    const col = (h) => VIEWER_HEADERS.indexOf(h);

    r[col('Last seen')] = now;
    if (d.name) r[col('Name')] = clean_(d.name);
    if (d.phone) r[col('Phone')] = clean_(d.phone);
    if (duration) r[col('Duration (s)')] = duration;
    const best = Math.max(Number(r[col('Watched (s)')]) || 0, watched);
    r[col('Watched (s)')] = best;
    r[col('Watched (h:mm:ss)')] = hms_(best);
    const dur = Number(r[col('Duration (s)')]) || 0;
    r[col('Watched %')] = dur ? Math.min(100, Math.round(best / dur * 100)) : 0;

    if (d.event === 'join') r[col('Visits')] = (Number(r[col('Visits')]) || 0) + 1;
    if (d.event === 'complete' || r[col('Watched %')] >= 95) r[col('Completed')] = 'Yes';
    if (d.event === 'cta') {
      r[col('CTA clicks')] = (Number(r[col('CTA clicks')]) || 0) + 1;
      r[col('Last CTA')] = clean_(d.cta);
    }
    viewers.getRange(row, 1, 1, VIEWER_HEADERS.length).setValues([r]);

    if (d.event === 'join' || d.event === 'complete' || d.event === 'cta') {
      const log = sheet_(ss, 'Log', LOG_HEADERS);
      const detail = d.event === 'cta' ? clean_(d.cta) : d.event === 'join' && d.returning ? 'returning' : '';
      log.appendRow([now, d.event, email, clean_(d.name), detail, r[col('Watched %')],
                     clean_(d.utm_source), clean_(d.utm_campaign), clean_(d.referrer), clean_(d.userAgent)]);
    }
  } finally {
    lock.releaseLock();
  }
  return out_('ok');
}

function doGet() { return out_('Webinar tracking is running.'); }

function sheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

// Trim, cap length, and stop values being read as spreadsheet formulas.
function clean_(v) {
  let s = String(v == null ? '' : v).trim().slice(0, 300);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function hms_(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
}

function out_(msg) { return ContentService.createTextOutput(msg).setMimeType(ContentService.MimeType.TEXT); }
