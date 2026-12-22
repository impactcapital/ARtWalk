import type { AffiliationType, ErrorCode, Locale } from "./validate";

type L3 = Record<Locale, string>;

export const LOCALE_NAMES: Record<Locale, string> = { en: "English", es: "Español", ht: "Kreyòl" };

// NOTE: Spanish and Haitian Creole text are drafts. Have a native speaker review before the QR is printed.
export const STIPEND: L3 = {
  en: "a small stipend and other incentives",
  es: "una pequeña remuneración y otros incentivos",
  ht: "yon ti peman ak lòt avantaj",
};

export const T = {
  title: { en: "Join the MiamiVerse ARtWalk", es: "Únete a MiamiVerse ARtWalk", ht: "Antre nan MiamiVerse ARtWalk" },
  intro: {
    en: "Artists and galleries: tell us about yourself and your work. Artists who are selected receive",
    es: "Artistas y galerías: cuéntanos sobre ti y tu obra. Los artistas seleccionados reciben",
    ht: "Atis ak galeri: pale nou de ou menm ak travay ou. Atis yo chwazi yo resevwa",
  },
  introNote: {
    en: "Selection is not guaranteed. It takes about 5 minutes.",
    es: "La selección no está garantizada. Toma unos 5 minutos.",
    ht: "Nou pa garanti y ap chwazi ou. Sa pran apeprè 5 minit.",
  },
  sAbout: { en: "About you", es: "Sobre ti", ht: "De ou menm" },
  sWork: { en: "Your work", es: "Tu obra", ht: "Travay ou" },
  sCauses: { en: "Affiliations and causes", es: "Afiliaciones y causas", ht: "Afilyasyon ak kòz" },
  sPermissions: { en: "Permissions", es: "Permisos", ht: "Pèmisyon" },
  iAm: { en: "I am a…", es: "Soy…", ht: "Mwen se…" },
  kindArtist: { en: "Artist", es: "Artista", ht: "Atis" },
  kindGallery: { en: "Gallery", es: "Galería", ht: "Galeri" },
  kindCollective: { en: "Collective", es: "Colectivo", ht: "Kolektif" },
  name: { en: "Name (artist, gallery or collective)", es: "Nombre (artista, galería o colectivo)", ht: "Non (atis, galeri oswa kolektif)" },
  contactName: { en: "Contact person (for galleries)", es: "Persona de contacto (para galerías)", ht: "Moun pou kontakte (pou galeri)" },
  email: { en: "Email", es: "Correo electrónico", ht: "Imèl" },
  phone: { en: "Phone (optional)", es: "Teléfono (opcional)", ht: "Telefòn (opsyonèl)" },
  neighborhood: { en: "Neighborhood or city", es: "Barrio o ciudad", ht: "Katye oswa vil" },
  languages: { en: "Languages you can present in", es: "Idiomas en los que puedes presentar", ht: "Lang ou ka itilize pou prezante" },
  links: {
    en: "Links to your work (website, Instagram, portfolio)",
    es: "Enlaces a tu obra (sitio web, Instagram, portafolio)",
    ht: "Lyen pou travay ou (sit entènèt, Instagram, pòtfolyo)",
  },
  linksHint: {
    en: "One per line. A link or an image is required.",
    es: "Uno por línea. Se requiere un enlace o una imagen.",
    ht: "Yon sèl pa liy. Ou bezwen yon lyen oswa yon imaj.",
  },
  images: { en: "Images (optional, up to 3)", es: "Imágenes (opcional, hasta 3)", ht: "Imaj (opsyonèl, jiska 3)" },
  imagesHint: { en: "JPG, PNG, WebP or HEIC, up to 8 MB each", es: "JPG, PNG, WebP o HEIC, hasta 8 MB cada una", ht: "JPG, PNG, WebP oswa HEIC, jiska 8 MB chak" },
  mediums: { en: "What do you make?", es: "¿Qué creas?", ht: "Ki sa ou fè?" },
  bio: { en: "Short bio (optional)", es: "Biografía breve (opcional)", ht: "Ti byografi (opsyonèl)" },
  workTitle: { en: "Title of the work you'd show (optional)", es: "Título de la obra que mostrarías (opcional)", ht: "Tit travay ou ta montre a (opsyonèl)" },
  workDescription: {
    en: "Describe the work you'd like to show in ARtWalk",
    es: "Describe la obra que te gustaría mostrar en ARtWalk",
    ht: "Dekri travay ou ta renmen montre nan ARtWalk",
  },
  affiliations: {
    en: "Affiliations: galleries, collectives, nonprofits, schools (optional)",
    es: "Afiliaciones: galerías, colectivos, organizaciones sin fines de lucro, escuelas (opcional)",
    ht: "Afilyasyon: galeri, kolektif, òganizasyon san bi likratif, lekòl (opsyonèl)",
  },
  affName: { en: "Organization name", es: "Nombre de la organización", ht: "Non òganizasyon an" },
  addAffiliation: { en: "+ Add another", es: "+ Agregar otra", ht: "+ Ajoute yon lòt" },
  causes: { en: "Causes you care about (optional)", es: "Causas que te importan (opcional)", ht: "Kòz ki enpòtan pou ou (opsyonèl)" },
  causesOther: { en: "Other cause (optional)", es: "Otra causa (opcional)", ht: "Lòt kòz (opsyonèl)" },
  nonprofits: {
    en: "Nonprofits you'd like to support or partner with (optional)",
    es: "Organizaciones sin fines de lucro que te gustaría apoyar o con las que te gustaría colaborar (opcional)",
    ht: "Òganizasyon san bi likratif ou ta renmen sipòte oswa travay ansanm avèk yo (opsyonèl)",
  },
  rights: {
    en: "I made this work or have the right to share it, and I give permission to show it in ARtWalk if I am selected.",
    es: "Creé esta obra o tengo derecho a compartirla, y doy permiso para mostrarla en ARtWalk si soy seleccionado/a.",
    ht: "Mwen fè travay sa a oswa mwen gen dwa pou m pataje li, e mwen bay pèmisyon pou yo montre li nan ARtWalk si yo chwazi m.",
  },
  contactOk: {
    en: "You may contact me about this call for artists.",
    es: "Pueden contactarme sobre esta convocatoria para artistas.",
    ht: "Nou ka kontakte m sou apèl sa a pou atis yo.",
  },
  registry: {
    en: "Keep me in the MiamiVerse artist registry for future calls and nonprofit introductions (optional).",
    es: "Mantenme en el registro de artistas de MiamiVerse para futuras convocatorias y presentaciones con organizaciones sin fines de lucro (opcional).",
    ht: "Kenbe m nan rejis atis MiamiVerse pou apèl nan lavni ak entwodiksyon ak òganizasyon san bi likratif (opsyonèl).",
  },
  submit: { en: "Submit", es: "Enviar", ht: "Voye" },
  submitting: { en: "Sending…", es: "Enviando…", ht: "Ap voye…" },
  uploading: { en: "Uploading images…", es: "Subiendo imágenes…", ht: "Ap voye imaj yo…" },
  thanks: { en: "Thank you!", es: "¡Gracias!", ht: "Mèsi!" },
  thanksBody: {
    en: "We received your submission. If you are selected, we will contact you by email.",
    es: "Recibimos tu envío. Si eres seleccionado/a, te contactaremos por correo electrónico.",
    ht: "Nou resevwa soumisyon ou. Si yo chwazi ou, n ap kontakte ou pa imèl.",
  },
  reference: { en: "Your reference", es: "Tu referencia", ht: "Referans ou" },
  resubmitNote: {
    en: "Submitting again with the same email updates your entry.",
    es: "Si envías de nuevo con el mismo correo, se actualiza tu entrada.",
    ht: "Si w voye ankò ak menm imèl la, sa mete antre ou a ajou.",
  },
  fixErrors: { en: "Please fix the highlighted fields.", es: "Corrige los campos marcados.", ht: "Tanpri korije jaden ki make yo." },
  failed: {
    en: "We could not send your submission. Please try again in a moment.",
    es: "No pudimos enviar tu solicitud. Inténtalo de nuevo en un momento.",
    ht: "Nou pa t ka voye soumisyon ou. Tanpri eseye ankò nan yon ti moman.",
  },
  tooMany: {
    en: "Too many submissions from this network. Please try again later.",
    es: "Demasiados envíos desde esta red. Inténtalo más tarde.",
    ht: "Twòp soumisyon soti nan rezo sa a. Tanpri eseye pita.",
  },
  uploadFailed: {
    en: "An image could not be uploaded. Remove it or try again.",
    es: "No se pudo subir una imagen. Quítala o inténtalo de nuevo.",
    ht: "Nou pa t ka voye yon imaj. Retire li oswa eseye ankò.",
  },
  imageTooBig: { en: "That image is over 8 MB or not a supported type.", es: "Esa imagen supera 8 MB o no es un tipo admitido.", ht: "Imaj sa a depase 8 MB oswa se pa yon kalite nou aksepte." },
} satisfies Record<string, L3>;

