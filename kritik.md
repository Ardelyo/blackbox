# FULL IMPLEMENTATION INSTRUCTIONS: Flight Replay 3D
## Complete Redesign & Development Guide

---

# 📋 TABLE OF CONTENTS

```
1. PROJECT OVERVIEW & VISION
2. KRITIK MENDALAM (Deep Criticism)
3. SARAN REDESIGN LENGKAP
4. RESEARCH INSTRUCTIONS
5. ARCHITECTURE INSTRUCTIONS
6. IMPLEMENTATION INSTRUCTIONS (Per Component)
7. VISUAL DESIGN SYSTEM
8. DATA LAYER INSTRUCTIONS
9. PERFORMANCE INSTRUCTIONS
10. DEPLOYMENT INSTRUCTIONS
```

---

# PART 1: PROJECT OVERVIEW & VISION

---

## What This App Should Become

Right now the application in the screenshot is a basic flight data viewer. It shows data but does not tell a story. Aviation incident reconstruction tools like this should feel like you are watching a documentary with full interactive control. The final product should feel closer to what air accident investigators use combined with the cinematic quality of a flight simulator.

The vision is a tool that serves three audiences simultaneously. First is the aviation professional who needs precise data accuracy, proper avionics display, and exportable reports. Second is the aviation enthusiast who wants an immersive cinematic replay experience with beautiful visuals. Third is the general public who wants to understand what happened during a famous flight or incident through guided storytelling.

Every design decision, every technical choice, every pixel must serve all three audiences at once.

---

# PART 2: KRITIK MENDALAM (Deep Criticism of Current App)

---

## 2.1 Kritik Visual 3D Scene

The 3D viewport is the most critical part of this application and currently it is the weakest part. The terrain is a completely flat brown plane with zero topographic variation. This is unacceptable for a tool that is supposed to visualize real world aviation events. When Cactus 1549 was flying over New York, there should be recognizable landmarks, the Hudson River, Manhattan skyline, and the actual terrain elevation of the area. What you see instead looks like a sandbox game from 2003.

The aircraft model is a tiny white triangle that gives no sense of scale, attitude, or realism. You cannot see if the gear is up or down, you cannot see the flaps position, you cannot tell if the aircraft is banking or climbing from the model itself. The model provides zero visual information that the data panels do not already provide. This defeats the purpose of having a 3D view at all.

There is no sky system whatsoever. The background is a flat gradient between brown and blue. There are no clouds, no atmospheric haze, no sun, no sense of time of day. This makes the entire scene feel fake and disconnected from reality.

The flight path line is a thin single-color wire. It gives no sense of altitude changes, no sense of speed, no sense of the drama of the flight. Compare this to what you see on FlightAware or Flightradar24 in 3D mode and the current implementation looks primitive.

There is no airport scenery at all. Runways are invisible. Taxiways do not exist. Terminal buildings are absent. The viewer has no spatial reference for where the aircraft is in relation to the airport. For an incident like Cactus 1549, not being able to see La Guardia Airport as a recognizable landmark is a massive failure of the visualization.

Lighting in the scene is flat and directionless. There are no shadows, no ambient occlusion, no specular highlights on the aircraft. Everything looks equally illuminated from all directions which is physically impossible and visually jarring.

There is no sense of scale. When the aircraft is at 3000 feet AGL you should feel the height. When it is at cruise altitude you should feel the vastness of the sky. Currently the camera provides no sense of altitude or scale whatsoever.

---

## 2.2 Kritik Panel PFD (Primary Flight Display)

The PFD on the left side is the most technically disappointing part of the application. Real aircraft PFDs are precision instruments designed through decades of human factors research. This implementation looks like a rough sketch of one.

The artificial horizon uses incorrect color gradients. Real aircraft use very specific shades: the sky portion is a medium blue, the ground portion is a warm brown, and the horizon line is crisp white. The current implementation has muddy colors that make the horizon hard to distinguish at a glance.

The pitch ladder is missing. Real PFDs show pitch reference lines every 2.5 degrees with labels at every 10 degrees. Without the pitch ladder you cannot tell from the ADI if the aircraft is at 3 degrees pitch up or 8 degrees pitch up. These are critically different situations.

The roll scale at the top of the ADI is missing tick marks at the important angles: 10, 20, 30, 45, and 60 degrees. The roll pointer exists but there is nothing to reference it against.

The speed tape on the left side of the PFD has no color banding. Real speed tapes show red and white striped regions for stall speed, white arc for flap operating range, green arc for normal operations, and red line for maximum speed. Without color banding the speed tape is just a scrolling number with no contextual meaning.

The altitude tape on the right is similarly stripped of context. There should be a selected altitude bug showing what the crew had dialed into the autopilot. There should be a metric altitude conversion. There should be a barometric pressure setting.

The compass display at the bottom is a simple digital readout. Real aircraft have an HSI or compass rose that shows spatial orientation. Seeing the number 320 tells you the heading but does not give you the intuitive spatial sense of which way the aircraft is pointing relative to the airport, the terrain, or the flight plan.

The engine instruments (N1 gauges) are not bad but they are missing critical parameters. Real engine displays show N1, N2, EGT (exhaust gas temperature), fuel flow, oil pressure, and oil temperature. For an engine failure event like Cactus 1549, seeing the EGT drop to zero would be as dramatic as any chart.

