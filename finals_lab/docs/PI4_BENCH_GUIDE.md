# Anywhere Door · Raspberry Pi 4 pre-print bench guide

For the demo-day configuration, use the piezo, reed, distance sensor, audio and DSI display. The servo, driver and bolt tests below document the earlier locking prototype. See [the live setup](EXHIBIT_SETUP.md) to run the freely opening door.

**Original bench milestone:** tap a piece of scrap wood twice, type two operator commands, and watch the loose servo turn. Then move the magnet away and back to return to `IDLE` in reed-only mode. You can do the entire test without a printed door.

Steps 1–6 cover the Pi, screen and door mechanics. Steps 7–8 bring up the audio and approach sensor. Step 9 rehearses the emotion-room exhibit using an existing film. Steps 10–11 cover QR pickup and assembly. The [original breadboard drawing](door-prototype-build.html) shows the mechanics connections. The [installation cutaway](../hardware/cad/single-frame/wiring-cutaway.svg) shows where the same cables will go.

## 1. Lay out the parts and label the power leads

| Bench group | Put on the table |
| --- | --- |
| Pi and screen | Raspberry Pi **4 Model B**, microSD, official 15 W USB-C supply (5.1 V, 3 A), passive heatsink if using one, Hosyond 7-inch DSI screen, matching reverse 15-to-15-pin ribbon and two-pin screen power lead |
| Door inputs and latch | Protected knock comparator and piezo disc, normally open reed switch and magnet, optional lever microswitch for bolt feedback, PCA9685 driver, MG90S servo, three-wire extension and separate regulated 5 V servo supply rated for stall current |
| Other electronics | USB microphone and USB-audio speaker **or** Fusion HAT+ audio kit, VL53L0X approach breakout rated for 3.3 V, phone with camera for scanning the on-screen QR. |
| Tools and temporary mounts | Breadboard, jumpers, multimeter, tape, scrap wood or stiff card, ruler and labels. Set aside the spring, manual-release cord, hinge pins, fasteners and servo horn for the mechanical fit. |

Put the Pi and screen on insulating surfaces with their exposed backs clear of loose screws. Label the two supplies **Pi USB-C** and **servo 5 V**. Keep their positive rails separate and share signal ground between the driver and the Pi.

**Before every ribbon, header or breadboard change:** quit the running test, run `sudo poweroff` on the Pi, wait for shutdown and disconnect every supply, including the HAT battery if fitted. Use continuity mode only on an unpowered circuit. Before connecting an unfamiliar DC supply to a board, check its polarity and voltage with the meter in DC volts mode. [Project wiring schedule](HARDWARE_AND_WIRING.md)

## 2. Boot the bare Pi and copy the test files

1. Start with the Pi, microSD and its USB-C supply. Use your existing working Raspberry Pi OS desktop card. For a blank card, use Raspberry Pi Imager on Windows, select Pi 4 and Raspberry Pi OS with Desktop, set your username, Wi-Fi and SSH, then write to the blank card. If SSH is disabled on an existing system, enable it with a keyboard and monitor in `sudo raspi-config` under Interface Options.
2. On the **Pi terminal**, run the commands below. Record the IP address, temperature and throttling result. `pinout` shows the physical header orientation. Find pin 1 on the actual board before wiring.

```bash
cat /proc/device-tree/model; echo
hostname -I
vcgencmd measure_temp
vcgencmd get_throttled
pinout
```

3. On **Windows PowerShell**, open the repo folder. Replace the example login and address below with the ones for your Pi. These commands send just the controller and one saved door clip. The clip gives you a real picture to test on the DSI screen.

```powershell
Set-Location 'C:\Users\alexx\Documents\ClaudeAgent\final-lab'
$piLogin = 'YOUR_USER@PI_IP'
ssh $piLogin 'mkdir -p ~/door-bench'
scp .\raspberry-pi\door_proto.py .\docs\entrance-films\observatory.mp4 "${piLogin}:door-bench/"
ssh $piLogin
```

4. In that **Pi shell**, prepare the bench software. Commands in the remaining steps run on the Pi unless labeled otherwise.