export const AFFILIATION_LABELS: Record<AffiliationType, L3> = {
  gallery: { en: "Gallery", es: "Galería", ht: "Galeri" },
  nonprofit: { en: "Nonprofit", es: "Sin fines de lucro", ht: "San bi likratif" },
  collective: { en: "Collective", es: "Colectivo", ht: "Kolektif" },
  school: { en: "School", es: "Escuela", ht: "Lekòl" },
  other: { en: "Other", es: "Otra", ht: "Lòt" },
};

export const MEDIUM_LABELS: Record<string, L3> = {
  painting: { en: "Painting", es: "Pintura", ht: "Penti / tablo" },
  mural: { en: "Mural / street art", es: "Mural / arte urbano", ht: "Miral / atizay lari" },
  "sculpture-3d": { en: "Sculpture / 3D", es: "Escultura / 3D", ht: "Eskilti / 3D" },
  light: { en: "Light-based art", es: "Arte con luz", ht: "Atizay ak limyè" },
  "digital-ar": { en: "Digital / AR / video", es: "Digital / AR / video", ht: "Dijital / AR / videyo" },
  photography: { en: "Photography", es: "Fotografía", ht: "Foto" },
  sound: { en: "Sound / music", es: "Sonido / música", ht: "Son / mizik" },
  performance: { en: "Performance", es: "Performance", ht: "Pèfòmans" },
  mixed: { en: "Mixed / other", es: "Mixto / otro", ht: "Melanje / lòt" },
};

