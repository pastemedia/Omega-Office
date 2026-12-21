"""Check slide timing and IDs. Pass a local ECMA-376 Transitional pml.xsd and decks."""
import re
import sys
from zipfile import ZipFile
from lxml import etree as ET

schema = ET.XMLSchema(ET.parse(sys.argv[1]))
for filename in sys.argv[2:]:
    effects = 0
    with ZipFile(filename) as deck:
        for name in deck.namelist():
            if not re.fullmatch(r"ppt/slides/slide\d+\.xml", name):
                continue
            slide = ET.fromstring(deck.read(name), ET.XMLParser(resolve_entities=False))
            schema.assertValid(slide)
            shapes = [n.get("id") for n in slide.findall(".//{*}cNvPr")]
            assert len(set(shapes)) == len(shapes), "Duplicate shape ID"
            times = [n.get("id") for n in slide.findall(".//{*}cTn")]
            assert len(set(times)) == len(times), "Duplicate time ID"
            for target in slide.findall(".//{*}spTgt"):
                assert target.get("spid") in shapes
                effects += 1
            for pic in slide.findall(".//{*}pic"):
                if pic.find(".//{*}videoFile") is None:
                    continue
                poster = pic.find(".//{*}blip")
                link = next(v for k, v in poster.attrib.items() if k.endswith("}embed"))
                assert "rId" + pic.find(".//{*}cNvPr").get("id") == link
    assert effects, "Expected animated slide"
    print(filename, effects, "animation targets validated")
