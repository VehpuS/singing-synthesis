# Builds the Sinsy WebAssembly module (Sinsy-NG's score reader and singer on eSpeak NG 1.52) into ../js/:
#   sinsy_wasm.mjs   - ES module loader (imported by the web worker)
#   sinsy_wasm.wasm  - compiled code
#   sinsy_wasm.data  - preloaded English eSpeak NG data (../espeak-ng-data, committed)
# Sources: eSpeak NG 1.52.0, vendored unchanged in ../espeak-ng; Sinsy-NG's singer (ecantorix, tn_fnds), ported onto
# eSpeak's own singing hooks, in singer/; Sinsy-NG's score reader, read in place from synthesize_with_sinsy/.
# Needs only emcc/em++. See openspec/changes/sinsy-languages/design.md (Decision 1).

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
ESPEAK=../espeak-ng
SINGER=singer
SINSY=$(SRC)/Sinsy-NG-0.0.1
DATA_DIR=../espeak-ng-data

ESPEAK_CFLAGS=$(OPT) -DHAVE_CONFIG_H -Iinclude -I$(SINGER) -I$(ESPEAK)/src/libespeak-ng -I$(ESPEAK)/src/include \
	-I$(ESPEAK)/src/ucd-tools/src/include -D_BSD_SOURCE -D_DEFAULT_SOURCE -D_POSIX_C_SOURCE=200112L \
	-DLIBESPEAK_NG_EXPORT -DUSE_KLATT=1 -DPATH_ESPEAK_DATA=\"/espeak-ng-data\" -Wno-everything
UCD_SOURCES=$(addprefix $(ESPEAK)/src/ucd-tools/src/,case.c categories.c ctype.c proplist.c scripts.c tostring.c)
ESPEAK_SOURCES=$(addprefix $(ESPEAK)/src/libespeak-ng/,common.c compiledata.c compiledict.c dictionary.c encoding.c \
	error.c espeak_api.c ieee80.c intonation.c klatt.c langopts.c mnemonics.c numbers.c readclause.c phoneme.c \
	phonemelist.c setlengths.c soundicon.c spect.c speech.c ssml.c synthdata.c synthesize.c translate.c \
	translateword.c tr_languages.c voices.c wavegen.c)
SINGER_SOURCES=$(addprefix $(SINGER)/,carray.c ecantorix.c tn_fnds.c)

SINSY_DIRS=util score japanese converter temporary xml shm_ringbuffer label hts_engine_API
SINSY_INCLUDES=-Ishims -I$(SINGER) -I$(ESPEAK)/src/include -I$(SINSY)/include -I$(SINSY)/lib $(addprefix -I$(SINSY)/lib/,$(SINSY_DIRS))
SINSY_SOURCES=$(addprefix $(SINSY)/,$(shell grep -o 'lib/[^ ]*\.cpp' $(SINSY)/CMakeLists.txt))
SINSY_CXXFLAGS=$(OPT) -std=gnu++11 -Wno-everything

C_OBJECTS=$(patsubst %.c,$(BUILD_DIR)/espeak/%.o,$(notdir $(UCD_SOURCES) $(ESPEAK_SOURCES) $(SINGER_SOURCES)))
CXX_OBJECTS=$(patsubst %.cpp,$(BUILD_DIR)/sinsy/%.o,$(notdir $(SINSY_SOURCES))) $(BUILD_DIR)/sinsy/sinsy_cli.o \
	$(BUILD_DIR)/wasm_entry.o

vpath %.c $(ESPEAK)/src/ucd-tools/src $(ESPEAK)/src/libespeak-ng $(SINGER)
vpath %.cpp $(sort $(dir $(SINSY_SOURCES)))

LDFLAGS=$(OPT) -s MODULARIZE=1 -s EXPORT_ES6=$(EXPORT_ES6) -s ENVIRONMENT='$(ENVIRONMENT)' -s ALLOW_MEMORY_GROWTH=1 \
	-s EXPORTED_FUNCTIONS='["_sinsy_sing_uscore"]' -s EXPORTED_RUNTIME_METHODS='["FS","ccall","HEAP8"]' \
	--preload-file $(DATA_DIR)@/espeak-ng-data

all: $(OUT_DIR)/$(OUT_NAME)

$(OUT_DIR)/$(OUT_NAME): $(C_OBJECTS) $(CXX_OBJECTS) $(addprefix $(DATA_DIR)/,phondata phonindex phontab intonations en_dict)
	mkdir -p $(OUT_DIR)
	$(CXX) $(C_OBJECTS) $(CXX_OBJECTS) -o $@ $(LDFLAGS)

$(BUILD_DIR)/espeak/%.o: %.c
	mkdir -p $(dir $@)
	$(CC) $(ESPEAK_CFLAGS) -c $< -o $@

$(BUILD_DIR)/sinsy/%.o: %.cpp
	mkdir -p $(dir $@)
	$(CXX) $(SINSY_CXXFLAGS) $(SINSY_INCLUDES) -c $< -o $@

# The CLI's main() becomes a library function; shims/ stands in for libsndfile and libsamplerate.
$(BUILD_DIR)/sinsy/sinsy_cli.o: $(SINSY)/bin/sinsy.cpp
	mkdir -p $(dir $@)
	$(CXX) $(SINSY_CXXFLAGS) -include sinsy_ng.h -Dmain=sinsy_cli_main $(SINSY_INCLUDES) -c $< -o $@

$(BUILD_DIR)/wasm_entry.o: wasm_entry.cpp
	mkdir -p $(dir $@)
	$(CXX) $(OPT) -c $< -o $@

clean:
	rm -rf $(BUILD_DIR)

.PHONY: all clean
