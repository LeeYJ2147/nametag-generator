# Blender 2.93 product shots of the use-case tags.
# blender -b -P scene.py -- <scene> <out.png> [preview]
# 1 Blender unit = 1 cm. The tag faces are the real renders in docs/usecases/tags.
import bpy, math, os, sys, random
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


def lights(sun_dir=(-35, 40), sun=3.0, angle=18, world='#f2f2f2', world_strength=0.3, color='#ffffff'):
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = hexrgb(world)
    bg.inputs['Strength'].default_value = world_strength
    ld = bpy.data.lights.new('sun', 'SUN')
    ld.energy = sun
    ld.angle = math.radians(angle)
    ld.color = hexrgb(color)[:3]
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
    # Blender sizes the aperture as if 1 unit were 1 m; the scene is in cm, so scale the f-number with it
    cd.dof.aperture_fstop = fstop * sc.unit_settings.scale_length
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


def plane(name, w, h, loc, mat, rot=(0, 0, 0)):
    """flat rectangle centred on loc, lying in XY before rot"""
    v = [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)]
    ob = mesh_obj(name, v, [(0, 1, 2, 3)], mats=(mat,))
    return place(ob, loc, rot)


def textured(name, base, dark, scale=(1, 1, 1), noise=3.0, bump=0.15, rough=0.6, sheen=0.0):
    """base colour broken up by stretched noise: wood grain when scale is long in one axis, slate or linen otherwise"""
    m = principled(name, base, rough=rough, sheen=sheen)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = scale
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = noise
    nz.inputs['Detail'].default_value = 10
    nz.inputs['Distortion'].default_value = 0.6
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = hexrgb(dark)
    ramp.color_ramp.elements[1].color = hexrgb(base)
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[1].position = 0.65
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    bp.inputs['Distance'].default_value = 0.05
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    nt.links.new(nz.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def emission(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = hexrgb(color)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return m


def glass(name='glass'):
    return principled(name, '#ffffff', rough=0.0, trans=1.0, ior=1.45, spec=0.5)


def lathe(name, prof, mat, segs=72):
    """turn a (radius, z) profile around the Z axis: cups, glasses, candles"""
    verts, faces = [], []
    n = len(prof)
    for i in range(segs):
        a = 2 * math.pi * i / segs
        for r, z in prof:
            verts.append((max(r, 0.001) * math.cos(a), max(r, 0.001) * math.sin(a), z))
    for i in range(segs):
        k = (i + 1) % segs
        for j in range(n - 1):
            faces.append((i * n + j, k * n + j, k * n + j + 1, i * n + j + 1))
    ob = mesh_obj(name, verts, faces, mats=(mat,))
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.data.transform(Matrix.Translation((0, 0, 0.03)))
    return ob


def mug(loc, color='#f2efea', coffee=True):
    m = principled('mug', color, rough=0.25)
    ob = lathe('mug', [(0, 0), (3.9, 0), (4.2, 0.4), (4.2, 9.0), (4.05, 9.2), (3.85, 9.0), (3.85, 0.9), (0, 0.9)], m)
    place(ob, loc)
    bpy.ops.mesh.primitive_torus_add(major_radius=2.3, minor_radius=0.5, location=(loc[0] + 4.6, loc[1], loc[2] + 4.8),
                                     rotation=(math.radians(90), 0, 0))
    hd = bpy.context.active_object
    hd.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    if coffee:
        cylinder('coffee', 3.84, 0.1, (loc[0], loc[1], loc[2] + 7.6), principled('coffee', '#2a1a12', rough=0.08))
    return ob


def wine_glass(loc):
    prof = [(0, 0), (3.2, 0), (3.2, 0.15), (0.6, 0.45), (0.32, 1.2), (0.32, 8.0), (0.7, 8.7), (2.6, 9.8), (3.6, 12.2),
            (3.7, 15.0), (3.35, 18.6), (3.25, 18.6), (3.6, 15.0), (3.5, 12.3), (2.5, 10.0), (0.6, 9.1), (0, 9.0)]
    return place(lathe('wineglass', prof, glass()), loc)


def candle(loc, h=7.0, r=1.6):
    wax = principled('wax', '#f4ede2', rough=0.5, sheen=0.2)
    c = cylinder('candle', r, h, (loc[0], loc[1], loc[2] + h / 2), wax, bevel=0.15)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.35, location=(loc[0], loc[1], loc[2] + h + 0.7))
    f = bpy.context.active_object
    f.scale = (0.7, 0.7, 1.9)
    f.data.materials.append(emission('flame', '#ffb35c', 60))
    bpy.ops.object.shade_smooth()
    return c


def bokeh(n, xr, yr, zr, colors, rr, strength, seed=1):
    """small glowing balls far behind the focus plane: they turn into soft out-of-focus discs"""
    random.seed(seed)
    mats = [emission('bokeh%d' % i, c, strength) for i, c in enumerate(colors)]
    for i in range(n):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=random.uniform(*rr),
                                             location=(random.uniform(*xr), random.uniform(*yr), random.uniform(*zr)))
        bpy.context.active_object.data.materials.append(random.choice(mats))


