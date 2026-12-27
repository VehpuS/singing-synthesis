/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The data types that MuseScore Studio passes to its sound library, copied from MuseScore Studio's
 * framework/musesampler/internal/apitypes.h so that the layouts match.
 * Copyright (C) 2025 MuseScore Limited and others. GNU General Public License version 3.
 *
 * The functions themselves are in library.cpp.
 */
#pragma once

#include <cstdint>

typedef enum ms_Result
{
    ms_Result_OK = 0,
    ms_Result_Error = -1,
    ms_Result_TimeoutErr = -2
} ms_Result;

typedef enum ms_InitResult
{
    ms_InitResult_OK = 0,
    ms_InitResult_ProtectionRejected = -1,
    ms_InitResult_ConfigurationMissing = -2,
    ms_InitResult_ConfigurationUnreadable = -3,
    ms_InitResult_ConfigurationInvalid = -4,
    ms_InitResult_InstrumentMapMissing = -5,
    ms_InitResult_ReceiptMissing = -6,
    ms_InitResult_ReceiptRejected = -7,
    ms_InitResult_DatabaseOpenFailed = -8,
    ms_InitResult_InstrumentMapReadFailed = -9,
    ms_InitResult_NoInstalledInstruments = -10,
    ms_InitResult_NoUsableInstruments = -11,
} ms_InitResult;

// Functions to return the major + minor version of the core code. Note that this is independent of the UI version.
/*\\\ TYPES \\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\*/

typedef void* ms_MuseSampler;
typedef void* ms_PresetList;
typedef int ms_PresetChange; // added in v0.6
typedef void* ms_InstrumentList;
typedef void* ms_InstrumentInfo;
typedef void* ms_Track;

typedef struct ms_OutputBuffer
{
    float** _channels;
    int _num_data_pts;
    int _num_channels; // For sanity checking! Shouldn't change from init!
} ms_OutputBuffer;

// Added in v0.4
typedef struct ms_DynamicsEvent_2
{
    long long _location_us;
    double _value; // 0.0 - 1.0
} ms_DynamicsEvent_2;

// Added in v0.4
typedef struct ms_PedalEvent_2
{
    long long _location_us;
    double _value; // 0.0 - 1.0
} ms_PedalEvent_2;

enum ms_NoteArticulation : uint64_t
{
    ms_NoteArticulation_None = 0,
    ms_NoteArticulation_Staccato = 1LL << 0,
    ms_NoteArticulation_Staccatissimo = 1LL << 1,
    ms_NoteArticulation_Accent = 1LL << 2,
    ms_NoteArticulation_Tenuto = 1LL << 3,
    ms_NoteArticulation_Marcato = 1LL << 4,
    ms_NoteArticulation_Harmonics = 1LL << 5,
    ms_NoteArticulation_Mute = 1LL << 6,
    ms_NoteArticulation_Trill = 1LL << 7,
    ms_NoteArticulation_MordentSemi = 1LL << 8,
    ms_NoteArticulation_MordentWhole = 1LL << 9,
    ms_NoteArticulation_MordentInvertedSemi = 1LL << 10,
    ms_NoteArticulation_MordentInvertedWhole = 1LL << 11,
    ms_NoteArticulation_TurnSemiWhole = 1LL << 12,
    ms_NoteArticulation_TurnSemiSemi = 1LL << 13,
    ms_NoteArticulation_TurnWholeWhole = 1LL << 14,
    ms_NoteArticulation_TurnWholeSemi = 1LL << 15,
    ms_NoteArticulation_TurnInvertedSemiWhole = 1LL << 16,
    ms_NoteArticulation_TurnInvertedSemiSemi = 1LL << 17,
    ms_NoteArticulation_TurnInvertedWholeWhole = 1LL << 18,
    ms_NoteArticulation_TurnInvertedWholeSemi = 1LL << 19,
    ms_NoteArticulation_ArpeggioUp = 1LL << 20,
    ms_NoteArticulation_ArpeggioDown = 1LL << 21,
    ms_NoteArticulation_Tremolo1 = 1LL << 22, // One or two note, depending on fallback notes
    ms_NoteArticulation_Tremolo2 = 1LL << 23, // One or two note, depending on fallback notes
    ms_NoteArticulation_Tremolo3 = 1LL << 24, // One or two note, depending on fallback notes
    ms_NoteArticulation_Scoop = 1LL << 25,
    ms_NoteArticulation_Plop = 1LL << 26,
    ms_NoteArticulation_Doit = 1LL << 27,
    ms_NoteArticulation_Fall = 1LL << 28,
    ms_NoteArticulation_Appoggiatura = 1LL << 29, // Duration is ignored
    ms_NoteArticulation_Acciaccatura = 1LL << 30, // Duration is ignored
    ms_NoteArticulation_Open = 1LL << 31,

