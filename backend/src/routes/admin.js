import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAdmin } from "../middleware/admin.js";

const router = Router();

router.use(requireAuth, requireAdmin);

const ORDER_STATUSES = ["paid", "shipped", "delivered", "cancelled"];

// เกณฑ์ "ใกล้หมด" ใช้ร่วมกันทั้งแผงแอดมิน หน้าร้าน และรายงาน
export const LOW_STOCK_THRESHOLD = 5;

/** อ่านค่าจำนวนเต็มจาก query/body โดยกันกรณี Express แปลง ?x=1&x=2 เป็น array */
function readInteger(value) {
  const raw = Array.isArray(value) ? value[value.length - 1] : value;
  if (raw === undefined || raw === null || String(raw).trim() === "") return null;
  const num = Number(raw);
  return Number.isInteger(num) ? num : null;
}

function readSingle(value) {
  const raw = Array.isArray(value) ? value[value.length - 1] : value;
  return raw === undefined || raw === null ? "" : String(raw);
}

// ---- Products ----

router.get("/products", async (req, res) => {
  const products = await prisma.product.findMany({ orderBy: { id: "asc" } });
  res.json({ products });
});

router.post("/products", async (req, res) => {
  const { title, subtitle, description, price, category, caffeine, imagePlaceholder, imageUrl, images, flavors, stock } = req.body;

  if (!title || !subtitle || !description || !price || !category || !imagePlaceholder) {
    return res.status(400).json({ error: "กรุณากรอกข้อมูลสินค้าให้ครบถ้วน" });
  }

  const priceValue = readInteger(price);
  if (priceValue === null || priceValue < 0) {
    return res.status(400).json({ error: "ราคาต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป" });
  }

  const stockValue = stock === undefined ? 0 : readInteger(stock);
  if (stockValue === null || stockValue < 0) {
    return res.status(400).json({ error: "จำนวนสต๊อกต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป" });
  }

  // สต๊อกเริ่มต้นก็ต้องมีร่องรอยใน StockMovement เหมือนการรับเข้าปกติ ไม่งั้นยอดรับเข้าในรายงานจะไม่ตรง
  const product = await prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        title,
        subtitle,
        description,
        price: priceValue,
        category,
        caffeine: caffeine || null,
        imagePlaceholder,
        imageUrl: imageUrl || null,
        images: Array.isArray(images) ? images : [],
        flavors: Array.isArray(flavors) ? flavors : [],
        stock: stockValue,
      },
    });

    if (stockValue > 0) {
      await tx.stockMovement.create({
        data: {
          productId: created.id,
          delta: stockValue,
          reason: "purchase",
          note: "สต๊อกเริ่มต้นตอนสร้างสินค้า",
          userId: req.userId,
        },
      });
    }

    return created;
  });

  res.status(201).json({ product });
});

router.patch("/products/:id", async (req, res) => {
  const id = readInteger(req.params.id);
  const { title, subtitle, description, price, category, caffeine, imagePlaceholder, imageUrl, images, flavors, stock } = req.body;

  if (id === null || id < 1) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  let priceValue;
  if (price !== undefined) {
    priceValue = readInteger(price);
    if (priceValue === null || priceValue < 0) {
      return res.status(400).json({ error: "ราคาต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป" });
    }
  }

  let stockValue;
  if (stock !== undefined) {
    stockValue = readInteger(stock);
    if (stockValue === null || stockValue < 0) {
      return res.status(400).json({ error: "จำนวนสต๊อกต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป" });
    }
  }

  const product = await prisma.$transaction(async (tx) => {
    const updated = await tx.product.update({
      where: { id },
      data: {
        title,
        subtitle,
        description,
        price: priceValue,
        category,
        caffeine: caffeine ?? undefined,
        imagePlaceholder,
        imageUrl: imageUrl ?? undefined,
        images: Array.isArray(images) ? images : undefined,
        flavors: Array.isArray(flavors) ? flavors : undefined,
        stock: stockValue,
      },
    });

    // ตั้งสต๊อกแบบระบุตัวเลขตรงๆ ก็ยังต้องทิ้งร่องรอยไว้ ไม่งั้นยอดคงเหลือจะขยับโดยไม่มีที่มา
    const delta = stockValue === undefined ? 0 : stockValue - existing.stock;
    if (delta !== 0) {
      await tx.stockMovement.create({
        data: {
          productId: id,
          delta,
          reason: "adjustment",
          note: "แก้ไขจากฟอร์มจัดการสินค้า",
          userId: req.userId,
        },
      });
    }

    return updated;
  });

  res.json({ product });
});

router.delete("/products/:id", async (req, res) => {
  const id = Number(req.params.id);

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  try {
    await prisma.product.delete({ where: { id } });
    res.json({ success: true });
  } catch {
    res.status(409).json({ error: "ลบไม่ได้เพราะมีคำสั่งซื้อที่อ้างอิงสินค้านี้อยู่" });
  }
});

// ---- Stock (UC-4) ----