export const CAUSE_LABELS: Record<string, L3> = {
  "arts-education": { en: "Arts education", es: "Educación artística", ht: "Edikasyon atistik" },
  "climate-environment": { en: "Climate & environment", es: "Clima y medio ambiente", ht: "Klima ak anviwònman" },
  housing: { en: "Housing", es: "Vivienda", ht: "Lojman" },
  youth: { en: "Youth", es: "Juventud", ht: "Jèn" },
  "immigrant-support": { en: "Immigrant & refugee support", es: "Apoyo a inmigrantes y refugiados", ht: "Sipò pou imigran ak refijye" },
  "health-wellbeing": { en: "Health & wellbeing", es: "Salud y bienestar", ht: "Sante ak byennèt" },
  accessibility: { en: "Disability & accessibility", es: "Discapacidad y accesibilidad", ht: "Andikap ak aksè" },
  "heritage-history": { en: "History & heritage", es: "Historia y patrimonio", ht: "Istwa ak eritaj" },
  "food-access": { en: "Food access", es: "Acceso a alimentos", ht: "Aksè a manje" },
  seniors: { en: "Seniors", es: "Adultos mayores", ht: "Granmoun aje" },
};

export const ERROR_TEXT: Record<ErrorCode, L3> = {
  required: { en: "Required", es: "Obligatorio", ht: "Obligatwa" },
  invalid_email: { en: "Enter a valid email", es: "Ingresa un correo válido", ht: "Mete yon imèl ki valid" },
  too_long: { en: "Too long", es: "Demasiado largo", ht: "Twò long" },
  invalid: { en: "Check this field", es: "Revisa este campo", ht: "Verifye jaden sa a" },
  need_work_link: { en: "Add a link or an image of your work", es: "Agrega un enlace o una imagen de tu obra", ht: "Ajoute yon lyen oswa yon imaj travay ou" },
  too_many: { en: "Too many", es: "Demasiados", ht: "Twòp" },
  consent: { en: "Please confirm to continue", es: "Confirma para continuar", ht: "Konfime pou kontinye" },
};

export function pickLocale(languages: readonly string[]): Locale {
  for (const l of languages) {
    const code = l.toLowerCase();
    if (code.startsWith("es")) return "es";
    if (code.startsWith("ht") || code.startsWith("fr-ht")) return "ht";
    if (code.startsWith("en")) return "en";
  }
  return "en";
}
