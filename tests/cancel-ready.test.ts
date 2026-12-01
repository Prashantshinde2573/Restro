import { describe, expect, it } from "vitest";
import { billOf, getOrders, memberActions, orderActions, readyToServe, sessionActions } from "@/lib/live";
import type { Member } from "@/lib/access";

const line = (name: string, qty = 1) => ({ itemId: name, name, qty, price: 100, station: "kitchen" as const });
const member = (id: string, perms: Member["perms"], role: Member["role"] = "staff"): Member => ({ id, name: id, phone: "", role, title: "", outletIds: [], perms, active: true, hue: 0 });
const as = (m: Member) => {
  memberActions.save(m);
  sessionActions.setMember(m.id);
};
const order = (status: "new" | "accepted" | "preparing" = "accepted") =>
  orderActions.add({ type: "dine-in", channel: "pos", tableId: "T1", tableName: "T1", partyId: "A", lines: [line("Paneer Tikka"), line("Naan", 3)], status, createdAt: new Date().toISOString(), staff: "Raj" });
const get = (id: string) => getOrders().find((o) => o.id === id)!;

describe("a dish ready before the rest", () => {
  it("shows as ready to serve while the order cooks, and goes once served", () => {
    const o = order("preparing");
    orderActions.toggleLine(o.id, 0);
    expect(readyToServe(get(o.id)).map((l) => l.name)).toEqual(["Paneer Tikka"]);
    orderActions.serveLines(o.id);
    expect(readyToServe(get(o.id))).toEqual([]);
    expect(get(o.id).lines[0].servedAt).toBeTruthy();
    // a served dish can't be unticked by mistake
    orderActions.toggleLine(o.id, 0);
    expect(get(o.id).lines[0].done).toBe(true);
  });
  it("untick takes the ready mark back", () => {
    const o = order("preparing");
    orderActions.toggleLine(o.id, 1);
    orderActions.toggleLine(o.id, 1);
    expect(get(o.id).lines[1].done).toBe(false);
    expect(get(o.id).lines[1].readyAt).toBeUndefined();
  });
  it("food done before an add-on is not 'ready to serve' again", async () => {
    const o = orderActions.add({ type: "dine-in", channel: "qr", tableId: "T7", tableName: "T7", partyId: "A", lines: [line("Dosa")], status: "served", createdAt: new Date().toISOString(), staff: "QR" });
    await orderActions.addOn(o.id, [line("Tea")]);
    expect(readyToServe(get(o.id))).toEqual([]);
  });
});

describe("cancel", () => {
  it("someone the owner trusts cancels one naan at once; the bill drops", () => {
    as(member("mgr", ["orders", "refund"]));
    const o = order();
    const before = billOf(get(o.id));
    expect(orderActions.cancel(o.id, { idx: 1, qty: 1, by: "mgr", reason: "Out of stock" })).toBe("done");
    const x = get(o.id);
    expect(x.lines[1].qty).toBe(2);
    expect(x.cancelledLines?.[0]).toMatchObject({ name: "Naan", qty: 1, by: "mgr", reason: "Out of stock" });
    expect(billOf(x)).toBeLessThan(before);
    expect(x.status).toBe("accepted");
  });
  it("staff without that permission ask; the approver says yes", () => {
    as(member("cap", ["orders"]));
    const o = order();
    expect(orderActions.cancel(o.id, { idx: 0, by: "cap" })).toBe("asked");
    expect(get(o.id).lines).toHaveLength(2);
    expect(get(o.id).cancelRequest?.line?.name).toBe("Paneer Tikka");
    as(member("own", [], "owner"));
    expect(orderActions.answerCancel(o.id, true, "own")).toBeNull();
    const x = get(o.id);
    expect(x.lines.map((l) => l.name)).toEqual(["Naan"]);
    expect(x.cancelledLines?.[0]).toMatchObject({ by: "cap", approvedBy: "own" });
    expect(x.cancelRequest).toBeUndefined();
  });
  it("'keep' leaves the order as it was", () => {
    as(member("cap2", ["orders"]));
    const o = order();
    orderActions.cancel(o.id, { by: "cap2" });
    orderActions.answerCancel(o.id, false, "own");
    expect(get(o.id).status).toBe("accepted");
    expect(get(o.id).cancelRequest).toBeUndefined();
  });
  it("the whole order, and the last dish, cancel the order", () => {
    as(member("own", [], "owner"));
    const a = order();
    orderActions.cancel(a.id, { by: "own", reason: "Wrong order" });
    expect(get(a.id)).toMatchObject({ status: "cancelled", cancelledName: "own", cancelReason: "Wrong order" });
    const b = orderActions.add({ type: "takeaway", channel: "pos", lines: [line("Tea", 2)], status: "accepted", createdAt: new Date().toISOString(), staff: "Raj" });
    orderActions.cancel(b.id, { idx: 0, qty: 2, by: "own" });
    expect(get(b.id).status).toBe("cancelled");
  });
  it("a new order (not accepted yet) anyone can cancel", () => {
    as(member("cap3", ["orders"]));
    const o = order("new");
    expect(orderActions.cancel(o.id, { by: "cap3" })).toBe("done");
  });
});
