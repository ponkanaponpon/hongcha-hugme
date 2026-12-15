import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { requireAuth } from "../middleware/auth.js";
import { requireAdmin } from "../middleware/admin.js";
import { LOW_STOCK_THRESHOLD } from "./admin.js";
import { SHOP_TIME_ZONE, parseShopDate } from "../lib/shopTime.js";

const router = Router();

router.use(requireAuth, requireAdmin);

const DEFAULT_RANGE_DAYS = 30;
const MAX_RANGE_DAYS = 730; // 2 ปี
const DAY_MS = 24 * 60 * 60 * 1000;

// ออเดอร์ที่ยกเลิกแล้วไม่นับเป็นยอดขาย
const SOLD = { status: { not: "cancelled" } };

function readSingle(value) {
  const raw = Array.isArray(value) ? value[value.length - 1] : value;
  return raw === undefined || raw === null ? "" : String(raw);
}

/**
 * แปลง from/to จาก query เป็นช่วงเวลา พร้อมช่วงก่อนหน้าที่ยาวเท่ากันไว้เทียบเปอร์เซ็นต์
 * คืน { error } ถ้าค่าไม่ถูกต้อง เพื่อให้ route ตอบ 400 เองได้
 */
function resolveRange(query) {
  const fromRaw = readSingle(query.from).trim();
  const toRaw = readSingle(query.to).trim();

  let to = toRaw ? parseShopDate(toRaw) : new Date();
  let from = fromRaw ? parseShopDate(fromRaw) : new Date(to.getTime() - DEFAULT_RANGE_DAYS * DAY_MS);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    return { error: "รูปแบบวันที่ไม่ถูกต้อง" };
  }

  // ถ้าส่งมาเป็นวันที่ล้วน (ไม่มีเวลา) ให้ครอบคลุมทั้งวันสุดท้าย ไม่งั้นออเดอร์ของวันนั้นจะหลุด
  if (toRaw && !toRaw.includes("T")) {
    to = new Date(to.getTime() + DAY_MS - 1);
  }

  if (from > to) {
    return { error: "วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด" };
  }

  const spanMs = to.getTime() - from.getTime();
  if (spanMs > MAX_RANGE_DAYS * DAY_MS) {
    return { error: "เลือกช่วงเวลาได้ไม่เกิน 2 ปี" };
  }

  return {
    from,
    to,
    previousFrom: new Date(from.getTime() - spanMs),
    previousTo: from,
  };
}

/** เปอร์เซ็นต์การเปลี่ยนแปลง คืน null เมื่อช่วงก่อนหน้าเป็นศูนย์ เพราะหารไม่ได้ */
function percentChange(current, previous) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function rangeFilter(from, to) {
  return { createdAt: { gte: from, lte: to } };
}

/** ยอดขาย จำนวนออเดอร์ จำนวนชิ้น และลูกค้าที่สั่งซื้อ ในช่วงเวลาหนึ่ง */
async function collectTotals(from, to) {
  const where = { ...rangeFilter(from, to), ...SOLD };

  const [orderAgg, itemAgg, customers] = await Promise.all([
    prisma.order.aggregate({ where, _count: { _all: true }, _sum: { total: true } }),
    prisma.orderItem.aggregate({ where: { order: where }, _sum: { qty: true } }),
    prisma.order.findMany({ where, distinct: ["userId"], select: { userId: true } }),
  ]);

  const revenue = orderAgg._sum.total ?? 0;
  const orderCount = orderAgg._count._all;

  return {
    revenue,
    orderCount,
    itemsSold: itemAgg._sum.qty ?? 0,
    customerCount: customers.length,
    averageOrderValue: orderCount ? Math.round(revenue / orderCount) : 0,
  };
}