def gradient_wall(y, z0, z1, low, high, strength=1.0, w=2000, h=1200):
    """a far, self-lit wall that fades from one colour at z0 to another at z1 (sky over grass, warm room light)"""
    m = bpy.data.materials.new('gradient')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Strength'].default_value = strength
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = z0
    mr.inputs['From Max'].default_value = z1
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = hexrgb(low)
    ramp.color_ramp.elements[1].color = hexrgb(high)
    nt.links.new(tc.outputs['Object'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    v = [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)]
    ob = mesh_obj('sky', v, [(0, 1, 2, 3)], mats=(m,))
    ob.location = (0, y, 0)
    return ob


def sleeved(img, w, h):
    """a card in its clear sleeve with the lanyard clip at the top, lying flat (top towards +Y); returns the group and the clip end"""
    e = bpy.data.objects.new('tag', None)
    sc.collection.objects.link(e)
    c = card(img, w, h)
    c.location = (0, 0, 0.1)
    c.parent = e
    s = holder(w, h, (0, 0, 0))
    s.location = (0, 0.7, 0.12)
    s.parent = e
    cl = clip((0, 0, 0), METAL)
    cl.location = (0, h / 2 + 1.3, 0.35)
    cl.parent = e
    return e, h / 2 + 1.3 + 2.2


def leaf_sprig(start, end, n, mat, size=1.3, seed=3):
    """a eucalyptus stem lying on the table: round leaves in pairs, smaller towards the tip"""
    random.seed(seed)
    a, b = Vector(start), Vector(end)
    d = (b - a)
    side = Vector((-d.y, d.x, 0)).normalized()
    stem = principled('stem', '#6f7f63', rough=0.6)
    ribbon([tuple(a), tuple(a + d * 0.5 + side * 0.6), tuple(b)], 0.18, (0, 0, 1), stem, thick=0.12)
    leafm = mat
    for i in range(n):
        t = (i + 0.5) / n
        p = a + d * t + side * 0.6 * math.sin(t * math.pi)
        r = size * (1.05 - 0.55 * t)
        for sgn in (-1, 1):
            q = p + side * sgn * r * 0.9 + d.normalized() * random.uniform(-0.3, 0.3)
            bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=r, depth=0.02, location=(q.x, q.y, 0.12 + r * 0.12))
            lf = bpy.context.active_object
            lf.rotation_euler = (sgn * math.radians(random.uniform(4, 12)), math.radians(random.uniform(-8, 8)), 0)
            lf.data.materials.append(leafm)
            bpy.ops.object.shade_smooth()


def whistle(loc, rot_z, mat):
    e = bpy.data.objects.new('whistle', None)
    sc.collection.objects.link(e)
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=1.15, depth=1.5, location=(0, 0, 1.15), rotation=(math.radians(90), 0, 0))
    body = bpy.context.active_object
    bv = body.modifiers.new('bevel', 'BEVEL')
    bv.width = 0.25
    bv.segments = 4
    body.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    body.parent = e
    mouth = box('mouth', (2.6, 1.2, 0.6), (0, 0, 0), mat, bevel=0.22)
    mouth.parent = e
    mouth.location = (1.7, 0, 2.0)
    hole = box('hole', (0.6, 1.22, 0.4), (0, 0, 0), principled('dark', '#1b1b1b', rough=0.6))
    hole.parent = e
    hole.location = (0.55, 0, 2.15)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.5, minor_radius=0.1, location=(-1.35, 0, 1.6), rotation=(math.radians(90), 0, 0))
    ring = bpy.context.active_object
    ring.data.materials.append(METAL)
    ring.parent = e
    return place(e, loc, (0, 0, rot_z))


