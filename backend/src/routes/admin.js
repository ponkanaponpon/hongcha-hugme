import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAdmin } from "../middleware/admin.js";
import { orderStatusesFor } from "../lib/orderStatus.js";

const router = Router();

router.use(requireAuth, requireAdmin);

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

// ---- Customer accounts (UC-1) ----

// เลือกเฉพาะฟิลด์ที่ปลอดภัย ห้ามหลุด password / resetTokenHash / resetTokenExpiry ออกไปเด็ดขาด
const PUBLIC_USER_FIELDS = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  provider: true,
  isActive: true,
  createdAt: true,
};

/** ออเดอร์ที่ยกเลิกแล้วไม่นับเป็นยอดซื้อ */
const SPENDABLE_ORDER = { status: { not: "cancelled" } };

router.get("/users", async (req, res) => {
  const search = readSingle(req.query.search).trim();
  const role = readSingle(req.query.role).trim();
  const status = readSingle(req.query.status).trim();

  if (role && !["user", "admin"].includes(role)) {
    return res.status(400).json({ error: "บทบาทไม่ถูกต้อง" });
  }
  if (status && !["active", "suspended"].includes(status)) {
    return res.status(400).json({ error: "สถานะไม่ถูกต้อง" });
  }

  const page = Math.max(readInteger(req.query.page) ?? 1, 1);
  const limit = Math.min(Math.max(readInteger(req.query.limit) ?? 20, 1), 100);

  const where = {};
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }
  if (role) where.role = role;
  if (status) where.isActive = status === "active";

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: PUBLIC_USER_FIELDS,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  // รวมยอดที่ฝั่ง DB ทีเดียวสำหรับผู้ใช้ในหน้านี้ ไม่ดึงออเดอร์ทั้งหมดมาวนใน Node
  const userIds = users.map((u) => u.id);
  const stats = userIds.length
    ? await prisma.order.groupBy({
        by: ["userId"],
        where: { userId: { in: userIds }, ...SPENDABLE_ORDER },
        _count: { _all: true },
        _sum: { total: true },
      })
    : [];
  const statsByUser = new Map(stats.map((s) => [s.userId, s]));

  res.json({
    users: users.map((user) => ({
      ...user,
      orderCount: statsByUser.get(user.id)?._count._all ?? 0,
      totalSpent: statsByUser.get(user.id)?._sum.total ?? 0,
    })),
    total,
    page,
    limit,
  });
});

router.get("/users/:id", async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.params.id },
    select: PUBLIC_USER_FIELDS,
  });
  if (!user) {
    return res.status(404).json({ error: "ไม่พบข้อมูลผู้ใช้" });
  }

  const [orders, stats] = await Promise.all([
    prisma.order.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { items: true },
    }),
    prisma.order.aggregate({
      where: { userId: user.id, ...SPENDABLE_ORDER },
      _count: { _all: true },
      _sum: { total: true },
    }),
  ]);

  res.json({
    user: {
      ...user,
      orderCount: stats._count._all,
      totalSpent: stats._sum.total ?? 0,
    },
    orders,
  });
});

