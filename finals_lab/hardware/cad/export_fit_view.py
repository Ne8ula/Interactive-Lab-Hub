"""Export the printed STLs plus the hardware envelopes for docs/door-hardware-fit.html.

blender -b single-frame/door-study.blend -P export_fit_view.py
"""
import base64
import json
import re
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parent
STL = ROOT / "single-frame"
OUT = ROOT.parents[1] / "docs" / "door-hardware-fit.data.js"
# The lintel light bar is no longer built: strip, pixels, level shifter, its supply, loom and opal insert.
DROPPED = re.compile(r"light|APA102|AHCT|SPI pair|SCLK", re.I)
MOVING = {"door-leaf", "door-strike", "inner-door-tap-panel", "tap-panel-backing",
          "Door magnet"}
DECIMATE = {"door-leaf": .08, "water-deck": .3}  # preview only; the STLs stay untouched

# Export the leaf-mounted magnet at exactly closed, like the STLs.
hinge = next(o for o in bpy.data.objects if o.name.startswith("Door hinge"))
hinge.animation_data_clear()
hinge.rotation_euler.z = 0
bpy.context.scene.frame_set(1)


def record(obj, name, kind, source=None):
    bpy.context.view_layer.update()
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    mesh.calc_loop_triangles()
    co = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", co)
    index = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get("vertices", index)
    world = np.array(obj.matrix_world)
    points = co.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
    # Blender is Z up with the visitor at -Y. The page is Y up with the visitor at +Z.
    points = points[index][:, [0, 2, 1]] * (1, 1, -1)
    assert np.abs(points).max() < 327, name  # int16 at 0.01 mm
    color = (source or obj).material_slots[0].material.diffuse_color
    item = dict(n=name, k=kind, m=name in MOVING,
                c="#" + "".join("%02x" % round(255 * v ** (1 / 2.2)) for v in color[:3]),
                v=base64.b64encode(np.round(points * 100).astype("<i2").tobytes()).decode())
    if "endpoints" in obj:
        item.update(ends=obj["endpoints"], mm=obj["centerline_mm"])
    return item


items = []
for path in sorted(STL.glob("*.stl")):
    if DROPPED.search(path.stem):
        continue
    bpy.ops.wm.stl_import(filepath=str(path))
    obj = bpy.context.object
    if path.stem in DECIMATE:
        obj.modifiers.new("Preview", "DECIMATE").ratio = DECIMATE[path.stem]
    items.append(record(obj, path.stem, "print", bpy.data.objects[path.stem]))
for kind, prefix in (("hw", "Hardware"), ("cable", "Harnesses")):
    group = next(c for c in bpy.data.collections if c.name.startswith(prefix))
    extra = [bpy.data.objects[n] for n in ("Hosyond module envelope", "Active area envelope")] if kind == "hw" else []
    for obj in [*group.objects, *extra]:
        name = re.sub(r"\.\d{3}$", "", obj.name)
        if not DROPPED.search(name):
            items.append(record(obj, name, kind))

OUT.write_text("window.FIT=" + json.dumps(items, separators=(",", ":")), encoding="utf-8")
print("FIT", len(items), "meshes,", OUT.stat().st_size // 1024, "KB")
print("FIT names", sorted({i["n"] for i in items}))
