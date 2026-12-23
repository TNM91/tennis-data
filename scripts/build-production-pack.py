"""Export the approved TenAceIQ apparel vectors. Run from the repo root.

Requires the project's sharp package, ReportLab, pypdf and Pillow.
"""
from io import BytesIO
from pathlib import Path
from shutil import copyfile
from subprocess import run
from xml.etree import ElementTree
from zipfile import ZipFile, ZIP_DEFLATED

from PIL import Image
from pypdf import PdfReader, PdfWriter
from pypdf.generic import ArrayObject, DictionaryObject, FloatObject, NameObject, NumberObject
from reportlab.lib.colors import HexColor
from reportlab.pdfgen.canvas import Canvas

SOURCE = Path("public/brand/apparel")
OUT = Path("output/pdf/TenAceIQ-Production-B2")
PACK = OUT / "TenAceIQ-B2-Merch"
SVG, PNG, PDF = [PACK / name for name in ("01-SVG", "02-Transparent-PNG", "03-Spot-PDF")]
NAVY, WHITE = "#06172F", "#FFFFFF"
INKS = {NAVY: "TIQ-Navy", "#9BE11D": "TIQ-Lime", "#B1EE28": "TIQ-Bright-Lime", WHITE: "TIQ-White"}
# The numbers in the index follow garment color, tagline and placement.
FILES = []
for color in ("Navy", "White"):
    for style in ("Plain", "Tagline"):
        suffix = f"-{color}-{style}.svg"
        compact, = (SOURCE / "tiq-solid").glob("*-TiQ-Solid" + suffix)
        FILES.extend([compact, SOURCE / "b2" / ("TenAceIQ-B2" + suffix),
                      SOURCE / "b2" / ("Stacked-B2" + suffix)])
for color in ("Navy", "White"):
    for style in ("Plain", "Tagline"):
        FILES.append(SOURCE / "b2" / f"Horizontal-B2-{color}-{style}.svg")


def compose_horizontal(color, style):
    """Place the approved outlines at the same relative sizes as the paired header."""
    compact, = (SOURCE / "tiq-solid").glob(f"*-TiQ-Solid-{color}-Plain.svg")
    name = SOURCE / "b2" / f"TenAceIQ-B2-{color}-{style}.svg"
    plain = SOURCE / "b2" / f"TenAceIQ-B2-{color}-Plain.svg"
    # Align the mark with the letters, independent of the optional tagline.
    mark_width, gap, name_width = 42, 10, 153
    mark_height = height(compact, mark_width)
    name_top = (mark_height - height(plain, name_width)) / 2
    # All supplied masters have a half-percent margin on each edge.
    visible = (mark_width + name_width) * .995 + gap
    width = visible / .99
    pad = width * .005
    top = pad - mark_width * .005
    bottom = max(mark_height - mark_width * .005, name_top + height(name, name_width) - name_width * .005)
    h = top + bottom + pad
    svg = ElementTree.Element("svg", xmlns="http://www.w3.org/2000/svg", width="1200",
                              height=f"{1200*h/width:.9f}", viewBox=f"0 0 {width:.9f} {h:.9f}",
                              attrib={"fill-rule": "evenodd"})
    tagline = " / More Tennis. One App." if style == "Tagline" else ""
    ElementTree.SubElement(svg, "title").text = f"TiQ + TenAceIQ B2 / {color}{tagline}"
    for source, size, left, y in [(compact, mark_width, 0, 0),
                                    (name, name_width, mark_width + gap, name_top)]:
        art = ElementTree.parse(source).getroot()
        scale = size / float(art.get("viewBox").split()[2])
        for g in art.findall("{*}g"):
            group = ElementTree.SubElement(svg, "g", g.attrib)
            for path in g.findall("{*}path"):
                tokens = iter(path.get("d").split())
                coords = []
                for cmd in tokens:
                    coords.append(cmd)
                    for _ in range({"M": 1, "L": 1, "C": 3, "Z": 0}[cmd]):
                        x1 = float(next(tokens)) * scale + left + pad - mark_width * .005
                        y1 = float(next(tokens)) * scale + y + top
                        coords.extend([f"{x1:.9f}", f"{y1:.9f}"])
                ElementTree.SubElement(group, "path", {**path.attrib, "d": " ".join(coords)})
    ElementTree.indent(svg)
    dest = SOURCE / "b2" / f"Horizontal-B2-{color}-{style}.svg"
    dest.write_text(ElementTree.tostring(svg, encoding="unicode") + "\n", encoding="utf-8", newline="\n")


