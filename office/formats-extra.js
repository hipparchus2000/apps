/* LenaOffice extra formats (Jeff, 1 Jan 2027). Own code, no library.
   Word: RTF import/export. Sheet: TSV import/export.
   Slides: PDF export, HTML export, Markdown outline import/export,
   per-slide PNG images, PDF text import to slides.
   Presenter notes already native in LenaSlides (notes pane, N in present). */
(function () {
  'use strict';
  var MODE = '__LENA_FORMATS_MODE__';
  if (window.__lenaFormatsExtra) return;
  window.__lenaFormatsExtra = true;
  function download(name, content, type) {
    var blob = new Blob([content], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function addFileButton(label, title, fn) {
    function install() {
      var menus = document.querySelectorAll('.lo-menu');
      for (var i = 0; i < menus.length; i++) {
        var head = menus[i].querySelector('button');
        var panel = menus[i].querySelector('.lo-panel');
        if (head && panel && /^File\b/.test(head.textContent.trim())) {
          var b = document.createElement('button');
          b.type = 'button'; b.textContent = label; b.title = title;
          b.style.textAlign = 'left'; b.style.width = '100%';
          b.addEventListener('click', fn);
          panel.appendChild(b);
          return;
        }
      }
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        setTimeout(install, 50);
      });
    } else setTimeout(install, 50);
  }
  function pickFile(accept, fn) {
    var input = document.createElement('input');
    input.type = 'file'; input.accept = accept;
    input.addEventListener('change', function () {
      if (input.files && input.files[0]) fn(input.files[0]);
    });
    input.click();
  }

  /* ---------- LenaWord RTF ---------- */
  function rtfEscape(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/\{/g, '\\{')
      .replace(/\}/g, '\\}').replace(/[^\x00-\x7F]/g, function (ch) {
        var c = ch.charCodeAt(0);
        return '\\u' + (c > 32767 ? c - 65536 : c) + '?';
      });
  }
  function htmlToRtf(html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    function inline(node, state) {
      var out = '';
      node.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { out += rtfEscape(n.textContent); return; }
        if (n.nodeType !== 1) return;
        var tag = n.tagName.toLowerCase();
        if (tag === 'br') { out += '\\line '; return; }
        var pre = '', post = '';
        if (tag === 'b' || tag === 'strong') { pre = '\\b '; post = '\\b0 '; }
        if (tag === 'i' || tag === 'em') { pre = '\\i '; post = '\\i0 '; }
        if (tag === 'u') { pre = '\\ul '; post = '\\ulnone '; }
        if (tag === 'a') {
          var href = n.getAttribute('href') || '';
          out += '{\\field{\\*\\fldinst{HYPERLINK "' + rtfEscape(href) +
            '"}}{\\fldrslt ' + inline(n, state) + '}}';
          return;
        }
        out += pre + inline(n, state) + post;
      });
      return out;
    }
    var body = '';
    doc.body.childNodes.forEach(function (n) {
      if (n.nodeType === 3) {
        if (n.textContent.trim()) body += rtfEscape(n.textContent) + '\\par\n';
        return;
      }
      if (n.nodeType !== 1) return;
      var tag = n.tagName.toLowerCase();
      var sizes = { h1: 36, h2: 30, h3: 26 };
      if (sizes[tag]) {
        body += '\\pard\\sb240\\sa120\\b\\fs' + sizes[tag] + ' ' +
          inline(n, {}) + '\\b0\\fs24\\par\n';
      } else if (tag === 'ul' || tag === 'ol') {
        var idx = 0;
        n.querySelectorAll(':scope > li').forEach(function (li) {
          idx++;
          body += '\\pard\\li360\\fi-180 ' +
            (tag === 'ol' ? idx + '. ' : '\\bullet  ') +
            inline(li, {}) + '\\par\n';
        });
      } else if (tag === 'blockquote') {
        body += '\\pard\\li720\\i ' + inline(n, {}) + '\\i0\\par\n';
      } else if (tag === 'table') {
        n.querySelectorAll('tr').forEach(function (tr) {
          var cells = [];
          tr.querySelectorAll('th,td').forEach(function (c) {
            cells.push(inline(c, {}));
          });
          body += '\\pard ' + cells.join(' \\tab ') + '\\par\n';
        });
      } else {
        body += '\\pard ' + inline(n, {}) + '\\par\n';
      }
    });
    return '{\\rtf1\\ansi\\ansicpg1252\\deff0' +
      '{\\fonttbl{\\f0 Times New Roman;}}' +
      '\\f0\\fs24\n' + body + '}\n';
  }
  function rtfToHtml(rtf) {
    /* Strip destination groups wholesale (font/colour/style tables). */
    rtf = rtf.replace(/\{\\(fonttbl|colortbl|stylesheet|info|themedata|latentstyles)(?:[^{}]|\{[^{}]*\})*\}/g, '');
    var i = 0, out = '', para = '', bold = false, italic = false;
    var skipDepth = 0, ucSkip = 1, pendingSkip = 0;
    var skipGroups = /^(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|footnote|annotation|themedata|colorschememapping|latentstyles|datastore)/;
    function flushPara() {
      var t = para.trim();
      if (t) out += '<p>' + t + '</p>';
      para = '';
    }
    function addText(s) {
      if (skipDepth) return;
      var e = esc(s);
      if (bold) e = '<b>' + e + '</b>';
      if (italic) e = '<i>' + e + '</i>';
      para += e;
    }
    while (i < rtf.length) {
      var ch = rtf[i];
      if (ch === '{') {
        var m = /^\{\\\*?\\([a-z]+)/.exec(rtf.slice(i, i + 40));
        if (m && skipGroups.test(m[1])) skipDepth++;
        else if (skipDepth) skipDepth++;
        i++;
      } else if (ch === '}') {
        if (skipDepth) skipDepth--;
        i++;
      } else if (ch === '\\') {
        var rest = rtf.slice(i);
        var cm = /^\\([a-z]+)(-?\d+)? ?/.exec(rest);
        if (cm) {
          var word = cm[1], arg = cm[2] ? parseInt(cm[2], 10) : null;
          i += cm[0].length;
          if (skipDepth) continue;
          if (word === 'par' || word === 'sect') flushPara();
          else if (word === 'line') para += '<br>';
          else if (word === 'tab') addText('\t');
          else if (word === 'b') bold = arg !== 0;
          else if (word === 'i') italic = arg !== 0;
          else if (word === 'uc') ucSkip = arg || 0;
          else if (word === 'u' && arg !== null) {
            addText(String.fromCharCode(arg < 0 ? arg + 65536 : arg));
            pendingSkip = ucSkip;
          } else if (word === 'bullet') addText('• ');
          else if (word === 'emdash') addText('—');
          else if (word === 'endash') addText('–');
          else if (word === 'lquote') addText('‘');
          else if (word === 'rquote') addText('’');
          else if (word === 'ldblquote') addText('“');
          else if (word === 'rdblquote') addText('”');
        } else if (rest[1] === "'") {
          if (!skipDepth) {
            addText(String.fromCharCode(parseInt(rest.substr(2, 2), 16)));
          }
          i += 4;
        } else {
          if (!skipDepth && '\\{} '.indexOf(rest[1]) >= 0) addText(rest[1]);
          i += 2;
        }
      } else if (ch === '\n' || ch === '\r') {
        i++;
      } else {
        if (pendingSkip > 0) { pendingSkip--; i++; continue; }
        if (!skipDepth) addText(ch);
        i++;
      }
    }
    flushPara();
    return out;
  }
  if (MODE === 'word') {
    window.lenaRtfExport = function (filename) {
      var editor = document.getElementById('editor');
      download(filename, htmlToRtf(editor ? editor.innerHTML : ''),
        'application/rtf');
    };
    window.lenaRtfToHtml = rtfToHtml;
    window.lenaHtmlToRtf = htmlToRtf;
    document.addEventListener('change', function (ev) {
      var input = ev.target;
      if (!input || input.id !== 'fileInput' || !input.files ||
          !input.files[0] || !/\.rtf$/i.test(input.files[0].name)) return;
      ev.stopPropagation(); ev.preventDefault();
      var file = input.files[0]; input.value = '';
      var editor = document.getElementById('editor');
      var status = document.getElementById('statusText');
      if (editor && editor.textContent.trim() &&
          !window.confirm('Importing "' + file.name +
            '" will replace the current document. Continue?')) return;
      file.text().then(function (text) {
        if (!/^\s*\{\\rtf/.test(text)) throw new Error('Not an RTF file');
        editor.innerHTML = rtfToHtml(text);
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        try {
          currentFileName = file.name.replace(/\.rtf$/i, '.odt');
        } catch (e) {}
        if (status) status.textContent = 'RTF imported: ' + file.name +
          ' (Save writes native .odt)';
      }).catch(function (err) {
        alert('RTF import failed: ' + err.message);
      });
    }, true);
  }

  /* ---------- LenaSheet TSV ---------- */
  if (MODE === 'sheet') {
    window.lenaTsvExport = function (filename) {
      var rows = parseCSV(toCSV());
      var tsv = rows.map(function (r) {
        return r.map(function (c) {
          return String(c == null ? '' : c).replace(/[\t\r\n]+/g, ' ');
        }).join('\t');
      }).join('\n') + '\n';
      download(filename, tsv, 'text/tab-separated-values');
    };
    addFileButton('Import TSV…', 'Import tab-separated values', function () {
      pickFile('.tsv,text/tab-separated-values', function (file) {
        file.text().then(function (text) {
          var csv = text.split(/\r?\n/).map(function (line) {
            return line.split('\t').map(function (c) {
              return '"' + c.replace(/"/g, '""') + '"';
            }).join(',');
          }).join('\n');
          importCSVText(csv);
        });
      });
    });
  }

  /* ---------- LenaSlides formats ---------- */
  if (MODE === 'slides') {
    function slideText(slide) {
      return (slide.elements || []).filter(function (e) {
        return e.type === 'text' && e.text;
      }).map(function (e) { return e.text; });
    }
    function deckTitle() {
      try { return deck.title || 'slides'; } catch (e) { return 'slides'; }
    }
    window.lenaSlidesMarkdown = function () {
      var out = '# ' + deckTitle() + '\n';
      deck.slides.forEach(function (slide, i) {
        var texts = slideText(slide);
        out += '\n## ' + (texts[0] || ('Slide ' + (i + 1))) + '\n';
        texts.slice(1).forEach(function (t) {
          t.split('\n').forEach(function (line) {
            if (line.trim()) out += '- ' + line.replace(/^•\s*/, '') + '\n';
          });
        });
        if (slide.notes && slide.notes.trim()) {
          out += '\n> Notes: ' + slide.notes.replace(/\n/g, '\n> ') + '\n';
        }
      });
      return out;
    };
    window.lenaSlidesHtml = function () {
      var sections = deck.slides.map(function (slide, i) {
        var texts = slideText(slide);
        var h = '<section><h2>' + esc(texts[0] || ('Slide ' + (i + 1))) +
          '</h2>';
        texts.slice(1).forEach(function (t) {
          h += '<ul>' + t.split('\n').filter(function (l) {
            return l.trim();
          }).map(function (l) {
            return '<li>' + esc(l.replace(/^•\s*/, '')) + '</li>';
          }).join('') + '</ul>';
        });
        if (slide.notes && slide.notes.trim()) {
          h += '<aside><h3>Presenter notes</h3><p>' +
            esc(slide.notes).replace(/\n/g, '<br>') + '</p></aside>';
        }
        return h + '</section>';
      }).join('\n');
      return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">' +
        '<title>' + esc(deckTitle()) + '</title><style>' +
        'body{font-family:system-ui,sans-serif;max-width:900px;margin:40px auto;padding:0 20px;line-height:1.6}' +
        'section{border:1px solid #bbb;border-radius:12px;padding:24px;margin:24px 0}' +
        'aside{background:#fff8e1;padding:12px;border-radius:8px}</style></head>' +
        '<body><h1>' + esc(deckTitle()) + '</h1>\n' + sections +
        '\n</body></html>\n';
    };
    /* Minimal own PDF writer: one page per slide, text + notes page text. */
    function pdfEscape(s) {
      return String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)').replace(/[^\x20-\x7E]/g, '?');
    }
    window.lenaSlidesPdf = function () {
      var pages = deck.slides.map(function (slide) {
        var lines = [];
        slideText(slide).forEach(function (t, ti) {
          t.split('\n').forEach(function (line) {
            lines.push({ text: line, size: ti === 0 ? 32 : 18 });
          });
          lines.push({ text: '', size: 12 });
        });
        if (slide.notes && slide.notes.trim()) {
          lines.push({ text: 'Presenter notes:', size: 14 });
          slide.notes.split('\n').forEach(function (line) {
            lines.push({ text: line, size: 12 });
          });
        }
        var content = '', y = 500;
        lines.forEach(function (l) {
          if (l.text) {
            content += 'BT /F1 ' + l.size + ' Tf 40 ' + y + ' Td (' +
              pdfEscape(l.text.slice(0, 110)) + ') Tj ET\n';
          }
          y -= l.size + 10;
        });
        return content;
      });
      var objects = [];
      function obj(body) { objects.push(body); return objects.length; }
      var fontId = 3;
      var pageIds = pages.map(function (_, i) { return 4 + i * 2; });
      var contentIds = pages.map(function (_, i) { return 5 + i * 2; });
      objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
      objects[1] = '<< /Type /Pages /Kids [' +
        pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') +
        '] /Count ' + pages.length + ' >>';
      objects[2] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
      pages.forEach(function (content, i) {
        objects[pageIds[i] - 1] = '<< /Type /Page /Parent 2 0 R ' +
          '/MediaBox [0 0 960 540] /Resources << /Font << /F1 ' + fontId +
          ' 0 R >> >> /Contents ' + contentIds[i] + ' 0 R >>';
        objects[contentIds[i] - 1] = '<< /Length ' + content.length +
          ' >>\nstream\n' + content + 'endstream';
      });
      var pdf = '%PDF-1.4\n', offsets = [];
      objects.forEach(function (body, i) {
        offsets[i] = pdf.length;
        pdf += (i + 1) + ' 0 obj\n' + body + '\nendobj\n';
      });
      var xref = pdf.length;
      pdf += 'xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n';
      offsets.forEach(function (off) {
        pdf += String(off).padStart(10, '0') + ' 00000 n \n';
      });
      pdf += 'trailer\n<< /Size ' + (objects.length + 1) +
        ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
      return pdf;
    };
    window.lenaSlidesExport = function (type, filename) {
      if (type === 'md') {
        download(filename, window.lenaSlidesMarkdown(), 'text/markdown');
      } else if (type === 'html') {
        download(filename, window.lenaSlidesHtml(), 'text/html');
      } else if (type === 'pdf') {
        download(filename, window.lenaSlidesPdf(), 'application/pdf');
      } else if (type === 'png') {
        /* One PNG per slide, named <base>-1.png, <base>-2.png, ... */
        var base = filename.replace(/\.png$/i, '');
        deck.slides.forEach(function (slide, i) {
          var canvas = document.createElement('canvas');
          canvas.width = 960; canvas.height = 540;
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = slide.background || '#ffffff';
          ctx.fillRect(0, 0, 960, 540);
          (slide.elements || []).forEach(function (e) {
            if (e.type === 'text' && e.text) {
              ctx.fillStyle = e.color || '#111111';
              ctx.font = (e.bold ? 'bold ' : '') + (e.fontSize || 24) +
                'px system-ui, sans-serif';
              ctx.textAlign = e.align || 'left';
              var x = e.align === 'center' ? (e.x + e.w / 2) : e.x;
              e.text.split('\n').forEach(function (line, li) {
                ctx.fillText(line, x, e.y + (e.fontSize || 24) +
                  li * ((e.fontSize || 24) * 1.25));
              });
            } else if (e.type === 'rect' || e.type === 'shape') {
              ctx.fillStyle = e.fill || e.color || '#dddddd';
              ctx.fillRect(e.x, e.y, e.w, e.h);
            }
          });
          canvas.toBlob(function (blob) {
            var a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = base + '-' + (i + 1) + '.png';
            document.body.appendChild(a); a.click(); a.remove();
          }, 'image/png');
        });
      }
    };
    function slidesFromMarkdown(text) {
      var title = 'Imported outline', slides = [], cur = null;
      text.split(/\r?\n/).forEach(function (line) {
        var h1 = /^#\s+(.*)/.exec(line);
        var h2 = /^##\s+(.*)/.exec(line);
        if (h1 && !cur && !slides.length) { title = h1[1].trim(); return; }
        if (h2) {
          cur = { title: h2[1].trim(), bullets: [], notes: '' };
          slides.push(cur); return;
        }
        if (!cur) {
          if (!line.trim()) return;
          cur = { title: line.trim(), bullets: [], notes: '' };
          slides.push(cur); return;
        }
        var note = /^>\s*(?:Notes:\s*)?(.*)/.exec(line);
        if (note) { cur.notes += (cur.notes ? '\n' : '') + note[1]; return; }
        var bullet = /^\s*[-*]\s+(.*)/.exec(line);
        if (bullet) cur.bullets.push(bullet[1]);
        else if (line.trim()) cur.bullets.push(line.trim());
      });
      return { title: title, slides: slides };
    }
    function applyImported(outline) {
      if (!outline.slides.length) throw new Error('No slides found');
      if (!window.confirm('Importing will replace the current deck. Continue?')) return;
      deck.title = outline.title;
      deck.slides = outline.slides.map(function (s, i) {
        return {
          id: 'slide-import-' + Date.now() + '-' + i, name: '',
          background: null, notes: s.notes || '', transition: null,
          elements: [
            { id: 'el-import-t-' + i, type: 'text', role: 'title',
              x: 60, y: 50, w: 840, h: 100, text: s.title,
              fontSize: 48, bold: true, italic: false,
              color: '#1a1a2e', align: 'center' },
            { id: 'el-import-b-' + i, type: 'text', role: 'body',
              x: 80, y: 170, w: 800, h: 300,
              text: s.bullets.map(function (b) { return '• ' + b; }).join('\n'),
              fontSize: 28, bold: false, italic: false,
              color: '#333333', align: 'left' }
          ]
        };
      });
      try { currentSlide = 0; } catch (e) {}
      if (typeof renderAll === 'function') renderAll();
      else if (typeof render === 'function') render();
      document.dispatchEvent(new Event('lena-slides-imported'));
    }
    window.lenaSlidesImportMarkdown = function (text) {
      applyImported(slidesFromMarkdown(text));
    };
    addFileButton('Import Markdown…', 'Import Markdown outline as slides',
      function () {
        pickFile('.md,.markdown,.txt', function (file) {
          file.text().then(function (text) {
            window.lenaSlidesImportMarkdown(text);
          }).catch(function (err) {
            alert('Markdown import failed: ' + err.message);
          });
        });
      });
    addFileButton('Import PDF text…',
      'Import PDF text as slides (scanned PDFs need OCR, not included)',
      function () {
        pickFile('.pdf', function (file) {
          file.arrayBuffer().then(function (buf) {
            if (!window.lenaPdfExtractText) {
              throw new Error('PDF extractor unavailable');
            }
            return window.lenaPdfExtractText(buf);
          }).then(function (text) {
            if (!text.trim()) {
              throw new Error('No text layer found (scanned PDF?)');
            }
            var paras = text.split(/\n{2,}/).filter(function (p) {
              return p.trim();
            });
            var md = '# ' + file.name.replace(/\.pdf$/i, '') + '\n' +
              paras.map(function (p) {
                var lines = p.split('\n');
                return '\n## ' + lines[0].trim() + '\n' +
                  lines.slice(1).map(function (l) {
                    return '- ' + l.trim();
                  }).join('\n');
              }).join('\n');
            applyImported(slidesFromMarkdown(md));
          }).catch(function (err) {
            alert('PDF import failed: ' + err.message);
          });
        });
      });
  }
})();
