# Run: Blender -b stopwatch.blend -P export_usdc.py   then ./package_usdz.sh
import bpy, os
for o in [o for o in bpy.data.objects if o.type in ('LIGHT', 'CAMERA')]:
    bpy.data.objects.remove(o)
for o in bpy.data.objects:
    if o.type == 'MESH':  # RealityKit fans concave n-gons wrongly, so triangulate in Blender
        o.modifiers.new("Tri", "TRIANGULATE").quad_method = 'BEAUTY'
out = os.path.join(os.path.dirname(bpy.data.filepath), "Stopwatch.usdc")
bpy.ops.wm.usd_export(filepath=out, export_materials=True, generate_preview_surface=True, evaluation_mode='RENDER')
print("EXPORTED", os.path.exists(out))