The status indicators at the bottom (AIR/GND, GEAR, FLAP, RADIO ALT) are just text labels with colored values. Real aircraft show these as dedicated annunciators with proper iconography. The gear state should show a graphic of the gear, not just the word DOWN.

---

## 2.3 Kritik Panel Charts

The charts panel (N1, Pitch, Roll) is the most functional part of the current application but it still has significant problems.

The charts are too small. With three charts stacked vertically in a portion of the screen, each individual chart gets about 80 pixels of height. This makes it nearly impossible to read precise values. The entire lower portion of the application should be reconsidered as a dedicated chart area that can be expanded.

The charts have no event annotations. Looking at the Roll chart you see the oscillations after the bird strike but there is no marker saying BIRD STRIKE HERE. An investigator or student looking at this data for the first time has no way to know which part of the data corresponds to which event without manually cross-referencing the ATC transcript.

The Y-axis labels are too small and lack units in some cases. Pitch is shown in degrees which is correct but the label Pitch (°) is tiny and hard to read. The N1 chart shows percentage but this is not obvious at first glance.

There is no interactive zoom on the charts. For a 60-minute flight displayed in a small panel, each second of data is less than one pixel wide. During the bird strike and emergency descent of Cactus 1549, the most critical 3 minutes of the flight are compressed into a tiny fraction of the chart. You need to be able to zoom into that region and see what was happening second by second.

The charts are not synchronized with each other. If you hover over the N1 chart at a certain time, the Pitch and Roll charts do not show what was happening at that exact same time. True synchronized crosshairs across all charts are essential for any serious data analysis.

There is no chart for altitude over time. This is arguably the most important parameter for any aviation event visualization. The altitude profile shows takeoff, climb, cruise, descent, and landing as a complete story. Its absence is inexplicable.

There is no airspeed chart. For Cactus 1549, seeing the airspeed drop from V1 to near stall speed is one of the most dramatic data stories in aviation history. Its absence is a major missed opportunity.

---

## 2.4 Kritik Panel ATC/CVR Transcript

The transcript panel is functional but sterile. It presents aviation history as if it were a chat log. The words spoken in those cockpits during emergencies are some of the most dramatic human communications ever recorded. The presentation should honor that gravity.

There is no audio. The most obvious missing feature in an ATC/CVR replay tool is actual audio playback. The original ATC recordings are public domain for famous incidents. Playing the actual voice of the captain saying BRACE FOR IMPACT synchronized with the 3D visualization would transform this from a data tool into a genuinely moving experience.

The speaker identification is color coded but the colors are not distinct enough. ATC in blue, Captain in green, First Officer in yellow, and other crew in other colors is the right approach but the current colors are too similar in hue and brightness to distinguish quickly when skimming.

There is no waveform display for audio timing. When real CVR/ATC audio is available, showing the waveform aligned with the timeline gives investigators a way to see conversation density, pauses, and overlapping communications.

There is no search functionality visible. For a transcript with 33 items this matters less but for a full 8-hour flight with hundreds of ATC calls, being unable to search for a specific communication is a significant limitation.

The messages are not categorized by phase of flight. Being able to filter the transcript to show only messages from the emergency phase would be very useful.

---

## 2.5 Kritik Timeline & Playback

The timeline at the bottom is the heart of any replay tool and the current implementation is a basic progress bar.

There are no event markers on the timeline. For Cactus 1549, the most important events (bird strike, engine failure, mayday call, gear down, water contact) should be visible as colored markers on the timeline so you can jump directly to any of them. Currently the only way to find these moments is to play through the recording manually.

The speed controls (0.25x to 16x) jump too dramatically. Going from 1x to 2x to 4x to 8x means you either watch in real time or you miss details. A smoother progression and the ability to type in a custom speed would be better.

There is no looping of segments. Being able to select a region of the timeline and loop just that portion is essential for studying a specific event in detail.

There is no frame by frame stepping. At 1Hz sample rate you should be able to step exactly one second forward or backward using arrow keys or dedicated buttons.

The time display shows elapsed time but not simultaneously showing UTC time makes cross-referencing with official reports harder than necessary.

---

## 2.6 Kritik Layout & Architecture

The overall layout divides the screen into rigid panels that cannot be resized. The left PFD panel occupies roughly 25% of the screen width regardless of what the user is doing. If you are studying the 3D view you cannot make it larger. If you are reading the transcript you cannot make the transcript panel wider.

The three top tabs (PFD, CHARTS, ATC/CVR) force you to choose between seeing flight instruments, charts, or the transcript. These should all be visible simultaneously on larger screens, or at minimum the layout should be flexible enough to allow this.

There is no full screen mode for the 3D viewer. This is the single most requested feature in any visualization tool and its absence is surprising.

There is no side-by-side comparison mode for comparing two different flights or two different time periods of the same flight.

---

# PART 3: SARAN REDESIGN LENGKAP

---

## 3.1 Redesign Layout System

The new layout must be completely rethought from the ground up. Abandon the rigid fixed-panel approach entirely.

Implement a workspace layout system similar to how professional tools like Adobe Premiere or Blender organize their interfaces. Every panel should be resizable by dragging its borders. Panels should be collapsible to give more space to what the user is currently focused on. The layout should be saveable as a preset so users can have a data analysis layout, a cinematic viewing layout, and a presentation layout that they can switch between.

