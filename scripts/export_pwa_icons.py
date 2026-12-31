#!/usr/bin/env python3
"""Export the existing Edealina pixel house paths as PNG launcher icons."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET
import cairo

root = Path(__file__).resolve().parent.parent
logo = ET.parse(root / "src/icon.svg").getroot()
for name, size, fraction in (("icon-192.png",192,.75),("icon-512.png",512,.75),("icon-maskable-512.png",512,.53),("apple-touch-icon.png",180,.72)):
    surface = cairo.ImageSurface(cairo.FORMAT_RGB24,size,size)
    ctx = cairo.Context(surface)
    ctx.set_source_rgb(18/255,37/255,52/255)
    ctx.paint()
    width = size * fraction
    ctx.translate((size-width)/2,(size-width)/2)
    ctx.scale(width/16,width/16)
    for path in logo:
        color=path.attrib["fill"].lstrip("#")
        ctx.set_source_rgb(*(int(color[i:i+2],16)/255 for i in (0,2,4)))
        ctx.new_path()
        for command, args in re.findall(r"([A-Za-z])([^A-Za-z]*)",path.attrib["d"]):
            values=[float(v) for v in re.findall(r"-?(?:\d+(?:\.\d*)?|\.\d+)",args)]
            if command=="M": ctx.move_to(*values)
            elif command=="H": ctx.line_to(values[0],ctx.get_current_point()[1])
            elif command=="V": ctx.line_to(ctx.get_current_point()[0],values[0])
            elif command=="h": ctx.rel_line_to(values[0],0)
            elif command=="v": ctx.rel_line_to(0,values[0])
            elif command.upper()=="Z": ctx.close_path()
            else: raise ValueError("Unsupported path command: "+command)
        ctx.fill()
    surface.write_to_png(str(root / "icons" / name))
