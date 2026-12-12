# Landing-page demo reels

The landing page shows three demos (`dashboard/public/demos/<id>.mp4` + `<id>.jpg`): WhatsApp, FASTag and SIP.
Only the WhatsApp one has its source here; it was re-made on 12 Dec 2026 with story pictures drawn in ChatGPT.
FASTag and SIP are the earlier renders and have no source in this folder.

| id | title | look | genre |
|---|---|---|---|
| whatsapp | How WhatsApp delivers 1,000 messages after a week offline | dark | tech |

The folder holds the hand-written source, so no AI model writes anything:
- `script.json`: look, genre, channel, and the script (Devanagari for the voice, a word-for-word Roman `roman` twin for captions, and the post caption).
- `<id>.reel.json`: the scene-kit plan (shots, cues, overlays, image prompts), written by hand to the director guide in `src/modules/kit/guide.ts`.
- `images/`: the story pictures, reused on every re-render (a missing one is made with Cloudflare, `REEL_IMAGE_PROVIDER`).

## Re-render

Run from the repo root. The voice uses `TTS_PROVIDER` (Sarvam). A re-render starts with `--voice`, because `--cleanup` removed the demo session after the last render.

```
npx tsx demo/reels/make.ts --id whatsapp --voice     # session + voiceover; prints the numbered words used by the cues
npx tsx demo/reels/make.ts --id whatsapp --check     # validate the plan against the voiceover
npx tsx demo/reels/make.ts --id whatsapp --images    # make missing story images (or reuse images/*)
npx tsx demo/reels/make.ts --id whatsapp --stills    # inspection stills → output/demo/whatsapp/stills
npx tsx demo/reels/make.ts --id whatsapp --render    # master → output/demo/whatsapp/whatsapp.mp4, web copy + poster → dashboard/public/demos
npx tsx demo/reels/make.ts --cleanup            # delete the demo sessions and their media (keeps this folder and the web copies)
```

Options for `--render`: `--crf 27` (web quality; lower = bigger file) and `--poster 1.2` (seconds into the video for the poster frame).

If you edit a script, run `--voice` again: the word numbers change, so check the cues in `<id>.reel.json` with `--check`.
Demo sessions have no user, so they never appear in anyone's Library.
