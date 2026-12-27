// macOS has no <endian.h>, which eSpeak NG includes. This holds the parts it uses.
#pragma once
#include <libkern/OSByteOrder.h>
#include <machine/endian.h>

#undef le16toh
#undef le32toh
#define le16toh(x) OSSwapLittleToHostInt16(x)
#define le32toh(x) OSSwapLittleToHostInt32(x)
