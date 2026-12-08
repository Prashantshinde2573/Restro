import { describe, expect, it } from "vitest";
import { weekName } from "@/lib/server/gdrive";

describe("Drive week folders", () => {
  it("Monday to Sunday, ISO week number", () => {
    expect(weekName("2026-12-08")).toBe("2026-W50 (07–13 Dec)");
    expect(weekName("2026-12-13")).toBe("2026-W50 (07–13 Dec)");
    expect(weekName("2026-12-14")).toBe("2026-W51 (14–20 Dec)");
    expect(weekName("2026-12-30")).toBe("2026-W53 (28 Dec–03 Jan)");
    expect(weekName("2027-01-04")).toBe("2027-W01 (04–10 Jan)");
  });
});
