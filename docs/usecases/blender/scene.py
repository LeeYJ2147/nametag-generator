# Blender 2.93 product shots of the use-case tags.
# blender -b -P scene.py -- <scene> <out.png> [preview]
# 1 Blender unit = 1 cm. The tag faces are the real renders in docs/usecases/tags.
import bpy, math, os, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
SCENE, OUT = argv[0], argv[1]
PREVIEW = len(argv) > 2 and argv[2] == 'preview'
TAGS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tags', '')

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.scale_length = 0.01
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 24 if PREVIEW else 160
sc.cycles.use_adaptive_sampling = True
sc.cycles.use_denoising = True
sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.max_bounces = 8
sc.cycles.transmission_bounces = 8
sc.cycles.caustics_reflective = False
sc.cycles.caustics_refractive = False
sc.render.resolution_x, sc.render.resolution_y = (800, 600) if PREVIEW else (1600, 1200)
sc.render.film_transparent = False
sc.view_settings.view_transform = 'Filmic'
sc.view_settings.look = 'Medium High Contrast'
sc.view_settings.exposure = -0.1
sc.render.image_settings.file_format = 'PNG'
sc.render.filepath = OUT


def hexrgb(h, a=1.0):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, a)


def principled(name, color, rough=0.5, metal=0.0, spec=0.5, trans=0.0, ior=1.45, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hexrgb(color) if isinstance(color, str) else color
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Specular'].default_value = spec
    b.inputs['Transmission'].default_value = trans
    b.inputs['IOR'].default_value = ior
    b.inputs['Sheen'].default_value = sheen
    return m


def image_mat(path, rough=0.55):
    m = principled('print', '#ffffff', rough=rough, spec=0.3)
    nt = m.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(path)
    tex.interpolation = 'Cubic'
    nt.links.new(tex.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def clear_plastic():
    # clear sleeve: glass for camera rays, see-through for shadows so the tag under it is not darkened
    m = bpy.data.materials.new('plastic')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    glass = nt.nodes.new('ShaderNodeBsdfPrincipled')
    glass.inputs['Base Color'].default_value = (1, 1, 1, 1)
    glass.inputs['Transmission'].default_value = 1.0
    glass.inputs['Roughness'].default_value = 0.04
    glass.inputs['IOR'].default_value = 1.12
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    lp = nt.nodes.new('ShaderNodeLightPath')
    mix = nt.nodes.new('ShaderNodeMixShader')
    see = nt.nodes.new('ShaderNodeMixShader')
    see.inputs['Fac'].default_value = 0.4
    nt.links.new(glass.outputs['BSDF'], see.inputs[1])
    nt.links.new(tr.outputs['BSDF'], see.inputs[2])
    nt.links.new(lp.outputs['Is Shadow Ray'], mix.inputs['Fac'])
    nt.links.new(see.outputs['Shader'], mix.inputs[1])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m


def mesh_obj(name, verts, faces, uvs=None, mats=()):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    if uvs:
        uv = me.uv_layers.new()
        i = 0
        for poly in me.polygons:
            for li in poly.loop_indices:
                uv.data[li].uv = uvs[me.loops[li].vertex_index]
    me.update()
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    for m in mats:
        ob.data.materials.append(m)
    return ob


PAPER = None


def card(img, w, h, thick=0.035, rough=0.55):
    """flat printed card lying in XY (image top towards +Y), centred on the origin, with white cut edges"""
    global PAPER
    PAPER = PAPER or principled('paper-edge', '#f4f2ee', rough=0.7)
    v = [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)]
    ob = mesh_obj('card', v, [(0, 1, 2, 3)], uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], mats=(image_mat(TAGS + img, rough), PAPER))
    s = ob.modifiers.new('thick', 'SOLIDIFY')
    s.thickness = thick
    s.offset = -1
    s.material_offset_rim = 1
    return ob


