# Builds the oddvoices WebAssembly module into ../js/:
#   oddvoices_wasm.mjs   - ES module loader (imported by the web worker)
#   oddvoices_wasm.wasm  - compiled code, streamed and compiled while it downloads
#   oddvoices_wasm.data  - preloaded cmudict pronunciation dictionary
# Vite picks up the .wasm and .data files via `?url` imports, so they get hashed,
# cacheable names and respect the configured `base` path.

# em++ (not emcc) so the C++ standard library is linked with current Emscripten releases.
CXX=em++
CFLAGS=-O3 -flto -std=c++17

# Target JS environments. Override for benchmarks/tests, e.g. `make ENVIRONMENT=node`.
ENVIRONMENT ?= web,worker
OUT_DIR ?= ../js

ODDVOICES_INCLUDES=-Ioddvoices/cpp/src/
ODDVOICES_FRONTEND_INCLUDES=-Ioddvoices/cpp/frontend/
MIDIFILE_INCLUDES=-Ioddvoices/cpp/external_libraries/midifile/include/
RAPIDJSON_INCLUDES=-Ioddvoices/cpp/external_libraries/rapidjson/include/
ALL_CPP_INCLUDES=$(ODDVOICES_INCLUDES) $(ODDVOICES_FRONTEND_INCLUDES) $(MIDIFILE_INCLUDES) $(RAPIDJSON_INCLUDES)

ODDVOICES_SOURCES=$(wildcard oddvoices/cpp/src/*.cpp)
ODDVOICES_FRONTEND_SOURCES=oddvoices/cpp/frontend/sing.cpp oddvoices/cpp/frontend/wav.cpp
MIDIFILE_SOURCES=$(wildcard oddvoices/cpp/external_libraries/midifile/src/*.cpp)
WASM_SOURCES=oddvoices_wasm.cpp
ALL_CPP_SOURCES=$(WASM_SOURCES) $(ODDVOICES_SOURCES) $(ODDVOICES_FRONTEND_SOURCES) $(MIDIFILE_SOURCES)
PRELOAD_FILES=--preload-file oddvoices/cmudict-0.7b

all:
	mkdir -p $(OUT_DIR)
	$(CXX) $(CFLAGS) --bind -o $(OUT_DIR)/oddvoices_wasm.mjs $(ALL_CPP_INCLUDES) $(ALL_CPP_SOURCES) \
		-s ALLOW_MEMORY_GROWTH=1 \
		-s ENVIRONMENT='$(ENVIRONMENT)' \
		-s EXPORTED_RUNTIME_METHODS='["FS"]' \
		$(PRELOAD_FILES)
