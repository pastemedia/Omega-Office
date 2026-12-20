"""Read an Excel binary data model into inert worksheet snapshots."""
import json
import os
import sys
from zipfile import ZipFile

MAX_BYTES = 256 * 1024 * 1024
MAX_CELLS = 250_000


def snapshot(filename):
    if os.path.getsize(filename) > MAX_BYTES:
        raise ValueError("Workbook exceeds 256 MB")
    with ZipFile(filename) as book:
        paths = book.namelist()
        if paths.count("xl/model/item.data") != 1 or "DataModel" in paths:
            raise ValueError("Expected one Excel Power Pivot model")
        if len(paths) > 15000 or sum(f.file_size for f in book.infolist()) > 4 * MAX_BYTES:
            raise ValueError("Expanded workbook exceeds import limits")
        if book.getinfo("xl/model/item.data").file_size > MAX_BYTES:
            raise ValueError("Model exceeds 256 MB")
    from pbixray import PBIXRay
    tables = []
    remaining = MAX_CELLS

    def add(name, frame, kind):
        nonlocal remaining
        width = len(frame.columns)
        remaining -= (len(frame) + 1) * width
        if width > 512 or not width or remaining < 0:
            raise ValueError("Use a smaller model (250,000 cells and 512 columns maximum)")
        rows = json.loads(frame.to_json(orient="values", date_format="iso", double_precision=15))
        tables.append(dict(name=str(name), kind=kind, headers=list(map(str, frame.columns)), rows=rows))

    with PBIXRay(filename) as model:
        if not 1 <= len(model.tables) <= 64:
            raise ValueError("Expected 1 to 64 model tables")
        for name in model.tables:
            frame = model.get_table(name)
            add(name, frame, "table")
        for name, frame in [("Relationships", model.relationships),
                            ("Measures", model.dax_measures),
                            ("Calculated columns", model.dax_columns)]:
            if not frame.empty:
                add(name, frame, "metadata")
    result = json.dumps(tables, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    if len(result.encode("utf-8")) > 24 * 1024 * 1024:
        raise ValueError("Decoded data exceeds 24 MB")
    return result


if __name__ == "__main__":
    try:
        sys.stdout.buffer.write(snapshot(sys.argv[1]).encode("utf-8"))
    except Exception as exc:
        print(str(exc)[:250], file=sys.stderr)
        sys.exit(1)
