# 3D models and textures

All from Poly Haven (https://polyhaven.com), CC0 licence, except `vehicles/` and `attendant/` (below). Each folder name in `public/models/` is the
model name on the site. Textures in `public/textures/`: old_wood_floor (floor), decrepit_wallpaper (wall),
wool_boucle (wool), floor_tiles_06 (bathfloor), checkered_pavement_tiles (kitchenfloor),
long_white_tiles (kitchentile), rough_linen (linen), concrete_floor_worn_001 (garagefloor) and concrete_wall_008
(concrete).

`public/textures/moon.jpg`: Moon map from the "CGI Moon Kit", NASA's Scientific Visualization Studio
(Lunar Reconnaissance Orbiter images). https://svs.gsfc.nasa.gov/4720 (credit: NASA).

The model geometry is compressed with Meshopt (glTF-Transform `meshopt`, level medium). A model added later
works with or without it.

The model textures were reduced to 512 px (except the bed and the sofa).

`carol/carol.glb`: "Hight Quality Realistic Girl Character" by hammer.gamedev, CC BY 4.0; what was changed is in its own LICENSE.txt.
Her walk and run come from a model by Grab3D (CC0 1.0, AI-assisted), who also made `man/man.glb`.
`carol/pyjamas.glb`: made for the game. The top and the shorts follow the shape of her shirt and trousers (same author and
licence as `carol.glb`); the bare legs are those of MakeHuman's base mesh, CC0 1.0 (http://www.makehumancommunity.org/).

`vehicles/*.glb`: cars and motorbike from Mint (https://mint.gg/free-3d-models), published there as
CC0 1.0. Each file name is the model name on the site.

`vehicles/carol-4x4.glb`: "Soft-Top 4x4" by Vinish (https://vinish.dev/free-3d-models/offroad-4x4s),
licence CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changed here: repainted black,
chrome wheels, bumpers, steps, grille and mirrors, and the driver's door and the tailgate split from the body,
and the covers of the back wheels taken out of the trunk.

`public/textures/brick_*`, `stone_*`, `darkbrick_*`, `palebrick_*`,
`whitebrick_*` and `redbrick_*`: Poly Haven (red_brick_03,
sandstone_blocks_08, brick_wall_10, brick_wall_09, brick_wall_02, red_bricks_04), CC0.

`textures/denim_diff.jpg`, `textures/denim_nor.jpg`: "Denim Fabric" from Poly Haven
(https://polyhaven.com/a/denim_fabric), CC0.

`hands/left.glb`, `hands/right.glb`: generic hand of `@webxr-input-profiles/assets` 1.0.20, copyright Amazon, MIT
(`hands/LICENSE.txt`). The claws, skin and arms are added in the game.

`bedding/blanket.bin`: made for the game, the shapes of the blanket from a cloth simulation.

`attendant/woman.glb`: the avatar "Female_Adult_01" and the animation "f_idle_neutral_01" of the Microsoft Rocketbox
Avatar Library (https://github.com/microsoft/Microsoft-Rocketbox), Copyright (c) 2020 Microsoft, MIT licence
(`attendant/LICENSE.md`). Changed here: converted to GLB, in metres, the textures reduced, the shirt recoloured dark
grey, the idle kept at half its rate. Her apron and cap are made in the game.

`grandmother/grandmother.glb`: built from MakeHuman's base mesh, targets, skin and hair, CC0
(`grandmother/LICENSE.md`).
