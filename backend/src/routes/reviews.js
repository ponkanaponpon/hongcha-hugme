import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", async (req, res) => {
  const { category } = req.query;

  const reviews = await prisma.review.findMany({
    where: category ? { product: { category } } : undefined,
    include: {
      user: { select: { name: true } },
      product: { select: { id: true, title: true, category: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  res.json({ reviews });
});

/** ผู้ใช้เคยสั่งซื้อสินค้าชิ้นนี้สำเร็จหรือยัง (ออเดอร์ที่ยกเลิกไม่นับ) */
async function hasPurchased(userId, productId) {
  const item = await prisma.orderItem.findFirst({
    where: { productId, order: { userId, status: { not: "cancelled" } } },
    select: { id: true },
  });
  return !!item;
}

router.post("/", requireAuth, async (req, res) => {
  const { comment } = req.body;
  const productId = Number(req.body.productId);
  const rating = Number(req.body.rating);

  if (!Number.isInteger(productId) || productId < 1 || !comment || !comment.trim()) {
    return res.status(400).json({ error: "กรุณาให้คะแนนและเขียนความเห็นก่อนส่งรีวิว" });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "คะแนนต้องอยู่ระหว่าง 1-5 ดาว" });
  }

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  if (!(await hasPurchased(req.userId, productId))) {
    return res.status(403).json({ error: "รีวิวได้เฉพาะสินค้าที่เคยสั่งซื้อแล้วเท่านั้น" });
  }

  try {
    const review = await prisma.review.create({
      data: { productId, userId: req.userId, rating, comment: comment.trim() },
      include: { user: { select: { name: true } } },
    });
    res.status(201).json({ review });
  } catch (err) {
    // P2002 = ชน unique constraint (userId, productId) แปลว่ารีวิวสินค้านี้ไปแล้ว
    if (err.code === "P2002") {
      return res.status(409).json({ error: "คุณรีวิวสินค้านี้ไปแล้ว" });
    }
    throw err;
  }
});

/**
 * บอกหน้าเว็บว่าผู้ใช้คนนี้รีวิวสินค้าชิ้นนี้ได้หรือยัง และรีวิวไปแล้วหรือไม่
 * ใช้ตัดสินใจว่าจะแสดงฟอร์ม แสดงรีวิวของตัวเอง หรือแสดงเหตุผลที่ยังรีวิวไม่ได้
 */
router.get("/eligibility/:productId", requireAuth, async (req, res) => {
  const productId = Number(req.params.productId);
  if (!Number.isInteger(productId) || productId < 1) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  const [purchased, existing] = await Promise.all([
    hasPurchased(req.userId, productId),
    prisma.review.findUnique({
      where: { userId_productId: { userId: req.userId, productId } },
      include: { user: { select: { name: true } } },
    }),
  ]);

  res.json({ purchased, review: existing, canReview: purchased && !existing });
});

export default router;
