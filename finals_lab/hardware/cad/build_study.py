"""Build the local assembly with Blender 5.1: blender -b -P build_study.py -- archive.zip"""
import math
import json
import sys
import tempfile
import zipfile
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
ARCHIVE = Path(sys.argv[sys.argv.index("--") + 1])
OUT = ROOT / "single-frame"
OUT.mkdir(exist_ok=True)
sys.dont_write_bytecode = True
sys.path.insert(0, str(ROOT))
from door_hardware import populate, test_views, service_plate, check_passages, check_swing, frame_elevation
from check_header import audit
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 0.001
SCALE = 1.10
MODULE_W, MODULE_H, MODULE_D = 102, 164.89, 12.25
WINDOW_W, WINDOW_H = 80, 143
PIVOT_X, PIVOT_Y = 49.2, -4.9
SCREEN_Z = 4.69
STONE = (.56, .48, .38)
IVORY = (.80, .73, .59)
SLATE = (.14, .18, .17)
BASIN_CENTER = (-14.06, -5.13)
BASIN_WIDTH = 212
RIM = 3
WATER_Z = -87.81
TRAY_BOTTOM = WATER_Z - 8.5
RIM_Z = WATER_Z + 2
SILL_TOP = WATER_Z + 5.5


def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = .72
    return mat


def paint(obj, color):
    obj.data.materials.append(material(obj.name, color))
    return obj


def box(name, position, size):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return obj


def boolean(obj, tool, operation="DIFFERENCE"):
    mod = obj.modifiers.new("Machine feature", "BOOLEAN")
    mod.operation = operation
    mod.object = tool
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def pocket(obj, position, size):
    boolean(obj, box("Cut", position, size))


def bore_y(obj, x, y, z, diameter, length):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=diameter / 2,
        depth=length, location=(x, y, z), rotation=(math.pi / 2, 0, 0))
    boolean(obj, bpy.context.object)


def export(obj, folder=OUT):
    # Boolean intersections can leave tiny edges at coplanar rail and housing faces.
    mesh = bmesh.new()
    mesh.from_mesh(obj.data)
    bmesh.ops.remove_doubles(mesh, verts=list(mesh.verts), dist=.0001)
    bmesh.ops.triangulate(mesh, faces=list(mesh.faces))
    bmesh.ops.dissolve_degenerate(mesh, edges=list(mesh.edges), dist=.0001)
    mesh.to_mesh(obj.data)
    mesh.free()
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    path = folder / (obj.name + ".stl")
    bpy.ops.wm.stl_export(filepath=str(path), export_selected_objects=True)
    # Inspect the exported triangles after welding coincident STL vertices.
    bpy.ops.wm.stl_import(filepath=str(path))
    imported = bpy.context.object
    bm = bmesh.new()
    bm.from_mesh(imported.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0001)
    assert all(e.is_manifold for e in bm.edges), path
    assert bm.calc_volume(signed=True) > 0, path
    seen = set()
    stack = [next(iter(bm.verts))]
    while stack:
        vertex = stack.pop()
        if vertex not in seen:
            seen.add(vertex)
            stack.extend(e.other_vert(vertex) for e in vertex.link_edges)
    assert len(seen) == len(bm.verts), path
    bm.free()
    bpy.data.objects.remove(imported, do_unlink=True)


def tiled_floor_height(x, y):
    # Shallow mortar joints in staggered courses, with slight wear across each stone.
    row = math.floor(y / 21)
    across = (x + 19 * (row % 2)) % 38
    along = y % 21
    edge = min(across, 38 - across, along, 21 - along)
    shoulder = min(1, edge / 1.6)
    wear = .22 * math.sin(x / 13 + y / 19) + .12 * math.cos(x / 8 - y / 12)
    return WATER_Z - 4.6 + .75 * shoulder + wear


