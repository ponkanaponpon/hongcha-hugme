import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "กรุณาเข้าสู่ระบบก่อนทำรายการนี้" });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" });
  }

  // ต้องอ่านสถานะบัญชีจากฐานข้อมูลทุกครั้ง ไม่ใช่เชื่อ JWT ใบที่ออกไปแล้ว
  // ไม่งั้นคนที่ถูกระงับยังใช้ token ใบเดิมทำรายการต่อได้จนกว่าจะหมดอายุ
  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, role: true, isActive: true },
  });

  if (!user) {
    return res.status(401).json({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" });
  }
  if (!user.isActive) {
    return res.status(403).json({ error: "บัญชีนี้ถูกระงับการใช้งาน" });
  }

  req.userId = user.id;
  // เก็บไว้ให้ requireAdmin ใช้ต่อ จะได้ไม่ต้องยิงถาม DB ซ้ำอีกรอบ
  req.currentUser = user;
  next();
}
