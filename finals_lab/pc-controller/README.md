# Anywhere Door room authoring and portrait preview

## The 24 illustrated exhibit rooms

Open the [emotion room collection](http://127.0.0.1:4317/rooms) on the authoring PC. Each label has a stable link, such as [peaceful](http://127.0.0.1:4317/rooms/peaceful). A finished room plays the 17-second entrance with its own artwork and depth, then opens in the interactive point-cloud, mesh and Gaussian splat viewer. Reduced-motion playback goes directly to the room. Drag or use the arrow keys to look around. Select **Save room GIF** to download the finished keepsake.

For read-only playback, run `node pc-controller/preview.mjs --school` from the repository root with Node.js 24 or newer. No keys or visit database are required. To build new entries outside the saved gallery, use `node pc-controller/preview.mjs --build-collection` with the credentials and budget described below. Saved labels are skipped. The build reads the [24 finished portraits](../output/anywhere-door), maps depth with Atlas, requests twelve overlapping RGBD views and reconstructs a draft splat and textured surfaces. It uses the scene briefs and reserves credits through the same SQLite ledger as live visits. An interrupted build reuses the visit ID and saved Atlas operations for each portrait.

Named GLB meshes and SPZ splats are available in [the model folder](../output/anywhere-door-atlas). The same folder holds camera settings in `gallery.json` and compressed point clouds and depth maps for each entrance. The [Pi staging guide](../docs/EXHIBIT_SETUP.md) covers portrait films and phone-reachable keepsakes.

After the viewer records each loop, its [named keepsake GIF](../output/atlas-school-pi/keepsakes) is ready for the exhibit’s phone-reachable host.

The [H.264 source films](../output/anywhere-door-films) contain only the 720 × 1280 canvas. To record missing films with the server running, use `node pc-controller/record-emotion-films.mjs`. Append one or more emotion labels to select rooms. The recorder uses FFmpeg, FFprobe and Playwright Chromium. For an existing installation, `DOOR_PLAYWRIGHT_MODULE` can point to the installed `playwright-core` module and `DOOR_CHROME_PATH` to Chrome. The MP4 comment contains the measured reveal time for `prepare_room.py`.

These PC tools prepare visual material ahead of the exhibition. The installed door runs [the Pi emotion-room controller](../docs/EXHIBIT_SETUP.md). Use the existing entrance and reconstructed-room viewers to capture a portrait film for each wheel label. Keep the original on-screen loading and reveal in the export. Stage each finished source with its room-specific URL using `prepare_room.py`; the Pi setup guide gives the timed QR sequence. The 24 files are staged on the Pi before opening day. The generation endpoints below are for authors working on those assets.

In Windows PowerShell, run `node pc-controller/preview.mjs` from the repository root with Node 24 and FFmpeg 8 on PATH. Open [New destination](http://127.0.0.1:4317/new), describe a place and select **Generate room**. A short idea or a brief of up to 12,000 characters can start a visit. The controller uses `OPENAI_PROMPT_MODEL` (default `gpt-5.4-nano`) to expand broad ideas, condense overloaded requests and keep clear descriptions verbatim. Sunburst paints the private reference with the installation’s fixed style and framing. The prompt model reads that image to describe its visible layout for Atlas. Atlas generates twelve overlapping color and depth views and reconstructs the splat. Drag or use the arrow keys to explore the [room](http://127.0.0.1:4317/room).

New visits request a 1008 × 1792 painting. The 720 × 1280 doorway looks through its center, leaving 144 source pixels on each side and 256 above and below for movement. Atlas maps the entire field at 720 × 1280. Older paintings use a smaller reserve. During the first mapping pass the viewer separates surfaces at depth jumps, extends background color behind nearer objects, and uses that estimate under the measured points until the splats and reconstructed surfaces cover it.

The room starts with a point cloud, reveals the reconstructed Gaussian centers and fades into textured surfaces and splats at 720 × 1280. The image reader identifies a focal object and a point on its body. The controller grows a silhouette from connected depth samples, aims overlapping cameras toward the object and uses the available foreground clearance to scale the forward and sideways movement. When there is sufficient depth support, the GLB includes a separate named mesh for the visible parts of that object. Scenes without a bounded subject use the room depth to plan the camera path.

The controller triangulates the doorway view at two-pixel intervals and cuts triangles at sharp depth changes. A second view can support exposed details on the focal object. Other areas require matching color and depth in three views. The GPU uses the mesh depth when drawing splats. The local mesh rebuild runs alongside Atlas splat generation. Dimensions are estimated from generated views. The white-door GIF records 96 frames over 9.6 seconds at 360 × 640 for rooms with reconstructed surfaces. The [operator comparison](http://127.0.0.1:4317/compare) displays the source artwork for evaluation.

At the configured rates a full new visit reserves 662 Atlas credits on confirmation. Reference depth costs 2, twelve RGBD views cost 160, and the draft splat costs 500. OpenAI usage is billed separately. Existing six-view jobs keep their original reservation. The controller saves both briefs in the private visit folder, reuses the Atlas brief on retries, and rebuilds the mesh locally from camera poses and depth. Reloads reconnect to the existing visit. The room viewer records the GIF when the reconstruction is ready. [Atlas reconstruction](https://docs.atlas.worldlabs.ai/posed-images-to-splats) · [Atlas Studio rate card](https://atlas.worldlabs.ai/assets/task-pricing-DZ0V6Cdm.js)

## What the visitor sees

One live test of “A red armchair in a reading room” took 49.4 seconds from **Generate room** to the first depth cloud, 111.3 seconds to the reconstructed assets, 118.8 seconds to the fully revealed room, and 124.7 seconds to the downloadable GIF. These are cumulative times from one Chrome run on the controller PC. The provider queues, scene content and display hardware can change the result. A subsequent local pass corrected the chair’s contact with the rug using the saved depth views. The test mesh contained 45,327 triangles.

### Compare Shado and OpenAI

Add your OpenAI Platform project key to `OPENAI_API_KEY` in the git-ignored `pc-controller/.env`. Open or refresh the [side-by-side comparison](http://127.0.0.1:4317/compare) and select **Generate OpenAI image**. The server requests one billable PNG, then saves it locally. Refreshing the page reuses the result. The saved Shado winter garden provides the baseline, so this comparison needs only the OpenAI key.

The preset uses `OPENAI_IMAGE_MODEL=gpt-image-2.6-sunburst` and `OPENAI_IMAGE_QUALITY=high`. The server sends the winter-garden prompt and the film-still board to the OpenAI Images edits endpoint at 1008 × 1792. Expand **OpenAI prompt and reference** to inspect the settings. The saved Shado comparison image was made with both the film board and the observatory image. [OpenAI model documentation](https://developers.openai.com/api/docs/models/gpt-image-2.6-sunburst)

OpenAI is the default for new destinations. To switch providers, set `DOOR_IMAGE_PROVIDER=openai` or `shado` and restart the preview. Both live paths use the project's Atlas depth settings.

### Entrance playback

The authoring server also runs the [four early entrance studies](http://127.0.0.1:4317/entrances) locally.

The entrance follows the supplied 17-second motion reference. A distant opening is visible immediately. Fine longitudinal lines describe the floor and walls. Scene-colored points gather, thin back to lines, and brighten again. The WebGL renderer draws 147,456 depth-positioned samples and uses the outer-field brightness measured from the reference at half-second intervals. At readiness, the scene settles into its full color image over 1.25 seconds. Reduced-motion playback uses a stationary view and a short fade.

The camera approaches the final composition from farther back. Nearby points expand away from the sightline faster than distant ones. Light flecks and floor markings continue outward across the 17-second cycle boundary during a long wait. The final frame lines up with the destination and its keepsake. [Watch the joyful entrance](../output/anywhere-door-films/joyful.mp4).

## Film references and generation

![Eight widescreen film stills arranged in pairs, one film per row](../docs/film-references.jpg)

| Film, top to bottom | Left still | Right still | Apply it in the door |
| --- | --- | --- | --- |
| The Garden of Words | [Rain on a garden pond](https://www.cwfilms.jp/products/assets_c/2018/09/kotonohanoniwa_sub01-thumb-880xauto-56.jpg) | [Pavilion and umbrella](https://www.cwfilms.jp/products/assets_c/2018/09/kotonohanoniwa_sub02-thumb-880xauto-57.jpg) | Layer leaves at the near edge. Leave a brighter opening along the path. |
| Your Name. | [Comet above the rooftops](https://www.cwfilms.jp/products/assets_c/2018/10/story_kiminnonaha01-thumb-880xauto-724.jpg) | [Two figures above the clouds](https://www.cwfilms.jp/products/assets_c/2018/10/story_kiminnonaha08-thumb-880xauto-731.jpg) | Let a small, bright feature carry across a dark field. Use warm light to separate the far horizon. |
| Weathering With You | [Sunlit cloud tower](https://www.cwfilms.jp/products/assets_c/2021/06/tenki_01-thumb-880x492-1146.jpg) | [Rain striking water](https://www.cwfilms.jp/products/assets_c/2021/06/tenki_08-thumb-880x492-1153.jpg) | Paint clouds in broad planes. Reserve small, sharp highlights for the nearby wet surface. |
| Suzume | [Door in flooded ruins](https://www.cwfilms.jp/en/products/assets_c/2023/08/0-thumb-880xauto-1369.jpg) | [Door on a blue ridge](https://www.cwfilms.jp/en/products/assets_c/2023/08/5-thumb-880xauto-1374.jpg) | Use reflection or converging slopes to guide the eye to a single distant subject. |

Each pair comes from the film's official CoMix Wave Films gallery. The board preserves the full widescreen compositions and serves as the sole visual reference. The offline samples use disparity maps estimated locally with Depth Anything V2 Small.

The Shado destination template takes one image from **DOOR_STYLE_REFERENCES**. The **Framing master** text card records display dimensions. The Hosyond panel has a native portrait raster of 480 × 800 px and a physical active area of 87.02 × 154.68 mm. The 1008 × 1792 artwork follows the physical 9:16 proportions. Shado sets 9:16 at 2K and the controller normalizes its output. [Hosyond display manual](https://device.report/manual/20061638)

Live Atlas depth estimation starts with the selected provider’s finished color plate. For a separate Atlas text-to-image generation, build the JSON from the same art direction and display dimensions with the following command from the repository root.

```powershell
node --input-type=module -e "import {atlasSceneRequest} from './pc-controller/vision.mjs'; console.log(JSON.stringify(atlasSceneRequest(process.argv[1])))" 'A hillside station after rain'
```

In live mode, confirmation assigns a visit ID, starts generation and signals unlock. On the PC, confirmation simulates opening. On hardware the reed switch will supply the opening event. The cached sample gives the visitor something to see while the new destination is being generated. The point field switches to the visit's actual color and depth when they arrive, then resolves. A failed live request is reported to the operator.

The [earlier Atlas tidal hall](http://127.0.0.1:4317/?sample=atlas) predates the illustrated direction. Atlas produced its portrait and estimated depth in one operation, `58b7ea7270614bf7ab666b33c60e141c`, seed `41913`.

## Generate for the installed display

| Composition feature | Initial specification |
| --- | --- |
| Canvas and mask | Compose a 9:16 portrait frame. The active surface is 87.02 × 154.68 mm. The opening is 80 × 143 mm with 3.51 mm masked on either side, 8.03 mm above and 3.65 mm below. The preview and GIF crop share these coordinates. |
| Threshold | Ground, water or flooring must reach the entire lower edge of the visible opening. A second threshold, stair lip, aerial view or painted door breaks continuity with the tabletop. |
| Camera and sky | Level camera with upright verticals. Start the vanishing point about 54% down the visible opening. Aim for at most one fifth open sky. Use the destination's own canopy, upper walls, eaves or geology where appropriate. |
| Depth and motion | Keep the defining subject in the central two thirds, with a near surface and a distant landmark. The room keepsake uses a slow sideways camera sweep and forward approach, with a smaller tilt and moving foil reflections on the door. |

These composition values are starting targets for the image model. The physical mask is enforced in pixels. Sky coverage and sill alignment need visual review across generated destinations. The drawing study and the live prompt are separate. [Prompt and dimensions](vision.mjs) · [CAD drawing](../hardware/cad/single-frame/frame-dimensions.svg)

## Connect live generation

1. For the optional Shado provider, in Shado Studio, use **People → Connect an agent → Copy for agent** in the lab canvas. Run the connection command locally. Use the CLI path and profile it returns, and the canvas ID. The profile needs generation access to **nano-banana-2-reference**. Set `SHADO_STYLE_GET` to the film-board Get node ID. A fresh canvas uses the bundled film-still board. Shado handles its own authentication.
2. Edit the local, Git-ignored `.env` in this folder. On a new checkout, copy `.env.example` to `.env` first. Set `OPENAI_API_KEY` and `WLT_API_KEY` for Sunburst with Atlas depth. Shado uses `SHADO_CLI`, `SHADO_PROFILE` and `SHADO_CANVAS`. The initial Shado quote ceiling is US$1 per image, independently configurable in `SHADO_MAX_USD`.
3. Enter the current Atlas console rate per single input image for `images2PosedRGBD` in `ATLAS_RGBD_CREDITS`. Use a conservative integer upper bound if the displayed rate is fractional. Restart the preview, enter the agreed vision and confirm. The preview selects live generation when configured. A real run establishes authenticated access.
4. Set `ATLAS_ROOM_BUDGET_CREDITS` to the authorized cumulative room allowance. The controller checks the full price before contacting either provider. An interrupted reference releases the unused room reservation and keeps the depth estimate if submission was attempted. [Atlas billing](https://docs.atlas.worldlabs.ai/billing)
5. The local SQLite ledger and new visit files live in `.visits`. Deleting that folder resets local accounting. Set `ATLAS_ROOM_BUDGET_CREDITS` to the remaining allowance before starting a fresh ledger. Each successful visit has its own private reference, saved prompts, room assets and keepsake.

## Keepsake and hardware handoff

Each destination sits inside the same chipped white door frame. Moss, grass and trailing leaves grow along its upper-right lintel and lower-left sill. Flipping the interactive card shows the six-panel door and brass knob. The GIF records the front using the same Three.js r180 renderer and Cindermane foil shader. [Official Suzume door still](https://www.cwfilms.jp/en/products/assets_c/2023/08/0-thumb-880xauto-1369.jpg)

The bundled keepsake runs locally. To rebuild after edits, run `npm ci --prefix pc-controller/keepsake` and `npm run build --prefix pc-controller/keepsake`. The build verifies all four ThreeUI source hashes before applying the door artwork. [Registered ThreeUI source](https://threeui.com/source-code/dark-souls-holo-card.json)

The PC preview creates a persistent visit URL at confirmation and exports the room as 96 frames at 10 fps. Offline study cards use 36 frames. Select the revealed door to open the keepsake page once encoding finishes. The same URL continues to serve that visit after reset. The URL currently belongs to the loopback PC server. Phone access requires a phone-reachable keepsake host for the visitor’s phone. Stage the exhibit QR with the final, phone-reachable URL for that emotion’s page or GIF.

## Verification before the lab

- Confirm multiple distinct live destinations, including an interior and an exterior. For each, time confirmation to first fully visible world with the PC reveal starting automatically. Log late or failed runs alongside successes. Extend measurements to the first displayed Pi frame once connected.
- Start a second visit after the reveal. Verify that the old keepsake link retains its own GIF. On hardware, also test delayed opening and closure during generation.
- Look at the visible sill, sky, central subject and sway at the intended tabletop viewing distance. Verify release sensing and a phone scan on the physical display.
