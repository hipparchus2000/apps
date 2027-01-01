/* LenaWord PDF import (Jeff, 1 Jan 2027): own text extraction, no library.
   Reads content streams (FlateDecode via DecompressionStream), Tj/TJ/'/"
   text operators, literal and hex strings, ToUnicode CMaps where present.
   Honest limits: scanned/image PDFs have no text layer and import empty
   (no OCR); layout, columns, fonts and images are not reconstructed;
   encrypted PDFs are refused. Imported text lands as plain paragraphs
   to edit, not as a facsimile. */
(function () {
  'use strict';
  if (window.__lenaPdfImport) return;
  window.__lenaPdfImport = true;

  function latin1(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 8192) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return s;
  }
  function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      return Promise.reject(new Error('This browser cannot inflate PDF streams'));
    }
    var ds = new DecompressionStream('deflate');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (buf) {
      return new Uint8Array(buf);
    });
  }
  function parseCMap(text, map) {
    var re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g, m;
    var inChar = false;
    text.split('\n').forEach(function (line) {
      if (/beginbfchar/.test(line)) inChar = true;
      if (/endbfchar/.test(line)) inChar = false;
      if (!inChar) return;
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        var code = parseInt(m[1], 16);
        var uni = '';
        for (var i = 0; i + 4 <= m[2].length; i += 4) {
          uni += String.fromCharCode(parseInt(m[2].substr(i, 4), 16));
        }
        if (uni) map[code] = uni;
      }
    });
    var range = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    var inRange = false;
    text.split('\n').forEach(function (line) {
      if (/beginbfrange/.test(line)) inRange = true;
      if (/endbfrange/.test(line)) inRange = false;
      if (!inRange) return;
      range.lastIndex = 0;
      while ((m = range.exec(line))) {
        var a = parseInt(m[1], 16), b = parseInt(m[2], 16);
        var u = parseInt(m[3], 16);
        if (b - a > 4096) continue;
        for (var c = a; c <= b; c++) map[c] = String.fromCharCode(u + (c - a));
      }
    });
  }
  function decodeLiteral(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch !== '\\') { out += ch; continue; }
      var n = s[++i];
      if (n === 'n') out += '\n';
      else if (n === 'r') out += '\r';
      else if (n === 't') out += '\t';
      else if (n === '(' || n === ')' || n === '\\') out += n;
      else if (n >= '0' && n <= '7') {
        var oct = n;
        while (oct.length < 3 && s[i + 1] >= '0' && s[i + 1] <= '7') oct += s[++i];
        out += String.fromCharCode(parseInt(oct, 8));
      } else if (n !== '\n' && n !== '\r') out += n;
    }
    return out;
  }
  function decodeHex(hex, cmap) {
    hex = hex.replace(/\s+/g, '');
    if (hex.length % 2) hex += '0';
    var out = '';
    /* Two-byte codes when a ToUnicode map is in play and codes hit it. */
    var twoByte = false;
    if (cmap && hex.length >= 4) {
      for (var j = 0; j + 4 <= hex.length; j += 4) {
        if (cmap[parseInt(hex.substr(j, 4), 16)] !== undefined) { twoByte = true; break; }
      }
    }
    if (twoByte) {
      for (var k = 0; k + 4 <= hex.length; k += 4) {
        var code = parseInt(hex.substr(k, 4), 16);
        out += cmap[code] !== undefined ? cmap[code]
          : (code > 31 && code < 127 ? String.fromCharCode(code) : '');
      }
    } else {
      for (var i = 0; i + 2 <= hex.length; i += 2) {
        var c = parseInt(hex.substr(i, 2), 16);
        out += (cmap && cmap[c] !== undefined) ? cmap[c]
          : String.fromCharCode(c);
      }
    }
    return out;
  }
  function textFromContent(content, cmap) {
    var out = '';
    var token = /\((?:\\.|[^()\\]|\((?:\\.|[^()\\])*\))*\)|<([0-9A-Fa-f\s]+)>|\[((?:[^\[\]]|\((?:\\.|[^()\\])*\))*)\]\s*TJ|(-?[\d.]+)\s+(-?[\d.]+)\s+T[dD]|(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+Tm|T\*|'(?=\s|$)|"(?=\s|$)/g;
    var m, pending = '', lastX = null, lastY = null;
    function flushPending() { if (pending) { out += pending; pending = ''; } }
    while ((m = token.exec(content))) {
      var tok = m[0];
      if (tok[0] === '(') {
        pending = decodeLiteral(tok.slice(1, -1));
      } else if (tok[0] === '<' && m[1] !== undefined) {
        pending = decodeHex(m[1], cmap);
      } else if (tok[0] === '[') {
        var inner = m[2], part = '', im;
        var innerRe = /\((?:\\.|[^()\\]|\((?:\\.|[^()\\])*\))*\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)/g;
        while ((im = innerRe.exec(inner))) {
          if (im[0][0] === '(') part += decodeLiteral(im[0].slice(1, -1));
          else if (im[0][0] === '<') part += decodeHex(im[1], cmap);
          else if (parseFloat(im[0]) < -180) part += ' ';
        }
        out += part;
        pending = '';
      } else if (/Tm$/.test(tok)) {
        flushPending();
        var x = parseFloat(m[9]), y = parseFloat(m[10]);
        if (lastY !== null && Math.abs(y - lastY) > 2) out += '\n';
        else if (lastX !== null && x > lastX && out &&
                 !/[ \n]$/.test(out)) out += ' ';
        lastX = x; lastY = y;
      } else if (/T[dD]$/.test(tok)) {
        flushPending();
        if (Math.abs(parseFloat(m[4] || '0')) > 1) out += '\n';
      } else if (tok === 'T*' || tok === "'" || tok === '"') {
        flushPending();
        out += '\n';
      }
      /* Tj follows a string token: flush when operator seen */
      var rest = content.slice(token.lastIndex, token.lastIndex + 4);
      if (/^\s*Tj/.test(rest)) { flushPending(); }
    }
    flushPending();
    return out;
  }
  function extractPdfText(arrayBuffer) {
    var bytes = new Uint8Array(arrayBuffer);
    var raw = latin1(bytes);
    if (raw.indexOf('%PDF-') !== 0) {
      return Promise.reject(new Error('Not a PDF file'));
    }
    if (/\/Encrypt\b/.test(raw)) {
      return Promise.reject(new Error('Encrypted PDF: import refused'));
    }
    var cmap = {};
    var jobs = [];
    var re = /stream\r?\n/g, m;
    while ((m = re.exec(raw))) {
      var start = m.index + m[0].length;
      var end = raw.indexOf('endstream', start);
      if (end < 0) break;
      var dictStart = Math.max(0, m.index - 1024);
      var dict = raw.slice(dictStart, m.index);
      var data = bytes.subarray(start, end);
      /* Trim trailing EOL before endstream */
      while (data.length && (data[data.length - 1] === 10 || data[data.length - 1] === 13)) {
        data = data.subarray(0, data.length - 1);
      }
      (function (dict, data) {
        var p;
        if (/FlateDecode/.test(dict)) {
          p = inflate(data).catch(function () { return new Uint8Array(0); });
        } else if (/\/Filter/.test(dict)) {
          p = Promise.resolve(new Uint8Array(0)); /* unsupported filter */
        } else {
          p = Promise.resolve(data);
        }
        jobs.push(p.then(function (decoded) {
          var text = latin1(decoded);
          if (/beginbfchar|beginbfrange/.test(text)) parseCMap(text, cmap);
          return text;
        }));
      })(dict, data);
      re.lastIndex = end + 9;
    }
    return Promise.all(jobs).then(function (streams) {
      var pages = [];
      streams.forEach(function (s) {
        if (/\b(Tj|TJ)\b/.test(s)) {
          var t = textFromContent(s, cmap)
            .replace(/[ \t]+/g, ' ')
            .replace(/ *\n */g, '\n')
            .replace(/\n{3,}/g, '\n\n').trim();
          if (t) pages.push(t);
        }
      });
      return pages.join('\n\n');
    });
  }
  window.lenaPdfExtractText = extractPdfText;

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  document.addEventListener('change', function (ev) {
    var input = ev.target;
    if (!input || input.id !== 'fileInput' || !input.files || !input.files[0]) return;
    var file = input.files[0];
    if (!/\.pdf$/i.test(file.name)) return;
    ev.stopPropagation();
    ev.preventDefault();
    input.value = '';
    var editor = document.getElementById('editor');
    var status = document.getElementById('statusText');
    function setStatus(msg) { if (status) status.textContent = msg; }
    if (editor && editor.textContent.trim() &&
        !window.confirm('Importing "' + file.name + '" will replace the ' +
          'current document. Continue?')) {
      setStatus('PDF import cancelled');
      return;
    }
    file.arrayBuffer().then(extractPdfText).then(function (text) {
      if (!text.trim()) {
        setStatus('PDF imported: no text layer found (scanned PDFs need OCR, not included)');
        alert('No text layer found in this PDF. Scanned PDFs need OCR, ' +
          'which LenaWord does not include. Nothing was imported.');
        return;
      }
      var html = text.split(/\n{2,}/).map(function (para) {
        return '<p>' + escapeHtml(para).replace(/\n/g, '<br>') + '</p>';
      }).join('');
      if (editor) {
        editor.innerHTML = html;
        editor.dispatchEvent(new Event('input', { bubbles: true }));
      }
      try { currentFileName = file.name.replace(/\.pdf$/i, '.odt'); } catch (e) {}
      setStatus('PDF imported as text: ' + file.name +
        ' (layout not reconstructed; Save writes native .odt)');
    }).catch(function (err) {
      setStatus('PDF import failed: ' + err.message);
      alert('PDF import failed: ' + err.message);
    });
  }, true);
})();
