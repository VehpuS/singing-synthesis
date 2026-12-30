# The singing voices as an instrument in MuseScore Studio: a VST3 plugin and an add-on. See README.md.
#   cmake -B build && cmake --build build -j 4
# makes build/score-singer/, which holds all that is installed.
cmake_minimum_required(VERSION 3.25)
set(CMAKE_OSX_DEPLOYMENT_TARGET 11.0 CACHE STRING "The oldest macOS to run on")
project(score_singer VERSION 1.0.0 LANGUAGES C CXX)
if(APPLE)
    enable_language(OBJC OBJCXX)
endif()

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_POSITION_INDEPENDENT_CODE ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()
find_package(Threads REQUIRED)
find_package(ZLIB REQUIRED)
find_program(NODE node REQUIRED)
find_program(GZIP gzip REQUIRED)
set(OUT ${CMAKE_BINARY_DIR}/score-singer)
# A plugin for each voice, and what they share.
set(PLUGINS "${OUT}/Score Singer")
set(SHARED "${PLUGINS}/shared")

set(APP ${CMAKE_CURRENT_SOURCE_DIR}/../musicxml-singer-with-oddvoices)
set(ODDVOICES ${APP}/src/oddvoices/cpp/oddvoices)
set(SINSY ${APP}/src/sinsy/cpp)
set(ESPEAK ${APP}/src/sinsy/espeak-ng)
set(QUICKJS ${CMAKE_CURRENT_SOURCE_DIR}/third_party/quickjs)
set(VST3 ${CMAKE_CURRENT_SOURCE_DIR}/third_party/vst3sdk)
foreach(needed ${ODDVOICES}/cmudict-0.7b ${QUICKJS}/quickjs.h ${VST3}/vstgui4/vstgui/CMakeLists.txt)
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

add_executable(singer src/singer.cpp src/mscz.cpp src/voice_loudness.cpp)
target_link_libraries(singer PRIVATE quickjs oddvoices sinsy ZLIB::ZLIB)
target_compile_options(singer PRIVATE -Wall -Wextra)
set_target_properties(singer PROPERTIES RUNTIME_OUTPUT_DIRECTORY ${SHARED})

# What follows the score and has it sung, for the plugin and its tests.
add_library(performer STATIC src/score.cpp src/performer.cpp src/singers.cpp src/singer_process.cpp src/mscz.cpp)
target_link_libraries(performer PUBLIC Threads::Threads ZLIB::ZLIB ${CMAKE_DL_LIBS})
target_compile_options(performer PRIVATE -Wall -Wextra)

# Steinberg's VST 3 SDK and its window library, only what the plugin needs of them.
set(SDK_SOURCES base/source/baseiids base/source/fbuffer base/source/fdebug base/source/fobject base/source/fstreamer
    base/source/fstring base/source/timer base/source/updatehandler base/thread/source/fcondition base/thread/source/flock
    pluginterfaces/base/conststringtable pluginterfaces/base/coreiids pluginterfaces/base/funknown
    pluginterfaces/base/ustring public.sdk/source/common/commoniids public.sdk/source/common/pluginview
    public.sdk/source/main/moduleinit public.sdk/source/main/pluginfactory public.sdk/source/vst/vstbus
    public.sdk/source/vst/vstcomponent public.sdk/source/vst/vstcomponentbase
    public.sdk/source/vst/vstguieditor public.sdk/source/vst/vstinitiids public.sdk/source/vst/vstparameters
    public.sdk/source/vst/vstsinglecomponenteffect)
list(TRANSFORM SDK_SOURCES REPLACE "(.+)" "${VST3}/\\1.cpp")
if(APPLE)
    list(APPEND SDK_SOURCES ${VST3}/public.sdk/source/main/macmain.cpp ${VST3}/vstgui4/vstgui/vstgui_mac.mm)
else()
    list(APPEND SDK_SOURCES ${VST3}/public.sdk/source/main/linuxmain.cpp ${VST3}/public.sdk/source/vst/vstgui_linux_runloop_support.cpp ${VST3}/vstgui4/vstgui/vstgui_linux.cpp)
endif()
add_library(vst3 OBJECT ${SDK_SOURCES})
target_include_directories(vst3 SYSTEM PUBLIC ${VST3} ${VST3}/vstgui4)
target_compile_definitions(vst3 PUBLIC $<IF:$<CONFIG:Debug>,DEVELOPMENT=1,RELEASE=1>)
target_compile_options(vst3 PRIVATE -w)
set_target_properties(vst3 PROPERTIES CXX_VISIBILITY_PRESET hidden VISIBILITY_INLINES_HIDDEN ON)
if(APPLE)
    foreach(framework Cocoa OpenGL QuartzCore Accelerate CoreText CoreGraphics CoreFoundation UniformTypeIdentifiers)
        target_link_libraries(vst3 PUBLIC "-framework ${framework}")
    endforeach()