def box(name, size, loc, mat, bevel=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=[math.radians(a) for a in rot])
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = ob.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = 4
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def cylinder(name, r, h, loc, mat, bevel=0.0, verts=96):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    if bevel:
        b = ob.modifiers.new('bevel', 'BEVEL')
        b.width = bevel
        b.segments = 4
        b.limit_method = 'ANGLE'
    ob.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    ob.data.use_auto_smooth = True
    ob.data.auto_smooth_angle = math.radians(40)
    return ob


def catmull(pts, n=24, closed=False):
    P = [Vector(p) for p in pts]
    if closed:
        P = [P[-1]] + P + [P[0], P[1]]
    else:
        P = [P[0]] + P + [P[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-2])
    return out


def ribbon(pts, width, up, mat, closed=False, thick=0.04):
    """a flat strap (the lanyard) following pts; 'up' is the strap's face normal"""
    path = catmull(pts, closed=closed)
    up = Vector(up).normalized()
    verts, faces = [], []
    for i, p in enumerate(path):
        a = path[max(i - 1, 0)]
        b = path[min(i + 1, len(path) - 1)]
        t = (b - a).normalized()
        side = t.cross(up).normalized() * (width / 2)
        verts += [tuple(p - side), tuple(p + side)]
        if i:
            j = 2 * i
            faces.append((j - 2, j - 1, j + 1, j))
    ob = mesh_obj('strap', verts, faces, mats=(mat,))
    s = ob.modifiers.new('thick', 'SOLIDIFY')
    s.thickness = thick
    s.offset = 0
    return ob


def holder(w, h, loc, rot_z=0.0, standing=False):
    """clear sleeve slightly bigger than the card, with a slot strip at the top"""
    ob = box('sleeve', (w + 0.8, h + 2.0, 0.14), (0, 0.6, 0.0), clear_plastic(), bevel=0.05)
    # welded edges: a faint white rim so the sleeve reads as a sleeve
    rim = bpy.data.materials.get('rim') or principled('rim', '#ffffff', rough=0.3, trans=0.35, ior=1.3)
    W, H, k = w + 0.8, h + 2.0, 0.22
    for name, sx, sy, x, y in (('l', k, H, -W / 2 + k / 2, 0), ('r', k, H, W / 2 - k / 2, 0), ('t', W, k, 0, H / 2 - k / 2), ('b', W, k, 0, -H / 2 + k / 2)):
        bar = box('rim' + name, (sx, sy, 0.16), (0, 0, 0), rim)
        bar.parent = ob
        bar.location = (x, y, 0)
    slot = box('slot', (1.8, 0.35, 0.18), (0, 0, 0), principled('slot', '#6b7280', rough=0.5), bevel=0.15)
    slot.parent = ob
    slot.location = (0, h / 2 + 0.9 - 0.6, 0)
    return ob


def clip(loc, mat, up=(0, 0, 1)):
    """lobster clip + a split ring, pointing along +Y in its own frame"""
    parts = []
    bpy.ops.mesh.primitive_torus_add(major_radius=0.32, minor_radius=0.06, location=(0, 0, 0))
    ring = bpy.context.active_object
    ring.rotation_euler = (math.radians(90), 0, 0)
    parts.append(ring)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.3, location=(0, 0.9, 0))
    body = bpy.context.active_object
    body.scale = (0.7, 1.6, 0.45)
    parts.append(body)
    cylinder('crimp', 0.32, 0.6, (0, 2.0, 0), mat).rotation_euler = (math.radians(90), 0, 0)
    parts.append(bpy.context.active_object)
    for p in parts:
        if not p.data.materials:
            p.data.materials.append(mat)
        bpy.context.view_layer.objects.active = p
        bpy.ops.object.shade_smooth()
    empty = bpy.data.objects.new('clip', None)
    sc.collection.objects.link(empty)
    for p in parts:
        p.parent = empty
    empty.location = loc
    return empty


