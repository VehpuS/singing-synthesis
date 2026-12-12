# Automatic Sinpy NG Singing Synthesis

Organizing a consistent Sinpy environment for mass converting vocals, along with code to support automatic arrangement.

 Based on https://github.com/mathigatti/RealTimeSingingSynthesizer.

## Setup

Tested on `docker pull python@sha256:c43926b6865b221fb6460da1e7e19de3143072fc6be8b64cb1e679f90c7fcaa3`.

Run setup.sh with the directory of the repo to compile everything

Test by running `python ./singing_synth.py`.

## Running in the browser

[WASM_FEASIBILITY.md](WASM_FEASIBILITY.md) looks at compiling this engine to WebAssembly as a second engine for the web app, with a reproducible spike in `wasm-spike/`.
