/****************************************************************************************
 *  MK JEWELS – CUSTOMER EXPERIENCE AUTOMATION  (Google Apps Script + DoubleTick)  v2
 *
 *  Upgrade of reference/MK-Jewels-Automation-FINAL.gs. EVERYTHING the original did is
 *  preserved (marked ORIGINAL), with these additions:
 *
 *   • Opaque, unguessable feedback tokens (new links: ?t=<token>, no name/phone/exec in URL).
 *     Old "MK…" Feedback-ID links keep working (ACCEPT_LEGACY_IDS).
 *   • A signed JSON API (v2) for the new Vercel app: lookup · score · submit · mirror ·
 *     dashboard · callback. HMAC-SHA256 + timestamp + one-time nonce. Real acknowledgements.
 *   • Score changes before completion update the row (versioned; late requests ignored).
 *   • "Completed At" separates partial (score only) from completed responses.
 *   • Structured answer columns, testimonial consent + scope, language, callback status
 *     with an audit log, Google-Form mirror status, walk-in responses sheet.
 *   • Secrets live in Script Properties, not in code.
 *
 *  The original form-encoded doPost contract (ref, score, remarks, occasion, timing,
 *  review, callback) still works for any cached copy of the old page
 *  (LEGACY_ENDPOINT_ENABLED, default on — switch off once migration is complete).
 *
 *  SETUP — see docs/DEPLOYMENT.md §3–§6.
 ****************************************************************************************/

const CONFIG = {
  // ---------- DoubleTick ---------- (API key: Script Property DOUBLETICK_API_KEY)
  WHATSAPP_FROM:      '91XXXXXXXXXX',          // your DoubleTick WhatsApp business number (with 91)

  // Approved WhatsApp template names in DoubleTick
  TEMPLATE_REQUEST:   'mk_feedback_request',   // {{1}} name, {{2}} feedback link
  TEMPLATE_REMINDER:  'mk_feedback_reminder',  // {{1}} name, {{2}} feedback link
  TEMPLATE_ALERT:     'mk_negative_alert',     // {{1}} customer, {{2}} phone, {{3}} score, {{4}} executive, {{5}} store
  TEMPLATE_LANGUAGE:  'en',

  // ---------- Who gets negative-feedback alerts ----------
  MANAGER_WHATSAPP:   ['91XXXXXXXXXX'],        // one or more numbers
  OWNER_EMAIL:        'owner@example.com',     // separate several emails with commas
  SALES_EMAIL:        'owner@example.com',     // gets HOT lead alerts (upcoming wedding / engagement etc.)

  // ---------- The new feedback app (Vercel) ----------
  FEEDBACK_PAGE_URL:  'https://YOUR-APP.vercel.app/',

  // ---------- Your visit sheet ----------
  SHEET_NAME: 'Visits',
  COL_NAME:   'Customer Name',
  COL_PHONE:  'Phone',
  COL_EXEC:   'Sales Executive',
  COL_STORE:  'Store',                         // optional – enables branch analytics + branch review links

  // ---------- Timing ----------
  REMINDER_1_AFTER_HOURS: 24,
  REMINDER_2_AFTER_HOURS: 72,
  STOP_AFTER_HOURS:       96,
  SEND_FROM_HOUR: 10,
  SEND_TO_HOUR:   20,
  MIN_ROW_AGE_MINUTES: 3,

  TIMEZONE: 'Asia/Kolkata',

  // ---------- New sheets created by setup() ----------
  WALKIN_SHEET: 'Walk-in Responses',
  CALLBACK_LOG_SHEET: 'Callback Log',
};

/*  Script Properties (Project Settings ▸ Script properties):
 *    API_SHARED_SECRET        required for the v2 API — same value as Vercel APPS_SCRIPT_SHARED_SECRET (≥ 32 chars)
 *    DOUBLETICK_API_KEY       DoubleTick key (was CONFIG.DOUBLETICK_API_KEY)
 *    LINK_FORMAT              'opaque' (default: ?t=<token>) or 'legacy' (?t=<id>&name=&phone=&exec=)
 *    ACCEPT_LEGACY_IDS        'true' (default) accept old MK… IDs as link tokens; set 'false' after migration
 *    LEGACY_ENDPOINT_ENABLED  'true' (default) accept the old form-encoded doPost/doGet writes
 *    LINK_EXPIRY_DAYS         '0' (default = never) — links older than this show "expired"
 *    CALLBACK_SHEET_TEXT      text written to "Callback Requested" (default: original 'YES – call within 24h')
 */

// ORIGINAL automation columns (order preserved)
const AUTO = {
  ID:       'Feedback ID',
  STATUS:   'Feedback Status',
  SENT:     'Link Sent At',
  REM1:     'Reminder 1 At',
  REM2:     'Reminder 2 At',
  SCORE:    'Score (0-10)',
  RATED:    'Rated At',
  RESULT:   'Result',
  ALERT:    'Alert Sent',
  REMARKS:  'Customer Remarks',
  OCCASION: 'Upcoming Occasion',
  CALLBACK: 'Callback Requested',
  TIMING:   'Occasion Timing',
  LEAD:     'Lead Priority',
  REVIEW:   'Shareable Review',
  NOTE:     'System Note',
};

// NEW columns, appended to the right by setup() — existing columns never move
const AUTO2 = {
  TOKEN:        'Feedback Token',
  COMPLETED:    'Completed At',
  VERSION:      'Response Version',
  LANGUAGE:     'Language',
  LOVED:        'Loved Most',
  MAKE10:       'Make It 10',
  ISSUE:        'Issue',
  COURTESY:     'Courtesy',
  OCC_ANSWER:   'Occasion Answer',
  SOURCE:       'Heard Via',
  CUST_NOTE:    'Customer Note',
  CONSENT:      'Testimonial Consent',
  CONSENT_SCOPE:'Consent Scope',
  CB_STATUS:    'Callback Status',
  CB_UPDATED:   'Callback Updated At',
  CB_BY:        'Callback Updated By',
  MIRROR:       'Form Mirror',
  HISTORY:      'Score History',
};

