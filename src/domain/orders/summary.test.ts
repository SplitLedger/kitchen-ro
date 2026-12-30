import { expect, test } from "vitest";
import { emptyPriceBook, type LotPriceSummary, type PriceBook } from "@/domain/inventory/prices";
import {
  formatCombinedList,
  mergeOpenOrderMaterials,
  type CatalogNames,
  type CombinedMaterial,
} from "./summary";

const names: CatalogNames = {
  ingredients: new Map([
    [10, "Carrot"],
    [11, "Salt"],
  ]),
  kits: new Map([[1, "Outdoor Cooking Kit"]]),
};

function prices(onHand: {
  ingredient?: Record<number, number>;
  kit?: Record<number, number>;
}): PriceBook {
  const ingredients: Record<number, LotPriceSummary> = {};
  const kits: Record<number, LotPriceSummary> = {};
  for (const [id, quantity] of Object.entries(onHand.ingredient ?? {})) {
    ingredients[Number(id)] = summary(quantity);
  }
  for (const [id, quantity] of Object.entries(onHand.kit ?? {})) {
    kits[Number(id)] = summary(quantity);
  }
  return { ingredients, kits };
}

function summary(onHand: number) {
  return { onHand, minimum: 1, average: 1, maximum: 1 };
}

test("two orders sharing an ingredient sum quantities", () => {
  const merged = mergeOpenOrderMaterials(
    [
      { kind: "ingredient", ingredientId: 10, kitId: null, name: "Carrot", quantity: 4 },
      { kind: "ingredient", ingredientId: 10, kitId: null, name: "Carrot", quantity: 3 },
    ],
    [],
    prices({ ingredient: { 10: 20 } }),
    names,
  );

  expect(merged).toEqual([
    {
      kind: "ingredient",
      ingredientId: 10,
      kitId: null,
      name: "Carrot",
      quantity: 7,
      onHand: 20,
      reserved: 0,
      shortfall: 0,
    },
  ]);
});

test("kits stay separate from ingredients with the same name", () => {
  const merged = mergeOpenOrderMaterials(
    [
      { kind: "ingredient", ingredientId: 10, kitId: null, name: "Carrot", quantity: 2 },
      { kind: "kit", ingredientId: null, kitId: 1, name: "Carrot", quantity: 5 },
    ],
    [],
    prices({ ingredient: { 10: 2 }, kit: { 1: 5 } }),
    {
      ingredients: new Map([[10, "Carrot"]]),
      kits: new Map([[1, "Carrot"]]),
    },
  );

  expect(merged.map((row) => [row.kind, row.name, row.quantity])).toEqual([
    ["ingredient", "Carrot", 2],
    ["kit", "Carrot", 5],
  ]);
});

test("shortfall counts reserved confirmed stock", () => {
  const merged = mergeOpenOrderMaterials(
    [
      { kind: "ingredient", ingredientId: 10, kitId: null, name: "Carrot", quantity: 10 },
      { kind: "kit", ingredientId: null, kitId: 1, name: "Outdoor Cooking Kit", quantity: 4 },
    ],
    [
      { ingredientId: 10, kitId: null, quantity: 6 },
      { ingredientId: null, kitId: 1, quantity: 4 },
    ],
    prices({ ingredient: { 10: 3 }, kit: { 1: 0 } }),
    names,
  );

  expect(merged).toEqual([
    {
      kind: "ingredient",
      ingredientId: 10,
      kitId: null,
      name: "Carrot",
      quantity: 10,
      onHand: 3,
      reserved: 6,
      shortfall: 1,
    },
    {
      kind: "kit",
      ingredientId: null,
      kitId: 1,
      name: "Outdoor Cooking Kit",
      quantity: 4,
      onHand: 0,
      reserved: 4,
      shortfall: 0,
    },
  ]);
});

test("null catalog ids still merge by name", () => {
  const merged = mergeOpenOrderMaterials(
    [
      { kind: "ingredient", ingredientId: null, kitId: null, name: "Old Herb", quantity: 2 },
      { kind: "ingredient", ingredientId: null, kitId: null, name: "Old Herb", quantity: 5 },
      { kind: "kit", ingredientId: null, kitId: null, name: "Old Kit", quantity: 1 },
      { kind: "kit", ingredientId: null, kitId: null, name: "Old Kit", quantity: 3 },
    ],
    [],
    emptyPriceBook(),
    names,
  );

  expect(merged).toEqual([
    {
      kind: "ingredient",
      ingredientId: null,
      kitId: null,
      name: "Old Herb",
      quantity: 7,
      onHand: 0,
      reserved: 0,
      shortfall: 7,
    },
    {
      kind: "kit",
      ingredientId: null,
      kitId: null,
      name: "Old Kit",
      quantity: 4,
      onHand: 0,
      reserved: 0,
      shortfall: 4,
    },
  ]);
});

test("combined list text includes orders, stock columns, kit attempts, and the empty sentence", () => {
  const materials: CombinedMaterial[] = [
    {
      kind: "ingredient",
      ingredientId: 10,
      kitId: null,
      name: "Carrot",
      quantity: 7,
      onHand: 3,
      reserved: 2,
      shortfall: 2,
    },
    {
      kind: "kit",
      ingredientId: null,
      kitId: 1,
      name: "Outdoor Cooking Kit",
      quantity: 8,
      onHand: 0,
      reserved: 8,
      shortfall: 0,
    },
  ];

  expect(
    formatCombinedList({
      orders: [
        { title: "Renan", statusLabel: "Draft" },
        { title: "Alex", statusLabel: "Confirmed" },
      ],
      materials,
    }),
  ).toBe(
    [
      "Combined shopping list",
      "",
      "Open orders",
      "Renan · Draft",
      "Alex · Confirmed",
      "",
      "7 Carrot — need 7, on hand 3, reserved 2, short 2",
      "8 Outdoor Cooking Kit (total attempts) — need 8, on hand 0, reserved 8, short 0",
    ].join("\n"),
  );

  expect(formatCombinedList({ orders: [], materials: [] })).toBe(
    ["Combined shopping list", "", "No open orders.", "", "Nothing to gather yet."].join("\n"),
  );
  expect(
    formatCombinedList({
      orders: [{ title: "Renan", statusLabel: "Draft" }],
      materials: [],
    }),
  ).toContain("Nothing to gather yet.");
});
