import { describe, expect, it } from "vitest";
import { recipeUnitFor, recipeUnits, toRecipeUnit, toStockUnit } from "@/lib/units";
import { recipeCost } from "@/lib/stock-forecast";
import { getAllMenu as getMenu, menuActions } from "@/lib/live";
import type { MenuItem, StockItem } from "@/lib/types";

describe("recipe units", () => {
  it("a kg item can be typed in grams; it is stored in kg", () => {
    expect(recipeUnits("kg").map((u) => u.unit)).toEqual(["g", "kg"]);
    expect(toStockUnit(150, "kg", "g")).toBe(0.15);
    expect(toRecipeUnit(0.15, "kg", "g")).toBe(150);
    expect(toStockUnit(0.25, "kg", "kg")).toBe(0.25);
  });
  it("litres take ml, dozens take pieces, other units stay as they are", () => {
    expect(toStockUnit(200, "L", "ml")).toBe(0.2);
    expect(toStockUnit(2, "dozen", "pcs")).toBeCloseTo(2 / 12, 5);
    expect(recipeUnits("pcs")).toEqual([{ unit: "pcs", perStock: 1 }]);
    expect(toStockUnit(3, "pcs", "pcs")).toBe(3);
  });
  it("old recipes show small kg amounts in grams, big ones in kg; a picked unit is kept", () => {
    expect(recipeUnitFor("kg", undefined, 0.15)).toBe("g");
    expect(recipeUnitFor("kg", undefined, 0)).toBe("g");
    expect(recipeUnitFor("kg", undefined, 2)).toBe("kg");
    expect(recipeUnitFor("kg", "kg", 0.15)).toBe("kg");
    expect(recipeUnitFor("pcs", "g", 1)).toBe("pcs"); // a unit that doesn't fit is ignored
  });
  it("costing is unchanged: 150 g of ₹400/kg paneer costs ₹60", () => {
    const stock = [{ id: "s1", name: "Paneer", unit: "kg", stock: 5, par: 1, costPerUnit: 400, supplier: "" } as StockItem];
    expect(recipeCost([{ stockId: "s1", qty: toStockUnit(150, "kg", "g"), unit: "g" }], stock)).toBe(60);
  });
});

describe("delete several dishes", () => {
  it("removes exactly the picked dishes", () => {
    const base = { categoryId: "c1", cost: 0, diet: "veg", available: true, soldThisWeek: 0, prepMins: 5, station: "kitchen", hue: 1 } as const;
    const ids = ["bx1", "bx2", "bx3"];
    ids.forEach((id, i) => menuActions.add({ ...base, id, name: `Dish ${i}`, price: 100 } as MenuItem));
    const before = getMenu().length;
    expect(menuActions.removeMany(["bx1", "bx3", "nope"])).toBe(2);
    expect(getMenu().length).toBe(before - 2);
    expect(getMenu().some((m) => m.id === "bx2")).toBe(true);
    expect(menuActions.removeMany([])).toBe(0);
  });
});
