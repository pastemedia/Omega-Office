from zipfile import ZipFile
from io import BytesIO
from pathlib import Path
from docx import Document
import sys
folder=Path(sys.argv[1])
assert "Meera" in Document(folder/"Letter.docx").paragraphs[1].text
with ZipFile(folder/'Letters.zip') as z:
    assert len(z.namelist())==2
    for k,person in enumerate(['Anjali','Ravi']):
        doc=Document(BytesIO(z.read(sorted(z.namelist())[k])))
        assert person in doc.paragraphs[1].text
with ZipFile(folder/'Edited.docx') as z:
    body=z.read('word/document.xml').decode()
    for key in ['w:bookmarkStart','REF Contract','MERGEFIELD','SEQ Figure','w:keepNext','w:titlePg']:
        assert key in body,key
    assert any(b'NUMPAGES' in z.read(n) for n in z.namelist() if n.startswith('word/footer'))
with ZipFile(folder/'Review.docx') as z:
    body=z.read('word/document.xml').decode()
    for key in ['w:ins ','w:del ','w:delText','Friday','Monday']:
        assert key in body,key
