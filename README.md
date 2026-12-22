# Dorje

Singing bowls, waterfalls, rain and thunder, synthesised live in the browser. There are no recordings. Open the site on your phone, add it to your Home Screen, and it works offline.

- Seven bowls you can tap or rub, with tuning, wobble, mallet, ring and water level.
- Two waterfalls, each with height, flow, weight and eight landings: deep pool, stone slab, broken rocks, down a wall, hard floor, mud, moss, wood deck.
- Thunder built from a crooked lightning channel several kilometres long, with every shock arriving when sound would.
- Rain on seven surfaces, wind and prayer flags, stream, cave drips, crickets, fire, a gong, tingsha bells and a deep hum.
- Twelve moods (focus, study, read, relax, meditate, breathe, yoga, sleep, nap, wake up, let it out, drown it out), each a timed session with its own arc and ending.
- 28 scenes. Five are stories that change over 16 to 30 minutes, with a bar to jump to any part.
- MP3 or WAV export, including whole sessions and stories, with an optional loop.

`index.html` is built from `src/`. Scenes and moods live in `src/places.js`. Edit there, then run `python3 src/build.py`.

MP3 encoding: [lamejs](https://www.npmjs.com/package/@breezystack/lamejs) (LGPL), unmodified in `src/lame.js`. Typeface: Anek Latin by Ek Type (SIL Open Font License).
