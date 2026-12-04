/*!
 * Regards croisés — dialogue with the learning platform (SCORM 1.2 or 2004).
 * Loaded only inside an exported package (js/app/scorm.js), before js/core/pg.js.
 *
 *  - completion: "completed" when the grid is opened, or when the learner first compares
 *    (an element tapped with at least two columns selected), as chosen at export;
 *  - the learner's own changes stay in the browser (localStorage, one space per package);
 *  - session time and exit status are reported when the page closes.
 * Without a platform (package opened directly), the grid works normally.
 */
(function () {
  'use strict';
  var E = window.PG_EMBED || {};
  var v2004 = E.scorm === '2004';

  function findAPI(win) {
    var name = v2004 ? 'API_1484_11' : 'API';
    for (var w = win, n = 0; w && n < 12; n++) {
      try { if (w[name]) return w[name]; } catch (e) { /* frame from another origin */ }
      if (w.parent && w.parent !== w) w = w.parent; else break;
    }
    try { if (win.opener) return findAPI(win.opener); } catch (e) { /* */ }
    return null;
  }
  var api = findAPI(window);
  var K = v2004
    ? { init: 'Initialize', get: 'GetValue', set: 'SetValue', commit: 'Commit', finish: 'Terminate', status: 'cmi.completion_status', exit: 'cmi.exit', time: 'cmi.session_time' }
    : { init: 'LMSInitialize', get: 'LMSGetValue', set: 'LMSSetValue', commit: 'LMSCommit', finish: 'LMSFinish', status: 'cmi.core.lesson_status', exit: 'cmi.core.exit', time: 'cmi.core.session_time' };
  function call(fn) { var a = Array.prototype.slice.call(arguments, 1); try { return api ? api[K[fn] || fn].apply(api, a) : ''; } catch (e) { return ''; } }
  function get(k) { return String(call('get', k) || ''); }
  function set(k, v) { return call('set', k, String(v)); }

  var on = false, done = false, finished = false, t0 = Date.now();

  function complete() {
    if (!on || done) return;
    done = true;
    set(K.status, 'completed');
    if (v2004) set('cmi.progress_measure', '1');
    call('commit', '');
  }

  if (api && String(call('init', '')) === 'true') {
    on = true;
    var st = get(K.status);
    done = st === 'completed' || st === 'passed';
    if (!done) set(K.status, 'incomplete');
    call('commit', '');
    if (E.completion === 'open') complete();
  }

  function sessionTime() {
    var s = Math.round((Date.now() - t0) / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
    if (v2004) return 'PT' + h + 'H' + m + 'M' + sec + 'S';
    var p = function (n) { return String(n).padStart(2, '0'); };
    return String(h).padStart(4, '0') + ':' + p(m) + ':' + p(sec);
  }

  /* interface called by the app (js/app/grid.js) */
  window.PG_HOST = {
    /** a comparison is shown: at least two columns and a reference element */
    compared: function () { if (E.completion !== 'open') complete(); },
    connected: function () { return on; }
  };

  function finish() {
    if (!on || finished) return;
    finished = true;
    set(K.time, sessionTime());
    set(K.exit, done ? (v2004 ? 'normal' : '') : 'suspend');
    call('commit', '');
    call('finish', '');
  }
  window.addEventListener('pagehide', finish);
  window.addEventListener('beforeunload', finish);
})();
