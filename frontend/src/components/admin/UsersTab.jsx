import { useState, useEffect, useCallback } from "react";
import { BiSearch, BiEdit, BiX } from "react-icons/bi";
import { FiSlash, FiCheckCircle } from "react-icons/fi";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";
import Modal from "../Modal";
import CustomSelect from "../CustomSelect";
import { SkeletonBox } from "../Skeleton";
import translations from "../../i18n/usersTab";

const PAGE_SIZE = 20;

export default function UsersTab({ token }) {
  const { lang } = useLanguage();
  const { user: currentUser } = useAuth();
  const t = translations[lang];

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [error, setError] = useState("");

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", phone: "", role: "user" });
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);

  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendError, setSuspendError] = useState("");

  const load = useCallback(() => {
    if (!token) return;
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (search.trim()) params.set("search", search.trim());
    if (statusFilter) params.set("status", statusFilter);
    if (roleFilter) params.set("role", roleFilter);

    api
      .get(`/admin/users?${params}`, token)
      .then((data) => {
        setUsers(data.users);
        setTotal(data.total);
        setError("");
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token, page, search, statusFilter, roleFilter]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  // เปลี่ยนตัวกรองแล้วต้องกลับไปหน้าแรก ไม่งั้นอาจค้างอยู่หน้าที่ไม่มีข้อมูลแล้ว
  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, roleFilter]);

  const openEdit = (user) => {
    setEditTarget(user);
    setEditForm({ name: user.name, phone: user.phone || "", role: user.role });
    setEditError("");
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setEditError("");
    try {
      await api.patch(`/admin/users/${editTarget.id}`, editForm, token);
      setEditTarget(null);
      load();
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmSuspend = async () => {
    setSuspendError("");
    try {
      await api.patch(`/admin/users/${suspendTarget.id}`, { isActive: !suspendTarget.isActive }, token);
      setSuspendTarget(null);
      load();
    } catch (err) {
      setSuspendError(err.message);
    }
  };

  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);

  return (
    <div className="bg-white rounded-xl border border-hugme-border p-5 sm:p-6 shadow-xs text-left">
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between mb-5">
        <div className="relative w-full lg:w-72">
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

        <div className="flex flex-wrap items-center gap-2">
          <CustomSelect
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "", label: t.statusAll },
              { value: "active", label: t.statusActive },
              { value: "suspended", label: t.statusSuspended },
            ]}
          />
          <CustomSelect
            value={roleFilter}
            onChange={setRoleFilter}
            options={[
              { value: "", label: t.roleAll },
              { value: "user", label: t.roleUser },
              { value: "admin", label: t.roleAdmin },
            ]}
          />
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3.5 py-2.5 mb-4">{error}</div>
      )}

      {loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="border border-hugme-border rounded-xl p-3 flex items-center gap-3">
              <div className="flex-1 flex flex-col gap-2">
                <SkeletonBox className="h-3.5 w-48" />
                <SkeletonBox className="h-3 w-32" />
              </div>
              <SkeletonBox className="h-8 w-24" />
            </div>
          ))}
        </div>
      ) : users.length === 0 ? (
        <p className="text-content-muted text-sm text-center py-10">{t.empty}</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-content-muted text-xs border-b border-hugme-border">
                  <th className="text-left font-bold py-2.5 px-2">{t.colName}</th>
                  <th className="text-left font-bold py-2.5 px-2">{t.colRole}</th>
                  <th className="text-right font-bold py-2.5 px-2 whitespace-nowrap">{t.colOrders}</th>
                  <th className="text-right font-bold py-2.5 px-2 whitespace-nowrap">{t.colSpent}</th>
                  <th className="text-left font-bold py-2.5 px-2 whitespace-nowrap">{t.colJoined}</th>
                  <th className="text-left font-bold py-2.5 px-2">{t.colStatus}</th>
                  <th className="py-2.5 px-2" />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => {
                  const isSelf = user.id === currentUser?.id;
                  return (
                    <tr
                      key={user.id}
                      className={`border-b border-hugme-border last:border-0 ${user.isActive ? "" : "bg-hugme-image/50"}`}
                    >
                      <td className="py-3 px-2">
                        <p className="font-bold text-content-primary">
                          {user.name}
                          {isSelf && <span className="text-content-muted font-normal"> {t.youSuffix}</span>}
                        </p>
                        <p className="text-content-muted text-xs">{user.email}</p>
                        {user.phone && <p className="text-content-muted text-xs">{user.phone}</p>}
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            user.role === "admin" ? "bg-matcha-soft text-matcha" : "bg-hugme-section text-content-muted"
                          }`}
                        >
                          {user.role === "admin" ? t.roleAdmin : t.roleUser}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right font-bold text-content-primary">{user.orderCount}</td>
                      <td className="py-3 px-2 text-right font-bold text-earth-brown whitespace-nowrap">
                        ฿{user.totalSpent.toLocaleString()}
                      </td>
                      <td className="py-3 px-2 text-content-muted text-xs whitespace-nowrap">
                        {new Date(user.createdAt).toLocaleDateString(lang === "th" ? "th-TH" : "en-US")}
                      </td>
                      <td className="py-3 px-2">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            user.isActive ? "bg-matcha-soft text-matcha" : "bg-[#FBEEE6] text-earth-terracotta"
                          }`}
                        >
                          {user.isActive ? t.statusActive : t.statusSuspended}
                        </span>
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-1 justify-end">
                          <button
                            type="button"
                            onClick={() => openEdit(user)}
                            aria-label={t.editAction}
                            className="w-8 h-8 rounded-lg border border-hugme-border bg-white flex items-center justify-center text-content-muted hover:text-content-primary hover:border-matcha transition-colors cursor-pointer"
                          >
                            <BiEdit size={15} />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            title={isSelf ? t.cannotActOnSelf : undefined}
                            onClick={() => {
                              setSuspendError("");
                              setSuspendTarget(user);
                            }}
                            aria-label={user.isActive ? t.suspendAction : t.restoreAction}
                            className="w-8 h-8 rounded-lg border border-hugme-border bg-white flex items-center justify-center text-content-muted hover:text-earth-terracotta hover:border-earth-terracotta transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-content-muted disabled:hover:border-hugme-border"
                          >
                            {user.isActive ? <FiSlash size={15} /> : <FiCheckCircle size={15} />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-5 text-xs font-semibold">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                className="px-3 h-8 rounded-lg border border-hugme-border bg-white text-content-primary hover:border-matcha transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {t.previous}
              </button>
              <span className="text-content-muted">{t.pageOf(page, totalPages)}</span>
              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                className="px-3 h-8 rounded-lg border border-hugme-border bg-white text-content-primary hover:border-matcha transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {t.next}
              </button>
            </div>
          )}
        </>
      )}

      <Modal
        open={!!editTarget}
        onClose={() => setEditTarget(null)}
        title={t.editTitle(editTarget?.name || "")}
        maxWidth="max-w-md"
      >
        <form onSubmit={submitEdit} className="flex flex-col gap-3">
          {editError && (
            <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3 py-2">{editError}</div>
          )}

          <p className="text-content-muted text-xs">{editTarget?.email}</p>

          <div>
            <label className="block text-content-primary font-bold text-xs mb-1">{t.nameLabel}</label>
            <input
              required
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha"
            />
          </div>

          <div>
            <label className="block text-content-primary font-bold text-xs mb-1">{t.phoneLabel}</label>
            <input
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-hugme-border bg-white text-sm focus:outline-none focus:border-matcha"
            />
          </div>

          <div>
            <label className="block text-content-primary font-bold text-xs mb-1">{t.roleLabel}</label>
            <CustomSelect
              value={editForm.role}
              onChange={(value) => setEditForm({ ...editForm, role: value })}
              options={[
                { value: "user", label: t.roleUser },
                { value: "admin", label: t.roleAdmin },
              ]}
            />
            {editTarget?.id === currentUser?.id && (
              <p className="text-content-muted text-[11px] mt-1">{t.cannotActOnSelf}</p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 border border-hugme-border text-content-primary font-bold text-xs rounded-lg hover:bg-hugme-section transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-matcha hover:bg-matcha-hover text-white font-bold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.save}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!suspendTarget}
        onClose={() => setSuspendTarget(null)}
        title={suspendTarget?.isActive ? t.suspendTitle : t.restoreTitle}
        maxWidth="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSuspendTarget(null)}
              className="px-4 py-2 border border-hugme-border text-content-primary font-bold text-xs rounded-lg hover:bg-hugme-section transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={confirmSuspend}
              className={`px-5 py-2 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer ${
                suspendTarget?.isActive
                  ? "bg-earth-terracotta hover:bg-[#A63D1F]"
                  : "bg-matcha hover:bg-matcha-hover"
              }`}
            >
              {suspendTarget?.isActive ? t.suspendAction : t.restoreAction}
            </button>
          </>
        }
      >
        <p className="text-content-primary text-sm">
          {suspendTarget?.isActive
            ? t.suspendBody(suspendTarget?.name || "")
            : t.restoreBody(suspendTarget?.name || "")}
        </p>
        {suspendError && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg px-3 py-2 mt-3">
            {suspendError}
          </div>
        )}
      </Modal>
    </div>
  );
}
