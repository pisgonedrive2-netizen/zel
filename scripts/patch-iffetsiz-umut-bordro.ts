/**
 * İffetsiz Umut — yayıncı bordrosu (Aralık 2026).
 * İş başı: uçak 25 Kas → sonraki Pazartesi 1 Ara 2026. Maaş $10k, Aralık avans $6k → 1 Oca net $4k.
 * npx tsx --env-file=.env.local scripts/patch-iffetsiz-umut-bordro.ts
 */
import { getSupabaseAdmin } from "../src/lib/supabase/admin";
import { employeeToRow, salaryExtraToRow } from "../src/lib/db/mappers";
import { upsertAppUser } from "../src/lib/db/upsert-app-user";
import type { Employee, SalaryExtra } from "@/store/store";
import type { AppUser } from "@/store/auth";

const EMPLOYEE_ID = "emp-iffetsiz-umut";
const USER_ID = "u-iffetsiz-umut";
const USERNAME = "iffetsizumut";
const DEC = "2026-12";
const INITIAL_ADVANCE = 6000;
const DEC_ADVANCE_CUT = 6000;

async function main() {
  const admin = getSupabaseAdmin();
  const { data: existing } = await admin.from("employees").select("id").eq("id", EMPLOYEE_ID).maybeSingle();

  const employee: Employee = {
    id: EMPLOYEE_ID,
    name: "İffetsiz Umut",
    role: "Yayıncı",
    department: "Yayın",
    baseSalary: 10000,
    rentSupport: 0,
    initialAdvance: INITIAL_ADVANCE,
    paymentDay: "1-5",
    payrollStartMonth: DEC,
    startDate: "2026-12-01",
    status: "active",
    walletAddress: "",
    avatar: "U",
    notes:
      "Uçak bileti 25 Kas 2026; iş başı 1 Ara 2026 (Pazartesi). " +
      "Aralık 2026 nakit avans toplam $6000 (kasadan $5000 + $1000 — kayıt). " +
      "1 Ocak 2027 ödemesi: net $4000 ($10.000 − $6.000).",
    kind: "streamer",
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

  const extra: SalaryExtra = {
    id: "se-umut-adv-2026-12",
    employeeId: EMPLOYEE_ID,
    month: DEC,
    amount: DEC_ADVANCE_CUT,
    description: "Aralık avans mahsubu · nakit $6000 · 1 Ocak net $4000",
    type: "deduction",
  };
  const { error: seErr } = await admin
    .from("salary_extras")
    .upsert(salaryExtraToRow(extra), { onConflict: "id" });
  if (seErr) throw seErr;

  const { data: userRow } = await admin.from("app_users").select("id").eq("id", USER_ID).maybeSingle();
  if (!userRow) {
    const newUser: AppUser = {
      id: USER_ID,
      username: USERNAME,
      pin: "",
      name: "İffetsiz Umut",
      role: "streamer",
      employeeId: EMPLOYEE_ID,
      avatar: "U",
      active: true,
    };
    const plainPin = "umut2026";
    await upsertAppUser(newUser, plainPin);
    console.log("app_user created:", USERNAME, "pin:", plainPin);
  } else {
    await admin.from("app_users").update({ employee_id: EMPLOYEE_ID, active: true }).eq("id", USER_ID);
    console.log("app_user linked");
  }

  const { calcNetPayable, calcOpenAdvanceBalance, calcPayrollPayoutDue } = await import("../src/store/store");
  const { data: extras } = await admin.from("salary_extras").select("*");
  const { salaryExtraFromRow } = await import("../src/lib/db/mappers");
  const se = (extras ?? []).map((r) => salaryExtraFromRow(r as Record<string, unknown>));
  console.log("Aralık net ödenecek:", calcNetPayable(employee, DEC, [], se, []));
  console.log("Aralık hakediş (toplam):", calcPayrollPayoutDue(employee, DEC, [], se, [], []));
  console.log("Açık avans (Aralık sonu):", calcOpenAdvanceBalance(employee, DEC, se));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});