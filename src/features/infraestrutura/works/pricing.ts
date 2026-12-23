import type { Params } from "../domain";
import { rowData } from "../forms";
const priceFields = [
  "label",
  "unit",
  "quantity",
  "unit_price",
  "discount",
  "freight",
];
export function priced(d: Params) {
  const lines = rowData(d, "price", priceFields);
  return { ...d, lines };
}