def ground_tray():
    # A continuous height field, inner walls, rim and underside form one closed shell.
    n = 160
    cx, cy = BASIN_CENTER
    span = BASIN_WIDTH - 2 * RIM
    step = span / n
    vertices, faces = [], []
    for row in range(n + 1):
        y = cy - span / 2 + row * step
        for col in range(n + 1):
            x = cx - span / 2 + col * step
            vertices.append((x, y, tiled_floor_height(x, y)))
    capacity = 0
    for row in range(n):
        for col in range(n):
            a = row * (n + 1) + col
            b, d = a + 1, a + n + 1
            for tri in ((a, b, d + 1), (a, d + 1, d)):
                faces.append(tri)
                mean_depth = sum(WATER_Z - vertices[i][2] for i in tri) / 3
                capacity += step * step * .5 * mean_depth
    ring = (list(range(n)) + [row * (n + 1) + n for row in range(n)]
            + [n * (n + 1) + col for col in range(n, 0, -1)]
            + [row * (n + 1) for row in range(n, 0, -1)])
    edge_xy = [vertices[i][:2] for i in ring]
    for width, height in ((span, RIM_Z), (BASIN_WIDTH, RIM_Z), (BASIN_WIDTH, TRAY_BOTTOM)):
        new_ring = []
        for x, y in edge_xy:
            new_ring.append(len(vertices))
            vertices.append((cx + (x - cx) * width / span, cy + (y - cy) * width / span, height))
        for i in range(len(ring)):
            j = (i + 1) % len(ring)
            faces.append((ring[i], new_ring[i], new_ring[j], ring[j]))
        ring = new_ring
    center = len(vertices)
    vertices.append((cx, cy, TRAY_BOTTOM))
    faces.extend((ring[(i + 1) % len(ring)], ring[i], center) for i in range(len(ring)))
    mesh = bpy.data.meshes.new("Submerged paving and retaining rim")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("water-deck", mesh)
    scene.collection.objects.link(obj)
    paint(obj, (.30, .34, .29))
    obj.data.materials.append(material("Ivory rim", IVORY))
    for polygon in list(mesh.polygons)[2 * n * n:]:
        polygon.material_index = 1
    obj["nominal fill (mL)"] = round(capacity / 1000, 2)
    print(f"Ground tray: fill {capacity/1000:.2f} mL; wet depth "
          f"{min(WATER_Z-z for _,_,z in vertices[:(n+1)**2]):.2f} to "
          f"{max(WATER_Z-z for _,_,z in vertices[:(n+1)**2]):.2f} mm")
    return obj


# Scene coordinates match the source archive. +Y is behind the front knob.
with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(ARCHIVE) as archive:
    reference = {}
    for entry in archive.namelist():
        name = Path(entry).stem
        if not entry.lower().endswith(".stl") or not (name == "Door" or name.startswith("Brick ")):
            continue
        path = Path(tmp) / Path(entry).name
        path.write_bytes(archive.read(entry))
        bpy.ops.wm.stl_import(filepath=str(path))
        obj = bpy.context.object
        obj.name = "Reference " + name
        obj.scale = (SCALE,) * 3
        if name == "Door":
            obj.scale = (97 / 69.45, -SCALE, 180 / 139.70)
            obj.location.z = 12.5
        color = IVORY
        if name.startswith("Brick"):
            color = (.48, .19, .088)
        # Move loose masonry clear of the wider display housing.
        shifts = {"Brick 1": (14, 0), "Brick 2": (-11, -24), "Brick 3": (-3, 0)}
        obj.location.x, obj.location.y = shifts.get(name, (0, 0))
        if name.startswith("Brick"):
            obj.location.z = WATER_Z - min(v.co.z for v in obj.data.vertices) * SCALE
        reference[name] = paint(obj, color)
        if name == "Door":
            knob = bpy.data.materials.new("Worn brass")
            knob.diffuse_color = (.48, .26, .07, 1)
            knob.use_nodes = True
            shader = knob.node_tree.nodes.get("Principled BSDF")
            shader.inputs["Base Color"].default_value = knob.diffuse_color
            shader.inputs["Metallic"].default_value = .65
            obj.data.materials.append(knob)
            for face in obj.data.polygons:
                x, y, z = face.center
                if -33.5 < x < -26 and -11 < z < 1.5 and y < -1.5:
                    face.material_index = 1

