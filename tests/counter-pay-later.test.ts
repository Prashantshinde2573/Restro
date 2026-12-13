import { describe, expect, it } from "vitest";
import { getOrders, orderActions } from "@/lib/live";

const line = (name: string, qty = 1) => ({ itemId: name, name, qty, price: 100, station: "kitchen" as const });

describe("counter QR, pay after the café accepts", () => {
  it("order → accept → paid early → kitchen still tracks it to ready and picked up", () => {
    const o = orderActions.add({ type: "takeaway", channel: "qr", customer: "Asha", lines: [line("Dosa", 2)], status: "new", createdAt: new Date().toISOString(), staff: "QR" });
    orderActions.setStatus(o.id, "accepted");
    orderActions.pay([o.id], [{ method: "upi", amount: 210 }], "Owner"); // what the owner's Charge does
    let x = getOrders().find((y) => y.id === o.id)!;
    expect(x.status).toBe("paid");
    expect(x.kitchenStatus).toBe("accepted"); // the guest still sees it cooking
    orderActions.setStatus(o.id, "ready");
    x = getOrders().find((y) => y.id === o.id)!;
    expect(x.status).toBe("paid");
    expect(x.kitchenStatus).toBe("ready"); // the "ready, collect it" alert keys off this
  });
});
