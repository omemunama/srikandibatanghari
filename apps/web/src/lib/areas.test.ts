import type { AreaView } from "@sbi/core";
import { describe, expect, it } from "vitest";
import { areaDetail } from "./areas";

const area = (over: Partial<AreaView>): AreaView => ({ id: 1, sortOrder: 0, name: "X", province: null, kind: "city", ...over }) as AreaView;

describe("areaDetail (secondary line of an area card)", () => {
  it("shows the kind alone when there is no province", () => {
    expect(areaDetail("id", area({ kind: "city" }))).toBe("Kota");
    expect(areaDetail("id", area({ kind: "port" }))).toBe("Pelabuhan");
    expect(areaDetail("en", area({ kind: "city" }))).toBe("City");
    expect(areaDetail("en", area({ kind: "port" }))).toBe("Port");
  });
  it("labels an island Pulau / Island", () => {
    expect(areaDetail("id", area({ kind: "island" }))).toBe("Pulau");
    expect(areaDetail("en", area({ kind: "island" }))).toBe("Island");
  });
  it("puts the province first, with the kind in lower case", () => {
    expect(areaDetail("id", area({ province: "Jambi", kind: "city" }))).toBe("Jambi, kota");
    expect(areaDetail("id", area({ province: "Kalimantan Selatan", kind: "port" }))).toBe("Kalimantan Selatan, pelabuhan");
    expect(areaDetail("en", area({ province: "Jambi", kind: "island" }))).toBe("Jambi, island");
  });
  it("ignores a blank province", () => {
    expect(areaDetail("id", area({ province: "  ", kind: "island" }))).toBe("Pulau");
  });
});
