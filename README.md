# Ajay AI Animation Studio

The Render service serves this browser application with Python's static HTTP server. Run `python -m http.server 8000` at the repository root for local development.

The studio renders reusable articulated WebGL meshes and uses eSpeak NG 1.0.2 via a version-pinned jsDelivr URL for on-device Hindi speech. Dialogue is synthesized into an audio track locally. The mouth opening follows a short-window voice amplitude envelope. Camera cuts, blinking, walking, cat motion, music, effects and title cards are procedural. The included episode follows nine recovered storyboard beats. Its dialogue is reconstructed and its original models are placeholders for the unavailable reference clip.

Project JSON stores the edit, voice presets, continuity notes and any embedded scene photo. Local storage keeps saved projects on the current site and browser. Export JSON for backups or device transfers. Concept generation selects preset shots by scene keywords and uses supplied sentences as narration. PNG stills and SRT subtitles can be downloaded independently. Photo treatment offers a static overlay, pan-and-zoom, or green color key for a previously shot green-screen photo.

Video export uses MediaRecorder and chooses MP4 when the browser exposes compatible encoders. A WebM recording can be converted to H.264/AAC MP4 in the browser with the optional FFmpeg WebAssembly encoder. The same encoder trims, center-crops, rotates, resizes, desaturates and adjusts audio volume in existing video clips up to 120 MB. Long encodes require enough device memory and an open tab. An export runs in real time with the tab open. YouTube is 1920 × 1080, Instagram is 1080 × 1920 and Facebook is 1080 × 1080. Scenes store cuts, overlays, camera choices and dialogue cues. The engine offers basic cartoon movement and synthetic voices, with no cloud account sync, neural animation, arbitrary uploaded video timeline, or automatic subject segmentation.

`Animation_GPU_Test.ipynb` is the pre-existing standalone experiment. The hosted studio uses browser rendering and does not depend on a Colab session.
