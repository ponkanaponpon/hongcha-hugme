/**
 * ตั้งรหัสผ่านใหม่ให้บัญชีแอดมิน ใช้ตอนลืมรหัสผ่านแอดมิน
 * (seed ไม่เขียนทับรหัสผ่านของบัญชีที่มีอยู่แล้ว และหน้าลืมรหัสผ่านไม่ออกลิงก์ให้บัญชีแอดมิน)
 *
 * วิธีใช้ (รันในโฟลเดอร์ backend):
 *   node scripts/reset-admin-password.js <อีเมลแอดมิน>              ระบบจะถามรหัสใหม่โดยไม่แสดงบนจอ
 *   node scripts/reset-admin-password.js <อีเมลแอดมิน> <รหัสใหม่>   ใส่รหัสในคำสั่งเลย (รหัสจะค้างในประวัติคำสั่ง)
 *
 * ถ้ารันด้วย Docker:
 *   docker compose exec backend node scripts/reset-admin-password.js <อีเมลแอดมิน>
 */

import "dotenv/config";
import readline from "node:readline";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

// เท่ากับเกณฑ์ของ ADMIN_PASSWORD ใน seed
const MIN_ADMIN_PASSWORD_LENGTH = 12;

const USAGE = "วิธีใช้: node scripts/reset-admin-password.js <อีเมลแอดมิน> [รหัสผ่านใหม่]";

class UsageError extends Error {}

/** ถามรหัสผ่านโดยไม่แสดงตัวอักษรที่พิมพ์ */
function askHidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let muted = false;
    rl._writeToOutput = (text) => {
      if (!muted) rl.output.write(text);
    };
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
    muted = true;
  });
}

async function readNewPassword(fromArgs) {
  if (fromArgs !== undefined) return fromArgs;

  if (!process.stdin.isTTY) {
    throw new UsageError(
      "ถามรหัสผ่านในหน้าต่างนี้ไม่ได้ กรุณาใส่รหัสผ่านใหม่ต่อท้ายคำสั่ง หรือรันใน Command Prompt / PowerShell\n" + USAGE
    );
  }

  const first = await askHidden("รหัสผ่านใหม่: ");
  const second = await askHidden("พิมพ์รหัสผ่านใหม่อีกครั้ง: ");
  if (first !== second) {
    throw new UsageError("รหัสผ่านสองครั้งไม่ตรงกัน ยังไม่ได้เปลี่ยนรหัสผ่าน");
  }
  return first;
}

/** หาบัญชีแบบไม่สนตัวพิมพ์ ถ้าเจอหลายบัญชี (บัญชีเก่าที่อีเมลต่างกันแค่ตัวพิมพ์) ต้องพิมพ์ให้ตรงตัว */
async function findAccount(prisma, rawEmail) {
  const typed = rawEmail.trim();
  const matches = await prisma.user.findMany({
    where: { email: { equals: typed.toLowerCase(), mode: "insensitive" } },
  });

  if (matches.length === 0) {
    throw new UsageError(`ไม่พบบัญชีอีเมล ${typed}`);
  }
  if (matches.length === 1) return matches[0];

  const exact = matches.find((user) => user.email === typed);
  if (exact) return exact;
  throw new UsageError(
    `พบหลายบัญชีที่อีเมลต่างกันแค่ตัวพิมพ์ กรุณาพิมพ์อีเมลให้ตรงตัว:\n${matches.map((u) => `  ${u.email}`).join("\n")}`
  );
}

async function main(prisma) {
  const [email, passwordArg] = process.argv.slice(2);
  if (!email) throw new UsageError(USAGE);

  const user = await findAccount(prisma, email);
  if (user.role !== "admin") {
    throw new UsageError(
      `${user.email} ไม่ใช่บัญชีแอดมิน สคริปต์นี้เปลี่ยนรหัสผ่านได้เฉพาะบัญชีแอดมิน\n` +
        "ถ้าต้องการให้บัญชีนี้เป็นแอดมิน ให้แอดมินคนอื่นเปลี่ยนบทบาทในแผงควบคุม"
    );
  }

  const password = await readNewPassword(passwordArg);
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    throw new UsageError(`รหัสผ่านแอดมินต้องมีอย่างน้อย ${MIN_ADMIN_PASSWORD_LENGTH} ตัวอักษร ยังไม่ได้เปลี่ยนรหัสผ่าน`);
  }

  // ล้างลิงก์รีเซ็ตที่ค้างอยู่ด้วย ไม่ให้ใช้ลิงก์เก่าเปลี่ยนรหัสทับได้อีก
  await prisma.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(password, 10), resetToken: null, resetTokenExpiry: null },
  });

  console.log(`เปลี่ยนรหัสผ่านของ ${user.email} เรียบร้อยแล้ว`);
  if (!user.isActive) {
    console.log("หมายเหตุ: บัญชีนี้ถูกระงับอยู่ ยังเข้าสู่ระบบไม่ได้จนกว่าแอดมินคนอื่นจะเปิดใช้งานในแผงควบคุม");
  }
}

const prisma = new PrismaClient();
main(prisma)
  .catch((err) => {
    console.error(err instanceof UsageError ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
