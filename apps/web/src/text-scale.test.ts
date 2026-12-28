import { expect, test, vi } from "vitest";

vi.stubGlobal("addEventListener", () => {});

// Loaded once the test's page hears storage changes, which the settings kept on this device do.
const { textFactors, textSize } = await import("./text-scale");

test("following the system keeps the WebView's zoom and adds no font scaling", () => {
  expect(textFactors("system", 1.3)).toEqual({ scale: 1.3, font: 1 });
});

test("a text size handed over by the app scales the page's own fonts", () => {
  expect(textFactors("system", 1, 1.3)).toEqual({ scale: 1.3, font: 1.3 });
});

test("a chosen text size is the effective factor; the WebView's zoom is made up for in font sizes", () => {
  expect(textFactors("large", 1)).toEqual({ scale: 1.15, font: 1.15 });
  expect(textFactors("large", 1.3).scale).toBeCloseTo(1.15);
  expect(textFactors("large", 1.3).font).toBeCloseTo(1.15 / 1.3);
  expect(textFactors("small", 1, 1.5)).toEqual({ scale: 0.88, font: 0.88 });
});

test("a value this version does not know follows the system", () => {
  localStorage.setItem("getdone.textSize", "huge");
  expect(textSize()).toBe("system");
  localStorage.removeItem("getdone.textSize");
});