The primary screen real estate should be given to the 3D viewer. It should occupy at minimum 60% of the screen by default and be expandable to 100% full screen. The supporting panels (PFD, Charts, Transcript) should be arranged around it in a configurable sidebar and bottom bar arrangement.

Design three default layout presets. The INVESTIGATION layout gives equal space to 3D view, charts, and transcript for serious data analysis. The CINEMATIC layout gives maximum space to 3D view with minimal overlay panels showing only essential flight data. The PRESENTATION layout puts the 3D view prominently with the transcript visible alongside it, perfect for showing an audience what happened during a flight.

The top navigation bar should be slimmer and less visually heavy. Currently it takes up too much vertical space. Compress it to a single thin bar with all the same functionality.

---

## 3.2 Redesign Color System & Visual Language

The current application uses too many different greens, yellows, oranges, and cyans without a coherent system. Define a strict color language where each color means one specific thing and only that thing.

Green means normal, within limits, operating as expected. This is used for normal airspeed, normal altitude, normal engine parameters, confirmed ATC readbacks, and completed checklist items.

Amber or yellow means caution, requires attention, approaching a limit. This is used for approaching Vmo, approaching minimum fuel, gear not in expected position for phase of flight, and missed approach.

Red means warning, limit exceeded, emergency condition. This is used for stall warning, engine failure, terrain proximity, and emergency ATC calls.

Cyan or light blue means selected or reference. This is used for selected altitude bug, selected speed, flight director commands, and navigation course. This comes from actual avionics color standards used in Boeing and Airbus glass cockpit design.

White means current data or static information. This is used for actual readings that are within normal range.

Magenta means flight management system guidance. This is used for FMS course, calculated fuel predictions, and optimal cruise data.

Apply these colors consistently across every single panel. The same parameter in the PFD and in the chart should use the same color. This creates visual coherence and reduces cognitive load.

For backgrounds use a true dark theme with depth. The deepest background (behind panels) should be almost black at hex 080A0F. Panel backgrounds should be slightly lighter at hex 0D1117. Panel headers should be at hex 161B22. Active elements should be at hex 1F2937. This creates a natural visual hierarchy from back to front without needing borders everywhere.

---

## 3.3 Redesign 3D Scene Instructions

Completely replace the 3D rendering system. The current implementation needs to be rebuilt from scratch with a proper rendering pipeline.

For terrain, use a tile-based system that loads real elevation data and satellite imagery. The process works as follows. When a flight is loaded, calculate the bounding box of the entire flight path with some padding. Load elevation tiles for that entire area at medium resolution. As the replay plays, load higher resolution tiles for the area immediately around the aircraft. Apply satellite imagery from a free provider as the terrain texture. The result should be recognizable real world terrain that matches what pilots actually see.

For airports, use a multi-layer approach. The base layer comes from ourairports.com which provides the exact lat/lon coordinates of every runway threshold, runway end, and airport reference point in the world for free. Use this data to generate accurate runway geometry. Runways should be rendered as slightly elevated flat surfaces above the terrain with proper concrete material. Add runway markings as a texture overlay including centerline, threshold markings, and touchdown zone markings. Add taxiways as lighter gray surfaces connecting runways to terminal areas. For terminal buildings, use a simplified approach of extruded polygons from OpenStreetMap building data. These do not need to be architecturally accurate, just recognizable as buildings of approximately the right size and shape.

For the aircraft model, the implementation must support animated control surfaces. When you download or source a GLB aircraft model, ensure it has separate mesh objects for the following components: left and right ailerons, left and right elevators, rudder, left and right flaps, left and right spoilers, nose gear door and strut, left and right main gear doors and struts, and engine fan faces. During replay, each of these components is rotated or translated based on the actual flight data values at that timestamp. Seeing the flaps deploy as the crew calls for them in the transcript is one of the most powerful moments this application can deliver.

For the sky system, implement a physically based sky model. The sky color, sun position, and lighting direction should be calculated from the UTC timestamp and the geographic coordinates of the flight. A flight at dawn looks completely different from a flight at noon or a night flight. Implement a cloud system using a particle-based approach where clouds are rendered as billboarded sprites with proper transparency and lighting. For night flights, show stars using a star catalog. Show the moon in its correct phase and position.

For lighting, use a single directional light representing the sun with the correct angle for the time and location. Add an ambient light that represents sky illumination with a color that matches the sky color. Add fill lights to prevent the shadow side of the aircraft from being completely black. Implement soft shadows from the aircraft onto the terrain when at low altitude. Add runway edge lights as small point lights that become visible at night or in low visibility conditions.

---

## 3.4 Redesign PFD Instructions

Build the PFD as a pixel-perfect recreation of a modern glass cockpit display. Use Canvas 2D API for performance. The PFD should update at 60fps during replay.

For the attitude display, the horizon line must be crisp and exactly horizontal relative to the display when the aircraft is wings level. The sky portion should use a gradient from medium blue at the horizon to darker blue near the top. The ground portion should use a gradient from warm brown at the horizon to darker brown at the bottom. Add a texture to the ground portion to give it visual depth.

The pitch ladder should show lines extending from the center of the display at the correct angular position. Lines at multiples of 10 degrees should be longer and have degree labels on both ends. Lines at 2.5 degree intervals should be shorter with no labels. Lines at 5 degree intervals should be medium length. All lines should have a slight perspective taper to suggest they are horizontal lines in 3D space.