# ------------------------------------------------------------------------------------------------
# Each scene gets its own camera idea, so the six pictures do not read as one setup repeated:
#   meeting     eye level on a wooden table, window light from the side, the room glowing behind
#   conference  45 degrees down on a bright desk, front and back side by side
#   onboarding  straight-down flat lay of a first-day desk, crisp sun shadows
#   kids        the tag hanging on its lanyard against a sunny park, out of focus
#   sports      low-key: the tag and a whistle on dark slate, the lanyard curling away
#   wedding     close and low at a candle-lit place setting, eucalyptus in front
def s_meeting():
    wood = textured('table', '#b48d63', '#9a7350', scale=(0.12, 1.4, 1.4), noise=2.2, bump=0.04, rough=0.42)
    box('table', (400, 260, 3), (0, 100, -1.5), wood)
    plane('wall', 800, 300, (0, 300, 120), principled('wall', '#4a3d33', rough=0.9), rot=(90, 0, 0))
    bokeh(30, (-170, 170), (230, 285), (6, 48), ['#ffd59a', '#fff0d2', '#ffc27a'], (1.2, 2.8), 14, seed=4)
    place(tent('1-meeting.png', 21, 7), (3, 0, 0), (0, 0, -24))
    place(tent('1-meeting.png', 21, 7), (40, 70, 0), (0, 0, -24))
    mug((-30, 48, 0))
    leather = principled('notebook', '#2c3340', rough=0.55)
    box('notebook', (14, 20, 1.3), (-25, -6, 0.65), leather, bevel=0.2, rot=(0, 0, 12))
    pen = principled('pen', '#c9ccd1', rough=0.2, metal=1.0)
    p = cylinder('pen', 0.42, 13.5, (-22.5, -7, 1.75), pen, bevel=0.1)
    p.rotation_euler = (0, math.radians(90), math.radians(78))
    lights(sun_dir=(-72, 22), sun=4.2, angle=6, world='#2e2a26', world_strength=0.25, color='#ffe4c2')
    area((30, -60, 30), (3, 0, 4), 60, 9000, color='#fff6ec')
    camera(at_elev((1, 4, 4.2), 64, 8, az=10), (1, 4, 4.2), lens=60, fstop=1.8, focus=(2.2, -1.6, 3.4))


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
    camera(at_elev((1.5, 3.5, 0), 50, 55), (1.5, 4, 0), lens=60, fstop=22, focus=(0, 1, 0))


def s_onboarding():
    paper = textured('surface', '#ece6dc', '#ddd5c8', scale=(1, 1, 1), noise=0.9, bump=0.05, rough=0.85)
    plane('surface', 300, 300, (0, 0, 0), paper)
    tag, tip = sleeved('3-onboarding.png', 10.5, 15)
    coral = principled('lanyard', '#e07a5f', rough=0.85, sheen=0.4)
    r = ribbon([(0, tip - 0.3, 0.12), (0.4, tip + 4, 0.1), (5, tip + 8, 0.1), (13, tip + 7, 0.1), (17, tip + 1, 0.1),
                (14, tip - 6, 0.1), (8, tip - 8, 0.1), (3, tip - 3, 0.18), (1, tip + 5, 0.3), (-6, tip + 14, 0.1), (-14, tip + 30, 0.1)],
               1.3, (0, 0, 1), coral, thick=0.05)
    r.parent = tag
    place(tag, (-7, -3, 0), (0, 0, 9))
    navy = principled('notebook', '#1b2538', rough=0.55)
    box('notebook', (15, 21, 1.4), (17, 2, 0.7), navy, bevel=0.15, rot=(0, 0, -11))
    box('band', (0.6, 21.1, 1.5), (21.5, 1.2, 0.72), principled('band', '#e07a5f', rough=0.6), rot=(0, 0, -11))
    pen = principled('pen', '#f4f2ee', rough=0.3)
    p = cylinder('pen', 0.45, 14, (12, -15, 0.45), pen, bevel=0.1)
    p.rotation_euler = (0, math.radians(90), math.radians(28))
    mug((-27, 17, 0), color='#ffffff')
    note = principled('sticky', '#f3d56a', rough=0.75)
    box('sticky', (7.6, 7.6, 0.5), (24, -18, 0.25), note, rot=(0, 0, 16))
    alu = principled('laptop', '#b9bcc2', rough=0.35, metal=0.8)
    box('laptop', (34, 24, 1.6), (-34, -27, 0.8), alu, bevel=0.6, rot=(0, 0, 14))
    lights(sun_dir=(-38, 52), sun=4.6, angle=1.5, world='#f3efe8', world_strength=0.55, color='#fff6ea')
    camera((-2, -1, 84), (-2, -0.99, 0), lens=50, fstop=8.0, focus=(0, 0, 0.2))


