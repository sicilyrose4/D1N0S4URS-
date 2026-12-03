# Builds the rugged analog stopwatch from scratch.
# Run: /Applications/Blender.app/Contents/MacOS/Blender -b -P build_stopwatch.py -- [render]
# Face points -Y (Blender front view), Z is up. Units: case radius = 1.
import bpy, math, sys, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
RENDER = "render" in sys.argv

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- helpers ----------
def mat(name, color, metallic=0.0, rough=0.5, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    b.inputs["Clearcoat"].default_value = coat
    return m

def cyl(name, r, depth, loc, rot=(math.pi / 2, 0, 0), verts=128):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    return o

def box(name, size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return o

def boolean(target, cutter, op="DIFFERENCE"):
    m = target.modifiers.new(cutter.name, "BOOLEAN")
    m.operation = op
    m.object = cutter
    m.solver = "EXACT"
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter)

def bevel(o, width, segs=4):
    smooth(o)
    m = o.modifiers.new("Bevel", "BEVEL")
    m.width = width
    m.segments = segs
    m.limit_method = "ANGLE"
    m.harden_normals = True

def smooth(o):
    o.data.use_auto_smooth = True
    o.data.auto_smooth_angle = math.radians(40)
    for p in o.data.polygons:
        p.use_smooth = True

def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    o.name = name
    return o

def polar(r, deg):  # angle 0 = 12 o'clock, clockwise as seen from the front (-Y)
    a = math.radians(deg)
    return Vector((r * math.sin(a), 0, r * math.cos(a)))

# ---------- basalt (procedural, baked to textures so it survives USDZ) ----------
def basalt(name, scale):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    N, L = nt.nodes, nt.links
    b = N["Principled BSDF"]
    co = N.new("ShaderNodeTexCoord").outputs["Object"]
    def noise(sc, detail, rough):
        n = N.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = sc * scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        L.new(co, n.inputs["Vector"])
        return n.outputs["Fac"]
    def ramp(src, a, b_):  # map 0..1 -> a..b_
        r = N.new("ShaderNodeMapRange")
        r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = a, b_
        L.new(src, r.inputs["Value"])
        return r.outputs["Result"]
    def mix(op, x, y):
        n = N.new("ShaderNodeMath"); n.operation = op
        L.new(x, n.inputs[0]); L.new(y, n.inputs[1])
        return n.outputs[0]
    big = noise(2.2, 6, 0.55)       # slow tonal drift
    mid = noise(14, 8, 0.62)        # undulating chipped surface
    grain = noise(240, 4, 0.7)      # fine crystalline grain
    vor = N.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 16 * scale
    vor.inputs["Randomness"].default_value = 1
    L.new(co, vor.inputs["Vector"])
    pr = N.new("ShaderNodeMapRange")    # vesicle pits: 1 inside small holes, 0 elsewhere
    pr.inputs["From Min"].default_value, pr.inputs["From Max"].default_value = 0.24, 0.12
    pr.clamp = True
    L.new(vor.outputs["Distance"], pr.inputs["Value"])
    pits = mix("MULTIPLY", pr.outputs["Result"], ramp(noise(5, 2, 0.5), -1.0, 2.0))  # pits cluster in patches
    clamp = N.new("ShaderNodeClamp"); L.new(pits, clamp.inputs["Value"]); pits = clamp.outputs["Result"]
    fl = N.new("ShaderNodeMapRange")    # pale feldspar flecks
    fl.inputs["From Min"].default_value, fl.inputs["From Max"].default_value = 0.66, 0.74
    fl.clamp = True
    L.new(noise(420, 2, 0.5), fl.inputs["Value"])
    fleck = fl.outputs["Result"]
    c = N.new("ShaderNodeMixRGB")
    c.inputs["Color1"].default_value = (0.012, 0.013, 0.015, 1)
    c.inputs["Color2"].default_value = (0.075, 0.07, 0.066, 1)
    tone = mix("ADD", mix("MULTIPLY", ramp(big, 0.05, 0.55), ramp(mid, 0.5, 1.4)), mix("SUBTRACT", fleck, pits))
    L.new(tone, c.inputs["Fac"])
    L.new(c.outputs["Color"], b.inputs["Base Color"])
    L.new(mix("SUBTRACT", mix("ADD", ramp(grain, 0.55, 0.82), ramp(pits, 0, 0.15)), ramp(fleck, 0, 0.35)), b.inputs["Roughness"])
    bump = N.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 1.0
    bump.inputs["Distance"].default_value = 0.02
    height = mix("SUBTRACT", mix("ADD", ramp(mid, 0, 0.6), ramp(grain, 0, 0.25)), mix("MULTIPLY", pits, ramp(big, 0.8, 1.2)))
    L.new(height, bump.inputs["Height"])
    L.new(bump.outputs["Normal"], b.inputs["Normal"])
    b.inputs["Specular"].default_value = 0.45
    return m

def bake_textures(o, size):
    """Bake the procedural material on o to color/roughness/normal PNGs and rewire to them."""
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 8
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004)
    bpy.ops.object.mode_set(mode="OBJECT")
    m = o.data.materials[0]
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    imgs = {}
    for kind, bake_type, color in (("color", "DIFFUSE", True), ("rough", "ROUGHNESS", False), ("normal", "NORMAL", False)):
        img = bpy.data.images.new(f"{o.name}_{kind}", size, size)
        img.colorspace_settings.name = "sRGB" if color else "Non-Color"
        node = N.new("ShaderNodeTexImage"); node.image = img
        N.active = node
        bpy.ops.object.bake(type=bake_type, pass_filter={"COLOR"} if bake_type == "DIFFUSE" else set(), margin=8)
        img.filepath_raw = os.path.join(HERE, "tex", f"{o.name}_{kind}.png")
        img.file_format = "PNG"
        img.save()
        imgs[kind] = node
    for l in list(b.inputs["Base Color"].links) + list(b.inputs["Roughness"].links) + list(b.inputs["Normal"].links):
        L.remove(l)
    L.new(imgs["color"].outputs["Color"], b.inputs["Base Color"])
    L.new(imgs["rough"].outputs["Color"], b.inputs["Roughness"])
    nm = N.new("ShaderNodeNormalMap"); L.new(imgs["normal"].outputs["Color"], nm.inputs["Color"])
    L.new(nm.outputs["Normal"], b.inputs["Normal"])

