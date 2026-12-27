// SPDX-License-Identifier: GPL-3.0-only
#include "mscz.h"

#include <cstdint>
#include <functional>
#include <stdexcept>

#include <zlib.h>

namespace {
/// Far more than any score: MuseScore's largest are some tens of megabytes.
constexpr size_t LARGEST = 512u << 20;

/// Reads a little-endian number, or fails where the file has ended.
uint32_t number(const std::string& zip, size_t at, int bytes)
{
    if (at + size_t(bytes) > zip.size()) throw std::runtime_error("the score file is damaged");
    uint32_t value = 0;
    for (int i = bytes - 1; i >= 0; i--) value = value << 8 | uint8_t(zip[at + size_t(i)]);
    return value;
}

std::string inflated(const std::string& zip, size_t at, size_t packed, size_t size)
{
    if (size > LARGEST || at + packed > zip.size()) throw std::runtime_error("the score file is damaged");
    std::string text(size, '\0');
    z_stream stream {};
    if (inflateInit2(&stream, -MAX_WBITS) != Z_OK) throw std::runtime_error("cannot unpack the score");
    stream.next_in = reinterpret_cast<Bytef*>(const_cast<char*>(zip.data() + at));
    stream.avail_in = uInt(packed);
    stream.next_out = reinterpret_cast<Bytef*>(text.data());
    stream.avail_out = uInt(size);
    const int result = inflate(&stream, Z_FINISH);
    const bool isWhole = result == Z_STREAM_END && stream.total_out == size;
    inflateEnd(&stream);
    if (!isWhole) throw std::runtime_error("the score file is damaged");
    return text;
}

/// The first file that `isWanted` picks, from the zip's list of its files (its central directory).
bool find(const std::string& zip, const std::function<bool(const std::string&)>& isWanted, std::string& text)
{
    const size_t end = zip.rfind("PK\x05\x06");
    if (end == std::string::npos) throw std::runtime_error("the score file is damaged");
    const uint32_t count = number(zip, end + 10, 2);
    size_t at = number(zip, end + 16, 4);
    for (uint32_t i = 0; i < count; i++) {
        if (number(zip, at, 4) != 0x02014b50) throw std::runtime_error("the score file is damaged");
        const uint32_t method = number(zip, at + 10, 2), packed = number(zip, at + 20, 4), size = number(zip, at + 24, 4);
        const uint32_t nameLength = number(zip, at + 28, 2);
        const size_t header = number(zip, at + 42, 4);
        const std::string name = zip.substr(at + 46, nameLength);
        if (isWanted(name)) {
            const size_t data = header + 30 + number(zip, header + 26, 2) + number(zip, header + 28, 2);
            if (method == 8) text = inflated(zip, data, packed, size);
            else if (method == 0 && data + size <= zip.size()) text = zip.substr(data, size);
            else throw std::runtime_error("the score file is damaged");
            return true;
        }
        at += 46 + nameLength + number(zip, at + 30, 2) + number(zip, at + 32, 2);
    }
    return false;
}
} // namespace

std::string mainScoreOf(const std::string& zip)
{
    std::string text;
    const auto isMain = [](const std::string& name) {
        return name.find('/') == std::string::npos && name.size() > 5 && name.compare(name.size() - 5, 5, ".mscx") == 0;
    };
    if (!find(zip, isMain, text)) throw std::runtime_error("there is no score in the file");
    return text;
}

std::string fileIn(const std::string& zip, const std::string& name)
{
    std::string text;
    find(zip, [&](const std::string& other) { return other == name; }, text);
    return text;
}
