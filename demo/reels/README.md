# Landing-page demo reels

Four reels shown on the landing page (`dashboard/public/demos/<id>.mp4` + `<id>.jpg`), one per look:

| id | title | look | genre |
|---|---|---|---|
| whatsapp | How WhatsApp delivers 1,000 messages after a week offline | dark | tech |
| fastag | How FASTag deducts toll automatically | cartoon | tech |
| finance | ₹5,000 SIP for 20 years | light | finance |
| upi | How UPI sends money in 2 seconds | whiteboard | tech |

Each folder holds the hand-written source, so no AI model writes anything:
- `script.json`: look, genre, channel, and the script (Devanagari for the voice, a word-for-word Roman `roman` twin for captions, and the post caption).
- `<id>.reel.json`: the scene-kit plan (shots, cues, overlays, image prompts), written by hand to the director guide in `src/modules/kit/guide.ts`.
- `images/`: the story images once made, reused on every re-render, so Cloudflare is only called once per image.

## Re-render

Run from the repo root. The voice uses `TTS_PROVIDER` (Sarvam); images use Cloudflare (`REEL_IMAGE_PROVIDER`).

```
npx tsx demo/reels/make.ts --id upi --voice     # session + voiceover; prints the numbered words used by the cues
npx tsx demo/reels/make.ts --id upi --check     # validate the plan against the voiceover
npx tsx demo/reels/make.ts --id upi --images    # make missing story images (or reuse images/*)
npx tsx demo/reels/make.ts --id upi --stills    # inspection stills → output/demo/upi/stills
npx tsx demo/reels/make.ts --id upi --render    # master → output/demo/upi/upi.mp4, web copy + poster → dashboard/public/demos
npx tsx demo/reels/make.ts --cleanup            # delete the demo sessions and their media (keeps this folder and the web copies)
```

Options for `--render`: `--crf 27` (web quality; lower = bigger file) and `--poster 1.2` (seconds into the video for the poster frame).

If you edit a script, run `--voice` again: the word numbers change, so check the cues in `<id>.reel.json` with `--check`.
Demo sessions have no user, so they never appear in anyone's Library.
