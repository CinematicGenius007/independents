#!/bin/sh
# Builds the two short films. Run with no arguments for help.
set -e
cd "$(dirname "$0")"
A=../apps
BLENDER=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
[ -x "$BLENDER" ] || BLENDER=$(command -v blender || true)
CHESS="game gallery app end"
CHECKERS="hop weave line app2 end2"

blend() { PYTHONPATH="$PWD:$PWD/pylib" "$BLENDER" -b --python-use-system-env --python-exit-code 1 -P "$1.py" -- $2 $3 >"fr/$1.log" 2>&1 || { tail -20 "fr/$1.log"; exit 1; }; }
scenes() { case $1 in chess) echo $CHESS ;; checkers) echo $CHECKERS ;; *) echo "Name a film: chess or checkers" >&2; exit 1 ;; esac; }
mkdir -p fr st2 tex fonts

case $1 in
setup) # tools, fonts and textures; both apps need `pnpm install` first
  npm install --silent --no-package-lock
  [ -d py ] || uv venv -q py
  uv pip install -q --python py/bin/python fonttools brotli numpy scipy
  [ -d pylib ] || { mkdir pylib; cp -R py/lib/python*/site-packages/fontTools pylib/; }
  py/bin/python font.py $A/chess/node_modules/@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2 \
    $A/checkers/node_modules/@fontsource/corben/files/corben-latin-700-normal.woff2 \
    $A/checkers/node_modules/@fontsource-variable/rethink-sans/files/rethink-sans-latin-wght-normal.woff2
  npx esbuild assets.ts --bundle --outfile=assets.js --log-level=warning --alias:@chess=$A/chess/src --alias:@checkers=$A/checkers/src --alias:chess.js=$A/chess/node_modules/chess.js
  node assets.mjs ;;
shots) # records the live apps for the screen scenes
  node rec.mjs; node seq.mjs puz .1 3.4; node seq.mjs shot .1 4.6 ;;
look) # look SCENE 0.5,1.2   half-size stills in st2/
  blend "$2" still "$3"; ls st2/"$2"_* ;;
render) # render FILM   one scene at a time, so only one Blender is in memory
  export RT=${RT:-0} SMP=${SMP:-16}
  for s in $(scenes "$2"); do echo "$s"; blend $s; done ;;
finish) # finish FILM   titles, sound and the final mp4
  scenes "$2" >/dev/null
  node comp.mjs $2; py/bin/python sound.py $2
  ffmpeg -v error -y -i $2.v.mp4 -i $2.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-15:TP=-1.5 -ar 48000 -c:a aac -b:a 192k -shortest -movflags +faststart $2.mp4
  rm $2.v.mp4 $2.wav; ls -la $2.mp4 ;;
clean) # deletes frames and recordings, keeps the final films
  rm -rf fr st2 rec seq ;;
*) echo "sh make.sh setup | shots | look SCENE TIMES | render FILM | finish FILM | clean"; echo "chess: $CHESS"; echo "checkers: $CHECKERS" ;;
esac
