import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// คูปองอยู่ฝั่ง server เท่านั้น ห้ามให้ client ส่งยอดส่วนลดมาเอง
// เดิมรับ discount จาก req.body ตรงๆ ทำให้ส่ง discount=999999 มาแล้วจ่าย 0 บาทได้
const COUPONS = {
  TEALEAF50: { type: "fixed", amount: 50 },
};

const MAX_QTY_PER_ITEM = 100;

/** คำนวณส่วนลดจากโค้ดคูปอง โดยไม่เชื่อค่าใดๆ จาก client */
function calculateDiscount(couponCode, subtotal) {
  if (!couponCode) return 0;
  const coupon = COUPONS[String(couponCode).trim().toUpperCase()];
  if (!coupon) return 0;
  const amount = coupon.type === "percent" ? Math.floor((subtotal * coupon.amount) / 100) : coupon.amount;
  // ส่วนลดห้ามเกินค่าสินค้า ไม่งั้นยอดรวมติดลบ
  return Math.min(amount, subtotal);
}

function generateOrderNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const random = Math.floor(1000 + Math.random() * 9000);
  return `TL-${date}-${random}`;
}

router.post("/", requireAuth, async (req, res) => {
  const {
    items,
    shippingMethod,
    paymentMethod,
    fullName,
    address,
    province,
    postalCode,
    phone,
    email,
    couponCode,
    cardNumber,
    savedPaymentMethodId,
  } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "ตะกร้าสินค้าว่างเปล่า" });
  }
  if (!fullName || !address || !province || !postalCode || !phone || !email) {
    return res.status(400).json({ error: "กรุณากรอกที่อยู่จัดส่งให้ครบถ้วน" });
  }

  // แปลงและตรวจ productId/qty ให้เป็นจำนวนเต็มก่อนแตะ Prisma
  // ถ้าปล่อย NaN เข้าไปใน where.id.in Prisma จะ throw ก่อนถึงจุดเช็คว่าพบสินค้าหรือไม่
  // และ qty ที่ไม่ตรวจเคยทำให้ส่งค่าติดลบมาแล้วยอดรวมติดลบจนจ่าย 0 บาทได้
  const normalizedItems = [];
  for (const item of items) {
    const productId = Number(item?.productId);
    const qty = Number(item?.qty);

    if (!Number.isInteger(productId) || productId < 1) {
      return res.status(400).json({ error: "มีสินค้าในตะกร้าที่ไม่พบในระบบ" });
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) {
      return res.status(400).json({ error: `จำนวนสินค้าต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง ${MAX_QTY_PER_ITEM} ชิ้น` });
    }

    normalizedItems.push({ productId, qty, size: item?.size || null });
  }

  const productIds = normalizedItems.map((item) => item.productId);
  const products = await prisma.product.findMany({ where: { id: { in: productIds } } });
  const productMap = new Map(products.map((p) => [p.id, p]));

  for (const item of normalizedItems) {
    if (!productMap.has(item.productId)) {
      return res.status(400).json({ error: "มีสินค้าในตะกร้าที่ไม่พบในระบบ" });
    }
  }

  // จำลองการชำระเงิน: ไม่ต่อ payment gateway จริง
  // ใช้ saved payment method (มีแค่ last4 ในระบบ) ให้ผ่านเสมอ ไม่มีเลขเต็มให้ตรวจสอบ decline
  if (savedPaymentMethodId) {
    const saved = await prisma.paymentMethod.findUnique({ where: { id: savedPaymentMethodId } });
    if (!saved || saved.userId !== req.userId) {
      return res.status(400).json({ error: "ไม่พบวิธีชำระเงินที่บันทึกไว้นี้" });
    }
  } else if (paymentMethod === "card") {
    const digits = (cardNumber || "").replace(/\s/g, "");
    if (digits.length < 12) {
      return res.status(400).json({ error: "หมายเลขบัตรไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง" });
    }
    if (digits.endsWith("0002")) {
      return res.status(402).json({ error: "บัตรถูกปฏิเสธ กรุณาลองบัตรใบอื่นหรือช่องทางชำระเงินอื่น" });
    }
  }

  const subtotal = normalizedItems.reduce(
    (sum, item) => sum + productMap.get(item.productId).price * item.qty,
    0
  );
  const shippingCost = shippingMethod === "express" ? 100 : shippingMethod === "pickup" ? 0 : 50;
  // ส่วนลดคำนวณจากโค้ดคูปองฝั่ง server เท่านั้น และถูก clamp ไม่ให้เกิน subtotal อยู่แล้ว
  const discount = calculateDiscount(couponCode, subtotal);
  const total = Math.max(subtotal - discount + shippingCost, 0);

  const order = await prisma.order.create({
    data: {
      orderNumber: generateOrderNumber(),
      status: "paid",
      shippingMethod,
      paymentMethod,
      fullName,
      address,
      province,
      postalCode,
      phone,
      email,
      subtotal,
      discount,
      shippingCost,
      total,
      userId: req.userId,
      items: {
        create: normalizedItems.map((item) => {
          const product = productMap.get(item.productId);
          return {
            productId: product.id,
            name: product.title,
            price: product.price,
            qty: item.qty,
            size: item.size,
          };
        }),
      },
    },
    include: { items: true },
  });

  res.status(201).json({ order });
});

router.get("/", requireAuth, async (req, res) => {
  const orders = await prisma.order.findMany({
    where: { userId: req.userId },
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });

  res.json({ orders });
});

router.get("/:id", requireAuth, async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { items: true },
  });

  if (!order || order.userId !== req.userId) {
    return res.status(404).json({ error: "ไม่พบคำสั่งซื้อนี้" });
  }

  res.json({ order });
});

export default router;
