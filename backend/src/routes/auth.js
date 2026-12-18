import { Router } from "express";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

const SUSPENDED_MESSAGE = "บัญชีนี้ถูกระงับการใช้งาน";

// โหมดจำลอง forgot-password (แสดงลิงก์รีเซ็ตในหน้าเว็บแทนการส่งอีเมลจริง)
// ต้องเปิดด้วย env เท่านั้น และ default = ปิด เพื่อไม่ให้ production เผลอเปิดค้างไว้
// เดิมใช้ allowlist hardcode ซึ่งมีบัญชีแอดมินอยู่ด้วย ทำให้ใครก็ขอ token ของแอดมินไปยึดบัญชีได้
const DEMO_REVEAL_RESET_TOKEN = process.env.DEMO_REVEAL_RESET_TOKEN === "true";

// อีเมลบัญชีทดลองที่ยอมให้โหมดจำลองเปิดเผย token ได้ (ยังต้องเปิด DEMO_REVEAL_RESET_TOKEN ด้วย)
// ห้ามใส่บัญชีที่มีสิทธิ์แอดมินเด็ดขาด — มี guard เช็ค role ซ้ำอีกชั้นในตัว handler
const DEMO_RESET_ALLOWLIST = new Set(
  (process.env.DEMO_RESET_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
);

/** อีเมลไม่สนตัวพิมพ์เล็ก/ใหญ่ จึงเก็บและค้นหาเป็นตัวพิมพ์เล็กเสมอ */
function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

/**
 * หาบัญชีจากอีเมลแบบไม่สนตัวพิมพ์
 * บัญชีที่สมัครก่อนแก้เรื่องนี้อาจยังเก็บตัวพิมพ์ใหญ่ไว้ (migration แปลงให้ไม่ได้ถ้าจะชนกับบัญชีอื่น)
 * จึงอาจได้มากกว่าหนึ่งบัญชี
 */
function findUsersByEmail(email) {
  return prisma.user.findMany({ where: { email: { equals: email, mode: "insensitive" } } });
}

/** P2002 บนคอลัมน์ email = มีคนใช้อีเมลนี้ตัดหน้าไประหว่างที่เราเช็คอยู่ */
function isDuplicateEmail(err) {
  return err.code === "P2002" && String(err.meta?.target).includes("email");
}

function issueToken(user) {
  return jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function toPublicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    provider: user.provider,
    role: user.role,
  };
}

const SOCIAL_PROVIDERS = {
  google: "ผู้ใช้ทดลอง (Google)",
  facebook: "ผู้ใช้ทดลอง (Facebook)",
};

router.post("/register", async (req, res) => {
  const { name, phone, password } = req.body;
  const email = req.body.email ? normalizeEmail(req.body.email) : "";

  if (!name || !email || !password) {
    return res.status(400).json({ error: "กรุณากรอกชื่อ อีเมล และรหัสผ่านให้ครบถ้วน" });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร" });
  }

  const DUPLICATE_MESSAGE = "อีเมลนี้ถูกใช้สมัครสมาชิกแล้ว";
  const existing = await findUsersByEmail(email);
  if (existing.length > 0) {
    return res.status(409).json({ error: DUPLICATE_MESSAGE });
  }

  const hashed = await bcrypt.hash(password, 10);
  let user;
  try {
    user = await prisma.user.create({
      data: { name, email, phone: phone || null, password: hashed },
    });
  } catch (err) {
    if (isDuplicateEmail(err)) {
      return res.status(409).json({ error: DUPLICATE_MESSAGE });
    }
    throw err;
  }

  res.status(201).json({ token: issueToken(user), user: toPublicUser(user) });
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "กรุณากรอกอีเมลและรหัสผ่าน" });
  }

  // ปกติเจอบัญชีเดียว ถ้าเป็นบัญชีเก่าที่อีเมลต่างกันแค่ตัวพิมพ์ ให้ใช้บัญชีที่รหัสผ่านตรง
  let user = null;
  for (const candidate of await findUsersByEmail(normalizeEmail(email))) {
    if (await bcrypt.compare(password, candidate.password)) {
      user = candidate;
      break;
    }
  }
  if (!user) {
    return res.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
  }

  // เช็คหลังรหัสผ่านถูกแล้วเท่านั้น ไม่งั้นใครก็ใช้ไล่เดาได้ว่าอีเมลไหนมีบัญชีและถูกระงับอยู่
  if (!user.isActive) {
    return res.status(403).json({ error: SUSPENDED_MESSAGE });
  }

  res.json({ token: issueToken(user), user: toPublicUser(user) });
});

// โหมดจำลอง (demo): ไม่ได้เชื่อมต่อ Google/Facebook OAuth จริง แค่สร้าง/คืนบัญชีทดลองที่ผูกกับ provider
// เพื่อให้กดปุ่มแล้วได้ user จริงใน DB ทดสอบ flow ต่อ (ตะกร้า/ออเดอร์/รีวิว) ได้เหมือนบัญชีจริง
router.post("/social", async (req, res) => {
  const { provider } = req.body;

  const label = SOCIAL_PROVIDERS[provider];
  if (!label) {
    return res.status(400).json({ error: "ผู้ให้บริการเข้าสู่ระบบนี้ยังไม่รองรับ" });
  }

  const email = `demo.${provider}@hongcha.demo`;
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    const randomPassword = await bcrypt.hash(`${provider}-${Date.now()}-${Math.random()}`, 10);
    user = await prisma.user.create({
      data: { name: label, email, password: randomPassword, provider },
    });
  }

  if (!user.isActive) {
    return res.status(403).json({ error: SUSPENDED_MESSAGE });
  }

  res.json({ token: issueToken(user), user: toPublicUser(user) });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  if (!user) {
    return res.status(404).json({ error: "ไม่พบผู้ใช้" });
  }
  res.json({ user: toPublicUser(user) });
});