The roll indicator arc should sit at the top of the ADI. Show tick marks at 0, 10, 20, 30, 45, and 60 degrees on both sides. The moving triangle pointer should point toward the roll tick marks. The bank angle should be displayed as a digital number when bank angle exceeds 5 degrees.

The flight director bars, when the autopilot is engaged, should appear as two magenta bars forming an inverted V shape. The pilot flies the aircraft to center these bars. When the autopilot is not engaged they disappear entirely.

For the speed tape, the tape should move so that the current speed is always at a fixed reference mark near the center left of the display. Show 40 knots of range above and below the current speed. The color banding must be accurate for the aircraft type being displayed. For a Boeing 737 or similar, add Vref speeds, V1, VR, and V2 bugs when appropriate.

For the altitude tape, show 800 feet of range centered on current altitude. Show 100 foot increments with minor ticks every 20 feet. The selected altitude should appear as a cyan box with the target altitude shown in it even when off-screen, with an arrow pointing toward it.

Build the compass as a rotating rose rather than a digital number. The compass card rotates so north always points to the correct magnetic direction. Show cardinal directions (N, S, E, W) and intercardinal directions (NE, SE, SW, NW) as letters. Show tick marks every 5 degrees and number marks every 30 degrees.

---

## 3.5 Redesign Charts Panel Instructions

Redesign the charts section as a dedicated data analysis workspace.

Add a charts toolbar at the top with the following controls. A parameter selector that lets you choose which flight parameters to display as charts, with at least 12 parameters available including altitude, airspeed, vertical speed, pitch, roll, heading, N1 left, N1 right, flap position, gear position, ground speed, and angle of attack if available. A zoom control with preset zoom levels (full flight, last 10 minutes, last minute, custom range). A synchronized crosshair toggle that links hover position across all visible charts. An event filter that lets you show or hide specific event types as vertical markers.

Each chart should have its own Y-axis with appropriate units and auto-scaling that provides 10% padding above and below the data range. The Y-axis scale should update when zooming into a time range to show the actual variation in that range rather than the full flight range.

Add an altitude profile chart as the first and largest chart. This should be the most prominent chart because the altitude story is the most intuitive for any audience. Use a gradient fill below the altitude line where the fill color transitions from terrain color at ground level to sky blue at the top of the chart. If terrain elevation data is available, draw the terrain profile under the altitude line to show terrain clearance.

Add event markers as vertical colored lines spanning the full height of all charts simultaneously. When you hover over an event marker, show a tooltip with the event name, time, and relevant data values. Click the marker to jump the timeline to that moment.

Add a brush selection area at the bottom of the chart panel. This is a smaller version of the full timeline that shows the full flight. You can drag handles on either side to select a time range. All charts then zoom to show only that selected range. This is the most intuitive zoom interaction for timeline-based data.

---

## 3.6 Redesign Timeline Instructions

The timeline should be a full-width bar at the bottom of the application that feels weighty and professional.

Show the complete flight duration as a horizontal bar. Divide the bar into flight phase regions with subtle background colors. Taxi phases are gray. Takeoff is bright green fading to lighter green for climb. Cruise is medium blue. Descent is orange fading to red for approach and landing. Emergency phases are red.

Above the timeline bar, show event markers as colored circles or diamonds. Each marker represents a significant flight event. Colors follow the severity system: info events are white, caution events are amber, warning events are red. Hover over any marker to see a tooltip with the event name and time. Click any marker to jump immediately to that time.

The playback position indicator should be a vertical line that spans from above the event markers down through the timeline bar. The indicator should be clearly visible against any background color. On either side of the indicator, show the elapsed time and the remaining time simultaneously.

Add a waveform display for ATC/CVR audio above the event markers. This thin bar shows audio amplitude over time when audio data is available. You can see at a glance where there was a lot of radio communication and where there was silence.

---

# PART 4: RESEARCH INSTRUCTIONS

---

## 4.1 How to Research Aircraft Models

Go to Sketchfab.com and use the search filters to find downloadable models with CC0 or CC-BY license. Search for Boeing 737, Airbus A320, commercial aircraft. When you find a candidate, check that the download includes a GLB or GLTF file, check the polygon count is under 200,000 for web performance, and check that the author has separated the control surfaces as individual mesh objects.

Go to NASA 3D Resources at nasa3d.arc.nasa.gov and search for aircraft models. NASA releases all their models as public domain. While most are spacecraft, they have some aviation research aircraft that can serve as references for model quality.

Go to the Google Model Repository through the Poly archive at poly.pizza and search for airplane. Many models here are CC0 licensed and web-optimized.

Go to OpenGameArt.org and search for aircraft. Filter by license CC0 or CC-BY. Flight simulator community models are often very high quality with animated parts.

Search GitHub with the queries: aircraft model glb gltf, airplane webgl model, flight simulator open source model. Look specifically for repositories that include animated models with gear, flaps, and control surfaces as separate objects.

For each candidate model found, document the URL, license, format, approximate polygon count, whether control surfaces are separate objects, and whether it would be recognizable as a commercial airliner to a non-aviation audience.

---

## 4.2 How to Research Terrain Solutions

Research these specific solutions in this order of preference.

First investigate geo-three on GitHub at github.com/tentone/geo-three. This is a Three.js plugin specifically designed for globe and terrain visualization. It supports multiple tile providers and is the most direct integration path with a Three.js based application. Check if it supports Mapbox terrain-dem tiles as elevation source and satellite imagery as texture. Check the last commit date and open issues count.

