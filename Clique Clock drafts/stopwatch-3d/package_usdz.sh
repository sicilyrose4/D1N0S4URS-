#!/bin/bash
# Blender 3.4 USDC -> RealityKit-friendly USDZ: one Y-up root prim (name arg, default Stopwatch), color3f fix, baked basalt textures.
set -e
cd "$(dirname "$0")"
NAME=${1:-Stopwatch}
usdcat $NAME.usdc > raw.usda
NAME=$NAME python3 - <<'EOF'
import os
NAME = os.environ['NAME']
import re
s = open("raw.usda").read()
head, body = s.split("\n)\n", 1)
head = head.replace('upAxis = "Z"', 'upAxis = "Y"') + f'\n    defaultPrim = "{NAME}"\n)\n'
body = body.replace("float3 inputs:diffuseColor", "color3f inputs:diffuseColor").replace('def Scope "preview"', 'def NodeGraph "preview"').replace("token inputs:varname", "string inputs:varname").replace("float3 inputs:normal.connect", "normal3f inputs:normal.connect")
body = re.sub(r"</(?!" + NAME + ")", "</" + NAME + "/", body)
# tangent-space normal maps: UsdPreviewSurface wants them remapped from 0..1 to -1..1
body = re.sub(r"(\n(\s*)asset inputs:file = @[^@]*_(?:normal|nor)\.(?:png|jpg)@)", r"\1\n\2float4 inputs:scale = (2, 2, 2, 1)\n\2float4 inputs:bias = (-1, -1, -1, 0)", body)
body = "\n".join("    " + l if l else l for l in body.splitlines())
open(NAME + ".usda", "w").write(head + f'''
def Xform "{NAME}"
{{
    float xformOp:rotateX = -90
    uniform token[] xformOpOrder = ["xformOp:rotateX"]
''' + body + "\n}\n")
open("refs.txt", "w").write(" ".join(sorted(set(re.findall(r"@\./(textures/[^@]+)@", body)))))
EOF
rm -f $NAME.usdz raw.usda
usdcat $NAME.usda -o $NAME.pkg.usdc
usdzip $NAME.usdz $NAME.pkg.usdc $(cat refs.txt)
rm $NAME.pkg.usdc
rm $NAME.usda refs.txt
usdchecker --arkit $NAME.usdz || true
