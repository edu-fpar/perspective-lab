/*!
 * Regards croisés — export of the CURRENT grid as a SCORM package (.zip) for Moodle or another LMS.
 * The package holds the app (index.html, css, js, vendor), the grid exactly as it is on screen
 * (state.md: edited in Edit mode, pasted from an AI, opened from a file…) in js/grid-data.js,
 * and the dialogue with the platform (js/scorm-runtime.js). No dependency: the zip is written here.
 * Same approach as capital-lab/js/scorm.js.
 */
(function (PG) {
  'use strict';

  var U = PG.util, esc = U.escapeHtml, F = PG.format;
  function T(k, v) { return PG.i18n.t(k, v); }
  function S() { return PG.app.state; }
  var PUBLIC_BASE = 'https://edu-fpar.github.io/perspective-grid/';

  /* ------------------------------------------------------------------ zip */
  var CRC = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  async function deflate(b) {
    if (typeof CompressionStream !== 'function') return null;
    try { return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); } catch (e) { return null; }
  }
  /** files: [{ name, data (string | Uint8Array) }] → zip Blob (deflate when the browser can, else stored). */
  async function zip(files) {
    var enc = new TextEncoder(), parts = [], central = [], offset = 0;
    var d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (var i = 0; i < files.length; i++) {
      var f = files[i], name = enc.encode(f.name), raw = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      var crc = crc32(raw), z = await deflate(raw), useZ = !!(z && z.length < raw.length), body = useZ ? z : raw;
      var head = function (sig, extra) {
        var h = new DataView(new ArrayBuffer(extra ? 46 : 30)), p = 0;
        var u32 = function (v) { h.setUint32(p, v, true); p += 4; }, u16 = function (v) { h.setUint16(p, v, true); p += 2; };
        u32(sig); if (extra) u16(20); u16(20); u16(0x0800); u16(useZ ? 8 : 0); u16(time); u16(date);
        u32(crc); u32(body.length); u32(raw.length); u16(name.length); u16(0);
        if (extra) { u16(0); u16(0); u16(0); u32(0); u32(offset); }
        return new Uint8Array(h.buffer);
      };
      var local = head(0x04034b50, false);
      parts.push(local, name, body);
      central.push(head(0x02014b50, true), name);
      offset += local.length + name.length + body.length;
    }
    var cdSize = central.reduce(function (s, b) { return s + b.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    return new Blob(parts.concat(central, [new Uint8Array(end.buffer)]), { type: 'application/zip' });
  }

  /* ------------------------------------------------------------- manifest */
  function xml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function manifest(o) {
    var files = o.files.map(function (f) { return '      <file href="' + xml(f) + '"/>'; }).join('\n');
    var t = xml(o.title), org = '  <organizations default="ORG">\n    <organization identifier="ORG">\n      <title>' + t + '</title>\n' +
      '      <item identifier="ITEM" identifierref="RES">\n        <title>' + t + '</title>\n      </item>\n    </organization>\n  </organizations>\n';
    if (o.version === '2004') {
      return '<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="' + o.id + '" version="1"\n' +
        '  xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"\n  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_v1p3"\n' +
        '  xmlns:adlseq="http://www.adlnet.org/xsd/adlseq_v1p3"\n  xmlns:adlnav="http://www.adlnet.org/xsd/adlnav_v1p3"\n' +
        '  xmlns:imsss="http://www.imsglobal.org/xsd/imsss"\n  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"\n' +
        '  xsi:schemaLocation="http://www.imsglobal.org/xsd/imscp_v1p1 imscp_v1p1.xsd http://www.adlnet.org/xsd/adlcp_v1p3 adlcp_v1p3.xsd http://www.adlnet.org/xsd/adlseq_v1p3 adlseq_v1p3.xsd http://www.adlnet.org/xsd/adlnav_v1p3 adlnav_v1p3.xsd http://www.imsglobal.org/xsd/imsss imsss_v1p0.xsd">\n' +
        '  <metadata>\n    <schema>ADL SCORM</schema>\n    <schemaversion>2004 4th Edition</schemaversion>\n  </metadata>\n' + org +
        '  <resources>\n    <resource identifier="RES" type="webcontent" adlcp:scormType="sco" href="index.html">\n' + files + '\n    </resource>\n  </resources>\n</manifest>\n';
    }
    return '<?xml version="1.0" encoding="UTF-8"?>\n<manifest identifier="' + o.id + '" version="1.0"\n' +
      '  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"\n  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"\n' +
      '  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"\n' +
      '  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">\n' +
      '  <metadata>\n    <schema>ADL SCORM</schema>\n    <schemaversion>1.2</schemaversion>\n  </metadata>\n' + org +
      '  <resources>\n    <resource identifier="RES" type="webcontent" adlcp:scormtype="sco" href="index.html">\n' + files + '\n    </resource>\n  </resources>\n</manifest>\n';
  }

  /* -------------------------------------------------------------- package */
  /** Reads an app file next to the page, else on the public site (page opened from file://). */
  async function fetchFile(path, bases, binary) {
    for (var i = 0; i < bases.length; i++) {
      try {
        var r = await fetch(bases[i] + path, { cache: 'no-cache' });
        if (r.ok) return binary ? new Uint8Array(await r.arrayBuffer()) : await r.text();
      } catch (e) { /* next base */ }
    }
    throw new Error(T('sc.errMissing', { path: path }));
  }

  /** o: { md, title, version ('1.2' | '2004'), completion ('open' | 'compare'), cols, compact, stage, lang } → Blob. */
  async function buildPackage(o) {
    var here = new URL('.', location.href).href;
    var bases = [here, PUBLIC_BASE].filter(function (b, i, a) { return a.indexOf(b) === i; });
    var html = await fetchFile('index.html', bases);
    // the files to embed are those the page loads (+ the icon fonts the icon stylesheet points to)
    var assets = [];
    html.replace(/<(?:script|link)\b[^>]*?(?:src|href)="((?:js|css|vendor)\/[^"?#]+)"/g, function (m, f) { if (assets.indexOf(f) < 0) assets.push(f); return m; });
    if (assets.indexOf('js/app/app.js') < 0 || assets.indexOf('js/core/pg.js') < 0) throw new Error(T('sc.errPage'));
    var fonts = ['vendor/bootstrap-icons/fonts/bootstrap-icons.woff2', 'vendor/bootstrap-icons/fonts/bootstrap-icons.woff'];
    var id = 'perspective-grid-' + (F.slugify(o.title) || 'grid') + '-' + Date.now().toString(36);
    var data = 'js/grid-data.js', runtime = 'js/app/scorm-runtime.js';
    html = html
      .replace(/<title>[\s\S]*?<\/title>/, '<title>' + xml(o.title) + '</title>')
      .replace(/\s*<link rel="(?:canonical|alternate)"[^>]*>/g, '')
      .replace(/\s*<meta (?:property="og:|name="twitter:)[^>]*>/g, '')
      .replace(/<html lang="[^"]*"/, '<html lang="' + xml(o.lang) + '"')
      .replace(/\s*<script src="js\/(?:core\/samples|app\/scorm)\.js"><\/script>/g, '')   // not needed in the package
      .replace('<script src="js/core/pg.js"></script>', '<script src="' + data + '"></script>\n  <script src="' + runtime + '"></script>\n  <script src="js/core/pg.js"></script>');
    var files = [{ name: 'index.html', data: html }];
    var list = assets.filter(function (f) { return !/^js\/(core\/samples|app\/scorm)\.js$/.test(f); }).concat(runtime);
    for (var i = 0; i < list.length; i++) files.push({ name: list[i], data: await fetchFile(list[i], bases) });
    for (var j = 0; j < fonts.length; j++) {
      try { files.push({ name: fonts[j], data: await fetchFile(fonts[j], bases, true) }); } catch (e) { if (j === 0) throw e; }
    }
    var embed = { id: id, md: o.md, title: o.title, lang: o.lang, scorm: o.version === '2004' ? '2004' : '1.2', completion: o.completion, cols: o.cols, compact: !!o.compact, stage: o.stage || '' };
    files.push({ name: data, data: '/* Grid embedded by the SCORM export of Perspective Grid (Regards croisés). */\nwindow.PG_EMBED = ' + JSON.stringify(embed) + ';\n' });
    var man = manifest({ id: id, title: o.title, version: embed.scorm, files: files.map(function (f) { return f.name; }) });
    return zip([{ name: 'imsmanifest.xml', data: man }].concat(files));
  }

  /* --------------------------------------------------------------- dialog */
  function dialog() {
    var st = S(), d = st.doc, stats = F.stats(d);
    var stage = PG.stage.params();
    var html = '<form class="modal-content" novalidate>' +
      '<div class="modal-header"><h2 class="modal-title h5"><i class="bi bi-box-seam" aria-hidden="true"></i> ' + esc(T('sc.title')) + '</h2>' +
      '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="' + esc(T('c.close')) + '"></button></div>' +
      '<div class="modal-body">' +
      '<p class="small text-body-secondary">' + esc(T('sc.intro')) + '</p>' +
      '<div class="alert alert-light border small py-2"><i class="bi bi-grid-3x3-gap" aria-hidden="true"></i> <strong>' + esc(d.meta.title || '') + '</strong> · ' +
        esc(T('sc.stats', { p: stats.perspectives, c: stats.cells })) + '<br><span class="text-body-secondary">' + esc(T('sc.current')) + '</span></div>' +
      '<div class="row g-3">' +
      '<div class="col-12"><label class="form-label fw-semibold" for="sc-title">' + esc(T('sc.name')) + '</label><input class="form-control" id="sc-title" maxlength="200" value="' + esc(d.meta.title || '') + '"></div>' +
      '<div class="col-sm-6"><label class="form-label fw-semibold" for="sc-ver">' + esc(T('sc.version')) + '</label><select class="form-select" id="sc-ver">' +
        '<option value="1.2">' + esc(T('sc.v12')) + '</option><option value="2004">' + esc(T('sc.v2004')) + '</option></select></div>' +
      '<div class="col-sm-6"><label class="form-label fw-semibold" for="sc-done">' + esc(T('sc.completion')) + '</label><select class="form-select" id="sc-done">' +
        '<option value="compare">' + esc(T('sc.doneCompare')) + '</option><option value="open">' + esc(T('sc.doneOpen')) + '</option></select></div>' +
      '<div class="col-12"><div class="form-check"><input class="form-check-input" type="checkbox" id="sc-sel"' + (st.selected.length >= 2 ? ' checked' : ' disabled') + '>' +
        '<label class="form-check-label" for="sc-sel">' + esc(st.selected.length >= 2 ? T('sc.withSel', { n: st.selected.length }) : T('sc.noSel')) + '</label></div>' +
      '<div class="form-check"><input class="form-check-input" type="checkbox" id="sc-stage"' + (stage ? ' checked' : ' disabled') + '>' +
        '<label class="form-check-label" for="sc-stage">' + esc(stage ? T('sc.withStage') : T('sc.noStage')) + '</label></div></div>' +
      '<div class="col-12 small text-body-secondary">' + esc(T('sc.learner')) + '</div>' +
      '</div></div>' +
      '<div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">' + esc(T('c.cancel')) + '</button>' +
      '<button type="submit" class="btn btn-accent" id="sc-ok"><i class="bi bi-download" aria-hidden="true"></i> ' + esc(T('sc.download')) + '</button></div></form>';
    var m = PG.ui.modal(html, { size: 'modal-lg' });
    var box = m.el, $ = function (s) { return box.querySelector(s); };
    $('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var b = $('#sc-ok'), label = b.innerHTML;
      var title = $('#sc-title').value.trim() || d.meta.title || T('a.brand');
      b.disabled = true; b.textContent = T('sc.building');
      buildPackage({
        md: S().md,   // the grid as it is now: edits, pasted AI output, imported file…
        title: title,
        version: $('#sc-ver').value,
        completion: $('#sc-done').value,
        cols: $('#sc-sel').checked ? S().selected.slice() : [],
        compact: $('#sc-sel').checked && S().compact,
        stage: $('#sc-stage').checked ? stage : '',
        lang: PG.i18n.lang()
      }).then(function (blob) {
        var name = 'scorm-' + (F.slugify(title) || 'grille') + '.zip';
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        m.hide();
        PG.ui.toast('<i class="bi bi-box-seam" aria-hidden="true"></i> ' + esc(T('sc.done', { file: name })), 'success');
      }, function (err) {
        b.disabled = false; b.innerHTML = label;
        PG.ui.toast('<i class="bi bi-exclamation-triangle" aria-hidden="true"></i> ' + esc(T('sc.error', { msg: err.message })), 'danger');
      });
    });
  }

  PG.scorm = { dialog: dialog, buildPackage: buildPackage, zip: zip, manifest: manifest };
})(window.PG);
