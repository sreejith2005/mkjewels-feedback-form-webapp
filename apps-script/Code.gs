/****************************************************************************************
 *  MK JEWELS – CUSTOMER FEEDBACK  ·  Google Sheets receiver (Apps Script)
 *
 *  What it does: receives feedback from the MK Jewels feedback web app and writes it
 *  into this spreadsheet. Nothing else — it sends no emails, no WhatsApp messages and
 *  contacts nobody.
 *
 *  It creates everything it needs by itself on the first response:
 *    • "Responses"     one row per customer (score saved on the first tap, the rest on submit)
 *    • "Callback Log"  history of callback status changes made in the dashboard
 *
 *  SETUP (one time):
 *    1. Create a new Google Sheet ▸ Extensions ▸ Apps Script ▸ paste this whole file.
 *    2. Put the same secret you set in Vercel (APPS_SCRIPT_SHARED_SECRET) in SHARED_SECRET below.
 *    3. Deploy ▸ New deployment ▸ type "Web app" ▸ Execute as: Me ▸ Who has access: Anyone ▸ Deploy.
 *       Approve the permission prompt. Copy the Web app URL (ends in /exec) into Vercel (APPS_SCRIPT_URL).
 ****************************************************************************************/

const SHARED_SECRET = 'PASTE_THE_SAME_SECRET_AS_IN_VERCEL';   // ≥ 32 characters. (Or set Script Property API_SHARED_SECRET.)

const SHEET_NAME = 'Responses';
const LOG_SHEET  = 'Callback Log';
const TIMEZONE   = 'Asia/Kolkata';

const H = {
  ID:        'Response ID',
  REF:       'Ref',
  RATED:     'Date',
  NAME:      'Customer Name',
  PHONE:     'Phone',
  EXEC:      'Sales Executive',
  STORE:     'Store',
  SCORE:     'Score (0-10)',
  RESULT:    'Result',
  STATUS:    'Status',
  COMPLETED: 'Completed At',
  LOVED:     'Loved Most',
  MAKE10:    'Make It 10',
  ISSUE:     'Issue',
  COURTESY:  'Courtesy',
  OCCASION:  'Upcoming Occasion',
  TIMING:    'Occasion Timing',
  LEAD:      'Lead Priority',
  SOURCE:    'Heard Via',
  CALLBACK:  'Callback Requested',
  NOTE:      'Customer Note',
  CONSENT:   'OK to Share',
  REVIEW:    'Shareable Review',
  REMARKS:   'Customer Remarks',
  LANGUAGE:  'Language',
  CB_STATUS: 'Callback Status',
  CB_AT:     'Callback Updated At',
  CB_BY:     'Callback Updated By',
  HISTORY:   'Score History',
  VERSION:   'Response Version',
  SUBMISSION:'Submission ID',
  MIRROR:    'Form Mirror',
};
const HEADERS = Object.keys(H).map(k => H[k]);
const DATE_COLS = [H.RATED, H.COMPLETED, H.CB_AT];
const ROW_COLORS = { Negative: '#f8d7da', Neutral: '#fff3cd', Positive: '#d4edda' };

/* ===================================================================================== */
/*  WEB APP                                                                              */
/* ===================================================================================== */

/**
 * Optional: run this once from the editor (pick "setup" in the function list ▸ Run)
 * to create the Responses tab and headers now instead of on the first response.
 * It also tells you whether the secret is set.
 */
function setup() {
  sheet_();
  const secret = PropertiesService.getScriptProperties().getProperty('API_SHARED_SECRET') || SHARED_SECRET;
  const ok = secret && secret.length >= 32 && secret.indexOf('PASTE_') !== 0;
  console.log('Responses tab is ready. Secret: ' + (ok ? 'set (' + secret.length + ' characters)' : 'NOT SET — paste it into SHARED_SECRET'));
}

function doGet() {
  return ContentService.createTextOutput('MK Jewels feedback receiver is running.');
}