def cove(color, depth=20, radius=18, wall=80, width=240, y0=-120):
    """seamless studio sweep: floor towards the camera, curving up into a wall behind"""
    prof = [(y0, 0.0), (depth, 0.0)]
    for k in range(1, 25):
        a = k / 24 * math.pi / 2
        prof.append((depth + math.sin(a) * radius, radius - math.cos(a) * radius))
    prof.append((depth + radius, wall))
    verts, faces = [], []
    for x in (-width / 2, width / 2):
        for y, z in prof:
            verts.append((x, y, z))
    n = len(prof)
    for i in range(n - 1):
        faces.append((i, i + 1, n + i + 1, n + i))
    ob = mesh_obj('cove', verts, faces, mats=(principled('backdrop', color, rough=0.85, spec=0.2),))
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def lights(sun_dir=(-35, 40), sun=3.0, angle=18, world='#f2f2f2', world_strength=0.3):
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = hexrgb(world)
    bg.inputs['Strength'].default_value = world_strength
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = sun
    ld.angle = math.radians(angle)
    lo = bpy.data.objects.new('sun', ld)
    sc.collection.objects.link(lo)
    az, el = map(math.radians, sun_dir)
    lo.rotation_euler = (math.radians(90) - el, 0, az)
    return lo


def area(loc, target, size, power, color='#ffffff'):
    ld = bpy.data.lights.new('area', 'AREA')
    ld.shape = 'DISK'
    ld.size = size
    ld.energy = power
    ld.color = hexrgb(color)[:3]
    lo = bpy.data.objects.new('area', ld)
    sc.collection.objects.link(lo)
    lo.location = loc
    d = Vector(target) - Vector(loc)
    lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return lo


def camera(loc, target, lens=70, fstop=4.0, focus=None):
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    cd.sensor_width = 36
    co = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(co)
    co.location = loc
    d = Vector(target) - Vector(loc)
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = fstop
    cd.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
    sc.camera = co
    return co


def place(ob, loc=(0, 0, 0), rot=(0, 0, 0)):
    ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    return ob


def at_elev(target, dist, elev, az=0.0):
    e, a = math.radians(elev), math.radians(az)
    t = Vector(target)
    return tuple(t + Vector((math.sin(a) * math.cos(e) * dist, -math.cos(a) * math.cos(e) * dist, math.sin(e) * dist)))


METAL = principled('metal', '#c9ccd1', rough=0.22, metal=1.0)


def tent(img, w, h, lean=22, back_img=None):
    """folded table card standing on the floor, front face towards -Y"""
    a = math.radians(lean)
    ofs, top = h * math.sin(a), h * math.cos(a)
    global PAPER
    PAPER = PAPER or principled('paper-edge', '#f4f2ee', rough=0.7)
    front = mesh_obj('front', [(-w / 2, -ofs, 0), (w / 2, -ofs, 0), (w / 2, 0, top), (-w / 2, 0, top)], [(0, 1, 2, 3)],
                     uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], mats=(image_mat(TAGS + img), PAPER))
    back = mesh_obj('back', [(w / 2, ofs, 0), (-w / 2, ofs, 0), (-w / 2, 0, top), (w / 2, 0, top)], [(0, 1, 2, 3)],
                    uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], mats=(image_mat(TAGS + (back_img or img)), PAPER))
    for ob in (front, back):
        s = ob.modifiers.new('thick', 'SOLIDIFY')
        s.thickness = 0.04
        s.offset = -1
        s.material_offset_rim = 1
    e = bpy.data.objects.new('tent', None)
    sc.collection.objects.link(e)
    front.parent = e
    back.parent = e
    return e


