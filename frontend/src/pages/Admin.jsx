import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { BiChevronRight, BiPlus, BiEdit, BiTrash } from "react-icons/bi";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { api } from "../lib/api";
import ProductImage from "../components/ProductImage";
import StockTab from "../components/admin/StockTab";
import UsersTab from "../components/admin/UsersTab";
import ReportsTab from "../components/admin/ReportsTab";
import Modal from "../components/Modal";
import CustomSelect from "../components/CustomSelect";
import translations from "../i18n/admin";

// เก็บเงินปลายทางเริ่มที่ "รอชำระเงิน" วิธีอื่นเริ่มที่ "ชำระเงินแล้ว" (ตรงกับ backend/src/lib/orderStatus.js)
const orderStatusesFor = (paymentMethod) => [paymentMethod === "cod" ? "pending" : "paid", "shipped", "delivered", "cancelled"];

const emptyProductForm = {
  title: "",
  subtitle: "",
  description: "",
  price: "",
  category: "",
  caffeine: "",
  imagePlaceholder: "",
  imageUrl: "",
  stock: "0",
  images: "",
  flavors: "",
};

export default function Admin() {
  const { isAdmin, token } = useAuth();
  const { lang } = useLanguage();
  const t = translations[lang];

  const [tab, setTab] = useState("reports");

  const [products, setProducts] = useState([]);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [productError, setProductError] = useState("");

  const [confirmTarget, setConfirmTarget] = useState(null); // { kind: "product" | "review", id, name }
  const [actionError, setActionError] = useState("");
  const [orderDetail, setOrderDetail] = useState(null);

  const [orders, setOrders] = useState([]);
  const [orderError, setOrderError] = useState("");
  const [reviews, setReviews] = useState([]);

  const loadProducts = useCallback(() => {
    if (!token) return;
    api.get("/admin/products", token).then((data) => setProducts(data.products)).catch(() => {});
  }, [token]);

  const loadOrders = useCallback(() => {
    if (!token) return;
    api.get("/admin/orders", token).then((data) => setOrders(data.orders)).catch(() => {});
  }, [token]);

  const loadReviews = useCallback(() => {
    if (!token) return;
    api.get("/admin/reviews", token).then((data) => setReviews(data.reviews)).catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!isAdmin) return;
    loadProducts();
    loadOrders();
    loadReviews();
  }, [isAdmin, loadProducts, loadOrders, loadReviews]);

  const openNewProductForm = () => {
    setEditingProductId(null);
    setProductForm(emptyProductForm);
    setProductError("");
    setProductFormOpen(true);
  };

  const openEditProductForm = (prod) => {
    setEditingProductId(prod.id);
    setProductForm({
      title: prod.title,
      subtitle: prod.subtitle,
      description: prod.description,
      price: String(prod.price),
      category: prod.category,
      caffeine: prod.caffeine || "",
      imagePlaceholder: prod.imagePlaceholder,
      imageUrl: prod.imageUrl || "",
      stock: String(prod.stock ?? 0),
      images: (prod.images || []).join("\n"),
      flavors: (prod.flavors || []).join(", "),
    });
    setProductError("");
    setProductFormOpen(true);
  };

  const handleProductSubmit = async (e) => {
    e.preventDefault();
    setProductError("");
    const payload = {
      ...productForm,
      images: productForm.images.split("\n").map((s) => s.trim()).filter(Boolean),
      flavors: productForm.flavors.split(",").map((s) => s.trim()).filter(Boolean),
    };
    try {
      if (editingProductId) {
        await api.patch(`/admin/products/${editingProductId}`, payload, token);
      } else {
        await api.post("/admin/products", payload, token);
      }
      setProductFormOpen(false);
      loadProducts();
    } catch (err) {
      setProductError(err.message);
    }
  };

  const handleOrderStatusChange = async (id, status) => {
    setOrderError("");
    try {
      await api.patch(`/admin/orders/${id}/status`, { status }, token);
    } catch (err) {
      setOrderError(err.message);
    }
    loadOrders();
  };

  const runConfirmedDelete = async () => {
    if (!confirmTarget) return;
    setActionError("");
    try {
      if (confirmTarget.kind === "product") {
        await api.del(`/admin/products/${confirmTarget.id}`, token);
        loadProducts();
      } else {
        await api.del(`/admin/reviews/${confirmTarget.id}`, token);
        loadReviews();
      }
      setConfirmTarget(null);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const statusLabel = (status) =>
    ({ pending: t.statusPending, paid: t.statusPaid, shipped: t.statusShipped, delivered: t.statusDelivered, cancelled: t.statusCancelled }[status] || status);

  if (!isAdmin) {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-16 w-full text-center text-content-primary">
        <h1 className="text-xl font-bold mb-2">{t.accessDeniedTitle}</h1>
        <p className="text-content-muted text-sm mb-6">{t.accessDeniedDesc}</p>
        <Link to="/" className="inline-block px-6 py-3 bg-matcha hover:bg-matcha-hover text-white font-bold text-sm rounded-xl transition-colors">
          {t.backToHome}
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full text-content-primary">
      <div className="flex items-center gap-1.5 text-xs text-content-muted mb-4 text-left">
        <Link to="/" className="hover:text-matcha transition-colors">{t.breadcrumbHome}</Link>
        <BiChevronRight size={14} />
        <span className="text-matcha font-medium">{t.breadcrumbAdmin}</span>
      </div>

      <div className="text-left mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-content-primary">{t.title}</h1>
        <p className="text-content-muted text-xs sm:text-sm mt-1">{t.subtitle}</p>
      </div>

      <div className="flex gap-2 mb-6">
        {["reports", "products", "stock", "orders", "users", "reviews"].map((tabKey) => (
          <button
            key={tabKey}
            type="button"
            onClick={() => setTab(tabKey)}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              tab === tabKey ? "bg-matcha text-white" : "bg-white border border-hugme-border text-content-primary hover:border-matcha"
            }`}
          >
            {t.tabLabels[tabKey]}
          </button>
        ))}
      </div>

      {tab === "products" && (
        <div className="bg-white rounded-xl border border-hugme-border p-6 shadow-xs text-left">
          <div className="flex justify-end mb-4">
            {!productFormOpen && (
              <button
                type="button"
                onClick={openNewProductForm}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-matcha hover:bg-matcha-hover text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
              >
                <BiPlus size={16} />
                {t.addProduct}
              </button>
            )}
          </div>

          {productFormOpen && (
            <form onSubmit={handleProductSubmit} className="flex flex-col gap-3 mb-6 bg-[#FAF8F5] rounded-xl p-4 border border-hugme-border">
              {productError && <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3.5 py-2.5">{productError}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder={t.titleLabel} value={productForm.title} onChange={(e) => setProductForm({ ...productForm, title: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
                <input required placeholder={t.subtitleLabel} value={productForm.subtitle} onChange={(e) => setProductForm({ ...productForm, subtitle: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
              </div>
              <textarea required rows={2} placeholder={t.descriptionLabel} value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha resize-none" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input required type="number" min="0" placeholder={t.priceLabel} value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
                <input required placeholder={t.categoryLabel} value={productForm.category} onChange={(e) => setProductForm({ ...productForm, category: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
                <input placeholder={t.caffeineLabel} value={productForm.caffeine} onChange={(e) => setProductForm({ ...productForm, caffeine: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
                <input required type="number" min="0" step="1" placeholder={t.stockLabel} value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input required placeholder={t.imagePlaceholderLabel} value={productForm.imagePlaceholder} onChange={(e) => setProductForm({ ...productForm, imagePlaceholder: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
                <input placeholder={t.imageUrlLabel} value={productForm.imageUrl} onChange={(e) => setProductForm({ ...productForm, imageUrl: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <textarea rows={3} placeholder={t.imagesLabel} value={productForm.images} onChange={(e) => setProductForm({ ...productForm, images: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha resize-none" />
                <input placeholder={t.flavorsLabel} value={productForm.flavors} onChange={(e) => setProductForm({ ...productForm, flavors: e.target.value })} className="px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha" />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="px-5 py-2 bg-matcha hover:bg-matcha-hover text-white font-bold text-xs rounded-lg transition-colors cursor-pointer">{t.save}</button>
                <button type="button" onClick={() => setProductFormOpen(false)} className="px-5 py-2 border border-hugme-border text-content-primary font-bold text-xs rounded-lg hover:bg-gray-50 transition-colors cursor-pointer">{t.cancel}</button>
              </div>
            </form>
          )}

          <div className="flex flex-col gap-3">
            {products.map((prod) => (
              <div key={prod.id} className="border border-hugme-border rounded-xl p-3 flex items-center gap-3">
                <ProductImage src={prod.imageUrl} alt={prod.title} placeholder={prod.imagePlaceholder} className="w-14 h-14 rounded-lg text-[9px] shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm text-content-primary truncate">{prod.title}</p>
                  <p className="text-content-muted text-xs">{prod.category} · ฿{prod.price}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button type="button" onClick={() => openEditProductForm(prod)} className="text-content-muted hover:text-content-primary cursor-pointer p-1"><BiEdit size={16} /></button>
                  <button type="button" onClick={() => { setActionError(""); setConfirmTarget({ kind: "product", id: prod.id, name: prod.title }); }} className="text-content-muted hover:text-red-500 cursor-pointer p-1"><BiTrash size={16} /></button>
                </div>
              </div>
            ))}
            {products.length === 0 && <p className="text-content-muted text-sm text-center py-4">{t.noProducts}</p>}
          </div>
        </div>
      )}

      {tab === "stock" && <StockTab token={token} />}

      {tab === "users" && <UsersTab token={token} />}

      {tab === "reports" && <ReportsTab token={token} />}

      {tab === "orders" && (
        <div className="flex flex-col gap-3 text-left">
          {orderError && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-600 text-xs sm:text-sm rounded-lg px-3.5 py-2.5">
              {orderError}
            </div>
          )}
          {orders.map((order) => (
            <div key={order.id} className="bg-white rounded-xl border border-hugme-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="min-w-0">
                <p className="font-bold text-sm text-content-primary">#{order.orderNumber}</p>
                <p className="text-content-muted text-xs truncate">
                  {order.user.name} ({order.user.email}) · {order.items.length} {lang === "th" ? "รายการ" : "item(s)"}
                </p>
                <p className="text-content-muted text-[11px] mt-0.5">
                  {new Date(order.createdAt).toLocaleString(lang === "th" ? "th-TH" : "en-US")}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-bold text-earth-brown text-base">฿{order.total.toLocaleString()}</span>
                <button
                  type="button"
                  onClick={() => setOrderDetail(order)}
                  className="px-3 py-1.5 rounded-lg border border-hugme-border bg-white text-content-primary text-xs font-bold hover:border-matcha transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t.viewOrderDetail}
                </button>
                <CustomSelect
                  value={order.status}
                  onChange={(value) => handleOrderStatusChange(order.id, value)}
                  options={orderStatusesFor(order.paymentMethod).map((s) => ({ value: s, label: statusLabel(s) }))}
                />
              </div>
            </div>
          ))}
          {orders.length === 0 && <p className="text-content-muted text-sm text-center py-12">{t.noOrders}</p>}
        </div>
      )}

      {tab === "reviews" && (
        <div className="flex flex-col gap-3 text-left">
          {reviews.map((rev) => (
            <div key={rev.id} className="bg-white rounded-xl border border-hugme-border p-4 flex justify-between items-start gap-3 shadow-xs">
              <div className="min-w-0">
                <p className="font-bold text-sm text-content-primary">{rev.user.name} <span className="font-normal text-content-muted">→ {rev.product.title}</span></p>
                <p className="text-content-muted text-xs mb-1">{"★".repeat(rev.rating)}{"☆".repeat(5 - rev.rating)}</p>
                <p className="text-content-primary text-sm">{rev.comment}</p>
              </div>
              <button type="button" onClick={() => { setActionError(""); setConfirmTarget({ kind: "review", id: rev.id, name: rev.product.title }); }} className="text-content-muted hover:text-red-500 cursor-pointer p-1 shrink-0"><BiTrash size={16} /></button>
            </div>
          ))}
          {reviews.length === 0 && <p className="text-content-muted text-sm text-center py-12">{t.noReviews}</p>}
        </div>
      )}

      <Modal
        open={!!orderDetail}
        onClose={() => setOrderDetail(null)}
        title={orderDetail ? t.orderDetailTitle(orderDetail.orderNumber) : ""}
      >
        {orderDetail && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-matcha-soft text-matcha">
                {statusLabel(orderDetail.status)}
              </span>
              <span className="text-content-muted text-xs">
                {new Date(orderDetail.createdAt).toLocaleString(lang === "th" ? "th-TH" : "en-US")}
              </span>
            </div>

            <div>
              <h3 className="font-bold text-sm text-content-primary mb-2">{t.orderItemsHeading}</h3>
              <ul className="flex flex-col gap-2 list-none m-0 p-0">
                {orderDetail.items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start justify-between gap-3 border border-hugme-border rounded-lg px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-content-primary">{item.name}</p>
                      {item.size && <p className="text-content-muted text-xs mt-0.5">{t.sizePrefix} {item.size}</p>}
                      <p className="text-content-muted text-xs">฿{item.price.toLocaleString()} × {item.qty}</p>
                    </div>
                    <span className="font-bold text-sm text-earth-brown whitespace-nowrap">
                      ฿{(item.price * item.qty).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-bold text-sm text-content-primary mb-2">{t.shippingHeading}</h3>
              <div className="bg-hugme-section border border-hugme-border rounded-lg px-3 py-2.5 text-sm text-content-primary">
                <p className="font-bold">{orderDetail.fullName}</p>
                <p className="text-content-muted text-xs mt-0.5">{orderDetail.phone} · {orderDetail.email}</p>
                <p className="text-content-muted text-xs mt-1">
                  {orderDetail.address} {orderDetail.province} {orderDetail.postalCode}
                </p>
                <p className="text-content-muted text-xs mt-1">
                  {t.shippingMethodLabel} {t.shippingMethods[orderDetail.shippingMethod] || orderDetail.shippingMethod}
                  {" · "}
                  {t.paymentMethodLabel} {t.paymentMethods[orderDetail.paymentMethod] || orderDetail.paymentMethod}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 text-sm border-t border-hugme-border pt-3">
              <div className="flex justify-between text-content-muted">
                <span>{t.subtotalLabel}</span>
                <span>฿{orderDetail.subtotal.toLocaleString()}</span>
              </div>
              {orderDetail.discount > 0 && (
                <div className="flex justify-between text-earth-terracotta">
                  <span>{t.discountLabel}</span>
                  <span>-฿{orderDetail.discount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-content-muted">
                <span>{t.shippingCostLabel}</span>
                <span>฿{orderDetail.shippingCost.toLocaleString()}</span>
              </div>
              <div className="flex justify-between font-bold text-base text-content-primary pt-1.5 border-t border-hugme-border">
                <span>{t.totalLabel}</span>
                <span className="text-earth-brown">฿{orderDetail.total.toLocaleString()}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        title={confirmTarget?.kind === "review" ? t.deleteReviewTitle : t.deleteProductTitle}
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmTarget(null)}
              className="px-4 py-2 border border-hugme-border text-content-primary font-bold text-xs rounded-lg hover:bg-hugme-section transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={runConfirmedDelete}
              className="px-5 py-2 bg-earth-terracotta hover:bg-[#A63D1F] text-white font-bold text-xs rounded-lg transition-colors cursor-pointer"
            >
              {t.confirmDeleteAction}
            </button>
          </>
        }
      >
        <p className="text-content-primary text-sm">
          {confirmTarget?.kind === "review"
            ? t.deleteReviewBody
            : t.deleteProductBody(confirmTarget?.name || "")}
        </p>
        {actionError && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3 py-2 mt-3">
            {actionError}
          </div>
        )}
      </Modal>
    </div>
  );
}
