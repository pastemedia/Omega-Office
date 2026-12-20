import sys
from pathlib import Path
from zipfile import ZipFile
from openpyxl import load_workbook

file = Path(sys.argv[1]) / "Edited.xlsx"
data = load_workbook(file, data_only=True)
assert len(data.sheetnames) == 13
for name, cells in {
    'Sales': {'D4': 3, 'F2': 16},
    'GST invoice': {'G2':1200,'H2':108,'I2':108,'J2':0,'K2':1416},
    'Print costing': {'H2':8700,'J2':10875,'K2':21.75},
    'Paper usage': {'F2':1575,'J2':72.576,'L2':5806.08},
}.items():
    for cell, expected in cells.items():
        assert data[name][cell].value == expected, (name,cell,data[name][cell].value)
wb = load_workbook(file)
s = wb["Sales"]
assert 'UnitsSold' in wb.defined_names
assert list(s.tables.values())[0].ref == 'A1:C4'
assert s['E4'].value == '=B4*2'
assert s['B2'].border.left.style == 'thin'
assert s.oddHeader.center.text == 'Sales report'
assert 'A1:F4' in str(s.print_area).replace('$','')
assert '_xlfn.SEQUENCE' in s['D2'].value.text
with ZipFile(file) as archive:
    assert 'xl/metadata.xml' in archive.namelist()
    assert b'cm="1"' in archive.read('xl/worksheets/sheet1.xml')
print('Independent template, table, name and dynamic array checks passed')
