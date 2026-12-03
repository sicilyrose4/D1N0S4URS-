# Hero scene: basalt horizon ridge + sunrise glow behind the stopwatch.
# Run: Blender -b stopwatch.blend -P scene.py
# Writes render_hero.png (the target look) and ../Stopwatch/Assets ridge layers for the app:
#   ridge_dark.png (alarm quiet) and ridge_lit.png (glow fully up), both with transparent sky.
import bpy, math, os
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..", "Stopwatch")
scene = bpy.context.scene
GLOW = (1.0, 0.68, 0.42)  # warm sunrise white

# ---------- ridge mesh: craggy crest across X, depth along +Y (away from camera) ----------
def fbm(x, y, oct=5):
    v, a, f = 0.0, 1.0, 1.0
    for _ in range(oct):
        v += a * noise.noise(Vector((x * f, y * f, 0.37)))
        a *= 0.5; f *= 2.1
    return v

NX, NY, W = 420, 120, 40.0
Y0, Y1, YC = -14.0, 6.0, 2.0   # ground runs toward the camera, crest at YC, falls away behind
verts, faces = [], []
for j in range(NY + 1):
    y = Y0 + j / NY * (Y1 - Y0)
    for i in range(NX + 1):
        x = (i / NX - 0.5) * W
        crest = 1.35 + 1.25 * fbm(x * 0.11, 1.3) + 0.3 * abs(fbm(x * 0.7, 4.1, 3))  # silhouette
        if y < YC:
            t = (y - Y0) / (YC - Y0)
            prof = t * t * (3 - 2 * t)
            prof = prof ** 2.2
        else:
            prof = math.exp(-((y - YC) / 1.4) ** 2)
        z = crest * prof + 0.07 * fbm(x * 2.5, y * 2.5, 3)
        verts.append((x, y, z))
for j in range(NY):
    for i in range(NX):
        a = j * (NX + 1) + i
        faces.append((a, a + 1, a + NX + 2, a + NX + 1))
me = bpy.data.meshes.new("Ridge")
me.from_pydata(verts, [], faces)
for p in me.polygons:
    p.use_smooth = True
ridge = bpy.data.objects.new("Ridge", me)
scene.collection.objects.link(ridge)
ridge.location = (0, 6.0, -2.75)

