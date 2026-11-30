// Recipe units: a stock item is kept in one unit (Paneer in kg), but a recipe is easier in a
// smaller one (150 g a plate). The recipe still stores the amount in the stock item's unit,
// so stock keeps going down exactly as before; only the way it is typed and shown changes.

/** The units a recipe can use for a stock item, each with how much of the stock unit one of it is. */
export function recipeUnits(stockUnit: string): { unit: string; perStock: number }[] {
  switch (stockUnit) {
    case "kg": return [{ unit: "g", perStock: 0.001 }, { unit: "kg", perStock: 1 }];
    case "g": return [{ unit: "g", perStock: 1 }, { unit: "kg", perStock: 1000 }];
    case "L": return [{ unit: "ml", perStock: 0.001 }, { unit: "L", perStock: 1 }];
    case "ml": return [{ unit: "ml", perStock: 1 }, { unit: "L", perStock: 1000 }];
    case "dozen": return [{ unit: "pcs", perStock: 1 / 12 }, { unit: "dozen", perStock: 1 }];
    default: return [{ unit: stockUnit, perStock: 1 }];
  }
}

/** The unit to show a recipe line in: the one picked before, else grams / ml for small amounts of kg / L. */
export function recipeUnitFor(stockUnit: string, picked: string | undefined, qty: number): string {
  const units = recipeUnits(stockUnit);
  if (picked && units.some((u) => u.unit === picked)) return picked;
  if (units.length > 1 && units[0].perStock < 1 && (qty === 0 || qty < 1)) return units[0].unit; // 0.15 kg → 150 g
  return stockUnit;
}

const factor = (stockUnit: string, unit: string) => recipeUnits(stockUnit).find((u) => u.unit === unit)?.perStock ?? 1;
/** Amount in the stock unit → amount in the recipe unit (rounded for showing). */
export const toRecipeUnit = (qty: number, stockUnit: string, unit: string) => Math.round((qty / factor(stockUnit, unit)) * 1000) / 1000;
/** Amount typed in the recipe unit → amount in the stock unit (what is stored and taken off stock). */
export const toStockUnit = (n: number, stockUnit: string, unit: string) => Math.round(n * factor(stockUnit, unit) * 1e6) / 1e6;
