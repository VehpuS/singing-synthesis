# The singing voices as sounds in MuseScore Studio. See README.md.
#   cmake -B build && cmake --build build -j 4
# makes build/musescore-voices/, the folder that MuseScore loads the library from.
cmake_minimum_required(VERSION 3.18)
set(CMAKE_OSX_DEPLOYMENT_TARGET 11.0 CACHE STRING "The oldest macOS to run on")
project(musescore_voices C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()
find_package(Threads REQUIRED)
find_program(NODE node REQUIRED)
find_program(GZIP gzip REQUIRED)
set(OUT ${CMAKE_BINARY_DIR}/musescore-voices)

set(APP ${CMAKE_CURRENT_SOURCE_DIR}/../musicxml-singer-with-oddvoices)
set(ODDVOICES ${APP}/src/oddvoices/cpp/oddvoices)
set(SINSY ${APP}/src/sinsy/cpp)
set(ESPEAK ${APP}/src/sinsy/espeak-ng)
set(QUICKJS ${CMAKE_CURRENT_SOURCE_DIR}/third_party/quickjs)
foreach(needed ${ODDVOICES}/cmudict-0.7b ${QUICKJS}/quickjs.h)
    if(NOT EXISTS ${needed})
        message(FATAL_ERROR "${needed} is missing. Run: git submodule update --init --recursive")
    endif()
endforeach()

# QuickJS, which runs the app's lyrics code.
add_library(quickjs STATIC ${QUICKJS}/quickjs.c ${QUICKJS}/libregexp.c ${QUICKJS}/libunicode.c ${QUICKJS}/dtoa.c)
target_include_directories(quickjs PUBLIC ${QUICKJS})
target_compile_definitions(quickjs PRIVATE _GNU_SOURCE)
target_compile_options(quickjs PRIVATE -w)
target_link_libraries(quickjs PUBLIC Threads::Threads m)

# oddvoices, as in src/oddvoices/cpp/Makefile.
file(GLOB ODDVOICES_SOURCES ${ODDVOICES}/cpp/src/*.cpp ${ODDVOICES}/cpp/external_libraries/midifile/src/*.cpp)
add_library(oddvoices STATIC ${ODDVOICES_SOURCES} ${ODDVOICES}/cpp/frontend/sing.cpp ${ODDVOICES}/cpp/frontend/wav.cpp)
target_include_directories(oddvoices PUBLIC ${ODDVOICES}/cpp/src ${ODDVOICES}/cpp/frontend
    PRIVATE ${ODDVOICES}/cpp/external_libraries/midifile/include ${ODDVOICES}/cpp/external_libraries/rapidjson/include)
# wav.cpp uses uint32_t without <cstdint>.
target_compile_options(oddvoices PRIVATE -w -include cstdint)

# Sinsy's singer on eSpeak NG, as in src/sinsy/cpp/Makefile.
set(ESPEAK_LIB ${ESPEAK}/src/libespeak-ng)
set(ESPEAK_SOURCES common compiledata compiledict dictionary encoding error espeak_api ieee80 intonation klatt langopts
    mnemonics numbers readclause phoneme phonemelist setlengths soundicon spect speech ssml synthdata synthesize
    translate translateword tr_languages voices wavegen)
list(TRANSFORM ESPEAK_SOURCES REPLACE "(.+)" "${ESPEAK_LIB}/\\1.c")
set(UCD_SOURCES case categories ctype proplist scripts tostring)
list(TRANSFORM UCD_SOURCES REPLACE "(.+)" "${ESPEAK}/src/ucd-tools/src/\\1.c")
add_library(sinsy STATIC ${ESPEAK_SOURCES} ${UCD_SOURCES}
    ${SINSY}/singer/carray.c ${SINSY}/singer/ecantorix.c ${SINSY}/singer/tn_fnds.c ${SINSY}/singer/uscore.c)
target_include_directories(sinsy PRIVATE src/compat ${SINSY}/include ${SINSY}/singer ${ESPEAK_LIB}
    ${ESPEAK}/src/include ${ESPEAK}/src/ucd-tools/src/include)
target_compile_definitions(sinsy PRIVATE HAVE_CONFIG_H _BSD_SOURCE _DEFAULT_SOURCE _DARWIN_C_SOURCE
    LIBESPEAK_NG_EXPORT USE_KLATT=1 PATH_ESPEAK_DATA="/espeak-ng-data")
if(APPLE)
    target_include_directories(sinsy PRIVATE src/compat/mac)
else()
    target_compile_definitions(sinsy PRIVATE _POSIX_C_SOURCE=200809L)
endif()
target_compile_options(sinsy PRIVATE -w)
target_link_libraries(sinsy PRIVATE m)

add_executable(singer src/singer.cpp src/voice_loudness.cpp)
target_link_libraries(singer PRIVATE quickjs oddvoices sinsy)

# What MuseScore loads. Its name differs from Muse Sounds' own library, which it loads too.
add_library(musescore_voices SHARED src/library.cpp src/other_library.cpp src/sampler.cpp src/singers.cpp)
set_target_properties(musescore_voices PROPERTIES OUTPUT_NAME ScoreSingerVoices CXX_VISIBILITY_PRESET hidden
    VISIBILITY_INLINES_HIDDEN ON)
target_link_libraries(musescore_voices PRIVATE Threads::Threads ${CMAKE_DL_LIBS})
target_compile_options(musescore_voices PRIVATE -Wall -Wextra)

set_target_properties(musescore_voices singer PROPERTIES LIBRARY_OUTPUT_DIRECTORY ${OUT} RUNTIME_OUTPUT_DIRECTORY ${OUT})
if(APPLE)
    set_target_properties(musescore_voices PROPERTIES SUFFIX .dylib)
endif()

# The singer's data: the app's lyrics code, both engines' data and the oddvoices recordings.
set(DATA ${OUT}/data)
file(GLOB_RECURSE APP_CODE ${APP}/src/*.ts ${APP}/src/sinsy/languages.json)
add_custom_command(OUTPUT ${DATA}/plan.js
    COMMAND ${NODE} ${CMAKE_CURRENT_SOURCE_DIR}/scripts/bundle-plan.mjs ${DATA}/plan.js
    DEPENDS scripts/bundle-plan.mjs ${APP_CODE})
add_custom_command(OUTPUT ${DATA}/cmudict-0.7b
    COMMAND ${CMAKE_COMMAND} -E copy ${ODDVOICES}/cmudict-0.7b ${DATA}/cmudict-0.7b
    DEPENDS ${ODDVOICES}/cmudict-0.7b)
file(GLOB DICTIONARIES ${APP}/src/sinsy/espeak-ng-dicts/*.gz)
list(TRANSFORM DICTIONARIES REPLACE ".*/" "${DATA}/espeak-ng-data/" OUTPUT_VARIABLE COPIED_DICTIONARIES)
add_custom_command(OUTPUT ${DATA}/espeak-ng-data/phondata
    COMMAND ${CMAKE_COMMAND} -E copy_directory ${APP}/src/sinsy/espeak-ng-data ${DATA}/espeak-ng-data
    COMMAND ${CMAKE_COMMAND} -E copy ${DICTIONARIES} ${DATA}/espeak-ng-data
    COMMAND ${GZIP} -df ${COPIED_DICTIONARIES}
    DEPENDS ${DICTIONARIES} ${APP}/src/sinsy/espeak-ng-data/phondata)
set(VOICES)
foreach(voice air cicada quake)
    add_custom_command(OUTPUT ${DATA}/voices/${voice}.voice
        COMMAND ${CMAKE_COMMAND} -E make_directory ${DATA}/voices
        COMMAND singer --even-loudness ${APP}/public/voices/${voice}.voice ${DATA}/voices/${voice}.voice
        DEPENDS singer ${APP}/public/voices/${voice}.voice)
    list(APPEND VOICES ${DATA}/voices/${voice}.voice)
endforeach()
add_custom_target(data ALL
    DEPENDS ${DATA}/plan.js ${DATA}/cmudict-0.7b ${DATA}/espeak-ng-data/phondata ${VOICES})

if(APPLE)
    configure_file(scripts/install-mac.sh ${OUT}/install-mac.sh COPYONLY)
endif()
configure_file(LICENSES.md ${OUT}/LICENSES.md COPYONLY)

enable_testing()
add_executable(library_test tests/library_test.cpp)
target_link_libraries(library_test PRIVATE ${CMAKE_DL_LIBS})
add_test(NAME library COMMAND library_test $<TARGET_FILE:musescore_voices>)
# The voices alone, whatever is installed on this computer.
set_tests_properties(library PROPERTIES ENVIRONMENT "MUSESCORE_VOICES_BESIDE=")
# The voices beside a library that stands in for Muse Sounds'.
add_library(stand_in SHARED tests/stand_in_library.cpp)
set_target_properties(stand_in PROPERTIES CXX_VISIBILITY_PRESET hidden)
add_executable(beside_test tests/beside_test.cpp)
target_link_libraries(beside_test PRIVATE ${CMAKE_DL_LIBS})
foreach(case beside beside_new beside_failing)
    add_test(NAME ${case} COMMAND beside_test $<TARGET_FILE:musescore_voices> $<TARGET_FILE:stand_in>)
endforeach()
set_tests_properties(beside_new PROPERTIES ENVIRONMENT "STAND_IN_IS_NEW=1")
set_tests_properties(beside_failing PROPERTIES ENVIRONMENT "STAND_IN_FAILS=1")