rock = bpy.data.materials.new("RidgeBasalt")
rock.use_nodes = True
N, L = rock.node_tree.nodes, rock.node_tree.links
b = N["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.006, 0.006, 0.007, 1)
b.inputs["Roughness"].default_value = 0.8
n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 9; n.inputs["Detail"].default_value = 10
bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.8
L.new(n.outputs["Fac"], bump.inputs["Height"]); L.new(bump.outputs["Normal"], b.inputs["Normal"])
ridge.data.materials.append(rock)

# ---------- glow: emissive radial bloom far behind the ridge + a warm backlight ----------
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 16, -0.6), rotation=(math.pi / 2, 0, 0))
sky = bpy.context.object
sky.name = "GlowPlane"
sky.scale = (40, 26, 1)
gm = bpy.data.materials.new("Glow")
gm.use_nodes = True
N, L = gm.node_tree.nodes, gm.node_tree.links
N.remove(N["Principled BSDF"])
em = N.new("ShaderNodeEmission"); em.inputs["Color"].default_value = (*GLOW, 1)
tc = N.new("ShaderNodeTexCoord")
sub = N.new("ShaderNodeVectorMath"); sub.operation = "SUBTRACT"; sub.inputs[1].default_value = (0, -0.075, 0)
mul = N.new("ShaderNodeVectorMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = (4.2, 6.0, 0)
ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"
L.new(tc.outputs["Object"], sub.inputs[0]); L.new(sub.outputs[0], mul.inputs[0]); L.new(mul.outputs[0], ln.inputs[0])
fall = N.new("ShaderNodeMath"); fall.operation = "EXPONENT"  # exp(-d^2): gaussian bloom
sq = N.new("ShaderNodeMath"); sq.operation = "MULTIPLY"
L.new(ln.outputs["Value"], sq.inputs[0]); L.new(ln.outputs["Value"], sq.inputs[1])
neg = N.new("ShaderNodeMath"); neg.operation = "MULTIPLY"; neg.inputs[1].default_value = -1
L.new(sq.outputs[0], neg.inputs[0]); L.new(neg.outputs[0], fall.inputs[0])
st = N.new("ShaderNodeMath"); st.operation = "MULTIPLY"; st.inputs[1].default_value = 3.2
L.new(fall.outputs[0], st.inputs[0]); L.new(st.outputs[0], em.inputs["Strength"])
L.new(em.outputs["Emission"], N["Material Output"].inputs["Surface"])
sky.data.materials.append(gm)
sky.visible_diffuse = sky.visible_transmission = sky.visible_volume_scatter = False  # backdrop only, no fill

bpy.ops.object.light_add(type="AREA", location=(0, 11, -2.3))
back = bpy.context.object
back.name = "GlowLight"
back.data.color = GLOW
back.data.energy = 5000
back.data.shape = "RECTANGLE"; back.data.size = 14; back.data.size_y = 3
back.rotation_euler = (math.radians(-90), 0, 0)  # face the camera (-Y)

for l in ("Key", "Fill", "Top"):  # cooler, softer front light so the glow owns the rim
    o = bpy.data.objects[l]
    o.data.color = (0.85, 0.9, 1.0)
bpy.data.objects["Key"].data.energy = 320
bpy.data.objects["Top"].data.energy = 160
bpy.data.objects["Rim"].data.color = GLOW
bpy.data.objects["Rim"].data.energy = 220

# ---------- render ----------
cam = scene.camera
scene.render.resolution_x, scene.render.resolution_y = 1179, 1400
cam.data.lens = 85                     # big watch framing, matches the app camera
cam.location = (0, -7.6, 0.05)
cam.rotation_euler = (math.radians(90), 0, 0)
scene.cycles.samples = 160
scene.view_settings.look = "Medium High Contrast"

scene.use_nodes = True
N, L = scene.node_tree.nodes, scene.node_tree.links
rl, comp = N["Render Layers"], N["Composite"]
gl = N.new("CompositorNodeGlare"); gl.glare_type = "FOG_GLOW"; gl.quality = "HIGH"; gl.size = 9; gl.threshold = 0.7
L.new(rl.outputs["Image"], gl.inputs["Image"]); L.new(gl.outputs["Image"], comp.inputs["Image"])

bpy.data.objects["Hand_Seconds"].rotation_euler = (0, math.radians(50), 0)

# ---------- lighting options (LIGHT=A|B|C): front of the case in shadow, ticks stay legible ----------
LIGHT = os.environ.get("LIGHT", "B")    # B (low side sun) is the pick
if LIGHT:
    O = bpy.data.objects
    key, fill, top, rim = O["Key"], O["Fill"], O["Top"], O["Rim"]
    def glow_ink(strength):  # ticks, numerals and hand give off a little light of their own
        for name in ("TickWhite", "HandWhite", "TickGray"):
            b = bpy.data.materials[name].node_tree.nodes["Principled BSDF"]
            b.inputs["Emission"].default_value = (1, 0.97, 0.92, 1)
            b.inputs["Emission Strength"].default_value = strength * (0.4 if name == "TickGray" else 1)
    if LIGHT == "A":    # backlit silhouette: only the sunrise, ticks glow faintly
        key.data.energy = fill.data.energy = 0
        top.data.energy = 25
        rim.data.energy = 500
        back.data.energy = 7000
        glow_ink(0.9)
    elif LIGHT == "B":  # low sun from the side, rakes across the stone
        fill.data.energy = top.data.energy = 0
        key.location = (-6.5, -0.9, 0.6)
        key.rotation_euler = (Vector((0, 0, 0)) - key.location).to_track_quat("-Z", "Y").to_euler()
        key.data.color = (1.0, 0.72, 0.48); key.data.size = 0.8; key.data.energy = 1400
        rim.data.energy = 300
        glow_ink(0.15)
    elif LIGHT == "C":  # sun behind, soft cool sky from straight above
        key.data.energy = fill.data.energy = 0
        top.location = (0, -0.6, 5.5)
        top.rotation_euler = (0, 0, 0)
        top.data.color = (0.7, 0.8, 1.0); top.data.size = 7; top.data.energy = 650
        rim.data.energy = 300
        glow_ink(0.25)
    if "LIGHT" in os.environ:  # option preview only
        scene.cycles.samples = 128
        scene.render.filepath = os.path.join(HERE, f"render_light_{LIGHT}.png")
        bpy.ops.render.render(write_still=True)
        raise SystemExit
scene.render.filepath = os.path.join(HERE, "render_hero.png")
bpy.ops.render.render(write_still=True)

# ---------- app layers: ridge only, transparent sky, wide strip ----------
L.new(rl.outputs["Image"], comp.inputs["Image"])  # no glare on the cutouts
for o in bpy.data.objects:
    if o.type == "MESH" and o.name != "Ridge":
        o.hide_render = True
scene.render.film_transparent = True
scene.cycles.samples = 96
for name, energy in (("ridge_lit", 5000), ("ridge_dark", 600)):
    back.data.energy = energy
    bpy.data.objects["Rim"].data.energy = 220 if energy > 1000 else 60
    scene.render.filepath = os.path.join(APP, f"{name}.png")
    bpy.ops.render.render(write_still=True)