def draw(c, file, x, y, width, spot=False):
    """Draw the outlined SVG using the same even-odd fill as the master."""
    svg = ElementTree.parse(file).getroot()
    _, _, w, h = map(float, svg.get("viewBox").split())
    scale = width / w
    c.saveState()
    c.translate(x, y + h * scale)
    c.scale(scale, -scale)
    used = set()
    for elem in svg.iter():
        assert "transform" not in elem.attrib
        tag = elem.tag.split("}")[-1]
        if tag in ("title", "svg", "g"):
            continue
        assert tag == "path"
        path = c.beginPath()
        cmds = {"M": (path.moveTo, 2), "L": (path.lineTo, 2), "C": (path.curveTo, 6), "Z": (path.close, 0)}
        tokens = iter(elem.get("d").split())
        for token in tokens:
            method, n = cmds[token]
            method(*[float(next(tokens)) for _ in range(n)])
        ink = elem.get("fill")
        used.add(ink)
        if spot:
            c.addLiteral(f"/{INKS[ink]} cs 1 scn")
        else:
            c.setFillColor(HexColor(ink))
        c.drawPath(path, fill=1, stroke=0, fillMode=0)
    c.restoreState()
    return used


def separation(ink):
    """Named spot with a full-tint sRGB preview, including an explicit white plate."""
    rgb = [int(ink[n:n+2], 16) / 255 for n in (1, 3, 5)]
    function = DictionaryObject({
        NameObject("/FunctionType"): NumberObject(2),
        NameObject("/Domain"): ArrayObject(map(NumberObject, [0, 1])),
        NameObject("/C0"): ArrayObject(map(NumberObject, [1, 1, 1])),
        NameObject("/C1"): ArrayObject(map(FloatObject, rgb)),
        NameObject("/N"): NumberObject(1),
    })
    return ArrayObject([NameObject("/Separation"), NameObject("/" + INKS[ink]),
                        NameObject("/DeviceRGB"), function])


def height(file, width):
    _, _, w, h = map(float, ElementTree.parse(file).getroot().get("viewBox").split())
    return width * h / w


def export(source, number):
    stem = source.stem
    if source.parent.name == "tiq-solid":
        stem = stem.split("-", 1)[1]
    file = SVG / f"{number:02}-{stem}.svg"
    copyfile(source, file)
    png = PNG / (file.stem + ".png")
    run(["node", "-e", """
        const sharp = require('sharp')
        sharp(process.argv[1], {density: 360}).resize({width: 6000}).withIccProfile('srgb')
          .withMetadata({density: 300}).png().toFile(process.argv[2])
          .catch(e => {console.error(e); process.exitCode = 1})
    """, str(file), str(png)], check=True)
    with Image.open(png) as im:
        assert im.mode == "RGBA" and im.width == 6000 and round(im.info["dpi"][0]) == 300
        left, top, right, bottom = im.getchannel("A").getbbox()
        assert 28 <= left <= 31 and 5969 <= right <= 5972 and top > 0 and bottom < im.height
    width = 12 * 72 / .99
    buf = BytesIO()
    c = Canvas(buf, pagesize=(width, height(file, width)), invariant=1)
    used = draw(c, file, 0, 0, width, spot=True)
    c.showPage()
    c.save()
    writer = PdfWriter()
    page = writer.add_page(PdfReader(buf).pages[0])
    resources = page["/Resources"]
    resources.pop("/Font", None)
    # ReportLab adds an unused default font selection to every page.
    stream = page.get_contents()
    stream.operations = [(args, op) for args, op in stream.operations if op not in (b"BT", b"Tf", b"TL", b"ET")]
    page.replace_contents(stream)
    resources[NameObject("/ColorSpace")] = DictionaryObject({
        NameObject("/" + INKS[i]): separation(i) for i in sorted(used)
    })
    writer.add_metadata({"/Title": file.stem, "/Author": "TenAceIQ"})
    dest = PDF / (file.stem + ".pdf")
    writer.write(dest)
    proof = PdfReader(dest).pages[0]
    actual = proof["/Resources"]["/ColorSpace"]
    if "TenAceIQ-B2" in file.name:
        expected = {NAVY} if "Navy" in file.name else {WHITE}
    else:
        expected = {NAVY, WHITE, "#9BE11D"} if "Navy" in file.name else {WHITE, "#B1EE28"}
    assert len(actual) == len(expected)
    assert used == expected and all(actual["/" + INKS[i]][0] == "/Separation" for i in expected)
    assert len(proof.images) == 0 and "/Font" not in proof["/Resources"]
    return [file, png, dest]


