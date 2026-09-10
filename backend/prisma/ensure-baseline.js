/**
 * เตรียมฐานข้อมูลที่ถูกสร้างด้วย `prisma db push` ให้ใช้ระบบ migration ต่อได้
 *
 * ที่มา: ฐานข้อมูล production ถูกสร้างด้วย db push ซึ่งไม่สร้างตาราง `_prisma_migrations`
 * พอเปลี่ยนมาใช้ `prisma migrate deploy` ตอน deploy จึงหยุดด้วย P3005
 * ("The database schema is not empty") เพราะไม่รู้ว่า migration ไหนลงไปแล้ว
 *
 * สคริปต์นี้ทำงานเฉพาะกรณีนั้นกรณีเดียว: มีตารางอยู่แล้วแต่ยังไม่มีประวัติ migration
 * จะ "จด" ว่า migration ที่สร้างโครงสร้างเดิมนั้นลงไปแล้ว โดยไม่แตะ schema หรือข้อมูลใดๆ
 *
 * กรณีอื่นจะไม่ทำอะไรเลย:
 *   - ฐานข้อมูลว่างเปล่า (ติดตั้งใหม่)     -> ปล่อยให้ migrate deploy สร้างทุกอย่างตามปกติ
 *   - มีตาราง _prisma_migrations อยู่แล้ว -> ไม่ต้องทำอะไร รันซ้ำกี่ครั้งก็ปลอดภัย
 */

import { execFileSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// migration ที่ db push สร้างโครงสร้างไว้ให้ครบแล้ว จึงต้องข้ามไม่ให้รันซ้ำ
// ตรวจกับฐานข้อมูล production แล้วว่ามีครบทุกอย่างที่ห้าตัวนี้สร้าง
// (ตาราง Address, PaymentMethod และคอลัมน์ provider, role, resetToken, imageUrl, images, flavors)
const ALREADY_APPLIED = [
  "20260816104606_init",
  "20260816110443_add_user_provider",
  "20260816113149_add_addresses_payment_methods",
  "20260817084831_add_role_reset_image",
  "20260910130000_add_product_images_flavors",
];

async function tableExists(name) {
  const rows = await prisma.$queryRaw`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = ${name}
    LIMIT 1
  `;
  return rows.length > 0;
}

async function main() {
  const hasHistory = await tableExists("_prisma_migrations");
  if (hasHistory) {
    console.log("Migration history present, nothing to baseline.");
    return;
  }

  // ไม่มีทั้งประวัติและตาราง = ฐานข้อมูลใหม่เอี่ยม ปล่อยให้ migrate deploy ทำงานตามปกติ
  const hasSchema = await tableExists("Product");
  if (!hasSchema) {
    console.log("Empty database, migrations will create everything.");
    return;
  }

  console.log("Database was created with db push. Recording existing migrations as applied:");
  for (const name of ALREADY_APPLIED) {
    execFileSync("npx", ["prisma", "migrate", "resolve", "--applied", name], {
      stdio: "inherit",
      env: process.env,
      shell: true,
    });
  }
  console.log("Baseline complete.");
}

main()
  .catch((err) => {
    console.error("Baseline failed:", err.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
