# Rubicon test scene

A 15-second paper-theatre scene (Three.js), rendered frame by frame.

## Windows with an NVIDIA card (PowerShell)

Needs Node.js 20+ and ffmpeg on the PATH.

```powershell
npm install
npm install --no-save playwright
npx playwright install chromium
$env:GPU="1"; $env:S="8"
node render.cjs stills 1,5,9.4,14.8      # test frames in frames/stills
node render.cjs all 1                    # all 450 frames; finished frames are skipped on restart
ffmpeg -framerate 30 -i frames/%04d.jpg -c:v libx264 -crf 20 -pix_fmt yuv420p -movflags +faststart rubicon-test.mp4
```

The first line of output names the renderer. It must mention the graphics card;
"SwiftShader" or "Microsoft Basic Render Driver" means it is running on the CPU.

Settings: `W` width (1920), `S` samples per frame (12; the published video uses 8), `GPU` 1 or unset.
Delete `frames/` after changing the scene.
