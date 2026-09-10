import { useState, useEffect, useCallback } from "react";
import { BiSearch, BiPlus, BiMinus, BiHistory, BiX } from "react-icons/bi";
import { api } from "../../lib/api";
import { useLanguage } from "../../context/LanguageContext";
import ProductImage from "../ProductImage";
import Modal from "../Modal";
import { SkeletonBox } from "../Skeleton";
import translations from "../../i18n/stockTab";

const FILTERS = ["all", "low", "out"];

export default function StockTab({ token }) {
  const { lang } = useLanguage();
  const t = translations[lang];

  const [products, setProducts] = useState([]);
  const [threshold, setThreshold] = useState(5);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [draftStock, setDraftStock] = useState({});

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [adjustError, setAdjustError] = useState("");

  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(() => {
    if (!token) return;
    setLoading(true);
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    if (filter !== "all") params.set("filter", filter);

    api
      .get(`/admin/stock${params.toString() ? `?${params}` : ""}`, token)
      .then((data) => {
        setProducts(data.products);
        setThreshold(data.lowStockThreshold);
        setError("");
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token, search, filter]);

  // หน่วงตอนพิมพ์ค้นหา ไม่ให้ยิง API ทุกตัวอักษร
  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  const applyDelta = async (product, delta, note) => {
    setBusyId(product.id);
    setError("");
    try {
      await api.patch(`/admin/products/${product.id}/stock`, { delta, note }, token);
      load();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  /** ตั้งจำนวนคงเหลือใหม่ไปเลย ใช้ตอนนับสต๊อกจริงแล้วมาคีย์ตัวเลขที่นับได้ */
  const applySet = async (product, value) => {
    const target = Number(value);
    if (!Number.isInteger(target) || target < 0) {
      setError(t.setInvalid);
      return false;
    }
    if (target === product.stock) return true;

    setBusyId(product.id);
    setError("");
    try {
      await api.patch(`/admin/products/${product.id}/stock`, { set: target, note: t.setNote }, token);
      load();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const openAdjust = (product) => {
    setAdjustTarget(product);
    setAdjustAmount("");
    setAdjustNote("");
    setAdjustError("");
  };

  const submitAdjust = async (e) => {
    e.preventDefault();
    const delta = Number(adjustAmount);
    if (!Number.isInteger(delta) || delta === 0) {
      setAdjustError(t.adjustInvalid);
      return;
    }
    setAdjustError("");
    const ok = await applyDelta(adjustTarget, delta, adjustNote.trim());
    if (ok) setAdjustTarget(null);
    else setAdjustError(t.adjustFailed);
  };

  const openHistory = async (product) => {
    setHistoryTarget(product);
    setHistoryLoading(true);
    setHistoryRows([]);
    try {
      const data = await api.get(`/admin/products/${product.id}/stock-movements?limit=50`, token);
      setHistoryRows(data.movements);
    } catch (err) {
      setError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  const toneFor = (stock) => {
    if (stock <= 0) return { row: "bg-hugme-image/60", label: t.statusOut, chip: "bg-hugme-image text-content-muted" };
    if (stock <= threshold) return { row: "bg-[#FBEEE6]/60", label: t.statusLow, chip: "bg-[#FBEEE6] text-earth-terracotta" };
    return { row: "", label: t.statusReady, chip: "bg-matcha-soft text-matcha" };
  };

  const reasonLabel = (reason) => t.reasons[reason] || reason;

  return (
    <div className="bg-white rounded-xl border border-hugme-border p-5 sm:p-6 shadow-xs text-left">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between mb-5">
        <div className="relative w-full sm:w-72">
          <BiSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-content-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-8 py-2 rounded-lg border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-primary cursor-pointer"
            >
              <BiX size={16} />
            </button>
          )}
        </div>

        <div className="flex gap-2">
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                filter === key
                  ? "bg-matcha text-white"
                  : "bg-white border border-hugme-border text-content-primary hover:border-matcha"
              }`}
            >
              {t.filters[key]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3.5 py-2.5 mb-4">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="border border-hugme-border rounded-xl p-3 flex items-center gap-3">
              <SkeletonBox className="w-12 h-12 shrink-0" />
              <div className="flex-1 flex flex-col gap-2">
                <SkeletonBox className="h-3.5 w-40" />
                <SkeletonBox className="h-3 w-24" />
              </div>
              <SkeletonBox className="h-8 w-32" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <p className="text-content-muted text-sm text-center py-10">{t.empty}</p>
      ) : (
        <div className="flex flex-col gap-2">
          {products.map((prod) => {
            const tone = toneFor(prod.stock);
            const busy = busyId === prod.id;

            return (
              <div
                key={prod.id}
                className={`border border-hugme-border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3 ${tone.row}`}
              >
                <ProductImage
                  src={prod.imageUrl}
                  alt={prod.title}
                  placeholder={prod.imagePlaceholder}
                  className="w-12 h-12 rounded-lg text-[9px] shrink-0"
                />

                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-content-primary truncate">{prod.title}</p>
                  <p className="text-content-muted text-xs">
                    {prod.category} · ฿{prod.price.toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${tone.chip}`}>{tone.label}</span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={busy || prod.stock <= 0}
                      onClick={() => applyDelta(prod, -1, t.quickDecreaseNote)}
                      aria-label={t.decreaseOne}
                      className="w-8 h-8 rounded-lg border border-hugme-border bg-white flex items-center justify-center text-content-primary hover:border-matcha transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <BiMinus size={16} />
                    </button>

                    {/* พิมพ์จำนวนที่นับได้ลงไปตรงๆ ได้เลย ไม่ต้องกดทีละหนึ่ง */}
                    <input
                      type="number"
                      min="0"
                      step="1"
                      disabled={busy}
                      aria-label={t.stockValueLabel(prod.title)}
                      value={draftStock[prod.id] ?? prod.stock}
                      onChange={(e) => setDraftStock((d) => ({ ...d, [prod.id]: e.target.value }))}
                      onFocus={(e) => e.target.select()}
                      onBlur={async (e) => {
                        const ok = await applySet(prod, e.target.value);
                        setDraftStock((d) => {
                          const next = { ...d };
                          delete next[prod.id];
                          return next;
                        });
                        if (!ok) return;
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") {
                          setDraftStock((d) => {
                            const next = { ...d };
                            delete next[prod.id];
                            return next;
                          });
                          e.currentTarget.blur();
                        }
                      }}
                      className="w-20 h-8 px-2 rounded-lg border border-hugme-border bg-white text-center font-bold text-content-primary focus:outline-none focus:border-matcha disabled:opacity-60"
                    />

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => applyDelta(prod, 1, t.quickIncreaseNote)}
                      aria-label={t.increaseOne}
                      className="w-8 h-8 rounded-lg border border-hugme-border bg-white flex items-center justify-center text-content-primary hover:border-matcha transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <BiPlus size={16} />
                    </button>

                    <button
                      type="button"
                      onClick={() => openAdjust(prod)}
                      className="px-3 h-8 rounded-lg border border-hugme-border bg-white text-content-primary text-xs font-bold hover:border-matcha transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {t.adjustButton}
                    </button>
                    <button
                      type="button"
                      onClick={() => openHistory(prod)}
                      aria-label={t.historyButton}
                      className="w-8 h-8 rounded-lg border border-hugme-border bg-white flex items-center justify-center text-content-muted hover:text-content-primary hover:border-matcha transition-colors cursor-pointer"
                    >
                      <BiHistory size={16} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={!!adjustTarget}
        onClose={() => setAdjustTarget(null)}
        title={t.adjustTitle(adjustTarget?.title || "")}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitAdjust} className="flex flex-col gap-3" id="stock-adjust-form">
          {adjustError && (
            <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3 py-2">
              {adjustError}
            </div>
          )}

          <p className="text-content-muted text-xs">
            {t.currentStock} <span className="font-bold text-content-primary">{adjustTarget?.stock}</span>
          </p>

          <div>
            <label className="block text-content-primary font-bold text-xs mb-1">{t.amountLabel}</label>
            <input
              type="number"
              step="1"
              value={adjustAmount}
              onChange={(e) => setAdjustAmount(e.target.value)}
              placeholder={t.amountPlaceholder}
              className="w-full px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha"
            />
            <p className="text-content-muted text-[11px] mt-1">{t.amountHint}</p>
          </div>

          <div>
            <label className="block text-content-primary font-bold text-xs mb-1">{t.noteLabel}</label>
            <input
              type="text"
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              placeholder={t.notePlaceholder}
              className="w-full px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="px-4 py-2 border border-hugme-border text-content-primary font-bold text-xs rounded-lg hover:bg-hugme-section transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={busyId === adjustTarget?.id}
              className="px-5 py-2 bg-matcha hover:bg-matcha-hover text-white font-bold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.confirmAdjust}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!historyTarget}
        onClose={() => setHistoryTarget(null)}
        title={t.historyTitle(historyTarget?.title || "")}
      >
        {historyLoading ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <SkeletonBox key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : historyRows.length === 0 ? (
          <p className="text-content-muted text-sm text-center py-6">{t.historyEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-2 list-none m-0 p-0">
            {historyRows.map((row) => (
              <li
                key={row.id}
                className="flex items-start justify-between gap-3 border border-hugme-border rounded-lg px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-content-primary">{reasonLabel(row.reason)}</p>
                  {row.note && <p className="text-content-muted text-xs mt-0.5 break-words">{row.note}</p>}
                  <p className="text-content-muted text-[11px] mt-0.5">
                    {new Date(row.createdAt).toLocaleString(lang === "th" ? "th-TH" : "en-US")}
                  </p>
                </div>
                <span
                  className={`font-bold text-sm shrink-0 ${
                    row.delta > 0 ? "text-matcha" : "text-earth-terracotta"
                  }`}
                >
                  {row.delta > 0 ? `+${row.delta}` : row.delta}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  );
}
