import { useLanguage } from "../context/LanguageContext";
import translations from "../i18n/stockBadge";

// ต้องตรงกับ LOW_STOCK_THRESHOLD ใน backend/src/routes/admin.js
export const LOW_STOCK_THRESHOLD = 5;

export function isOutOfStock(stock) {
  return Number(stock) <= 0;
}

/**
 * ป้ายบอกสถานะคงเหลือของสินค้า (UC-2)
 * stock ที่เป็น undefined หมายถึงข้อมูลเก่าที่ยังไม่มีฟิลด์นี้ จะไม่แสดงป้ายเลย
 */
export default function StockBadge({ stock, className = "" }) {
  const { lang } = useLanguage();
  const t = translations[lang];

  if (stock === undefined || stock === null) return null;

  const count = Number(stock);
  const tone = count <= 0 ? "out" : count <= LOW_STOCK_THRESHOLD ? "low" : "ready";

  const styles = {
    out: "bg-hugme-image text-content-muted",
    low: "bg-[#FBEEE6] text-earth-terracotta",
    ready: "bg-matcha-soft text-matcha",
  };

  const label = tone === "out" ? t.outOfStock : tone === "low" ? t.lowStock(count) : t.inStock(count);

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${styles[tone]} ${className}`}
    >
      {label}
    </span>
  );
}
