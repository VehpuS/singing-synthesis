// Spike entry point: calls Sinsy-NG's unchanged CLI main (compiled with -Dmain=sinsy_cli_main) as a library function.
#include <emscripten.h>
int sinsy_cli_main(int argc, char** argv);
extern "C" EMSCRIPTEN_KEEPALIVE int sinsy_sing(char* xml, char* wav, char* tempo, char* voice) {
    char a0[] = "sinsyNG", t[] = "-t", m[] = "-m", o[] = "-o";
    char* argv[] = {a0, t, tempo, m, voice, o, wav, xml};
    return sinsy_cli_main(8, argv);
}
// Sings a Sinsy "uscore" text file (note/rest lines in ticks of 960 per beat at the given tempo).
extern "C" EMSCRIPTEN_KEEPALIVE int sinsy_sing_uscore(char* uscore, char* wav, char* tempo) {
    char a0[] = "sinsyNG", t[] = "-t", s[] = "-s", o[] = "-o";
    char* argv[] = {a0, t, tempo, s, uscore, o, wav};
    return sinsy_cli_main(7, argv);
}
