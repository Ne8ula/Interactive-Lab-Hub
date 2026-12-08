# Door wiring and service access

[Labelled wiring cutaway](../hardware/cad/single-frame/wiring-cutaway.svg) · [Editable Blender assembly](../hardware/cad/single-frame/door-study.blend) · [Visitor view with the door open](../hardware/cad/single-frame/aperture.png)

The Pi, its cooler, USB audio, and servo driver sit in the masonry pump house. Four cable groups pass under the stone cover on the cured resin. The display connections terminate behind the screen. Two smaller looms continue up the stationary frame to the rear-access compartment inside its top rail. The leaf carries the magnet and strike. The hinge can swing without pulling a cable.

For the demo-day build, use the DSI display, Fusion HAT+ audio, piezo comparator, reed switch and VL53L0X connections in the [wiring diagram](../hardware/cad/single-frame/door-to-pump-house-wiring.png). The door swings freely. Leave the servo, its power supply and bolt switch disconnected. Their rows below document the bench prototype.

## Display hookup for this enclosure

The supplied product image shows the Pi stacked behind the display. Its spring pins supply power in that configuration. This enclosure uses **Method 2** of the Hosyond manual because the Pi is in the pump house. With power disconnected, use the display’s two-pin power lead and the DSI ribbon. The Pi plays the selected pre-rendered film locally. [Hosyond B0D3QB7X4Z manual, Method 2](https://device.report/manual/20061638)

| From | To | Physical path |
| --- | --- | --- |
| Pi 4 Model B **DISPLAY** socket, 15-way | Display **MIPI DSI**, 15-way | Use a 1 mm pitch, 15-to-15-contact reverse FFC matching the Hosyond manual. The Pi DISPLAY socket is by the microSD end of the board. The separate CAMERA socket is for CSI. Unplug power, open both retainers, match the contact faces to the manual, seat the ribbon squarely and close the retainers. |
| Pi J8 **physical pin 4**, +5 V | Display power connector marked **+5V** | Run with its return beside the ribbon. Verify the printed labels at both ends. |
| Pi J8 **physical pin 6**, GND | Display power connector marked **GND** | Second conductor of the same polarized lead. The two pins are physical header positions. |

The Hosyond manual lists 50 mm and 100 mm reverse ribbons for a side-by-side bench test. The Pi 4 pump-house route measures **176.9 mm** along the modeled centerline. For installation, dry-fit a longer matching cable and allow additional length for connector insertion, gentle bends and opening the service cover. [Hosyond cable list and diagrams](https://device.report/manual/20061638) · [Pi 4 Model B drawings](https://pip.raspberrypi.com/categories/545-raspberry-pi-4-model-b)

## Harness and pin schedule

Numbers in the **J8** column are physical Raspberry Pi header positions. BCM numbers identify software GPIOs. Cable colors in the cutaway identify bundles. Follow the board markings for conductor order. The drawing uses separate insulated sensor terminals at the junction, including independent knock, reed and bolt signals.

| Group | J8 or supply | Destination | Conductors and routing |
| --- | --- | --- | --- |
| 01 / 02 · Display | Pi 4 DISPLAY and J8 **4 / 6** | Hosyond DSI and two-pin power | Ribbon and separate +5 V / GND pair, as above. |
| 03 · Servo | J8 **1** = 3.3 V, **3** = BCM2 SDA, **5** = BCM3 SCL, **9** = logic GND | PCA9685 **VCC, SDA, SCL, GND** | A separate regulated 5 V motor supply feeds **V+** and **GND** at the driver. Run a three-wire extension from CH0 to the inline plug behind the display. On the Miuzei lead, orange/yellow goes to **PWM**, red to **V+**, and brown to **GND**. Check continuity through the extension. |
| 05 · Knock | J8 **15** = BCM22, regulated 3.3 V and common | Protected knock comparator **DO**; piezo on stationary door stop | The disc feeds the comparator input. The comparator drives the Pi input. Verify this module's supply, output level and idle polarity. Test knocks on the latched door after setting stop pressure. |
| 05 · Door position | J8 **11** = BCM17 and common | Normally open reed switch | Switch to GND with Pi pull-up. Closed leaf brings the embedded magnet to the reed. Measure actuation through the finished woodwork. |
| 05 · Latch feedback | J8 **16** = BCM23 and common | Lever microswitch **NO / COM** | Set the switch so physical bolt engagement closes NO to COM. Confirm its release independently of the commanded servo position. |
| 05 · Approach | Shared J8 **1 / 9 / 3 / 5** | VL53L0X 3.3 V-compatible breakout | VIN, ground, SDA and SCL respectively. Address 0x29. Aim the optical window at the visitor. Dry-fit the location before fastening. |
| Audio and cooling | Two Pi USB-A ports | USB mic, USB-powered USB-audio speaker and passive SoC heatsink | Route USB plugs behind the vent baffles. The modeled heatsink needs no electrical connection. Keep the vent openings clear. |
| Power entry | Official 15 W USB-C Pi supply (5.1 V, 3 A) and separate regulated 5 V motor supply | Pi USB-C, PCA9685 V+ and GND terminal | Route low-voltage leads up through the underside of the pump house. The exhibition table needs a matching concealed cable entry. Keep the positive rails separate and connect the signal grounds. |

The GPIOs and servo channel match the mechanical prototype in the repository. The DSI screen provides the animated reveal. [Prototype code](../raspberry-pi/door_proto.py) · [Raspberry Pi GPIO and connectors](https://www.raspberrypi.com/documentation/computers/raspberry-pi.html) · [Adafruit PCA9685 pinout](https://learn.adafruit.com/16-channel-pwm-servo-driver/pinouts) · [Miuzei wiring guide](https://m.media-amazon.com/images/I/81F4i08tWwL._SL1500_.jpg)

The DSI display presents the room-specific QR after the room reveal. Verify that a phone camera can scan it through the finished frame at normal viewing distance.

Choose a servo supply rated for motor stall current. Check its polarity and the common signal return before connecting power.

## What still needs the physical parts

The servo route measures 145.9 mm from the driver to the inline connector and 214.6 mm from that connector to the motor. A nominal 200 mm three-wire servo extension gives room at the driver end. Keep the factory plug accessible behind the display, then check the actual connector thickness against the modeled 9 × 4 × 19 mm allowance. [Miuzei installation drawing](https://m.media-amazon.com/images/I/71vrvsgBL3L._SL1500_.jpg)

The Hosyond connection method is documented. The GPIO assignments are design choices. The third-party modules, exact connector positions, right-angle USB plug clearances, cable slack, audio response through the baffles, and sensor coupling are provisional. Fit and check the unpowered harness first. Bring up the Pi and screen alone, then each input, then the separately powered outputs. Look for exposed wires with the real door open and the USB and board indicators illuminated. Check cooler temperatures with the lid installed. For the public-facing display, start the portal viewer full-screen with its cursor hidden, including during loading and recovery.
