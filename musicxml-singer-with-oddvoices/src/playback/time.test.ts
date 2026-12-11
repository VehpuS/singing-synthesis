import { describe, expect, it } from "vitest";

import { formatTime } from "./time";

describe("formatTime", () => {
    it("formats seconds as m:ss", () => {
        expect(formatTime(0)).toBe("0:00");
        expect(formatTime(5.9)).toBe("0:05");
        expect(formatTime(90.4)).toBe("1:30");
        expect(formatTime(185)).toBe("3:05");
        expect(formatTime(3600)).toBe("60:00");
    });

    it("treats negative and missing values as 0:00", () => {
        expect(formatTime(-3)).toBe("0:00");
        expect(formatTime(Number.NaN)).toBe("0:00");
    });
});
