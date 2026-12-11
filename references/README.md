# Reference reels

Reels we study for style and pacing. They are kept for reference only; nothing in the app reads them.

| File | What it shows |
|---|---|
| `manali-maggi-upi.mp4` | Story-led explainer: animated hand-drawn story shots, then UI and diagram scenes (studied below) |
| `fewshot-delivery.mp4` | Delivery-app explainer used as a pacing reference |

## Study: the Manali "₹180 Maggi" reel

Source: `manali-maggi-upi.mp4` in this folder (720×1280, 30 fps, 104 s).

## What it actually is

- **Animated story clips, not stills.** In the first 3 seconds the friends chew, laugh, close their eyes, steam drifts, and one lifts a phone. This is AI image-to-video: a drawn keyframe animated into a 3–5 s clip.
- **Several camera shots of the same scene:** wide shot of the stall (0–4 s), medium shot as the phone comes out (10–12 s), close-up of a hand holding the phone with the QR screen (14 s). Same characters in every shot.
- **Cuts on the spoken words**, with UI overlays on top of the clips: the title, a "Paying Maggi Uncle ₹180" card, "Shock laga?", a scan ring on the QR code.
- **The explanation scenes are flat UI/diagram scenes** (dark canvas, phone mockups, bank cards). These are what our scene kit already does.

## Art style

Hand-drawn graphic-novel look: warm dark-brown ink outlines with a slight wobble, textured colouring, muted earthy colours (olive, mustard, rust, denim), detailed real-world props (steel pots, wooden stall, QR stand), individual imperfect faces (glasses, beards, curly hair). Not glossy, not vector, not 3D.

Our first story images used a clean glossy cartoon style, which reads as "AI generated"; the story image prompts now ask for this hand-drawn look.

## Pipeline to match it

1. Character sheet per person (Flux 2 Klein).
2. 3–4 keyframes per story beat, wide, medium and close-up, each made from the character sheet (Klein).
3. Animate each keyframe into a 4–5 s silent clip with an image-to-video model, with a small action ("they laugh and eat", "he lifts his phone").
4. Remotion plays the clips as the story background, cuts between them on the spoken words, and keeps our overlays on top. Without a video budget, fall back to the still keyframe with a slow zoom.
