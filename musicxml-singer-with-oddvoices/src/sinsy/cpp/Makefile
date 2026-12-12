# Builds the Sinsy WebAssembly module (Sinsy-NG and its modified eSpeak NG, from synthesize_with_sinsy/) into ../js/:
#   sinsy_wasm.mjs   - ES module loader (imported by the web worker)
#   sinsy_wasm.wasm  - compiled code
#   sinsy_wasm.data  - preloaded English eSpeak NG data (../espeak-ng-data, committed)
# Needs only emcc/em++. See openspec/changes/sinsy-wasm-engine/design.md (Decisions 2 to 4).

CC=emcc
CXX=em++
OPT ?= -O2

# Target JS environment. The Node smoke test builds a CommonJS loader instead:
#   make ENVIRONMENT=node EXPORT_ES6=0 OUT_NAME=sinsy_wasm.cjs OUT_DIR=...
ENVIRONMENT ?= web,worker
EXPORT_ES6 ?= 1
OUT_DIR ?= ../js
OUT_NAME ?= sinsy_wasm.mjs
BUILD_DIR ?= build

SRC=../../../../synthesize_with_sinsy/synthesisSoftware
ESPEAK=$(SRC)/libespeak-NG
SINSY=$(SRC)/Sinsy-NG-0.0.1
DATA_DIR=../espeak-ng-data

# `-include wchar.h`: newer Emscripten (musl) declares iswalnum() and friends in <wchar.h>. eSpeak's compat <wctype.h>
# renames them to ucd_* with macros, so a <wchar.h> included after it redeclares ucd_isalnum() with the wrong types.
# Including <wchar.h> first (eSpeak's compat one, which pulls in the system one) keeps the macros away from it.
ESPEAK_CFLAGS=$(OPT) -include wchar.h -DHAVE_CONFIG_H -Iinclude -I$(ESPEAK)/src/libespeak-ng -I$(ESPEAK)/src/include \
	-I$(ESPEAK)/src/include/compat -I$(ESPEAK)/src/ucd-tools/src/include \
	-D_BSD_SOURCE -D_DEFAULT_SOURCE -D_POSIX_C_SOURCE=200112L -DLIBESPEAK_NG_EXPORT -DINCLUDE_KLATT \
	-DPATH_ESPEAK_DATA=\"/espeak-ng-data\" -Wno-everything
UCD_SOURCES=$(addprefix $(ESPEAK)/src/ucd-tools/src/,case.c categories.c ctype.c proplist.c scripts.c tostring.c)
ESPEAK_SOURCES=$(addprefix $(ESPEAK)/src/libespeak-ng/,carray.c compiledata.c compiledict.c compilembrola.c \
	dictionary.c encoding.c error.c espeak_api.c ieee80.c intonation.c klatt.c mnemonics.c numbers.c phoneme.c \
	phonemelist.c readclause.c setlengths.c spect.c speech.c ssml.c synth_mbrola.c synthdata.c synthesize.c \
	tn_fnds.c tr_languages.c translate.c voices.c wavegen.c)
# ecantorix.c is compiled from a patched copy: each note's sample buffer grows as needed instead of 1 GiB up front,
# and sinsy_ng_Init resets the singer's state.
PATCHED_ECANTORIX=$(BUILD_DIR)/ecantorix.c

SINSY_DIRS=util score japanese converter temporary xml shm_ringbuffer label hts_engine_API
SINSY_INCLUDES=-Ishims -I$(ESPEAK)/src/include -I$(SINSY)/include -I$(SINSY)/lib $(addprefix -I$(SINSY)/lib/,$(SINSY_DIRS))
SINSY_SOURCES=$(addprefix $(SINSY)/,$(shell grep -o 'lib/[^ ]*\.cpp' $(SINSY)/CMakeLists.txt))
SINSY_CXXFLAGS=$(OPT) -std=gnu++11 -Wno-everything

C_OBJECTS=$(patsubst %.c,$(BUILD_DIR)/espeak/%.o,$(notdir $(UCD_SOURCES) $(ESPEAK_SOURCES))) $(BUILD_DIR)/espeak/ecantorix.o
CXX_OBJECTS=$(patsubst %.cpp,$(BUILD_DIR)/sinsy/%.o,$(notdir $(SINSY_SOURCES))) $(BUILD_DIR)/sinsy/sinsy_cli.o \
	$(BUILD_DIR)/wasm_entry.o

vpath %.c $(ESPEAK)/src/ucd-tools/src $(ESPEAK)/src/libespeak-ng
vpath %.cpp $(sort $(dir $(SINSY_SOURCES)))

LDFLAGS=$(OPT) -s MODULARIZE=1 -s EXPORT_ES6=$(EXPORT_ES6) -s ENVIRONMENT='$(ENVIRONMENT)' -s ALLOW_MEMORY_GROWTH=1 \
	-s EXPORTED_FUNCTIONS='["_sinsy_sing_uscore"]' -s EXPORTED_RUNTIME_METHODS='["FS","ccall","HEAP8"]' \
	--preload-file $(DATA_DIR)@/espeak-ng-data

all: $(OUT_DIR)/$(OUT_NAME)

$(OUT_DIR)/$(OUT_NAME): $(C_OBJECTS) $(CXX_OBJECTS) $(addprefix $(DATA_DIR)/,phondata phonindex phontab intonations en_dict)
	mkdir -p $(OUT_DIR)
	$(CXX) $(C_OBJECTS) $(CXX_OBJECTS) -o $@ $(LDFLAGS)

$(PATCHED_ECANTORIX): $(ESPEAK)/src/libespeak-ng/ecantorix.c ecantorix-wasm.patch
	mkdir -p $(BUILD_DIR)
	cp $< $@
	patch $@ ecantorix-wasm.patch

$(BUILD_DIR)/espeak/ecantorix.o: $(PATCHED_ECANTORIX)
	mkdir -p $(dir $@)
	$(CC) $(ESPEAK_CFLAGS) -c $< -o $@

$(BUILD_DIR)/espeak/%.o: %.c
	mkdir -p $(dir $@)
	$(CC) $(ESPEAK_CFLAGS) -c $< -o $@

$(BUILD_DIR)/sinsy/%.o: %.cpp
	mkdir -p $(dir $@)
	$(CXX) $(SINSY_CXXFLAGS) $(SINSY_INCLUDES) -c $< -o $@

# The CLI's main() becomes a library function; shims/ stands in for libsndfile and libsamplerate.
$(BUILD_DIR)/sinsy/sinsy_cli.o: $(SINSY)/bin/sinsy.cpp
	mkdir -p $(dir $@)
	$(CXX) $(SINSY_CXXFLAGS) -Dmain=sinsy_cli_main $(SINSY_INCLUDES) -c $< -o $@

$(BUILD_DIR)/wasm_entry.o: wasm_entry.cpp
	mkdir -p $(dir $@)
	$(CXX) $(OPT) -c $< -o $@

clean:
	rm -rf $(BUILD_DIR)

.PHONY: all clean