# ---------- materials ----------
RESIN = mat("Resin", (0.028, 0.03, 0.027), rough=0.6)          # matte black-olive resin
RESIN_DARK = mat("ResinDark", (0.02, 0.02, 0.02), rough=0.7)
STEEL = mat("BrushedSteel", (0.62, 0.62, 0.64), metallic=1.0, rough=0.32)
GUNMETAL = mat("Gunmetal", (0.09, 0.09, 0.1), metallic=1.0, rough=0.38)
DIAL = mat("DialBlack", (0.012, 0.012, 0.013), rough=0.45, coat=0.3)
INK = mat("TickWhite", (0.85, 0.85, 0.84), rough=0.5)
INK_DIM = mat("TickGray", (0.32, 0.32, 0.33), rough=0.5)
HAND = mat("HandWhite", (0.92, 0.92, 0.9), rough=0.35)

# Front-face depths (more negative Y = closer to viewer)
BODY_FRONT = -0.25
DIAL_TOP = -0.29
BEZEL_TOP = -0.38
R_DIAL, R_BEZEL_IN, R_BEZEL_OUT = 0.62, 0.80, 0.97

# ---------- Body ----------
body = cyl("Body", 1.0, 0.5, (0, 0, 0))
lug_top = cyl("lug", 0.24, 0.3, (0, 0, 0.92), rot=(0, 0, 0), verts=64)
lug_top.scale = (1, 1.4, 1)
bpy.ops.object.transform_apply(scale=True)
boolean(body, lug_top, "UNION")
lug_bot = box("lug", (0.5, 0.36, 0.26), (0, 0, -0.98))
boolean(body, lug_bot, "UNION")
loop_hole = box("hole", (0.3, 1, 0.08), (0, 0, -1.02))
boolean(body, loop_hole)
for deg in (-42, 42):  # round shoulder bosses around the side buttons
    g = cyl("guard", 0.17, 0.3, polar(0.98, deg), rot=(0, math.radians(deg), 0), verts=64)
    g.scale = (1, 1.3, 1)
    bpy.ops.object.transform_apply(scale=True)
    boolean(body, g, "UNION")
