import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { FiUser, FiCreditCard, FiGlobe, FiGrid, FiLogOut, FiCheck } from "react-icons/fi";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import translations from "../i18n/accountDropdown";

const TRIGGER_SIZE = 40;
const PANEL_WIDTH = 224;

// สปริงชุดเดียวกันทั้งกล่องและแถบไฮไลต์ เพื่อให้จังหวะการเคลื่อนไหวรู้สึกเป็นชิ้นเดียวกัน
const PANEL_SPRING = { type: "spring", damping: 34, stiffness: 380, mass: 0.8 };
const INDICATOR_SPRING = { type: "spring", damping: 30, stiffness: 520, mass: 0.8 };
const EASE_OUT_QUINT = [0.23, 1, 0.32, 1];

/** วัดความสูงของเนื้อหาแบบสดๆ เพื่อให้กล่องขยายพอดีกับเมนูที่แสดงอยู่จริง */
function useMeasuredHeight(ref, deps) {
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    setHeight(el.offsetHeight);
    const observer = new ResizeObserver(([entry]) => {
      setHeight(entry.target.offsetHeight);
    });
    observer.observe(el);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return height;
}

export default function AccountDropdown() {
  const { user, logout, isAdmin } = useAuth();
  const { lang, setLang } = useLanguage();
  const t = translations[lang];
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [showLangSubmenu, setShowLangSubmenu] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);

  const containerRef = useRef(null);
  const contentRef = useRef(null);
  const contentHeight = useMeasuredHeight(contentRef, [open, showLangSubmenu, isAdmin, lang]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setShowLangSubmenu(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        setShowLangSubmenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const close = () => {
    setOpen(false);
    setShowLangSubmenu(false);
    setHoveredId(null);
  };

  const menuItems = [
    { id: "account", label: t.account, icon: FiUser, onSelect: () => navigate("/account") },
    { id: "payment", label: t.payment, icon: FiCreditCard, onSelect: () => navigate("/payment") },
    ...(isAdmin ? [{ id: "admin", label: t.admin, icon: FiGrid, onSelect: () => navigate("/admin") }] : []),
    { id: "language", label: t.language, icon: FiGlobe, expandable: true },
    { id: "divider" },
    { id: "logout", label: t.logout, icon: FiLogOut, danger: true, onSelect: logout },
  ];

  const handleSelect = (item) => {
    if (item.expandable) {
      setShowLangSubmenu((s) => !s);
      return;
    }
    close();
    item.onSelect?.();
  };

  return (
    <div ref={containerRef} className="relative" style={{ width: TRIGGER_SIZE, height: TRIGGER_SIZE }}>
      <motion.div
        layout
        initial={false}
        animate={{
          width: open ? PANEL_WIDTH : TRIGGER_SIZE,
          height: open ? Math.max(TRIGGER_SIZE, contentHeight) : TRIGGER_SIZE,
          borderRadius: open ? 16 : 999,
        }}
        transition={PANEL_SPRING}
        onClick={() => !open && setOpen(true)}
        className="absolute top-0 right-0 bg-white border border-hugme-border shadow-lg overflow-hidden origin-top-right cursor-pointer"
      >
        <motion.div
          initial={false}
          animate={{ opacity: open ? 0 : 1, scale: open ? 0.8 : 1 }}
          transition={{ duration: 0.15 }}
          style={{ pointerEvents: open ? "none" : "auto" }}
          className="absolute inset-0 flex items-center justify-center text-content-primary"
        >
          <FiUser size={20} />
        </motion.div>

        <div ref={contentRef}>
          <motion.div
            initial={false}
            animate={{ opacity: open ? 1 : 0 }}
            transition={{ duration: 0.2, delay: open ? 0.08 : 0 }}
            style={{ pointerEvents: open ? "auto" : "none" }}
            className="p-2"
          >
            <div className="flex items-center gap-2.5 px-2 pt-1 pb-2.5 mb-1 border-b border-hugme-border">
              <FiUser size={18} className="text-content-primary shrink-0" />
              <span className="font-semibold text-content-primary text-sm truncate">
                {user?.name || t.account}
              </span>
            </div>

            <ul className="flex flex-col gap-0.5 list-none m-0 p-0">
              {menuItems.map((item, index) => {
                if (item.id === "divider") {
                  return <li key={item.id} className="border-t border-hugme-border my-1.5" />;
                }

                const Icon = item.icon;
                const showIndicator = hoveredId === item.id || (item.expandable && showLangSubmenu);

                return (
                  <li key={item.id}>
                    <motion.button
                      type="button"
                      initial={false}
                      animate={{ opacity: open ? 1 : 0, x: open ? 0 : 8 }}
                      transition={{
                        delay: open ? 0.06 + index * 0.02 : 0,
                        duration: 0.15,
                        ease: EASE_OUT_QUINT,
                      }}
                      onClick={() => handleSelect(item)}
                      onMouseEnter={() => setHoveredId(item.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      className={`relative w-full flex items-center gap-3 pl-3 pr-2 py-2 rounded-lg text-sm text-left transition-colors duration-200 cursor-pointer ${
                        item.danger
                          ? showIndicator
                            ? "text-earth-terracotta"
                            : "text-content-muted"
                          : showIndicator
                            ? "text-content-primary"
                            : "text-content-muted"
                      }`}
                    >
                      {showIndicator && (
                        <>
                          <motion.span
                            layoutId="accountMenuHighlight"
                            transition={INDICATOR_SPRING}
                            className={`absolute inset-0 rounded-lg ${
                              item.danger ? "bg-earth-terracotta/10" : "bg-hugme-section"
                            }`}
                          />
                          <motion.span
                            layoutId="accountMenuBar"
                            transition={INDICATOR_SPRING}
                            className={`absolute left-0 top-0 bottom-0 my-auto w-[3px] h-5 rounded-full ${
                              item.danger ? "bg-earth-terracotta" : "bg-matcha"
                            }`}
                          />
                        </>
                      )}
                      <Icon size={17} className="relative z-10 shrink-0" />
                      <span className="relative z-10 font-medium">{item.label}</span>
                    </motion.button>

                    {item.expandable && showLangSubmenu && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        transition={{ duration: 0.2, ease: EASE_OUT_QUINT }}
                        className="overflow-hidden"
                      >
                        <div className="flex flex-col gap-0.5 pl-9 pr-2 pt-1">
                          {[
                            { code: "th", label: t.thai },
                            { code: "en", label: t.english },
                          ].map((option) => (
                            <button
                              key={option.code}
                              type="button"
                              onClick={() => {
                                setLang(option.code);
                                close();
                              }}
                              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-sm transition-colors duration-150 cursor-pointer ${
                                lang === option.code
                                  ? "font-bold text-matcha bg-matcha-soft/40"
                                  : "text-content-muted hover:text-content-primary hover:bg-hugme-section"
                              }`}
                            >
                              <span>{option.label}</span>
                              {lang === option.code && <FiCheck size={14} />}
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </li>
                );
              })}
            </ul>
          </motion.div>
        </div>
      </motion.div>
    </div>
  );
}
