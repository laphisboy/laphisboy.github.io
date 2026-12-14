# 3D portrait (Gaussian splat and voxel mesh)

The 3D toggle on the home page shows:

- **light mode:** a 3D Gaussian Splatting (3DGS) portrait, `public/splat/portrait.ply`, rendered with [Spark](https://sparkjs.dev). The component is `components/splat-view.js`.
- **dark mode:** the voxel mesh and the draggable mouse, `public/mesh/portrait_v2.glb` and `mouse.glb`. The component is `components/scene.js`.

The 3D view is mounted only when 3D is clicked, and unmounted again on 2D. So every switch starts from the pose that matches the 2D image, and 2D-only visitors download no 3D files.

Both modes turn left and right only, with no pan. Spark needs three.js 0.180 or later, so three was upgraded from 0.157.

## Light mode: splat view

- **Start view = the 2D photo.** `real_portrait_1536.png` is the training front view.
  - The camera starts at the front training camera: distance 2.7, eye level.
  - FOV 67.2° is the photo's intrinsics as the 250 px photo shows them in the 320 px box.
  - The photo's principal point is below its centre. To match it, the canvas is shifted (`top`/`left` in `pages/index.js`): -54/+2 px on desktop, -41/+1 px on mobile.
- **Zoom:** 0.56x–1.44x of the start size. This is 50%–130% of the earlier 90% view. The face sits about 0.5 in front of the orbit centre, which the distances account for.
- **Format:** `.ply` (3.1 MB). The `.spz` (0.67 MB) looks the same. It and the `/splat-demo/` comparison page stay local and are not deployed (`.gitignore`).

## Dark mode: voxel mesh

- **Mesh:** `portrait_v2.glb` is `portrait.glb` with two texture fixes, made by `public/3dgs/facesplat/tmp/make_v2.py` (with `mesh_io.py`, `mesh_front.py`). The original `portrait.glb` stays local and is not deployed.
  - **Mouth:** the mouth is a recessed cavity. Its floor and walls are painted coral around the teeth, with a raised right corner, as in `mesh_portrait.png`. The colour is chosen so that it shows as the 2D coral (211, 96, 63) under the scene lighting.
  - **Skin specks on hair and shirt:** small or thin bright bits surrounded by dark are painted dark. Non-dark texels in mostly-dark triangles are painted dark too, except on the front of the face, so the eyebrows are untouched. The specks at the collar and below the ear are geometry, so they remain.
- **Start view = the 2D image.** The 2D image was fitted to mesh renders by silhouette (`fit_render.mjs`, `fit_score.py`): yaw -4°, elevation 10°. `VIEW` in `scene.js` holds yaw, elevation, height and zoom, so that the 3D view starts on the 2D image. The old fast intro spin is removed. Only the slow auto-rotation is kept. This is tuned for the 320 px box.
- **Zoom:** 0.5x–1.3x of the start view. The elevation is fixed.
- **Mouse:** left drag moves it, right drag rotates it (the three 0.180 `DragControls` default).
- **Material:**
  - normal map off, for the smooth look of the 2D image
  - metalness 0, roughness 1
  - environment 0.15. three >= r163 needs `scene.environmentIntensity`, because it ignores `material.envMapIntensity` for `scene.environment`.
  - `tint`: a linear RGB multiplier, calibrated so that the lit skin matches the 2D image (223, 151, 111)
- **Lights:**
  - The key light is a spotlight fixed to the camera: front, upper right, `keyPos`. It casts soft shadows (PCF, 2048), from the nose, the fringe and the chin.
  - A shadowless front fill light is also fixed to the camera.
  - Ambient light is low, plus a world-fixed rim light.
  - The values were picked by comparing renders of the aligned start view with the 2D image (`col_search5.py`, `align_shot.sh`). The 2D image comes from an offline renderer with soft area light and occlusion, so it can only be approximated.

## Where things are

| Path | In git / deployed | What |
|---|---|---|
| `public/splat/portrait.ply` (3.1 MB) | yes / yes | web asset, 45,044 splats, SH0 |
| `public/mesh/portrait_v2.glb` (5.9 MB) | yes / yes | voxel mesh with the mouth and speck fixes |
| `public/splat/portrait.spz`, `pages/splat-demo.js` | no / no | local only: same model as `.spz`, and the comparison page |
| `public/mesh/portrait.glb` | no / no | local only: the mesh before the fixes |
| `public/3dgs/` | **no** (`.gitignore`) | the whole work area: photos, Gemini images, FaceLift output, training scripts, runs, Difix3D and FaceLift clones |
| `public/3dgs/facesplat/final/level_50k.ply` | no | source of the web asset |

`next build` copies `public/3dgs/` into the local `out/`. The deployed site does not get it, because GitHub Actions builds from git and `public/3dgs/` is not in git.

## Pipeline (scripts in `public/3dgs/facesplat/`)

1. Start from the FaceLift output `gaussians_424.ply` (153k Gaussians, from the front photo).
2. Align the front photo to the FaceLift front camera (`01a`, `01`, `02` with `--extend_down` so the upper chest is in frame).
3. Gemini (Nano Banana) redraws 14 renders of an earlier model as clean photos: yaw 0/±20/±45/±70/±90/±120/±150/180, plus pitch +15. `gemini_steps/` holds the prompts and inputs. `tmp/prep_refined.py` removes the watermark and fits scale and shift to the render silhouettes.
4. Train with `04_finetune.py` on the front photo and the 14 Gemini views. This is the final run:

```
FS_RASTER=antialiased python 04_finetune.py ../facelift/gaussians_424.ply --work work_50k_E0 \
  --keep_back --sh0_only --iters 30000 --mcmc_cap 50000 --levels 50000 \
  --crop_z=-1.26 --front_loss_z=-1.26 --view_crop \
  --anchor_drop 0.01 --anchor_k 10 --floater_prune 7000,14000,21000,28000 \
  --pseudo_iters 10000,15000,20000          # Difix3D+ pseudo views, weight 0.1
```

5. Copy `final/level_50k.ply` to `public/splat/portrait.ply`. For the optional `.spz`, run `python ply_to_spz.py final/level_50k.ply ../../splat/portrait.spz --aa`. This is a small `.spz` v2 writer. `splat-transform` does not run on this server, because its WebGPU module needs GLIBC 2.33.

The main settings:

- **3DGS-MCMC** keeps the Gaussian count at a fixed budget. It uses the standard learning-rate schedule, and the initial Gaussians are sampled from the FaceLift output.
- **Antialiased rasterisation** (gsplat `antialiased`): without it, small Gaussians show up as white specks at small display sizes. The viewer has to match. Spark is set to `blurAmount: 0.3, preBlurAmount: 0`.
- **Bottom cut:** Gemini views end at z = -1.26. Front-photo rows below that are left out of the loss. `--view_crop` then removes every Gaussian that projects below that row in any training view, so the sheets and shards under the bust go away.
- **Sparse-view helpers:**
  - anchor + k-NN opacity dropout (DropAnSH-GS)
  - signed-mask floater pruning, where rows outside the loss count as background
  - Difix3D+ (`nvidia/difix_ref`): fixes renders at the missing 10° yaws, which are then used as low-weight pseudo views. It runs in a separate conda env called `difix`, through `difix_fix.py`.
- **Optional anti-needle settings**, tested but not used in the final run:
  - `--w_erank 0.01` (ERankGS effective-rank loss)
  - `--needle_r 10` (cap on the longest-axis to middle-axis ratio)

  They remove more than 99% of the needle-shaped Gaussians. The plain run (E0) was kept because it looked best.

## What was compared

All comparisons are rendered at 10° yaw steps or at five yaws that are not in the training set (`facesplat/tmp/cmp*.png`, `turn360_*.mp4`).

| Run | Result |
|---|---|
| FaceLift output only | clean front, blurry elsewhere |
| 6 Gemini views | shards between the training angles |
| 14 views (v2) | good head; sheet below the bust |
| + bottom cut | sheet gone, black shards at the bust edge |
| + view crop | shards gone, bust ends at the collar |
| Difix: none / 15k+20k / 10k+15k+20k | more Difix gave cleaner back hem and neck; no identity drift once used from 10k on |
| 20k / 30k / 50k / 100k | little visible difference at portrait size; 50k chosen |

## Credits

- [FaceLift](https://weijielyu.github.io/FaceLift): code under Apache-2.0, model under the Adobe Research License
- [gsplat](https://github.com/nerfstudio-project/gsplat): Apache-2.0
- [Difix3D+](https://github.com/nv-tlabs/Difix3D): NVIDIA license, non-commercial
- Gemini (Nano Banana): reference views
- [Spark](https://github.com/sparkjsdev/spark) and [three.js](https://threejs.org): MIT
