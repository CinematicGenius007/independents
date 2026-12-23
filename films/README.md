# Films

The sources of the two short films for [Masterstroke](../apps/chess) and [Hopstitch](../apps/checkers).
Every scene is a Python script that Blender runs without a window. Titles are HTML drawn in headless
Chrome, and the music is made in Python. No footage, samples or models are stored here.

You need Blender 5, Google Chrome, ffmpeg, Node and [uv](https://docs.astral.sh/uv/), plus
`pnpm install` in `apps/chess` and `apps/checkers`.

```bash
sh make.sh setup              # tools, fonts, textures
sh make.sh shots              # record the live apps
sh make.sh look game 1.5,8.7  # half-size stills, to check a scene quickly
sh make.sh render chess       # frames, one scene at a time
sh make.sh finish chess       # titles, sound, chess.mp4
sh make.sh clean              # delete the frames
```

| File | What it does |
| --- | --- |
| `lib.py` | Scene, materials, lights, camera paths, easing, and `go()`, which renders a scene from a `seek(t)` function |
| `pieces.py`, `buttons.py`, `screen.py` | Chess pieces, cloth buttons, a slab that shows an app |
| `game.py` `gallery.py` `app.py` `end.py` | Scenes of the chess film |
| `hop.py` `weave.py` `line.py` `app2.py` `end2.py` | Scenes of the checkers film |
| `comp.html`, `comp.mjs` | Titles and transitions over the frames |
| `sound.py` | Music and effects, timed from the scenes |

`RT=1 SMP=32` in front of `render` turns on ray tracing and more samples. It is much slower and hard to see
in motion.

This folder is **GPL-3.0** (see [LICENSE](LICENSE)), because it uses the drawing code of the two apps.
