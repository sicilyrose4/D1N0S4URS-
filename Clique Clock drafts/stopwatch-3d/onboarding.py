# Onboarding style options: sports gear + rocks, lit like the alarm (low warm side sun, dark).
# Run: Blender -b --factory-startup --disable-autoexec -P onboarding.py -- STYLE   (STYLE = A | B | C)
#   A pedestals: whistle and basketball each resting on a boulder (the Coach / Player pick)
#   B ridge:     same pair floating over rock shards, sunrise glow behind a ridge (matches the alarm)
#   C flatlay:   all the gear laid out on a basalt slab among stones, seen from above
# Gear: Poly Haven CC0 scans (assets/polyhaven) + a basketball and coach whistle modeled here.
import bpy, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
PH = os.path.join(HERE, "..", "assets", "polyhaven")
STYLE = sys.argv[-1] if sys.argv[-1] in ("A", "B", "C", "W2", "PW", "PB", "EXPORT") else "A"
scene = bpy.context.scene
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)

# ---------- helpers ----------
def append(asset, name):
    """Import a Poly Haven glTF (Blender 3.4 can't open their newer .blend files) and keep only `name`."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(PH, asset, "gltf", f"{asset}_2k.gltf"))
    new = [o for o in bpy.data.objects if o not in before]
    keep = next((o for o in new if o.name.startswith(name) and o.type == "MESH"), None) or next(o for o in new if o.type == "MESH")
    for o in new:
        if o is not keep:
            bpy.data.objects.remove(o)
    keep.parent = None
    keep.rotation_mode = "XYZ"
    keep["asset"] = asset   # glTF imports as quaternions, which would ignore rotation_euler
    keep.location = (0, 0, 0)
    return keep

def fit(o, size):
    """Scale so the largest dimension is `size`, and drop it so its lowest point sits at z=0."""
    bpy.context.view_layer.update()
    s = size / max(o.dimensions)
    o.scale = [v * s for v in o.scale]
    bpy.context.view_layer.update()
    zmin = min((o.matrix_world @ Vector(c)).z for c in o.bound_box)
    o.location.z -= zmin
    return o

def basalt(o, value=0.2):
    """Turn a tan sandstone scan into dark basalt: keep its detail, drop the color."""
    for m in o.data.materials:
        N, L = m.node_tree.nodes, m.node_tree.links
        b = next(n for n in N if n.type == "BSDF_PRINCIPLED")
        link = next(iter(b.inputs["Base Color"].links), None)
        if not link:
            continue
        hs = N.new("ShaderNodeHueSaturation")
        hs.inputs["Saturation"].default_value = 0.15
        hs.inputs["Value"].default_value = value
        L.new(link.from_socket, hs.inputs["Color"]); L.new(hs.outputs["Color"], b.inputs["Base Color"])
    return o

def drop(o, x, y, lift=0.0):
    """Rest o on whatever is below (x, y): ray cast down, sit its lowest point there."""
    bpy.context.view_layer.update()
    o.hide_set(True)
    hit, loc, *_ = scene.ray_cast(bpy.context.view_layer.depsgraph, Vector((x, y, 5)), Vector((0, 0, -1)))
    o.hide_set(False)
    bpy.context.view_layer.update()
    zmin = min((o.matrix_world @ Vector(c)).z for c in o.bound_box)
    o.location.x, o.location.y = x, y
    o.location.z += (loc.z if hit else 0) - zmin + lift
    return o

def mat(name, color, metallic=0.0, rough=0.5, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    b.inputs["Clearcoat"].default_value = coat
    return m

# ---------- basketball (modeled): pebbled leather, recessed black channels ----------
def basketball(r=0.12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=r)
    o = bpy.context.object
    o.name = "Basketball"
    for p in o.data.polygons:
        p.use_smooth = True
    m = bpy.data.materials.new("BasketballLeather")
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    co = N.new("ShaderNodeTexCoord").outputs["Object"]
    sep = N.new("ShaderNodeSeparateXYZ"); L.new(co, sep.inputs[0])
    def math_(op, a, bb=None):
        n = N.new("ShaderNodeMath"); n.operation = op
        (L.new(a, n.inputs[0]) if not isinstance(a, float) else n.inputs[0].__setattr__("default_value", a))
        if bb is not None:
            (L.new(bb, n.inputs[1]) if not isinstance(bb, float) else n.inputs[1].__setattr__("default_value", bb))
        return n.outputs[0]
    X, Y, Z = sep.outputs
    w = 0.0055  # channel half width, metres
    # Real ball: a "+" of two great circles (z=0 and x=0) centred on the front (-Y), and two curved seams
    # either side of it, "( + )", looping around the +/-X axis and bulging outward at the middle:
    # |x| = (0.68 - 0.30 z^2/r^2) r
    d_eq = math_("ABSOLUTE", Z)
    d_me = math_("ABSOLUTE", X)
    curve = math_("SUBTRACT", 0.68 * r, math_("MULTIPLY", math_("MULTIPLY", Z, Z), 0.30 / r))
    d_cu = math_("ABSOLUTE", math_("SUBTRACT", math_("ABSOLUTE", X), curve))
    d = math_("MINIMUM", math_("MINIMUM", d_eq, d_me), d_cu)
    seam = N.new("ShaderNodeMapRange")  # 1 in the channel, 0 on leather
    seam.inputs["From Min"].default_value, seam.inputs["From Max"].default_value = w, w * 0.45
    seam.clamp = True
    L.new(d, seam.inputs["Value"])
    seam = seam.outputs["Result"]
    vor = N.new("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = 430
    L.new(co, vor.inputs["Vector"])
    dome = N.new("ShaderNodeMapRange")   # raised pebbles: 1 at each cell centre, 0 at the edge
    dome.inputs["From Min"].default_value, dome.inputs["From Max"].default_value = 0.0, 0.55
    dome.inputs["To Min"].default_value, dome.inputs["To Max"].default_value = 1.0, 0.0
    dome.clamp = True
    L.new(vor.outputs["Distance"], dome.inputs["Value"])
    pebble = dome.outputs["Result"]
    c = N.new("ShaderNodeMixRGB")
    c.inputs["Color1"].default_value = (0.5, 0.115, 0.022, 1)   # deep orange-brown leather
    c.inputs["Color2"].default_value = (0.012, 0.01, 0.01, 1)   # black rubber channel
    L.new(seam, c.inputs["Fac"]); L.new(c.outputs["Color"], b.inputs["Base Color"])
    L.new(math_("SUBTRACT", 0.62, math_("MULTIPLY", pebble, 0.18)), b.inputs["Roughness"])   # pebble tops a touch shinier
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 1.0; bump.inputs["Distance"].default_value = 0.0035
    L.new(math_("SUBTRACT", math_("MULTIPLY", pebble, 0.35), math_("MULTIPLY", seam, 1.6)), bump.inputs["Height"])   # seams are recessed channels
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    o.data.materials.append(m)
    o.rotation_euler = (0.3, 0, 0.45)  # turn a little so the "( + )" reads in three quarters
    return o

# ---------- coach whistle (modeled): chrome barrel, mouthpiece, ring ----------
def whistle():
    chrome = mat("WhistleChrome", (0.86, 0.86, 0.88), metallic=1, rough=0.2)
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=0.0155, depth=0.021, rotation=(math.pi / 2, 0, 0))
    barrel = bpy.context.object
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.025, 0, 0.0075))
    mouth = bpy.context.object
    mouth.scale = (0.034, 0.017, 0.011)
    bpy.ops.object.transform_apply(scale=True)
    for v in mouth.data.vertices:          # taper toward the lips
        if v.co.x < -0.03:
            v.co.y *= 0.82
            v.co.z = 0.0075 + (v.co.z - 0.0075) * 0.62
    for o_ in (barrel, mouth):
        o_.select_set(True)
    bpy.context.view_layer.objects.active = barrel
    bpy.ops.object.join()
    w = bpy.context.object
    w.name = "Whistle"
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)  # bake the barrel's sideways turn
    rem = w.modifiers.new("Remesh", "REMESH"); rem.mode = "VOXEL"; rem.voxel_size = 0.0006
    bpy.ops.object.modifier_apply(modifier=rem.name)
    sm = w.modifiers.new("Smooth", "CORRECTIVE_SMOOTH"); sm.iterations = 6
    bpy.ops.object.modifier_apply(modifier=sm.name)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.005, 0, 0.0155))   # sound slot on top
    slot = bpy.context.object
    slot.scale = (0.009, 0.0135, 0.006)
    slot.rotation_euler.y = 0.35
    bm = w.modifiers.new("Slot", "BOOLEAN"); bm.object = slot; bm.operation = "DIFFERENCE"
    bpy.context.view_layer.objects.active = w
    bpy.ops.object.modifier_apply(modifier=bm.name)
    bpy.data.objects.remove(slot)
    for p in w.data.polygons:
        p.use_smooth = True
    w.data.use_auto_smooth = True
    w.data.auto_smooth_angle = math.radians(50)
    w.data.materials.append(chrome)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.0075, minor_radius=0.0014, location=(0.02, 0, 0.002),
                                     rotation=(math.pi / 2, 0, 0), major_segments=64, minor_segments=16)
    ring = bpy.context.object
    for p in ring.data.polygons:
        p.use_smooth = True
    ring.data.materials.append(chrome)
    ring.parent = w
    return w

# ---------- lights + world, the alarm's lighting B ----------
def lights(glow=False):
    world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
    N, L = world.node_tree.nodes, world.node_tree.links
    bg = N["Background"]; bg.inputs["Color"].default_value = (0.004, 0.004, 0.005, 1)
    # reflections see a soft studio sky (bright top, warm low band); camera and diffuse stay black
    sky = N.new("ShaderNodeBackground"); sky.inputs["Strength"].default_value = 1
    grad = N.new("ShaderNodeValToRGB")
    grad.color_ramp.elements[0].color = (0.02, 0.016, 0.012, 1)
    grad.color_ramp.elements[1].color = (0.9, 0.88, 0.85, 1)
    grad.color_ramp.elements[0].position = 0.45
    grad.color_ramp.elements[1].position = 0.9
    tc = N.new("ShaderNodeTexCoord"); sep = N.new("ShaderNodeSeparateXYZ")
    mr = N.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = -1
    L.new(tc.outputs["Generated"], sep.inputs[0]); L.new(sep.outputs["Z"], mr.inputs["Value"])
    L.new(mr.outputs["Result"], grad.inputs["Fac"]); L.new(grad.outputs["Color"], sky.inputs["Color"])
    lp = N.new("ShaderNodeLightPath"); mix = N.new("ShaderNodeMixShader")
    L.new(lp.outputs["Is Glossy Ray"], mix.inputs["Fac"])
    L.new(bg.outputs[0], mix.inputs[1]); L.new(sky.outputs[0], mix.inputs[2])
    L.new(mix.outputs[0], N["World Output"].inputs["Surface"])
    def area(name, loc, energy, size, color):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.object; l.name = name
        l.data.energy, l.data.size, l.data.color = energy, size, color
        l.rotation_euler = (Vector((0, 0, 0.3)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return l
    area("Sun", (-6, -1.5, 2.2), 1500, 1.2, (1.0, 0.78, 0.55))       # low warm side sun
    area("Rim", (2.5, 5, 2.5), 500, 3, (1.0, 0.68, 0.42))              # warm back edge
    area("Sky", (0, -1, 6), 60, 6, (0.7, 0.8, 1.0))                    # faint cool top fill
    area("Strip", (-1.5, -3, 2.5), 90, 2.5, (1.0, 0.9, 0.8))         # soft strip for chrome to reflect
    if glow:
        bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 12, 0.6), rotation=(math.pi / 2, 0, 0))
        g = bpy.context.object; g.scale = (30, 14, 1)
        m = bpy.data.materials.new("Glow"); m.use_nodes = True
        N, L = m.node_tree.nodes, m.node_tree.links
        N.remove(N["Principled BSDF"])
        em = N.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (1, 0.62, 0.36, 1)
        tc = N.new("ShaderNodeTexCoord"); grad = N.new("ShaderNodeTexGradient"); grad.gradient_type = "SPHERICAL"
        mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (2.6, 4.5, 1)
        L.new(tc.outputs["Object"], mp.inputs["Vector"]); L.new(mp.outputs["Vector"], grad.inputs["Vector"])
        pw = N.new("ShaderNodeMath"); pw.operation = "POWER"; pw.inputs[1].default_value = 3
        L.new(grad.outputs["Fac"], pw.inputs[0])
        st = N.new("ShaderNodeMath"); st.operation = "MULTIPLY"; st.inputs[1].default_value = 7
        L.new(pw.outputs[0], st.inputs[0]); L.new(st.outputs[0], em.inputs["Strength"])
        L.new(em.outputs[0], N["Material Output"].inputs["Surface"])
        g.data.materials.append(m)
        g.visible_diffuse = False

def camera(loc, look, lens):
    bpy.ops.object.camera_add(location=loc)
    c = bpy.context.object
    c.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    c.data.lens = lens
    c.data.dof.use_dof = True
    c.data.dof.focus_distance = (Vector(look) - Vector(loc)).length
    c.data.dof.aperture_fstop = 2.8
    scene.camera = c

def ground(size=8):
    bpy.ops.mesh.primitive_plane_add(size=size)
    g = bpy.context.object
    m = mat("Ground", (0.0015, 0.0015, 0.0018), rough=0.95)
    g.data.materials.append(m)
    return g

# ---------- export for the app (STYLE=EXPORT) ----------
TEX = os.path.join(HERE, "..", "assets", "tex1k")

def pbr(o, prefix):
    """Plain PBR material from the 1k export textures: what UsdPreviewSurface and RealityKit understand."""
    m = bpy.data.materials.new(prefix + "_pbr"); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    def img(kind, color):
        f = next(os.path.join(TEX, f"{prefix}_{kind}.{e}") for e in ("jpg", "png") if os.path.exists(os.path.join(TEX, f"{prefix}_{kind}.{e}")))
        n = N.new("ShaderNodeTexImage"); n.image = bpy.data.images.load(f)
        n.image.colorspace_settings.name = "sRGB" if color else "Non-Color"
        return n
    L.new(img("diff", True).outputs["Color"], b.inputs["Base Color"])
    L.new(img("rough", False).outputs["Color"], b.inputs["Roughness"])
    nm = N.new("ShaderNodeNormalMap"); L.new(img("nor", False).outputs["Color"], nm.inputs["Color"])
    L.new(nm.outputs["Normal"], b.inputs["Normal"])
    o.data.materials.clear(); o.data.materials.append(m)

def bake_ball(o):
    """Draw the basketball textures with exact math instead of baking (the bake broke the seams).
    Blender UV sphere mapping: u=0 -X, 0.25 -Y (front), 0.5 +X, 0.75 +Y; v=0.5 equator, v=1 +Z."""
    import numpy as np
    W, H = 2048, 1024
    u = (np.arange(W) + 0.5) / W
    v = (np.arange(H) + 0.5) / H                  # row 0 = v 0 (Blender pixel order: bottom first)
    U, V = np.meshgrid(u, v)
    phi, lat = 2 * np.pi * U, (V - 0.5) * np.pi
    x, y, z = -np.cos(phi) * np.cos(lat), -np.sin(phi) * np.cos(lat), np.sin(lat)
    # seams (unit sphere): "+" of two great circles facing -Y, plus two curved seams "( )" looping round +/-X
    d = np.minimum(np.minimum(np.abs(z), np.abs(x)), np.abs(np.abs(x) - (0.68 - 0.30 * z * z)))
    w = 0.042
    seam = np.clip((w - d) / (w * 0.35), 0, 1)       # 1 in the channel, soft edge
    groove = np.clip((w * 1.15 - d) / (w * 1.15), 0, 1) ** 1.5   # rounded channel profile
    # pebbles: jittered 3D cells so they stay round everywhere on the sphere
    k = 52.0
    P = np.stack([x, y, z], -1) * k
    c = np.floor(P)
    h = np.sin((c * np.array([12.9898, 78.233, 37.719])).sum(-1)) * 43758.5453
    j = (h - np.floor(h))[..., None] * np.array([0.5, 0.33, 0.21])
    dist = np.linalg.norm(P - (c + 0.25 + j), axis=-1)
    dome = np.clip(1 - dist / 0.62, 0, 1)
    # colour: deep orange-brown leather, slight per-pebble variation, black rubber seams
    leather = np.array([0.76, 0.35, 0.15])
    tone = (0.92 + 0.10 * dome + 0.04 * (h - np.floor(h) - 0.5))[..., None]
    col = leather * tone * (1 - seam[..., None]) + np.array([0.09, 0.075, 0.07]) * seam[..., None]
    rough = 0.64 - 0.14 * dome + 0.16 * seam
    # tangent-space normal (OpenGL, +Y = +v) from height
    Ht = 0.35 * dome - 1.6 * groove
    du = 2 * np.pi * np.maximum(np.cos(lat), 0.05) / W
    dv = np.pi / H
    sx = np.gradient(Ht, axis=1) / du * 0.012
    sy = np.gradient(Ht, axis=0) / dv * 0.012
    n = np.stack([-sx, -sy, np.ones_like(sx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    for kind, arr, color in (("diff", col, True), ("rough", np.repeat(rough[..., None], 3, -1), False), ("nor", n * 0.5 + 0.5, False)):
        img = bpy.data.images.new(f"basketball_{kind}", W, H)
        img.colorspace_settings.name = "sRGB" if color else "Non-Color"
        rgba = np.concatenate([np.clip(arr, 0, 1), np.ones((H, W, 1))], -1).astype(np.float32)
        img.pixels.foreach_set(rgba.ravel())
        img.filepath_raw = os.path.join(TEX, f"basketball_{kind}.png"); img.file_format = "PNG"; img.save()
    pbr(o, "basketball")

def export_onboarding():
    names = ["Slab", "Stone1", "Stone2", "Stone3", "Bat", "AmFootball", "Soccer", "Baseball", "Basketball", "Whistle", "ChipW", "ChipB"]
    assets = {"Slab": "namaqualand_boulder_02", "Stone1": "stone_01", "Stone2": "rock_07", "Stone3": "moon_rock_01", "Bat": "baseball_bat",
              "AmFootball": "american_football", "Soccer": "football", "Baseball": "baseball_01", "ChipW": "rock_07", "ChipB": "rock_07"}
    O = bpy.data.objects
    w = O["Whistle"]   # fold the ring into the whistle body
    for c in list(w.children):
        c.select_set(True)
    w.select_set(True); bpy.context.view_layer.objects.active = w
    bpy.ops.object.join()
    bake_ball(O["Basketball"])
    for n in names:
        o = O[n]
        if n in assets:
            pbr(o, assets[n])
        bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        faces = len(o.data.polygons)
        if faces > 30000:  # phone budget
            d = o.modifiers.new("Dec", "DECIMATE"); d.ratio = 30000 / faces
            bpy.ops.object.modifier_apply(modifier=d.name)
        bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
        if n != "Basketball":   # the ball is clean quads + pole fans; triangulating scrambled its UVs in USD
            o.modifiers.new("Tri", "TRIANGULATE").quad_method = "BEAUTY"
    for o in list(O):
        if o.name not in names:
            O.remove(o)
    for n in ("Stone1", "Stone2", "Stone3"):   # stones travel with the slab
        mw = O[n].matrix_world.copy(); O[n].parent = O["Slab"]; O[n].matrix_world = mw
    bpy.ops.wm.usd_export(filepath=os.path.join(HERE, "Onboarding.usdc"), export_materials=True,
                          generate_preview_surface=True, export_textures=True, evaluation_mode="RENDER")
    for n in names:
        print("POSE", n, tuple(round(v, 4) for v in O[n].matrix_world.translation))

# ---------- styles ----------
if STYLE == "A":  # pedestals: two basalt boulders, whistle (coach) left, ball (player) right
    left = basalt(fit(append("stone_01", "stone_01"), 0.62)); left.location.x = -0.36
    right = basalt(fit(append("boulder_01", "boulder_01"), 0.62)); right.location.x = 0.36; right.rotation_euler.z = 1.2
    w = whistle(); w.scale = (5, 5, 5); w.rotation_euler = (0, 0, -0.5)
    drop(w, -0.36, 0)
    drop(basketball(), 0.36, 0)
    lights()
    camera((0, -2.3, 1.05), (0, 0, 0.18), 50)
elif STYLE == "B":  # floating over basalt shards, sunrise behind a basalt ridge (the alarm's world)
    for i, (asset, x) in enumerate((("moon_rock_01", -0.42), ("rock_07", 0.42))):
        r = basalt(fit(append(asset, asset), 0.36)); r.location = (x, 0, 0.12); r.rotation_euler = (0.3, 0.2 * i, 0.8 * i)
    w = whistle(); w.scale = (5, 5, 5); w.location = (-0.42, 0, 0.62); w.rotation_euler = (0.2, -0.25, 0.5)
    bb = basketball(); bb.location = (0.42, 0, 0.66)
    ridge = basalt(fit(append("namaqualand_boulder_02", "namaqualand_boulder_02"), 9), 0.12); ridge.location = (0, 7, -0.6)
    lights(glow=True)
    camera((0, -2.8, 0.6), (0, 0, 0.5), 55)
elif STYLE in ("PW", "PB"):  # card parts: one object on a small basalt chip, transparent background
    chip = basalt(fit(append("rock_07", "rock_07"), 0.42)); chip.scale.z *= 0.45; chip.rotation_euler.z = 0.6
    if STYLE == "PW":
        w = whistle(); w.scale = (5.2, 5.2, 5.2); w.rotation_euler = (0, 0, 0.5)
        drop(w, 0, 0)
    else:
        drop(basketball(), 0, 0)
    lights()
    camera((0, -1.35, 0.55), (0, 0, 0.1), 60)
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 900
else:  # flatlay: gear resting on a basalt slab among stones, seen from above
    slab = basalt(fit(append("namaqualand_boulder_02", "namaqualand_boulder_02"), 2.6)); slab.scale.z *= 0.18; slab.name = "Slab"
    bat = fit(append("baseball_bat", "baseball_bat"), 0.84); bat.name = "Bat"
    bat.rotation_euler = (0, math.pi / 2, 0.25)   # lay it down
    bat.location = (0, 0, 0)
    drop(bat, -0.02, 0.42)
    drop(fit(append("american_football", "american_football"), 0.30), -0.36, 0.08).rotation_euler.z = 0.7
    bpy.data.objects["american_football"].name = "AmFootball"
    drop(fit(append("football", "football"), 0.22), 0.4, 0.12).name = "Soccer"
    drop(basketball(), 0.0, -0.12)
    drop(fit(append("baseball_01", "baseball_01"), 0.075), -0.3, -0.32).name = "Baseball"
    w = whistle(); w.scale = (4, 4, 4); w.rotation_euler.z = -0.7
    drop(w, 0.34, -0.34)
    for i, (asset, (x, y), sz) in enumerate((("stone_01", (-0.62, -0.1), 0.14), ("rock_07", (0.66, -0.2), 0.11), ("moon_rock_01", (0.62, 0.42), 0.09))):
        drop(basalt(fit(append(asset, asset), sz)), x, y).name = f"Stone{i + 1}"
    if STYLE == "EXPORT":  # rock chips the whistle and ball rest on later in onboarding
        for n in ("ChipW", "ChipB"):
            c = fit(append("rock_07", "rock_07"), 0.42); c.scale.z *= 0.45; c.name = n; c.location = (0, 0, -5)
    lights()
    if STYLE == "W2":   # same gear, camera low on the horizon so the slab reads as a ridge
        camera((0, -2.6, 0.32), (0, 0.1, 0.12), 46)
    else:
        camera((0, -0.7, 2.7), (0, 0.04, 0.1), 40)
    scene.render.film_transparent = True   # composited over the app's sunrise glow

if STYLE == "EXPORT":
    export_onboarding()   # writes Onboarding.usdc next to this file, then stops
    raise SystemExit

scene.render.engine = "CYCLES"
scene.cycles.samples = 128
scene.cycles.use_denoising = True
if STYLE not in ("PW", "PB"):
    scene.render.resolution_x, scene.render.resolution_y = 1179, 1500
scene.view_settings.view_transform = "Filmic"
scene.view_settings.look = "Medium High Contrast"
scene.render.filepath = os.path.join(HERE, f"onboarding_{STYLE}.png")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, f"onboarding_{STYLE}.blend"))
bpy.ops.render.render(write_still=True)