router.get("/stock", async (req, res) => {
  const search = readSingle(req.query.search).trim();
  const filter = readSingle(req.query.filter) || "all";

  if (!["all", "low", "out"].includes(filter)) {
    return res.status(400).json({ error: "ตัวกรองไม่ถูกต้อง" });
  }

  const where = {};
  if (search) {
    where.OR = [
      { title: { contains: search, mode: "insensitive" } },
      { subtitle: { contains: search, mode: "insensitive" } },
      { category: { contains: search, mode: "insensitive" } },
    ];
  }
  if (filter === "out") {
    where.stock = { lte: 0 };
  } else if (filter === "low") {
    // "ใกล้หมด" หมายถึงยังมีของแต่เหลือน้อย ถ้าหมดแล้วให้ไปอยู่ตัวกรอง out
    where.stock = { gt: 0, lte: LOW_STOCK_THRESHOLD };
  }

  const products = await prisma.product.findMany({
    where,
    orderBy: [{ stock: "asc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      subtitle: true,
      category: true,
      price: true,
      stock: true,
      imageUrl: true,
      imagePlaceholder: true,
    },
  });

  res.json({ products, lowStockThreshold: LOW_STOCK_THRESHOLD });
});

router.patch("/products/:id/stock", async (req, res) => {
  const id = readInteger(req.params.id);
  const delta = readInteger(req.body.delta);
  const note = readSingle(req.body.note).trim();

  if (id === null || id < 1) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }
  if (delta === null) {
    return res.status(400).json({ error: "จำนวนที่ปรับต้องเป็นจำนวนเต็ม" });
  }
  if (delta === 0) {
    return res.status(400).json({ error: "จำนวนที่ปรับต้องไม่เป็นศูนย์" });
  }

  try {
    const product = await prisma.$transaction(async (tx) => {
      // ตัดด้วยเงื่อนไขใน updateMany แทนการอ่านแล้วเขียน เพื่อกันสองคนปรับพร้อมกันจนสต๊อกติดลบ
      const guard = delta < 0 ? { gte: Math.abs(delta) } : undefined;
      const result = await tx.product.updateMany({
        where: guard ? { id, stock: guard } : { id },
        data: { stock: { increment: delta } },
      });

      if (result.count === 0) {
        const exists = await tx.product.findUnique({ where: { id }, select: { id: true } });
        throw Object.assign(new Error(exists ? "NEGATIVE_STOCK" : "NOT_FOUND"), {
          code: exists ? "NEGATIVE_STOCK" : "NOT_FOUND",
        });
      }

      await tx.stockMovement.create({
        data: {
          productId: id,
          delta,
          reason: "adjustment",
          note: note || null,
          userId: req.userId,
        },
      });

      return tx.product.findUnique({ where: { id } });
    });

    res.json({ product, lowStockThreshold: LOW_STOCK_THRESHOLD });
  } catch (err) {
    if (err.code === "NOT_FOUND") {
      return res.status(404).json({ error: "ไม่พบสินค้านี้" });
    }
    if (err.code === "NEGATIVE_STOCK") {
      return res.status(400).json({ error: "ปรับสต๊อกไม่ได้ เพราะจำนวนคงเหลือจะติดลบ" });
    }
    throw err;
  }
});

router.get("/products/:id/stock-movements", async (req, res) => {
  const id = readInteger(req.params.id);
  if (id === null || id < 1) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  const product = await prisma.product.findUnique({ where: { id }, select: { id: true, title: true } });
  if (!product) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  const page = Math.max(readInteger(req.query.page) ?? 1, 1);
  const limit = Math.min(Math.max(readInteger(req.query.limit) ?? 20, 1), 100);

  const [movements, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where: { productId: id },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.stockMovement.count({ where: { productId: id } }),
  ]);

  res.json({ product, movements, total, page, limit });
});

// ---- Orders ----

router.get("/orders", async (req, res) => {
  const orders = await prisma.order.findMany({
    include: { items: true, user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json({ orders });
});

router.patch("/orders/:id/status", async (req, res) => {
  const status = readSingle(req.body.status);
  if (!ORDER_STATUSES.includes(status)) {
    return res.status(400).json({ error: "สถานะไม่ถูกต้อง" });
  }

  const existing = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { items: true },
  });
  if (!existing) {
    return res.status(404).json({ error: "ไม่พบคำสั่งซื้อนี้" });
  }

  const order = await prisma.$transaction(async (tx) => {
    // คืนสต๊อกเฉพาะตอนที่เปลี่ยนจากสถานะอื่น "มาเป็น" cancelled เท่านั้น
    // เงื่อนไข status ใน updateMany ทำให้กดยกเลิกซ้ำหรือกดพร้อมกันสองครั้งคืนสต๊อกได้แค่รอบเดียว
    if (status === "cancelled" && existing.status !== "cancelled") {
      const claimed = await tx.order.updateMany({
        where: { id: req.params.id, status: { not: "cancelled" } },
        data: { status: "cancelled" },
      });

      if (claimed.count > 0) {
        for (const item of existing.items) {
          await tx.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.qty } },
          });
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              delta: item.qty,
              reason: "cancel",
              note: `คืนสต๊อกจากการยกเลิกออเดอร์ ${existing.orderNumber}`,
              orderId: existing.id,
              userId: req.userId,
            },
          });
        }
      }

      return tx.order.findUnique({ where: { id: req.params.id }, include: { items: true } });
    }

    return tx.order.update({
      where: { id: req.params.id },
      data: { status },
      include: { items: true },
    });
  });

  res.json({ order });
});

// ---- Reviews ----

router.get("/reviews", async (req, res) => {
  const reviews = await prisma.review.findMany({
    include: { user: { select: { name: true, email: true } }, product: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
  });
  res.json({ reviews });
});

router.delete("/reviews/:id", async (req, res) => {
  const id = Number(req.params.id);
  const existing = await prisma.review.findUnique({ where: { id } });
  if (!existing) {
    return res.status(404).json({ error: "ไม่พบรีวิวนี้" });
  }

  await prisma.review.delete({ where: { id } });
  res.json({ success: true });
});

export default router;
