/**
 * Ponpon — 9 Kas 2026 vize/dil okulu/yol: toplam $3000 kasa, $1500 şirket + $1500 personel avansı.
 * Açık avans (Kasım kesintisi öncesi) $3500; Kasım $400 kesinti → kalan $3100.
 * npx tsx --env-file=.env.local scripts/patch-ponpon-kasim-2026-adv.ts
 */
import { getSupabaseAdmin } from "../src/lib/supabase/admin";
import { employeeFromRow, employeeToRow, salaryExtraFromRow, salaryExtraToRow } from "../src/lib/db/mappers";
import {
  encodeAdvanceOverrideInNotes,
  encodeAdvancePlanInNotes,
  propagateAdvanceCutsForEmployee,
  resolveAdvancePlan,
} from "../src/lib/advance-repay";

const PONPON_ID = "c5fba5c8-a7ec-49be-84a5-31b10bb08309";
const PONPON_ADVANCE_CE_ID = "71587f17-a723-4a2e-bfeb-f1970080c3b5";
const EKIM = "2026-10";
const KASIM = "2026-11";
const ARALIK = "2026-12";
const EKIM_CUT = 400;
const KASIM_CUT = 400;
const ARALIK_CUT = 400;
/** $2500 açılış + Kas 2026 $1500 personel avansı (kasanın $3000’lik kısmının yarısı) */
const INITIAL_ADVANCE = 4000;

const KASIM_ADVANCE_NOTE =
  "Kasım 2026 (9 Kas): Lokasyon bazlı oturum / vize — dil okulu ve yolculuk. Kasa çıkışı $3000; $1500 şirket, $1500 personel avansı. Ekim sonu açık $2000 → $3500.";

function refreshPonponAdvanceNote(notes: string | undefined): string {
  let n = String(notes ?? "");
  n = n.replace(/Kasım 2026[^\n]*(\n|$)/g, "");
  n = n.replace(/\n{3,}/g, "\n\n").trim();
  return [n, KASIM_ADVANCE_NOTE].filter(Boolean).join("\n\n");
}

async function main() {
  const { data: row, error: empErr } = await getSupabaseAdmin()
    .from("employees")
    .select("*")
    .eq("id", PONPON_ID)
    .maybeSingle();
  if (empErr) throw empErr;
  if (!row) throw new Error("Ponpon employee not found");

  let emp = employeeFromRow(row as Record<string, unknown>);
  const plan = resolveAdvancePlan(emp);
  if (!plan) throw new Error("Ponpon advance plan missing");

  let notes = refreshPonponAdvanceNote(emp.notes);
  notes = encodeAdvancePlanInNotes(notes, plan.cut, plan.start);
  notes = encodeAdvanceOverrideInNotes(notes, EKIM, EKIM_CUT);
  notes = encodeAdvanceOverrideInNotes(notes, KASIM, KASIM_CUT);
  notes = encodeAdvanceOverrideInNotes(notes, ARALIK, ARALIK_CUT);

  emp = { ...emp, initialAdvance: INITIAL_ADVANCE, notes };
  const patch = employeeToRow(emp);
  const { error: upErr } = await getSupabaseAdmin().from("employees").update(patch).eq("id", PONPON_ID);
  if (upErr) throw upErr;

  const { error: ceErr } = await getSupabaseAdmin()
    .from("content_expenses")
    .update({
      employee_id: PONPON_ID,
      amount_usd: 3000,
      description:
        "Vize işlemleri (lokasyon oturum): dil okulu ve yolculuk — kasa $3000 (şirket $1500 + Ponpon avansı $1500)",
      notes:
        "Kasa toplam $3000. Şirket payı $1500 bordro/avans bakiyesine eklenmez; personel avansı $1500 (initialAdvance).",
      category: "Diğer",
    })
    .eq("id", PONPON_ADVANCE_CE_ID);
  if (ceErr) throw ceErr;

  const { data: extraRows, error: exErr } = await getSupabaseAdmin()
    .from("salary_extras")
    .select("*")
    .eq("employee_id", PONPON_ID);
  if (exErr) throw exErr;
  const extras = (extraRows ?? []).map((r) => salaryExtraFromRow(r as Record<string, unknown>));

  const horizon = "2028-06";
  const next = propagateAdvanceCutsForEmployee(extras, emp, horizon);
  const before = new Map(extras.map((e) => [e.id, e]));

  let upserts = 0;
  for (const e of next) {
    const prev = before.get(e.id);
    if (!prev || prev.amount !== e.amount || prev.description !== e.description) {
      const { error } = await getSupabaseAdmin()
        .from("salary_extras")
        .upsert(salaryExtraToRow(e), { onConflict: "id" });
      if (error) throw error;
      upserts += 1;
    }
  }

  const { calcNetPayable, calcOpenAdvanceBalance } = await import("../src/store/store");

  const openBeforeKasimCut = calcOpenAdvanceBalance(emp, "2026-10", next);
  const openAfterKasimCut = calcOpenAdvanceBalance(emp, KASIM, next);
  const nov = next.find((e) => e.month === KASIM && e.type === "deduction" && /avans/i.test(e.description));
  const dec = next.find((e) => e.month === ARALIK && e.type === "deduction" && /avans/i.test(e.description));

  console.log("initialAdvance (açılış bakiyesi):", INITIAL_ADVANCE);
  console.log("açık avans (Ekim sonu / Kas kesinti öncesi):", openBeforeKasimCut);
  console.log("Kasım kesinti:", nov?.amount, nov?.description);
  console.log("açık avans (Kasım kesinti sonrası):", openAfterKasimCut);
  console.log("Kasım net ödenecek:", calcNetPayable(emp, KASIM, [], next));
  console.log("Aralık kesinti:", dec?.amount, dec?.description);
  console.log("açık avans (Aralık kesinti sonrası):", calcOpenAdvanceBalance(emp, ARALIK, next));
  console.log("salary_extras upserted:", upserts);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});