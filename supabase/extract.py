"""Convert a Google Sheets XLSX export to an ordered, private ITSM snapshot."""
import datetime as dt
import hashlib
import json
import sys
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile
import openpyxl

MANILA = dt.timezone(dt.timedelta(hours=8))


def convert(cell, xml):
    value = cell.value
    if value is None:
        return ""
    if cell.data_type == "e":
        # A numeric value with an invalid date format becomes #VALUE! in openpyxl.
        # Recover the original literal only if the workbook really stored a number.
        raw = xml.find(f".//{{*}}c[@r='{cell.coordinate}']")
        if raw is None or raw.get("t", "n") != "n":
            raise ValueError(f"Spreadsheet error at {cell.coordinate}")
        value = json.loads(raw.findtext("{*}v"))
        print("Preserved numeric value with invalid date style at", cell.coordinate)
    if isinstance(value, dt.datetime):
        return value.replace(tzinfo=MANILA).isoformat(timespec="milliseconds")
    if isinstance(value, dt.time):
        return value.isoformat()
    if isinstance(value, dt.date):
        return value.isoformat()
    return value


def extract(source, target):
    if Path(__file__).resolve().parents[1] in target.resolve().parents:
        raise ValueError("Write snapshots outside the project.")
    sheets = []
    workbook = openpyxl.load_workbook(source, read_only=True, data_only=True)
    with ZipFile(source) as archive:
        for sheet in workbook:
            name = sheet.title
            if name == "Semi-Expendable_Backup_20260917":
                name = "Semi-Expendable_Backup_20260917_104223"  # XLSX limits titles to 31 characters
            rows = []
            xml = None
            for number, row in enumerate(sheet.rows, 1):
                if any(c.data_type == "e" for c in row) and xml is None:
                    xml = ElementTree.fromstring(archive.read(sheet._worksheet_path))
                values = [convert(cell, xml) for cell in row]
                while values and values[-1] == "":
                    values.pop()
                if values:
                    rows.append([number, values])
            sheets.append({"name": name, "rows": rows})
            print(name, len(rows))
    workbook.close()
    data = {"sha256": hashlib.sha256(source.read_bytes()).hexdigest(), "sheets": sheets}
    target.write_text(json.dumps(data, ensure_ascii=False, allow_nan=False), encoding="utf-8")
    print("Nonempty rows including headers and backups:", sum(len(s["rows"]) for s in sheets))


if __name__ == "__main__":
    extract(Path(sys.argv[1]), Path(sys.argv[2]))