```bash
sudo apt update
sudo apt install -y python3-venv python3-gpiozero python3-lgpio i2c-tools alsa-utils
sudo raspi-config nonint do_i2c 0
python3 -m venv --system-site-packages ~/door
~/door/bin/pip install adafruit-circuitpython-servokit
~/door/bin/python ~/door-bench/door_proto.py --test
```

**Pass:** The board identifies as Raspberry Pi 4 Model B, the baseline reads `throttled=0x0`, the file transfer succeeds, and the last line of the software check is `self-test passed`. If undervoltage is reported with the bare Pi, resolve the supply or cable before adding loads. [Raspberry Pi setup](https://www.raspberrypi.com/documentation/computers/getting-started.html)

## 3. Light up the screen and play the local clip

1. With power disconnected, lay the Hosyond beside the Pi. Open the retainers on the Pi socket marked **DISPLAY** by the microSD end and the screen socket marked **MIPI DSI**.
2. Insert the **15-contact, 1 mm pitch reverse ribbon**. Match its contact faces to the manual photos, seat it evenly and close each retainer. Keep the panel’s rear spring contacts clear of the Pi.
3. Connect physical Pi pin **4** to the screen lead marked **+5V**, and physical pin **6** to screen **GND**. Boot the Pi.
4. On the **Pi desktop**, tap an icon. Open `door-bench/observatory.mp4` from your home folder and play it full screen. Turn the panel upright and choose the matching portrait orientation in desktop display settings. Try a touch near each corner.

**Pass:** You get a stable picture, a moving scene and correctly located touches. If only the backlight comes on, power down and check both ribbon ends, contact orientation and the DISPLAY socket. The short kit cable works on the table. The modeled enclosure route is **176.9 mm** before insertion and service slack. [Hosyond manual and connector illustrations](https://device.report/manual/20061638)

## 4. Wire the controller inputs with the motor supply disconnected

The [complete bench wiring diagram](../output/step4-wiring/07-complete-bench-wiring-with-approach.png) shows the Pi header, display, breadboard and controller inputs. The VL53L0X approach sensor is on the right. For a closer look at the switch legs and clip leads, see the [reed switch close-up](../output/step4-wiring/05-reed-switch-close-up.png).

Power down. On this breadboard the **+ and − rail holes run from 30 on the left to 2 on the right**. The lettered rows extend one column farther to 1. Connect physical Pi pin 1 to the **+ rail** for 3.3 V and physical Pi pin 9 to the **− rail** for ground. Each rail lead can use any free hole on its continuous segment. On split breadboard rails, check continuity to each end you use. Pin numbers in the left column are **physical header positions**. BCM numbers are the names the program uses.

Use the [Pi 4 header map](../output/step4-wiring/01-pi4-header-and-breadboard.png) to locate physical pin 1. The [breadboard close-up](../output/step4-wiring/04-breadboard-close-up.png) shows 30 on the left and 1 on the right. For example, find the printed 4 near the right edge. Connect Pi pin 3 to A4 and the PCA9685 SDA lead to E4. Match your cable ends and component terminals using the [PCA9685 and knock sensor sheet](../output/step4-wiring/02-jumpers-driver-knock.png) and the [switch terminal sheet](../output/step4-wiring/03-switches-and-led.png).

| Pi header | Connect to |
| --- | --- |
| 1 · 3.3 V | PCA9685 **VCC**, 3.3 V-compatible VL53L0X **VIN**, and the supply input of a confirmed 3.3 V knock module |
| 9 · GND | PCA9685 **GND**, VL53L0X GND, knock module GND and both switch returns |
| 3 · BCM2 / SDA | PCA9685 and VL53L0X **SDA** |
| 5 · BCM3 / SCL | PCA9685 and VL53L0X **SCL** |
| 11 · BCM17 | One reed-switch lead. Other lead to ground |
| 16 · BCM23 | Unused with `--no-microswitch`. Optional microswitch **NO** to this pin, **COM** to ground. |
| 15 · BCM22 | Protected knock comparator **DO**. Connect the piezo disc to the comparator input |

With the switches disconnected from power, check each across its own two leads with the meter. The reed should close as the magnet approaches. The microswitch should close only while its lever is pressed. Tape the piezo to scrap wood and tap the wood. **A bare piezo or 5 V digital output can damage the Pi.** If the comparator needs 5 V or its output specification is unknown, leave DO off pin 15 until you have verified a suitable 3.3 V interface. You can still test the switches and servo independently.

Boot the Pi. Run `i2cdetect -y 1`. **Pass:** the PCA9685 appears as `40` at its default address. If absent, check VCC, ground, SDA/SCL and I²C enablement before adding servo power. The driver’s **VCC** powers logic. Its **V+** terminal powers the servo in step 6. [PCA9685 pinout](https://learn.adafruit.com/16-channel-pwm-servo-driver/pinouts)

## 5. Make the Pi see the reed, latch and two knocks

**Current installation without a microswitch.** Use the [door-to-pump-house wiring map](../hardware/cad/single-frame/door-to-pump-house-wiring.png), leave BCM23 unconnected, and keep the magnet at the reed for startup. On the Pi run:


~~~bash
~/door/bin/python ~/door-bench/door_proto.py --no-microswitch
~~~

Type `s` to see `door_closed=True bolt_engaged=unmonitored`. After two seconds, knock twice, enter `d`, then `w`. Move the magnet away to open, then return it to close and reach IDLE. Starting with the reed open still enters ERROR. Close the door and type `r` to recover. The following two-switch procedure applies when a physical bolt switch is fitted.

Start the keyboard-driven mechanics test with the servo still unplugged. The installed exhibit uses the same inputs and driver.

```bash
~/door/bin/python ~/door-bench/door_proto.py
```

Type each controller command followed by **Enter**.

| Do this on the table | What to look for |
| --- | --- |
| Magnet away, lever released. Type `s`. | Both readings are `False`. Starting in `ERROR` is expected here. |
| Move the magnet to the reed. Type `s`. | Only `door_closed` changes to `True`. Tape the magnet in that position. |
| Press the lever. Type `s`. Release and check again. | `bolt_engaged` follows the lever independently. Hold it pressed for the next test. |
| With both readings true, type `r`. Wait **two seconds**. | The controller reaches `IDLE` and finishes its knock-settling interval. |
| Tap the wood once. Wait more than a second. Then tap twice about 0.3 seconds apart. | One tap prints `knock`. The pair changes `IDLE` to `LISTENING`. |

If a single tap causes two events, adjust the comparator threshold and repeat. If taps never register, check the comparator indicator, confirmed output level and idle polarity. For a verified active-low module, change `KNOCK_ACTIVE_HIGH` to `False` in the Pi copy and restart. Type `q` to exit. [Controller and state transitions](../raspberry-pi/door_proto.py)

## 6. Move the loose servo and rehearse a complete visit

1. Power down. Lightly secure the servo body, leave the shaft free and leave the pull cord and bolt disconnected. Plug the extension into PCA9685 **channel 0**. Match orange/yellow to **PWM**, red to **V+** and brown to **GND**. Check that the extension preserves that order.
2. Connect the separate regulated 5 V motor supply to the driver’s **V+** and **GND** terminal. With all power still off, verify the driver and Pi grounds are connected. Hold the magnet at the reed and the lever pressed. Power the Pi and driver logic, enable motor power and launch the step 5 command.
3. Type `a 90`, `a 30`, then `a 90`. **Pass:** the shaft moves to two distinct positions and returns while the screen and Pi stay on. If it buzzes continuously, stalls or resets the Pi, switch off motor power and check the plug alignment, unloaded shaft and supply.
4. With both switch readings true in `IDLE`, perform the visit below. The keyboard stands in for destination recognition and scene readiness.

| Action | Expected result |
| --- | --- |
| Type `w` while idle. | Rejected. The shaft stays put. |
| Knock twice. Type `d` within 20 seconds. | `LISTENING → PREPARING`. |
| Type `w 0`, then `w`. | The stale session is rejected. The current session reaches `READY` and the servo moves to release. |
| Release the lever and take the magnet away. | `OPEN`. The servo returns to rest. |
| Wait one second, press the lever again, then bring the magnet back. | `VERIFY_LOCK → IDLE`. The fresh lever press represents the bolt snapping home. |

Repeat once with the lever released as you return the magnet. After about five seconds expect `ERROR`. Press the lever, verify both readings, then type `r` to recover. End with `q`. Save the final pull and rest angles for the fitted mechanism.

## 7. Record and play back a visitor’s voice

**USB audio:** connect the USB mic and USB-audio speaker. **Fusion HAT+ audio:** first test the HAT on its own. With supplies disconnected, fit the HAT, set the Pi 4B state jumper to **Pi3V3**, and follow SunFounder’s battery power and shutdown setup. Use the HAT power path while fitted. Install the vendor package, reboot, then run `sudo /opt/setup_fusion_hat_audio.sh`. The controller leaves BCM18 free. Access shared GPIOs through a labeled breakout or stacking header if the HAT covers them. [Fusion HAT+ setup](https://docs.sunfounder.com/projects/fusion-hat/en/latest/quick_user_guide.html) · [Pin mapping](https://docs.sunfounder.com/projects/fusion-hat/en/latest/hardware/interfaces.html)

On the Pi, list capture and playback devices. The numbers can differ on the same system.

```bash
arecord -l
aplay -l
```

Replace `1,0` with the mic’s card,device numbers and `2,0` with the speaker’s. Speak a one-sentence answer about how you feel from the distance a visitor would stand.

```bash
arecord -D plughw:1,0 -f S16_LE -r 16000 -c 1 -d 5 /tmp/door-voice.wav
aplay -D plughw:2,0 /tmp/door-voice.wav
```

**Pass:** you hear the recorded words clearly from the intended speaker. If the wrong device plays, use the playback list again. If the recording is quiet or clipped, adjust the selected device’s mixer level and repeat. This temporary recording is only for your bench test.

### Calibrate a horn that directly blocks the door

For the build without the rod, string or bolt switch, mount the servo on the stationary frame. Its horn must overlap the closed door edge at one angle and clear the entire swing at another. The reed reports door closure. Check the overlap visually and leave a little clearance so the servo can reach each position without pressing against the frame.

On the Pi, quit other servo controllers and run `~/door/bin/python ~/door-bench/door_proto.py --calibrate-servo`. Channel 0 accepts a degree value followed by Enter. Start with the horn clear of obstacles or removed, then try 90 and move in 5° increments, one command at a time. Type `off` to stop sending pulses, or `q` to exit. Record **LOCK** and **CLEAR**. Stop if the horn binds or the servo buzzes against a stop.

To test the reed and servo together, run `~/door/bin/python ~/door-bench/door_proto.py --horn-angles LOCK CLEAR`, substituting the two measured numbers. Start with the door open. The horn moves clear. Close the door and watch it turn into the locking position. Once in IDLE, wait two seconds, knock twice, then enter `d` followed by `w` to release. Open and reclose the door to repeat. The controller holds the locking angle while powered and disables servo pulses on exit. This test runs independently of the approach sensor.

## 8. Wire and test the required approach sensor

With power off, connect the four leads shown on the right of the [servo-free exhibit breadboard diagram](../output/step4-wiring/08-live-door-breadboard.png). Plug VIN/VCC into the upper **+ rail above 5** (3.3 V), GND into the upper **− rail above 8**, SDA into **C4**, and SCL into **C6**. C4 shares a strip with A4 (HAT physical pin 3, SDA). C6 shares a strip with A6 (pin 5, SCL). The HAT supplies the rails from pin 1 (3.3 V) and pin 9 (ground).

Read the chip or order label. For a **VL53L0X** breakout rated for 3.3 V input, connect **VIN/VCC → Pi pin 1**, **GND → 9**, **SDA → 3**, **SCL → 5**. If the board came with loose header pins, solder the header or use the board’s fitted connector before testing. Use one sensor at a time. After boot, look for `29` in `i2cdetect -y 1`.

```bash
~/door/bin/pip install adafruit-circuitpython-vl53l0x
~/door/bin/python - <<'PY'
import time
import board
import adafruit_vl53l0x
sensor = adafruit_vl53l0x.VL53L0X(board.I2C())
for _ in range(20):
    print(sensor.range, "mm", flush=True)
    time.sleep(0.5)
PY
```

Move a book from roughly 60 cm to 20 cm and back. **Pass:** the reported range consistently follows the book. Test a person approaching the door and stepping back. The exhibit uses a VL53L0X with a greeting below 300 mm and departure at 300 mm or farther. Adjust both after mounting. [VL53L0X example](https://learn.adafruit.com/adafruit-vl53l0x-micro-lidar-distance-sensor-breakout/python-circuitpython) · [VL53L1X example](https://learn.adafruit.com/adafruit-vl53l1x/python-circuitpython)

## 9. Rehearse approach, feeling and room playback

Follow the [exhibit setup](EXHIBIT_SETUP.md) to copy the runtime, install the two offline language models and run the real door with the supplied observatory film. Walk up, hear “All right, mate? Give the door two quick knocks.”, knock twice and answer the feeling question in one sentence. Confirm the terminal selects an outer-wheel label, the speaker gives permission to open, and moving the magnet starts the film at the beginning. Close, step away and repeat with a different sentence. Use the production room check once all 24 films are ready.

## 10. Time and scan the room keepsake

Use the [rehearsal film and QR setup](EXHIBIT_SETUP.md). Start a stopwatch when the room is fully revealed. After 15 seconds it should dissolve into the QR over one second. Listen for the recorded scan prompt when the dissolve ends. Scan from a normal standing distance on the actual 7-inch panel and open the room’s page or GIF. The door should ask the visitor to close it once, ten seconds after the QR is fully visible. Leave the door open a little longer to check that the code stays visible. Close it, watch for `OPEN → IDLE`, step back and approach again. On a second run, close during the countdown and check that no prompt spills into the next visit.

## 11. Prototype assembly checklist (historical servo build)

- [ ] Label both ends: **01 DSI**, **02 screen power**, **03 servo CH0**, **05 sensors** (identify knock, reed, bolt and approach individually). Label audio and power leads separately. Photograph the working header and breadboard with the labels visible.
- [ ] Measure the actual display body and lit area, plug projections, heatsink height, and servo body with its horn. If using the HAT, include its header and battery in the layout. Bag the two 2 mm hinge pins and trial M2 fasteners with the door hardware. Check that the spring and manual-release cord move freely by hand. [Mechanical fit notes](../hardware/cad/README.md)
- [ ] Lay the parts out with the electronics grouped as they will be installed: Pi, audio and driver in the pump house, screen in the frame, wired sensors on the stationary side, magnet on the moving side. Tape the power-off layout to cardboard. Measure cable lengths including bends, insertion and room to remove a cover. Keep the servo extension detachable behind the screen.
- [ ] Use the intended leads for a last powered rehearsal. Play the saved clip, repeat the loose-servo visit and watch the Pi screen while the motor moves. Repeat the approach and spoken-answer test. Check `vcgencmd get_throttled` and `vcgencmd measure_temp` again. Record any reset, undervoltage, miscounted knock or lost device.
- [ ] Record the actual audio card/device numbers, sensor I²C addresses, knock polarity, reed-to-magnet gap and approach distance, measured cable lengths and any parts still missing. Keep the servo horn screw, spring, manual-release cord, hinge pins and fasteners together. Leave cable trimming and permanent adhesive until the dry fit.

**Ready for the prints:** you can replay a clip and hear a recording, demonstrate two physical knocks releasing the loose servo, return the controller to IDLE using the real switches, hear both spoken prompts, select a room from a one-sentence answer, and scan the selected room’s QR on the phone. Move your hand away after the greeting and check that both knocks still register. Then leave a book within 300 mm for an unanswered 20-second invitation and listen for the next greeting. After printing, check the hinge and manual release, bolt travel under load, installed switch and knock sensitivity, QR legibility through the finished frame, and temperature and audio with the cover fitted.
