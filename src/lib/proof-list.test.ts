import { describe, expect, it } from "vitest";
import { appendProofs, isProofImage, parseProofInput, parseProofs, proofHref, removeProof, serializeProofs } from "./proof-list";
import { sanitizeKasaICexpProof } from "./kasa-proof";

describe("proof-list", () => {
  it("tek kanıtı aynen korur", () => {
    expect(serializeProofs(parseProofs("https://a.test/1.png"))).toBe("https://a.test/1.png");
    expect(parseProofs(undefined)).toEqual([]);
  });
  it("ekler, tekrarları atar ve kaldırır", () => {
    const v = appendProofs("https://a.test/1.png", ["https://a.test/2.png", "https://a.test/1.png"]);
    expect(parseProofs(v)).toHaveLength(2);
    expect(removeProof(v, "https://a.test/1.png")).toBe("https://a.test/2.png");
  });
  it("yapıştırılan çoklu URL'leri ayırır, serbest metni bölmez", () => {
    expect(parseProofInput("https://a.test/1 https://a.test/2")).toHaveLength(2);
    expect(parseProofInput("elden ödendi")).toEqual(["elden ödendi"]);
  });
  it("türleri tanır", () => {
    expect(isProofImage("https://x.supabase.co/storage/v1/object/public/proofs/a")).toBe(true);
    expect(isProofImage("https://tronscan.org/#/transaction/abc")).toBe(false);
    expect(proofHref("javascript:alert(1)")).toBeNull();
  });
  it("ICEXP etiketini ayırırken diğer kanıtları korur", () => {
    expect(sanitizeKasaICexpProof({ proof: "[ICEXP:abc]\nhttps://a.test/1.png", notes: "" })).toEqual({
      proof: "https://a.test/1.png",
      notes: "[ICEXP:abc]",
    });
  });
});