Second investigate Mapbox GL JS at github.com/mapbox/mapbox-gl-js. Mapbox has a generous free tier and their terrain implementation is production quality. The challenge is that Mapbox renders in its own WebGL context, so integration with a Three.js scene requires careful coordination. Research whether there are existing solutions for compositing Mapbox terrain with a Three.js scene.

Third investigate CesiumJS at github.com/CesiumGS/cesium. CesiumJS is the most complete solution but also the heaviest. It includes terrain, satellite imagery, 3D buildings, and even Bing Maps integration. Research whether CesiumJS can be used as the primary 3D renderer for this application instead of Three.js.

Fourth investigate the OpenTopography API which provides free SRTM elevation data without an API key for reasonable usage. This could be used to directly download elevation data for the flight area and build a custom terrain mesh.

For each solution document the free tier limits, whether an API key is required, the terrain resolution available for free, the satellite imagery quality, and whether the library is actively maintained.

---

## 4.3 How to Research Airport Data

Visit ourairports.com/data and download the complete datasets. There are CSV files for airports, runways, navaids, and frequencies. The airports.csv file contains ICAO codes, names, latitude, longitude, and elevation. The runways.csv file contains exact threshold coordinates for both runway ends, runway width, and surface type. These are freely available with no restrictions.

Visit the OpenStreetMap Overpass API at overpass-turbo.eu. Search for aeroway data in the area of any major airport. Aeroway is the OSM tag for aviation infrastructure including runways, taxiways, aprons, terminal buildings, and hangars. This data can be used to generate more complete airport scenery than the ourairports data alone provides.

Research whether any existing GitHub projects have already converted OpenStreetMap aeroway data into Three.js compatible geometry. Search for: osm aeroway three.js, airport scenery webgl, openstreetmap airport 3d.

---

# PART 5: ARCHITECTURE INSTRUCTIONS

---

## 5.1 State Management Architecture

Design the application state as three distinct layers that never mix.

The flight data layer is immutable. Once a flight is loaded, the raw data never changes. It is stored in memory as a typed array for performance. All 3601 samples are loaded at once. The state for this layer contains the raw samples array, the events array, the ATC messages array, and the flight metadata.

The playback state layer is mutable and changes many times per second. It contains the current playback time as a floating point number of seconds from the start, the playback speed multiplier, whether playback is running or paused, and the current interpolated flight sample computed from the raw data at the current time.

The UI state layer is independent of the flight data. It contains which panels are visible, the current layout preset, which camera mode is active, which chart parameters are selected, and the current zoom range for charts. UI state is saved to localStorage so the user's preferences persist across sessions.

The interpolation system is the most performance-critical part of the application. At any given playback time, you must find the two nearest raw samples and compute the interpolated values. For most parameters this is linear interpolation. For heading, use circular interpolation that handles the 359 to 1 degree transition correctly. For position, use geodetic interpolation that handles the curvature of the earth for long flights.

---

## 5.2 Rendering Architecture

Separate the rendering into three completely independent layers that composite together.

The terrain and scenery layer runs at 30fps and renders to its own offscreen canvas. This layer changes slowly as the aircraft moves and does not need 60fps. It handles terrain tiles, airport geometry, and the sky system.

The aircraft and flight path layer runs at 60fps and renders the moving aircraft model, its shadow, the flight path line, and any dynamic effects like contrails or engine exhaust. This is the most important layer to be smooth.

The UI overlay layer runs at 60fps and renders the PFD, chart crosshairs, info overlays, and any 2D elements that sit on top of the 3D scene. This layer uses HTML Canvas and SVG rather than WebGL.

Compositing these three layers happens in the main render loop using CSS layering and canvas compositing. The terrain layer sits at the back. The aircraft layer sits in the middle. The UI overlay sits on top.

This separation has important performance benefits. When you are zoomed out in orbit mode looking at the whole flight path, the terrain can render at lower resolution because the camera is far away. When you are in cockpit view, the terrain near the aircraft renders at full resolution but you do not need to render terrain that is behind the aircraft. The separation makes these optimizations straightforward to implement.

---

# PART 6: IMPLEMENTATION INSTRUCTIONS PER COMPONENT

---

## 6.1 Top Navigation Bar Implementation

Remove the large chunky top bar and replace it with a single thin bar that is 48 pixels tall. On the left side put the application logo as a small icon with the flight identifier (CACTUS 1549) and route (KLAX / KSFO) as text. In the center put the view mode tabs but style them as underlined text tabs rather than pill buttons. On the right put the session controls including a settings gear icon, a share icon, a fullscreen icon, and a user avatar if authentication is implemented.

The flight identifier text should be interactive. Clicking it opens a flight selector modal where you can load a different flight from the sample library or upload your own data file.

---

## 6.2 Left PFD Panel Implementation

Rebuild the entire PFD as a single Canvas element that draws all instruments. The canvas should be exactly 380 pixels wide to match a real aircraft display aspect ratio.

Draw the instruments in this order from back to front. First draw the ADI background (sky and ground split by horizon). Second draw the pitch ladder lines. Third draw the bank angle arc and tick marks. Fourth draw the fixed aircraft symbol in the center. Fifth draw the flight director bars if active. Sixth draw the slip indicator. Seventh draw the speed tape. Eighth draw the altitude tape. Ninth draw the heading arc. Tenth draw the vertical speed indicator.

