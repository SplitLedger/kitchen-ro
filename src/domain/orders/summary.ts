// Open orders share one shopping list.
// Need is the sum of each order's own materials. Attempts stay ceiled per dish per order.
// Drafts do not reserve stock. Confirmed open orders already took their lots, so reserved
// counts those allocations. Short is what is still missing after remaining stock and reserved stock.

import { lookupSummary, type PriceBook } from "@/domain/inventory/prices";

export type SummaryMaterial = {
  kind: "ingredient" | "kit";
  ingredientId: number | null;
  kitId: number | null;
  name: string;
  quantity: number;
};

export type SummaryAllocation = {
  ingredientId: number | null;
  kitId: number | null;
  quantity: number;
};

export type CombinedMaterial = {
  kind: "ingredient" | "kit";
  ingredientId: number | null;
  kitId: number | null;
  name: string;
  quantity: number;
  onHand: number;
  reserved: number;
  shortfall: number;
};

export type CatalogNames = {
  ingredients: ReadonlyMap<number, string>;
  kits: ReadonlyMap<number, string>;
};

export type CombinedListOrder = {
  title: string;
  statusLabel: string;
};

export type CombinedListInput = {
  orders: readonly CombinedListOrder[];
  materials: readonly CombinedMaterial[];
};

export function mergeOpenOrderMaterials(
  materials: readonly SummaryMaterial[],
  allocations: readonly SummaryAllocation[],
  prices: PriceBook,
  catalogNames: CatalogNames,
): CombinedMaterial[] {
  const reserved = reservedByItem(allocations);
  const merged = new Map<string, CombinedMaterial>();

  for (const material of materials) {
    const key = materialKey(material);
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, {
        kind: material.kind,
        ingredientId: material.ingredientId,
        kitId: material.kitId,
        name: displayName(material, catalogNames),
        quantity: material.quantity,
        onHand: 0,
        reserved: 0,
        shortfall: 0,
      });
      continue;
    }
    const quantity = existing.quantity + material.quantity;
    if (!Number.isSafeInteger(quantity)) {
      throw new Error("Combined quantity is too large.");
    }
    existing.quantity = quantity;
  }

  const rows = [...merged.values()].map((row) => {
    const catalogId = row.kind === "ingredient" ? row.ingredientId : row.kitId;
    const onHand = lookupSummary(prices, row.kind, catalogId)?.onHand ?? 0;
    const held = reserved.get(stockKey(row.kind, catalogId)) ?? 0;
    return {
      ...row,
      onHand,
      reserved: held,
      shortfall: Math.max(0, row.quantity - onHand - held),
    };
  });

  const ingredients = rows.filter((row) => row.kind === "ingredient").sort(compareMaterials);
  const kits = rows.filter((row) => row.kind === "kit").sort(compareMaterials);
  return [...ingredients, ...kits];
}

export function formatCombinedList(list: CombinedListInput): string {
  const lines = ["Combined shopping list", ""];
  if (list.orders.length === 0) {
    lines.push("No open orders.", "", "Nothing to gather yet.");
    return lines.join("\n");
  }

  lines.push("Open orders");
  for (const order of list.orders) {
    lines.push(`${order.title} · ${order.statusLabel}`);
  }
  lines.push("");
  if (list.materials.length === 0) {
    lines.push("Nothing to gather yet.");
    return lines.join("\n");
  }
  for (const material of list.materials) {
    lines.push(combinedMaterialLine(material));
  }
  return lines.join("\n");
}

function combinedMaterialLine(material: CombinedMaterial): string {
  const attempts = material.kind === "kit" ? " (total attempts)" : "";
  return `${material.quantity} ${material.name}${attempts} — need ${material.quantity}, on hand ${material.onHand}, reserved ${material.reserved}, short ${material.shortfall}`;
}

function materialKey(material: SummaryMaterial): string {
  const catalogId = material.kind === "ingredient" ? material.ingredientId : material.kitId;
  if (catalogId !== null) {
    return `${material.kind}:${catalogId}`;
  }
  return `${material.kind}:name:${material.name}`;
}

function stockKey(kind: "ingredient" | "kit", catalogId: number | null): string {
  return `${kind}:${catalogId ?? "none"}`;
}

function displayName(material: SummaryMaterial, catalogNames: CatalogNames): string {
  if (material.kind === "ingredient" && material.ingredientId !== null) {
    return catalogNames.ingredients.get(material.ingredientId) ?? material.name;
  }
  if (material.kind === "kit" && material.kitId !== null) {
    return catalogNames.kits.get(material.kitId) ?? material.name;
  }
  return material.name;
}

function reservedByItem(allocations: readonly SummaryAllocation[]): Map<string, number> {
  const reserved = new Map<string, number>();
  for (const allocation of allocations) {
    const kind = allocation.ingredientId !== null ? "ingredient" : "kit";
    const catalogId = allocation.ingredientId ?? allocation.kitId;
    if (catalogId === null) {
      continue;
    }
    const key = stockKey(kind, catalogId);
    const next = (reserved.get(key) ?? 0) + allocation.quantity;
    if (!Number.isSafeInteger(next)) {
      throw new Error("Combined quantity is too large.");
    }
    reserved.set(key, next);
  }
  return reserved;
}

function compareMaterials(left: CombinedMaterial, right: CombinedMaterial): number {
  const leftId = left.kind === "ingredient" ? left.ingredientId : left.kitId;
  const rightId = right.kind === "ingredient" ? right.ingredientId : right.kitId;
  return left.name.localeCompare(right.name, "en") || (leftId ?? 0) - (rightId ?? 0);
}