# A single structural jamb reaches from the hinge face to the removable rear lid.
# The first recess is the leaf reveal, the second is the finished screen aperture.
body = paint(box("door-frame", (0,17.75,13.19), (112,42.5,191)), IVORY)
edge = body.modifiers.new("Eased outside arris","BEVEL")
edge.width = .65
edge.segments = 3
bpy.ops.object.modifier_apply(modifier=edge.name)
pocket(body, (0,-.35,12.5), (98.6,9.3,181.6))
pocket(body, (0,16,2.5), (WINDOW_W,45,WINDOW_H))
pocket(body, (0,28.5,SCREEN_Z), (103.2,30,166.09))
pocket(body, (0,37,-81), (32,12,8))
# Front sensor recess, upper service compartment, and a wire pass over the screen.
pocket(body, (0,23.5,84.05), (83,36,17.1))
pocket(body, (0,24.3,97.7), (107,37.4,17.8))
pocket(body, (0,32,88.5), (33,10,6))
# A blind, hooded receiver allows the strike to withdraw without a view behind the LCD.
boolean(body,box("Strike receiver",(-28,8,83),(14,7,12.8)),"UNION")
pocket(body, (-28,6.7,80.1), (11.4,6.7,6.6))
pocket(body, (-28,6.1,91.4), (3.1,3.0,17.8))
pocket(body, (-41.25,4.6,8.5), (9.4,6.8,9.4))  # relief for the inner knob
# Rear-loaded Miuzei MG90S. Pilot centers mirror the two flange slots.
servo_mount_x = (-42.4, -14.6)
for x in servo_mount_x:
    boolean(body,box("Servo mounting land",(x,12.4,96),(4,15.2,7.4)),"UNION")
    bore_y(body,x,18,96,1.6,8)  # 6 mm blind pilot from the seat at Y=20
boolean(body, box("Contact land", (26,2.74,81), (8,3.55,6)), "UNION")
# Lower tongue locates the entire upright on the resin sill.
boolean(body, box("Sill key", (0,0,-84.15), (54,2.9,4.6)), "UNION")
cover = paint(box("frame-back", (0,40.25,13.19), (112,2.5,191)), IVORY)
pocket(cover, (0,40,-79), (32,7,12))
for x in (-53.7,53.7):
    for z in (-67,45,97):
        bore_y(body,x,37,z,1.7,10)
        bore_y(cover,x,40,z,2.4,8)
# High fasteners need solid local support inside the wider equipment pocket.
for x in (-53.7,53.7):
    boolean(body,box("Rear cover land",(x,36,97),(4.3,6,7)), "UNION")
    bore_y(body,x,37,97,1.7,10)

# Repair the author's decorative leaf as a joined print while preserving its six panels.
# Remove only the two original hinge islands; the new knuckles get circular pin bores.
leaf = reference["Door"]
leaf.name = "door-leaf"
bm = bmesh.new()
bm.from_mesh(leaf.data)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001)
pending = set(bm.verts)
while pending:
    island = set()
    stack = [next(iter(pending))]
    while stack:
        v = stack.pop()
        if v not in island:
            island.add(v)
            stack.extend(e.other_vert(v) for e in v.link_edges)
    pending.difference_update(island)
    if min(v.co.x for v in island)>32:
        bmesh.ops.delete(bm,geom=list(island),context="VERTS")
bm.to_mesh(leaf.data)
bm.free()
bpy.ops.object.select_all(action="DESELECT")
leaf.select_set(True)
bpy.context.view_layer.objects.active = leaf
bpy.ops.object.transform_apply(location=True,rotation=False,scale=True)
for knuckle_height in (-48,68):
    for offset in (-9.6,9.6):
        bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=3.9,depth=7.2,
                                            location=(PIVOT_X,PIVOT_Y,knuckle_height+offset))
        boolean(leaf,bpy.context.object)
remesh = leaf.modifiers.new("Unify panel and hardware relief", "REMESH")
remesh.mode = "VOXEL"
remesh.voxel_size = .14
remesh.adaptivity = .035
bpy.ops.object.modifier_apply(modifier=remesh.name)
# Pick off the unconnected flecks in the source decoration.
bm = bmesh.new()
bm.from_mesh(leaf.data)
seed = min(bm.verts,key=lambda v:v.co.z)
connected = set()
stack = [seed]
while stack:
    v = stack.pop()
    if v not in connected:
        connected.add(v)
        stack.extend(e.other_vert(v) for e in v.link_edges)