    ms_NoteArticulation_Portamento = 1LL << 36,
    ms_NoteArticulation_Pizzicato = 1LL << 37,
    ms_NoteArticulation_Glissando = 1LL << 39,
    ms_NoteArticulation_Pedal = 1LL << 40,
    ms_NoteArticulation_Slur = 1LL << 41,
    ms_NoteArticulation_SnapPizzicato = 1LL << 42,
    ms_NoteArticulation_ColLegno = 1LL << 43,
    ms_NoteArticulation_SulTasto = 1LL << 44,
    ms_NoteArticulation_SulPonticello = 1LL << 45,
    ms_NoteArticulation_LeftHandTapping = 1LL << 46,
    ms_NoteArticulation_RightHandTapping = 1LL << 47,
    ms_NoteArticulation_PalmMute = 1LL << 48,
    ms_NoteArticulation_PinchHarmonic = 1LL << 49,
    ms_NoteArticulation_BuzzTremolo = 1LL << 50,
    // TO BE REPLACED = 1LL << 51,

    ms_NoteArticulation_Martellato = 1LL << 32,
    ms_NoteArticulation_MartellatoLift = 1LL << 33,
    ms_NoteArticulation_HandMartellato = 1LL << 34,
    ms_NoteArticulation_MutedMartellato = 1LL << 35,
    ms_NoteArticulation_MalletBellSuspended = 1LL << 38,
    ms_NoteArticulation_MalletBellOnTable = 1LL << 52,
    ms_NoteArticulation_MalletLift = 1LL << 53,
    ms_NoteArticulation_PluckLift = 1LL << 54,
    ms_NoteArticulation_Gyro = 1LL << 55,
    // More noteheads:
    ms_NoteArticulation_LaissezVibrer = 1LL << 59,
};

enum ms_NoteArticulation2 : uint64_t
{
    ms_NoteArticulation2_None = 0,
    ms_NoteArticulation2_Ring = 1LL << 0,
    ms_NoteArticulation2_ThumbDamp = 1LL << 1,
    ms_NoteArticulation2_BrushDamp = 1LL << 2,
    ms_NoteArticulation2_RingTouch = 1LL << 3,
    ms_NoteArticulation2_Pluck = 1LL << 4,
    ms_NoteArticulation2_SingingBell = 1LL << 5,
    ms_NoteArticulation2_SingingVibrate = 1LL << 6,
    ms_NoteArticulation2_HandbellSwing = 1LL << 7,
    ms_NoteArticulation2_Echo = 1LL << 8,

    ms_NoteArticulation2_FallRough = 1LL << 9,
    ms_NoteArticulation2_PlopRough = 1LL << 10,
    ms_NoteArticulation2_DoitRough = 1LL << 11,
    ms_NoteArticulation2_ScoopRough = 1LL << 12,
    ms_NoteArticulation2_BreathMark = 1LL << 13,
};

enum ms_NoteHead : int16_t
{
    ms_NoteHead_Normal,
    ms_NoteHead_XNote,
    ms_NoteHead_LargeX,
    ms_NoteHead_OrnateXNote,
    ms_NoteHead_CircleXNote,
    ms_NoteHead_CircleDot,
    ms_NoteHead_Ghost,
    ms_NoteHead_Circle,
    ms_NoteHead_Diamond,
    ms_NoteHead_Triangle,
    ms_NoteHead_TriangleUp,
    ms_NoteHead_TriangleDown,
    ms_NoteHead_TriangleRight,
    ms_NoteHead_TriangleRoundDown,
    ms_NoteHead_FlatTop,
    ms_NoteHead_Square,
    ms_NoteHead_Slash,
    ms_NoteHead_SlashRightFilled,
    ms_NoteHead_SlashLeftFilled,
    ms_NoteHead_Plus,
};

// Added in v0.6
typedef struct ms_NoteEvent_4
{
    int _voice; // 0-3
    long long _location_us;
    long long _duration_us;
    int _pitch;      // MIDI pitch
    double _tempo;   // BPM
    int _offset_cents; // pitch offset in cents: -50 would be a quarter tone flat
    ms_NoteArticulation _articulation;
    ms_NoteHead _notehead;
} ms_NoteEvent_4;

