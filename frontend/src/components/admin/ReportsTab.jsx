import { useState, useEffect, useCallback, useMemo } from "react";
import { BiDownload } from "react-icons/bi";
import { api } from "../../lib/api";
import { useLanguage } from "../../context/LanguageContext";
import CustomSelect from "../CustomSelect";
import StarRating from "../StarRating";
import { SkeletonBox } from "../Skeleton";
import { SalesTrendChart, CategoryDonutChart } from "./Charts";
import translations from "../../i18n/reportsTab";

const DAY_MS = 24 * 60 * 60 * 1000;

/** yyyy-mm-dd ตามเวลาท้องถิ่น ไม่ใช้ toISOString เพราะจะเลื่อนวันตาม timezone */
function toDateInput(date) {
  const offset = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function presetRange(preset) {
  const today = new Date();
  const to = toDateInput(today);

  if (preset === "7d") return { from: toDateInput(new Date(today.getTime() - 6 * DAY_MS)), to };
  if (preset === "30d") return { from: toDateInput(new Date(today.getTime() - 29 * DAY_MS)), to };
  if (preset === "month") return { from: toDateInput(new Date(today.getFullYear(), today.getMonth(), 1)), to };
  if (preset === "year") return { from: toDateInput(new Date(today.getFullYear(), 0, 1)), to };
  return { from: toDateInput(new Date(today.getTime() - 29 * DAY_MS)), to };
}

export default function ReportsTab({ token }) {
  const { lang } = useLanguage();
  const t = translations[lang];

  const [preset, setPreset] = useState("30d");
  const [range, setRange] = useState(() => presetRange("30d"));
  const [groupBy, setGroupBy] = useState("day");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    if (!token) return;
    setLoading(true);
    const qs = `from=${range.from}&to=${range.to}`;

    Promise.all([
      api.get(`/admin/reports/summary?${qs}`, token),
      api.get(`/admin/reports/sales?${qs}&groupBy=${groupBy}`, token),
      api.get(`/admin/reports/top-products?${qs}&limit=10`, token),
      api.get(`/admin/reports/category-breakdown?${qs}`, token),
      api.get(`/admin/reports/inventory?${qs}`, token),
      api.get(`/admin/reports/reviews-summary?${qs}`, token),
    ])
      .then(([summary, sales, topProducts, categories, inventory, reviews]) => {
        setData({ summary, sales, topProducts, categories, inventory, reviews });
        setError("");
      })
      .catch((err) => {
        setError(err.message);
        setData(null);
      })
      .finally(() => setLoading(false));
  }, [token, range, groupBy]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePreset = (value) => {
    setPreset(value);
    if (value !== "custom") setRange(presetRange(value));
  };

  const formatDate = useCallback(
    (value) => {
      const date = new Date(value);
      if (groupBy === "month") {
        return date.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", { month: "short", year: "2-digit" });
      }
      return date.toLocaleDateString(lang === "th" ? "th-TH" : "en-US", { day: "numeric", month: "short" });
    },
    [groupBy, lang]
  );

  const stats = useMemo(() => {
    if (!data) return [];
    const { current, change } = data.summary;
    return [
      { key: "revenue", label: t.statRevenue, value: `฿${current.revenue.toLocaleString()}`, change: change.revenue },
      { key: "orders", label: t.statOrders, value: current.orderCount.toLocaleString(), change: change.orderCount },
      {
        key: "average",
        label: t.statAverage,
        value: `฿${current.averageOrderValue.toLocaleString()}`,
        change: change.averageOrderValue,
      },
      { key: "newCustomers", label: t.statNewCustomers, value: current.newCustomers.toLocaleString(), change: change.newCustomers },
    ];
  }, [data, t]);

  /** สร้าง CSV ฝั่ง client จากข้อมูลที่โหลดมาแล้ว ไม่ต้องยิง API ซ้ำ */
  const exportCsv = () => {
    if (!data) return;

    const escape = (value) => {
      const text = String(value ?? "");
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const section = (title, header, rows) => [
      [title],
      header,
      ...rows,
      [],
    ];

    const table = [
      [t.csvRange, `${range.from} - ${range.to}`],
      [],
      ...section(t.csvSummary, [t.csvMetric, t.csvValue], [
        [t.statRevenue, data.summary.current.revenue],
        [t.statOrders, data.summary.current.orderCount],
        [t.statAverage, data.summary.current.averageOrderValue],
        [t.statItemsSold, data.summary.current.itemsSold],
        [t.statCustomers, data.summary.current.customerCount],
        [t.statNewCustomers, data.summary.current.newCustomers],
      ]),
      ...section(t.chartSalesTitle, [t.csvDate, t.statRevenue, t.statOrders],
        data.sales.points.map((p) => [p.date, p.revenue, p.orderCount])),
      ...section(t.topProductsTitle, [t.colProduct, t.colCategory, t.colQtySold, t.statRevenue],
        data.topProducts.products.map((p) => [p.title, p.category, p.qtySold, p.revenue])),
      ...section(t.chartCategoryTitle, [t.colCategory, t.statRevenue, t.colShare],
        data.categories.categories.map((c) => [c.category, c.revenue, `${c.share}%`])),
      ...section(t.inventoryTitle, [t.colProduct, t.colStock, t.colStockValue],
        [...data.inventory.outOfStock, ...data.inventory.lowStock].map((p) => [p.title, p.stock, p.stock * p.price])),
    ];

    // BOM ให้ Excel อ่านภาษาไทยได้ถูกต้อง
    const csv = "﻿" + table.map((row) => row.map(escape).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hongcha-report-${range.from}-${range.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const changeTone = (value) => {
    if (value === null || value === 0) return "text-content-muted";
    return value > 0 ? "text-matcha" : "text-earth-terracotta";
  };

  return (
    <div className="flex flex-col gap-5 text-left">
      <div className="bg-white rounded-xl border border-hugme-border p-5 shadow-xs flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            value={preset}
            onChange={handlePreset}
            options={[
              { value: "7d", label: t.preset7d },
              { value: "30d", label: t.preset30d },
              { value: "month", label: t.presetMonth },
              { value: "year", label: t.presetYear },
              { value: "custom", label: t.presetCustom },
            ]}
          />

          {preset === "custom" && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={range.from}
                max={range.to}
                onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha"
              />
              <span className="text-content-muted text-sm">-</span>
              <input
                type="date"
                value={range.to}
                min={range.from}
                onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha"
              />
            </div>
          )}

          <CustomSelect
            value={groupBy}
            onChange={setGroupBy}
            options={[
              { value: "day", label: t.groupDay },
              { value: "month", label: t.groupMonth },
            ]}
          />
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={!data}
          className="flex items-center gap-1.5 px-4 py-2 bg-matcha hover:bg-matcha-hover text-white font-bold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <BiDownload size={16} />
          {t.exportCsv}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3.5 py-2.5">{error}</div>
      )}

      {loading ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="bg-white rounded-xl border border-hugme-border p-5 flex flex-col gap-3">
                <SkeletonBox className="h-3 w-24" />
                <SkeletonBox className="h-7 w-32" />
                <SkeletonBox className="h-3 w-20" />
              </div>
            ))}
          </div>
          <div className="bg-white rounded-xl border border-hugme-border p-5">
            <SkeletonBox className="h-4 w-40 mb-4" />
            <SkeletonBox className="h-56 w-full" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-xl border border-hugme-border p-5">
              <SkeletonBox className="h-4 w-40 mb-4" />
              <SkeletonBox className="h-40 w-full" />
            </div>
            <div className="bg-white rounded-xl border border-hugme-border p-5">
              <SkeletonBox className="h-4 w-40 mb-4" />
              <SkeletonBox className="h-40 w-full" />
            </div>
          </div>
        </>
      ) : !data ? (
        <p className="text-content-muted text-sm text-center py-16">{t.noData}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((stat) => (
              <div key={stat.key} className="bg-white rounded-xl border border-hugme-border p-5 shadow-xs">
                <p className="text-content-muted text-xs font-bold mb-1.5">{stat.label}</p>
                <p className="text-2xl font-bold text-content-primary leading-none mb-2">{stat.value}</p>
                <p className={`text-xs font-bold ${changeTone(stat.change)}`}>
                  {stat.change === null
                    ? t.noComparison
                    : `${stat.change > 0 ? "+" : ""}${stat.change}% ${t.vsPrevious}`}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-xl border border-hugme-border p-5 shadow-xs">
            <h3 className="font-bold text-base text-content-primary mb-4">{t.chartSalesTitle}</h3>
            <SalesTrendChart points={data.sales.points} formatDate={formatDate} emptyLabel={t.noData} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-xl border border-hugme-border p-5 shadow-xs">
              <h3 className="font-bold text-base text-content-primary mb-4">{t.chartCategoryTitle}</h3>
              <CategoryDonutChart categories={data.categories.categories} emptyLabel={t.noData} />
            </div>

            <div className="bg-white rounded-xl border border-hugme-border p-5 shadow-xs">
              <h3 className="font-bold text-base text-content-primary mb-4">{t.reviewsTitle}</h3>
              {data.reviews.count === 0 ? (
                <p className="text-content-muted text-sm text-center py-12">{t.noData}</p>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-3xl font-bold text-content-primary">{data.reviews.average}</span>
                    <div>
                      <StarRating rating={data.reviews.average} size={16} />
                      <p className="text-content-muted text-xs mt-0.5">{t.reviewCount(data.reviews.count)}</p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {data.reviews.breakdown.map((row) => (
                      <div key={row.stars} className="flex items-center gap-2.5 text-xs">
                        <span className="w-10 text-content-muted text-right">{t.starsUnit(row.stars)}</span>
                        <div className="flex-1 h-2 bg-hugme-image rounded-full overflow-hidden">
                          <div className="h-full bg-matcha rounded-full" style={{ width: `${row.percentage}%` }} />
                        </div>
                        <span className="w-8 text-content-muted text-right">{row.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-hugme-border p-5 shadow-xs">
            <h3 className="font-bold text-base text-content-primary mb-4">{t.topProductsTitle}</h3>
            {data.topProducts.products.length === 0 ? (
              <p className="text-content-muted text-sm text-center py-8">{t.noData}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="text-content-muted text-xs border-b border-hugme-border">
                      <th className="text-left font-bold py-2 px-2">{t.colProduct}</th>
                      <th className="text-left font-bold py-2 px-2">{t.colCategory}</th>
                      <th className="text-right font-bold py-2 px-2 whitespace-nowrap">{t.colQtySold}</th>
                      <th className="text-right font-bold py-2 px-2 whitespace-nowrap">{t.statRevenue}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topProducts.products.map((product) => (
                      <tr key={product.productId} className="border-b border-hugme-border last:border-0">
                        <td className="py-2.5 px-2 font-bold text-content-primary">{product.title}</td>
                        <td className="py-2.5 px-2 text-content-muted">{product.category}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-content-primary">{product.qtySold}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-earth-brown whitespace-nowrap">
                          ฿{product.revenue.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-hugme-border p-5 shadow-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
              <h3 className="font-bold text-base text-content-primary">{t.inventoryTitle}</h3>
              <div className="flex flex-wrap gap-4 text-xs">
                <span className="text-content-muted">
                  {t.stockValue} <span className="font-bold text-content-primary">฿{data.inventory.stockValue.toLocaleString()}</span>
                </span>
                <span className="text-content-muted">
                  {t.received} <span className="font-bold text-matcha">+{data.inventory.received}</span>
                </span>
                <span className="text-content-muted">
                  {t.removed} <span className="font-bold text-earth-terracotta">-{data.inventory.removed}</span>
                </span>
              </div>
            </div>

            {data.inventory.outOfStock.length === 0 && data.inventory.lowStock.length === 0 ? (
              <p className="text-content-muted text-sm text-center py-8">{t.stockAllHealthy}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="text-content-muted text-xs border-b border-hugme-border">
                      <th className="text-left font-bold py-2 px-2">{t.colProduct}</th>
                      <th className="text-left font-bold py-2 px-2">{t.colCategory}</th>
                      <th className="text-right font-bold py-2 px-2">{t.colStock}</th>
                      <th className="text-right font-bold py-2 px-2 whitespace-nowrap">{t.colStockValue}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.inventory.outOfStock, ...data.inventory.lowStock].map((product) => (
                      <tr
                        key={product.id}
                        className={`border-b border-hugme-border last:border-0 ${
                          product.stock <= 0 ? "bg-hugme-image/50" : "bg-[#FBEEE6]/50"
                        }`}
                      >
                        <td className="py-2.5 px-2 font-bold text-content-primary">{product.title}</td>
                        <td className="py-2.5 px-2 text-content-muted">{product.category}</td>
                        <td
                          className={`py-2.5 px-2 text-right font-bold ${
                            product.stock <= 0 ? "text-content-muted" : "text-earth-terracotta"
                          }`}
                        >
                          {product.stock}
                        </td>
                        <td className="py-2.5 px-2 text-right text-content-muted whitespace-nowrap">
                          ฿{(product.stock * product.price).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
