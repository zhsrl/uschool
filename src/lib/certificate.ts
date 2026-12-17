import type { Language } from "./languages";

/** Тексты сертификата на языке курса. Слово CERTIFICATE всегда по-английски: оно часть макета. */
export const CERTIFICATE_TEXT: Record<Language, { intro: string; completed: string; wish: string; date: string; director: string; verify: string }> = {
  ru: {
    intro: "Настоящим сертификатом подтверждается, что",
    completed: "прошел(а) все шаги обучения и успешно завершил(а) программу.",
    wish: "Каждый урок — это шаг вперед и вклад в собственные возможности. Пусть полученный опыт принесет радость от открытий и поможет легко переходить к новым задачам.",
    date: "Дата выдачи",
    director: "Директор",
    verify: "Проверьте подлинность по QR-коду",
  },
  kk: {
    intro: "Осы сертификат мынаны растайды:",
    completed: "оқудың барлық кезеңінен өтіп, бағдарламаны сәтті аяқтады.",
    wish: "Әр сабақ — алға жасалған қадам және өз мүмкіндігіңізге қосқан үлес. Алған тәжірибеңіз жаңалық ашу қуанышын сыйлап, жаңа міндеттерге жеңіл көшуге көмектессін.",
    date: "Берілген күні",
    director: "Директор",
    verify: "Түпнұсқалығын QR-код арқылы тексеріңіз",
  },
  en: {
    intro: "This is to certify that",
    completed: "has completed every step of the training and successfully finished the program.",
    wish: "Every lesson is a step forward and an investment in your own potential. May the experience you have gained bring you the joy of discovery and help you move on to new challenges with ease.",
    date: "Date of issue",
    director: "Director",
    verify: "Scan the QR code to verify",
  },
  ar: {
    intro: "تشهد هذه الوثيقة بأن",
    completed: "قد اجتاز جميع مراحل التعلّم وأتمّ البرنامج بنجاح.",
    wish: "كل درس خطوة إلى الأمام واستثمار في قدراتك. نتمنى أن تمنحك الخبرة التي اكتسبتها متعة الاكتشاف وأن تساعدك على الانتقال بسهولة إلى مهام جديدة.",
    date: "تاريخ الإصدار",
    director: "المدير",
    verify: "تحقّق من صحة الشهادة عبر رمز QR",
  },
  zh: {
    intro: "兹证明",
    completed: "已完成全部学习环节，顺利结业。",
    wish: "每一节课都是向前迈出的一步，也是对自身潜能的投资。愿所学带给你发现的喜悦，助你从容迎接新的挑战。",
    date: "颁发日期",
    director: "校长",
    verify: "扫描二维码验证真伪",
  },
  ko: {
    intro: "이 증서는 다음 사람이",
    completed: "모든 학습 과정을 마치고 프로그램을 성공적으로 수료하였음을 증명합니다.",
    wish: "모든 수업은 앞으로 나아가는 한 걸음이자 자신의 가능성에 대한 투자입니다. 쌓은 경험이 발견의 기쁨을 주고 새로운 과제로 나아가는 힘이 되기를 바랍니다.",
    date: "발급일",
    director: "원장",
    verify: "QR 코드로 진위를 확인하세요",
  },
};
