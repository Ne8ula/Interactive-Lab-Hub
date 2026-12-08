# Bill of materials (BOM) — miniature Anywhere Door

**Status:** the reed, microswitch, piezo and servo have bench evidence in the main README. Verify current draw, installed fit, approach range and audio on the assembled door.

| Component | Quantity | Priority | Notes / selection gate |
|---|---:|---|---|
| Raspberry Pi 4 Model B and official 15 W USB-C supply (5.1 V, 3 A) | 1 each | Pi on hand | Check the power adapter label and fitted RAM on the actual board. |
| Low-profile passive Pi 4 SoC heatsink | 1 | Enclosure design | Verify shelf clearance and temperature with the lid on during playback. |
| microSD 32GB+ | 1 | Required | OS, application and small local logs |
| Hosyond B0D3QB7X4Z 7-inch DSI display | 1 | Selected | Portrait, remote from Pi. Confirm actual connector positions. |
| Hosyond-compatible reverse display FFC | 1 | Required | 15 contacts at both ends, 1 mm pitch. Size the installed cable for the pump-house route including insertion and service slack. |
| Hosyond two-pin display power lead | 1 | Required | Method 2, Pi physical pins 4 and 6. |
| USB microphone | 1 | Required | Pi speech capture; test noise sensitivity |
| Small speaker | 1 | Required for spoken dialogue | USB or Bluetooth; test latency / echo |
| Piezo knock sensor + protected 3.3V-compatible module | 1 | Required | No raw piezo directly to Pi GPIO |
| Reed switch + magnet | 1 pair | Required | Door open/closed state |
| Lever microswitch | 0 for demo | Bench prototype | Measured bolt feedback in the original latch tests. |
| Miuzei MG90S servo and included single-arm horn | 0 for demo | Bench prototype | Releases the latch. The frame has two mounting pilots on 27.8 mm centers. |
| Three-wire servo extension | 0 for demo | Bench prototype | Connects the Miuzei lead to PCA9685 channel 0 through the covered bridge. Allow slack at both ends. |
| PCA9685 I²C servo driver | 0 for demo | Bench prototype | 3.3V I²C logic and separate motor supply |
| Regulated servo 5V power | 0 for demo | Bench prototype | Rated for stall current; motor separate from Pi GPIO |
| Wires / connector kit / perfboard / insulation | 1 set | Required | Secure routing and strain relief |
| Printed weathered ivory door + frame + knob | 1 set | Required | CAD after measuring display |
| Printed terrain base / removable access cover | 1 set | Required | Includes weight and mount geometry |
| Printed black display tunnel | 1 set | Required | Recess and edge masking |
| Hinges / metal pins / M2-M3 screws / inserts / springs | 1 set | Required | Stable smooth low-force latch |
| Low-profile base weight / rubber feet | 1 set | Required | Anti-tip stability |
| Static grass flock / moss / miniature rocks / paint | 1 set | Required for artistic target | Scenic material, not 3D-printed blades everywhere |
| PC or laptop with compatible GPU | 1 | Existing external dependency | Prepares the 24 films ahead of the exhibit |
| Local LAN Wi-Fi/Ethernet | 1 | Setup | Copy films and administer the Pi |
| Public HTTPS image host / object storage | 1 service | Required for on-screen QR keepsake links | One stable phone-accessible URL per room, pointing to its page or GIF |
| 3.3 V-compatible VL53L0X distance sensor | 1 | Required | Uses the Pi I2C bus. Aim toward the visitor approach. |

## Budget strategy

Avoid treating historical example prices as quotes. Compare local stock and course kit inventory first, then cost in groups: Pi power+cooling, display+cables, sensors and servo, print/scenic supplies, hosted snapshot storage, and cloud generation credits. Budget room authoring separately from local exhibit playback. Confirm actual bill before purchase.

## What is deliberately excluded

Human-scale motors, electromagnetic door strikes, automated swing hardware, physical access-control certification, expensive LiDAR/head-tracking rigs, and any claimed need for a desktop-class GPU inside the Pi.
