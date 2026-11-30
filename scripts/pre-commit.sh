#!/bin/sh
set -eu

cd "$(dirname "$0")/.."

npx biome migrate --write
npx biome format --write src
npx biome check --write src
zizmor --pedantic .
