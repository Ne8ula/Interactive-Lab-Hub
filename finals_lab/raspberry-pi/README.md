# Raspberry Pi 4 Model B controller

[`exhibit.py`](exhibit.py) runs the installed door. Approach triggers a spoken invitation, the double knock starts one voice turn, and a local classifier chooses a pre-rendered room. Opening the door starts its portrait film. Follow the [complete setup and rehearsal commands](../docs/EXHIBIT_SETUP.md).

[`door_proto.py`](door_proto.py) is the keyboard-driven component test used for the bench evidence. It also supplies the historical latch state machine and the reed/piezo input adapter.

The installed exhibit uses the reed to start playback on opening and reset on closure. Its inputs are independent of the retired servo and bolt switch. The component-test commands below reproduce the earlier bench setup.

## Before mounting the electronics

For the full build, use the [pre-print hardware bench guide](../docs/PI4_BENCH_GUIDE.md). It includes the Windows transfer commands, Pi pin numbers, peripheral tests and harness labels.

1. Boot the Pi 4 Model B with Raspberry Pi OS with Desktop and the official 15 W USB-C supply (5.1 V, 3 A). Leave accessories disconnected for the first boot. Run `cat /proc/device-tree/model; echo`, `vcgencmd measure_temp` and `vcgencmd get_throttled`. Record the baseline. A clean run reports `throttled=0x0`. [Board specifications](https://www.raspberrypi.com/products/raspberry-pi-4-model-b/specifications/)
2. Shut down and unplug all supplies before changing wiring. Seat the 15-to-15-pin reverse ribbon between the Pi socket marked **DISPLAY** and the Hosyond screen. Connect physical header pin **4** to screen **+5V** and pin **6** to **GND**. Boot, check the desktop image, then tap an icon. See the [illustrated connection schedule](../docs/HARDWARE_AND_WIRING.md).
3. From the repo root **on the Pi**, install the prototype dependencies and run the self-test:

   ```bash
   sudo apt update
   sudo apt install -y python3-venv python3-gpiozero python3-lgpio i2c-tools
   sudo raspi-config nonint do_i2c 0
   python3 -m venv --system-site-packages ~/door
   ~/door/bin/pip install adafruit-circuitpython-servokit
   ~/door/bin/python raspberry-pi/door_proto.py --test
   ```

4. With power off, wire the PCA9685 logic to 3.3 V, SDA, SCL and ground. Wire the protected 3.3 V knock output to BCM22, the reed to BCM17 and the latch switch to BCM23. Follow the [breadboard drawing](../output/step4-wiring/07-complete-bench-wiring-with-approach.png) for physical pin numbers. Leave motor power off. Boot and run `i2cdetect -y 1`. Expect `40` at the driver's default address.
5. Run `~/door/bin/python raspberry-pi/door_proto.py`. BCM18 stays free for HAT audio. Use `s` to check each switch independently. Hold the magnet at the reed and press the lever. Both inputs should read True. If startup reported ERROR, type `r`. After two seconds in IDLE, tap twice about 0.3 seconds apart. Expect LISTENING. Type `q` to exit. [Fusion HAT+ pin map](https://docs.sunfounder.com/projects/fusion-hat/en/latest/hardware/interfaces.html)
6. Power down. Plug the unloaded servo into channel 0 and connect the separate regulated 5 V motor supply to the driver's V+ and GND terminal. Keep a common ground with the Pi. Restart with both switches active. In the controller, `a 90` then `a 30` should move the shaft. Use the [bench guide](../docs/PI4_BENCH_GUIDE.md) for the full visit and final latch calibration.
7. For the enclosure test, keep vents clear around the passive heatsink. Repeat `vcgencmd measure_temp` and `vcgencmd get_throttled` during a full visit with the lid fitted, display playing, and USB audio active. Resolve undervoltage or throttling before fastening the covers.

## Bench evidence and remaining checks

The [main README](../README.md#bench-process) records the switch, knock and servo tests. Verify the approach angle, audio input and output, classification, the spoken open prompt, playback from frame one, and a second greeting after an unanswered 20-second invitation with the actual Pi. Use the QR test in the bench guide to time the dissolve and close prompt and open the correct keepsake on a phone.