router.get("/summary", async (req, res) => {
  const range = resolveRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });

  const [current, previous, newCustomers, previousNewCustomers] = await Promise.all([
    collectTotals(range.from, range.to),
    collectTotals(range.previousFrom, range.previousTo),
    prisma.user.count({ where: rangeFilter(range.from, range.to) }),
    prisma.user.count({ where: rangeFilter(range.previousFrom, range.previousTo) }),
  ]);

  res.json({
    range: { from: range.from, to: range.to },
    current: { ...current, newCustomers },
    previous: { ...previous, newCustomers: previousNewCustomers },
    change: {
      revenue: percentChange(current.revenue, previous.revenue),
      orderCount: percentChange(current.orderCount, previous.orderCount),
      averageOrderValue: percentChange(current.averageOrderValue, previous.averageOrderValue),
      itemsSold: percentChange(current.itemsSold, previous.itemsSold),
      customerCount: percentChange(current.customerCount, previous.customerCount),
      newCustomers: percentChange(newCustomers, previousNewCustomers),
    },
  });
});

router.get("/sales", async (req, res) => {
  const range = resolveRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });

  const groupBy = readSingle(req.query.groupBy) || "day";
  if (!["day", "month"].includes(groupBy)) {
    return res.status(400).json({ error: "รูปแบบการจัดกลุ่มไม่ถูกต้อง" });
  }

  // date_trunc ทำที่ฝั่ง DB ไม่ดึงออเดอร์ทั้งหมดมาวนใน Node
  // ค่าที่ผู้ใช้ส่งมาถูกผูกเป็นพารามิเตอร์ ส่วน groupBy ถูกจำกัดไว้แค่ day/month แล้ว
  // createdAt เก็บเป็น UTC จึงต้องแปลงเป็นเวลาร้านก่อนตัดวัน/เดือน และส่งกลับเป็น yyyy-mm-dd
  const unit = groupBy === "month" ? "month" : "day";
  const rows = await prisma.$queryRaw`
    SELECT to_char(
             date_trunc(${unit}, "createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${SHOP_TIME_ZONE}),
             'YYYY-MM-DD'
           ) AS bucket,
           COALESCE(SUM("total"), 0)::int AS revenue,
           COUNT(*)::int AS "orderCount"
    FROM "Order"
    WHERE "createdAt" >= ${range.from}
      AND "createdAt" <= ${range.to}
      AND "status" <> 'cancelled'
    GROUP BY bucket
    ORDER BY bucket ASC
  `;

  res.json({
    range: { from: range.from, to: range.to },
    groupBy,
    points: rows.map((row) => ({
      date: row.bucket,
      revenue: row.revenue,
      orderCount: row.orderCount,
    })),
  });
});

router.get("/top-products", async (req, res) => {
  const range = resolveRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });

  const limitRaw = Number(readSingle(req.query.limit) || 10);
  const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 10;

  const grouped = await prisma.orderItem.groupBy({
    by: ["productId"],
    where: { order: { ...rangeFilter(range.from, range.to), ...SOLD } },
    _sum: { qty: true },
    orderBy: { _sum: { qty: "desc" } },
    take: limit,
  });

  if (grouped.length === 0) {
    return res.json({ range: { from: range.from, to: range.to }, products: [] });
  }

  // ยอดเงินต้องคิดจากราคาที่บันทึกไว้ในออเดอร์ ไม่ใช่ราคาสินค้าปัจจุบันที่อาจถูกแก้ไปแล้ว
  const revenueRows = await prisma.$queryRaw`
    SELECT oi."productId", COALESCE(SUM(oi."price" * oi."qty"), 0)::int AS revenue
    FROM "OrderItem" oi
    JOIN "Order" o ON o."id" = oi."orderId"
    WHERE o."createdAt" >= ${range.from}
      AND o."createdAt" <= ${range.to}
      AND o."status" <> 'cancelled'
      AND oi."productId" IN (${Prisma.join(grouped.map((g) => g.productId))})
    GROUP BY oi."productId"
  `;
  const revenueByProduct = new Map(revenueRows.map((r) => [r.productId, r.revenue]));

  const products = await prisma.product.findMany({
    where: { id: { in: grouped.map((g) => g.productId) } },
    select: { id: true, title: true, category: true, imageUrl: true, imagePlaceholder: true, stock: true },
  });
  const productById = new Map(products.map((p) => [p.id, p]));

  res.json({
    range: { from: range.from, to: range.to },
    products: grouped.map((row) => ({
      productId: row.productId,
      title: productById.get(row.productId)?.title ?? "(สินค้าถูกลบแล้ว)",
      category: productById.get(row.productId)?.category ?? "",
      imageUrl: productById.get(row.productId)?.imageUrl ?? null,
      imagePlaceholder: productById.get(row.productId)?.imagePlaceholder ?? "",
      stock: productById.get(row.productId)?.stock ?? 0,
      qtySold: row._sum.qty ?? 0,
      revenue: revenueByProduct.get(row.productId) ?? 0,
    })),
  });
});

