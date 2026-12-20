from pathlib import Path
from datetime import datetime
import sys
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
import openpyxl as xl
from openpyxl.styles import Alignment, Border, Side
from openpyxl.comments import Comment
from zipfile import ZipFile
from xml.etree.ElementTree import fromstring
folder=Path(sys.argv[1])
if len(sys.argv)==2:
    d=Document()
    d.sections[0].right_margin=Pt(54)
    p=d.add_paragraph()
    p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    r=p.add_run("Quarterly ")
    r.font.color.rgb=RGBColor.from_string("195AAB")
    r.font.name="Georgia"
    r.font.size=Pt(18)
    r.underline=True
    p.add_run("review").bold=True
    d.add_paragraph("Items for review")
    d.add_table(rows=2,cols=2).cell(0,0).text="Values"
    d.add_page_break()
    d.add_paragraph("Appendix")
    d.save(folder/"Exchange.docx")
    wb=xl.Workbook()
    w=wb.active
    w.title="Accounts"
    w.merge_cells("A1:C1")
    w["A1"]="Invoice"
    w["A1"].alignment=Alignment(horizontal="center")
    w["A2"]=datetime(2026,2,18)
    w["A2"].number_format="yyyy-mm-dd"
    w["B2"]=True
    w["C2"]=120
    w["C2"].comment=Comment("Original comment","Finance")
    w["C2"].border=Border(bottom=Side(style="thin"))
    w["D2"]="=C2*2"
    w["E2"]="Resource"
    w["E2"].hyperlink="https://example.org/"
    w["F2"]="00123"
    w["G2"]="=literal"
    w["G2"].data_type="s"
    w.freeze_panes="A2"
    w.row_dimensions[3].height=24
    w.column_dimensions['J'].hidden=True
    w.auto_filter.ref='A2:D4'
    w.page_setup.orientation="landscape"
    wb.save(folder/"Exchange.xlsx")
else:
    d=Document(folder/"Edited.docx")
    assert d.sections[0].right_margin.pt==54 and d.sections[0].page_width.inches==11 and d.sections[0].page_height.inches==8.5
    p=d.paragraphs[0]
    assert p.alignment==WD_ALIGN_PARAGRAPH.CENTER
    r=next(r for r in p.runs if "Quarterly" in r.text)
    assert r.underline and r.font.name=="Georgia" and r.font.size.pt==18 and str(r.font.color.rgb)=="195AAB"
    assert len(d.tables[0].rows)==3
    with ZipFile(folder/"Edited.docx") as z:
        xml=z.read("word/document.xml")
        assert b'w:type="page"' in xml and b'w:hyperlink' in xml and b'w:numPr' in xml and b'updated' in xml
        assert b'https://example.org/report' in z.read('word/_rels/document.xml.rels')
    w=xl.load_workbook(folder/"Edited.xlsx").active
    assert w['A2'].value==datetime(2026,2,18) and w['B2'].value is True
    assert w['C2'].comment.text=="Original comment" and w["C2"].comment.author=="Finance" and w['C2'].border.bottom.style=="thin"
    assert w['D2'].value=='=C2*2' and w['C2'].value==145
    assert w['E2'].hyperlink.target=="https://example.org/"
    assert w['F2'].value=="00123" and w['G2'].data_type=="s"
    assert w['A1'].alignment.horizontal=="center"
    assert {"A1:C1","A5:C5"}=={str(m) for m in w.merged_cells.ranges}
    assert w['C2'].font.italic and w['D2'].font.italic
    assert w['C2'].number_format=="₹#,##0.00" and w.freeze_panes=="A2"
    assert w.row_dimensions[3].height==24 and w.column_dimensions['J'].hidden
    assert w.auto_filter.ref=='A2:D4' and w.page_setup.orientation=="landscape"
    assert xl.load_workbook(folder/"Edited.xlsx",data_only=True).active["D2"].value==290
    print("Independent Word and Excel edit / save checks passed")
