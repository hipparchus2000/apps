/* LenaOffice Export As (Jeff, 1 Jan 2027): File menu -> Export As dialog.
   User chooses type and filename; default is the document name with the
   extension changed. Save stays native OpenDocument (ODF) — that is the
   format that keeps everything; Export is for interchange copies.
   Injected inline into each editor by office/patch-export-as.py with
   __LENA_EXPORT_CONFIG__ replaced per editor. No library, no network. */
(function () {
  'use strict';
  var CFG = __LENA_EXPORT_CONFIG__;
  if (window.__lenaExportAs) return;
  window.__lenaExportAs = true;

  function baseOf(name) {
    return String(name || 'untitled').replace(/\.[^.]+$/, '') || 'untitled';
  }
  function docName() {
    try { return CFG.docName(); } catch (e) { return CFG.fallback; }
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* Rename the next download anchor to the chosen filename. Existing
     exporters compute their own name; the user's chosen name wins. */
  var pendingName = null;
  document.addEventListener('click', function (ev) {
    if (!pendingName) return;
    var a = ev.target && ev.target.closest ? ev.target.closest('a[download]') : null;
    if (a) { a.download = pendingName; pendingName = null; }
  }, true);

  function runExport(type, filename) {
    pendingName = type === 'png' ? null : filename;
    var oldToast = document.getElementById('lenaToast');
    if (oldToast) oldToast.remove();
    var toast = el('div', null, 'Exported ' + filename);
    toast.id = 'lenaToast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.style.cssText = 'position:fixed;bottom:22px;left:50%;' +
      'transform:translateX(-50%);z-index:100003;background:#1e3a2f;' +
      'color:#fff;padding:11px 18px;border-radius:10px;' +
      'font:600 14px/1.4 system-ui,sans-serif;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.35)';
    setTimeout(function () { var o=document.getElementById('lenaToast'); if(o)o.remove(); document.body.appendChild(toast); }, 1500);
    setTimeout(function () { toast.remove(); }, 5700);
    try { CFG.before && CFG.before(baseOf(filename), filename, type); } catch (e) {}
    var done = function () {
      setTimeout(function () {
        pendingName = null;
        try { CFG.after && CFG.after(); } catch (e) {}
      }, 800);
    };
    try {
      var r = CFG.run(type, filename);
      if (r && r.then) r.then(done, done); else done();
    } catch (e) {
      pendingName = null;
      alert('Export failed: ' + (e && e.message ? e.message : e));
    }
  }

  function openDialog() {
    var old = document.getElementById('lenaExportAs');
    if (old) old.remove();
    var overlay = el('div');
    overlay.id = 'lenaExportAs';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100002;' +
      'background:rgba(0,0,0,.45);display:flex;align-items:center;' +
      'justify-content:center;padding:16px;box-sizing:border-box';
    var box = el('div');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Export As');
    box.style.cssText = 'background:Canvas;color:CanvasText;max-width:520px;' +
      'width:100%;border-radius:12px;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.4);' +
      'font:14px/1.5 system-ui,sans-serif;max-height:92vh;overflow:auto';
    box.appendChild(el('h2', null, 'Export As'));
    box.querySelector('h2').style.margin = '0 0 8px';

    var note = el('p', null,
      'Save keeps the native OpenDocument format (.' + CFG.native +
      ') — that is the copy that keeps everything, so yes, .' + CFG.native +
      ' is needed as the native format. Export makes an interchange copy ' +
      'in another format; some formatting may not survive the trip.');
    note.style.margin = '0 0 12px';
    box.appendChild(note);

    var typeLabel = el('label', null, 'Type');
    typeLabel.style.display = 'block';
    var typeSel = el('select');
    typeSel.id = 'lenaExportType';
    typeSel.style.cssText = 'display:block;width:100%;margin:4px 0 12px;padding:8px';
    CFG.types.forEach(function (t) {
      var o = el('option', null, t.label + ' (.' + t.ext + ')');
      o.value = t.ext;
      typeSel.appendChild(o);
    });
    typeSel.value = CFG.defaultType;
    typeLabel.appendChild(typeSel);
    box.appendChild(typeLabel);

    var nameLabel = el('label', null, 'Filename');
    nameLabel.style.display = 'block';
    var nameInput = el('input');
    nameInput.id = 'lenaExportName';
    nameInput.type = 'text';
    nameInput.style.cssText = 'display:block;width:100%;margin:4px 0 12px;' +
      'padding:8px;box-sizing:border-box';
    nameInput.value = baseOf(docName()) + '.' + typeSel.value;
    nameLabel.appendChild(nameInput);
    box.appendChild(nameLabel);

    typeSel.addEventListener('change', function () {
      nameInput.value = baseOf(nameInput.value || docName()) + '.' + typeSel.value;
      nameInput.focus();
      var dot = nameInput.value.lastIndexOf('.');
      if (dot > 0) nameInput.setSelectionRange(0, dot);
    });

    var details = el('details');
    var summary = el('summary', null, 'Formats: what opens and saves here');
    details.appendChild(summary);
    var matrix = el('p', null, CFG.matrix);
    matrix.style.margin = '8px 0 0';
    details.appendChild(matrix);
    box.appendChild(details);

    var actions = el('div');
    actions.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:16px';
    var cancel = el('button', null, 'Cancel');
    cancel.type = 'button';
    var go = el('button', null, 'Export');
    go.type = 'button';
    go.style.cssText = 'font-weight:700';
    actions.appendChild(cancel);
    actions.appendChild(go);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    function close() { overlay.remove(); }
    cancel.addEventListener('click', close);
    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) close();
    });
    overlay.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') close();
      if (ev.key === 'Enter' && ev.target === nameInput) go.click();
    });
    go.addEventListener('click', function () {
      var ext = typeSel.value;
      var filename = nameInput.value.trim();
      if (!filename) { nameInput.focus(); return; }
      filename = baseOf(filename) + '.' + ext;
      close();
      runExport(ext, filename);
    });
    nameInput.focus();
    var dot = nameInput.value.lastIndexOf('.');
    if (dot > 0) nameInput.setSelectionRange(0, dot);
  }
  window.lenaExportAs = openDialog;

  /* Save As: same dialog shape, native format only, chosen filename.
     Consistent across editors (Jeff, 1 Jan 2027). */
  function openSaveAs() {
    var old = document.getElementById('lenaExportAs');
    if (old) old.remove();
    var overlay = el('div');
    overlay.id = 'lenaExportAs';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100002;' +
      'background:rgba(0,0,0,.45);display:flex;align-items:center;' +
      'justify-content:center;padding:16px;box-sizing:border-box';
    var box = el('div');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Save As');
    box.style.cssText = 'background:Canvas;color:CanvasText;max-width:520px;' +
      'width:100%;border-radius:12px;padding:20px;box-shadow:0 12px 40px rgba(0,0,0,.4);' +
      'font:14px/1.5 system-ui,sans-serif';
    var h = el('h2', null, 'Save As'); h.style.margin = '0 0 8px';
    box.appendChild(h);
    var note = el('p', null, 'Native OpenDocument format (.' + CFG.native +
      ') — the copy that keeps everything.');
    note.style.margin = '0 0 12px';
    box.appendChild(note);
    var nameLabel = el('label', null, 'Filename');
    nameLabel.style.display = 'block';
    var nameInput = el('input');
    nameInput.id = 'lenaSaveAsName';
    nameInput.type = 'text';
    nameInput.style.cssText = 'display:block;width:100%;margin:4px 0 12px;' +
      'padding:8px;box-sizing:border-box';
    nameInput.value = baseOf(docName()) + '.' + CFG.native;
    nameLabel.appendChild(nameInput);
    box.appendChild(nameLabel);
    var actions = el('div');
    actions.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:16px';
    var cancel = el('button', null, 'Cancel'); cancel.type = 'button';
    var go = el('button', null, 'Save'); go.type = 'button';
    go.style.cssText = 'font-weight:700';
    actions.appendChild(cancel); actions.appendChild(go);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    function close() { overlay.remove(); }
    cancel.addEventListener('click', close);
    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) close();
    });
    overlay.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') close();
      if (ev.key === 'Enter' && ev.target === nameInput) go.click();
    });
    go.addEventListener('click', function () {
      var filename = nameInput.value.trim();
      if (!filename) { nameInput.focus(); return; }
      filename = baseOf(filename) + '.' + CFG.native;
      close();
      runExport(CFG.native, filename);
    });
    nameInput.focus();
    var dot = nameInput.value.lastIndexOf('.');
    if (dot > 0) nameInput.setSelectionRange(0, dot);
  }
  window.lenaSaveAs = openSaveAs;

  document.addEventListener('keydown', function (ev) {
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
    var k = (ev.key || '').toLowerCase();
    if (k === 's' && ev.shiftKey) { ev.preventDefault(); openSaveAs(); }
    else if (k === 'e' && ev.shiftKey) { ev.preventDefault(); openDialog(); }
  });

  function install() {
    var style = el('style');
    style.textContent = '@media (max-width:560px){html,body{overflow-x:hidden;max-width:100vw}' +
      '.toolbar,#toolbar,.file-actions{flex-wrap:wrap;max-width:100vw}}';
    document.head.appendChild(style);
    /* Hide the old scattered export controls; Export As replaces them.
       The underlying export functions stay and are called by the dialog. */
    (CFG.hide || []).forEach(function (sel) {
      document.querySelectorAll(sel).forEach(function (n) {
        n.style.display = 'none';
        n.setAttribute('aria-hidden', 'true');
        n.tabIndex = -1;
      });
    });
    /* Consistent labels across editors: Open…, Save, Print. */
    document.querySelectorAll('button').forEach(function (n) {
      if (n.closest && n.closest('.modal')) return;
      var label = n.textContent.trim();
      if (label === 'Load' || label === '📂 Load') n.textContent = 'Open…';
      else if (/^Save \.(odp|odg|odb)$/.test(label)) n.textContent = 'Save';
      else if (label === '💾 Save') n.textContent = 'Save';
      else if (label === 'Print/PDF' || label === '🖨 Print') n.textContent = 'Print';
      else if (/^⬆\s*(CSV|ODS|XLSX)$/.test(label)) n.textContent = 'Import ' + label.replace(/^⬆\s*/, '') + '…';
      else if (/^⬇\s*(CSV|ODS|XLSX)$/.test(label)) { n.style.display = 'none'; n.setAttribute('aria-hidden','true'); n.tabIndex = -1; }
      else if (label === 'Open .odb') n.textContent = 'Open…';
    });
    var saveAsBtn = el('button', null, 'Save As…');
    saveAsBtn.type = 'button';
    saveAsBtn.id = 'lenaSaveAsBtn';
    saveAsBtn.title = 'Save As: choose filename, native .' + CFG.native +
      ' (Ctrl/Cmd+Shift+S)';
    saveAsBtn.addEventListener('click', openSaveAs);
    var btn = el('button', null, 'Export As…');
    btn.type = 'button';
    btn.id = 'lenaExportAsBtn';
    btn.title = 'Export As: choose type and filename (native format is .' +
      CFG.native + ') (Ctrl/Cmd+Shift+E)';
    btn.addEventListener('click', openDialog);
    /* Into the File menu panel when the menu grouping has run. */
    var panels = document.querySelectorAll('.lo-menu');
    for (var i = 0; i < panels.length; i++) {
      var head = panels[i].querySelector('button');
      var panel = panels[i].querySelector('.lo-panel');
      if (head && panel && /^File\b/.test(head.textContent.trim())) {
        document.querySelectorAll('button').forEach(function (n) {
          if (n.closest && (n.closest('.modal') || n.closest('.lo-panel'))) return;
          if (/^(New|Open…|Save|Print)$/.test(n.textContent.trim())) {
            n.style.textAlign = 'left'; n.style.width = '100%';
            panel.insertBefore(n, panel.firstChild);
          }
        });
        panel.appendChild(saveAsBtn);
        panel.appendChild(btn);
        return;
      }
    }
    /* No File menu yet: build one and move the file actions into it,
       so every editor has the same File menu layout. */
    var bar = document.querySelector('.file-actions,.toolbar,#toolbar,header,body');
    if (!bar) return;
    var wrap = el('span', 'lo-menu');
    wrap.style.cssText = 'position:relative;display:inline-block';
    var head2 = el('button', null, 'File ▾');
    head2.type = 'button';
    head2.setAttribute('aria-haspopup', 'true');
    head2.setAttribute('aria-expanded', 'false');
    var panel2 = el('span', 'lo-panel');
    panel2.style.cssText = 'display:none;position:absolute;top:100%;left:0;' +
      'z-index:9999;background:Canvas;color:CanvasText;border:1px solid #888;' +
      'border-radius:8px;padding:6px;box-shadow:0 8px 24px rgba(0,0,0,.35);' +
      'min-width:180px;flex-direction:column;gap:4px';
    head2.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = panel2.style.display === 'flex';
      panel2.style.display = open ? 'none' : 'flex';
      head2.setAttribute('aria-expanded', open ? 'false' : 'true');
    });
    document.addEventListener('click', function () {
      panel2.style.display = 'none';
      head2.setAttribute('aria-expanded', 'false');
    });
    wrap.appendChild(head2); wrap.appendChild(panel2);
    bar.insertBefore(wrap, bar.firstChild);
    var fileLabels = /^(New|Open…|Save|Print|Page setup|CSV import|Import ODF)/;
    Array.prototype.slice.call(bar.querySelectorAll('button')).forEach(function (n) {
      if (n === head2 || n.closest('.lo-panel')) return;
      if (fileLabels.test(n.textContent.trim())) {
        n.style.textAlign = 'left'; n.style.width = '100%';
        panel2.appendChild(n);
      }
    });
    saveAsBtn.style.textAlign = 'left'; saveAsBtn.style.width = '100%';
    btn.style.textAlign = 'left'; btn.style.width = '100%';
    panel2.appendChild(saveAsBtn);
    panel2.appendChild(btn);
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install);
  } else install();
})();