router.get("/category-breakdown", async (req, res) => {
  const range = resolveRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });

  const rows = await prisma.$queryRaw`
    SELECT p."category",
           COALESCE(SUM(oi."price" * oi."qty"), 0)::int AS revenue,
           COALESCE(SUM(oi."qty"), 0)::int AS "qtySold"
    FROM "OrderItem" oi
    JOIN "Order" o ON o."id" = oi."orderId"
    JOIN "Product" p ON p."id" = oi."productId"
    WHERE o."createdAt" >= ${range.from}
      AND o."createdAt" <= ${range.to}
      AND o."status" <> 'cancelled'
    GROUP BY p."category"
    ORDER BY revenue DESC
  `;

  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);

  res.json({
    range: { from: range.from, to: range.to },
    totalRevenue,
    categories: rows.map((row) => ({
      category: row.category,
      revenue: row.revenue,
      qtySold: row.qtySold,
      share: totalRevenue ? Math.round((row.revenue / totalRevenue) * 1000) / 10 : 0,
    })),
  });
});

router.get("/order-status", async (req, res) => {
  const range = resolveRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });

  const grouped = await prisma.order.groupBy({
    by: ["status"],
    where: rangeFilter(range.from, range.to),
    _count: { _all: true },
    _sum: { total: true },
  });

  res.json({
    range: { from: range.from, to: range.to },
    statuses: grouped.map((row) => ({
      status: row.status,
      count: row._count._all,
      total: row._sum.total ?? 0,
    })),
  });
});

router.get("/inventory", async (req, res) => {
  const range = resolveRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });

  const [products, movements] = await Promise.all([
    prisma.product.findMany({
      orderBy: [{ stock: "asc" }, { id: "asc" }],
      select: { id: true, title: true, category: true, price: true, stock: true },
    }),
    prisma.$queryRaw`
      SELECT
        COALESCE(SUM(CASE WHEN "delta" > 0 THEN "delta" ELSE 0 END), 0)::int AS "received",
        COALESCE(SUM(CASE WHEN "delta" < 0 THEN -"delta" ELSE 0 END), 0)::int AS "removed"
      FROM "StockMovement"
      WHERE "createdAt" >= ${range.from} AND "createdAt" <= ${range.to}
    `,
  ]);

  const stockValue = products.reduce((sum, p) => sum + p.stock * p.price, 0);

  res.json({
    range: { from: range.from, to: range.to },
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    stockValue,
    received: movements[0]?.received ?? 0,
    removed: movements[0]?.removed ?? 0,
    outOfStock: products.filter((p) => p.stock <= 0),
    lowStock: products.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD),
  });
});

router.get("/reviews-summary", async (req, res) => {
  const range = resolveRange(req.query);
  if (range.error) return res.status(400).json({ error: range.error });

  const where = rangeFilter(range.from, range.to);
  const [agg, grouped] = await Promise.all([
    prisma.review.aggregate({ where, _count: { _all: true }, _avg: { rating: true } }),
    prisma.review.groupBy({ by: ["rating"], where, _count: { _all: true } }),
  ]);

  const countByRating = new Map(grouped.map((row) => [row.rating, row._count._all]));
  const total = agg._count._all;

  res.json({
    range: { from: range.from, to: range.to },
    count: total,
    average: agg._avg.rating ? Math.round(agg._avg.rating * 10) / 10 : 0,
    breakdown: [5, 4, 3, 2, 1].map((stars) => {
      const count = countByRating.get(stars) ?? 0;
      return { stars, count, percentage: total ? Math.round((count / total) * 100) : 0 };
    }),
  });
});

export default router;