const WALKIN_HEADERS = ['Submission ID', 'Reference', AUTO.SCORE, AUTO.RATED, AUTO.RESULT, AUTO2.COMPLETED, AUTO2.VERSION, AUTO2.LANGUAGE,
  AUTO2.LOVED, AUTO2.MAKE10, AUTO2.ISSUE, AUTO2.COURTESY, AUTO2.OCC_ANSWER, AUTO.OCCASION, AUTO.TIMING, AUTO2.SOURCE, AUTO.CALLBACK,
  AUTO2.CB_STATUS, AUTO2.CB_UPDATED, AUTO2.CB_BY, AUTO.REMARKS, AUTO2.CUST_NOTE, AUTO.REVIEW, AUTO2.CONSENT, AUTO2.CONSENT_SCOPE,
  AUTO.LEAD, AUTO2.MIRROR, AUTO2.HISTORY];

const COLORS = { Negative: '#f8d7da', Neutral: '#fff3cd', Positive: '#d4edda', none: null };

/* ===================================================================================== */
/*  ONE-TIME SETUP                                                                       */
/* ===================================================================================== */

/** Run once (and again after upgrading — it is safe to re-run; it only ADDS what is missing). */
function setup() {
  const sh = getSheet_();
  const headers = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);

  [CONFIG.COL_NAME, CONFIG.COL_PHONE].forEach(h => {
    if (headers.indexOf(h) === -1) throw new Error('Column "' + h + '" not found in row 1 of sheet "' + CONFIG.SHEET_NAME + '". Fix the name in CONFIG.');
  });

  let col = headers.filter(String).length;
  Object.values(AUTO).concat(Object.values(AUTO2)).forEach(h => {
    if (headers.indexOf(h) === -1) { col++; sh.getRange(1, col).setValue(h); }
  });
  const map = colMap_(sh);
  const autoCols = Object.values(AUTO).concat(Object.values(AUTO2)).map(h => map[h]).filter(Boolean);
  const first = Math.min.apply(null, autoCols), last = Math.max.apply(null, autoCols);
  sh.getRange(1, first, 1, last - first + 1).setBackground('#1a1a1a').setFontColor('#d9b774').setFontWeight('bold');
  sh.setFrozenRows(1);

  // Walk-in responses + callback audit log
  const ss = SpreadsheetApp.getActive();
  const w = ss.getSheetByName(CONFIG.WALKIN_SHEET) || ss.insertSheet(CONFIG.WALKIN_SHEET);
  ensureHeaders_(w, WALKIN_HEADERS);
  const lg = ss.getSheetByName(CONFIG.CALLBACK_LOG_SHEET) || ss.insertSheet(CONFIG.CALLBACK_LOG_SHEET);
  ensureHeaders_(lg, ['Changed At', 'Feedback ID', 'From', 'To', 'Changed By']);

  // ORIGINAL: re-create the 5-minute timer
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'runAutomation') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('runAutomation').timeBased().everyMinutes(5).create();

  const secret = prop_('API_SHARED_SECRET', '');
  ss.toast(secret.length >= 32
    ? 'MK Jewels automation is ON. Next: Deploy ▸ Manage deployments ▸ Edit ▸ New version.'
    : 'Automation ON — but Script Property API_SHARED_SECRET is missing or shorter than 32 characters. The new app cannot connect until it is set.', 'Setup done', 15);
}

/** ORIGINAL: turns the automation off (stops all sending). */
function stopAutomation() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'runAutomation') ScriptApp.deleteTrigger(t); });
  SpreadsheetApp.getActive().toast('Automation stopped.', 'MK Jewels', 5);
}

/* ===================================================================================== */
/*  RUNS EVERY 5 MINUTES: send new links + follow-ups  (ORIGINAL logic, token links)     */
/* ===================================================================================== */

function runAutomation() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const sh = getSheet_();
    const map = colMap_(sh);
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return;

    const now = new Date();
    const hour = Number(Utilities.formatDate(now, CONFIG.TIMEZONE, 'H'));
    const inSendingHours = hour >= CONFIG.SEND_FROM_HOUR && hour < CONFIG.SEND_TO_HOUR;
    const props = PropertiesService.getScriptProperties();

    const data = sh.getRange(2, 1, lastRow - 1, sh.getLastColumn()).getValues();

    for (let i = 0; i < data.length; i++) {
      const r = i + 2;
      const row = data[i];
      const get = h => map[h] ? row[map[h] - 1] : '';
      const set = (h, v) => { if (map[h]) sh.getRange(r, map[h]).setValue(v); };

      const name  = String(get(CONFIG.COL_NAME)).trim();
      const phone = formatPhone_(get(CONFIG.COL_PHONE));
      const status = String(get(AUTO.STATUS)).trim();

      if (!name && !get(CONFIG.COL_PHONE)) continue;
      if (['Responded', 'No response', 'Invalid phone', 'Stopped'].indexOf(status) > -1) continue;

      // ---- 1. New row → give it an ID + token and send the link ----
      if (!status) {
        if (!phone) { set(AUTO.STATUS, 'Invalid phone'); set(AUTO.NOTE, 'Phone must be a 10-digit Indian mobile number'); continue; }
        if (!name) continue;

        const seenKey = 'seen_' + r + '_' + phone;
        const seen = Number(props.getProperty(seenKey) || 0);
        if (!seen) { props.setProperty(seenKey, String(now.getTime())); continue; }
        if (now.getTime() - seen < CONFIG.MIN_ROW_AGE_MINUTES * 60000) continue;
        if (!inSendingHours) { set(AUTO.NOTE, 'Will send at ' + CONFIG.SEND_FROM_HOUR + ':00'); continue; }

        const id = get(AUTO.ID) || makeId_();
        set(AUTO.ID, id);
        const token = ensureToken_(sh, map, r, row);
        const res = sendTemplate_(phone, CONFIG.TEMPLATE_REQUEST, [firstName_(name), feedbackLink_(row, map, id, token)]);
        if (res.ok) {
          set(AUTO.STATUS, 'Link sent'); set(AUTO.SENT, now); set(AUTO.NOTE, '');
          props.deleteProperty(seenKey);
        } else {
          set(AUTO.NOTE, 'Send failed: ' + res.error);
        }
        continue;
      }

      // ---- 2. Follow-ups for people who haven't rated ----
      if (status === 'Link sent' || status === 'Reminder 1 sent' || status === 'Reminder 2 sent') {
        const sentAt = toDate_(get(AUTO.SENT));
        if (!sentAt) continue;
        const hrs = (now - sentAt) / 3600000;
        const id = get(AUTO.ID);

        if (hrs >= CONFIG.STOP_AFTER_HOURS && status === 'Reminder 2 sent') {
          set(AUTO.STATUS, 'No response'); set(AUTO.RESULT, 'No response');
          continue;
        }
        if (!inSendingHours || !phone) continue;

        if (status === 'Link sent' && hrs >= CONFIG.REMINDER_1_AFTER_HOURS) {
          const res = sendTemplate_(phone, CONFIG.TEMPLATE_REMINDER, [firstName_(name), feedbackLink_(row, map, id, ensureToken_(sh, map, r, row))]);
          if (res.ok) { set(AUTO.STATUS, 'Reminder 1 sent'); set(AUTO.REM1, now); set(AUTO.NOTE, ''); }
          else set(AUTO.NOTE, 'Reminder failed: ' + res.error);
        } else if (status === 'Reminder 1 sent' && hrs >= CONFIG.REMINDER_2_AFTER_HOURS) {
          const res = sendTemplate_(phone, CONFIG.TEMPLATE_REMINDER, [firstName_(name), feedbackLink_(row, map, id, ensureToken_(sh, map, r, row))]);
          if (res.ok) { set(AUTO.STATUS, 'Reminder 2 sent'); set(AUTO.REM2, now); set(AUTO.NOTE, ''); }
          else set(AUTO.NOTE, 'Reminder failed: ' + res.error);
        }
      }
    }
  } finally {
    lock.releaseLock();
  }
}