bmesh.ops.delete(bm,geom=[v for v in bm.verts if v not in connected],context="VERTS")
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(leaf.data)
bm.free()
for face in leaf.data.polygons:
    x,y,z = face.center
    face.material_index = int(-46<x<-36 and -1<z<15 and (y<-2.88 or y>1.23))

def knuckle(owner, z, length, root_x, root_width):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=2.9,depth=length,
                                        location=(PIVOT_X,PIVOT_Y,z))
    barrel = bpy.context.object
    boolean(barrel,box("Hinge web",(root_x,-3.95,z),(root_width,4.6,length-.25)),"UNION")
    bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=1.15,depth=length+2,
                                        location=(PIVOT_X,PIVOT_Y,z))
    boolean(barrel,bpy.context.object)
    boolean(owner,barrel,"UNION")

for z in (-48,68):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=3.45,depth=13.1,
                                        location=(PIVOT_X,PIVOT_Y,z))
    boolean(body,bpy.context.object)
    knuckle(leaf,z,12,46.95,4.5)
    for offset in (-9.6,9.6):
        knuckle(body,z+offset,6,51.0,4.3)

strike = paint(box("door-strike", (-28,5.65,80.1), (10,6.2,5)), IVORY)
boolean(strike,box("Strike bonding foot",(-28,2.1,80.1),(9.4,2.75,4.6)),"UNION")
pocket(strike, (-28,6.1,82), (3.5,3.4,4.8))
magnet_panel = paint(box("inner-door-tap-panel", (-2,3.35,76.9), (39,1.8,9.2)), IVORY)
pocket(magnet_panel, (-17,2.67,77.6), (6,1.6,3.2))
backing = paint(box("tap-panel-backing", (-2,1.75,76.9), (39,1.4,9.2)), IVORY)
# The detachable tray sits on the dry plinth. No service holes enter the pour.
plinth_bottom = -121.09
plinth = paint(box("water-plinth", (*BASIN_CENTER, (TRAY_BOTTOM + plinth_bottom) / 2),
                   (212, 212, TRAY_BOTTOM - plinth_bottom)), IVORY)
pocket(plinth, (-14.06, -5.13, -102.59), (204, 204, 31))
pocket(plinth, (-10, 100, -96), (34, 10, 12))
deck = ground_tray()
# The original frame has an underside locating tongue. The flat sill receives it
# after curing and carries the display at the same elevation as the frame.
sill = paint(box("door-sill", (0, 17, (SILL_TOP + WATER_Z) / 2), (112, 49, 5.5)), IVORY)
pocket(sill, (0, 0, SILL_TOP - 2.0), (55.7, 4.0, 5.6))

# Low, adjoining masonry pump house, with removable cap and a dry cable opening.
bay_y = 143
bay_z = -121.09 + 34
bay = paint(box("pump-house", (0, bay_y, bay_z), (134, 84, 68)), STONE)
pocket(bay, (0, bay_y, bay_z + 4), (128, 78, 70))
pocket(bay, (-10, bay_y - 42, -106), (34, 10, 20))
pocket(bay, (0, bay_y - 42, -78.8), (36, 10, 6.8))
pocket(bay, (37, 171, -120), (25, 14, 7))  # concealed supply drop into exhibition table
for side in (-1, 1):
    for y in range(116, 173, 8):
        pocket(bay, (side * 67, y, bay_z + 12), (10, 3, 16))
    # Ground the light traps in the enclosure floor. Air and sound pass over their tops.
    boolean(bay, box("Vent sight screen", (side * 58, 143, -87),
                     (2.2, 72, 63)), "UNION")
# Pi mounting centers follow the reference drawing. Clearance and pilot diameter are trial values.
for x in (-47,11):
    for y in (121.5,170.5):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=3.2,depth=6.7,location=(x,y,-115.15))
        boolean(bay,bpy.context.object,"UNION")
        bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=1.05,depth=6.5,location=(x,y,-114.5))
        boolean(bay,bpy.context.object)
