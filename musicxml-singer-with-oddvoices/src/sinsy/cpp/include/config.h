/* config.h for building the eSpeak NG fork in synthesize_with_sinsy/ with Emscripten.
 * Written by hand from the native `./configure --without-pcaudiolib --without-sonic --without-mbrola --without-async`
 * output: no audio output, no sonic, no MBROLA, no async thread. */
#define HAVE_ENDIAN_H 1
#define HAVE_FCNTL_H 1
#define HAVE_GETOPT_H 1
#define HAVE_GETOPT_LONG 1
#define HAVE_GETTIMEOFDAY 1
#define HAVE_INTTYPES_H 1
#define HAVE_LOCALE_H 1
#define HAVE_MALLOC 1
#define HAVE_MEMCHR 1
#define HAVE_MEMMOVE 1
#define HAVE_MEMSET 1
#define HAVE_MKDIR 1
#define HAVE_MKSTEMP 1
#define HAVE_REALLOC 1
#define HAVE_SETLOCALE 1
#define HAVE_STDBOOL_H 1
#define HAVE_STDDEF_H 1
#define HAVE_STDINT_H 1
#define HAVE_STDIO_H 1
#define HAVE_STDLIB_H 1
#define HAVE_STRCHR 1
#define HAVE_STRCOLL 1
#define HAVE_STRDUP 1
#define HAVE_STRERROR 1
#define HAVE_STRINGS_H 1
#define HAVE_STRING_H 1
#define HAVE_STRRCHR 1
#define HAVE_STRSTR 1
#define HAVE_SYS_STAT_H 1
#define HAVE_SYS_TIME_H 1
#define HAVE_SYS_TYPES_H 1
#define HAVE_UNISTD_H 1
#define HAVE_WCHAR_H 1
#define HAVE_WCTYPE_H 1
#define PACKAGE "espeak-ng"
#define PACKAGE_BUGREPORT "https://github.com/espeak-ng/espeak-ng/issues"
#define PACKAGE_NAME "eSpeak NG"
#define PACKAGE_STRING "eSpeak NG 1.49.3-dev"
#define PACKAGE_TARNAME "espeak-ng"
#define PACKAGE_URL "https://github.com/espeak-ng/espeak-ng"
#define PACKAGE_VERSION "1.49.3-dev"
#define STDC_HEADERS 1
#define VERSION "1.49.3-dev"
