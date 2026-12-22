/**
 * Nazi moderatör panel kullanıcısı.
 * npx tsx --env-file=.env.local scripts/patch-nazi-user.ts
 */
import { getSupabaseAdmin } from "../src/lib/supabase/admin";
import { upsertAppUser } from "../src/lib/db/upsert-app-user";
import type { AppUser } from "@/store/auth";

const USER_ID = "u-nazi";
const USERNAME = "nazi";
const PIN = "nazi2026";
const EMPLOYEE_ID = "emp-nazi";

async function main() {
  const admin = getSupabaseAdmin();
  const { data: emp } = await admin.from("employees").select("id,name").eq("id", EMPLOYEE_ID).maybeSingle();
  if (!emp) throw new Error("emp-nazi bulunamadı — önce patch-nazi-moderator-2026-12.ts çalıştırın");

  const user: AppUser = {
    id: USER_ID,
    username: USERNAME,
    pin: "",
    name: "Nazi",
    role: "streamer",
    employeeId: EMPLOYEE_ID,
    avatar: "N",
    active: true,
  };
  await upsertAppUser(user, PIN);
  console.log("app_user ready:", USERNAME, "pin:", PIN, "employee:", EMPLOYEE_ID);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
