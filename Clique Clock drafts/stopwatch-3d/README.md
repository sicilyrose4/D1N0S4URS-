# Stopwatch 3D models

The Blender scripts that build the 3D models in the iPhone app (`../clique-clock/`): the rugged stopwatch on the home screen and the objects in the 3D onboarding.

The finished model files (`Stopwatch.usdz`, `Onboarding.usdz`) are about 50MB, so they are not in the repo. These scripts rebuild them.

- `build_stopwatch.py`: models the stopwatch (case, crown, bezel, dial) and bakes its textures.
- `scene.py`: renders the hero image and the dial ridge images.
- `onboarding.py`: builds the onboarding objects.
- `export_usdc.py`, `package_usdz.sh`: export for RealityKit and package as `.usdz`.

Run with Blender 3.4 in the background, for example:

```bash
blender -b -P build_stopwatch.py
```