for deg in (135, 225):  # chunky lower bumpers, G-Shock style
    g = cyl("bump", 0.15, 0.26, polar(0.97, deg), rot=(0, math.radians(deg), 0), verts=64)
    g.scale = (1, 1.35, 1)
    bpy.ops.object.transform_apply(scale=True)
    boolean(body, g, "UNION")
# grip ribs on the sides
for i in range(36):
    deg = i * 10
    if any(abs(((deg - d + 180) % 360) - 180) < 22 for d in (0, 42, -42, 135, 225, 180)):
        continue
    rib = box("rib", (0.03, 0.3, 0.06), polar(1.0, deg), (0, math.radians(deg), 0))
    boolean(body, rib)
body.data.materials.append(basalt("BasaltBody", 1.0))
bevel(body, 0.07, 5)
smooth(body)

# ---------- Groove floor (separate so it can read darker/metal) ----------
groove = cyl("Groove", R_BEZEL_IN + 0.01, 0.02, (0, BODY_FRONT - 0.005, 0))
inner = cyl("cut", R_DIAL - 0.02, 0.1, (0, BODY_FRONT, 0))
boolean(groove, inner)
groove.data.materials.append(GUNMETAL)
smooth(groove)

# ---------- Bezel ----------
bz_depth = BODY_FRONT - BEZEL_TOP
bezel = cyl("Bezel", R_BEZEL_OUT, bz_depth, (0, BODY_FRONT - bz_depth / 2 + 0.01, 0))
boolean(bezel, cyl("cut", R_BEZEL_IN, 1, (0, 0, 0)))
for i in range(40):  # grip notches on the outer edge
    n = cyl("notch", 0.035, bz_depth * 1.6, polar(R_BEZEL_OUT + 0.012, i * 9), verts=24)
    n.location.y = BEZEL_TOP
    boolean(bezel, n)
bezel.data.materials.append(basalt("BasaltBezel", 1.3))
bevel(bezel, 0.03, 4)
smooth(bezel)

# ---------- Dial (face + ticks + numerals joined, separate materials) ----------
dial = cyl("Dial", R_DIAL, abs(DIAL_TOP - BODY_FRONT), (0, (DIAL_TOP + BODY_FRONT) / 2, 0))
dial.data.materials.append(DIAL)
bevel(dial, 0.01, 2)
parts = [dial]
for i in range(60):
    major = i % 5 == 0
    L, W = (0.085, 0.016) if major else (0.04, 0.007)
    t = box("tick", (W, 0.006, L), polar(0.585 - L / 2, i * 6), (0, math.radians(i * 6), 0))
    t.location.y = DIAL_TOP - 0.002
    t.data.materials.append(INK if major else INK_DIM)
    parts.append(t)
font = bpy.data.fonts.load("/Library/Fonts/SF-Pro-Rounded-Semibold.otf")
for n in range(5, 61, 5):
    bpy.ops.object.text_add(location=polar(0.43, n * 6), rotation=(math.pi / 2, 0, 0))
    tx = bpy.context.object
    tx.data.body = str(n)
    tx.data.font = font
    tx.data.size = 0.075
    tx.data.align_x = "CENTER"
    tx.data.align_y = "CENTER"
    tx.data.extrude = 0.002
    tx.location.y = DIAL_TOP - 0.002
    bpy.ops.object.convert(target="MESH")
    tx.data.materials.clear()
    tx.data.materials.append(INK)
    parts.append(tx)
