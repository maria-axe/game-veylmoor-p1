# Technical

## Tools
- TypeScript, Vite, Three.js (WebGL 2) and Rapier (collision).
- Menus and subtitles in HTML and plain CSS over the canvas (one file per part of the interface).
- Later: Capacitor (Android and iOS) and Electron (PC). iOS needs a Mac.

## Code organisation
See `04-architecture.md`.

## Third person
- Over-the-shoulder camera that moves closer when there is a wall behind (essential in small rooms).
- Carol needs a 3D model with idle, walk, sit, stand up, drink and scream animations.

## Controls
- PC: WASD, mouse and the E key.
- Phone: two sticks as on a game pad (left walks and drives, right looks), drag anywhere else to look, and round buttons for interact and jump over the right stick.

## Targets
- 60 FPS on PC and at least 30 FPS on an Android phone (model to be noted).
- First load under 50 MB.
