# Suzume door with an integrated display frame

[12 printable STLs](single-frame/door-fit-parts.zip) · [Resized door leaf](single-frame/door-leaf.stl) · [One-piece frame](single-frame/door-frame.stl) · [Editable Blender assembly](single-frame/door-study.blend) · [Open door](single-frame/aperture.png) · [Wiring cutaway](single-frame/wiring-cutaway.svg) · [Pin schedule](../../docs/HARDWARE_AND_WIRING.md)

![Assembled six-panel door on the cast water, with the screen inside a single ivory frame.](single-frame/assembled.png)

The six raised panels and knob relief come from the supplied Zayuti miniature. The enlarged leaf has new working hinges on the visitor's right. One structural frame forms the jambs, screen mask, display pocket and latch compartment. Its rear cover follows the same outline. The Pi and audio hardware live in the low masonry pump house behind the scene.

## Frame and leaf dimensions

[Dimensioned front and side elevations](single-frame/frame-dimensions.svg)

| Feature | Nominal dimensions |
| --- | --- |
| Paneled portion of moving leaf | 97 mm wide × 180 mm high, excluding hinge projections |
| Visible fixed frame | 112 mm wide × 191 mm high, from sill to top |
| Installed height above cured resin | 196.5 mm, including the 5.5 mm sill |
| Frame depth | 45 mm including the rear cover, excluding knob and hinge projections |
| Leaf recess | 98.6 × 181.6 mm |
| Clear opening onto the portrait display | 80 × 143 mm |
| Hosyond module and modeled seat | Module 102 × 164.89 × 12.25 mm. Seat 103.2 × 166.09 mm |
| Hinge bores | 2.3 mm diameter for trial 2 mm smooth metal pins |

For slicer layout, the leaf STL spans 100.43 × 13.62 × 180.00 mm including both knobs and the hinge barrels. The frame STL spans 112.00 × 46.80 × 195.14 mm including its barrels and the tongue that seats inside the sill.

The portrait active area measures 87.02 × 154.68 mm. The mask overlaps the nominal pixels by 3.51 mm on each side, 3.65 mm at the bottom and 8.03 mm at the top. The open-door render shows the active region in blue. The physical display and its connector clearances still need checking.

## Assembling the door

The CAD study includes the earlier servo latch. The installed door opens by hand. For the final build, skip the servo, bolt and latch switch and follow the [exhibit setup](../../docs/EXHIBIT_SETUP.md).

### Top rail and hardware fit

The original separate lintel and cap reached 7.7 mm higher than the integrated head. The large opening in the back of the current frame provides access above the display. The matching rear cover closes it. The front face of the top rail is solid. [Rear close-up with the cover removed](single-frame/header-open.png)

The main upper pocket is 107 mm across × 33.4 mm deep × 17.8 mm high before local screw bosses. The individual sensors also use a lower recess ahead of the display. The exported frame has 2.09 mm of roof at nine sampled locations above the pocket. The modeled Miuzei servo case has 1.8 mm to the closed rear cover. These are nominal clearances before print variation.

