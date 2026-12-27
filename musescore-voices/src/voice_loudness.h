// SPDX-License-Identifier: GPL-3.0-only
#pragma once
#include <cstdint>
#include <vector>

/// Turns down the frames of an oddvoices .voice file's transitions that are much louder than its vowels, in place.
/// The same as the app's evenLoudness.ts, which says why.
void evenLoudness(std::vector<uint8_t>& voice);