dial = join(parts, "Dial")
smooth(dial)

# ---------- Hand_Seconds (origin = dial center, rotates about Y) ----------
HAND_Y = DIAL_TOP - 0.035
hand = box("Hand_Seconds", (0.012, 0.008, 0.72), (0, HAND_Y, 0.58 - 0.36))
tail = box("tail", (0.03, 0.008, 0.12), (0, HAND_Y, -0.14))
cap = cyl("cap", 0.034, 0.03, (0, HAND_Y - 0.008, 0), verts=48)
for o in (hand, tail):
    o.data.materials.append(HAND)
cap.data.materials.append(STEEL)
hand = join([hand, tail, cap], "Hand_Seconds")
bpy.context.scene.cursor.location = (0, 0, 0)
bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
smooth(hand)

# hand tip marker so the app can find where avatars spawn
bpy.ops.object.empty_add(location=(0, HAND_Y, 0.58))
tip = bpy.context.object
tip.name = "Hand_Tip"
tip.parent = hand

# ---------- Crown + buttons ----------
stem = cyl("stem", 0.055, 0.2, (0, 0, 1.17), rot=(0, 0, 0), verts=48)
crown = cyl("Crown", 0.15, 0.14, (0, 0, 1.3), rot=(0, 0, 0), verts=96)
for i in range(30):  # knurling
    k = box("knurl", (0.025, 0.025, 0.16), Vector((0.15 * math.cos(i * 12 * math.pi / 180), 0.15 * math.sin(i * 12 * math.pi / 180), 1.3)), (0, 0, math.radians(i * 12 + 45)))
    boolean(crown, k)
crown = join([crown, stem], "Crown")
crown.data.materials.append(STEEL)
bevel(crown, 0.012, 3)
smooth(crown)

for side, deg in (("Button_Left", -42), ("Button_Right", 42)):
    b = cyl(side, 0.085, 0.16, polar(1.2, deg), rot=(0, math.radians(deg), 0), verts=64)
    b.rotation_euler = (0, math.radians(deg), 0)
    b.data.materials.append(STEEL)
    bevel(b, 0.015, 3)
    smooth(b)

# ---------- bake ----------
os.makedirs(os.path.join(HERE, "tex"), exist_ok=True)
bake_textures(bpy.data.objects["Body"], 2048)
bake_textures(bpy.data.objects["Bezel"], 1024)

# ---------- render setup ----------
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.01, 0.01, 0.012, 1)

def area(name, loc, energy, size):
    bpy.ops.object.light_add(type="AREA", location=loc)
    l = bpy.context.object
    l.name = name
    l.data.energy = energy
    l.data.size = size
    l.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

area("Key", (-2.5, -3.5, 3), 260, 2.5)
area("Fill", (3, -3, 0.5), 50, 4)
area("Rim", (0, 3, 3), 400, 2)
area("Top", (1, -1, 4), 120, 1.5)

bpy.ops.object.camera_add(location=(0, -6.2, 0.15))
cam = bpy.context.object
cam.rotation_euler = (math.radians(90), 0, 0)
cam.data.lens = 70
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.samples = 96
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 1100
scene.render.film_transparent = False
scene.view_settings.view_transform = "Filmic"
scene.view_settings.look = "Medium High Contrast"

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "stopwatch.blend"))

if RENDER:
    hand.rotation_euler = (0, math.radians(50), 0)  # show the hand off 12
    shots = {"front": ((0, -6.2, 0.15), (90, 0, 0)), "three_quarter": ((-3.6, -4.6, 2.2), (68, 0, -38))}
    for name, (loc, rot) in shots.items():
        cam.location = loc
        cam.rotation_euler = tuple(math.radians(r) for r in rot)
        scene.render.filepath = os.path.join(HERE, f"render_{name}.png")
        bpy.ops.render.render(write_still=True)
    hand.rotation_euler = (0, 0, 0)
