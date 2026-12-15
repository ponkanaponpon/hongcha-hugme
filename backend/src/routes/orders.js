import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { toShopDate } from "../lib/shopTime.js";
import { PAYMENT_METHODS, initialOrderStatus } from "../lib/orderStatus.js";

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

const ORDER_NUMBER_ATTEMPTS = 5;

/** เลขท้ายปกติ 4 หลัก ถ้าสุ่มชนเลขเดิมซ้ำหลายครั้งแปลว่าวันนั้นเลขใกล้เต็ม จึงขยายเป็น 6 หลัก */
function generateOrderNumber(attempt) {
  const date = toShopDate().replace(/-/g, "");
  const min = attempt <= 3 ? 1000 : 100000;
  const random = Math.floor(min + Math.random() * min * 9);
  return `TL-${date}-${random}`;
}

/** P2002 = ชน unique constraint ตรวจชื่อคอลัมน์ด้วย จะได้ไม่กลบ error ของตารางอื่น */
function isDuplicateOrderNumber(err) {
  return err.code === "P2002" && String(err.meta?.target).includes("orderNumber");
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
  if (!PAYMENT_METHODS.includes(paymentMethod)) {
    return res.status(400).json({ error: "วิธีชำระเงินไม่ถูกต้อง" });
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

  // เช็คสต๊อกก่อนหนึ่งรอบเพื่อบอกลูกค้าได้ว่าชิ้นไหนไม่พอและเหลือเท่าไหร่
  // (การตัดจริงยังต้องกันซ้ำในทรานแซกชันอีกชั้น เพราะระหว่างนี้อาจมีคนอื่นซื้อตัดหน้า)
  const insufficient = normalizedItems
    .map((item) => ({ product: productMap.get(item.productId), requested: item.qty }))
    .filter((entry) => entry.product.stock < entry.requested)
    .map((entry) => ({
      productId: entry.product.id,
      title: entry.product.title,
      requested: entry.requested,
      available: entry.product.stock,
    }));

  if (insufficient.length > 0) {
    return res.status(409).json({
      error: "สินค้าบางรายการมีจำนวนไม่พอ กรุณาปรับจำนวนในตะกร้า",
      insufficient,
    });
  }

  const placeOrder = (orderNumber) =>
    prisma.$transaction(async (tx) => {
      // ตัดสต๊อกด้วยเงื่อนไข gte ในคำสั่งเดียว ถ้ามีคนซื้อชิ้นสุดท้ายตัดหน้าไปแล้ว count จะเป็น 0
      for (const item of normalizedItems) {
        const claimed = await tx.product.updateMany({
          where: { id: item.productId, stock: { gte: item.qty } },
          data: { stock: { decrement: item.qty } },
        });

        if (claimed.count === 0) {
          const current = await tx.product.findUnique({
            where: { id: item.productId },
            select: { id: true, title: true, stock: true },
          });
          throw Object.assign(new Error("OUT_OF_STOCK"), {
            code: "OUT_OF_STOCK",
            insufficient: [
              {
                productId: current.id,
                title: current.title,
                requested: item.qty,
                available: current.stock,
              },
            ],
          });
        }
      }

      const created = await tx.order.create({
        data: {
          orderNumber,
          status: initialOrderStatus(paymentMethod),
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

      for (const item of normalizedItems) {
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            delta: -item.qty,
            reason: "order",
            note: `ตัดสต๊อกจากออเดอร์ ${created.orderNumber}`,
            orderId: created.id,
            userId: req.userId,
          },
        });
      }

      return created;
    });

  try {
    // เลขคำสั่งซื้อมาจากการสุ่ม ถ้าชนเลขเดิมทรานแซกชันจะย้อนกลับทั้งหมด จึงสุ่มใหม่แล้วลองอีกครั้งได้
    for (let attempt = 1; ; attempt++) {
      try {
        const order = await placeOrder(generateOrderNumber(attempt));
        return res.status(201).json({ order });
      } catch (err) {
        if (!isDuplicateOrderNumber(err) || attempt >= ORDER_NUMBER_ATTEMPTS) throw err;
      }
    }
  } catch (err) {
    if (err.code === "OUT_OF_STOCK") {
      return res.status(409).json({
        error: "สินค้าบางรายการมีจำนวนไม่พอ กรุณาปรับจำนวนในตะกร้า",
        insufficient: err.insufficient,
      });
    }
    throw err;
  }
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
