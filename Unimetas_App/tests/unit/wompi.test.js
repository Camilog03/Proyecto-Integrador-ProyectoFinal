import { describe, it, expect } from "vitest";
import { integritySignature, verifyEventChecksum, sha256Hex } from "../../supabase/functions/_shared/wompi.js";

describe("Wompi", () => {
  it("firma de integridad igual al ejemplo de la documentación oficial", async () => {
    // Ejemplo publicado en docs.wompi.co (widget-checkout-web)
    const firma = await integritySignature("sk8-438k4-xmxm392-sn2m", 2490000, "COP", "prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6");
    expect(firma).toBe("37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5");
  });

  const secreto = "test_events_prueba";
  const base = (checksum) => ({
    event: "transaction.updated",
    data: { transaction: { id: "1234-1610641025-49201", status: "APPROVED", amount_in_cents: 990000, reference: "UM-1" } },
    signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum },
    timestamp: 1530291411,
  });

  it("acepta un evento con checksum correcto y rechaza uno alterado", async () => {
    const ok = await sha256Hex("1234-1610641025-49201APPROVED990000" + "1530291411" + secreto);
    expect(await verifyEventChecksum(base(ok.toUpperCase()), secreto)).toBe(true);
    const alterado = base(ok);
    alterado.data.transaction.amount_in_cents = 100;
    expect(await verifyEventChecksum(alterado, secreto)).toBe(false);
    expect(await verifyEventChecksum(base(ok), "otro_secreto")).toBe(false);
  });

  it("rechaza eventos sin firma", async () => {
    expect(await verifyEventChecksum({ event: "transaction.updated", data: {} }, secreto)).toBe(false);
    expect(await verifyEventChecksum(null, secreto)).toBe(false);
  });
});
