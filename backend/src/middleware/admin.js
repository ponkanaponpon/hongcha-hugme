import { prisma } from "../lib/prisma.js";

export async function requireAdmin(req, res, next) {
  // requireAuth อ่าน role มาให้แล้ว ใช้ต่อได้เลย ถ้าถูกเรียกเดี่ยวๆ ค่อยถาม DB เอง
  const user = req.currentUser ?? (await prisma.user.findUnique({ where: { id: req.userId } }));

  if (!user || user.role !== "admin") {
    return res.status(403).json({ error: "ไม่มีสิทธิ์เข้าถึงส่วนนี้" });
  }
  next();
}