Each draw operation must check the current flight data values and update accordingly. The canvas should be completely redrawn every animation frame during playback. Do not try to do partial updates as this adds complexity without meaningful performance benefit given Canvas 2D performance characteristics.

Below the main ADI and tape displays, add a section for engine instruments. Draw the N1 gauges as arc gauges with the needle pointing to the correct value. The arc background shows the color bands. The needle is a thin line from the center of the arc to the perimeter. Display the digital value in the center of each gauge.

Below the engine gauges, add the status annunciator panel. Show GEAR with a gear icon that shows the gear in the down position (triangle pointing down with lines representing struts) or up position. Show FLAP with a wing icon that shows the flap angle. Show RADIO ALT with the current radar altitude in large numbers that turn amber below 1000 feet and red below 500 feet.

---

## 6.3 Central 3D Viewport Implementation

The 3D viewport is the application's heart. It must be implemented with the following priorities in order: correctness of position and orientation, visual quality of terrain, visual quality of aircraft, visual quality of sky, performance.

Set up the Three.js renderer with these specific settings. Enable antialiasing. Set the pixel ratio to match the device pixel ratio but cap it at 2 for performance. Enable physically correct lighting. Set the tone mapping to ACES Filmic for cinematic look. Set the shadow map to PCF soft shadows.

Set up the scene with a proper coordinate system. Convert from geographic coordinates (latitude, longitude, altitude) to a local East-North-Up coordinate system centered on the airport. For flights longer than 500 miles, account for earth curvature using a proper geodetic conversion.

Load the aircraft model with an async loading queue. Show a loading indicator while the model loads. Once loaded, position and orient the model to exactly match the current flight data. The model's local Y axis points up, X axis points right, and negative Z axis points forward (into the screen). Apply the aircraft's pitch, roll, and heading as rotation values in the correct order: yaw (heading) first around Y axis, pitch around X axis, roll around Z axis.

For each control surface, find the corresponding mesh in the loaded model by name. Apply rotation to that mesh based on the current flight data value. The rotation axis and range of motion must match real aircraft aerodynamic limits.

---

## 6.4 Camera System Implementation

Each camera mode must feel distinctly different and serve a specific purpose.

Chase camera follows behind the aircraft at a configurable distance and height offset. The camera position is not attached rigidly to the aircraft but lags behind using spherical linear interpolation. This creates the natural camera shake seen in chase plane footage. The camera always looks toward the aircraft position. The distance and height should be configurable with sliders in the camera control panel.

Cockpit camera places the viewpoint inside the cockpit at the approximate eye position of the captain. The camera pitches and rolls with the aircraft exactly. The heading changes with the aircraft. This is the most immersive mode and should include a basic cockpit frame visible in the peripheral vision to give a sense of enclosure.

Cinematic camera is the most complex. It should automatically select and smoothly transition between a series of pre-calculated interesting viewpoints. These include an ahead view from below and in front of the aircraft looking back at it, a side view showing the profile of the aircraft against sky and terrain, a wing tip view looking along the wing toward the fuselage, and a high angle view looking down at the aircraft against the terrain below. The camera transitions should be smooth and take 3 to 5 seconds each. The selection of which viewpoint to show should be based on what is dramatically interesting at that moment. During takeoff show the ahead view. During banking turns show the wing tip view. During climb show the profile view.

Tower camera places the camera at the airport control tower height at the airport reference point. The camera tracks the aircraft smoothly. As the aircraft moves away and the angular size decreases, the field of view narrows to simulate a zoom lens effect. When the aircraft is within 5 miles, the field of view is 60 degrees. When the aircraft is 20 miles away, the field of view narrows to 15 degrees.

Orbit camera is user-controlled free orbit around the aircraft's current position. Implement this with the OrbitControls from Three.js Drei. Set the target to update every frame to follow the aircraft while keeping the offset angle that the user has set. Allow the user to pan to look around the aircraft's environment. Implement momentum so that when you release the mouse, the camera continues to slowly rotate and then decelerates.

---

## 6.5 Charts Panel Implementation

Build the charts using uPlot for performance. uPlot can render tens of thousands of data points in under 16 milliseconds which is essential for smooth chart interaction with full resolution flight data.

Create a chart manager that maintains state for all visible charts and handles their synchronization. When the user hovers over any chart, the manager receives the time value at the cursor position and broadcasts it to all other charts simultaneously. All charts then draw their crosshair at that exact time position.

For chart zoom, implement a brush interaction where the user clicks and drags on any chart to select a time range. All charts zoom to that range simultaneously. Show the zoom level ratio in the toolbar. Add a reset zoom button.

For the altitude profile chart specifically, implement terrain profile rendering under the altitude line. After loading terrain data for the flight area, sample the terrain elevation at each data point's lat/lon position. Draw this as a filled brown area from zero to terrain elevation. Draw the aircraft altitude as a blue line above it. The gap between the terrain profile and the altitude line represents terrain clearance. Color this gap green when clearance is more than 2000 feet, amber between 500 and 2000 feet, and red below 500 feet.

---

## 6.6 ATC Transcript Panel Implementation

Build the transcript as a virtualized list for performance with long transcripts. Use a virtualization approach where only the messages currently visible on screen are rendered as DOM elements. This means a transcript with 10,000 messages performs identically to one with 33 messages.

During playback, calculate which message is current at the current playback time. Automatically scroll the list so the current message is visible. Apply a distinct highlight style to the current message: slightly brighter background, colored left border matching the speaker color, and a subtle glow effect.