router.patch("/me", requireAuth, async (req, res) => {
  const { name, phone } = req.body;
  const email = req.body.email ? normalizeEmail(req.body.email) : "";

  if (!name || !email) {
    return res.status(400).json({ error: "กรุณากรอกชื่อและอีเมลให้ครบถ้วน" });
  }

  const DUPLICATE_MESSAGE = "อีเมลนี้ถูกใช้โดยบัญชีอื่นแล้ว";
  const existing = await findUsersByEmail(email);
  if (existing.some((other) => other.id !== req.userId)) {
    return res.status(409).json({ error: DUPLICATE_MESSAGE });
  }

  let user;
  try {
    user = await prisma.user.update({
      where: { id: req.userId },
      data: { name, phone: phone || null, email },
    });
  } catch (err) {
    if (isDuplicateEmail(err)) {
      return res.status(409).json({ error: DUPLICATE_MESSAGE });
    }
    throw err;
  }

  res.json({ user: toPublicUser(user) });
});

router.post("/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: "กรุณากรอกรหัสผ่านปัจจุบันและรหัสผ่านใหม่" });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" });
  }

  const user = await prisma.user.findUnique({ where: { id: req.userId } });
  const valid = await bcrypt.compare(currentPassword, user.password);
  if (!valid) {
    return res.status(401).json({ error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" });
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({ where: { id: req.userId }, data: { password: hashed } });

  res.json({ success: true });
});

// โหมดจำลอง (demo): ไม่ได้ส่งอีเมลจริง — คืน token/ลิงก์รีเซ็ตกลับมาใน response ตรงๆ
// ให้ frontend โชว์ลิงก์ในหน้าเว็บแทนการรอรับอีเมล เหมือนโหมดจำลองจ่ายเงิน
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: "กรุณากรอกอีเมล" });
  }

  const normalizedEmail = normalizeEmail(email);

  // ตอบเหมือนกันเสมอไม่ว่าอีเมลจะมีอยู่จริงหรือไม่ ไม่งั้นใช้ไล่เดาได้ว่าอีเมลไหนเป็นลูกค้าจริง
  const genericResponse = {
    resetToken: null,
    blocked: true,
    message:
      "ขณะนี้ระบบยังไม่สามารถส่งลิงก์ตั้งรหัสผ่านใหม่ทางอีเมลได้ กรุณาติดต่อร้านเพื่อขอความช่วยเหลือ",
  };

  // ถ้าเจอหลายบัญชี (บัญชีเก่าที่อีเมลต่างกันแค่ตัวพิมพ์) ไม่รู้ว่าเป็นของใคร จึงไม่ออกลิงก์ให้
  const matches = await findUsersByEmail(normalizedEmail);
  if (matches.length !== 1) {
    return res.json(genericResponse);
  }
  const [user] = matches;

  // บัญชีแอดมินห้ามเปิดเผย token ตรงๆ ทุกกรณี แม้จะเปิดโหมดจำลองไว้ก็ตาม
  // นี่คือ guard เชิงโครงสร้าง กันพลาดซ้ำจากการเผลอใส่อีเมลแอดมินลงใน DEMO_RESET_EMAILS
  const canReveal =
    DEMO_REVEAL_RESET_TOKEN &&
    user.role !== "admin" &&
    DEMO_RESET_ALLOWLIST.has(normalizedEmail);

  // สร้าง token หลังผ่านการตรวจสิทธิ์แล้วเท่านั้น
  // (เดิมสร้างก่อนเช็ค ทำให้ใครก็ยิงซ้ำเพื่อล้างลิงก์รีเซ็ตที่ค้างอยู่ของบัญชีอื่นได้)
  if (!canReveal) {
    return res.json(genericResponse);
  }

  const resetToken = crypto.randomBytes(24).toString("hex");
  const resetTokenExpiry = new Date(Date.now() + RESET_TOKEN_TTL_MS);

  await prisma.user.update({
    where: { id: user.id },
    data: { resetToken, resetTokenExpiry },
  });

  res.json({ resetToken });
});

router.post("/reset-password", async (req, res) => {
  const { token, newPassword } = req.body;

  if (!token || !newPassword) {
    return res.status(400).json({ error: "ข้อมูลไม่ครบถ้วน" });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: "รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร" });
  }

  const user = await prisma.user.findFirst({ where: { resetToken: token } });
  if (!user || !user.resetTokenExpiry || user.resetTokenExpiry < new Date()) {
    return res.status(400).json({ error: "ลิงก์รีเซ็ตรหัสผ่านไม่ถูกต้องหรือหมดอายุแล้ว" });
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { password: hashed, resetToken: null, resetTokenExpiry: null },
  });

  res.json({ success: true });
});

export default router;
