# Anywhere Door print checklist

Print one of each of the 12 assembly parts at 100% scale in millimeters. The previous 13-part slice used **791 g** of Bambu PLA Matte White. Re-slice the current solid-top frame and magnet panel for updated totals. Use the linked ZIP for current STLs. A fresh 1 kg spool covers the estimated single-printer run. The water surface is poured separately into the printed deck.

[Download the 12 assembly STLs](single-frame/door-fit-parts.zip) · [View the assembly reference](voxel-magic/assembly-reference.png)

## Individual parts

Each time is for one part printed alone, including printer preparation. The listed times and plate totals come from the earlier slice. Use the updated frame and magnet panel from the current package.

| Part file | Qty | Orientation used | X1 Carbon | X1 |
|---|---:|---|---:|---:|
| [water-deck.stl](single-frame/water-deck.stl) | 1 | Paving up | 3 h 53 min | 3 h 53 min |
| [water-plinth.stl](single-frame/water-plinth.stl) | 1 | Open cavity up | 2 h 58 min | 2 h 58 min |
| [door-frame.stl](single-frame/door-frame.stl) | 1 | Rear-cover seat down | 4 h 30 min | 4 h 31 min |
| [door-leaf.stl](single-frame/door-leaf.stl) | 1 | Decorated front up | 4 h 33 min | 4 h 34 min |
| [frame-back.stl](single-frame/frame-back.stl) | 1 | Broad face flat | 1 h 03 min | 1 h 03 min |
| [pump-house.stl](single-frame/pump-house.stl) | 1 | Open enclosure up | 4 h 05 min | 4 h 05 min |
| [pump-house-cap.stl](single-frame/pump-house-cap.stl) | 1 | Flat roof down, locating lip up | 50 min | 50 min |
| [door-sill.stl](single-frame/door-sill.stl) | 1 | Frame slot up | 28 min | 28 min |
| [ribbon-channel.stl](single-frame/ribbon-channel.stl) | 1 | Solid roof down | 27 min | 28 min |
| [door-strike.stl](single-frame/door-strike.stl) | 1 | Bolt pocket up | 9 min | 11 min |
| [inner-door-tap-panel.stl](single-frame/inner-door-tap-panel.stl) | 1 | Recesses up | 9 min | 9 min |
| [tap-panel-backing.stl](single-frame/tap-panel-backing.stl) | 1 | Broad face flat | 9 min | 9 min |

## Seven-plate print plan

Earlier layout previews show the [frame](plate-3-door-frame.png), [leaf](plate-4-door-leaf.png), [back cover](plate-5-frame-back-cover.png), [pump house](plate-6-pump-house.png) and [small parts](plate-7-layout.png). Use the current STLs for slicing.

| Plate | Parts | X1 Carbon | X1 |
|---:|---|---:|---:|
| 1 | Water deck | 3 h 53 min | 3 h 53 min |
| 2 | Water plinth | 2 h 58 min | 2 h 58 min |
| 3 | Door frame | 4 h 30 min | 4 h 31 min |
| 4 | Door leaf | 4 h 33 min | 4 h 34 min |
| 5 | Frame back | 1 h 03 min | 1 h 03 min |
| 6 | Pump house and cap | 4 h 49 min | 4 h 49 min |
| 7 | Sill, ribbon channel, strike, inner tap panel, and backing | 51 min | 52 min |
| | **Earlier slice including the insert** | **22 h 37 min** | **22 h 40 min** |

With both printers available, run plates **1–3 on the X1 Carbon** (11 h 21 min, about 445 g) and **4–7 on the X1** (11 h 17 min, about 346 g). Start both together and allow additional time for cooling, plate changes and removing supports. Each printer needs its own filament supply.

## Optional header fit check

Print one [header fit sample](single-frame/fit-test/header-fit-sample.stl) before the full frame to check the real servo, latch, sensors and wiring. Print with the rear-cover seat down. The sample adds about **45 g** and **1 h 51 min** on either model. Printing the assembly and sample on one machine totals **24 h 27 min on the X1 Carbon** or **24 h 31 min on the X1**, using about **836 g**.

## Slicer settings

Bambu Studio 2.9.2.62, Bambu Lab X1 Carbon or X1 with a 0.4 mm nozzle, Bambu PLA Matte, 0.20 mm Standard, two walls, 15% sparse infill and Textured PEI Plate. Automatic tree supports were enabled on the frame, leaf, pump-house plate, sill-and-trim plate and header fit sample. Individual times for parts on grouped plates use the same support setting as their group. Times come from the total estimated time in the generated G-code, rounded to the nearest minute after summing. Physical print times and hardware fit still need bench verification.

[Assembly and resin instructions](README.md) · [Bambu Studio release](https://github.com/bambulab/BambuStudio/releases/tag/v02.09.02.62)