def s_kids():
    z = 40
    gradient_wall(700, z - 60, z + 120, '#6e9c3e', '#cfe8c0', strength=1.7)
    bokeh(22, (-220, 240), (420, 650), (z - 40, z + 160), ['#a9cf63', '#7fae45', '#d6e98f'], (10, 18), 1.6, seed=5)
    bokeh(36, (-200, 220), (260, 520), (z - 30, z + 150), ['#ffe7a0', '#fff6d8', '#e9f59a'], (1.5, 3.5), 9, seed=7)
    e = bpy.data.objects.new('tag', None)
    sc.collection.objects.link(e)
    w, h = 6, 9
    c = card('4-kids.png', w, h)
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
    mat = principled('lanyard', '#7fbde6', rough=0.85, sheen=0.4)
    for sx in (-1, 1):
        r = ribbon([(sx * 0.35, -0.2, top), (sx * 2.2, 0.6, top + 10), (sx * 6.5, 2.0, top + 40)], 1.4, (0, -1, 0), mat)
        r.parent = e
    e.location = (0, 0, z)
    e.rotation_euler = (math.radians(4), math.radians(-4), math.radians(-16))
    lights(sun_dir=(158, 28), sun=3.6, angle=4, world='#dfeaf2', world_strength=0.5, color='#ffe2b4')
    area((-30, -55, z + 22), (0, 0, z), 70, 110000, color='#fffaf2')
    camera((-8, -46, z - 3), (-3.5, 0, z + 1.6), lens=85, fstop=2.0, focus=(0, -0.2, z))


def s_sports():
    slate = textured('slate', '#30343a', '#272a2f', scale=(1, 1, 1), noise=0.7, bump=0.1, rough=0.7)
    plane('floor', 400, 400, (0, 0, 0), slate)
    tag, tip = sleeved('5-sports.png', 7, 10)
    blue = principled('lanyard', '#2453b3', rough=0.8, sheen=0.4)
    r = ribbon([(0, tip - 0.3, 0.12), (0.2, tip + 3, 0.1), (3, tip + 7, 0.1), (11, tip + 8, 0.1), (17, tip + 3, 0.1), (19, tip - 6, 0.1),
                (15, tip - 13, 0.1), (22, tip - 18, 0.1), (32, tip - 14, 0.1), (40, tip - 2, 0.1), (46, tip + 16, 0.1)],
               1.5, (0, 0, 1), blue, thick=0.05)
    r.parent = tag
    place(tag, (-8, 0, 0), (0, 0, 14))
    whistle((7, -8, 0), 32, principled('whistle', '#f2c230', rough=0.25, spec=0.6))
    lights(sun_dir=(-60, 30), sun=7.0, angle=2, world='#15171a', world_strength=0.06, color='#fff3e3')
    area((40, 30, 50), (0, 0, 0), 40, 2500, color='#cfe0ff')
    camera(at_elev((0, 3, 0), 50, 36, az=-16), (0, 3, 0), lens=55, fstop=5.0, focus=(-7.4, -2.4, 0.2))


def s_wedding():
    linen = textured('linen', '#f2ece2', '#e4dccf', scale=(6, 6, 6), noise=8.0, bump=0.12, rough=0.9, sheen=0.5)
    box('cloth', (300, 200, 2), (0, 80, -1), linen)
    plane('wall', 800, 300, (0, 320, 120), principled('wall', '#5b4838', rough=0.9), rot=(90, 0, 0))
    bokeh(24, (-170, 170), (220, 300), (6, 40), ['#ffcf8a', '#ffe6bf', '#ffb870'], (0.9, 1.8), 22, seed=11)
    plate = principled('plate', '#fbfbfa', rough=0.12, spec=0.6)
    cylinder('plate', 13, 1.0, (-8, 22, 0.5), plate, bevel=0.45)
    place(tent('6-wedding.png', 9, 5.5, lean=18), (-1.5, 0, 0), (0, 0, 10))
    leaf_sprig((-15, -10, 0), (4, -5.5, 0), 9, principled('eucalyptus', '#9fb4a6', rough=0.5, sheen=0.4), size=0.95)
    wine_glass((17, 32, 0))
    candle((-17, 30, 0))
    candle((24, 46, 0), h=10)
    lights(sun_dir=(150, 26), sun=1.6, angle=10, world='#3a2e25', world_strength=0.3, color='#ffd9a8')
    area((-35, -45, 30), (0, 0, 2.5), 60, 14000, color='#fff1e0')
    camera(at_elev((2.5, 4, 3.6), 50, 9, az=-10), (2.5, 4, 3.6), lens=70, fstop=3.2, focus=(-1.5, -1.6, 2.4))


globals()['s_' + SCENE]()
bpy.ops.render.render(write_still=True)