def guide(dest):
    c = Canvas(str(dest), pagesize=(612, 792), invariant=1)
    c.setTitle("TenAceIQ B2 / Apparel and print guide")
    c.setAuthor("TenAceIQ")
    muted, pale = "#486079", "#EFF4F8"

    def box(x, y, w, h, color):
        c.setFillColor(HexColor(color))
        c.rect(x, 792-y-h, w, h, stroke=0, fill=1)

    def label(x, y, text, size=10, color=NAVY, bold=False, center=False):
        c.setFillColor(HexColor(color))
        c.setFont("Helvetica-Bold" if bold else "Helvetica", size)
        (c.drawCentredString if center else c.drawString)(x, 792-y, text)

    def header(page, title):
        box(24, 22, 21, 5, "#9BE11D")
        label(52, 28, "TENACEIQ    /    B2    +    APPAREL", 9, muted, True)
        label(553, 28, f"0{page}  /  03", 9, muted, True)
        label(24, 62, title, 24, NAVY, True)

    header(1, "Artwork index")
    label(24, 82, "Use the file numbers below in any format. The background colors show how the artwork looks on fabric.")
    for i, file in enumerate(FILES[:12]):
        row, col = divmod(i, 3)
        dark = row >= 2
        color, note = (WHITE, "#C0CFDF") if dark else (NAVY, muted)
        if i == 6:
            box(0, 416, 612, 320, NAVY)
        if col == 0 and row % 2 == 0:
            label(24, 112 + 328*dark, "WHITE ON DARK GARMENTS" if dark else "NAVY ON LIGHT GARMENTS",
                  9, color, True)
            box(24, 120 + 328*dark, 564, .55, "#37516C" if dark else "#CAD5E1")
        cx = (100, 292, 497)[col]
        size = (103, 180, 137)[col]
        cy = 186 + (row % 2) * 146 + 328*dark
        draw(c, file, cx-size/2, 792-cy-height(file, size)/2, size)
        kind = ("TiQ", "TenAceIQ", "Stacked")[col]
        style = "Tagline" if row % 2 else "Plain"
        label(cx, cy+67, f"{i+1:02}    {kind}    /    {style}", 9, note, True, True)
    label(24, 767, "Performance tee", 10, NAVY, True)
    label(119, 767, "White shirt   /   01 front + 05 back                     Navy shirt   /   07 front + 11 back", 10, muted)
    c.showPage()

    header(2, "Horizontal logos")
    label(24, 82, "Keep TiQ and TenAceIQ together. Choose the plain version when space is tight.")
    for i, file in enumerate(FILES[12:]):
        dark = i >= 2
        if i == 2:
            box(0, 419, 612, 320, NAVY)
        if i % 2 == 0:
            label(24, 112 + 331*dark, "WHITE ON DARK GARMENTS" if dark else "NAVY ON LIGHT GARMENTS",
                  9, WHITE if dark else NAVY, True)
            box(24, 120 + 331*dark, 564, .55, "#37516C" if dark else "#CAD5E1")
        cy = 177 + (i % 2)*137 + 331*dark
        size = 412
        draw(c, file, (612-size)/2, 792-cy-height(file, size)/2, size)
        style = "Tagline" if i % 2 else "Plain"
        label(306, cy + (64 if i % 2 else 51), f"{13+i}    Horizontal    /    {style}",
              10, "#C0CFDF" if dark else muted, True, True)
    label(24, 767, "Wide placements", 10, NAVY, True)
    label(130, 767, "Use across the chest, on the upper back or along a bag panel.", 10, muted)
    c.showPage()

    header(3, "Printer guide")
    label(24, 84, "All 16 designs have transparent backgrounds. Scale the artwork proportionally and measure its visible width.")
    for i, (heading, line1, line2) in enumerate([
        ("01    SVG", "Outlined vectors for transfers, signs and embroidery digitizing.",
         "All lettering is drawn as paths. No fonts are required."),
        ("02    Transparent PNG", "For upload portals and digital printing. Each canvas is 6,000 pixels wide.",
         "The visible artwork spans 5,940 pixels, or 19.8 inches at 300 ppi."),
        ("03    Spot PDF", "Named spot plates for color separations. Visible artwork is 12 inches wide.",
         "Adjust to the ordered size. Preview white ink against a dark background.")]):
        y = 108 + i*60
        box(24, y, 564, 55, pale)
        label(36, y+30, heading, 10, NAVY, True)
        label(185, y+22, line1)
        label(185, y+38, line2)
    label(24, 324, "Match the inks", 17, NAVY, True)
    for i, (color, name) in enumerate(INKS.items()):
        x = 24 + 142*i
        box(x, 342, 138, 56, "#E4ECF3")
        box(x+8, 352, 33, 36, color)
        label(x+48, 366, name, 9, NAVY, True)
        label(x+48, 382, color, 9, muted)
    for i, (numbers, message) in enumerate([
        ("01, 03, 04, 06, 13, 14", "Navy lettering, lime ball and white seams. Confirm knockouts on white fabric."),
        ("07, 09, 10, 12, 15, 16", "White lettering, bright lime ball and white seams. Check the underbase and registration."),
        ("02, 05, 08, 11", "The full name uses a single ink. Use navy for 02 and 05, white for 08 and 11.")]):
        label(24, 425+22*i, numbers, 10, NAVY, True)
        label(144, 425+22*i, message, 10)
    label(24, 498, "These spot names are custom. Hex values are screen references. Match a physical ink or thread sample.", 10, muted)
    label(24, 548, "Choose the placement", 17, NAVY, True)
    for i, (title, line) in enumerate([
        ("Left chest or cap", "Use the plain TiQ mark. Check the i, dot and ball seams at the finished size."),
        ("Upper back", "Center the full name and tagline between the shoulders, as shown in files 05 and 11."),
        ("Stacked", "Use the combined file for centered placements. Keep the supplied size and spacing.")]):
        label(24, 580+26*i, title, 10, NAVY, True)
        label(138, 580+26*i, line)
    box(24, 666, 564, 94, NAVY)
    label(38, 691, "Before the production run", 13, WHITE, True)
    label(38, 715, "Approve a print sample on the selected fabric. Check size, placement and tagline readability.", 10, WHITE)
    label(38, 734, "For embroidery, ask the shop to digitize the vector for the garment and approve a sew-out.", 10, WHITE)
    c.showPage()
    c.save()


if __name__ == "__main__":
    for color in ("Navy", "White"):
        for style in ("Plain", "Tagline"):
            compose_horizontal(color, style)
    assert len(set(FILES)) == 16 and all(f.is_file() for f in FILES)
    for folder in [SVG, PNG, PDF]:
        folder.mkdir(parents=True, exist_ok=True)
    index = PACK / "00-Printer-Guide.pdf"
    guide(index)
    assets = []
    for number, file in enumerate(FILES, 1):
        assets.extend(export(file, number))
    for name, paths in [("Production-Pack", [index, *assets]),
                        ("Transparent-PNGs", [p for p in assets if p.suffix == ".png"])]:
        archive = OUT / f"TenAceIQ-B2-{name}.zip"
        with ZipFile(archive, "w", compression=ZIP_DEFLATED) as z:
            for p in sorted(paths):
                z.write(p, p.relative_to(PACK) if name == "Production-Pack" else p.name)
        with ZipFile(archive) as z:
            assert len(z.namelist()) == len(paths) and z.testzip() is None
        print(archive)
