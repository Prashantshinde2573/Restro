import { describe, expect, it } from "vitest";
import { parseOrder, toLatin, unmatchedWords } from "@/lib/voice-parse";
import type { MenuItem } from "@/lib/types";

const dish = (id: string, name: string, extra: Partial<MenuItem> = {}): MenuItem => ({
  id, name, categoryId: "c", price: 100, cost: 0, diet: "veg", available: true, soldThisWeek: 0, prepMins: 10, station: "kitchen", hue: 0, ...extra,
});
const menu = [
  dish("pt", "Paneer Tikka"),
  dish("bn", "Butter Naan"),
  dish("n", "Naan"),
  dish("bc", "Butter Chicken", { diet: "nonveg" }),
  dish("dm", "Dal Makhani"),
  dish("mp", "Misal Pav"),
  dish("md", "Masala Dosa"),
  dish("ch", "Cold Coffee"),
  dish("lassi", "Sweet Lassi"),
  dish("fr", "Veg Fried Rice"),
  dish("vm", "Veg Manchurian"),
];
const said = (t: string) => parseOrder(t, menu).map((l) => `${l.qty} ${l.item.name}`);

describe("voice ordering", () => {
  it("English, as before", () => {
    expect(said("two butter chicken four butter naan one dal makhani")).toEqual(["2 Butter Chicken", "4 Butter Naan", "1 Dal Makhani"]);
  });
  it("Marathi in Devanagari", () => {
    expect(toLatin("पनीर टिक्का")).toBe("paneer tikkaa");
    expect(said("दोन पनीर टिक्का आणि चार बटर नान")).toEqual(["2 Paneer Tikka", "4 Butter Naan"]);
    expect(said("एक मिसळ पाव, तीन मसाला डोसा")).toEqual(["1 Misal Pav", "3 Masala Dosa"]);
  });
  it("Marathi said in Latin letters, number after the dish", () => {
    expect(said("paneer tikka don ani butter naan char")).toEqual(["2 Paneer Tikka", "4 Butter Naan"]);
    expect(said("misal pav ek plate")).toEqual(["1 Misal Pav"]);
  });
  it("Hindi", () => {
    expect(said("दो कोल्ड कॉफी और तीन स्वीट लस्सी")).toEqual(["2 Cold Coffee", "3 Sweet Lassi"]);
  });
  it("spellings the phone writes differently", () => {
    expect(said("2 panir tika 3 batar nan")).toEqual(["2 Paneer Tikka", "3 Butter Naan"]);
    expect(said("व्हेज फ्राईड राईस दोन, व्हेज मंचुरियन एक")).toEqual(["2 Veg Fried Rice", "1 Veg Manchurian"]);
  });
  it("misal is not masala", () => {
    expect(said("ek misal pav")).toEqual(["1 Misal Pav"]);
    expect(parseOrder("2 masala dosa", menu)[0].item.id).toBe("md");
  });
  it("shows what it didn't understand", () => {
    expect(unmatchedWords("दोन पनीर टिक्का आणि एक पिझ्झा", menu)).toEqual(["pizza"].map(() => toLatin("पिझ्झा")));
  });
});
