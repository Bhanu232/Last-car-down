# Last Car Down: source code

An original third-person story game for the browser. The story, characters, 3D models, textures, interface and music were all made for this game. 

## Run it

1. Install [Python 3](https://www.python.org/downloads/). Nothing else is needed to play or to edit the game.
2. In this folder, run `python serve.py`. The game opens at `http://127.0.0.1:8000`.
3. Edit any file in `site/`, save it, and reload the page.

Double-clicking `site/index.html` won't work: browsers don't let a page opened that way load its own scripts and data. You also need to be online, because the 3D library and the fonts load from the web.

## What is where

| File | What it holds |
|---|---|
| `site/index.html` | The page, all styles, the title screen, and the HTML for dialogue, choices, the dial and the ticket |
| `site/js/story.js` | Every scene, line, choice, clue and ending. Start here to change the story |
| `site/js/main.js` | Loading, the game loop, input, walking, collisions, camera, lamps, conversations, the listening mechanic, saving |
| `site/js/ui.js` | Subtitles, choice tickets, signs, the tuning dial, settings and the end ticket |
| `site/js/audio.js` | The music and every sound effect, all generated in code |
| `site/js/figure.js` | Characters: skeleton, poses, gestures, facial expressions, costume details, the memory figures |
| `site/js/world.js` | The station, sky, mountains, valley lights, snow, windows and time of night |
| `site/js/post.js` | Glow, focus blur, colour grading, letterbox bars |
| `site/js/glsl.js` | Shader code shared by the files above |
| `site/data/`, `site/tex/` | Built models, textures and baked lighting. Don't edit these by hand; the scripts in `tools/` make them |
| `tools/` | Python scripts that build the models, textures, posters and lighting |
| `tests/` | Optional automatic checks |

## Tests (optional)

```
npm install
pip install numpy pillow playwright
playwright install chromium
python tests/branches.py 300
python tests/checks.py
```

`branches.py` plays the whole script many times with random choices and reports errors or dead ends, so run it after editing the story. `checks.py` looks for places where the player can walk off the map or the camera can enter a wall, and checks the music's tuning.


- [three.js](https://threejs.org) 0.186.1, MIT licence, loaded from jsDelivr
- The fonts Federo and Alegreya Sans, SIL Open Font Licence, loaded from Google Fonts
