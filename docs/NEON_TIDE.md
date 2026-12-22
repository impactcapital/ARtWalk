# Neon Tide: Miami 2084

A choose-your-adventure ride through a flooded future Miami, at `/neon`. It runs in the browser: no app install, no backend, no API keys.

- **Phones and computers:** full-screen 3D. Drag, or move the phone, to look around.
- **VR headsets with a WebXR browser (e.g. Quest):** "Enter VR" puts you on the water. Point and pull the trigger to choose.
- **AR (Android Chrome with ARCore, Quest passthrough):** "View in AR" sets the city on a table, about two meters wide.
- **iPhone:** Safari does not offer WebXR, so iPhones get the 3D view and no AR button.

| File (`apps/walker/src/lib/neon`) | What it holds |
|---|---|
| `story.ts` | All text, choices, endings and real-world stops. Edit this to change the story. |
| `scenery.ts` | Sky, water, city, palms and landmarks, all generated in code |
| `world.ts` | Rendering, look controls, quality scaling, VR and AR |
| `audio.ts` | The soundtrack, synthesized live |

`tests/neon-story.test.mjs` walks every path (214) and fails on dead ends or unreachable pages.

Before public launch: have a local historian check the place facts in `story.ts`, test on real phones and a real headset, and translate to Spanish and Kreyòl. The name and art are original. Do not market it as "Miami Vice", which is a trademark.