function doPost(e) {
  let env;
  try { env = JSON.parse((e && e.postData && e.postData.contents) || ''); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  if (!env || env.v !== 2 || !verify_(env)) return json_({ ok: false, error: 'unauthorised' });
  let p;
  try { p = JSON.parse(env.payload); } catch (err) { return json_({ ok: false, error: 'bad payload' }); }
  try {
    switch (env.action) {
      case 'score':     return json_(locked_(() => ({ ok: true, data: score_(p) })));
      case 'submit':    return json_(locked_(() => ({ ok: true, data: submit_(p) })));
      case 'mirror':    return json_(locked_(() => ({ ok: true, data: mirror_(p) })));
      case 'callback':  return json_(locked_(() => ({ ok: true, data: callback_(p) })));
      case 'dashboard': return json_({ ok: true, data: dashboard_() });
      default:          return json_({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    console.error(env.action + ': ' + err);
    return json_({ ok: false, error: 'server error' });
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function locked_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'busy' };
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Only the web app (which knows the secret) can write: HMAC signature, 5-minute window, one-time nonce. */
function verify_(env) {
  const secret = PropertiesService.getScriptProperties().getProperty('API_SHARED_SECRET') || SHARED_SECRET;
  if (!secret || secret.length < 32 || secret.indexOf('PASTE_') === 0) return false;
  if (!env.action || !env.ts || !env.nonce || typeof env.payload !== 'string' || !env.sig) return false;
  if (Math.abs(Date.now() - Number(env.ts)) > 5 * 60 * 1000) return false;
  const bytes = Utilities.computeHmacSha256Signature(env.action + '.' + env.ts + '.' + env.nonce + '.' + env.payload, secret, Utilities.Charset.UTF_8);
  const hex = bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
  const sig = String(env.sig);
  if (hex.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return false;
  const cache = CacheService.getScriptCache();
  const key = 'n_' + String(env.nonce).slice(0, 80);
  if (cache.get(key)) return false;
  cache.put(key, '1', 600);
  return true;
}

/* ===================================================================================== */
/*  SHEET (created automatically)                                                        */
/* ===================================================================================== */

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME, 0);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    styleHeader_(sh, HEADERS.length);
    sh.getRange(2, HEADERS.indexOf(H.PHONE) + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
    DATE_COLS.forEach(h => sh.getRange(2, HEADERS.indexOf(h) + 1, sh.getMaxRows() - 1, 1).setNumberFormat('dd-mmm-yyyy hh:mm'));
    sh.setColumnWidth(HEADERS.indexOf(H.REMARKS) + 1, 380);
    sh.setColumnWidth(HEADERS.indexOf(H.NOTE) + 1, 260);
    // Remove the empty default tab of a brand-new spreadsheet
    ss.getSheets().forEach(s => { if (s.getName() !== SHEET_NAME && /^(Sheet1|Sheet 1)$/.test(s.getName()) && s.getLastRow() === 0) ss.deleteSheet(s); });
  } else {
    // Adds any column that is missing (never moves or deletes existing ones)
    const have = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
    let col = have.filter(String).length;
    HEADERS.forEach(h => { if (have.indexOf(h) === -1) { col++; sh.getRange(1, col).setValue(h); } });
    if (col > have.filter(String).length) styleHeader_(sh, col);
  }
  return sh;
}

function styleHeader_(sh, n) {
  sh.getRange(1, 1, 1, n).setBackground('#1a1a1a').setFontColor('#d9b774').setFontWeight('bold');
  sh.setFrozenRows(1);
}

function cols_(sh) {
  const m = {};
  sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].forEach((h, i) => { if (String(h).trim()) m[String(h).trim()] = i; });
  return m;
}

/** Finds a row by a value in one column; returns the 1-based row or -1. */
function findRow_(sh, colIndex, value) {
  if (!value || sh.getLastRow() < 2) return -1;
  const hit = sh.getRange(2, colIndex + 1, sh.getLastRow() - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : -1;
}

/** One row per link reference (?t=) when there is one, otherwise per browser submission. */
function rowFor_(target, create) {
  const sh = sheet_();
  const c = cols_(sh);
  let r = target.ref ? findRow_(sh, c[H.REF], target.ref) : -1;
  if (r === -1) r = findRow_(sh, c[H.SUBMISSION], target.submissionId);
  let values;
  if (r === -1) {
    if (!create) return null;
    r = sh.getLastRow() + 1;
    values = new Array(sh.getLastColumn()).fill('');
    values[c[H.ID]] = 'R' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
    values[c[H.SUBMISSION]] = String(target.submissionId || '');
    values[c[H.REF]] = safe_(target.ref || '');
    values[c[H.STATUS]] = 'Partial';
  } else {
    values = sh.getRange(r, 1, 1, sh.getLastColumn()).getValues()[0];
  }
  // Customer details from the link fill empty cells only
  const cu = target.customer || {};
  const fill = (h, v) => { if (v && !values[c[h]]) values[c[h]] = safe_(v); };
  fill(H.NAME, String(cu.name || '').slice(0, 80));
  fill(H.PHONE, String(cu.phone || '').replace(/\D/g, '').slice(-10));
  fill(H.EXEC, String(cu.exec || '').slice(0, 80));
  fill(H.STORE, String(cu.store || '').slice(0, 60));
  return { sh: sh, c: c, r: r, v: values };
}

function save_(row) {
  row.sh.getRange(row.r, row.c[H.PHONE] + 1).setNumberFormat('@');   // keep phone numbers as text
  row.sh.getRange(row.r, 1, 1, row.v.length).setValues([row.v]);
  const result = row.v[row.c[H.RESULT]];
  if (ROW_COLORS[result]) row.sh.getRange(row.r, 1, 1, row.v.length).setBackground(ROW_COLORS[result]);
}

/** Free text is stored as text: a leading = + - @ would otherwise run as a formula. */
function safe_(s) { s = String(s == null ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; }

/* ===================================================================================== */
/*  ACTIONS                                                                              */
/* ===================================================================================== */

function applyScore_(row, score, seq, lang) {
  const c = row.c, v = row.v;
  const prev = v[c[H.SCORE]] === '' ? null : Number(v[c[H.SCORE]]);
  v[c[H.SCORE]] = score;
  v[c[H.RESULT]] = score <= 6 ? 'Negative' : score <= 8 ? 'Neutral' : 'Positive';
  if (!v[c[H.RATED]]) v[c[H.RATED]] = new Date();
  v[c[H.VERSION]] = seq;
  if (lang) v[c[H.LANGUAGE]] = lang;
  if (prev !== score) {
    const stamp = Utilities.formatDate(new Date(), TIMEZONE, 'dd-MMM HH:mm');
    v[c[H.HISTORY]] = (String(v[c[H.HISTORY]] || '') + (v[c[H.HISTORY]] ? ' → ' : '') + score + ' @' + stamp).slice(-300);
  }
}

/** Score tap: saved straight away, so a rating counts even if the customer stops there. */
function score_(p) {
  const row = rowFor_(p.target || {}, true);
  if (row.v[row.c[H.COMPLETED]]) return { status: 'already_submitted' };
  const score = Number(p.score), seq = Number(p.seq);
  if (!(score >= 0 && score <= 10 && Math.floor(score) === score) || !(seq > 0)) return { status: 'stale' };
  if (seq <= (Number(row.v[row.c[H.VERSION]]) || 0)) return { status: 'stale' };   // an older request arriving late
  applyScore_(row, score, seq, String(p.lang || ''));
  save_(row);
  return { status: 'saved' };
}

/** Final submission: all answers. One completion per row. */
function submit_(p) {
  const row = rowFor_(p.target || {}, true);
  const c = row.c, v = row.v;
  if (v[c[H.COMPLETED]]) return { status: 'already_submitted' };
  const L = p.legacy || {}, S = p.structured || {};
  const score = Number(L.score);
  if (!(score >= 0 && score <= 10 && Math.floor(score) === score)) return { status: 'already_submitted' };
  applyScore_(row, score, Math.max(Number(p.seq) || 0, (Number(v[c[H.VERSION]]) || 0) + 1), String(p.lang || ''));

  v[c[H.LOVED]]    = safe_(S.loved || '');
  v[c[H.MAKE10]]   = safe_(S.make10 || '');
  v[c[H.ISSUE]]    = safe_(S.issue || '');
  v[c[H.COURTESY]] = safe_(S.courtesy || '');
  v[c[H.OCCASION]] = safe_(S.occasion || '');
  v[c[H.TIMING]]   = safe_(S.occasion && S.occasion !== 'Nothing planned' ? (S.timing || '') : '');
  v[c[H.SOURCE]]   = safe_(S.source || '');
  v[c[H.NOTE]]     = safe_(String(S.customerNote || '').slice(0, 1000));
  v[c[H.CONSENT]]  = S.testimonialConsent === 'YES' ? 'YES' : '';
  v[c[H.REVIEW]]   = safe_(String(L.review || '').slice(0, 1000));
  v[c[H.REMARKS]]  = safe_(String(L.remarks || '').slice(0, 1500));   // the original "Loved: … | Note: …" summary
  v[c[H.LEAD]]     = lead_(S.occasion, S.timing);
  if (L.callback === 'YES') { v[c[H.CALLBACK]] = 'YES'; v[c[H.CB_STATUS]] = 'Pending'; }
  else if (S.callback === 'No') v[c[H.CALLBACK]] = 'No';
  v[c[H.STATUS]]    = 'Completed';
  v[c[H.COMPLETED]] = new Date();
  if (p.mirror) v[c[H.MIRROR]] = 'PENDING';
  save_(row);
  return { status: 'completed', firstCompletion: true, ref: String(v[c[H.ID]]) };
}

/** HOT = wedding/engagement within 3 months, or any occasion within 1 month · WARM = any other occasion */
function lead_(occasion, timing) {
  if (!occasion || occasion === 'Nothing planned') return '';
  if (timing === 'Within 1 month' || (/Wedding|Engagement/i.test(occasion) && timing === '1–3 months')) return 'HOT';
  return 'WARM';
}

function byId_(id) {
  const sh = sheet_(), c = cols_(sh);
  const r = findRow_(sh, c[H.ID], id);
  return r === -1 ? null : { sh: sh, c: c, r: r, v: sh.getRange(r, 1, 1, sh.getLastColumn()).getValues()[0] };
}

/** Optional Google Form copy: records whether it worked. */
function mirror_(p) {
  const row = byId_(String(p.ref || ''));
  if (!row) return { ok: false };
  row.sh.getRange(row.r, row.c[H.MIRROR] + 1).setValue(String(p.status || '').slice(0, 60));
  return { ok: true };
}

/** Dashboard: a manager records progress on a callback request. */
function callback_(p) {
  const status = String(p.status || '');
  if (['Pending', 'In progress', 'Resolved'].indexOf(status) === -1) return { ok: false };
  const row = byId_(String(p.ref || ''));
  if (!row || row.v[row.c[H.CALLBACK]] !== 'YES') return { ok: false };
  const from = row.v[row.c[H.CB_STATUS]] || 'Pending';
  const user = String(p.user || '').slice(0, 120);
  row.sh.getRange(row.r, row.c[H.CB_STATUS] + 1).setValue(status);
  row.sh.getRange(row.r, row.c[H.CB_AT] + 1).setValue(new Date());
  row.sh.getRange(row.r, row.c[H.CB_BY] + 1).setValue(user);
  const ss = SpreadsheetApp.getActive();
  let lg = ss.getSheetByName(LOG_SHEET);
  if (!lg) { lg = ss.insertSheet(LOG_SHEET); lg.appendRow(['Changed At', 'Response ID', 'From', 'To', 'Changed By']); styleHeader_(lg, 5); }
  lg.appendRow([new Date(), String(p.ref), from, status, user]);
  return { ok: true };
}

/** Dashboard: every response, in the web app's format. */
function dashboard_() {
  const sh = sheet_();
  if (sh.getLastRow() < 2) return { rows: [], fetchedAt: new Date().toISOString() };
  const c = cols_(sh);
  const iso = x => (x instanceof Date ? x.toISOString() : (x ? String(x) : null));
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues()
    .filter(v => v[c[H.ID]] && v[c[H.SCORE]] !== '')
    .map(v => {
      const s = h => String(v[c[h]] == null ? '' : v[c[h]]);
      const occ = s(H.OCCASION);
      return {
        kind: 'visit', ref: s(H.ID), name: s(H.NAME), phone: s(H.PHONE), exec: s(H.EXEC), store: s(H.STORE),
        status: s(H.STATUS), sentAt: null, score: v[c[H.SCORE]], ratedAt: iso(v[c[H.RATED]]), result: s(H.RESULT),
        remarks: s(H.REMARKS), occasion: occ === 'Nothing planned' ? '' : occ, occasionAnswer: occ, timing: s(H.TIMING),
        callback: s(H.CALLBACK), lead: s(H.LEAD), review: s(H.REVIEW), loved: s(H.LOVED), make10: s(H.MAKE10),
        issue: s(H.ISSUE), courtesy: s(H.COURTESY), source: s(H.SOURCE), customerNote: s(H.NOTE), consent: s(H.CONSENT),
        language: s(H.LANGUAGE), completedAt: iso(v[c[H.COMPLETED]]), callbackStatus: s(H.CB_STATUS),
        callbackUpdatedAt: iso(v[c[H.CB_AT]]), callbackUpdatedBy: s(H.CB_BY), formMirror: s(H.MIRROR),
      };
    });
  return { rows: rows, fetchedAt: new Date().toISOString() };
}
