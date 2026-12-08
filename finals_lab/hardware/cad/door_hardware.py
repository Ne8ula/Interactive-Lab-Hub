"""Hardware envelopes, connection paths and visitor sightline checks for the door study."""
import base64
import json
import math
from pathlib import Path
from tempfile import TemporaryDirectory
from html import escape

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def populate(scene, box, paint, bore_y, servo_mount_x, leaf, plaque, backing, strike, display, pivot):
    hardware = bpy.data.collections.new("Hardware | service inspection")
    scene.collection.children.link(hardware)
    cables = bpy.data.collections.new("Harnesses | select for endpoints and route length")
    scene.collection.children.link(cables)
    raw = [display]
    routes = []
    green, black, metal = (.06, .29, .15), (.035, .045, .05), (.54, .58, .6)
    gold, red, blue = (.85, .49, .08), (.73, .09, .05), (.035, .33, .61)
    violet, teal, white = (.47, .19, .65), (.06, .53, .45), (.75, .76, .66)

    def register(obj, collection):
        for old in list(obj.users_collection):
            old.objects.unlink(obj)
        collection.objects.link(obj)
        raw.append(obj)
        return obj

    def part(name, xyz, size, color=green):
        return register(paint(box(name, xyz, size), color), hardware)

    def round_part(name,xyz,radius,depth,color,rotation=(0,0,0)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=radius,depth=depth,location=xyz,rotation=rotation)
        obj=bpy.context.object
        obj.name=name
        return register(paint(obj,color),hardware)

    def wire(name, endpoints, pts, color, radius=.7, ribbon=False, twist_length=0):
        points = [Vector(v) for v in pts]
        # Trim each bend, then sample a quadratic arc between the trimmed ends.
        path = [points[0]]
        for a, b, c in zip(points, points[1:], points[2:]):
            trim = min(4.0, (b-a).length*.33, (c-b).length*.33)
            p = b + (a-b).normalized()*trim
            q = b + (c-b).normalized()*trim
            for j in range(9):
                t = j/8
                path.append(p*(1-t)**2 + b*2*t*(1-t) + q*t*t)
        path.append(points[-1])
        # Make a real, closed-section mesh so wire thickness counts in inspection.
        verts, faces = [], []
        nc = 4 if ribbon else 8
        distance = 0
        for i, p in enumerate(path):
            if i:
                distance += (p - path[i-1]).length
            tangent = (path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized()
            seed = Vector((1,0,0)) if abs(tangent.x)<.96 else Vector((0,1,0))
            if twist_length and distance < twist_length:
                # The Pi DISPLAY socket runs along Y. Turn the flex to cross the bridge along X.
                angle = math.pi / 2 * distance / twist_length
                seed = Vector((math.sin(angle), math.cos(angle), 0))
            across = (seed-tangent*seed.dot(tangent)).normalized()
            depth = tangent.cross(across)
            profile = [(-radius,-.14),(radius,-.14),(radius,.14),(-radius,.14)] if ribbon else [
                (radius*math.cos(j*2*math.pi/nc), radius*math.sin(j*2*math.pi/nc)) for j in range(nc)]
            verts.extend(p+across*x+depth*y for x,y in profile)
            if i:
                for j in range(nc):
                    k = (j+1)%nc
                    faces.append(((i-1)*nc+j,(i-1)*nc+k,i*nc+k,i*nc+j))
        faces.extend([tuple(reversed(range(nc))), tuple(range(len(verts)-nc,len(verts)))])
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts,[],faces)
        mesh.update()
        obj = bpy.data.objects.new(name,mesh)
        scene.collection.objects.link(obj)
        register(paint(obj,color),cables)
        obj["endpoints"] = endpoints
        obj["centerline_mm"] = round(sum((b-a).length for a,b in zip(path,path[1:])),1)
        routes.append(obj)
        return obj

    # Connector locations are reference envelopes, in mm. Header pin numbers are physical.
    part("Pi 4 Model B | 85 x 56 PCB",(-8,146,-111),(85,56,1.6))
    # Illustrative low-profile passive heatsink over the SoC.
    part("Pi 4 passive heatsink",(-19,150,-107),(15,15,3),metal)
    for u in range(6):
        part("Heatsink fin",(-25.25+u*2.5,150,-103.5),(1.25,15,4),metal)
    part("Pi GPIO J8",(-18.37,170,-106),(51,5.5,8),black)
    def pin(n):
        return (-42.5 + ((n-1)//2)*2.54,168.7+((n-1)%2)*2.54,-101.8)
    for i in range(1,41):
        part("J8 pin %02d"%i,pin(i),(.65,.65,2.1),gold)
    for y in (127,145):
        part("Dual USB-A",(28,y,-103),(16,13,15),metal)
    part("Pi Ethernet",(28,163.75,-103),(16,13,15),metal)
    part("Pi USB-C",(-42.8,119,-108),(10,6,5),metal)
    part("Pi DISPLAY 15-way",(-47.5,146,-107.5),(3,20,5.4),white)
    part("Display 15-way socket",(-7,26.5,-46),(18,3,4),white)
    part("Display marked 5V and GND",(17,26.5,-50),(7,3,5),white)
    dsi=wire("01 Display FPC","Pi 4 DISPLAY (15-way) → Hosyond MIPI DSI (15-way)",
             [(-47.5,146,-104.8),(-47.5,146,-96),(-34,140,-89),(-15,125,-89),
              (-7,116,-79),(-7,108,-79),(-7,40,-79),(-7,32,-76),(-7,30,-59),
              (-7,27,-47)],gold,8,True,48)
    wire("02 LCD power","Pi J8 physical 4 / 6 → Hosyond +5V / GND",
         [pin(4),(-39,176,-96),(-18,176,-89),(1,150,-88),(2.5,108,-79.7),
          (2.5,39,-79.7),(17,32,-73),(17,27,-50)],red,.83)
    wire("LCD return at J8","Pin 6 → paired display-power loom",
         [pin(6),(-37,175,-96),(-18,176,-89)],black,.43)
    # Separate high-current distribution, with a common signal return.
    part("PCA9685 driver",(-18,158,-79),(62,25,2),blue)
    part("PCA servo terminal",(-43,164,-75),(9,8,6),green)
    part("PCA 16 channel headers",(-16,151,-75),(44,6,6),black)
    part("3V3 and common-ground distribution",(-8,132,-82),(20,8,6),black)
    part("USB microphone envelope",(28,118,-75),(24,13,12),black)
    part("USB powered speaker envelope",(39,150,-73),(27,30,22),black)
    round_part("Speaker diaphragm",(39,150,-61.6),10.6,.8,metal)
    round_part("Speaker dust cap",(39,150,-61),4.3,.8,black)
    part("5V motor inlet",(39,171,-111),(6,8,8),red)
    wire("Pi supply","Under-table Pi PSU → Pi USB-C",[(36,171,-120),(36,171,-115),
         (6,178,-115),(-53,178,-115),(-54,151,-105),(-52,110,-105),(-42.8,109,-108),(-42.8,119,-108)],black,1.8)
    wire("Servo supply pair","Dedicated 5V motor supply to PCA terminal",
         [(39,171,-120),(39,171,-109),(50,178,-91),(-42,178,-87),(-43,178,-75),(-43,164,-73)],red,.9)
    wire("Signal common","J8 pin 9 → distribution common",[pin(9),(-32,176,-97),(-8,144,-91),(-8,132,-80)],black)
    wire("Logic supply","J8 pin 1 → distribution 3V3",[pin(1),(-44,176,-96),(-11,145,-89),(-10,132,-80)],red)
    wire("PCA bus and logic","SDA pin 3, SCL pin 5, 3V3 and GND → PCA9685 logic",
         [pin(3),(-42,177,-92),(-49,175,-76),(-50,156,-75),(-47,154,-78)],violet,.85)
    wire("SCL at J8","Pin 5 → I2C harness",[pin(5),(-41,175,-95),(-42,174,-92)],violet,.42)
    wire("PCA logic supply branch","3V3 / common → PCA VCC / GND",
         [(-8,132,-80),(-17,141,-77),(-47,144,-76),(-47,154,-78)],black,.63)
    for y, target, name in [(127,(32,124.5,-75),"USB mic"),(145,(43,135,-73),"USB speaker")]:
        wire(name,"Pi USB-A → "+name,[(36,y,-101),(49,y,-101),(54,y,-96),
             (54,132,-91),(54,132,-75),(51,132,-73),target],black,1.25)

    # Static overhead equipment. Only the strike and magnet turn with the leaf.
    # Miuzei four-pack installation drawing. The full case width bounds the stepped gear cover.
    part("Miuzei MG90S | case envelope",(-28.5,24,96),(22.5,26.4,12.1),(.18,.18,.20))
    for center,hole in zip((-42.175,-14.825),servo_mount_x):
        ear=part("Servo mounting ear",(center,21,96),(4.85,2,12.1),black)
        bore_y(ear,hole,21,96,2,5)
        round_part("Servo mounting screw head allowance",(hole,22.85,96),2,1.7,metal,(math.pi/2,0,0))
    round_part("Servo output boss",(-34,9.4,96),2.5,2.8,gold,(math.pi/2,0,0))
    round_part("Horn screw head allowance",(-34,6.65,96),2,1.5,metal,(math.pi/2,0,0))
    horn=part("Servo horn envelope",(-34,8.4,96), (19.5,2,6.4),white)
    # The off-center shaft drives the horn in the XZ plane.
    for vertex in horn.data.vertices:
        vertex.co.x += 6.55  # 3.2 mm behind shaft, 16.3 mm from shaft to tip
    for frame,angle in ((1,10),(5,-10),(91,-10)):
        horn.rotation_euler.y=math.radians(angle)
        horn.keyframe_insert(data_path="rotation_euler",frame=frame)
    part("Latch limit switch",(-47.5,11.6,94),(6,10,7),black)
    part("Protected piezo comparator",(17,22,92),(20,14,5),green)
    round_part("Piezo knock pickup",(26,6.15,85),6,.5,gold,(math.pi/2,0,0))
    part("Reed contact",(-16.5,6.7,80.6),(2.1,1.3,9),green)
    magnet=part("Door magnet",(-17,2.95,77.6),(5,.8,2),metal)
    bolt=part("Retracting bolt",(-28,6.1,87.95),(2.1,2,12.3),metal)
    wire("Servo linkage","Servo horn → spring-loaded bolt and switch cam",
         [(-22,8.4,94),(-24,7,93),(-28,6.1,92)],white,.55)
    wire("Manual release line","Bolt cam → operator access behind frame back",
         [(-28,6.1,92),(-40,7.5,90.5),(-47,8,89.7),(-49,21,90),(-49,29,101)],white,.45)
    wire("Piezo element lead","Pickup → protected comparator input",
         [(26,6.3,85),(28,7,88),(28,7.5,92),(22,15,92)],white,.5)
    # Each bundle has its own lane beside the flat FPC in the 32 mm bridge opening.
    def trunk(name,ends,start,lane,tail,col,r):
        return wire(name,ends,[start,(lane,136,-78),(lane,108,-78.4),(lane,40,-78.4),
                  (lane,32,-75),(lane,32,87),(lane,32,90),*tail],col,r)
    part("Servo extension plug allowance",(5,35.7,-65),(9,4,19),black)
    wire("03 Servo extension","PCA CH0 → 3-pin inline plug behind display",
         [(-36,151,-73),(5,136,-78),(5,108,-78.4),(5,40,-78.4),(5,35.7,-77),
          (5,35.7,-74.4)],red,.95)
    wire("03 Servo loom","Inline plug → Miuzei MG90S lead exit",
         [(5,35.7,-55.6),(5,35.7,-37),(5,32,-25),(5,32,87),(5,32,90),(-8,33,92),
          (-11,30,104.5),(-43,30,104.5),(-44,34,100),(-43,34,96),(-39.6,34,96)],red,.95)
    trunk("05 Frame sensors","Header sensor junction → comparator, reed and latch feedback",(-4,132,-80),11,[(0,32,92),(0,25,92)],teal,.95)
    part("Sensor junction",(0,25,92),(7,5,4),black)
    for name, pin_no in [("Knock DO",15),("Reed NO",11),("Bolt switch NO",16)]:
        wire(name+" at Pi",f"Sensor junction → J8 physical {pin_no}",
             [pin(pin_no),(pin(pin_no)[0],175,-96),(-3,145,-87),(-4,132,-80)],teal,.43)
    wire("Vent-side reed wires","Reed → sensor junction incl. common",
         [(-16.5,6.7,84.9),(-16.5,7,88),(-9,8,89),(-8,11,92),(0,25,92)],teal,.52)
    wire("Limit switch wires","Switch COM / NO → sensor junction",
         [(-47.5,16.5,94),(-49,28,104),(-44,34,104),(-13,34,104),(-11,30,97),(0,25,92)],teal,.52)
    wire("Conditioned knock","Comparator 3V3, common and DO → junction",
         [(7,22,92),(4,23,93),(0,25,92)],teal,.55)
    # A decorative, opaque painted housing is the visitor-facing interface.
    hinge=bpy.data.objects.new("Door hinge | frames 1 closed to 91 open",None)
    scene.collection.objects.link(hinge)
    hinge.location=pivot
    bpy.context.view_layer.update()
    for obj in (leaf,plaque,backing,strike,magnet):
        obj.parent=hinge
        obj.matrix_parent_inverse=hinge.matrix_world.inverted()
    for frame,angle in ((1,.3),(6,.3),(91,85)):
        hinge.rotation_euler.z=math.radians(angle)
        hinge.keyframe_insert(data_path="rotation_euler",frame=frame)
    for frame,z in ((1,87.95),(5,92.35),(91,92.35)):
        bolt.location.z=z
        bolt.keyframe_insert(data_path="location",frame=frame)
    scene.frame_end=91
    scene.timeline_markers.new("Closed",frame=1)
    scene.timeline_markers.new("Released",frame=6)
    scene.timeline_markers.new("Open",frame=91)
    scene.frame_set(1)
    return dict(raw=raw,routes=routes,hinge=hinge,dsi=dsi)


def check_swing(scene, moving, fixed, bolt, out):
    """Sample intersections on the printed assembly, including the retracting bolt."""
    def surface(obj):
        return BVHTree.FromPolygons([obj.matrix_world @ v.co for v in obj.data.vertices],
                                    [tuple(face.vertices) for face in obj.data.polygons])

    static = [(obj.name, surface(obj)) for obj in fixed]
    checks = []
    for frame in sorted({1, 5, 6, 91, *range(7, 91, 3)}):
        scene.frame_set(frame)
        obstacles = static + [(bolt.name, surface(bolt))]
        contacts = []
        for obj in moving:
            mesh = surface(obj)
            for name, obstacle in obstacles:
                if mesh.overlap(obstacle):
                    contacts.append([obj.name, name])
        checks.append(dict(frame=frame, angle_deg=round(math.degrees(moving[0].parent.rotation_euler.z), 2),
                           intersections=contacts))
    scene.frame_set(1)
    (out / "swing-clearance.json").write_text(json.dumps(checks, indent=2), encoding="utf-8")
    assert all(not check["intersections"] for check in checks), [r for r in checks if r["intersections"]]


def test_views(scene, rig, out, water):
    """Aim rays outward from hardware surfaces; count rays escaping the dressed shell."""
    raw=set(rig["raw"])
    result=[]
    for frame in (1,46,91):
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        verts,polys=[],[]
        for o in scene.objects:
            if o.type!="MESH" or o in raw or o==water or o.hide_render:
                continue
            offset=len(verts)
            verts.extend(o.matrix_world@v.co for v in o.data.vertices)
            polys.extend(tuple(offset+i for i in f.vertices) for f in o.data.polygons)
        shield=BVHTree.FromPolygons(verts,polys)
        samples=[]
        for obj in raw:
            coords=[obj.matrix_world@v.co for v in obj.data.vertices]
            samples.extend((obj.name,p) for p in coords)
            for f in obj.data.polygons:
                pts=[coords[i] for i in f.vertices]
                samples.append((obj.name,sum(pts,Vector())/len(pts)))
                # Grid wide faces too, specifically the inactive LCD surround.
                if len(pts)==4 and max((pts[j]-pts[j-1]).length for j in range(4))>25:
                    for u in range(1,16):
                        for v in range(1,12):
                            s,t=u/16,v/12
                            samples.append((obj.name,(pts[0]*(1-s)+pts[1]*s)*(1-t)+(pts[3]*(1-s)+pts[2]*s)*t))
        for az in (-60,-30,0,30,60):
            for elev in (5,25,45):
                a,e=math.radians(az),math.radians(elev)
                d=Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
                hits={}
                for name,p in samples:
                    if shield.ray_cast(p+d*.002,d,1000)[0] is None:
                        hits[name]=hits.get(name,0)+1
                result.append(dict(frame=frame,azimuth=az,elevation=elev,samples=len(samples),exposed=hits))
    (out/"sightlines.json").write_text(json.dumps(result,indent=1))
    print("FPC route mm",rig["dsi"]["centerline_mm"])
    print("SIGHTLINES",[(r["frame"],r["azimuth"],r["elevation"],r["exposed"]) for r in result if r["exposed"]][:8])
    assert not any(r["exposed"] for r in result), "A raw part is visible; see sightlines.json"


def check_passages(rig, parts):
    """Check sampled cable surfaces against aligned printed solids, including the bridge end rails."""
    surfaces=[]
    for obj in parts:
        vertices=[obj.matrix_world@v.co for v in obj.data.vertices]
        surfaces.append((obj.name,BVHTree.FromPolygons(vertices,[tuple(p.vertices) for p in obj.data.polygons]),
                         [min(v[i] for v in vertices) for i in range(3)],[max(v[i] for v in vertices) for i in range(3)]))
    problems={}
    for wire in rig["routes"]:
        points=[wire.matrix_world@v.co for v in wire.data.vertices]
        # Sample long straight runs as well as their ends.
        for edge in wire.data.edges:
            a,b=(points[i] for i in edge.vertices)
            count=math.ceil((b-a).length/2)
            if count>1:
                points.extend(a.lerp(b,j/count) for j in range(1,count))
        for name,bvh,lo,hi in surfaces:
            for p in points:
                if all(lo[i]<p[i]<hi[i] for i in range(3)):
                    q,n,_,dist=bvh.find_nearest(p)
                    if dist<=.035 or (p-q).dot(n)>=-.002:
                        continue
                    direction=Vector((.371,.523,.767)).normalized()
                    _,exit_normal,_,_=bvh.ray_cast(p,direction)
                    if exit_normal is not None and exit_normal.dot(direction)>0:
                        problems[wire.name+" / "+name]=tuple(round(float(v),1) for v in p)
                        break
    return problems


def service_plate(scene, cam, out, rig):
    """Annotate the actual cutaway render using projected coordinates in the assembly."""
    data=base64.b64encode((out/"service.png").read_bytes()).decode()
    svg=['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="960" viewBox="0 0 1440 960">',
         '<rect width="1440" height="960" fill="#f6f3ec"/>',
         '<g font-family="Segoe UI,Arial,sans-serif" fill="#17382f">',
         '<text x="38" y="55" font-size="32">Inside the portal door</text>',
         '<text x="40" y="85" font-size="16">Rear service view with the covers removed</text>',
         f'<image x="0" y="108" width="940" height="835" href="data:image/png;base64,{data}" preserveAspectRatio="none"/>']
    labels=[("Servo and latch feedback",(-37,15,95)),
            ("Knock pickup and reed",(20,7,83)),("Display ribbon and two-pin power",(-8,29,-48)),
            ("Covered cable route",(0,70,-79)),("Servo driver",(-18,158,-78)),
            ("USB microphone and speaker",(38,148,-73)),("Pi 4 Model B and passive heatsink",(-19,150,-103)),
            ("Underside power entry",(37,170,-115))]
    for i,(label,p) in enumerate(labels,1):
        uv=world_to_camera_view(scene,cam,Vector(p))
        x,y=uv.x*940,108+(1-uv.y)*835
        svg.extend([f'<circle cx="{x:.1f}" cy="{y:.1f}" r="12" fill="#143c32" stroke="#fff" stroke-width="2"/>',
                    f'<text x="{x:.1f}" y="{y+5:.1f}" font-size="14" fill="white" text-anchor="middle">{i}</text>',
                    f'<text x="975" y="{120+i*43}" font-size="19">{i}. {escape(label)}</text>'])
    svg.append('<text x="975" y="595" font-size="22">Cable colors in this model</text>')
    for i,(color,label) in enumerate([("#dba230","Display ribbon"),("#b64338","Power / servo"),("#7c538e","I²C"),("#298770","Sensor looms"),("#343c3d","USB / returns")]):
        y=635+35*i
        svg.append(f'<path d="M975 {y-6}h38" stroke="{color}" stroke-width="6"/><text x="1028" y="{y}" font-size="17">{label}</text>')
    svg.append('</g></svg>')
    (out/"wiring-cutaway.svg").write_text("\n".join(svg),encoding="utf-8")


def frame_elevation(scene, out):
    """Dimension orthographic renders of the actual printable door, without scenery."""
    scene.frame_set(1)
    visible = {"door-leaf","door-frame","frame-back","door-sill",
               "door-strike","inner-door-tap-panel","tap-panel-backing"}
    for obj in scene.objects:
        if obj.type in {"MESH","CURVE"}:
            obj.hide_render = obj.name not in visible
    scene.render.resolution_x, scene.render.resolution_y = 340,520
    scene.render.film_transparent = True
    cam = scene.camera
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 220
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="850" height="720" viewBox="0 0 850 720">',
           '<rect width="850" height="720" fill="#f6f4ee"/><g font-family="Segoe UI,Arial,sans-serif" fill="#203c34">',
           '<text x="42" y="48" font-size="29">Door and integrated display frame</text>',
           '<text x="42" y="78" font-size="16">Installed elevations  /  millimeters</text>']
    with TemporaryDirectory() as tmp:
        path = Path(tmp) / "view.png"
        for left,eye,target in [(90,(0,-600,10.44),(0,0,10.44)),(470,(600,19,10.44),(0,19,10.44))]:
            cam.location = eye
            cam.rotation_euler = (Vector(target)-cam.location).to_track_quat("-Z","Y").to_euler()
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True)
            data = base64.b64encode(path.read_bytes()).decode()
            svg.append(f'<image x="{left}" y="111" width="340" height="520" href="data:image/png;base64,{data}"/>')
    # At this scale, 520 drawing units correspond to 220 mm. Heights exclude the buried tongue.
    svg.extend(['<g fill="none" stroke="#54776c" stroke-width="1.5">',
        '<path d="M127.6 134v-23m264.8 23v-23m-264.8 7h264.8M119 138.8H97m22 451.4H97m8-451.4v451.4"/>',
        '<path d="M586.8 134v-23m106.4 23v-23m-106.4 7h106.4"/></g>',
        '<g text-anchor="middle" font-size="16"><text x="260" y="109">112</text>',
        '<text transform="translate(97 365) rotate(-90)">191</text><text x="640" y="109">45</text>',
        '<text x="260" y="638">Front</text><text x="640" y="638">Hinge side</text></g>',
        '<path d="M42 660H808" stroke="#ced4c8"/>',
        '<text x="42" y="692" font-size="16">Leaf face  97 × 180</text><text x="286" y="692" font-size="16">Screen opening  80 × 143</text>',
        '<text x="594" y="692" font-size="16">Sill height  5.5</text></g></svg>'])
    (out/"frame-dimensions.svg").write_text("\n".join(svg),encoding="utf-8")