else()
    find_package(PkgConfig REQUIRED)
    pkg_check_modules(WINDOWS REQUIRED IMPORTED_TARGET x11 xcb xcb-util xcb-cursor xcb-keysyms xcb-xkb xkbcommon
        xkbcommon-x11 cairo pangocairo pangoft2 fontconfig freetype2 glib-2.0)
    target_link_libraries(vst3 PUBLIC PkgConfig::WINDOWS)
endif()

configure_file(src/version.h.in ${CMAKE_BINARY_DIR}/generated/version.h)
add_library(score_singer MODULE src/entry.cpp src/instrument.cpp src/window.cpp)
target_include_directories(score_singer PRIVATE ${CMAKE_BINARY_DIR}/generated)
target_link_libraries(score_singer PRIVATE performer vst3)
target_compile_options(score_singer PRIVATE -Wall -Wextra -Wno-unused-parameter -Wno-multichar)
set(LIBRARY_NAME score-singer.so)
if(APPLE)
    set(LIBRARY_NAME score-singer.dylib)
endif()
set_target_properties(score_singer PROPERTIES PREFIX "" SUFFIX "" OUTPUT_NAME ${LIBRARY_NAME}
    LIBRARY_OUTPUT_DIRECTORY ${SHARED} CXX_VISIBILITY_PRESET hidden VISIBILITY_INLINES_HIDDEN ON)
if(NOT APPLE)
    target_link_options(score_singer PRIVATE -Wl,--no-undefined)
endif()
foreach(image icon.png icon_2.0x.png)
    configure_file(resources/${image} ${SHARED}/${image} COPYONLY)
endforeach()

# The four plugins, in the order of src/entry.cpp. MuseScore shows a plugin by its file's name.
set(NUMBER 0)
foreach(NAME Air Cicada Quake Sinsy)
    set(PLUGIN ${PLUGINS}/${NAME}.vst3)
    # Not just the name: a Mac doesn't tell "Sinsy" from "sinsy" above.
    set(TARGET plugin_${NAME})
    add_library(${TARGET} MODULE src/plugin.cpp ${VST3}/pluginterfaces/base/coreiids.cpp
        ${VST3}/pluginterfaces/base/funknown.cpp)
    target_include_directories(${TARGET} SYSTEM PRIVATE ${VST3})
    target_compile_definitions(${TARGET} PRIVATE VOICE_NUMBER=${NUMBER} LIBRARY_NAME="${LIBRARY_NAME}"
        $<IF:$<CONFIG:Debug>,DEVELOPMENT=1,RELEASE=1>)
    target_compile_options(${TARGET} PRIVATE -Wall -Wextra)
    target_link_libraries(${TARGET} PRIVATE ${CMAKE_DL_LIBS})
    set_target_properties(${TARGET} PROPERTIES PREFIX "" OUTPUT_NAME ${NAME} CXX_VISIBILITY_PRESET hidden VISIBILITY_INLINES_HIDDEN ON)
    if(APPLE)
        target_link_libraries(${TARGET} PRIVATE "-framework CoreFoundation")
        set_target_properties(${TARGET} PROPERTIES SUFFIX "" LIBRARY_OUTPUT_DIRECTORY ${PLUGIN}/Contents/MacOS)
        configure_file(resources/Info.plist.in ${PLUGIN}/Contents/Info.plist)
        file(WRITE ${PLUGIN}/Contents/PkgInfo "BNDL????")
    else()
        # A program finds the plugin in here by the processor it is for.
        set_target_properties(${TARGET} PROPERTIES
            LIBRARY_OUTPUT_DIRECTORY ${PLUGIN}/Contents/${CMAKE_SYSTEM_PROCESSOR}-linux)
    endif()
    list(APPEND PLUGIN_FILES ${PLUGIN})
    list(APPEND PLUGIN_TARGETS ${TARGET})
    math(EXPR NUMBER "${NUMBER} + 1")
endforeach()

