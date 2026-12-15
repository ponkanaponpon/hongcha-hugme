import { Link } from "react-router-dom";
import { BiLeaf } from "react-icons/bi";
import { FaFacebookF, FaInstagram, FaTwitter, FaLine } from "react-icons/fa";
import { useLanguage } from "../context/LanguageContext";
import { SOCIAL_LINKS } from "../lib/socialLinks";
import translations from "../i18n/footer";

const SOCIAL_ICONS = [
  { key: "facebook", label: "Facebook", Icon: FaFacebookF },
  { key: "instagram", label: "Instagram", Icon: FaInstagram },
  { key: "twitter", label: "Twitter", Icon: FaTwitter },
  { key: "line", label: "LINE", Icon: FaLine },
];

export default function Footer() {
  const { lang } = useLanguage();
  const t = translations[lang];
  const socialLinks = SOCIAL_ICONS.filter(({ key }) => SOCIAL_LINKS[key]);

  return (
    <footer className="w-full bg-hugme-section border-t border-hugme-border mt-16 text-content-primary">
      <div className={`max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 ${socialLinks.length > 0 ? "md:grid-cols-4" : "md:grid-cols-3"} gap-8 text-left text-xs sm:text-sm`}>
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-matcha-soft flex justify-center items-center">
              <BiLeaf className="text-matcha text-lg" />
            </div>
            <div className="flex flex-col">
              <span className="text-content-primary font-bold leading-tight">{t.brandName}</span>
              <span className="text-content-muted text-[8px] tracking-widest font-semibold uppercase">{t.tagline}</span>
            </div>
          </div>
          <p className="text-content-muted leading-relaxed text-xs">
            {t.description}
          </p>
        </div>

        <div>
          <h3 className="font-bold text-content-primary text-sm mb-3">{t.contactHeading}</h3>
          <ul className="flex flex-col gap-2 text-content-muted text-xs">
            <li>{t.address}</li>
            <li>{t.phone}</li>
            <li>{t.email}</li>
          </ul>
        </div>

        <div>
          <h3 className="font-bold text-content-primary text-sm mb-3">{t.policiesHeading}</h3>
          <ul className="flex flex-col gap-2 text-content-muted text-xs">
            <li><Link to="/policies/shipping" className="hover:text-matcha underline">{t.shippingPolicy}</Link></li>
            <li><Link to="/policies/returns" className="hover:text-matcha underline">{t.refundPolicy}</Link></li>
            <li><Link to="/policies/faq" className="hover:text-matcha underline">{t.faqs}</Link></li>
          </ul>
        </div>

        {socialLinks.length > 0 && (
          <div>
            <h3 className="font-bold text-content-primary text-sm mb-3">{t.socialHeading}</h3>
            <div className="flex gap-2">
              {socialLinks.map(({ key, label, Icon }) => (
                <a
                  key={key}
                  href={SOCIAL_LINKS[key]}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={label}
                  className="w-8 h-8 rounded-full bg-white border border-hugme-border flex items-center justify-center text-content-primary hover:text-matcha hover:border-matcha transition-colors"
                >
                  <Icon size={14} />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-hugme-border max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row justify-between items-center text-content-muted text-[11px] gap-2">
        <span>{t.copyright}</span>
      </div>
    </footer>
  );
}
