# Replacing placeholder content

## The "See it in action" video
- Files: `Frontend/public/videos/hero-reel.webm`, `hero-reel.mp4`, `hero-poster.jpg`.
- It is a **motion-graphics reel made from your concept renders**, not filmed footage. The station name, price and PIN in it are examples, and the video says "Illustrative reel".
- To use real footage: export 16:9, no sound, under about 3 MB, as WebM and MP4 with the same file names, plus a poster frame. The chapter buttons assume four scenes of 4 seconds each (`REEL_SCENES` in `Home.jsx`); change them if your video differs.
- To regenerate this reel with different words or images: `tools/render_reel.py` (needs `pillow numpy imageio-ffmpeg`).
- It plays only while on screen, with no sound, can be paused, and shows a still image for people who prefer reduced motion.

## Partner logos
- The six companies (Voltarex, Kalindi Bank, Orrin Fleet, Sunvale Malls, Hexlane Grid, Paylume) and their marks are **invented**. A visible note says so.
- When you have real partners: edit `PARTNERS` in `Frontend/src/config/siteConfig.js`, draw their logos in `PartnerLogos.jsx` (or use image files they supply), then set `PARTNERS_ARE_PLACEHOLDER = false`.
- Never use a real company's logo without their written permission. Showing partners you do not have is misleading to customers and may breach advertising rules.