# Slim shelves cantilever from the inner baffles; the center stays open above the Pi 4 heatsink.
for xyz, size in [((-22.5,158,-81.1),(72.5,23,2.2)), ((40,151,-85.1),(36,30,2.2)),
                  ((39,118,-82.1),(39,14,2.2)),((-45,122,-82.1),(26,13,2.2))]:
    boolean(bay,box("Internal mounting shelf",xyz,size),"UNION")
# Shallow mortar joints on the side and rear faces.
for index, z in enumerate((bay_z - 22, bay_z - 7, bay_z + 8, bay_z + 23)):
    pocket(bay, (0, bay_y + 42, z), (136, 1.4, 1.2))
    for x in range(-49 + (index % 2) * 14, 65, 29):
        pocket(bay, (x, bay_y + 42, z + 7.5), (1.2, 1.4, 15))
lid_z = bay_z + 36
lid = paint(box("pump-house-cap", (0, bay_y, lid_z), (139, 89, 4)), SLATE)
boolean(lid, box("Locating lip", (0, bay_y, lid_z - 2.8), (126.8, 76.8, 2.4)), "UNION")
# The dry coping stands on the cured surface. Its feet step over the intact back rim.
channel_top = -74.31
channel = paint(box("ribbon-channel", (0, 71.25, (channel_top + WATER_Z) / 2),
                    (40, 59.5, channel_top - WATER_Z)), STONE)
pocket(channel, (0, 71.25, -84), (36, 62, 15.4))
# Low end rails fasten the sill to the service enclosure above the pour.
for y in (44.5, 98):
    boolean(channel, box("End rail", (0, y, WATER_Z + 3.4), (38, 5.6, 5.6)), "UNION")
pocket(channel, (0, 100, WATER_Z), (42, 5, 5))
for x in (-12, 12):
    bore_y(sill, x, 39, WATER_Z + 2.75, 1.7, 8)
    bore_y(channel, x, 44.5, WATER_Z + 2.75, 2.4, 8)
    bore_y(channel, x, 98, WATER_Z + 4.15, 1.7, 8)
    bore_y(bay, x, 102.5, WATER_Z + 4.15, 2.4, 6)
with zipfile.ZipFile(OUT / "door-fit-parts.zip", "w", zipfile.ZIP_DEFLATED) as package:
    for part in (leaf,body,cover,magnet_panel,plinth,deck,sill,bay,lid,channel,strike,backing):
        export(part)
        filename = part.name + ".stl"
        package.write(OUT / filename, filename)

# A full-width section from the finished print gives the actual parts a quick trial fit.
trial_folder = OUT / "fit-test"
trial_folder.mkdir(exist_ok=True)
trial = body.copy()
trial.data = body.data.copy()
scene.collection.objects.link(trial)
trial.name = "header-fit-sample"
boolean(trial,box("Section limits",(0,16,108.5),(130,80,70)),"INTERSECT")
export(trial, trial_folder)
bpy.data.objects.remove(trial,do_unlink=True)

# Removable envelope for checking the aperture and back clearance in the assembly.
display = paint(box("Hosyond module envelope", (0, 13.5 + MODULE_D / 2, SCREEN_Z),
                    (MODULE_W, MODULE_D, MODULE_H)), (.045, .052, .052))
glass = paint(box("Active area envelope", (0, 13.46, SCREEN_Z), (87.02, .06, 154.68)),
              (.12, .35, .40))

rig = populate(scene, box, paint, bore_y, servo_mount_x, leaf, magnet_panel, backing, strike, display, (PIVOT_X,PIVOT_Y,0))
scenery = [obj for name,obj in reference.items() if name.startswith("Brick ")]
check_swing(scene, (leaf,strike,magnet_panel,backing), (body,sill,display,cover,*scenery),
            bpy.data.objects["Retracting bolt"], OUT)
