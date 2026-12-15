import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import { BiChevronRight } from "react-icons/bi";
import { useLanguage } from "../context/LanguageContext";
import translations from "../i18n/policies";
import footerTranslations from "../i18n/footer";

const TOPICS = ["shipping", "returns", "faq", "terms", "privacy"];

export default function Policies() {
  const { topic } = useParams();
  const { lang } = useLanguage();
  const t = translations[lang];
  const contact = footerTranslations[lang];

  if (!TOPICS.includes(topic)) return <Navigate to="/policies/shipping" replace />;

  const current = t.topics[topic];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full text-content-primary text-left">
      <div className="flex items-center gap-1.5 text-xs text-content-muted mb-4">
        <Link to="/" className="hover:text-matcha transition-colors">{t.breadcrumbHome}</Link>
        <BiChevronRight size={14} />
        <span className="text-matcha font-medium">{current.title}</span>
      </div>

      <h1 className="text-2xl sm:text-3xl font-bold mb-6">{current.title}</h1>

      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-start">
        <nav aria-label={t.menuLabel} className="flex flex-wrap md:flex-col gap-2">
          {TOPICS.map((key) => (
            <NavLink
              key={key}
              to={`/policies/${key}`}
              className={({ isActive }) =>
                `px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors ${
                  isActive ? "bg-matcha text-white" : "bg-white border border-hugme-border hover:border-matcha"
                }`
              }
            >
              {t.topics[key].title}
            </NavLink>
          ))}
        </nav>

        <div className="bg-white rounded-xl border border-hugme-border p-6 sm:p-8 shadow-xs flex flex-col gap-6">
          {current.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="font-bold text-base mb-2">{section.heading}</h2>
              {section.items.length === 1 ? (
                <p className="text-content-muted text-sm leading-relaxed">{section.items[0]}</p>
              ) : (
                <ul className="list-disc pl-5 flex flex-col gap-1.5 text-content-muted text-sm leading-relaxed">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <section className="border-t border-hugme-border pt-5">
            <h2 className="font-bold text-base mb-2">{t.contactHeading}</h2>
            <ul className="flex flex-col gap-1 text-content-muted text-sm">
              <li>{contact.address}</li>
              <li>{contact.phone}</li>
              <li>{contact.email}</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
