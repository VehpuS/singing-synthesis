// Entry point of the Sinsy WebAssembly module. Sinsy-NG's command-line tool (bin/sinsy.cpp) is compiled unchanged
// with -Dmain=sinsy_cli_main and called as a library function, one song per fresh module instance (see
// openspec/changes/sinsy-wasm-engine/design.md, Decisions 2 and 4).
#include <emscripten.h>

int sinsy_cli_main(int argc, char** argv);

// Sings a Sinsy "uscore" text file (note/rest/voice lines, 960 ticks per beat at `tempo`) into a 16-bit mono WAV.
// Returns the CLI's exit code (0 on success).
extern "C" EMSCRIPTEN_KEEPALIVE int sinsy_sing_uscore(char* uscorePath, char* wavPath, char* tempo) {
    char a0[] = "sinsyNG", t[] = "-t", s[] = "-s", o[] = "-o";
    char* argv[] = {a0, t, tempo, s, uscorePath, o, wavPath};
    return sinsy_cli_main(7, argv);
}