// Added in version 0.102 // Adds a new ms_NoteArticulation2 enum so we have more bits available
typedef struct ms_NoteEvent_5
{
    int _voice; // 0-3
    long long _location_us;
    long long _duration_us;
    int _pitch;      // MIDI pitch
    double _tempo;   // BPM
    int _offset_cents; // pitch offset in cents: -50 would be a quarter tone flat
    ms_NoteArticulation _articulation;
    ms_NoteArticulation2 _articulation_2;
    ms_NoteHead _notehead;
} ms_NoteEvent_5;

// Added in v0.100 -> changed from ms_AuditionStartNoteEvent3 by adding "_active_syllable"
typedef struct ms_AuditionStartNoteEvent_4
{
    int _pitch;      // MIDI pitch
    int _offset_cents; // pitch offsets in cents ()
    ms_NoteArticulation _articulation;
    ms_NoteHead _notehead;
    double _dynamics;
    const char* _active_presets; // presets that are selected for this note. list is separated by "|". If "" then the
                                 // first available preset is used.
    const char* _active_text_articulation; // text articulation that is active for this note. Can be empty
    const char* _active_syllable;        // currently active lyrics syllable. Can be empty
    bool _articulation_text_starts_at_note;
    bool _syllable_starts_at_note;
} ms_AuditionStartNoteEvent_4;

// Added in version 0.102 // Adds a new ms_NoteArticulation2 enum so we have more bits available
typedef struct ms_AuditionStartNoteEvent_5
{
    int _pitch;      // MIDI pitch
    int _offset_cents; // pitch offsets in cents ()
    ms_NoteArticulation _articulation;
    ms_NoteArticulation2 _articulation_2;
    ms_NoteHead _notehead;
    double _dynamics;
    const char* _active_presets; // presets that are selected for this note. list is separated by "|". If "" then the
                                 // first available preset is used.
    const char* _active_text_articulation; // text articulation that is active for this note. Can be empty
    const char* _active_syllable;        // currently active lyrics syllable. Can be empty
    bool _articulation_text_starts_at_note;
    bool _syllable_starts_at_note;
} ms_AuditionStartNoteEvent_5;

typedef struct ms_AuditionStopNoteEvent
{
    int _pitch; // MIDI pitch
} ms_AuditionStopNoteEvent;

enum ms_PitchBendType
{
    PitchBend_Linear,
    PitchBend_Bezier,
};

typedef struct ms_PitchBendInfo
{
    int64_t event_id;
    long long _start_us; // offset from the start of the note, not absolute time
    long long _duration_us;
    int _offset_cents;
    ms_PitchBendType _type;
} ms_PitchBendInfo;

static constexpr int MAX_PITCH_BEND_RANGE_CENTS = 1200;

typedef struct ms_VibratoInfo
{
    int64_t event_id;
    long long _start_us;
    long long _duration_us;
    int _depth_cents;
} ms_VibratoInfo;

// Added in v0.6
typedef struct ms_TextArticulationEvent
{
    long long _start_us;
    const char* _articulation; // articulation name
} ms_TextArticulationEvent;

// Added in v0.100
typedef struct ms_SyllableEvent
{
    const char* _text;
    long long _position_us;
} ms_SyllableEvent;

enum ms_ErrorLevel : int16_t
{
    ms_ErrorLevel_Debug = 0,
    ms_ErrorLevel_Info = 1,
    ms_ErrorLevel_Warning = 2,
    ms_ErrorLevel_Error = 3,
};

typedef struct ms_SyllableEvent2
{
    const char* _text;
    long long _position_us;
    bool _hyphened_to_next;
} ms_SyllableEvent2;

typedef enum ms_RenderingState
{
    ms_RenderingState_Rendering,
    ms_RenderingState_ErrorRendering,
    ms_RenderingState_ErrorNetwork,
    ms_RenderingState_ErrorFileIO,
    ms_RenderingState_ErrorTimeOut,
    ms_RenderingState_ErrorLimitReached,
    ms_RenderingState_OutOfRange,
} ms_RenderingState;

typedef struct ms_RenderRangeInfo
{
    long long _start_us;
    long long _end_us;
    ms_RenderingState _state;
} ms_RenderRangeInfo;

typedef struct ms_RenderRangeInfo2
{
    long long _start_us;
    long long _end_us;
    ms_RenderingState _state;
    const char* _error_message; // possibly null
} ms_RenderRangeInfo2;

typedef void* ms_RenderingRangeList;