# ------------------------------------------------------------------------------------------------
def s_meeting():
    cove('#d9cfc1', depth=60, radius=30)
    wood = principled('table', '#d9c4a5', rough=0.45, spec=0.4)
    box('table', (200, 70, 3), (0, 20, -1.5), wood)
    place(tent('1-meeting.png', 21, 7), (0, 0, 0), (0, 0, 8))
    place(tent('1-meeting.png', 21, 7), (46, 46, 0), (0, 0, 38))
    place(tent('1-meeting.png', 21, 7), (96, 92, 0), (0, 0, 38))
    note = principled('note', '#fbfbf9', rough=0.8)
    box('pad', (11, 15, 0.6), (17, -14, 0.3), note, bevel=0.08, rot=(0, 0, -14))
    pen = principled('pen', '#1d1f24', rough=0.3)
    c = cylinder('pen', 0.45, 13, (24, -12, 0.45), pen, bevel=0.1)
    c.rotation_euler = (0, math.radians(90), math.radians(28))
    lights(sun_dir=(-40, 32), sun=3.2, angle=12)
    area((-40, -60, 60), (0, 0, 3), 80, 50000)
    camera(at_elev((5, 0, 4.5), 64, 14, az=-14), (5, 0, 3.6), lens=70, fstop=1.4, focus=(0, -1.3, 3.5))


def s_conference():
    cove('#cdd5df', depth=40)
    navy = principled('lanyard', '#22324f', rough=0.85, sheen=0.4)
    for img, x, y, rz in (('2-conference.png', -4.8, 0, 4), ('2-conference-back.png', 5.2, -0.6, -3)):
        e = bpy.data.objects.new('tag', None)
        sc.collection.objects.link(e)
        c = card(img, 7, 10)
        c.location = (0, 0, 0.1)
        c.parent = e
        s = holder(7, 10, (0, 0, 0))
        s.location = (0, 0.7, 0.12)
        s.parent = e
        place(e, (x, y, 0), (0, 0, rz))
    # one lanyard, its clip on the left tag, looping off to the right
    cl = clip((0, 0, 0), METAL)
    place(cl, (-5.6, 6.6, 0.35), (0, 0, 8))
    ribbon([(-5.9, 8.8, 0.1), (-6.6, 13, 0.1), (-3, 19, 0.1), (6, 25, 0.1), (21, 25, 0.1), (29, 16, 0.1), (24, 9.5, 0.1),
            (12, 10.2, 0.1), (2, 10.6, 0.1), (-5.4, 8.8, 0.12)], 1.2, (0, 0, 1), navy, thick=0.05)
    lights(sun_dir=(-30, 50), sun=3.0, angle=7)
    area((-30, -40, 70), (2, 6, 0), 90, 40000)
    camera(at_elev((1.5, 3.5, 0), 50, 55), (1.5, 4, 0), lens=60, fstop=2.8, focus=(0, 1, 0))


def s_onboarding():
    cove('#d4cdc2', depth=40)
    desk = principled('desk', '#4a3a2e', rough=0.5, spec=0.4)
    box('desk', (200, 90, 3), (0, 10, -1.5), desk)
    kit = principled('kit', '#bdb6aa', rough=0.75)
    box('kit', (26, 20, 5), (0, 0, 2.5), kit, bevel=0.25, rot=(0, 0, -8))
    c = card('3-onboarding.png', 10.5, 15)
    place(c, (0.5, 0, 5.02), (0, 0, -14))
    mug = principled('mug', '#f2efea', rough=0.25)
    cylinder('mug', 4.2, 9, (21, 17, 4.5), mug, bevel=0.3)
    cylinder('coffee', 3.75, 0.2, (21, 17, 8.3), principled('coffee', '#2a1a12', rough=0.15))
    bpy.ops.mesh.primitive_torus_add(major_radius=2.2, minor_radius=0.5, location=(25.6, 17, 4.8), rotation=(math.radians(90), 0, 0))
    hd = bpy.context.active_object
    hd.data.materials.append(mug)
    bpy.ops.object.shade_smooth()
    note = principled('book', '#ecebe7', rough=0.6)
    box('book', (15, 21, 1.6), (31, -6, 0.8), note, bevel=0.1, rot=(0, 0, 10))
    lights(sun_dir=(-35, 45), sun=3.4, angle=10, world='#efe9e2')
    area((-50, -30, 70), (0, 0, 5), 90, 35000)
    camera(at_elev((3, 1, 4), 66, 50, az=-6), (3, 1.5, 4), lens=60, fstop=3.0, focus=(0.5, 0, 5))


