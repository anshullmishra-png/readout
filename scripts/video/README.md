# Homepage journey video

Builds `public/media/readout-journey.mp4` (30 s, 1080p) and its poster.

1. Start Readout locally (`npm run dev`) with a free Gemini key in `.env.local`.
2. In this folder: `npm i --no-save puppeteer-core ffmpeg-static` (uses the installed Chrome).
3. `node capture.mjs shots` — runs one demo and saves the real screens.
4. `node music.mjs music.wav` — synthesises the music (no samples).
5. `node render.mjs frames` — renders `journey.html` at 30 fps.
6. Encode with ffmpeg:
   `ffmpeg -framerate 30 -i frames/f%05d.jpg -i music.wav -c:v libx264 -preset slow -crf 23 -pix_fmt yuv420p -c:a aac -b:a 128k -af loudnorm=I=-16:TP=-1.5 -movflags +faststart -shortest readout-journey.mp4`
