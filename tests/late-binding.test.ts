import { describe, expect, it } from "vitest";
import { createStore, remoteBindings, setLateBindingHook } from "@/lib/store";

describe("cloud lists created late", () => {
  it("tell the cloud so they get loaded too", () => {
    const seen: string[] = [];
    setLateBindingHook((b) => seen.push(b.key));
    createStore<unknown[]>([], "lateListForTest", { kind: "collection", coll: "late_list_for_test" });
    createStore<number>(0, "deviceOnlyForTest"); // not a cloud list
    setLateBindingHook(null);
    expect(seen).toEqual(["lateListForTest"]);
    expect(remoteBindings.some((b) => b.key === "lateListForTest")).toBe(true);
  });
});