Add a search bar at the top of the panel. As the user types, filter the list to show only messages matching the search term. Highlight the matching text within each message. Show a count of results found.

Add speaker filter buttons below the search bar. One button per speaker type (ATC, CAPT, FO, FA, OTHER). Buttons are toggles. Inactive speaker types are hidden from the list.

When a message is clicked, the playback timeline jumps to the timestamp of that message. Add a subtle click animation to confirm the interaction.

---

# PART 7: VISUAL DESIGN SYSTEM

---

## 7.1 Typography Instructions

Use only two typefaces in the entire application. For all instrument data displays (PFD values, chart axis labels, data readouts) use a monospace font because monospace ensures that numbers of the same width do not cause layout shifts as values change. JetBrains Mono or Source Code Pro are excellent choices, both freely available.

For all UI text (panel titles, button labels, transcript text) use a humanist sans-serif. Inter is the standard choice for data-heavy applications because it was specifically designed for screen readability at small sizes. It is available for free from Google Fonts.

Never use a decorative or display typeface anywhere in this application. Aviation tools must project seriousness and precision.

Establish a type scale with these specific sizes. The smallest readable text for dense data labels is 11 pixels. Standard body text and button labels are 13 pixels. Subheadings and panel titles are 15 pixels. Section headings are 17 pixels. The callsign and flight identifier in the top bar are 19 pixels. Large instrument readouts like the digital airspeed or altitude are 28 to 36 pixels in the monospace font.

---

## 7.2 Spacing and Density Instructions

Aviation software is information-dense by nature. Pilots need to read multiple parameters simultaneously without their eyes moving far. Respect this by designing for density rather than spaciousness.

Establish an 8-pixel grid as your base unit. All spacing, padding, margin, and sizing values should be multiples of 4 pixels (4, 8, 12, 16, 24, 32, 48, 64). Never use odd numbers or numbers not divisible by 4 for spacing values.

Within instrument panels, use 8 pixels of padding inside the panel border. Between adjacent data values, use 4 pixels of space. Between different instrument groups within a panel, use 16 pixels. Panel borders themselves are 1 pixel, solid, in a mid-dark gray.

Never add spacing for aesthetics alone. Every millimeter of screen real estate in an aviation application should show data. The design goal is maximum information density while maintaining readability, not generous whitespace.

---

## 7.3 Animation Instructions

All animations in this application must be purposeful and convey information. Never animate for decoration.

The aircraft model movement must be smooth even when the underlying data is at 1Hz sample rate. Implement interpolation at the rendering level so the aircraft appears to move continuously at 60fps even though data only updates once per second.

Panel transitions (showing or hiding panels) should be 150 milliseconds with an ease-out curve. This is fast enough to not feel slow but slow enough that the user can track where content went.

The playback cursor on the timeline should move with pixel-perfect precision at all playback speeds. Even at 16x speed the cursor should appear smooth because it is calculated from elapsed time rather than stepped frame by frame.

ATC message highlights should appear instantly when the current time passes the message timestamp. Do not animate the highlight appearance. In aviation data replay, precision timing is more important than smooth transitions.

Chart crosshairs must appear and move at 60fps. Any lag in the crosshair makes chart interaction feel unresponsive. Implement crosshair drawing at the canvas level rather than as DOM elements.

---

# PART 8: DATA LAYER INSTRUCTIONS

---

## 8.1 Flight Data Format Specification

Define a canonical JSON format that this application natively uses. All other formats (CSV, KML, GPX, X-Plane FDR) are converted to this format on import.

The top-level object contains: flight object with metadata, samples array with flight parameter data, events array with significant occurrences, and transcript array with ATC and CVR messages.

The flight metadata object contains: id as a unique string, callsign as the official radio callsign, origin and destination as ICAO codes, departure time as ISO 8601 UTC string, aircraft type as ICAO type code (B737, A320, etc), registration as the aircraft tail number, airline as the operator name, and source as where the data came from.

Each sample in the samples array contains all the flight parameters at one moment in time. The timestamp is a floating point number of seconds from the departure time. All parameters are in aviation standard units: altitude in feet, speed in knots, angles in degrees, vertical speed in feet per minute, engine values in percent.

Each event in the events array contains: timestamp, type as a string from a defined enum, description as human readable text, severity as info, caution, or warning, and optionally a value with units relevant to the event type.

Each message in the transcript array contains: timestamp, speaker as a string identifying who spoke, text as what was said, and optionally frequency as the radio frequency used and audio file reference if audio is available.

---

## 8.2 Data Import Instructions

Implement a file upload system that accepts multiple formats and converts them automatically.

For CSV files, detect the column headers and map them to the canonical format. Handle variations in column naming (IAS vs airspeed vs indicated_airspeed vs kias). Handle different timestamp formats (seconds, HH:MM:SS, Unix timestamp, ISO 8601).

For KML files, parse the track coordinates to get position data. KML files from Google Earth often have altitude included. Derive heading from the bearing between consecutive points. Note that KML files typically do not include detailed flight parameters beyond position so most instrument data will not be available.

For GPX files, similar processing to KML. GPX is common export from GPS tracking devices.

After import, run a validation pass that checks for: missing required parameters, physically impossible values (airspeed above 700 knots for subsonic aircraft, altitude below airport elevation during ground phases), gaps in the data longer than 10 seconds that suggest missing samples, and inconsistencies between parameters (gear showing up while airspeed is below ground roll speed).