/* ===================================================================================== */
/*  WEB APP ENTRY POINTS                                                                 */
/* ===================================================================================== */

function doPost(e) {
  const raw = e && e.postData && e.postData.contents;
  if (raw && raw.charAt(0) === '{') {
    let env;
    try { env = JSON.parse(raw); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
    if (env && env.v === 2) return json_(handleApi_(env));
  }
  // ORIGINAL form-encoded contract (old page)
  if (prop_('LEGACY_ENDPOINT_ENABLED', 'true') !== 'true') return json_({ ok: false, error: 'legacy endpoint disabled' });
  const p = (e && e.parameter) || {};
  const out = recordScore_(String(p.ref || ''), p.score, {
    remarks:  String(p.remarks  || '').slice(0, 1000),
    occasion: String(p.occasion || '').slice(0, 100),
    callback: String(p.callback || '') === 'YES',
    timing:   String(p.timing   || '').slice(0, 40),
    review:   String(p.review   || '').slice(0, 1000),
  });
  return json_(out);
}

function doGet(e) {   // ORIGINAL: lets you check the web app is live by opening its URL
  if (e && e.parameter && e.parameter.ref && prop_('LEGACY_ENDPOINT_ENABLED', 'true') === 'true') return doPost(e);
  return ContentService.createTextOutput('MK Jewels feedback receiver is running.');
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================================================================================== */
/*  v2 API (signed) — used by the Vercel app                                              */
/* ===================================================================================== */

function handleApi_(env) {
  if (!verifySignature_(env)) return { ok: false, error: 'unauthorised' };
  let payload;
  try { payload = JSON.parse(env.payload); } catch (err) { return { ok: false, error: 'bad payload' }; }
  try {
    switch (env.action) {
      case 'lookup':    return { ok: true, data: apiLookup_(payload) };
      case 'score':     return withLock_(() => ({ ok: true, data: apiScore_(payload) }));
      case 'submit':    return withLock_(() => ({ ok: true, data: apiSubmit_(payload) }));
      case 'mirror':    return withLock_(() => ({ ok: true, data: apiMirror_(payload) }));
      case 'dashboard': return { ok: true, data: apiDashboard_() };
      case 'callback':  return withLock_(() => ({ ok: true, data: apiCallback_(payload) }));
      default:          return { ok: false, error: 'unknown action' };
    }
  } catch (err) {
    console.error('api ' + env.action + ': ' + err);   // no personal data in the message
    return { ok: false, error: 'server error' };
  }
}

function verifySignature_(env) {
  const secret = prop_('API_SHARED_SECRET', '');
  if (secret.length < 32 || !env || !env.action || !env.ts || !env.nonce || typeof env.payload !== 'string' || !env.sig) return false;
  const ts = Number(env.ts);
  if (!(ts > 0) || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return false;
  const bytes = Utilities.computeHmacSha256Signature(env.action + '.' + env.ts + '.' + env.nonce + '.' + env.payload, secret, Utilities.Charset.UTF_8);
  const hex = bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
  if (!safeEqual_(hex, String(env.sig))) return false;
  const cache = CacheService.getScriptCache();
  const key = 'nonce_' + String(env.nonce).slice(0, 80);
  if (cache.get(key)) return false;             // replayed request
  cache.put(key, '1', 600);
  return true;
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'busy' };
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Finds a visit row by opaque token, or (during migration) by legacy Feedback ID. */
function findVisit_(token) {
  const sh = getSheet_();
  const map = colMap_(sh);
  const lastRow = sh.getLastRow();
  if (lastRow < 2 || !token) return null;
  const n = lastRow - 1;
  let idx = -1;
  if (map[AUTO2.TOKEN]) idx = sh.getRange(2, map[AUTO2.TOKEN], n, 1).getValues().map(v => String(v[0])).indexOf(token);
  if (idx === -1 && prop_('ACCEPT_LEGACY_IDS', 'true') === 'true' && map[AUTO.ID] && /^MK[0-9A-F]{8}$/.test(token)) {
    idx = sh.getRange(2, map[AUTO.ID], n, 1).getValues().map(v => String(v[0])).indexOf(token);
  }
  if (idx === -1) return null;
  const r = idx + 2;
  return { sh: sh, map: map, r: r, row: sh.getRange(r, 1, 1, sh.getLastColumn()).getValues()[0] };
}

function findWalkin_(submissionId, create) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(CONFIG.WALKIN_SHEET);
  if (!sh) throw new Error('walk-in sheet missing — run setup()');
  const map = colMap_(sh);
  const lastRow = sh.getLastRow();
  let r = -1;
  if (lastRow >= 2) {
    const ids = sh.getRange(2, map['Submission ID'], lastRow - 1, 1).getValues().map(v => String(v[0]));
    const i = ids.indexOf(submissionId);
    if (i > -1) r = i + 2;
  }
  if (r === -1) {
    if (!create) return null;
    r = Math.max(lastRow, 1) + 1;
    sh.getRange(r, map['Submission ID']).setValue(submissionId);
    sh.getRange(r, map['Reference']).setValue('W' + Utilities.getUuid().replace(/-/g, '').slice(0, 9).toUpperCase());
  }
  return { sh: sh, map: map, r: r, row: sh.getRange(r, 1, 1, sh.getLastColumn()).getValues()[0], walkin: true };
}

function target_(t, create) {
  if (t && t.kind === 'token') return findVisit_(String(t.token || ''));
  if (t && t.kind === 'walkin' && /^[0-9a-f-]{36}$/i.test(String(t.submissionId || ''))) return findWalkin_(String(t.submissionId), create);
  return null;
}

function cell_(v, h) { return v.map[h] ? v.row[v.map[h] - 1] : ''; }
function put_(v, h, val) { if (v.map[h]) { v.sh.getRange(v.r, v.map[h]).setValue(val); v.row[v.map[h] - 1] = val; } }
/** Writes free text safely: a leading = + - @ would otherwise be evaluated as a formula. */
function putText_(v, h, val) { put_(v, h, safeText_(val)); }
function safeText_(s) { s = String(s == null ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; }

function isExpired_(v) {
  const days = Number(prop_('LINK_EXPIRY_DAYS', '0'));
  if (!(days > 0) || v.walkin) return false;
  const sent = toDate_(cell_(v, AUTO.SENT));
  return !!sent && (Date.now() - sent.getTime()) > days * 86400000 && !cell_(v, AUTO.SCORE) && cell_(v, AUTO.SCORE) !== 0;
}

function apiLookup_(p) {
  const v = findVisit_(String(p.token || ''));
  if (!v) return { status: 'not_found' };
  if (isExpired_(v)) return { status: 'expired' };
  const score = cell_(v, AUTO.SCORE);
  return {
    status: 'found',
    visit: {
      firstName: String(cell_(v, CONFIG.COL_NAME) || '').trim().split(/\s+/)[0] || null,
      store: String(cell_(v, CONFIG.COL_STORE) || '').trim() || null,
      state: cell_(v, AUTO2.COMPLETED) ? 'completed' : 'open',
      score: score === '' || score === null ? null : Number(score),
      version: Number(cell_(v, AUTO2.VERSION)) || 0,
    },
  };
}

/** Writes a (possibly changed) score. Caller holds the lock. Returns 'saved' | 'stale'. */
function applyScore_(v, score, seq, lang) {
  const version = Number(cell_(v, AUTO2.VERSION)) || 0;
  if (seq <= version) return 'stale';
  const prevRaw = cell_(v, AUTO.SCORE);
  const prev = prevRaw === '' || prevRaw === null ? null : Number(prevRaw);
  const result = score <= 6 ? 'Negative' : score <= 8 ? 'Neutral' : 'Positive';
  const stamp = Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd-MMM HH:mm');

  put_(v, AUTO.SCORE, score);
  if (!cell_(v, AUTO.RATED)) put_(v, AUTO.RATED, new Date());
  if (!v.walkin) put_(v, AUTO.STATUS, 'Responded');          // stops reminders (ORIGINAL)
  put_(v, AUTO.RESULT, result);
  put_(v, AUTO2.VERSION, seq);
  if (lang) put_(v, AUTO2.LANGUAGE, lang);
  if (prev !== score) put_(v, AUTO2.HISTORY, (String(cell_(v, AUTO2.HISTORY) || '') + (cell_(v, AUTO2.HISTORY) ? ' → ' : '') + score + ' @' + stamp).slice(-400));

  // ORIGINAL row colouring (re-applied when the score changes)
  if (!v.walkin) {
    v.sh.getRange(v.r, 1, 1, v.sh.getLastColumn()).setBackground(COLORS[result]);
    const rc = v.sh.getRange(v.r, v.map[AUTO.RESULT]);
    if (result === 'Negative') rc.setFontColor('#b00020').setFontWeight('bold'); else rc.setFontColor(null).setFontWeight('normal');
  }

  // ORIGINAL negative alert — sent once per visit. A later change is noted, never re-alerted.
  if (!v.walkin) {
    const alerted = String(cell_(v, AUTO.ALERT) || '');
    if (result === 'Negative' && !alerted) {
      put_(v, AUTO.ALERT, alertNegative_({
        name:  String(cell_(v, CONFIG.COL_NAME) || ''),
        phone: String(cell_(v, CONFIG.COL_PHONE) || ''),
        exec:  v.map[CONFIG.COL_EXEC]  ? String(cell_(v, CONFIG.COL_EXEC) || '-')  : '-',
        store: v.map[CONFIG.COL_STORE] ? String(cell_(v, CONFIG.COL_STORE) || '-') : '-',
        score: score, row: v.r,
      }));
    } else if (alerted && prev !== null && prev !== score) {
      put_(v, AUTO.NOTE, 'Score changed ' + prev + ' → ' + score + ' after alert (' + stamp + ')');
    }
  }
  return 'saved';
}

function apiScore_(p) {
  const t = p.target || {};
  const v = target_(t, true);
  if (!v) return { status: 'not_found' };
  if (isExpired_(v)) return { status: 'expired' };
  if (cell_(v, AUTO2.COMPLETED)) return { status: 'already_submitted' };
  const score = Number(p.score), seq = Number(p.seq);
  if (!(score >= 0 && score <= 10 && Math.floor(score) === score) || !(seq > 0)) return { status: 'not_found' };
  return { status: applyScore_(v, score, seq, String(p.lang || '')) };
}

function apiSubmit_(p) {
  const t = p.target || {};
  const v = target_(t, true);
  if (!v) return { status: 'not_found' };
  if (isExpired_(v)) return { status: 'expired' };
  if (cell_(v, AUTO2.COMPLETED)) return { status: 'already_submitted' };   // idempotent: one completion per visit

  const L = p.legacy || {}, S = p.structured || {};
  const score = Number(L.score), seq = Number(p.seq);
  if (!(score >= 0 && score <= 10 && Math.floor(score) === score)) return { status: 'not_found' };
  // The submission is the customer's final word: it always carries the latest score.
  applyScore_(v, score, Math.max(seq, (Number(cell_(v, AUTO2.VERSION)) || 0) + 1), String(p.lang || ''));

  // ORIGINAL columns (same values the old page produced)
  putText_(v, AUTO.REMARKS, String(L.remarks || '').slice(0, 1200));
  putText_(v, AUTO.OCCASION, L.occasion && L.occasion !== 'Nothing planned' ? L.occasion : '');
  putText_(v, AUTO.TIMING, L.occasion ? String(L.timing || '') : '');
  putText_(v, AUTO.REVIEW, String(L.review || '').slice(0, 1000));
  const lead = leadPriority_(L.occasion, L.timing);
  if (lead && v.map[AUTO.LEAD] && !String(cell_(v, AUTO.LEAD))) {
    put_(v, AUTO.LEAD, lead);
    if (!v.walkin) v.sh.getRange(v.r, v.map[AUTO.LEAD]).setFontWeight('bold').setFontColor(lead.indexOf('HOT') === 0 ? '#c0392b' : '#b8944f');
    if (lead.indexOf('HOT') === 0 && !v.walkin) hotLeadEmail_(v.row, v.map, v.r, { occasion: L.occasion, timing: L.timing, remarks: L.remarks });
  }
  const callback = L.callback === 'YES';
  if (callback) {
    put_(v, AUTO.CALLBACK, prop_('CALLBACK_SHEET_TEXT', 'YES – call within 24h'));
    if (!v.walkin && v.map[AUTO.CALLBACK]) v.sh.getRange(v.r, v.map[AUTO.CALLBACK]).setFontColor('#b00020').setFontWeight('bold');
    put_(v, AUTO2.CB_STATUS, 'Pending');
  }

  // NEW structured columns (English canonical values; remark kept in the customer's language)
  putText_(v, AUTO2.LOVED, S.loved || '');
  putText_(v, AUTO2.MAKE10, S.make10 || '');
  putText_(v, AUTO2.ISSUE, S.issue || '');
  putText_(v, AUTO2.COURTESY, S.courtesy || '');
  putText_(v, AUTO2.OCC_ANSWER, S.occasion || '');
  putText_(v, AUTO2.SOURCE, S.source || '');
  putText_(v, AUTO2.CUST_NOTE, String(S.customerNote || '').slice(0, 1000));
  put_(v, AUTO2.CONSENT, S.testimonialConsent === 'YES' ? 'YES' : '');
  putText_(v, AUTO2.CONSENT_SCOPE, S.testimonialConsent === 'YES' ? String(S.consentScope || '') : '');
  put_(v, AUTO2.COMPLETED, new Date());
  if (p.mirror) put_(v, AUTO2.MIRROR, 'PENDING');

  // ORIGINAL follow-up e-mail for negative feedback with details / callback
  if (!v.walkin && String(cell_(v, AUTO.RESULT)) === 'Negative' && (L.remarks || callback)) {
    detailsEmail_(v.row, v.map, v.r, score, { remarks: L.remarks, callback: callback });
  }

  const ref = String(v.walkin ? cell_(v, 'Reference') : cell_(v, AUTO.ID));
  const phone = formatPhone_(cell_(v, CONFIG.COL_PHONE));
  return {
    status: 'completed',
    firstCompletion: true,
    mirrorContext: {
      ref: ref,
      name: v.walkin ? '' : String(cell_(v, CONFIG.COL_NAME) || ''),
      phone: phone ? phone.slice(2) : '',
      exec: v.walkin ? '' : String(cell_(v, CONFIG.COL_EXEC) || ''),
    },
  };
}

function apiMirror_(p) {
  const ref = String(p.ref || ''), status = String(p.status || '').slice(0, 60);
  const v = findByRef_(ref);
  if (v) put_(v, AUTO2.MIRROR, status + ' · ' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd-MMM HH:mm'));
  return { ok: !!v };
}

function findByRef_(ref) {
  if (!ref) return null;
  const sh = getSheet_(), map = colMap_(sh), n = sh.getLastRow() - 1;
  if (n > 0) {
    const i = sh.getRange(2, map[AUTO.ID], n, 1).getValues().map(x => String(x[0])).indexOf(ref);
    if (i > -1) return { sh: sh, map: map, r: i + 2, row: sh.getRange(i + 2, 1, 1, sh.getLastColumn()).getValues()[0] };
  }
  const w = SpreadsheetApp.getActive().getSheetByName(CONFIG.WALKIN_SHEET);
  if (w && w.getLastRow() > 1) {
    const wm = colMap_(w);
    const j = w.getRange(2, wm['Reference'], w.getLastRow() - 1, 1).getValues().map(x => String(x[0])).indexOf(ref);
    if (j > -1) return { sh: w, map: wm, r: j + 2, row: w.getRange(j + 2, 1, 1, w.getLastColumn()).getValues()[0], walkin: true };
  }
  return null;
}

function apiCallback_(p) {
  const allowed = ['Pending', 'In progress', 'Resolved'];
  const status = String(p.status || '');
  if (allowed.indexOf(status) === -1) return { ok: false };
  const v = findByRef_(String(p.ref || ''));
  if (!v || !/^YES/i.test(String(cell_(v, AUTO.CALLBACK) || ''))) return { ok: false };
  const from = String(cell_(v, AUTO2.CB_STATUS) || 'Pending');
  const user = String(p.user || '').slice(0, 120);
  put_(v, AUTO2.CB_STATUS, status);
  put_(v, AUTO2.CB_UPDATED, new Date());
  put_(v, AUTO2.CB_BY, user);
  const lg = SpreadsheetApp.getActive().getSheetByName(CONFIG.CALLBACK_LOG_SHEET);
  if (lg) lg.appendRow([new Date(), String(p.ref), from, status, user]);
  return { ok: true };
}

/** All visit + walk-in rows in canonical form for the dashboard. Tokens are never returned. */
function apiDashboard_() {
  const iso = x => (x instanceof Date ? x.toISOString() : (x ? String(x) : null));
  const read = (sh, kind) => {
    if (!sh || sh.getLastRow() < 2) return [];
    const map = colMap_(sh);
    const values = sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues();
    const g = (row, h) => (map[h] ? row[map[h] - 1] : '');
    const s = (row, h) => String(g(row, h) == null ? '' : g(row, h));
    return values
      .filter(row => kind === 'walkin' ? s(row, 'Submission ID') : (s(row, AUTO.ID) || (g(row, AUTO.SCORE) !== '' && g(row, AUTO.SCORE) !== null)))
      .map(row => ({
        kind: kind,
        ref: kind === 'walkin' ? s(row, 'Reference') : s(row, AUTO.ID),
        name: kind === 'walkin' ? '' : s(row, CONFIG.COL_NAME),
        phone: kind === 'walkin' ? '' : s(row, CONFIG.COL_PHONE),
        exec: kind === 'walkin' ? '' : s(row, CONFIG.COL_EXEC),
        store: kind === 'walkin' ? '' : s(row, CONFIG.COL_STORE),
        status: s(row, AUTO.STATUS),
        sentAt: iso(g(row, AUTO.SENT)),
        score: g(row, AUTO.SCORE) === '' ? null : g(row, AUTO.SCORE),
        ratedAt: iso(g(row, AUTO.RATED)),
        result: s(row, AUTO.RESULT),
        alert: s(row, AUTO.ALERT),
        remarks: s(row, AUTO.REMARKS),
        occasion: s(row, AUTO.OCCASION),
        occasionAnswer: s(row, AUTO2.OCC_ANSWER),
        timing: s(row, AUTO.TIMING),
        callback: s(row, AUTO.CALLBACK),
        lead: s(row, AUTO.LEAD),
        review: s(row, AUTO.REVIEW),
        loved: s(row, AUTO2.LOVED),
        make10: s(row, AUTO2.MAKE10),
        issue: s(row, AUTO2.ISSUE),
        courtesy: s(row, AUTO2.COURTESY),
        source: s(row, AUTO2.SOURCE),
        customerNote: s(row, AUTO2.CUST_NOTE),
        consent: s(row, AUTO2.CONSENT),
        language: s(row, AUTO2.LANGUAGE),
        completedAt: iso(g(row, AUTO2.COMPLETED)),
        callbackStatus: s(row, AUTO2.CB_STATUS),
        callbackUpdatedAt: iso(g(row, AUTO2.CB_UPDATED)),
        callbackUpdatedBy: s(row, AUTO2.CB_BY),
        formMirror: s(row, AUTO2.MIRROR).split(' · ')[0],
      }));
  };
  const ss = SpreadsheetApp.getActive();
  return { rows: read(getSheet_(), 'visit').concat(read(ss.getSheetByName(CONFIG.WALKIN_SHEET), 'walkin')), fetchedAt: new Date().toISOString() };
}

/* ===================================================================================== */
/*  ORIGINAL legacy receiver (old page) — kept for cached copies during migration        */
/* ===================================================================================== */

function recordScore_(ref, scoreRaw, extra) {
  extra = extra || {};
  const score = Number(scoreRaw);
  if (!ref || !(score >= 0 && score <= 10) || String(scoreRaw).trim() === '') return { ok: false, error: 'bad input' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = getSheet_();
    const map = colMap_(sh);
    const lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: false, error: 'no rows' };

    const ids = sh.getRange(2, map[AUTO.ID], lastRow - 1, 1).getValues().map(v => String(v[0]));
    const idx = ids.indexOf(ref);
    if (idx === -1) return { ok: false, error: 'unknown ref' };
    const r = idx + 2;

    const row = sh.getRange(r, 1, 1, sh.getLastColumn()).getValues()[0];
    if (map[AUTO2.COMPLETED] && row[map[AUTO2.COMPLETED] - 1]) return { ok: true, updated: false };  // completed in the new app
    const setX = (h, v) => { if (map[h] && v) sh.getRange(r, map[h]).setValue(safeText_(v)); };
    const writeExtra = () => {
      setX(AUTO.REMARKS, extra.remarks);
      setX(AUTO.OCCASION, extra.occasion && extra.occasion !== 'Nothing planned' ? extra.occasion : '');
      setX(AUTO.TIMING, extra.occasion ? extra.timing : '');
      setX(AUTO.REVIEW, extra.review);
      const lead = leadPriority_(extra.occasion, extra.timing);
      if (lead && map[AUTO.LEAD] && !String(sh.getRange(r, map[AUTO.LEAD]).getValue())) {
        sh.getRange(r, map[AUTO.LEAD]).setValue(lead).setFontWeight('bold')
          .setFontColor(lead.indexOf('HOT') === 0 ? '#c0392b' : '#b8944f');
        if (lead.indexOf('HOT') === 0) hotLeadEmail_(sh.getRange(r, 1, 1, sh.getLastColumn()).getValues()[0], map, r, extra);
      }
      if (extra.callback) {
        setX(AUTO.CALLBACK, prop_('CALLBACK_SHEET_TEXT', 'YES – call within 24h'));
        if (map[AUTO.CALLBACK]) sh.getRange(r, map[AUTO.CALLBACK]).setFontColor('#b00020').setFontWeight('bold');
        if (map[AUTO2.CB_STATUS] && !row[map[AUTO2.CB_STATUS] - 1]) sh.getRange(r, map[AUTO2.CB_STATUS]).setValue('Pending');
      }
    };

    if (row[map[AUTO.SCORE] - 1] !== '' && row[map[AUTO.SCORE] - 1] !== null) {
      writeExtra();
      if (String(row[map[AUTO.RESULT] - 1]) === 'Negative' && (extra.remarks || extra.callback)) {
        detailsEmail_(row, map, r, Number(row[map[AUTO.SCORE] - 1]), extra);
      }
      return { ok: true, updated: true };
    }
    writeExtra();

    const result = score <= 6 ? 'Negative' : score <= 8 ? 'Neutral' : 'Positive';
    const set = (h, v) => sh.getRange(r, map[h]).setValue(v);
    set(AUTO.SCORE, score);
    set(AUTO.RATED, new Date());
    set(AUTO.STATUS, 'Responded');
    set(AUTO.RESULT, result);

    sh.getRange(r, 1, 1, sh.getLastColumn()).setBackground(COLORS[result]);
    if (result === 'Negative') sh.getRange(r, map[AUTO.RESULT]).setFontColor('#b00020').setFontWeight('bold');

    if (result === 'Negative') {
      const info = {
        name:  String(row[map[CONFIG.COL_NAME] - 1] || ''),
        phone: String(row[map[CONFIG.COL_PHONE] - 1] || ''),
        exec:  map[CONFIG.COL_EXEC]  ? String(row[map[CONFIG.COL_EXEC] - 1] || '-')  : '-',
        store: map[CONFIG.COL_STORE] ? String(row[map[CONFIG.COL_STORE] - 1] || '-') : '-',
        score: score,
        row: r,
      };
      set(AUTO.ALERT, alertNegative_(info));
    }
    return { ok: true, result: result };
  } finally {
    lock.releaseLock();
  }
}

/* ===================================================================================== */
/*  ALERTS  (ORIGINAL)                                                                   */
/* ===================================================================================== */

function alertNegative_(c) {
  const done = [];
  CONFIG.MANAGER_WHATSAPP.forEach(num => {
    const to = formatPhone_(num);
    if (!to) return;
    const res = sendTemplate_(to, CONFIG.TEMPLATE_ALERT, [c.name, c.phone, String(c.score), c.exec, c.store]);
    if (res.ok) done.push('WA ' + to);
  });
  if (CONFIG.OWNER_EMAIL && CONFIG.OWNER_EMAIL.indexOf('@') > 0) {
    const url = SpreadsheetApp.getActive().getUrl() + '#gid=' + getSheet_().getSheetId() + '&range=A' + c.row;
    const html =
      '<div style="font-family:Arial,sans-serif;max-width:520px">' +
      '<div style="background:#1a1a1a;color:#d9b774;padding:14px 18px;font-size:18px;letter-spacing:3px;font-weight:bold">MK JEWELS</div>' +
      '<div style="padding:18px;border:1px solid #eee">' +
      '<h2 style="color:#b00020;margin:0 0 12px">Negative feedback received</h2>' +
      '<table style="font-size:14px;line-height:1.8">' +
      '<tr><td><b>Customer</b></td><td>' + esc_(c.name) + '</td></tr>' +
      '<tr><td><b>Phone</b></td><td>' + esc_(c.phone) + '</td></tr>' +
      '<tr><td><b>Score</b></td><td style="color:#b00020;font-weight:bold">' + c.score + ' / 10</td></tr>' +
      '<tr><td><b>Sales executive</b></td><td>' + esc_(c.exec) + '</td></tr>' +
      '<tr><td><b>Store</b></td><td>' + esc_(c.store) + '</td></tr></table>' +
      '<p style="margin-top:16px">Please call the customer today to understand and resolve the issue.</p>' +
      '<p><a href="' + url + '" style="background:#1a1a1a;color:#fff;padding:10px 16px;text-decoration:none">Open in sheet</a></p>' +
      '</div></div>';
    try {
      MailApp.sendEmail({ to: CONFIG.OWNER_EMAIL, subject: 'Negative feedback: ' + c.name + ' (' + c.score + '/10)', htmlBody: html });
      done.push('Email');
    } catch (err) { /* noted below */ }
  }
  return done.length ? done.join(', ') + ' · ' + Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'dd-MMM HH:mm') : 'Alert FAILED – check API key / email';
}

/** HOT = wedding/engagement within 3 months, or any occasion within 1 month · WARM = any other occasion */
function leadPriority_(occasion, timing) {
  if (!occasion || occasion === 'Nothing planned') return '';
  const big = /Wedding|Engagement/i.test(occasion);
  if (timing === 'Within 1 month' || (big && timing === '1–3 months')) return 'HOT 🔥';
  return 'WARM';
}

function hotLeadEmail_(row, map, r, extra) {
  const to = CONFIG.SALES_EMAIL || CONFIG.OWNER_EMAIL;
  if (!to || to.indexOf('@') < 1) return;
  const g = h => map[h] ? String(row[map[h] - 1] || '') : '';
  const url = SpreadsheetApp.getActive().getUrl() + '#gid=' + getSheet_().getSheetId() + '&range=A' + r;
  const html =
    '<div style="font-family:Arial,sans-serif;max-width:520px">' +
    '<div style="background:#1a1a1a;color:#d9b774;padding:14px 18px;font-size:18px;letter-spacing:3px;font-weight:bold">MK JEWELS</div>' +
    '<div style="padding:18px;border:1px solid #eee">' +
    '<h2 style="color:#c0392b;margin:0 0 12px">Hot lead: ' + esc_(extra.occasion) + ' (' + esc_(extra.timing) + ')</h2>' +
    '<p style="font-size:14px;line-height:1.8"><b>' + esc_(g(CONFIG.COL_NAME)) + '</b> · ' + esc_(g(CONFIG.COL_PHONE)) +
    '<br>Served by: ' + esc_(g(CONFIG.COL_EXEC) || '-') + ' · Store: ' + esc_(g(CONFIG.COL_STORE) || '-') + '</p>' +
    '<p style="font-size:14px;background:#f6f6f6;padding:12px">' + esc_(extra.remarks || '-') + '</p>' +
    '<p>The customer mentioned this occasion while giving feedback — this is not marketing consent. Follow your customer-contact policy.</p>' +
    '<p><a href="' + url + '" style="background:#1a1a1a;color:#fff;padding:10px 16px;text-decoration:none">Open in sheet</a></p></div></div>';
  try { MailApp.sendEmail({ to: to, subject: 'Hot lead: ' + g(CONFIG.COL_NAME) + ' – ' + extra.occasion + ' (' + extra.timing + ')', htmlBody: html }); } catch (e) {}
}

function detailsEmail_(row, map, r, score, extra) {
  if (!CONFIG.OWNER_EMAIL || CONFIG.OWNER_EMAIL.indexOf('@') < 1) return;
  const name = String(row[map[CONFIG.COL_NAME] - 1] || ''), phone = String(row[map[CONFIG.COL_PHONE] - 1] || '');
  const url = SpreadsheetApp.getActive().getUrl() + '#gid=' + getSheet_().getSheetId() + '&range=A' + r;
  const html =
    '<div style="font-family:Arial,sans-serif;max-width:520px">' +
    '<div style="background:#1a1a1a;color:#d9b774;padding:14px 18px;font-size:18px;letter-spacing:3px;font-weight:bold">MK JEWELS</div>' +
    '<div style="padding:18px;border:1px solid #eee">' +
    (extra.callback ? '<h2 style="color:#b00020;margin:0 0 12px">Customer wants a call back</h2>' : '<h2 style="margin:0 0 12px">Details for negative feedback</h2>') +
    '<p style="font-size:14px;line-height:1.8"><b>' + esc_(name) + '</b> · ' + esc_(phone) + ' · Score <b style="color:#b00020">' + score + '/10</b></p>' +
    '<p style="font-size:14px;line-height:1.7;background:#f6f6f6;padding:12px">' + esc_(extra.remarks || '-') + '</p>' +
    (extra.callback ? '<p>The customer has asked the store manager to call. Please call within 24 hours.</p>' : '') +
    '<p><a href="' + url + '" style="background:#1a1a1a;color:#fff;padding:10px 16px;text-decoration:none">Open in sheet</a></p></div></div>';
  try {
    MailApp.sendEmail({ to: CONFIG.OWNER_EMAIL,
      subject: (extra.callback ? 'Call back requested: ' : 'Feedback details: ') + name + ' (' + score + '/10)', htmlBody: html });
  } catch (e) {}
}

/* ===================================================================================== */
/*  DOUBLETICK  (ORIGINAL; key now read from Script Properties)                           */
/* ===================================================================================== */

function sendTemplate_(to, templateName, placeholders) {
  const payload = {
    messages: [{
      from: CONFIG.WHATSAPP_FROM,
      to: to,
      content: {
        templateName: templateName,
        language: CONFIG.TEMPLATE_LANGUAGE,
        templateData: { body: { placeholders: placeholders.map(String) } },
      },
    }],
  };
  try {
    const resp = UrlFetchApp.fetch('https://public.doubletick.io/whatsapp/message/template', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: prop_('DOUBLETICK_API_KEY', '') },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const code = resp.getResponseCode();
    if (code >= 200 && code < 300) return { ok: true };
    return { ok: false, error: code + ' ' + resp.getContentText().slice(0, 150) };
  } catch (err) {
    return { ok: false, error: String(err).slice(0, 150) };
  }
}

/** ORIGINAL: sends the request template to the first manager number to test DoubleTick. */
function testWhatsApp() {
  const to = formatPhone_(CONFIG.MANAGER_WHATSAPP[0]);
  const res = sendTemplate_(to, CONFIG.TEMPLATE_REQUEST, ['Test', CONFIG.FEEDBACK_PAGE_URL]);
  Logger.log(JSON.stringify(res));
  SpreadsheetApp.getActive().toast(res.ok ? 'Test WhatsApp sent ✔' : 'Failed: ' + res.error, 'DoubleTick test', 10);
}

/* ===================================================================================== */
/*  HELPERS                                                                              */
/* ===================================================================================== */

function prop_(k, dflt) {
  const v = PropertiesService.getScriptProperties().getProperty(k);
  return v === null || v === '' ? dflt : v;
}

function getSheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_NAME);
  if (!sh) throw new Error('Sheet tab "' + CONFIG.SHEET_NAME + '" not found. Rename your tab or change CONFIG.SHEET_NAME.');
  return sh;
}

