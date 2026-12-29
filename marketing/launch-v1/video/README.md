# TestCraft v1.0 • launch film

75 seconds at 30 fps. The exports directory contains two self-contained H.264/AAC MP4s, a thumbnail and two full-length PCM stems. English captions are already burned into both films. The UTF-8 English SRT in subtitles is optional. Avoid displaying both caption tracks simultaneously.

## Editing
- source/brief.txt is the approved copy. source/voice.py generates per-scene Arabic speech with the ready-made ar-SA-HamedNeural voice via edge-tts. No voice enrollment. MP3 and word timing JSON pairs in audio are cached. Remove the relevant pair only if a new read is needed. Voice generation sends only the script text to the online speech service. Check word indices after script revisions.
- Original instrumental composed by OpenAI Sound for this film, retained as the audio/music-*.wav input. The mix adjusts its timing, adds procedural interface taps and sweeps, and ducks the bed from a smoothed narration envelope. The private continuation file is not needed to render.
- source/mix.py controls English cue boundaries, per-scene timing, loudness and music. source/movie.cjs draws the scenes and the two responsive compositions. Background, device frames, easing, progress, counters, highlights, transitions and type are editable. No live network or app access is needed for rendering with the included assets.
- Original logo and web fonts from the site. Public footage from the local Next.js production build, verified against the published aggregate. The student sequence uses a local React component harness with synthetic learner Noor, demo progress and ungraded demo prompts. It renders TestCraft's timeline, Defect Severity vs Priority lesson Markdown, lesson activities, AttemptForm, student dashboard, progress and achievements. Playwright captures actual component states including reorder and text input. Camera moves and pointer are composed over those captures, not a continuous recorded session. No student records or answer keys. Public source calls the 70 published items assessment tasks. Campaign copy uses questions.
- Optional refresh in this repository with a pre-existing Next build, installed root dependencies and Edge: node source/capture.cjs. Only the anonymous public homepage fetches published data. The private component harness blocks outgoing requests. Check assets/verified.json and all footage before reuse.

## Rebuild on Windows
From marketing/launch-v1/video with Node.js, Windows fonts (Tahoma), and Python 3.13 available, run the following in PowerShell. Dependencies install only in the video directory.

```powershell
npm ci --prefix .
py -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
# Optional online speech refresh only if inputs are missing
.venv/Scripts/python source/voice.py
.venv/Scripts/python source/mix.py
node source/movie.cjs landscape
node source/movie.cjs portrait
.venv/Scripts/python source/verify.py
```
FFmpeg is provided by imageio-ffmpeg. FFprobe is included by the Windows npm dependency. Use the preview argument after landscape or portrait to inspect a contact sheet without encoding. The verification pass decodes the exports, checks timing and streams, measures loudness and peak, and creates visual samples and a mono small-speaker simulation. Review the two QA sheets in assets.
