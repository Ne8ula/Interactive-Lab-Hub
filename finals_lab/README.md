# Anywhere Door: Interactive Lab Final Project

Member: Alex Xiong (hx329)

AI Disclosure: I used AI fully to code the scene generation sequence, directly porting it from my independent research from Professor Jose Sanchez. I also used AI with thorough debugging, logging scripts, hardware troubleshooting, sensor setup visual guides and organizing all of the logging data to present under the README.md. Finally, I used GPT and Claude Code to ensure my build could be successfully ported offline and exhibited after I failed to do so on Demo Day. 

A weathered miniature door inspired by Doraemon's Anywhere Door and the movie Suzume. Come within 300 mm and the door invites you to knock. Two knocks start a conversation about how you feel. The Pi selects a room, tells you when to open the door, and plays the loading animation and room reveal as you open it by hand.

<img src="docs/demo-evidence/finished-door.jpg" width="340" alt="The finished door: a white six-panel printed door with painted rust and ivy, standing at the back of a tray of blue resin water, with the distance sensor mounted on top of the frame.">

The door did not run at Demo Day on <b>Dec 7, 2026</b>. It ran the next day at the open house on <b>Dec 8, 2026</b>, where visitors from young children to older adults each completed a visit. This README records both.

## Deliverables

| | Requirement | Where it is |
| --- | --- | --- |
| 1 | Project plan: big idea, timeline, parts needed, fall-back plan | [1. Project plan](#1-project-plan) |
| 2 | Functioning project that people can interact with | [2. Functioning project](#2-functioning-project) |
| 3 | Documentation of the design process | [3. Documentation of design process](#3-documentation-of-design-process) |
| 4 | Archive of all code and design patterns, enough to rebuild the project | [4. Archive of code and design files](#4-archive-of-code-and-design-files) |
| 5 | Video demonstrating testing of the project | [5. Video demonstrating testing](#5-video-demonstrating-testing) |

## 1. Project plan

I committed the first plan on <b>Nov 16, 2026</b> in `56d7bf0`. This section and the notes on the [concept](docs/CONCEPT.md) and [phases and risks](docs/PLANNING.md) reflect what I built.

### Big idea

The Anywhere Door turns an ordinary doorway into a portal. A visitor does not use a screen, a keyboard or an app. They walk up to a small weathered door, knock on it, tell it how they feel, and open it by hand. Behind the door is a room chosen for what they said, and they can take a moving picture of that room home on their phone.

The idea comes from two films: the door that opens onto anywhere in Doraemon, and the lone, overgrown doors in Suzume. The project asks what changes when the way into a generated world is a physical object that behaves like a door. The first concept set four questions:

- How does knocking change what visitors expect of a conversational object?
- How does a door that stays shut until the room is ready make that readiness felt?
- Does waiting that is shown without numbers feel slower or faster?
- Does a physical object with a personal keepsake change how real a generated room feels?

[User testing](#user-testing) gives first answers on knocking, waiting and the keepsake.

### Planned phases and outcome

The phases are those of the Nov 16 plan. The dated record of the build is in the [Timeline](#timeline).

| Phase | Planned | Outcome |
| --- | --- | --- |
| 0. Decisions | Measure the display, check the Pi, power and audio, choose how keepsakes are hosted | The 7-inch HDMI screen driven by a PC became a 7-inch DSI screen driven by the Pi. The Pi 5 became a Pi 4. |
| 1. Sculpture | Printed door, frame and base. The door opens freely by hand and the screen fits. | Modelled in Blender and checked on <b>Nov 30</b>. Printed, assembled and painted by <b>Dec 6</b>. |
| 2. Pi interaction | Knock sensor, reed switch, servo latch, firefly lights and a state machine | Knock, reed and state machine are in the final build. The servo latch worked on the bench on <b>Dec 6</b> and was then removed. The lights were cut. |
| 3. Room display | A PC renders the room and tells the Pi when it is visible | Worked at the midpoint. Replaced after Demo Day by films stored on the Pi. |
| 4. Speech | Speech capture on the Pi, end-of-sentence detection and spoken prompts, tested with at least two people | Vosk and 34 recorded voice lines on the Pi. Tested with visitors on <b>Dec 8</b>. |
| 5. Keepsake | A QR code on the screen and a download to the visitor's phone | Works on my home network, recorded on <b>Dec 7</b>. Blocked by the venue network on <b>Dec 8</b>. |
| 6. Stretch | A new room generated live for each visitor | Three rooms were generated live at the midpoint. The live path failed at the venue on Demo Day and is not in the final build. |

### Parts needed

| Part | Quantity |
| --- | --- |
| Raspberry Pi 4 Model B, microSD card, official 15 W USB-C supply | 1 each |
| Hosyond 7-inch DSI display with its reverse 15-way ribbon and two-pin power lead | 1 |
| SunFounder Fusion HAT+ for the speaker and microphone | 1 |
| VL53L0X time-of-flight distance sensor | 1 |
| Piezo disc with a 3.3 V comparator module | 1 |
| Reed switch and magnet | 1 pair |
| Breadboard and jumper leads | 1 set |
| 3D-printed door leaf, frame, frame back, pump house, cap and water tray | 1 set |
| Resin, paint and model foliage | 1 set |
| Wired earbuds, used at the open house | 1 pair |
| A separate computer with image-generation, World Labs Atlas and ElevenLabs access, used only to make the rooms and voice lines ahead of time | 1 |

The role and wiring of each part is in the [Hardware](#hardware) table. Selection notes are in the [bill of materials](docs/BOM.md). The servo, its PCA9685 driver and supply, and the latch microswitch were bought and tested on the bench, then left out of the final build.

### Fall-back plan

The first plan named pre-built rooms as the baseline and live generation as a stretch goal. During the build that order reversed. By Demo Day the door generated each room live, and the 24 pre-built films existed only as a test set for the emotion classifier. When the live path could not run at the venue, the films became the fall-back and then the final build. The full account is under [Demo Day failure](#demo-day-failure).

| If this fails | Fall-back | Was it used? |
| --- | --- | --- |
| Live room generation, or the network it needs | Play one of 24 rooms rendered ahead of time and stored on the Pi | Yes. This is the final build. |
| Servo latch | Leave the door free to open and let the voice say when to open it | Yes. The servo was removed. See [Servo removal](#servo-removal). |
| Speech recognition hears nothing | Ask once more, then reset for the next visitor | Built in |
| A visitor walks away or opens the door early | Every state has a timeout, and the door resets once it is closed | Built in |
| The controller gets stuck | The operator types `r` to reset it | Built in |
| Venue Wi-Fi stops the phone reaching the Pi | Put the Pi and the phone on a shared network that lets devices reach each other, as in the [school guide](docs/SCHOOL.md) | Not solved at the open house. Visitors could not save their keepsakes. |

A fall-back only counts if it has been rehearsed where it will be used. Every rehearsal before Demo Day was on my home network.

### Changes from the first plan

| First plan, Nov 16 | Final build |
| --- | --- |
| Raspberry Pi 5 for the sensors, and a PC rendering to a 7-inch HDMI screen | A Raspberry Pi 4 runs everything, including a 7-inch DSI screen. No PC is in the installed piece. |
| A pink door in a meadow with firefly lights | A white door with painted rust and ivy, standing in resin water. No lights. |
| The visitor names a destination and gets one of three cached worlds | The visitor says how they feel and gets one of 24 rooms from an emotion wheel |
| A servo latch holds the door shut until the room is ready | No latch. The voice says when to open the door. |
| A save button and a keepsake page on a public HTTPS host | The QR code appears on its own, and the Pi serves the keepsake over local Wi-Fi |
| A synthesized voice running on the Pi | 34 lines recorded ahead of time with an ElevenLabs voice |

## 2. Functioning project

The finished project is a device that people interact with. A tabletop door senses a visitor, speaks, listens to one sentence, and shows a room when the visitor opens the door by hand. It runs on its own from the Raspberry Pi behind it, with no internet connection.

It has run in two settings. At home on <b>Dec 7</b> it completed six visits with me as the visitor, recorded in the [run logs](#run-logs). At the open house on <b>Dec 8</b> visitors of all ages completed visits, recorded in three [videos](#recorded-visits) and my [observations](#user-testing). It did not run at Demo Day itself. That is covered under [Demo Day failure](#demo-day-failure).

### Evidence

| Claim | Evidence | When |
| --- | --- | --- |
| Visitors at the open house completed visits on the final build | [Three recorded visits](#recorded-visits) and [observations](#user-testing) | <b>Dec 8, 2026</b> |
| A room film plays on the screen installed in the door | [Photos of the reveal and the finished room](#room-film-on-the-installed-screen), and the three recorded visits | Photos taken before the open house, recordings on <b>Dec 8</b> |
| A phone shows the keepsake served by the Pi at `vaultpi.local` | [Phone screenshot](#room-film-on-the-installed-screen) | Before the open house |
| The assembled door ran six complete visits, from approach to closing the door | [Three Pi terminal sessions](#run-logs) | <b>Dec 7, ended 13:48:11, 16:23:12 and after 17:06:21 EST</b> |
| A phone scanned the on-screen QR and downloaded the room keepsake from the Pi | HTTP `200` for `/joyful.gif` in [session 3](#session-3) | <b>Dec 7, 17:06:21 EST</b>, 44 minutes before Demo Day |
| Distance sensor, knock sensor, microphone, speaker, room selection, screen playback and reed switch all took part in those visits | [Log line to hardware table](#reading-a-log), checked against [`exhibit.py`](raspberry-pi/exhibit.py) | <b>Dec 7, 13:48 to 17:06 EST</b> |
| The servo latch moved under Pi control on the bench | [Two phone clips](#servo-clips) and the [Pi terminal log](docs/bench-evidence/servo-release-terminal.png), which agree to the minute | <b>Dec 6, 20:31 to 20:32 EST</b> |
| Each sensor worked on its own before assembly | [Bench process](#bench-process), four terminal screenshots | <b>Dec 6, 2026</b> |
| The electronics were installed in the printed door with the screen lit | [Four photos](#assembled-door) | <b>Dec 6, after 20:31 EST</b> |
| The software, CAD and room generation worked in simulation at the midpoint | [Midpoint review records](#simulation-stage) | <b>Nov 30, 2026</b> |

### Overview

A Raspberry Pi 4 inside the model runs the whole visit. It reads three sensors, speaks through recorded lines, listens to one spoken sentence, matches that sentence to one of 24 emotions, and plays that emotion's room as a film on a 7-inch screen behind the door. At the end the screen shows a QR code, and the visitor's phone downloads an animated keepsake of the room from the Pi.

| Job | Tool | Where it runs |
| --- | --- | --- |
| Visit logic | Python state machine, [`exhibit.py`](raspberry-pi/exhibit.py) | Pi |
| Sensor input | gpiozero for the knock and reed inputs in [`door_proto.py`](raspberry-pi/door_proto.py), the Adafruit VL53L0X library for distance | Pi |
| Voice output | 34 recorded WAV lines played with `aplay` | Pi, Fusion HAT+ speaker |
| Speech to text | Vosk small English model, [`exhibit_media.py`](raspberry-pi/exhibit_media.py) | Pi, no internet |
| Emotion matching | FastEmbed with the MiniLM sentence model, [`emotion_rooms.py`](raspberry-pi/emotion_rooms.py) | Pi, no internet |
| Film playback | mpv, controlled over a local socket | Pi, DSI screen |
| Keepsake download | Python HTTP server on port 8091 | Pi to phone over Wi-Fi |
| Room artwork and films | Node tools in [`pc-controller`](pc-controller/README.md) | Separate computer, before Demo Day |

### Hardware

These are the parts in the final build.

| Component | Role | Connection |
| --- | --- | --- |
| Raspberry Pi 4 Model B with microSD card | Runs the controller, speech recognition, emotion matching and film playback | |
| Official 15 W USB-C supply (5.1 V, 3 A) | Powers the Pi | USB-C |
| Hosyond 7-inch DSI display | Shows the passage, the room and the keepsake QR through the doorway, in portrait | 15-way reverse ribbon to the Pi DISPLAY socket. Two-pin power lead to header pins 4 (5 V) and 6 (GND). |
| SunFounder Fusion HAT+ | Speaker output for the door's voice and microphone input for the visitor's answer | Pi 40-pin header |
| VL53L0X time-of-flight distance sensor | Detects a visitor within 300 mm and starts the invitation | I²C, header pins 1 (3.3 V), 3 (SDA), 5 (SCL), 9 (GND), address `0x29` |
| Piezo disc with a 3.3 V comparator module | Detects the two knocks | Digital output to BCM22 (pin 15) |
| Reed switch and magnet | Senses the door opening, which starts the film, and closing, which resets the door | BCM17 (pin 11) to ground, Pi pull-up. The magnet is in the door leaf. |
| Breadboard and jumper leads | Join the sensor leads to the Pi header | |
| 3D-printed door leaf, frame and frame back | The door and the housing that hides the screen | Hinged by hand |
| 3D-printed pump house and cap | Enclosure for the Pi and wiring behind the door | |
| 3D-printed water tray with poured resin | The ground the door stands in | |
| Paint and model foliage | Rust weathering and ivy | |
| Visitor's own phone | Scans the QR and downloads the room keepsake | Wi-Fi to the Pi, port 8091 |

A separate computer renders the 24 room films before Demo Day. It is not part of the installed piece. [Pin-by-pin wiring schedule](docs/HARDWARE_AND_WIRING.md) · [Wiring diagram](hardware/cad/single-frame/door-to-pump-house-wiring.png) · [Bill of materials](docs/BOM.md)

### Controller

The visit is a state machine. Each state waits for one physical event and has a timeout, so a visitor who walks away never leaves the door stuck.

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> INVITED: visitor within 300 mm
    INVITED --> LISTENING: two knocks
    INVITED --> IDLE: no knock in 20 s
    LISTENING --> PREPARING: room selected
    LISTENING --> IDLE: nothing heard twice
    PREPARING --> READY: film loaded
    READY --> OPEN: door opened
    READY --> IDLE: not opened in 30 s
    OPEN --> IDLE: door closed
```

If the door is opened at the wrong moment, the controller resets and waits for it to be closed before inviting anyone. Every visit gets a session number. A late result from an earlier session, such as a slow speech transcript, is ignored. The operator can type `s` for status, `r` to reset and `q` to quit.

### Sensors

- **Distance.** The VL53L0X is read every 0.15 seconds. Three readings in a row under 300 mm count as an arrival, so one stray reading does not trigger the door. After an invitation the sensor is ignored for 20 seconds, the length of the knock window.
- **Knock.** The piezo disc feeds a comparator, and the comparator gives the Pi a clean digital pulse on BCM22. One knock rings for about 0.12 seconds, so pulses closer together than that are treated as the same knock. The second knock has to arrive within 1.0 second of the first. Knocks count only after an invitation and only while the door is closed.
- **Door position.** The reed switch on BCM17 closes when the magnet in the door leaf is beside it. On the glued door the magnet passes the reed just before the door shuts, so the switch pulses instead of holding. The `--reed-pass` mode counts each complete pass as one change between open and closed. Contact chatter within 50 ms is merged into one pass.

### Voice

The door speaks 34 recorded lines: ten prompts and one introduction for each of the 24 rooms. They were generated ahead of time with an ElevenLabs voice and saved as 24 kHz mono WAV files. Each filename includes a hash of the voice and the text, so an outdated recording can never play in place of a changed line. A single audio worker plays the lines in order, so two never overlap.

The visitor's answer is recorded for up to 8 seconds at 16 kHz with `arecord` and streamed into the Vosk small English model on the Pi. Recording stops as soon as Vosk detects the end of the sentence. If nothing is heard, the door asks once more, then resets. Audio and transcripts stay in memory and are not saved.

### Room selection

The 24 rooms follow an [emotion wheel](docs/emotion-wheel.png) with six sectors (anger, surprise, happy, disgust, sad, fear) and four emotions in each. Every emotion has a short first-person description, for example “Nothing interests me. The day is dragging on.” for bored.

The Pi turns the visitor's sentence and all 24 descriptions into vectors with the MiniLM sentence model and picks the description closest to the sentence by cosine similarity. A direct answer such as “I feel proud today” skips the model and goes straight to that room. The model is stored on the Pi, so this step needs no internet.

### Playback

Each room is a 480 × 800 portrait H.264 film at 25 frames per second. A film contains the passage through the doorway, the point-cloud reveal, the finished room held for 15 seconds, a one-second dissolve to the QR card, and the QR card held until the door closes. [`prepare_room.py`](raspberry-pi/prepare_room.py) builds each film with FFmpeg and writes its reveal time and closing time into the file's metadata. At startup the controller checks all 24 films and refuses to run if one is missing, mistimed or shares a keepsake link with another.

mpv keeps one black fullscreen window open between visitors. When a room is selected the film is loaded paused. Opening the door starts it. The controller then reads the playback position five times a second and uses it to time the voice: three short lines during the passage, the room's introduction one second after the reveal, the QR prompt, and the request to close the door ten seconds later.

<img src="docs/preview/playback-joyful.gif" width="200" alt="Animated preview of the joyful room film: a glowing doorway approaches out of darkness, a cloud of points gathers into a courtyard hung with red, yellow and blue washing, the finished painting holds, then it dissolves to a QR card titled The laundry courtyard.">

This is the film for the joyful room, “The laundry courtyard”, exactly as the door's screen plays it: the passage, the point-cloud reveal, the finished room, then the QR card. It shows the screen content only, with no web page around it. The preview is reduced in size and frame rate. [Full film, 52 s](output/atlas-school-pi/rooms/joyful.mp4) · [All 24 films](output/atlas-school-pi/rooms)

### Keepsake

| QR card on the door's screen | Keepsake on the visitor's phone |
| --- | --- |
| <img src="raspberry-pi/qr-cards/joyful.png" width="200" alt="The QR card for the joyful room: a strip of the laundry courtyard painting above the title The laundry courtyard, a QR code, and the line Scan to keep your room."> | <img src="docs/preview/keepsake-joyful.gif" width="200" alt="Animated keepsake: the laundry courtyard seen through the white door frame with ivy at its corners, forming from points and then drifting slowly from side to side."> |

The keepsake is a 9.6-second loop at 360 × 640. It shows the room through the door's white frame, forming from points and then moving slowly from side to side. The preview above is reduced in size. [Full keepsake](output/atlas-school-pi/keepsakes/joyful.gif) · [All 24 keepsakes](output/atlas-school-pi/keepsakes)

Each room has an illustrated QR card that leads to an animated GIF of that room. The Pi serves the GIFs from a small HTTP server on port 8091, and the phone has to be on the same network as the Pi. The QR codes use error correction level H, the most damage-tolerant setting.

### Room authoring

The rooms are made on a separate computer with the Node tools in [`pc-controller`](pc-controller/README.md). A portrait painting is generated for each emotion. World Labs Atlas estimates its depth and returns twelve overlapping colour and depth views. From those the tools build a point cloud, a Gaussian splat and a textured mesh, which a three.js viewer plays as the entrance and reveal. Playwright and FFmpeg record that viewer as the 720 × 1280 source film, and the viewer saves the keepsake GIF.

To explore the saved rooms offline, run `node pc-controller/preview.mjs --school` and open the [gallery](http://127.0.0.1:4317/rooms). The authoring tools also support live generation from a typed or spoken sentence. In one timed test a new room took 118.8 seconds from request to full reveal. [3D models](output/anywhere-door-atlas) · [Source films](output/anywhere-door-films) · [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md)

### Enclosure

The door, frame, pump house and water tray were modelled in Blender and 3D printed in separate parts. The frame hides the screen, and the visible opening is 80 × 143 mm. The Pi and wiring sit in the pump house behind the door. The tray holds a resin pour for the water. The door was then painted with rust stains and dressed with model ivy. [CAD study and print files](hardware/cad/README.md) · [Wiring cutaway](hardware/cad/single-frame/wiring-cutaway.svg)

### Visitor experience

1. Approach closer than 300 mm. The speaker says “All right, mate? Give the door two quick knocks.” You have 20 seconds to start a double knock, even if you move away from the distance sensor.
2. Knock twice. The door asks “How are you feeling today, then? Tell me in one sentence.” When it hears the end of the sentence it says “All right, give me a tick. Let me think of a place for you.” The Pi matches the answer to one of the 24 emotions and loads its room.
3. When the film is ready, the door says “Okay, you can open the door now.” Opening it starts the passage, point-cloud reveal and finished room. The voice says “Gimme a moment,” “This way, then,” and “Nearly there, mate” during the passage, then introduces the room.
4. After 15 seconds the room dissolves into its keepsake QR. The speaker says “Fancy keeping this room? Scan the QR code with your phone.” Ten seconds later it asks the visitor to close the door. The code stays up until the reed senses closure.

## 3. Documentation of design process

The door was built from the outside in. The logic was proven in simulation, then each part was proven on its own on the bench, and only then were they joined. Every stage left a record that can be checked.

| Stage | When | What it settled | Record |
| --- | --- | --- | --- |
| Concept and plan | <b>Nov 16</b> | The visit sequence, the phases and the risks | [1. Project plan](#1-project-plan) |
| Simulation | <b>Nov 30</b> | The state machine, the CAD clearances and the room pipeline, before any hardware was wired | [Simulation stage](#simulation-stage) |
| Bench | <b>Dec 5 to 6</b> | Each sensor, the screen and the servo, one at a time | [Hardware stage](#hardware-stage), [Bench process](#bench-process) |
| Assembly | <b>Dec 6</b> | The electronics fitted into the printed door, then paint, ivy and resin | [Photos and video](#photos-and-video) |
| Integration | <b>Dec 7</b> | Six complete visits at home, with a keepsake collected on a phone | [Run logs](#run-logs) |
| Demo Day | <b>Dec 7</b> | The door did not run on the venue's network | [Demo Day failure](#demo-day-failure) |
| Fall-back build and open house | <b>Dec 8</b> | Pre-built rooms, a knock marker, earbuds and a sign, then visits by the public | [After Demo Day](#after-demo-day), [User testing](#user-testing) |

### Demo Day status

*This statement was written on the night of <b>Dec 7, 2026</b> and is kept as written. The open house that followed is under [After Demo Day](#after-demo-day).*

I am writing this section on the night of Demo Day. The door did not work in front of the people it was built for. I could not show a single working part of a project that had completed a full visit, phone pickup included, 44 minutes before the doors opened. That is hard to write.

There was no working demo to grade, so this README is the record I am asking to be judged on. It lists what worked, when it worked, and where each claim can be checked in a terminal log, a photo, a video or a commit. Where the evidence has a gap, I say so.

Every date and time that matters is <b>bold</b>. Demo Day opened on <b>Dec 7, 2026 at 17:50 EST</b>. Every working run took place before that, in my apartment, on my home network.

### Timeline

| When | What happened | Record |
| --- | --- | --- |
| <b>Nov 30, 18:36 EST</b> | Midpoint review committed: simulated visit, CAD checks, three rooms generated live through the APIs | commit `cfd25cb`, [docs/midpoint](docs/midpoint) |
| <b>Dec 5, about 23:00 EST</b> | Individual parts working on the breadboard: reed switch, microswitch, servo, DSI display and piezo, each tested on its own | No saved record. The recorded tests follow on Dec 6. |
| <b>Dec 6, 14:31 EST</b> | Raspberry Pi 4 updates committed | commit `66b87c5` |
| <b>Dec 6, 19:47:43 EST</b> | Double knock recognized on the bench | [terminal screenshot](docs/bench-evidence/piezo-double-knock-test.png) |
| <b>Dec 6, 20:31:54 to 20:32:10 EST</b> | Servo release accepted and reset on the bench | [terminal screenshot](docs/bench-evidence/servo-release-terminal.png) |
| <b>Dec 6, 20:31 EST</b> | Servo clip recorded on my phone | [Photos timestamp](docs/demo-evidence/photos-timestamp-servo-clip.jpg) |
| <b>Dec 6, after 20:31 EST</b> | Electronics installed in the printed door, screen lit, door painted and set on the water tray | [four photos](#assembled-door) |
| <b>Dec 7, 13:48:11 EST</b> | Session 1 ends: one complete visit on the assembled door with a rehearsal film | [log](docs/demo-evidence/run-2026-12-07-1348.txt) |
| <b>Dec 7, 16:23:12 EST</b> | Session 2 ends: two complete visits with all 24 room films loaded | [log](docs/demo-evidence/run-2026-12-07-1623.txt) |
| <b>Dec 7, 17:06:21 EST</b> | Session 3: three complete visits, and a phone downloads the keepsake | [log](docs/demo-evidence/run-2026-12-07-1706.txt) |
| <b>Dec 7, 17:12:42 EST</b> | Last commit before Demo Day | commit `3b816c9` |
| <b>Dec 7, 17:50 EST</b> | Demo Day opens at Cornell Tech. The door does not run. | [Demo Day failure](#demo-day-failure) |
| <b>Dec 7, after Demo Day</b> | Wi-Fi problem fixed. The door runs again on the pre-built fallback. | [Demo Day failure](#demo-day-failure) |
| <b>Dec 8, 2026</b> | Demo Day open house at Cornell Tech. The door runs the pre-built rooms and visitors of all ages complete visits. | [User testing](#user-testing), [three recorded visits](#recorded-visits) |

### Demo Day failure

Everything recorded in this README ran in my apartment. The addresses in the logs, `192.168.1.174` for the Pi and `192.168.1.197` for my phone, are on my home network. At Cornell Tech the door met a different network, and the failures built on each other.

**The Pi could not get onto a network.** I tried RedRover, Cornell's Wi-Fi, with the Pi already registered as an authenticated device, and I tried my phone's hotspot. The attempts failed in several ways:

- The Pi could not find the network.
- The Pi reported the network name as wrong.
- The connection failed with an error along the lines of “Secrets were required, but not provided.”
- The Pi's terminal froze while I was typing the hotspot password.

With no connection, the API calls for live room generation could not go out, and a phone could not reach the Pi to collect a keepsake.

**The Fusion HAT+ driver reset.** Because of the Wi-Fi trouble I powered the Pi off and on many times. During those power cycles the Fusion HAT+ driver reset itself. I missed the reset while troubleshooting the network. The Fusion HAT+ behaved incorrectly from then on, and this is what left the DSI screen black although it was connected and powered.

**I lost control of the Pi.** With the driver reset and the Wi-Fi failing together, there were points during Demo Day when I could not control the Pi at all without resetting it again.

**The demo was planned around live generation.** In that design the computer sends the visitor's sentence to an image API and a world-generation API, builds the room, and passes it to the Pi while the visitor waits. The [midpoint records](docs/midpoint/generation-run.txt) show three rooms generated that way. The 24 pre-built films had a different purpose. They were a test set for checking that the emotion classifier sent each spoken answer to a sensible room. The three sessions in the [run logs](#run-logs) ran on that test set.

**The switch to pre-built rooms came after the failure.** When the live path could not run at the venue, the 24 test films became the fallback plan, and then the final demo. The demo-day live build was discarded.

**The final build is pre-built, and it is working again.** After Demo Day I fixed the Wi-Fi problem and moved the door to the fallback plan. The screen and the full visit now run again. The door no longer generates rooms during a visit. All 24 rooms are rendered ahead of time and stored on the Pi as films, and speech recognition and emotion matching run from models saved on the Pi. I copied the [school kit](output/atlas-school-pi) and controller from my Mac to the Pi. A visit needs no internet connection. The only step that uses Wi-Fi is the phone downloading its keepsake from the Pi, and [the school guide](docs/SCHOOL.md) covers what to do when a network isolates devices from each other.

Every rehearsal recorded here was on my home network. None was on the network the door would be judged on. That is my mistake, and it cost me the demo.

### After Demo Day

Three things changed between Demo Day and the open house on <b>Dec 8</b>.

- **The build.** The door runs the pre-built rooms from the Pi, as described above.
- **A knock marker.** A round printed sticker on the door leaf reads “Knock here, twice, hard”. It shows where to knock and how firmly. [Marker page](docs/knock-marker.html) · [Print file](docs/knock-marker.pdf)
- **Earbuds and a sign.** The door's voice was played through wired earbuds. A handwritten sign asked visitors to put the earbuds on and wave close to the sensor on top of the door to start.

<img src="docs/user-testing/open-house-table.jpg" width="340" alt="The door on a workshop table at Cornell Tech. A round blue sticker on the door leaf reads Knock here, twice, hard. A printed card beside it is headed Anywhere Door, Interactive Device Design Class. White earbuds lie on the edge of the water tray.">

The door on its table at the open house, with the knock marker on the leaf, the project card beside it and the earbuds in front.

### Run logs

These are terminal sessions on the Pi (`vaultpi`) on <b>Dec 7, 2026</b>, pasted without editing. The full text of each is saved in [docs/demo-evidence](docs/demo-evidence). Across the three sessions the door completed six visits, each one running from a person approaching to the door being closed again. The six double knocks were 0.22 to 0.33 seconds apart, and the six answers selected five different rooms: joyful (twice), anxious, despair, bored and awful.

#### Reading a log

The controller prints one line for each thing the hardware does. This table gives the condition in [`exhibit.py`](raspberry-pi/exhibit.py) that has to be true for each line to appear. Sessions 1 and 2 ran an earlier revision of the controller with the first set of voice lines. The states and transitions are the same.

| Log line | What had to happen | Hardware involved |
| --- | --- | --- |
| `IDLE -> INVITED` followed by the invitation | The distance sensor read closer than 300 mm while the door was closed. The speaker then played the invitation. | VL53L0X on I²C, reed switch, Fusion HAT+ speaker |
| `Knock 1/2`, `Knock 2/2 (0.26 s apart)` | Two knock pulses arrived within the double-knock window. | Piezo disc and comparator on BCM22 |
| `INVITED -> LISTENING`, `Listening for your sentence` | The question was played and the microphone started recording. | Fusion HAT+ speaker and microphone |
| `Room selected: joyful` | The recording was transcribed on the Pi to a sentence that was not empty, and the classifier matched it to one of the 24 emotions. An empty transcript prints no room. | Microphone, Vosk speech model, FastEmbed classifier |
| `PREPARING -> READY`, `Okay, you can open the door now.` | The film player reported the selected film loaded, with a playback position and video parameters. | mpv fullscreen on the DSI display |
| `READY -> OPEN` | The reed switch reported the door leaving the closed position. Playback started. | Reed switch and magnet on BCM17 |
| `Gimme a moment.`, `This way, then.`, `Nearly there, mate.`, the room introduction, `Fancy keeping this room?…`, `All done?…` | Each line fires when the film's playback position passes a set point. They appear only if the film is advancing. | mpv playback on the DSI display, speaker |
| `OPEN -> IDLE` | The reed switch reported the door closed. The door reset for the next visitor. | Reed switch |
| `192.168.1.197 … "GET /joyful.gif HTTP/1.1" 200` | A second device on the network requested the keepsake and received it. | Phone, Wi-Fi, keepsake server on the Pi |

#### Session 1

One visit with a rehearsal film. Ended <b>Dec 7, 13:48:11 EST</b>, four hours before Demo Day. The controller ran directly, with one film standing in for all 24 rooms. [Full log](docs/demo-evidence/run-2026-12-07-1348.txt)

<pre>
ne8ula@vaultpi:~/door-bench $ cd ~/door-bench
~/door/bin/python exhibit.py --reed-pass --demo-clip rehearsal/rehearsal.mp4 --speaker pulse --mic pulse
REHEARSAL: all 24 labels use rehearsal/rehearsal.mp4
Operator: s = status, r = reset, q = quit
Reed pass counting starts CLOSED. If out of sync, fully shut the door and type sync-closed.
IDLE -&gt; INVITED  [session 1]
Hey! Knock on the door!
Knock 1/2
Knock 2/2 (0.26 s apart)
INVITED -&gt; LISTENING  [session 1]
How are you feeling today? Tell me in one sentence.
Listening for your sentence (8 seconds).
Room selected: joyful
LISTENING -&gt; PREPARING  [session 1]
PREPARING -&gt; READY  [session 1]
Okay, you can open the door now.
READY -&gt; OPEN  [session 1]
OPEN -&gt; IDLE  [session 1]
q
ne8ula@vaultpi:~/door-bench $ sudo poweroff

Broadcast message from root@vaultpi on pts/1 (<b>Mon 2026-12-07 13:48:11 EST</b>):

The system will power off now!
</pre>

#### Session 2

Two visits with all 24 room films. Ended <b>Dec 7, 16:23:12 EST</b>, 1 hour 27 minutes before Demo Day. The launcher checked the film set first and printed `24 room films ready`. Two visitors in a row were handled without a restart. [Full log](docs/demo-evidence/run-2026-12-07-1623.txt)

<pre>
ne8ula@vaultpi:~/door-bench $ python3 ~/door-bench/atlas-pi-test/run.py --speaker pulse --mic hat
24 room films ready
Phone check on the same Wi-Fi: http://192.168.1.174:8091/proud.gif
Enable Fusion-HAT speaker.
Operator: s = status, r = reset, q = quit
Reed pass counting starts CLOSED. If out of sync, fully shut the door and type sync-closed.
IDLE -&gt; INVITED  [session 1]
Hey! Knock on the door!
Knock 1/2
Knock 2/2 (0.28 s apart)
INVITED -&gt; LISTENING  [session 1]
How are you feeling today? Tell me in one sentence.
Listening for your sentence (8 seconds).
Room selected: anxious
LISTENING -&gt; PREPARING  [session 1]
PREPARING -&gt; READY  [session 1]
Okay, you can open the door now.
READY -&gt; OPEN  [session 1]
Scan the QR code to take your room with you.
After you've scanned the code, please close the door.
OPEN -&gt; IDLE  [session 1]
IDLE -&gt; INVITED  [session 2]
Hey! Knock on the door!
Knock 1/2
Knock 2/2 (0.25 s apart)
INVITED -&gt; LISTENING  [session 2]
How are you feeling today? Tell me in one sentence.
Listening for your sentence (8 seconds).
Room selected: despair
LISTENING -&gt; PREPARING  [session 2]
PREPARING -&gt; READY  [session 2]
Okay, you can open the door now.
READY -&gt; OPEN  [session 2]
Scan the QR code to take your room with you.
OPEN -&gt; IDLE  [session 2]
q
ne8ula@vaultpi:~/door-bench $ sudo poweroff

Broadcast message from root@vaultpi on pts/1 (<b>Mon 2026-12-07 16:23:12 EST</b>):

The system will power off now!
</pre>

In the first visit the film played through to the QR prompt and the closing prompt. In the second the door was closed straight after the QR prompt.

#### Session 3

Final voice lines and phone pickup. The keepsake download is stamped <b>Dec 7, 17:06:21 EST</b>, 44 minutes before Demo Day. The session opens with a speaker test, then one visit, a restart, and two more visits. [Full log](docs/demo-evidence/run-2026-12-07-1706.txt)

<pre>
ne8ula@vaultpi:~ $ fusion_hat speaker enable &amp;&amp; aplay -D pulse ~/door-bench/voice/invite-fb17ec12208a.wav
Enable Fusion-HAT speaker.
Playing WAVE '/home/ne8ula/door-bench/voice/invite-fb17ec12208a.wav' : Signed 16 bit Little Endian, Rate 24000 Hz, Mono
ne8ula@vaultpi:~ $ python3 ~/door-bench/atlas-pi-test/run.py --speaker pulse --mic hat
24 room films ready
Phone check on the same Wi-Fi: http://192.168.1.174:8091/proud.gif
Enable Fusion-HAT speaker.
Operator: s = status, r = reset, q = quit
Reed pass counting starts CLOSED. If out of sync, fully shut the door and type sync-closed.
IDLE -&gt; INVITED  [session 1]
All right, mate? Give the door two quick knocks.
Knock 1/2
Knock 1/2
Knock 2/2 (0.33 s apart)
INVITED -&gt; LISTENING  [session 1]
How are you feeling today, then? Tell me in one sentence.
Listening for your sentence (up to 8 seconds).
All right, give me a tick. Let me think of a place for you.
Room selected: bored
LISTENING -&gt; PREPARING  [session 1]
PREPARING -&gt; READY  [session 1]
Okay, you can open the door now.
Time dragging? Bet that patch of sun reaches the scuff before anyone calls your name.
READY -&gt; OPEN  [session 1]
OPEN -&gt; IDLE  [session 1]
q
ne8ula@vaultpi:~ $ python3 ~/door-bench/atlas-pi-test/run.py --speaker pulse --mic hat
24 room films ready
Phone check on the same Wi-Fi: http://192.168.1.174:8091/proud.gif
Enable Fusion-HAT speaker.
Operator: s = status, r = reset, q = quit
Reed pass counting starts CLOSED. If out of sync, fully shut the door and type sync-closed.
IDLE -&gt; INVITED  [session 1]
All right, mate? Give the door two quick knocks.
Knock 1/2
Knock 2/2 (0.22 s apart)
INVITED -&gt; LISTENING  [session 1]
How are you feeling today, then? Tell me in one sentence.
Listening for your sentence (up to 8 seconds).
All right, give me a tick. Let me think of a place for you.
Room selected: awful
LISTENING -&gt; PREPARING  [session 1]
PREPARING -&gt; READY  [session 1]
Okay, you can open the door now.
READY -&gt; OPEN  [session 1]
Gimme a moment.
This way, then.
Nearly there, mate.
What a rotten day. This breakfast room's had one too. Even the lemon's afloat.
Fancy keeping this room? Scan the QR code with your phone.
All done? Pull the door closed when you're ready. Cheers.
OPEN -&gt; IDLE  [session 1]
IDLE -&gt; INVITED  [session 2]
All right, mate? Give the door two quick knocks.
Knock 1/2
Knock 2/2 (0.25 s apart)
INVITED -&gt; LISTENING  [session 2]
How are you feeling today, then? Tell me in one sentence.
Listening for your sentence (up to 8 seconds).
All right, give me a tick. Let me think of a place for you.
Room selected: joyful
LISTENING -&gt; PREPARING  [session 2]
PREPARING -&gt; READY  [session 2]
Okay, you can open the door now.
READY -&gt; OPEN  [session 2]
Gimme a moment.
This way, then.
Nearly there, mate.
You're full of the joys today. Look at that washing dancing in the sunshine.
Fancy keeping this room? Scan the QR code with your phone.
All done? Pull the door closed when you're ready. Cheers.
<b>192.168.1.197 - - [07/Dec/2026 17:06:21] "GET /joyful.gif HTTP/1.1" 200 -</b>
192.168.1.197 - - [07/Dec/2026 17:06:23] code 404, message File not found
192.168.1.197 - - [07/Dec/2026 17:06:23] "GET /favicon.ico HTTP/1.1" 404 -
OPEN -&gt; IDLE  [session 2]
</pre>

The last two visits are the whole experience in order: invitation, double knock, question, a pause to think, room selection, permission to open, three spoken lines during the passage, a room introduction written for that emotion, the QR prompt and the closing prompt. In the final visit the room selected was joyful, and the file my phone then downloaded from the Pi was `joyful.gif`. The follow-up request for `favicon.ico` shows the file was opened in a phone browser.

#### Limits

- The controller does not print a clock time on each line. The times come from the Pi's shutdown broadcast at the end of sessions 1 and 2 and from the keepsake server's access log in session 3. The first visit of session 3 (`bored`) has no time of its own. It sits directly above the 17:06 run in the same terminal.
- In that `bored` visit the room introduction was logged before the door opened, which is out of order. I restarted the launcher and the next two visits ran in the intended order.
- A log does not show the screen. For these three sessions, the evidence that films played on the door is the log itself: the player reported each film loaded, the spoken cues that depend on playback position fired in order, and the phone collected the room that had just been shown. Films playing on the installed screen are shown in the [photos of the reveal and the finished room](#room-film-on-the-installed-screen) and in the [three visits recorded at the open house](#recorded-visits). The midpoint [display replay](docs/midpoint/display-replay.mp4) shows a room film on its own.

### Photos and video

I took photos and video evidence of the creation process. The date comes from the [Photos screenshot](docs/demo-evidence/photos-timestamp-servo-clip.jpg) below, which shows the servo clip dated <b>Dec 6, 8:31 PM</b>, and from the order of the camera roll in that screenshot.

#### Bench wiring

Taken before the servo clips of <b>Dec 6, 2026</b>. They sit directly before them in the camera roll. The Raspberry Pi 4, the 7-inch DSI display with its ribbon and power lead, the breadboard, the sensor leads and the servo driver are wired together on my desk with no enclosure.

| | |
| --- | --- |
| <img src="docs/demo-evidence/bench-wiring-1.jpg" width="400" alt="Top view of a Raspberry Pi 4 wired by jumper leads to a breadboard, with the back of the 7-inch DSI display connected by a flat ribbon and a red and black power lead."> | <img src="docs/demo-evidence/bench-wiring-2.jpg" width="400" alt="The same bench from further back, with the servo driver board at the right edge and the sensor leads beside it."> |

#### Servo clips

Recorded on <b>Dec 6 at 8:31 PM EST</b>. In the second clip the servo horn swings to a new position at about 0:16 and returns at about 0:21. The first clip shows the same powered setup with the horn at rest.

| Excerpt of clip 2, 0:14 to 0:23, cropped to the servo | Photos timestamp |
| --- | --- |
| <img src="docs/demo-evidence/servo-bench-clip-2-excerpt.gif" width="300" alt="Animated excerpt: a small servo standing on a desk swings its horn from pointing left to pointing up and back again."> | <img src="docs/demo-evidence/photos-timestamp-servo-clip.jpg" width="230" alt="iPhone Photos screenshot of the servo clip, captioned Home, Yesterday 8:31 PM. The camera roll strip shows the wiring photos before the clip and the assembled door photos after it."> |

Full clips with sound: [clip 1, 17 s](docs/demo-evidence/servo-bench-clip-1.mp4) · [clip 2, 24 s](docs/demo-evidence/servo-bench-clip-2.mp4)

I took the screenshot on <b>Dec 7 at 10:15 PM</b>, so “Yesterday 8:31 PM” is <b>Dec 6, 8:31 PM</b>. The Pi's own log agrees with the phone: the terminal recorded `WORLD_READY accepted` at <b>20:32:06</b> that evening, shown below. These are two separate clocks on two devices.

![Pi terminal over SSH on Dec 6: two knocks, a double knock at 20:31:54, destination chosen at 20:31:59, WORLD_READY accepted at 20:32:06, and a reset to IDLE at 20:32:10.](docs/bench-evidence/servo-release-terminal.png)

The Pi terminal during the servo test. The double knock is logged at <b>20:31:54</b>, the release command is accepted at <b>20:32:06</b>, and the controller is back in `IDLE` at <b>20:32:10</b>. The steps for this test are under [Servo release](#servo-release).

#### Assembled door

Taken on <b>Dec 6, after the 8:31 PM servo clip</b>. They follow it in the camera roll strip in the screenshot above.

| | |
| --- | --- |
| <img src="docs/demo-evidence/screen-through-doorway.jpg" width="300" alt="Looking through the open printed doorway at the 7-inch screen, lit and showing the Raspberry Pi desktop wallpaper."> | <img src="docs/demo-evidence/door-open-screen-lit.jpg" width="300" alt="The printed door frame from the side with the door open, the screen glowing inside it, and the wired electronics box behind."> |
| The DSI screen installed behind the doorway, powered by the Pi and showing the Pi desktop. | The same assembly from the side, with the electronics box behind the frame. |
| <img src="docs/demo-evidence/rear-electronics.jpg" width="300" alt="Rear of the door frame with the display board seated in it, and an open printed box holding a breadboard and driver board with a red power light."> | <img src="docs/demo-evidence/finished-door.jpg" width="300" alt="The finished door, painted with rust stains and dressed with ivy, standing on a tray of blue resin water with the distance sensor on top of the frame."> |
| The back of the frame: display board seated in the print, wiring loom, and the pump-house box holding the breadboard and driver board, powered. | The finished piece: painted door, ivy, resin water tray, and the VL53L0X distance sensor on top of the frame. |

These photos are here to show that the installed screen works. It is lit and driven by the Pi, where on Demo Day it stayed black.

<img src="docs/demo-evidence/unpainted-door-screen-lit.jpg" width="300" alt="The unpainted white door frame from the side with the door open and the screen lit inside it. Behind it, jumper leads run from a breadboard in the open pump-house box.">

The same stage from the hinge side, before paint: the lit screen in the bare print, with the breadboard and jumper leads in the open pump house behind.

#### Room film on the installed screen

These photos come later in my camera roll than the ones above and earlier than the open house recordings, and the knock marker is not yet on the door. My copies carry no capture time, so I give no date for them.

| | | |
| --- | --- | --- |
| <img src="docs/demo-evidence/finished-door-closed.jpg" width="250" alt="The finished door closed: white six-panel leaf with painted rust, ivy at two corners, the distance sensor on top of the frame, standing on blue resin water."> | <img src="docs/demo-evidence/point-cloud-on-door-screen.jpg" width="250" alt="The door open. The screen inside the frame shows a room made of scattered points of light on black, partly formed."> | <img src="docs/demo-evidence/room-on-door-screen.jpg" width="250" alt="The door open. The screen inside the frame shows the finished laundry courtyard, with red, yellow and blue washing under a hanging lamp, reflected in the resin water in front."> |
| The finished door, closed and waiting. | The point-cloud reveal playing on the installed screen. | The finished joyful room, “The laundry courtyard”, on the installed screen. |

<img src="docs/demo-evidence/keepsake-on-phone.jpg" width="200" alt="Phone browser screenshot. The page shows the laundry courtyard through a white door frame with ivy at its corners. The address bar reads vaultpi.local.">

The keepsake for the same room, open in my phone's browser. The address bar reads `vaultpi.local`, the Pi's name on the local network, so the phone was served by the Pi.

### Functional checkpoint

The functional checkpoint is the midpoint review. It had two stages. The door was first proven in simulation, and the hardware stage followed directly after it.

#### Simulation stage

Committed <b>Nov 30, 2026 at 18:36 EST</b> (commit `cfd25cb`). [Slides](docs/midpoint/index.html) · [One-page overview](docs/midpoint/overview.html) · [Recorded visit](docs/midpoint/one-visit.mp4) · [Display replay](docs/midpoint/display-replay.mp4)

In this stage the logic, the mechanical design and the room pipeline worked, and the physical inputs were simulated.

- **Controller.** The door's state machine passed its self-test over three scripted sessions, including the faults: a latch that fails to engage, a visitor who never opens the door, and a door forced open while locked. It rejected a stale “room ready” message from an earlier session. [Controller log](docs/midpoint/controller-run.txt)
- **One scripted visit.** Approach, spoken prompt, double knock, a spoken destination, door opening and keepsake transfer ran in sequence against mock GPIO. [Visit log](docs/midpoint/visit-run.txt)
- **Mechanical design.** All 13 printable parts exported as closed meshes. The door cleared its frame in 32 poses through 85°, 31 cable runs cleared the enclosures, and 45 sightline checks found no exposed hardware. [CAD log](docs/midpoint/cad-run.txt)
- **Room generation.** Three rooms were generated live from a typed sentence through the image and world-generation APIs: a winter garden, a reading room and a sunken Egyptian temple. Each produced an image, a point cloud, a splat, a mesh and a keepsake GIF. [Generation records](docs/midpoint/generation-run.txt)

The [display replay](docs/midpoint/display-replay.mp4) shows the room film as the screen presents it: the point cloud filling in and resolving into the finished room inside the door frame.

#### Hardware stage

This is the stage where the hardware worked with no visitor interface. The individual parts were first working on the breadboard on <b>Dec 5, 2026 at about 11 PM EST</b>: the reed switch, the microswitch, the servo, the DSI display and the piezo. Each part was tested on its own, not as a whole system. The microswitch and the servo were later taken out of the build.

The saved records of these tests are from <b>Dec 6, 2026</b>. Every component was wired to the Pi on the bench and driven from a keyboard, and the results were read off a terminal on the connected monitor. The test controller has no voice and plays no films.

| Component | Result | Evidence |
| --- | --- | --- |
| Reed switch and latch microswitch | All four on/off combinations read correctly | [Switch test](#switches) |
| Piezo knock sensor | Double knock recognized at <b>19:47:43</b> | [Knock test](#knock) |
| Servo latch | Release accepted at <b>20:32:06</b>, reset at <b>20:32:10</b> | [Servo test](#servo-release), [video](#servo-clips) |
| VL53L0X distance sensor | 16 readings from 34 to 347 mm | [Range test](#distance-sensor) |
| DSI display | Lit and showing the Pi desktop inside the printed frame | [Photos](#assembled-door) |

Between this stage and <b>Dec 7, 13:48 EST</b> the parts were joined into one automatic visit: the exhibit controller, the recorded voice, speech recognition, emotion matching, the 24 films and the phone keepsake.

### Servo removal

The servo worked during bench testing, as the [clips above](#servo-clips) show. After a hardware incident, it stopped working on Demo Day, so I dropped the door lock. Visitors still knock, answer the question and wait for the spoken invitation before opening the door by hand. The [bench terminal log](docs/bench-evidence/servo-release-terminal.png) records the release command and reset.

### Bench process

The switch, piezo and servo tests used the keyboard-driven mechanics controller. The approach sensor test read distances directly from the sensor on the Pi. The exhibit runner handles the approach, spoken answer and room selection automatically.

#### Switches

1. On the Raspberry Pi, start the controller with `~/door/bin/python ~/door-bench/door_proto.py --no-status-led`. Leave the magnet away from the reed switch and the microswitch lever released. Type `s` and press Enter. Both readings should be `False`.
2. Hold the lever down and type `s` again. Only `bolt_engaged` should turn `True`. Release the lever, bring the magnet to the reed switch, and check again. Now only `door_closed` should be `True`.
3. Keep the magnet in place and press the lever. Type `s` once more. Both readings should be `True`.

![Raspberry Pi terminal showing four sensor checks in order: both switches inactive, latch only, door only, then both active.](docs/bench-evidence/door-and-latch-switch-test.png)

<b>December 6, 2026</b> · All four combinations registered on the Pi. The controller started in `ERROR` with both switches open and continued reporting live readings during the test. With both inputs active, `r` resets the controller to `IDLE`.

#### Knock

1. Hold the magnet at the reed switch and keep the latch lever pressed. Type `r` and wait for `VERIFY_LOCK → IDLE`. Give the knock sensor two seconds to settle.
2. Tap the wood holding the piezo twice, about 0.3 seconds apart. Watch the terminal for a `knock` on each tap and `IDLE → LISTENING` after the second.

![Pi terminal showing two knock events, entry into LISTENING, and a return to IDLE after the destination timeout.](docs/bench-evidence/piezo-double-knock-test.png)

<b>December 6, 2026</b> · The piezo registered both taps. A later standalone test also confirmed that knocking worked. At <b>19:47:43</b> the controller recognized the double knock and entered `LISTENING`. With no destination entered, it returned to `IDLE` 20 seconds later.

#### Servo release

With the servo powered on the bench, knock twice and wait for `LISTENING`. Type `d` to select a destination, then `w` to signal that the scene is ready. The servo moved when the controller accepted `w`. Type `r` with both switches active to reset.

![Pi terminal showing two knocks followed by destination selection, acceptance of WORLD_READY, and a reset to IDLE in session 2.](docs/bench-evidence/servo-release-terminal.png)

<b>December 6, 2026</b> · Session 2 entered `LISTENING` at <b>20:31:54</b>. The Pi logged `WORLD_READY accepted` and entered `READY` at <b>20:32:06</b>. After the operator reset, it confirmed “closed and latched” and returned to `IDLE` at <b>20:32:10</b>.

#### Distance sensor

On the Raspberry Pi, run the [VL53L0X range test in Step 8 of the bench guide](docs/PI4_BENCH_GUIDE.md#8-wire-and-test-the-required-approach-sensor). It reads the sensor over I²C and prints the distance in millimeters every half second.

![SSH terminal on vaultpi showing VL53L0X distance readings starting at 34 mm, reaching 347 mm and ending at 248 mm.](docs/bench-evidence/vl53l0x-range-test.png)

<b>December 6, 2026</b> · The Pi received 16 visible readings ranging from 34 to 347 mm. The door now triggers below 300 mm and checks the distance again after an unanswered 20-second invitation.

## 4. Archive of code and design files

Everything used in the final design is in this repository: the code that runs on the door, the tools that made the rooms, the CAD, the wiring, the voice lines, the films and the guides.

### Repository map

| Folder | What it holds |
| --- | --- |
| [`raspberry-pi/`](raspberry-pi) | The door's controller. [`exhibit.py`](raspberry-pi/exhibit.py) is the visit state machine, [`door_proto.py`](raspberry-pi/door_proto.py) reads the knock and reed inputs, [`exhibit_media.py`](raspberry-pi/exhibit_media.py) handles speech and film playback, [`emotion_rooms.py`](raspberry-pi/emotion_rooms.py) matches a sentence to a room, [`prepare_room.py`](raspberry-pi/prepare_room.py) builds each film, [`room_qr.py`](raspberry-pi/room_qr.py) draws the QR cards, [`generate_voice.py`](raspberry-pi/generate_voice.py) makes the voice lines and [`test_exhibit.py`](raspberry-pi/test_exhibit.py) tests the controller. Also the 34 voice lines and 24 QR cards. |
| [`output/atlas-school-pi/`](output/atlas-school-pi) | The [Pi launcher](output/atlas-school-pi/run.py), 24 finished films and 24 keepsake GIFs. The [school guide](docs/SCHOOL.md) pairs them with the controller in `raspberry-pi/`. |
| [`pc-controller/`](pc-controller) | The Node tools that make a room: scene brief, image generation, the Atlas request, room geometry, the three.js viewer, the film recorder and the keepsake |
| [`hardware/cad/`](hardware/cad) | The Blender script [`build_study.py`](hardware/cad/build_study.py) that generates the model, the printable STLs, the plate layout previews, the wiring cutaway and the [print checklist](hardware/cad/PRINT_CHECKLIST.md) |
| [`hardware/diagrams/`](hardware/diagrams) | The system architecture and visitor state machine as Mermaid diagrams |
| [`docs/`](docs) | The guides, the wiring schedule, the bill of materials, the midpoint review, the bench and Demo Day evidence, the knock marker and the user-testing videos |
| [`output/`](output) | Generated assets: 3D models, source films and keepsakes for all 24 rooms |

### Rebuilding the door

The finished rooms and printable parts are included. The Pi needs a one-time software and model installation.

1. **Print and assemble the door.** Follow the [CAD study and assembly notes](hardware/cad/README.md) and the [print checklist](hardware/cad/PRINT_CHECKLIST.md). The STL files are in [`hardware/cad/single-frame`](hardware/cad/single-frame). The same notes cover the resin pour.
2. **Wire it.** Follow the [pin-by-pin wiring schedule](docs/HARDWARE_AND_WIRING.md) and the [wiring diagram](hardware/cad/single-frame/door-to-pump-house-wiring.png). The parts are listed under [Parts needed](#parts-needed).
3. **Set up the Pi and test each part alone.** The [bench guide](docs/PI4_BENCH_GUIDE.md) goes from a bare Pi to a lit screen, then the switches, the knock sensor, the microphone and the distance sensor.
4. **Install the controller and rehearse.** The [exhibit setup guide](docs/EXHIBIT_SETUP.md) installs the speech and emotion models, tests the glued reed switch, and runs a full visit.
5. **Run the final build.** Follow the [school guide](docs/SCHOOL.md) to copy the controller and [finished kit](output/atlas-school-pi) to the Pi. Launch it with `python3 ~/door-bench/atlas-school-pi/run.py`.
6. **Make new rooms or voice lines, if wanted.** The [room authoring notes](pc-controller/README.md) cover the room pipeline, and [`generate_voice.py`](raspberry-pi/generate_voice.py) makes the voice lines. Both need API keys, which are not in the repository.

### Design patterns

These are the patterns the final design relies on. Each is described in section 2 and implemented in [`raspberry-pi/`](raspberry-pi).

| Pattern | What it does here |
| --- | --- |
| State machine with a timeout in every state | A visitor who walks away never leaves the door stuck. [Controller](#controller) |
| Session numbers | A late result from an earlier visit, such as a slow transcript, is ignored. [Controller](#controller) |
| Debounce and a pairing window | One knock that rings is counted once, and two knocks count as a pair only within one second. [Sensors](#sensors) |
| Several readings before acting | Three distance readings in a row are needed, so one stray reading does not start a visit. [Sensors](#sensors) |
| Check everything at startup | The controller refuses to run if any of the 24 films is missing or mistimed. [Playback](#playback) |
| Content hash in the filename | An outdated voice recording can never play in place of a changed line. [Voice](#voice) |
| One clock for sound and picture | Every spoken cue is timed from the film's playback position. [Playback](#playback) |
| Everything on the device | Speech, matching and films are on the Pi, so a visit needs no network. [Demo Day failure](#demo-day-failure) |

### Course labs

**Lab 2, The Clock of Pi:** transforms the experience of waiting and elapsed time into the timing of the spoken invitation, knock window and on-screen reveal, using Raspberry Pi-controlled displays/outputs and physical interaction. This is the **conceptual extension**, not a claim of completing the lab's original clock deliverables.

**Lab 3, Chatterboxes:** uses a spoken feeling to choose a room and conversational feedback, with microphone capture, voice activity detection / turn endpointing, TTS, and physical sensors. Actual tests must examine interruptions, delays, misunderstandings and at least two participants; simply including a microphone is not enough. Those tests took place at the Dec 8 open house and are reported under [User testing](#user-testing).

Course materials: [Lab 2 Fall2026](https://github.com/IRL-CT/Interactive-Lab-Hub/tree/Fall2026/Lab%202) and [Lab 3 Fall2026](https://github.com/IRL-CT/Interactive-Lab-Hub/tree/Fall2026/Lab%203).

### Reference

[Set up the live door and rehearse it with one existing film](docs/EXHIBIT_SETUP.md) · [Run the door at school](docs/SCHOOL.md) · [Emotion wheel](docs/emotion-wheel.png)

[Explore the 24 Atlas rooms on the authoring PC](http://127.0.0.1:4317/rooms) · [3D models](output/anywhere-door-atlas) · [Portrait source films](output/anywhere-door-films) · [Run the room viewer](pc-controller/README.md#the-24-illustrated-exhibit-rooms)

[Door-to-pump-house wiring study (includes the earlier servo branch)](hardware/cad/single-frame/door-to-pump-house-wiring.png)

[Printable ground tray](hardware/cad/single-frame/water-deck.stl) · [Single-frame door assembly, printable STLs and resin pour instructions](hardware/cad/README.md)

[Labelled wiring cutaway](hardware/cad/single-frame/wiring-cutaway.svg) · [Pin-by-pin wiring schedule](docs/HARDWARE_AND_WIRING.md) · [Open-door visitor view](hardware/cad/single-frame/aperture.png)

## 5. Video demonstrating testing

### User testing

The door was tested with the public at the Demo Day open house in the MakerLAB at Cornell Tech on <b>Dec 8, 2026</b>, the day after it failed to run at Demo Day. It ran the final build described in [section 2](#2-functioning-project). Visitors ranged from young children with a parent beside them to older adults.

#### Recorded visits

| Visit 1 | Visit 2 | Visit 3 |
| --- | --- | --- |
| <img src="docs/user-testing/visit-1-excerpt.gif" width="200" alt="Animated excerpt: a seated visitor wearing earbuds reaches forward and opens the small door. A glow appears on the screen inside it while two onlookers watch from behind the table."> | <img src="docs/user-testing/visit-2-excerpt.gif" width="200" alt="Animated excerpt: a standing visitor wearing earbuds reaches out, pulls the small door open by its edge and leans in to look at the glowing screen inside."> | <img src="docs/user-testing/visit-3-excerpt.gif" width="200" alt="Animated excerpt: a visitor wearing earbuds holds his knuckles up to the small door, then pulls it open. The screen inside begins to glow."> |
| Excerpt, 0:12 to 0:23. [Full clip with sound, 50 s](docs/user-testing/visit-1.mp4) | Excerpt, 0:11 to 0:22. [Full clip with sound, 51 s](docs/user-testing/visit-2.mp4) | Excerpt, 0:07 to 0:18. [Full clip with sound, 39 s](docs/user-testing/visit-3.mp4) |

Each clip follows one visitor at the door, wearing the earbuds. They listen, open the door by hand, and watch the passage play and the point cloud gather into a room. The three visitors were given three different rooms. In each clip the door is opened between 0:13 and 0:15 and the finished room appears about 24 seconds later, which matches the 24.5 seconds of passage and reveal built into every film. In visit 3 the room arrives just as the clip ends.

#### Method

This was observation in a public setting, not a controlled study. Visitors came to the table by choice, so the sample is one of convenience. I stood beside the door as its builder and operator, answered questions, and watched each visit from start to finish. I filmed three visits on my phone. The door itself stores no audio and no transcripts. The findings below are my observations as the operator, written up after the event. I did not count the visitors or time them with a stopwatch, so the findings are qualitative.

Two things differed from the design described in section 2. The door's voice was heard through earbuds, not the speaker. And a handwritten sign and the [knock marker](#after-demo-day) gave instructions that the design leaves to the door's voice.

I had planned to watch visitors use the door without coaching. That was not possible, and the reason is the second finding.

#### Findings

**1. Every visitor completed a visit.** Each visitor who began a visit reached the finished room. They triggered the invitation, knocked, answered the question aloud, opened the door and watched the room appear. This held across the whole age range, from children to older adults. Once a visitor had been told how the visit starts, the sequence of approach, knock, speak and open was one that people of very different ages could carry out.

**2. Visitors needed a short explanation before they would begin.** No visitor started unprompted. Each asked, or waited to be told, how the door worked. My reading is that this was caution more than confusion. The door is a small, hand-painted, visibly handmade object on a table at an exhibition, and visitors treated it as people treat exhibits: they did not want to break it or do the wrong thing. Norman (2013) separates what an object lets a person do from the signifiers that tell them where to act and that acting is allowed. The door had the first without the second. It can be knocked on and pulled open, but nothing about a delicate model on display invites a stranger to hit it. The knock marker and the sign were added to give that permission. The earbuds may have made this worse. Onlookers could watch a visit but could not hear the door's prompts, so they could not learn the sequence before their own turn. This reading is an interpretation. I did not ask visitors why they hesitated, and a follow-up study should.

**3. The knock sensor missed light knocks.** Visitors knocked with very different force, and the sensor did not respond to the lighter knocks. The piezo disc feeds a comparator with one fixed threshold, and before the open house I had only ever tested it with my own knock. A knock below the threshold does not register, so the door gives no response and the visitor has to knock again, harder. This finding pulls against the previous one. Visitors were careful not to damage the door, and the door asked them to hit it harder. The marker's instruction to knock “hard” works against the object's fragile look. A threshold set for one person's hand is calibrated for the builder, not for the public.

**4. Visitors enjoyed it, and children came back for a second turn.** Visitors described the experience as enjoyable, the younger children most of all. The younger children took a second turn to see whether a different answer would give a different room. That suggests they understood the link between what they said and what appeared, and that 24 rooms is enough variety to reward a second visit. The visit is also short, which makes a second turn easy.

**5. Visitors could not save their keepsakes, and regretted it.** The QR code leads to a file served by the Pi, so the phone has to reach the Pi over a local network. At the venue it could not, and no visitor was able to save a room. Visitors said they were sorry to leave without it. Two things follow. First, the keepsake is wanted, which supports the idea in the first concept that a take-home object makes the room feel like the visitor's own. Second, the failure sits at the worst point in the visit. The door promises the keepsake aloud and on screen, and the promise breaks in the last seconds. People weigh the end of an experience heavily when they judge it afterwards (Kahneman et al., 1993), so a broken last step costs more than its length suggests.

**6. The wait before the room appears is too long.** After the visitor opens the door, the film plays 24.5 seconds of passage and point-cloud reveal before the finished room appears. In the three recordings the visitor has already spent at least 13 to 15 seconds at the closed door before opening it. Watching visitors, I judged that their anticipation rose through the first part of this wait and then levelled off, so the last part of the passage added delay without adding excitement. The passage dates from the live-generation design, where it covered real work: a new room took about two minutes to build. Showing work in progress can make a wait feel worthwhile (Buell & Norton, 2011), and an occupied wait feels shorter than an empty one (Maister, 1985). In the final build the room already exists. The passage is now theatre, and its length is a choice. This is my judgment as an observer. I did not measure it.

#### Lab 3 criteria

| Lab 3 asks the tests to examine | What was observed |
| --- | --- |
| At least two participants | More than two visitors, three of them filmed |
| Delays | The wait before the room appears, finding 6 |
| Misunderstandings | Visitors unsure how to start, finding 2. Light knocks not registering, finding 3. |
| Interruptions | Not recorded. I did not note a visitor talking over the door or opening it early. How the controller handles an early opening is under [Controller](#controller). |

#### Limitations

- I was the builder, the operator and the only observer, which invites a favourable reading.
- There are no counts, timings, interviews or questionnaires.
- The three recordings are of adult visitors. The visits by children and older adults were observed but not filmed.
- The open house audience was friendly and met the door once, as a novelty.
- The voice was heard through earbuds, so the speaker in the design is untested with the public.
- The keepsake step could not be completed, so it is untested with the public.
- I did not ask visitors whether their room matched the feeling they described, so the emotion matching is also untested with the public.

#### Changes these findings point to

| Finding | Change |
| --- | --- |
| Visitors need permission to touch | Keep the knock marker. Play the voice through the speaker, so the door's own invitation does the instructing and onlookers learn the sequence by listening. |
| Light knocks are missed | Lower the comparator threshold and set it with knocks from several people, children included. Better, read the piezo through an analog-to-digital converter and adapt the threshold to the hand and the room. |
| The venue network blocks the keepsake | Host the 24 GIFs at a public HTTPS address, as the first plan intended, so the QR code works over mobile data. |
| The wait is too long | Cut the passage, now 24.5 seconds, to about half and test again. |
| The evidence is thin | Count the visits, time each stage from the controller log, and ask each visitor two questions: did the room fit, and what would they change. |

#### Sources

- Buell, R. W., & Norton, M. I. (2011). The labor illusion: How operational transparency increases perceived value. *Management Science, 57*(9), 1564–1579.
- Kahneman, D., Fredrickson, B. L., Schreiber, C. A., & Redelmeier, D. A. (1993). When more pain is preferred to less: Adding a better end. *Psychological Science, 4*(6), 401–405.
- Maister, D. H. (1985). The psychology of waiting lines. In J. A. Czepiel, M. R. Solomon, & C. F. Surprenant (Eds.), *The service encounter*. Lexington Books.
- Norman, D. A. (2013). *The design of everyday things* (Revised and expanded ed.). Basic Books.