function colMap_(sh) {
  const headers = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0];
  const m = {};
  headers.forEach((h, i) => { if (String(h).trim()) m[String(h).trim()] = i + 1; });
  return m;
}

function ensureHeaders_(sh, list) {
  const have = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  let col = have.filter(String).length;
  list.forEach(h => { if (have.indexOf(h) === -1) { col++; sh.getRange(1, col).setValue(h); } });
  sh.getRange(1, 1, 1, Math.max(col, 1)).setBackground('#1a1a1a').setFontColor('#d9b774').setFontWeight('bold');
  sh.setFrozenRows(1);
}

/** "98765 43210", "+91-9876543210", "09876543210" → "919876543210" ; invalid → '' (ORIGINAL) */
function formatPhone_(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '0') d = d.slice(1);
  if (d.length === 10 && /^[6-9]/.test(d)) return '91' + d;
  if (d.length === 12 && d.indexOf('91') === 0 && /^[6-9]/.test(d[2])) return d;
  return '';
}

/** 128-bit random, URL-safe, unguessable token (22 chars). */
function makeToken_() {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid() + Date.now());
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '').slice(0, 22);
}

function ensureToken_(sh, map, r, row) {
  if (!map[AUTO2.TOKEN]) return '';
  let t = String(row[map[AUTO2.TOKEN] - 1] || '');
  if (!t) { t = makeToken_(); sh.getRange(r, map[AUTO2.TOKEN]).setValue(t); row[map[AUTO2.TOKEN] - 1] = t; }
  return t;
}

/** New links carry only the opaque token. LINK_FORMAT=legacy reproduces the original link. */
function feedbackLink_(row, map, id, token) {
  const base = CONFIG.FEEDBACK_PAGE_URL + (CONFIG.FEEDBACK_PAGE_URL.indexOf('?') > -1 ? '&' : '?');
  if (prop_('LINK_FORMAT', 'opaque') !== 'legacy' && token) return base + 't=' + encodeURIComponent(token);
  const get = h => map[h] ? String(row[map[h] - 1] || '').trim() : '';
  const q = ['t=' + encodeURIComponent(id), 'name=' + encodeURIComponent(get(CONFIG.COL_NAME))];
  const phone = formatPhone_(get(CONFIG.COL_PHONE));
  if (phone) q.push('phone=' + phone.slice(2));
  if (get(CONFIG.COL_EXEC)) q.push('exec=' + encodeURIComponent(get(CONFIG.COL_EXEC)));
  return base + q.join('&');
}

function firstName_(n) { return String(n || '').trim().split(/\s+/)[0] || 'Customer'; }
function makeId_() { return 'MK' + Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(); }
function toDate_(v) { if (v instanceof Date) return v; const d = new Date(v); return isNaN(d) ? null : d; }
function esc_(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
