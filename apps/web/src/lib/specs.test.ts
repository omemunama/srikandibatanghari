import { describe, expect, it } from "vitest";
import { parseSpecs } from "./specs";

describe("parseSpecs", () => {
  it("returns no rows for empty text", () => {
    expect(parseSpecs(null)).toEqual([]);
    expect(parseSpecs("")).toEqual([]);
    expect(parseSpecs(" \n \r\n ")).toEqual([]);
  });

  it("splits Label: value lines into rows (CRLF too)", () => {
    expect(parseSpecs("Kapasitas: 30 ton\r\nMesin:  Weichai \n")).toEqual([
      { label: "Kapasitas", value: "30 ton" },
      { label: "Mesin", value: "Weichai" },
    ]);
  });

  it("keeps other lines as plain text", () => {
    expect(parseSpecs("Unit siap operasi\nPanjang: 300 ft")).toEqual([
      { label: null, value: "Unit siap operasi" },
      { label: "Panjang", value: "300 ft" },
    ]);
  });

  it("does not treat a URL, a time or a trailing colon as a label", () => {
    expect(parseSpecs("https://example.com/a")).toEqual([{ label: null, value: "https://example.com/a" }]);
    expect(parseSpecs("08:00")).toEqual([{ label: null, value: "08:00" }]);
    expect(parseSpecs("Catatan:")).toEqual([{ label: null, value: "Catatan:" }]);
  });

  it("only splits on the first colon", () => {
    expect(parseSpecs("Jam operasi: 08:00-17:00")).toEqual([{ label: "Jam operasi", value: "08:00-17:00" }]);
  });

  it("does not take an over-long first part as a label", () => {
    const long = "a".repeat(61);
    expect(parseSpecs(`${long}: b`)).toEqual([{ label: null, value: `${long}: b` }]);
  });
});
