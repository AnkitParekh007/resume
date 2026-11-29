#!/usr/bin/env python3
"""Check both canonical artifacts against the same approved generator content."""
import re
import runpy
import sys
import tempfile
import shutil
import zipfile
from pathlib import Path
from xml.etree import ElementTree
from docx import Document
from pypdf import PdfReader

SOURCE = runpy.run_path(str(Path(__file__).with_name('build-fde-resumes.py')))
def norm(value):
    # Layout whitespace and the PDF's display-only bullet marks differ between formats.
    return re.sub(r'\s+', '', value.replace('•', ''))

def expected():
    values = [SOURCE['NAME'], SOURCE['HEADLINE'], *SOURCE['CONTACT']]
    for heading, rows in SOURCE['SECTIONS']:
        values.append(heading)
        values.extend(text for _, text in rows)
    return norm(' '.join(values))

def verify(root):
    pdf = root / 'AnkitParekh_Resume.pdf'
    word = root / 'AnkitParekh_Resume.docx'
    assert pdf.stat().st_size > 1000 and word.stat().st_size > 1000, 'Resume too small'
    with pdf.open('rb') as stream:
        assert stream.read(5) == b'%PDF-', 'Invalid PDF signature'
    reader = PdfReader(pdf, strict=True)
    assert len(reader.pages) == 2, 'Expected two-page PDF'
    pdf_text = ' '.join(page.extract_text() or '' for page in reader.pages)
    with zipfile.ZipFile(word) as archive:
        assert archive.testzip() is None, 'Corrupt DOCX ZIP'
        ElementTree.fromstring(archive.read('word/document.xml'))
    word_text = ' '.join(p.text for p in Document(word).paragraphs)
    for label, text in [('PDF',pdf_text),('DOCX',word_text)]:
        assert norm(text) == expected(), label + ' content differs from approved generator'
        assert 'since2012' in norm(text) and 'Sep2022-Oct2026' in norm(text), label + ' timeline mismatch'
        for stale in ('Zooty','Earlier Professional Experience','15+ years'):
            assert stale not in text, label + ' stale content'
    print('PASS canonical PDF/DOCX signatures, parsed structure, chronology anchors and content parity')

def negative_fixtures(root):
    with tempfile.TemporaryDirectory() as directory:
        temp = Path(directory)
        for name in ['AnkitParekh_Resume.pdf','AnkitParekh_Resume.docx']:
            shutil.copyfile(root/name,temp/name)
        for name in ['AnkitParekh_Resume.pdf','AnkitParekh_Resume.docx']:
            target=temp/name
            target.write_bytes(b'corrupt' * 300)
            try:
                verify(temp)
            except Exception:
                pass
            else:
                raise AssertionError('Corrupt artifact accepted: '+name)
            shutil.copyfile(root/name,target)
        document=Document(temp/'AnkitParekh_Resume.docx')
        document.add_paragraph('Unexpected placeholder content')
        document.save(temp/'AnkitParekh_Resume.docx')
        try:
            verify(temp)
        except AssertionError:
            pass
        else:
            raise AssertionError('Incorrect DOCX content accepted')
    print('PASS corrupt and content-mismatch resume negative fixtures')

if __name__ == '__main__':
    root = Path(sys.argv[1] if len(sys.argv)>1 else '.')
    verify(root)
    negative_fixtures(root)
