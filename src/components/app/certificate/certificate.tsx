import { Google_Sans, Noto_Sans_KR, Noto_Sans_SC } from "next/font/google";
import qrcode from "qrcode-generator";
import { CERTIFICATE_TEXT } from "@/lib/certificate";
import type { Language } from "@/lib/languages";
import { SCHOOL_TIME_ZONE } from "@/lib/schedule";
import "./certificate.css";

const sans = Google_Sans({ subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext", "arabic"], variable: "--font-certificate", preload: false, adjustFontFallback: false });
// Иероглифов и хангыля в Google Sans нет. Браузер скачает эти шрифты, только когда встретит такие знаки.
const chinese = Noto_Sans_SC({ variable: "--font-certificate-sc", preload: false });
const korean = Noto_Sans_KR({ variable: "--font-certificate-kr", preload: false });

export type CertificateData = {
  studentName: string;
  courseTitle: string;
  language: Language;
  director: string;
  issuedAt: string;
  school: { name: string; has_pro: boolean; logo_url: string | null };
  /** Адрес страницы проверки для QR-кода; в образце его нет. */
  verifyUrl?: string;
};

/** Лист A4 по макету. Размеры заданы долями ширины, поэтому превью и печать выглядят одинаково. */
export function Certificate({ data }: { data: CertificateData }) {
  const text = CERTIFICATE_TEXT[data.language];
  const { school } = data;
  const date = new Date(data.issuedAt).toLocaleDateString("ru-RU", { timeZone: SCHOOL_TIME_ZONE });
  return (
    <div
      data-certificate
      data-theme="light"
      lang={data.language}
      dir={data.language === "ar" ? "rtl" : "ltr"}
      className={`${sans.variable} ${chinese.variable} ${korean.variable} bg-island`}
    >
      <div data-part="body">
        <picture data-part="title">
          <img src="/certificate/title.svg" alt="Certificate" />
        </picture>
        <p data-part="course">{data.courseTitle}</p>
        <p data-part="intro">{text.intro}</p>
        <p data-part="name">{data.studentName}</p>
        <p data-part="completed">{text.completed}</p>
        <p data-part="wish">{text.wish}</p>
      </div>
      <div data-part="date">
        <p data-part="label">{text.date}</p>
        <p data-part="value">{date}</p>
      </div>
      <div data-part="logo">
        {school.has_pro && !school.logo_url ? (
          <p data-part="value">{school.name}</p>
        ) : (
          <picture>
            <img src={(school.has_pro && school.logo_url) || "/logo-light.svg"} alt={school.has_pro ? school.name : "uschool"} />
          </picture>
        )}
      </div>
      <div data-part="director">
        <p data-part="label">{text.director}</p>
        <p data-part="value">{data.director}</p>
      </div>
      <div data-part="verify">
        <QrCode value={data.verifyUrl} />
        <p data-part="label">{text.verify}</p>
      </div>
    </div>
  );
}

function QrCode({ value }: { value?: string }) {
  if (!value) return <span data-part="qr" className="bg-sunken" />;
  const qr = qrcode(0, "M");
  qr.addData(value);
  qr.make();
  const size = qr.getModuleCount();
  let path = "";
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (qr.isDark(row, column)) path += `M${column} ${row}h1v1h-1z`;
    }
  }
  return (
    <a data-part="qr" href={value} aria-label={value}>
      <svg viewBox={`0 0 ${size} ${size}`} fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
        <path d={path} />
      </svg>
    </a>
  );
}