def hanging(img, w, h, lanyard, wallc, floor_gap=40, tilt=6):
    """a tag in its sleeve hanging from a lanyard in front of a plain wall"""
    cove(wallc, depth=10, radius=10, y0=-120)
    e = bpy.data.objects.new('tag', None)
    sc.collection.objects.link(e)
    c = card(img, w, h)
    c.rotation_euler = (math.radians(90), 0, 0)
    c.location = (0, -0.1, 0)
    c.parent = e
    s = holder(w, h, (0, 0, 0))
    s.rotation_euler = (math.radians(90), 0, 0)
    s.location = (0, -0.12, 0.7)
    s.parent = e
    cl = clip((0, 0, 0), METAL)
    cl.rotation_euler = (math.radians(90), 0, 0)
    cl.location = (0, -0.2, h / 2 + 0.9)
    cl.parent = e
    top = h / 2 + 3.0
    mat = principled('lanyard', lanyard, rough=0.85, sheen=0.4)
    for sx in (-1, 1):
        r = ribbon([(sx * 0.35, -0.2, top), (sx * 2.0, 0.1, top + 10), (sx * 5.5, 0.6, top + 40)], 1.4, (0, -1, 0), mat)
        r.parent = e
    place(e, (0, 0, floor_gap), (0, 0, tilt))
    e.rotation_euler = (0, math.radians(-3), math.radians(tilt))
    lights(sun_dir=(-35, 38), sun=3.0, angle=16)
    area((-40, -60, floor_gap + 40), (0, 0, floor_gap), 90, 45000)
    camera((0, -50, floor_gap + 4), (0, 0, floor_gap + 2), lens=85, fstop=2.8, focus=(0, -0.2, floor_gap))


def s_kids():
    hanging('4-kids.png', 6, 9, '#8fc3e6', '#ecdcc2', tilt=-5)


def s_sports():
    hanging('5-sports.png', 7, 10, '#2453b3', '#cbd6e4', tilt=6)


def s_wedding():
    cove('#e3dbcf', depth=50, radius=25)
    cloth = principled('cloth', '#f6f4ef', rough=0.9, sheen=0.5)
    box('cloth', (200, 90, 2), (0, 15, -1), cloth)
    plate = principled('plate', '#fbfbfa', rough=0.12, spec=0.6)
    cylinder('plate', 13, 1.0, (0, 0, 0.5), plate, bevel=0.45)
    cylinder('plate2', 13, 1.0, (-34, 34, 0.5), plate, bevel=0.45)
    place(tent('6-wedding.png', 9, 5.5, lean=18), (0, -1.0, 1.0), (0, 0, -6))

    for x in (-17.5, 17.5, 20):
        pass
    cylinder('fork', 0.25, 18, (-17, 0, 0.25), METAL).rotation_euler = (math.radians(90), 0, 0)
    cylinder('knife', 0.25, 20, (17, 0, 0.25), METAL).rotation_euler = (math.radians(90), 0, 0)
    lights(sun_dir=(-40, 35), sun=2.8, angle=20, world='#f6efe6')
    area((-40, -50, 50), (0, 0, 3), 90, 40000, color='#fff3e6')
    camera(at_elev((0, 0, 3), 44, 22, az=-8), (0, 0.5, 3.2), lens=70, fstop=2.0, focus=(0, -1.5, 3))


globals()['s_' + SCENE]()
bpy.ops.render.render(write_still=True)