# The singer's data: the app's lyrics code, both engines' data and the oddvoices recordings.
set(DATA ${SHARED}/data)
file(GLOB_RECURSE APP_CODE ${APP}/src/*.ts ${APP}/src/sinsy/languages.json)
add_custom_command(OUTPUT ${DATA}/plan.js
    COMMAND ${NODE} ${CMAKE_CURRENT_SOURCE_DIR}/scripts/bundle.mjs singer ${DATA}/plan.js
    DEPENDS scripts/bundle.mjs ${APP_CODE})
add_custom_command(OUTPUT ${OUT}/score-singer/rules.js
    COMMAND ${NODE} ${CMAKE_CURRENT_SOURCE_DIR}/scripts/bundle.mjs addon ${OUT}/score-singer/rules.js
    DEPENDS scripts/bundle.mjs scripts/oldJavaScript.js ${APP_CODE})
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
    DEPENDS ${DATA}/plan.js ${OUT}/score-singer/rules.js ${DATA}/cmudict-0.7b ${DATA}/espeak-ng-data/phondata ${VOICES})

if(APPLE)
    # The signature is nobody's ("-"), which is enough for programs on this Mac.
    add_custom_target(signed ALL
        COMMAND codesign --force --sign - ${SHARED}/singer ${SHARED}/${LIBRARY_NAME} ${PLUGIN_FILES} VERBATIM)
    add_dependencies(signed score_singer singer data ${PLUGIN_TARGETS})
endif()

# The add-on, which goes in MuseScore's own plugins folder, and what starts it, which goes with MuseScore's extensions.
foreach(file score-singer/score-singer.qml score-singer/languages.qml score-singer/score.js score-singer-start/manifest.json score-singer-start/start.js)
    configure_file(addon/${file} ${OUT}/${file} COPYONLY)
endforeach()
if(APPLE)
    configure_file(scripts/install-mac.sh ${OUT}/install-mac.sh COPYONLY)
endif()
configure_file(LICENSES.md ${OUT}/LICENSES.md COPYONLY)
foreach(license "Score Singer=../LICENSE" "OddVoices=${ODDVOICES}/LICENSE" "Sinsy-NG=${SINSY}/singer/COPYING.BSD2"
        "eSpeak NG=${ESPEAK}/COPYING" "VST 3 SDK=${VST3}/LICENSE.txt" "VSTGUI=${VST3}/vstgui4/LICENSE"
        "midifile=${ODDVOICES}/cpp/external_libraries/midifile/LICENSE.txt"
        "RapidJSON=${ODDVOICES}/cpp/external_libraries/rapidjson/license.txt" "QuickJS=${QUICKJS}/LICENSE")
    string(REGEX MATCH "^(.+)=(.+)$" _ "${license}")
    configure_file(${CMAKE_MATCH_2} "${OUT}/licenses/${CMAKE_MATCH_1}.txt" COPYONLY)
endforeach()

# Tests: the finished plugin, loaded as MuseScore loads it (ctest --test-dir build --output-on-failure).
enable_testing()
set(HOST_SOURCES base/source/fdebug base/source/fobject base/source/fstring base/source/updatehandler
    base/thread/source/flock pluginterfaces/base/conststringtable pluginterfaces/base/coreiids
    pluginterfaces/base/funknown pluginterfaces/base/ustring public.sdk/source/common/commoniids
    public.sdk/source/common/memorystream public.sdk/source/common/commonstringconvert public.sdk/source/vst/hosting/eventlist
    public.sdk/source/vst/hosting/hostclasses public.sdk/source/vst/hosting/module
    public.sdk/source/vst/hosting/pluginterfacesupport public.sdk/source/vst/hosting/processdata public.sdk/source/vst/utility/stringconvert
    public.sdk/source/vst/vstinitiids)
list(TRANSFORM HOST_SOURCES REPLACE "(.+)" "${VST3}/\\1.cpp")
if(APPLE)
    list(APPEND HOST_SOURCES ${VST3}/public.sdk/source/vst/hosting/module_mac.mm)
    set_source_files_properties(${VST3}/public.sdk/source/vst/hosting/module_mac.mm PROPERTIES COMPILE_OPTIONS -fobjc-arc)
else()
    list(APPEND HOST_SOURCES ${VST3}/public.sdk/source/vst/hosting/module_linux.cpp)
endif()
add_library(host STATIC ${HOST_SOURCES})
target_include_directories(host SYSTEM PUBLIC ${VST3})
target_compile_definitions(host PUBLIC $<IF:$<CONFIG:Debug>,DEVELOPMENT=1,RELEASE=1>)
target_compile_options(host PRIVATE -w)
target_link_libraries(host PUBLIC Threads::Threads ${CMAKE_DL_LIBS})
if(APPLE)
    target_link_libraries(host PUBLIC "-framework Cocoa")
endif()
add_executable(plugin_test tests/plugin_test.cpp)
if(APPLE)
    target_sources(plugin_test PRIVATE tests/mac_window.mm)
    set_source_files_properties(tests/mac_window.mm PROPERTIES COMPILE_OPTIONS -fobjc-arc)
    target_link_libraries(plugin_test PRIVATE "-framework QuartzCore")
endif()
target_link_libraries(plugin_test PRIVATE host)
target_compile_options(plugin_test PRIVATE -Wall -Wextra)
add_dependencies(plugin_test score_singer data ${PLUGIN_TARGETS})
if(APPLE)
    add_dependencies(plugin_test signed)
endif()
add_test(NAME live COMMAND plugin_test ${PLUGINS})
set(SAVED ${CMAKE_BINARY_DIR}/tests/saved.mscz)
add_custom_command(OUTPUT ${SAVED}
    COMMAND ${CMAKE_COMMAND} -E make_directory ${CMAKE_BINARY_DIR}/tests
    COMMAND ${CMAKE_COMMAND} -E tar cf ${SAVED} --format=zip line.mscx audiosettings.json
    WORKING_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}/tests/saved DEPENDS tests/saved/line.mscx tests/saved/audiosettings.json)
target_sources(plugin_test PRIVATE ${SAVED})
add_test(NAME saved COMMAND plugin_test ${PLUGINS} ${SAVED})