problems=check_passages(rig,(body,cover,channel,bay,lid,sill))
print("PASSAGES",problems)
assert not problems, problems
header = audit(OUT)
(OUT / "header-clearance.json").write_text(json.dumps(header, indent=2), encoding="utf-8")
assert not any(r["overlaps_mm3"] for r in header["positions"]), header["positions"]
assert not any(header["rear_loading_intersection_mm3"].values()), header["rear_loading_intersection_mm3"]
assert not any(header["screen_shell_overlap_mm3"].values()), header["screen_shell_overlap_mm3"]
assert not header["servo_extension_collisions_mm3"], header["servo_extension_collisions_mm3"]
dress = bpy.data.collections.new("Service covers | hide together for the wiring view")
scene.collection.children.link(dress)
for obj in (lid, cover, channel, bay):
    for previous in list(obj.users_collection):
        previous.objects.unlink(obj)
    dress.objects.link(obj)

# A render-only optical surface. The maker supplies the water layer as liquid resin.
bpy.ops.mesh.primitive_plane_add(size=BASIN_WIDTH - 2 * RIM, location=(*BASIN_CENTER, WATER_Z))
water = paint(bpy.context.object, (.39, .72, .73))
water.name = "Cured resin surface (preview only)"
shader = water.data.materials[0].node_tree.nodes.get("Principled BSDF")
shader.inputs["Transmission Weight"].default_value = .87
shader.inputs["Roughness"].default_value = .09
shader.inputs["IOR"].default_value = 1.48


def aim(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def camera(position, target, width):
    bpy.ops.object.camera_add(location=position)
    obj = bpy.context.object
    aim(obj, target)
    obj.data.type = "ORTHO"
    obj.data.ortho_scale = width
    obj.data.clip_end = 2000
    scene.camera = obj
    return obj


scene.render.engine = "CYCLES"
scene.render.use_stamp_filename = False
scene.cycles.samples = 10
scene.cycles.use_denoising = True
scene.world = bpy.data.worlds.new("Soft studio")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs[0].default_value = (.58, .62, .64, 1)
bpy.ops.object.light_add(type="AREA", location=(-140, -200, 300))
lamp = bpy.context.object
lamp.data.energy = 1800000
lamp.data.shape = "DISK"
lamp.data.size = 230
aim(lamp, (0, 0, 0))
scene.render.resolution_x, scene.render.resolution_y = 960, 880
scene.render.resolution_percentage = 100
front = camera((137, -520, 175), (-10, 18, -25), 348)
for area in bpy.context.screen.areas:
    if area.type == "VIEW_3D":
        space = area.spaces.active
        space.clip_end = 5000
        space.overlay.show_overlays = False
        space.shading.color_type = "MATERIAL"
        space.region_3d.view_rotation = front.rotation_euler.to_quaternion()
        space.region_3d.view_distance = 360
        space.region_3d.view_location = (-10, 18, -25)
        space.region_3d.view_perspective = "ORTHO"
scene.render.filepath = str(OUT / "assembled.png")
scene.frame_set(1)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "door-study.blend"), compress=True)
bpy.ops.render.render(write_still=True)
scene.frame_set(91)
camera((-125,-520,160),(-10,16,-18),352)
scene.render.filepath = str(OUT / "aperture.png")
bpy.ops.render.render(write_still=True)
test_views(scene, rig, OUT, water)
scene.frame_set(1)
# Remove covers only in the service illustration. The saved assembly opens fully dressed.
for part in dress.objects:
    part.hide_render = True
cam = camera((145, 405, 255), (0, 66, -22), 393)
scene.render.filepath = str(OUT / "service.png")
bpy.ops.render.render(write_still=True)
service_plate(scene, cam, OUT, rig)
# Rear access detail. The standard view above retains the complete scenic assembly.
camera((14,300,115),(0,16,91),124)
scene.render.resolution_x,scene.render.resolution_y = 1050,435
scene.render.filepath = str(OUT / "header-open.png")
bpy.ops.render.render(write_still=True)
scene.render.resolution_x,scene.render.resolution_y = 960,880
# Show the actual ground STL without resin, doors or hardware obscuring the paving.
for obj in scene.objects:
    if obj.type in ("MESH", "CURVE"):
        obj.hide_render = obj != deck
camera((155, -265, 260), (*BASIN_CENTER, WATER_Z - 4), 306)
scene.render.filepath = str(OUT / "ground.png")
bpy.ops.render.render(write_still=True)
frame_elevation(scene, OUT)