The Miuzei four-pack drawing gives an overall mounting span of 32.2 mm, case width of 12.1 mm and height to the bare shaft tip of 29.2 mm. Install the servo sideways on the two printed lands. The 1.6 mm pilot holes are 27.8 mm apart and 6 mm deep. Match screw diameter, head clearance and engagement on the sample. Use the included 19.5 mm single-arm horn. Horn thickness, screw heads, flange thickness and cable exit are fit allowances. [Miuzei installation drawing](https://m.media-amazon.com/images/I/71vrvsgBL3L._SL1500_.jpg)

The CAD check uses the exported frame and cover and five positions across the latch release. It checks the stationary hardware, rotating horn, bolt, display, plug allowances and frame cable runs for solid interference. Intended mating parts and cable terminations are excluded. A separate test sweeps each header component's bounding box straight in from the open rear with the display removed. The bolt installs axially in its guide. Fit the actual screws, linkage, switch, spring and wiring on the sample. [Clearance report](single-frame/header-clearance.json)

For a bench fit, print the **35.19 mm tall header sample** at 100%. It is a full-width section cut from the production frame. Fit the sensors first, then the bolt, servo with its actual horn and switch. Plug in the leads and cycle the latch by hand. Check that the bolt clears the strike and actuates the switch. Lay a flat edge across the rear cover seat to see whether the plugs, leads and mount hardware project into the cover. The sample is separate from the 12 assembly STLs. [Header fit sample STL](single-frame/fit-test/header-fit-sample.stl)

### Full assembly

1. Use **door-leaf.stl**, **door-frame.stl** and **door-sill.stl** from this revision together. Print at 100% in millimeters. The geometry already includes its handedness. Coordinates preserve assembly position, so lay each part on the bed separately in the slicer. The original archive supplies the optional bricks shown in Blender. Add artificial vines by hand after assembly, keeping the hinge and removable rear cover clear.
2. Fit each central leaf knuckle between its two frame knuckles. Trial-fit two 2 mm smooth pins through the 25.2 mm hinge stacks, then secure the ends clear of the moving joints. Check the knob, strike and painted edges throughout the outward swing before bonding trim.
3. Load the display and stationary hardware from the rear. Center the screen behind the aperture and confirm the lit border before making retainers to the actual module. Route the ribbon and power pair down the back and through the covered bridge. The rear cover has six 2.4 mm clearance holes over 1.7 mm pilots for trial M2 fasteners. Select lengths against the actual installation.
4. Fit the magnet panel, its backing and the strike to the leaf. The existing filenames are inner-door-tap-panel.stl and tap-panel-backing.stl. The reed, piezo and latch stay in the frame. Test with the covers in place. The moving leaf needs no wires.
5. Scrub frames 1 to 91 in Blender to see the latch release and the door open to 85°. Hide the service covers in the Outliner to inspect hardware. The harness objects record their endpoints and modeled lengths. [Wiring cutaway](single-frame/wiring-cutaway.svg)

## Building the ground and water

1. Print **water-deck.stl** at 100% in millimeters with the flat underside on the bed and the worn paving facing up. The part is **212 × 212 × 10.5 mm**. It has a continuous floor, a 3 mm wide rim and a 206 × 206 mm reservoir. The thinnest floor section is about 3.58 mm.
2. Finish the paving while it is accessible. Seal the printed basin with a finish compatible with the casting resin and leak-test it separately from the electronics. Let the basin and finish dry fully, then support it on a level surface.
3. Pour to **2 mm below the rim**. The designed water depth varies from **3.51 to 4.92 mm** across the paving. At that level the modeled cavity holds **166.9 mL** before coatings or added scenery. Use the fill height as the guide and follow the resin maker’s instructions for pour depth and cure.
4. After the resin fully cures, place the flat underside of **door-sill.stl** directly on the water surface. Seat the frame’s locating tongue in the blind slot. The back of the sill supports the integrated frame. The loose scenic bricks also sit on the cured surface.
5. The cable cover doubles as a rear brace. Preassemble its front crossbar to the back of the sill before setting it down. The relieved end steps over the basin rim and lines up with the entry on the pump house. Fasten the rear crossbar from inside the pump house. The modeled joints use paired 2.4 mm clearance holes and 1.7 mm pilots for trial M2 screws. Confirm engagement, screw length, enclosure restraint and the fixed frame-to-sill joint before repeated door pulls. All wires and fasteners run above or outside the pour.

The transparent surface in Blender previews the casting. The ZIP contains only the printable parts.

## Printable parts and digital checks

The ZIP contains the leaf, integrated frame, flush back, sill, door strike, magnet panel and its backing, casting tray, plinth, covered ribbon channel, pump house and pump-house cap. Each STL is re-imported and checked for a closed, connected mesh with positive volume. Run Blender 5.1 in background mode with [build_study.py](build_study.py) and pass the original source ZIP path after `--` to regenerate them.

The Pi 4 Model B uses the four existing pump-house posts on 58 × 49 mm centers. Dry-fit the board with its passive heatsink and USB plugs. The 15-way ribbon leaves the socket marked DISPLAY at the microSD end and turns toward the bridge. The Blender object `01 Display FPC` records the modeled centerline in millimeters. Allow additional length for connector insertion and service slack. The supplied Hosyond uses MIPI DSI and a separate power pair in this configuration. [Display manual](https://device.report/manual/20061638) · [Connection schedule](../../docs/HARDWARE_AND_WIRING.md)

The digital visibility check samples raw hardware and cables with the door closed, partway open and fully open, at five horizontal angles from −60° to +60° and elevations of 5°, 25° and 45°. The test treats resin as transparent and uses the solid top rail. Verify opacity, status LEDs and the underside table entry on the physical build. [Sightline results](single-frame/sightlines.json)

Across 32 poses from latched to 85° open, the leaf, strike and tap trim cleared the fixed frame and sill, screen envelope, rear cover, bolt and decorative masonry. Allow for print tolerances and paint at the hinge when fitting the hardware. [Swing check](single-frame/swing-clearance.json)

## Interaction and hardware placement

1. Position the approach sensor with a clear view of the visitor. Dry-fit the sensor and measure its field at the intended table height. The stationary stop carries knock vibration to the piezo.
2. Two knocks cue the feeling question. After the selected film is ready, the servo retracts the bolt from the strike. The reed detects the physical opening and starts playback.
3. The room holds for 15 seconds before dissolving to its keepsake QR. Ten seconds later the speaker asks the visitor to close the door after scanning. Check camera focus and reflections with the real screen behind the opening. The magnet panel stays passive and the manual release remains accessible behind the rear cover.

## Before fixing the mounts

Photograph the front and back of the actual display and check its visible border, mounting-hole centers, standoffs and connector projection. Provide model numbers or ruler photos of the servo with horn, latch switch, piezo, reed and magnet, distance sensor, mic and speaker. Final servo and switch retention, bolt travel and spring, hinge pin clearance, screen retainers, audio mounts and base fastening require these measurements. Verify the actual door swing against the ivy and threshold, scan the QR through the finished opening, and test access to the heatsink, cables and release with the scenic top in place. These measurements describe the CAD study. See the [finished door](../../README.md#assembled-door) for the physical build.
