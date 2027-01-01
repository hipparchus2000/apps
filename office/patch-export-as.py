#!/usr/bin/env python3
"""Inject Export As dialog (+ LenaWord PDF import) into LenaOffice editors.

Jeff, 1 Jan 2027: Export moves to the File menu; user chooses type and
filename, default document name with extension changed. Save stays native
OpenDocument. Applies to office/, apps/, LenaOffice/, mobile copies and
templates (so a rebuild keeps it). Idempotent: re-running replaces the
injected block. Also bumps version stamps to v1.05.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODULE = open(os.path.join(ROOT, 'office/export-as.js')).read()
PDF_MODULE = open(os.path.join(ROOT, 'office/pdf-import.js')).read()
FORMATS_MODULE = open(os.path.join(ROOT, 'office/formats-extra.js')).read()

MATRIX_WORD = ("Open: .odt (native), Word .docx, RTF, PDF (text import; scanned "
  "PDFs need OCR, not included), .txt, Markdown, HTML, .jdoc, BibTeX .bib. "
  "Save: .odt native. Export: .docx, RTF, PDF, HTML, Markdown, text, BibTeX. "
  "Word .docx import/export is best-effort: everyday formatting travels, "
  "complex Word features may not.")
MATRIX_SHEET = ("Open: .ods (native), Excel .xlsx, CSV, TSV, .jsheet. Save: .ods "
  "native. Export: .xlsx, CSV, TSV (values). Excel import/export is best-effort.")
MATRIX_SLIDES = ("Open: .odp (native), PowerPoint .pptx, Markdown outline, PDF text, "
  ".jslides. Save: .odp native, presenter notes included. Export: .pptx, PDF, HTML, "
  "Markdown outline, PNG image per slide. PowerPoint import/export is best-effort.")
MATRIX_DRAW = ("Open: .odg (native), SVG, .jdraw. Save: .odg native. "
  "Export: SVG.")
MATRIX_BASE = ("Open: .odb (native, HSQLDB), CSV import, .jbase. Save: .odb "
  "native. Export: current table as CSV or JSON.")
MATRIX_MATH = ("Open: .odf (native formula), MathML .mml, .jmath, TeX/text. "
  "Save: .odf native. Export: MathML, .jmath.")

# config JS per editor: docName/run/before/after are function expressions
EDITORS = {
    'calc': dict(
        native='txt', default='txt',
        matrix='Calculator: no document. Save As / Export As writes the '
               'current display and result as text. Nothing to open.',
        types=[('txt', 'Plain text'), ('csv', 'CSV')],
        hide=[],
        docname="function(){return 'calculation.txt';}",
        run="function(type,filename){var d=document.getElementById('display');"
            "var s=document.getElementById('secondary-display');"
            "var text=((s?s.textContent.trim()+'\\n':'')+(d?d.textContent.trim():''));"
            "if(type==='csv')text='expression,result\\n'+JSON.stringify(s?s.textContent.trim():'')+','+JSON.stringify(d?d.textContent.trim():'');"
            "var blob=new Blob([text+'\\n'],{type:'text/plain'});"
            "var a=document.createElement('a');a.href=URL.createObjectURL(blob);"
            "a.download=filename;document.body.appendChild(a);a.click();a.remove();}",
        before="function(){}", after="function(){}",
        fallback='calculation.txt'),
    'LenaWord': dict(
        native='odt', default='pdf', matrix=MATRIX_WORD,
        types=[('pdf', 'PDF'), ('docx', 'Word'), ('rtf', 'Rich Text'), ('odt', 'OpenDocument'),
               ('html', 'HTML'), ('md', 'Markdown'), ('txt', 'Plain text'),
               ('bib', 'Bibliography BibTeX')],
        hide=['#exportSelect'],
        docname="function(){return (typeof currentFileName!=='undefined'&&currentFileName)||'untitled.odt';}",
        run="function(type,filename){if(type==='rtf')window.lenaRtfExport(filename);else exportDocument(type);}",
        before="function(base,filename){window.__lenaPrevName=(typeof currentFileName!=='undefined')?currentFileName:null;try{currentFileName=filename;}catch(e){}}",
        after="function(){try{if(window.__lenaPrevName)currentFileName=window.__lenaPrevName;}catch(e){}}",
        fallback='untitled.odt', pdf_import=True),
    'sheet': dict(
        native='ods', default='xlsx', matrix=MATRIX_SHEET,
        types=[('xlsx', 'Excel'), ('csv', 'CSV values'), ('tsv', 'TSV values'), ('ods', 'OpenDocument')],
        hide=[],
        docname="function(){return (typeof currentFileName!=='undefined'&&currentFileName)||'spreadsheet.ods';}",
        run="function(type,filename){if(type==='csv')exportCSV();else if(type==='tsv')window.lenaTsvExport(filename);else if(type==='xlsx')exportXLSX();else exportODS();}",
        before="function(base){window.__lenaPrevName=(typeof currentFileName!=='undefined')?currentFileName:null;try{currentFileName=base+'.jsheet';}catch(e){}}",
        after="function(){try{if(window.__lenaPrevName)currentFileName=window.__lenaPrevName;}catch(e){}}",
        fallback='spreadsheet.ods'),
    'slides': dict(
        native='odp', default='pptx', matrix=MATRIX_SLIDES,
        types=[('pptx', 'PowerPoint'), ('pdf', 'PDF'), ('html', 'HTML'), ('md', 'Markdown outline'), ('png', 'PNG image per slide'), ('odp', 'OpenDocument')],
        hide=['#btnExportPptx'],
        docname="function(){return ((typeof deck!=='undefined'&&deck.title)||'slides')+'.odp';}",
        run="function(type,filename){if(type==='pptx'||type==='odp'){var id=type==='pptx'?'btnExportPptx':'btnSave';var b=document.getElementById(id);if(b)b.click();}else window.lenaSlidesExport(type,filename);}",
        before="function(){}",
        after="function(){}",
        fallback='slides.odp'),
    'draw': dict(
        native='odg', default='svg', matrix=MATRIX_DRAW,
        types=[('svg', 'SVG image'), ('odg', 'OpenDocument')],
        hide=['#btnExportSvg'],
        docname="function(){return ((typeof state!=='undefined'&&state.fileName)||'drawing')+'.odg';}",
        run="function(type){var id=type==='svg'?'btnExportSvg':'btnSave';var b=document.getElementById(id);if(b)b.click();}",
        before="function(base){try{window.__lenaPrevName=state.fileName;state.fileName=base;}catch(e){}}",
        after="function(){try{if(window.__lenaPrevName)state.fileName=window.__lenaPrevName;}catch(e){}}",
        fallback='drawing.odg'),
    'base': dict(
        native='odb', default='csv', matrix=MATRIX_BASE,
        types=[('csv', 'CSV table'), ('json', 'JSON table'), ('odb', 'OpenDocument')],
        hide=['#btn-export-csv', '#btn-export-json'],
        docname="function(){return ((typeof db!=='undefined'&&db.name)||'database')+'.odb';}",
        run="function(type){var id=type==='csv'?'btn-export-csv':type==='json'?'btn-export-json':'btn-save';var b=document.getElementById(id);if(b)b.click();}",
        before="function(){}",
        after="function(){}",
        fallback='database.odb'),
    'math': dict(
        native='odf', default='mml', matrix=MATRIX_MATH,
        types=[('mml', 'MathML'), ('jmath', 'LenaMath'), ('odf', 'OpenDocument formula')],
        hide=[],
        docname="function(){return (typeof currentFileName!=='undefined'&&currentFileName)||'formula.odf';}",
        run="function(type){if(type==='mml')downloadMML();else if(type==='jmath')saveJMath();else exportODF();}",
        before="function(base,filename){window.__lenaPrevName=(typeof currentFileName!=='undefined')?currentFileName:null;try{currentFileName=filename;}catch(e){}}",
        after="function(){try{if(window.__lenaPrevName)currentFileName=window.__lenaPrevName;}catch(e){}}",
        fallback='formula.odf'),
}

# sheet/math old export buttons have no ids; hide by label in module config
EDITORS['sheet']['hide_labels'] = ['⬇ CSV', '⬇ ODS', '⬇ XLSX']
EDITORS['math']['hide_labels'] = ['Export .jmath']

COPIES = {
    'LenaWord': ['office/LenaWord.html', 'apps/LenaWord.html',
                        'LenaOffice/LenaWord.html',
                        'mobile-apps/lena-office/www/content/LenaWord.html',
                        'office/templates/LenaWord.template.html'],
    'sheet': ['office/sheet.html', 'apps/sheet.html', 'LenaOffice/LenaSheet.html',
              'mobile-apps/lena-office/www/content/sheet.html',
              'office/templates/sheet.template.html'],
    'slides': ['office/slides.html', 'apps/slides.html', 'LenaOffice/LenaSlides.html',
               'mobile-apps/lena-office/www/content/slides.html',
               'office/templates/slides.template.html'],
    'draw': ['office/draw.html', 'apps/draw.html', 'LenaOffice/LenaDraw.html',
             'mobile-apps/lena-office/www/content/draw.html',
             'office/templates/draw.template.html'],
    'base': ['office/base.html', 'apps/base.html', 'LenaOffice/LenaBase.html',
             'mobile-apps/lena-office/www/content/base.html',
             'office/templates/base.template.html'],
    'math': ['office/math.html', 'apps/math.html', 'LenaOffice/LenaMath.html',
             'mobile-apps/lena-office/www/content/math.html',
             'office/templates/math.template.html'],
    'calc': ['office/calc.html', 'apps/calc.html', 'LenaOffice/LenaCalc.html',
             'mobile-apps/lena-office/www/content/calc.html',
             'office/templates/calc.template.html'],
}

MARK_START = '<!-- lena-export-as v1.05 -->'
MARK_END = '<!-- /lena-export-as -->'


def config_js(cfg):
    types = ','.join('{ext:%s,label:%s}' % (json.dumps(e), json.dumps(l))
                     for e, l in cfg['types'])
    hide = list(cfg.get('hide', []))
    return ('{native:%s,defaultType:%s,matrix:%s,fallback:%s,types:[%s],'
            'hide:%s,hideLabels:%s,docName:%s,run:%s,before:%s,after:%s}') % (
        json.dumps(cfg['native']), json.dumps(cfg['default']),
        json.dumps(cfg['matrix']), json.dumps(cfg['fallback']), types,
        json.dumps(hide), json.dumps(cfg.get('hide_labels', [])),
        cfg['docname'], cfg['run'], cfg['before'], cfg['after'])


def block_for(editor):
    cfg = EDITORS[editor]
    js = MODULE.replace('__LENA_EXPORT_CONFIG__', config_js(cfg))
    # hide-by-label support
    js = js.replace(
        "    var btn = el('button', null, 'Export As…');",
        "    (CFG.hideLabels || []).forEach(function (label) {\n"
        "      document.querySelectorAll('button').forEach(function (n) {\n"
        "        if (n.textContent.trim() === label) { n.style.display = 'none';\n"
        "          n.setAttribute('aria-hidden', 'true'); n.tabIndex = -1; }\n"
        "      });\n"
        "    });\n"
        "    var btn = el('button', null, 'Export As…');")
    parts = [MARK_START, '<script>', js, '</script>']
    mode = {'LenaWord': 'word', 'sheet': 'sheet', 'slides': 'slides'}.get(editor)
    if mode:
        parts += ['<script>',
                  FORMATS_MODULE.replace('__LENA_FORMATS_MODE__', mode),
                  '</script>']
    if cfg.get('pdf_import') or editor == 'slides':
        parts += ['<script>', PDF_MODULE, '</script>']
    parts.append(MARK_END)
    return '\n'.join(parts)


def patch_file(path, editor):
    full = os.path.join(ROOT, path)
    if not os.path.exists(full):
        print('skip missing', path)
        return
    text = open(full, encoding='utf-8', errors='ignore').read()
    orig = text
    # version bump v1.04 -> v1.05 (stamps + report-bug subject)
    text = text.replace('app-version v1.04', 'app-version v1.05')
    text = text.replace('data-app-version="1.04"', 'data-app-version="1.05"')
    text = text.replace('aria-label="Version 1.04"', 'aria-label="Version 1.05"')
    text = re.sub(r'(>v)1\.04(<)', r'\g<1>1.05\g<2>', text)
    text = text.replace('v1.04&body', 'v1.05&body').replace('Version%3A%201.04', 'Version%3A%201.05')
    text = text.replace("v='1.04'", "v='1.05'")
    TITLES = {'richtext-editor':'LenaWord','LenaWord':'LenaWord','sheet':'LenaSheet',
              'slides':'LenaSlides','draw':'LenaDraw','base':'LenaBase',
              'math':'LenaMath','calc':'LenaCalc'}
    if editor in TITLES:
        text = re.sub(r'<title>[^<]*</title>', '<title>' + TITLES[editor] + '</title>', text, count=1)
    if editor in EDITORS:
        # remove previous injected block
        text = re.sub(re.escape(MARK_START) + r'.*?' + re.escape(MARK_END),
                      '', text, flags=re.S)
        block = block_for(editor)
        if '</body>' in text:
            idx = text.rfind('</body>')
            text = text[:idx] + block + '\n' + text[idx:]
        else:
            text += '\n' + block
        if editor == 'LenaWord':
            # PDF + Word in the Load picker, stated in the tooltip
            text = text.replace(
                'accept=".jdoc,.json,.txt,.md,.markdown,.html,.htm,.odt,.docx,.bib"',
                'accept=".jdoc,.json,.txt,.md,.markdown,.html,.htm,.odt,.docx,.rtf,.pdf,.bib"')
            text = text.replace(
                'Load / import document (.jdoc, legacy .json, TXT, Markdown, HTML, ODT;',
                'Load / import document (.odt native, Word .docx, PDF text, .jdoc, TXT, Markdown, HTML;')
    if text != orig:
        open(full, 'w', encoding='utf-8').write(text)
        print('patched', path)
    else:
        print('unchanged', path)


def main():
    for editor, paths in COPIES.items():
        for p in paths:
            patch_file(p, editor)


if __name__ == '__main__':
    main()
