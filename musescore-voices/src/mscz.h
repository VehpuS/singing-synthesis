// SPDX-License-Identifier: GPL-3.0-only
//
// Takes the score out of a .mscz, the zip that MuseScore saves.
#pragma once

#include <string>

/// The text of the score itself: the .mscx outside the zip's folders, which hold the parts. Throws a
/// std::runtime_error when there is none.
std::string mainScoreOf(const std::string& zip);

/// The text of one file in the zip, or nothing when it has none of that name.
std::string fileIn(const std::string& zip, const std::string& name);
