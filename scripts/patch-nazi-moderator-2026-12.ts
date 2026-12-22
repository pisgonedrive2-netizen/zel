/**
 * Nazi — Moderatör, $2000/ay, bordro Aralık 2026, 1 Ocak 2027 ödemesi.
 * npx tsx --env-file=.env.local scripts/patch-nazi-moderator-2026-12.ts
 */
import { getSupabaseAdmin } from "../src/lib/supabase/admin";
import { employeeToRow } from "../src/lib/db/mappers";
import type { Employee } from "@/store/store";

const EMPLOYEE_ID = "emp-nazi";
const DEC = "2026-12";

async function main() {
  const admin = getSupabaseAdmin();
  const { data: existing } = await admin.from("employees").select("id").eq("id", EMPLOYEE_ID).maybeSingle();

  const employee: Employee = {
    id: EMPLOYEE_ID,
    name: "Nazi",
    role: "Moderatör",
    department: "Moderasyon",
    baseSalary: 2000,
    rentSupport: 0,
    initialAdvance: 0,
    paymentDay: "1-5",
    payrollStartMonth: DEC,
    startDate: "2026-12-01",
    status: "active",
    walletAddress: "",
    avatar: "N",
    notes: "Aralık 2026 moderatör maaşı $2000 · 1 Ocak 2027 ödeme.",
    kind: "moderator",
  };

  if (existing) {
    const { error } = await admin.from("employees").update(employeeToRow(employee)).eq("id", EMPLOYEE_ID);
    if (error) throw error;
    console.log("employee updated");
  } else {
    const { error } = await admin.from("employees").insert(employeeToRow(employee));
    if (error) throw error;
    console.log("employee created");
  }

  const { calcNetPayable } = await import("../src/store/store");
  console.log("Aralık net ödenecek:", calcNetPayable(employee, DEC, [], [], []));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});