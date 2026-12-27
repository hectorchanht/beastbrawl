#!/bin/sh
# Rebuild the app icons from logo.png: tools/make-icons.sh (needs ffmpeg). Then: node tests/icon-crop.test.mjs
# The claws fill x 188-916, y 83-953 of the 1024px logo, on pure black. Each icon is a black square with the
# centre of that box (552,518) in its middle, so a launcher's circle crop never cuts a claw tip.
set -eu
cd "$(dirname "$0")/.."
icon() { # file, size, canvas in logo pixels (871 / canvas = share of the icon the claws fill)
  ffmpeg -v error -y -i logo.png -vf "pad=$3:$3:$3/2-552:$3/2-518:black,scale=$2:$2:flags=lanczos,format=rgb24" \
    -frames:v 1 -map_metadata -1 -compression_level 100 -pred mixed "$1"
}
icon icon-512.png 512 1320          # 66%
icon icon-192.png 192 1320
icon apple-touch-icon.png 180 1320
icon icon-512-maskable.png 512 1452 # 60%: inside the W3C maskable safe zone
