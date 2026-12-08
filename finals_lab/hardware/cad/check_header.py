"""Audit the rear-loaded header against the frame and lid read from the exported STLs."""
from itertools import combinations
from pathlib import Path
import json

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def bounds(obj):
    corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    return [[min(p[i] for p in corners), max(p[i] for p in corners)] for i in range(3)]


def intersection(a, b):
    if any(min(v, y) - max(u, x) < .002 for (u,v),(x,y) in zip(bounds(a), bounds(b))):
        return 0
    mod = a.modifiers.new("Audit solid intersection", "BOOLEAN")
    mod.operation = "INTERSECT"
    mod.solver = "EXACT"
    mod.object = b
    try:
        mesh = bmesh.new()
        mesh.from_object(a, bpy.context.evaluated_depsgraph_get())
        volume = abs(mesh.calc_volume(signed=True))
        mesh.free()
        return round(volume, 3)
    finally:
        a.modifiers.remove(mod)


def audit(folder):
    scene = bpy.context.scene
    scene.frame_set(1)
    objs = bpy.data.objects
    equipment = next(c for c in bpy.data.collections if c.name.startswith("Hardware |"))
    head = [o for o in equipment.objects if bounds(o)[2][0] > 73 and not o.parent]
    screen = objs["Hosyond module envelope"]
    shells = []
    for name in ("door-frame", "frame-back"):
        bpy.ops.wm.stl_import(filepath=str(folder / (name + ".stl")))
        obj = bpy.context.object
        obj.name = "Exported " + name
        shells.append(obj)
    # Touching or integrated parts of the same assembly are intentionally adjacent.
    mating = {frozenset(("Servo output boss",name)) for name in ("Servo horn envelope","Miuzei MG90S | case envelope")}
    out = {"closed_roof_thickness_mm": {}, "positions": []}
    body = shells[0]
    tree = BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    for x in (-48,0,48):
        for y in (10,22,34):
            origin = Vector((x,y,125))
            roof = tree.ray_cast(origin,Vector((0,0,-1)))[0]
            under = tree.ray_cast(roof - Vector((0,0,.01)),Vector((0,0,-1)))[0]
            out["closed_roof_thickness_mm"][f"{x},{y}"] = round(roof.z-under.z,2)
    cables = next(c for c in bpy.data.collections if c.name.startswith("Harnesses"))
    header_routes = [o for o in cables.objects if bounds(o)[2][1] > 73]
    terminals = {
        "Servo linkage": ("Servo horn envelope","Retracting bolt"),
        "Manual release line": ("Retracting bolt",),
        "Piezo element lead": ("Piezo knock pickup","Protected piezo comparator"),
        "03 Servo loom": ("Miuzei MG90S | case envelope",),
        "05 Frame sensors": ("Sensor junction",),
        "Vent-side reed wires": ("Reed contact","Sensor junction"),
        "Limit switch wires": ("Latch limit switch","Sensor junction"),
        "Conditioned knock": ("Protected piezo comparator","Sensor junction"),
    }
    for frame in (1,2,3,4,5):
        scene.frame_set(frame)
        pairs = [(a,b) for a in head for b in [*shells,screen]]
        pairs += [(a,b) for a,b in combinations(head,2) if frozenset((a.name,b.name)) not in mating]
        pairs += [(a,b) for a in header_routes for b in [*shells,*head,screen]
                  if b.name not in terminals[a.name]]
        hits = {}
        for a,b in pairs:
            vol = intersection(a,b)
            if vol > .01:
                hits[a.name + " / " + b.name] = vol
        out["positions"].append(dict(frame=frame, solid_pairs_checked=len(pairs), overlaps_mm3=hits))
    out["limits"] = "Nominal volumes. Intended mating surfaces and lead terminations excluded. Plug allowances are provisional. Spring, switch lever, final fasteners, live cable flex and physical installation require a fit test."
    out["components"] = {o.name: [[round(lo,3),round(hi,3)] for lo,hi in bounds(o)] for o in head}
    scene.frame_set(1)
    # Straight rear loading, checked with the lid and screen removed. Bounding boxes
    # overestimate rounded parts. The guided bolt enters its bore axially instead.
    insertions = {}
    for obj in [*head,screen]:
        if obj.name == "Retracting bolt":
            continue
        (x0,x1),(y0,_),(z0,z1) = bounds(obj)
        bpy.ops.mesh.primitive_cube_add(size=1,location=((x0+x1)/2,(y0+42)/2,(z0+z1)/2))
        sweep = bpy.context.object
        sweep.dimensions = (x1-x0,42-y0,z1-z0)
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        insertions[obj.name] = intersection(sweep, body)
        bpy.data.objects.remove(sweep,do_unlink=True)
    out["rear_loading_intersection_mm3"] = insertions
    out["screen_shell_overlap_mm3"] = {b.name: intersection(screen,b) for b in shells}
    plug = objs["Servo extension plug allowance"]
    neighbors = [screen,*shells,*[o for o in cables.objects if o.name not in ("03 Servo extension","03 Servo loom")]]
    out["servo_extension_collisions_mm3"] = {o.name:v for o in neighbors if (v:=intersection(plug,o)) > .01}
    out["servo_routes_mm"] = {name:objs[name]["centerline_mm"] for name in ("03 Servo extension","03 Servo loom")}
    for obj in shells:
        bpy.data.objects.remove(obj,do_unlink=True)
    return out


if __name__ == "__main__":
    folder = Path(bpy.data.filepath).parent
    result = audit(folder)
    print(json.dumps({k:v for k,v in result.items() if k != "components"},indent=2))