router.patch("/users/:id", async (req, res) => {
  const { name, phone, role, isActive } = req.body;

  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    return res.status(404).json({ error: "ไม่พบข้อมูลผู้ใช้" });
  }

  if (role !== undefined && !["user", "admin"].includes(role)) {
    return res.status(400).json({ error: "บทบาทไม่ถูกต้อง" });
  }
  if (isActive !== undefined && typeof isActive !== "boolean") {
    return res.status(400).json({ error: "สถานะบัญชีไม่ถูกต้อง" });
  }
  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: "กรุณากรอกชื่อผู้ใช้" });
  }

  const losingAdmin = existing.role === "admin" && role === "user";
  const beingSuspended = existing.isActive && isActive === false;

  // กันแอดมินล็อกตัวเองออกจากระบบโดยไม่ตั้งใจ
  if (existing.id === req.userId && (losingAdmin || beingSuspended)) {
    return res.status(400).json({ error: "ไม่สามารถลดสิทธิ์หรือระงับบัญชีของตัวเองได้" });
  }

  // กันไม่ให้เหลือระบบที่ไม่มีแอดมินใช้งานได้เลยแม้แต่คนเดียว
  if (existing.role === "admin" && (losingAdmin || beingSuspended)) {
    const otherActiveAdmins = await prisma.user.count({
      where: { role: "admin", isActive: true, id: { not: existing.id } },
    });
    if (otherActiveAdmins === 0) {
      return res.status(409).json({ error: "ต้องมีผู้ดูแลระบบที่ใช้งานได้อย่างน้อยหนึ่งบัญชี" });
    }
  }

  const user = await prisma.user.update({
    where: { id: existing.id },
    data: {
      name: name !== undefined ? String(name).trim() : undefined,
      phone: phone !== undefined ? String(phone).trim() || null : undefined,
      role,
      isActive,
    },
    select: PUBLIC_USER_FIELDS,
  });

  res.json({ user });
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
  const note = readSingle(req.body.note).trim();

  if (id === null || id < 1) {
    return res.status(404).json({ error: "ไม่พบสินค้านี้" });
  }

  // รับได้สองแบบ: delta = ปรับเพิ่ม/ลดจากของเดิม, set = ระบุจำนวนคงเหลือใหม่ไปเลย
  // แบบ set สะดวกกว่าเวลานับสต๊อกจริงแล้วมาคีย์ตัวเลขที่นับได้
  const hasSet = req.body.set !== undefined;
  let delta;

  if (hasSet) {
    const target = readInteger(req.body.set);
    if (target === null || target < 0) {
      return res.status(400).json({ error: "จำนวนสต๊อกต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป" });
    }
    const current = await prisma.product.findUnique({ where: { id }, select: { stock: true } });
    if (!current) {
      return res.status(404).json({ error: "ไม่พบสินค้านี้" });
    }
    if (current.stock === target) {
      const product = await prisma.product.findUnique({ where: { id } });
      return res.json({ product, lowStockThreshold: LOW_STOCK_THRESHOLD, unchanged: true });
    }
    delta = target - current.stock;
  } else {
    delta = readInteger(req.body.delta);
    if (delta === null) {
      return res.status(400).json({ error: "จำนวนที่ปรับต้องเป็นจำนวนเต็ม" });
    }
    if (delta === 0) {
      return res.status(400).json({ error: "จำนวนที่ปรับต้องไม่เป็นศูนย์" });
    }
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
  const existing = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { items: true },
  });
  if (!existing) {
    return res.status(404).json({ error: "ไม่พบคำสั่งซื้อนี้" });
  }
  if (!orderStatusesFor(existing.paymentMethod).includes(status)) {
    return res.status(400).json({ error: "สถานะไม่ถูกต้อง" });
  }

  // กดสถานะเดิมซ้ำ ไม่ต้องแตะสต๊อก
  if (existing.status === status) {
    return res.json({ order: existing });
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      // ผูกกับสถานะที่อ่านมา ถ้ามีคนอื่นเปลี่ยนตัดหน้าไปแล้ว count จะเป็น 0
      // ทำให้การคืน/ตัดสต๊อกด้านล่างเกิดได้แค่รอบเดียวต่อการเปลี่ยนสถานะหนึ่งครั้ง
      const claimed = await tx.order.updateMany({
        where: { id: existing.id, status: existing.status },
        data: { status },
      });
      if (claimed.count === 0) {
        throw Object.assign(new Error("STATUS_CONFLICT"), { code: "STATUS_CONFLICT" });
      }

      if (status === "cancelled") {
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
      } else if (existing.status === "cancelled") {
        // นำออเดอร์ที่ยกเลิกกลับมาใช้: สต๊อกเคยคืนไปแล้วตอนยกเลิก จึงต้องตัดใหม่
        // ถ้าชิ้นใดไม่พอ จะ throw ให้ทั้งทรานแซกชันย้อนกลับ ออเดอร์ยังเป็น cancelled เหมือนเดิม
        for (const item of existing.items) {
          const taken = await tx.product.updateMany({
            where: { id: item.productId, stock: { gte: item.qty } },
            data: { stock: { decrement: item.qty } },
          });
          if (taken.count === 0) {
            throw Object.assign(new Error("OUT_OF_STOCK"), { code: "OUT_OF_STOCK", itemName: item.name });
          }
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              delta: -item.qty,
              reason: "order",
              note: `ตัดสต๊อกจากการนำออเดอร์ที่ยกเลิก ${existing.orderNumber} กลับมาใช้`,
              orderId: existing.id,
              userId: req.userId,
            },
          });
        }
      }

      return tx.order.findUnique({ where: { id: existing.id }, include: { items: true } });
    });

    res.json({ order });
  } catch (err) {
    if (err.code === "OUT_OF_STOCK") {
      return res.status(409).json({
        error: `นำคำสั่งซื้อนี้กลับมาใช้ไม่ได้ เพราะสต๊อก "${err.itemName}" ไม่พอ`,
      });
    }
    if (err.code === "STATUS_CONFLICT") {
      return res.status(409).json({ error: "สถานะคำสั่งซื้อถูกเปลี่ยนไปแล้ว กรุณาตรวจสอบอีกครั้ง" });
    }
    throw err;
  }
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