Show the user a data quality report after import that summarizes what was found, what was corrected, and what assumptions were made.

---

# PART 9: PERFORMANCE INSTRUCTIONS

---

## 9.1 Loading Performance

The application must feel responsive from the first second of loading. Implement a progressive loading strategy.

When the page first loads, show the application shell immediately with all panels visible but showing skeleton loading states. The skeleton states are gray boxes where content will appear, with a subtle shimmer animation.

Load the flight data first as it is the smallest file and enables the timeline and charts to be populated within the first second. The charts can render with just the flight data, no 3D assets required.

Load the terrain tiles for the starting airport in the background. Show a flat colored plane as a placeholder while terrain loads. When the terrain arrives, fade it in over 500 milliseconds.

Load the aircraft model in the background. Show a simple geometric placeholder (a white cone) while the model loads. When the model arrives, fade it in over 300 milliseconds.

Implement service worker caching so that on subsequent visits, all assets are served from the local cache and the application loads in under one second.

---

## 9.2 Runtime Performance

During playback at any speed, the application must maintain 60 frames per second on a mid-range laptop with integrated graphics.

The most expensive operation is terrain tile management. Implement a tile culling system that only renders tiles within the camera frustum. Tiles behind the camera are unloaded from GPU memory. Tiles at the edge of the visible area are kept in CPU memory but not uploaded to GPU until the camera moves toward them.

The second most expensive operation is the aircraft model with animations. Limit the animation system to 30Hz instead of 60Hz. Interpolate the animation values between frames so movement appears smooth. This halves the cost of animation updates.

The PFD canvas rendering is expensive because it redraws everything every frame. Profile which instruments change most frequently and implement dirty checking for those that change rarely. The compass and heading tape change every frame. The altitude tape changes every frame. The flap position indicator may not change for the entire flight. Only redraw the elements that have changed values.

---

# PART 10: DEPLOYMENT INSTRUCTIONS

---

## 10.1 Build Configuration

Configure Vite to produce an optimized production build. Enable code splitting so that the Three.js bundle, the chart library bundle, and the application code are separate files that can be loaded in parallel. Configure tree shaking to eliminate unused code from all libraries.

Set up environment variables for API keys (Mapbox, Cesium Ion). Never commit API keys to version control. Use the environment variable system of the deployment platform.

Configure asset compression using Brotli compression which achieves 20 to 30 percent better compression than gzip for JavaScript files. Most modern CDNs support Brotli.

---

## 10.2 Deployment to Vercel

Vercel is the recommended deployment platform because it provides automatic HTTPS, global CDN, and generous free tier.

Create a vercel.json configuration file that specifies the build command, output directory, and environment variable names. Set cache control headers for static assets to one year (the Vite build system adds content hashes to filenames so this is safe). Set cache control for the HTML entry point to no-cache so new deployments are immediately visible.

Configure Vercel edge functions if you need to proxy terrain tile requests to avoid CORS issues with terrain data providers. Edge functions run at the CDN edge closest to the user which minimizes latency.

---

## 10.3 Documentation Requirements

Write a README that serves as both a quick start guide for developers and a feature explanation for users.

The README must include: a screenshot or GIF of the application running (create this after deployment), a one paragraph description of what the application does and who it is for, a five minute quick start guide for developers to get the application running locally, a complete list of all features organized by panel, a data format specification with a minimal example JSON file, an explanation of how to load a custom flight data file, a list of all keyboard shortcuts, information about what API keys are needed and how to get them for free, a troubleshooting section for the five most common setup problems, and attribution for all third party assets including model sources, terrain data providers, and open source libraries used.

---

# FINAL PRIORITY LIST

```
IMMEDIATE (Do First):
══════════════════════════════════════════════════════════

Priority 1 → Redesign the layout system with resizable panels
Priority 2 → Implement proper terrain with elevation and satellite imagery
Priority 3 → Implement proper PFD with all instruments accurate
Priority 4 → Add event markers to timeline
Priority 5 → Add altitude chart as primary chart

HIGH (Do Second):
══════════════════════════════════════════════════════════

Priority 6  → Replace aircraft model with animated 3D GLB
Priority 7  → Implement sky system with time-of-day
Priority 8  → Add airport scenery (runways, taxiways)
Priority 9  → Implement synchronized chart crosshairs
Priority 10 → Add ATC audio playback capability

MEDIUM (Do Third):
══════════════════════════════════════════════════════════

Priority 11 → Implement all camera modes properly
Priority 12 → Add search to ATC transcript
Priority 13 → Add data import for CSV and KML formats
Priority 14 → Implement chart zoom with brush selection
Priority 15 → Add minimap overlay on 3D view

POLISH (Do Last):
══════════════════════════════════════════════════════════

Priority 16 → Implement VR mode
Priority 17 → Add flight comparison mode
Priority 18 → Add guided tour mode for public audience
Priority 19 → Add PDF report export
Priority 20 → Add share link generation
```

---

> **This document contains everything needed to take the FlightReplay 3D application from its current basic state to a production-quality aviation data visualization tool. Follow each section in order. Do not skip sections. Every criticism listed has a corresponding solution in the saran section. Every solution has implementation instructions in Part 6. Begin with Part 4 research, then Part 5 architecture, then Part 6 implementation in priority order.**