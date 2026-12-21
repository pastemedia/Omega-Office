"""Run with the output directory printed by npm test as the first argument."""
from pathlib import Path
from sys import argv
from zipfile import ZipFile
from xml.etree.ElementTree import fromstring
from docx import Document
from openpyxl import load_workbook
from pptx import Presentation

folder = Path(argv[1])
for f in folder.glob("*.*x"):
    with ZipFile(f) as z:
        for part in z.namelist():
            if part.endswith((".xml", ".rels")):
                fromstring(z.read(part))

slides = Presentation(folder / "Studio Portfolio.pptx")
assert len(slides.slides) == 2
assert slides.slides[0]._element.xpath('./p:transition[@advTm="15000" and @spd="slow"]/p:diamond')
doc = Document(folder / "Field Notes.docx")
assert len(doc.tables[0].rows) == 3
assert doc.sections[0].page_width.inches == 8.5
workbook = folder / "Project Budget.xlsx"
wb = load_workbook(workbook)
assert wb.active["D2"].value.startswith("=SUMIF")
assert wb.active["B2"].number_format == "#,##0.00"
assert wb["Pivot 1"]["B2"].value == 3200
assert len(wb.active._charts) == 1
assert len(wb.active._charts[0].series)==2
assert wb["Pivot 1"]["B7"].value==14400
assert load_workbook(workbook, data_only=True).active["D2"].value == 3200
print("Independent Office file checks passed")
assert doc.sections[0].header.paragraphs[0].text == "Studio journal"
assert doc.sections[0].footer.paragraphs[0].text.startswith("Confidential")
assert doc.sections[0]._sectPr.xpath("./w:cols/@w:num") == ["2"]
assert wb.active["XFD1048576"].value == 42
assert load_workbook(workbook, data_only=True).active["E2"].value == 84
assert len(wb.active.conditional_formatting) > 0
assert len(wb.active.data_validations.dataValidation) > 0
assert "Present the portfolio" in slides.slides[0].notes_slide.notes_text_frame.text
print("Layout, notes, worksheet rules and final row passed")
with ZipFile(folder / "Field Notes.docx") as z:
    assert b'Research notes' in z.read("word/footnotes.xml")
    assert b'TOC ' in z.read("word/document.xml")
with ZipFile(folder / "Studio Portfolio.pptx") as z:
    assert any(name.endswith(".mp4") for name in z.namelist())
    assert b'Studio 2026' in z.read("ppt/slides/slide1.xml")
print("Contents, footnotes, video and master footer passed")
