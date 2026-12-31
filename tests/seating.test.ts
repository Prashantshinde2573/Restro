import { describe, expect, it } from "vitest";
import { durationText, isHourly, seatingCharge } from "@/lib/seating";

const at = (min: number) => new Date(Date.parse("2026-12-31T18:00:00Z") + min * 60000).toISOString();
const now = Date.parse("2026-12-31T18:00:00Z") + 70 * 60000; // 1h 10m after 18:00

describe("hourly seating charge", () => {
  it("no hourly rate: no charge at all", () => {
    expect(seatingCharge(undefined, [{ createdAt: at(0) }], now)).toBeNull();
    expect(seatingCharge({ rate: 0 }, [{ createdAt: at(0) }], now)).toBeNull();
    expect(isHourly({})).toBe(false);
    expect(isHourly({ hourly: { rate: 100 } })).toBe(true);
  });
  it("charges the exact minutes from the first order (no rounding)", () => {
    const c = seatingCharge({ rate: 100 }, [{ createdAt: at(20) }, { createdAt: at(0) }], now)!;
    expect(c.minutes).toBe(70);
    expect(c.amount).toBe(117); // 100 × 70 / 60
    expect(c.label).toBe("Seating charge (1h 10m)");
  });
  it("free minutes come off first", () => {
    expect(seatingCharge({ rate: 100, freeMin: 30 }, [{ createdAt: at(0) }], now)!.amount).toBe(67);
    expect(seatingCharge({ rate: 100, freeMin: 90 }, [{ createdAt: at(0) }], now)!.amount).toBe(0);
  });
  it("formats durations", () => {
    expect(durationText(5)).toBe("5m");
    expect(durationText(125)).toBe("2h 5m");
  });
});
