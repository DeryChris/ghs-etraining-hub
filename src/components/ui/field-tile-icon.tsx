"use client";

import {
  Activity,
  Apple,
  Baby,
  BadgeCheck,
  Bandage,
  BookOpen,
  Boxes,
  Brain,
  Briefcase,
  Bug,
  Building2,
  CalendarCheck,
  Calculator,
  ClipboardList,
  Database,
  Droplets,
  FileText,
  FlaskConical,
  Gauge,
  Gavel,
  Globe,
  GraduationCap,
  HardHat,
  HeartHandshake,
  HeartPulse,
  Laptop,
  LineChart,
  Moon,
  Megaphone,
  MessagesSquare,
  Microscope,
  MonitorCheck,
  Network,
  PersonStanding,
  Pill,
  Radar,
  Ribbon,
  Scale,
  ScrollText,
  SearchCheck,
  ShieldPlus,
  ShoppingCart,
  Stethoscope,
  Syringe,
  Truck,
  Users,
  Wallet,
  Wind,
  Wrench,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

/**
 * Programme-field identity.
 *
 * The glyph carries the colour; there is no tile behind it. A rounded square
 * under every icon turns a page of ten into a grid of coloured boxes, which is
 * louder than the words around them and reads as decoration. Drawn the way the
 * reference icon is — one vivid object with a lit edge and a soft shadow — the
 * icon belongs on a white card instead of sitting in a badge on top of it.
 *
 * The gradient stroke is what makes it look solid: light at the top-left, deep at
 * the bottom-right, with a coloured glow beneath that sells the depth.
 */

/*
 * One ink, not ten hues.
 *
 * These glyphs used to be drawn as ten gradient-filled objects — green, cobalt,
 * violet, pink, cyan — with a blurred copy underneath for depth. On a page whose
 * only job is to say which programme a document belongs to, that is ten colours
 * carrying no information, and the blues and violets read as a product deck
 * rather than as a health service. The glyph still says what the thing is; the
 * colour now comes from the surface it sits on (`currentColor`).
 */
const FALLBACK_GLYPHS: LucideIcon[] = [
  Stethoscope,
  Activity,
  HeartPulse,
  Brain,
  Microscope,
  Baby,
  Droplets,
  ShieldPlus,
  Syringe,
  Pill,
];

/**
 * One glyph per Programme Area, chosen from what it is about — Administration a
 * building, Clinical Care a syringe, Supply Chain a truck, and so on. The colour
 * comes from the code (stable identity); the glyph says what the tile says.
 */
const FIELD_GLYPHS: Record<string, LucideIcon> = {
  "PF-ADM": Building2,
  "PF-CLIN": Syringe,
  "PF-FAM": HeartHandshake,
  "PF-FIN": Calculator,
  "PF-HPR": Megaphone,
  "PF-HR": Network,
  "PF-PPME": Scale,
  "PF-PH": Globe,
  "PF-RD": FlaskConical,
  "PF-SCM": Truck,
};

/** The codes that have a named glyph — one per programme area GHS supplied. */
export const FIELD_GLYPH_KEYS: readonly string[] = Object.keys(FIELD_GLYPHS);

/**
 * Stable per field: the same code keeps the same fallback glyph on every screen.
 * Returns an index, not a component — a function that hands back a component is
 * a component created during render, which React cannot reconcile.
 */
function fallbackGlyphIndex(code: string): number {
  let hash = 0;
  for (let index = 0; index < code.length; index += 1) hash = (hash * 31 + code.charCodeAt(index)) % 9973;
  return hash % FALLBACK_GLYPHS.length;
}

export function FieldTileIcon({
  code,
  size = 52,
  className = "",
}: {
  code: string;
  size?: number;
  className?: string;
}) {
  // A record lookup, not a call: the lint rule refuses a component that is
  // *created* during render, and a custom code an administrator adds falls back
  // to the glyph its hash already has.
  const Glyph = FIELD_GLYPHS[code.toUpperCase()] ?? FALLBACK_GLYPHS[fallbackGlyphIndex(code)];

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center text-primary ${className}`}
      style={{ width: size, height: size }}
    >
      <Glyph
        size={Math.round(size * 0.78)}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        color="currentColor"
        aria-hidden
      />
    </span>
  );
}

/**
 * Programme-area identity.
 *
 * A Programme Area is a subject inside a Programme Field, so its glyph is chosen
 * from the words in its name and its colour hashed from its code. Areas of the
 * same subject look like relatives wherever they appear.
 */
/**
 * One glyph per subject, named exactly as the taxonomy names it, matched
 * case-insensitively on the full name — an insect for malaria, a ribbon for HIV,
 * a hard hat for occupational health. A name that matches nothing falls back to
 * the regex list above, which guesses from words.
 */
const NAMED_GLYPHS: Record<string, AreaGlyphKey> = {
  // Administration and Support Services
  "BIOMEDICAL EQUIPMENT": "wrench",
  "ESTATE MANAGEMENT": "building",
  "HEALTH ADMINISTRATION": "briefcase",
  "TRANSPORT MANAGEMENT": "truck",
  // Clinical Care
  "CLINICAL INFORMATION AND MONITORING": "monitor",
  "CLINICAL SERVICE DEVELOPMENT": "stethoscope",
  "QUALITY ASSURANCE": "badge",
  // Family and Health
  NUTRITION: "apple",
  "REPRODUCTIVE AND CHILD HEALTH": "baby",
  // Finance and Audit
  "CONTROL AND COMPLIANCE": "scale",
  "FINANCIAL INFORMATION SYSTEMS MANAGEMENT (FISM)": "database",
  "FINANCIAL REPORTING AND ANALYSIS": "chart",
  "PERFORMANCE AUDIT": "search",
  // Health Promotion
  "ADVOCACY AND SOCIAL MOBILISATION": "megaphone",
  ANAESTHESIA: "anaesthetic",
  "CASE MANAGEMENT": "clipboard",
  "DIAGNOSTIC SERVICES": "microscope",
  "HEALTH COMMUNICATION": "speech",
  "MENTAL HEALTH": "brain",
  "NURSING PRACTICE": "hands",
  PHARMACY: "pill",
  REHABILITATION: "standing",
  "RESEARCH AND HEALTH POLICY": "book",
  // Human Resource
  MANAGEMENT: "users",
  PLANNING: "calendar",
  TRAINING: "graduation",
  // Policy, Planning, Monitoring and Evaluation
  "INFORMATION COMMUNICATION TECHNOLOGY": "laptop",
  "MONITORING AND EVALUATION": "gauge",
  "PLANNING AND BUDGET": "wallet",
  POLICY: "scroll",
  // Public Health
  EPI: "syringe",
  NACP: "ribbon",
  NMCP: "mosquito",
  NTCP: "lungs",
  "OCCUPATIONAL HEALTH": "hardhat",
  SURVEILLANCE: "radar",
  // Research and Development
  "DISSEMINATION, DOCUMENTATION AND ADVOCACY": "document",
  "ETHICS AND RESEARCH MANAGEMENT": "gavel",
  "RESEARCH COORDINATION": "flask",
  // Supply Chain Management
  PROCUREMENT: "cart",
  "SUPPLY CHAIN MANAGEMENT": "boxes",
};

const AREA_GLYPHS: { key: AreaGlyphKey; match: RegExp }[] = [
  { key: "shield", match: /infect|ipc|hygien|steril|waste/i },
  { key: "syringe", match: /immunis|immuniz|vaccin|cold chain|epi/i },
  { key: "baby", match: /matern|newborn|child|reproduct|rch|obstet/i },
  { key: "brain", match: /mental|psych|brain|neurolog/i },
  { key: "microscope", match: /lab|specimen|diagnos|microscop|blood/i },
  { key: "pill", match: /pharm|medicine|drug|supply|store|logistic/i },
  { key: "activity", match: /emergenc|triage|trauma|ambulance|referral/i },
  { key: "wind", match: /respirat|tb|tubercul|asthma|oxygen/i },
  { key: "bandage", match: /wound|surg|theatre|dressing/i },
  { key: "truck", match: /transport|fleet|vehicle|distribut/i },
  { key: "users", match: /hr|staff|workforce|leader|management|governance|admin/i },
  { key: "clipboard", match: /data|record|report|surveil|idrs|hmis|dhims|monitor/i },
  { key: "droplets", match: /water|sanit|hydrat|cholera/i },
  { key: "heart", match: /nutrition|diet|food/i },
];

export type AreaGlyphKey =
  | "shield"
  | "syringe"
  | "baby"
  | "brain"
  | "microscope"
  | "pill"
  | "activity"
  | "wind"
  | "bandage"
  | "truck"
  | "users"
  | "clipboard"
  | "droplets"
  | "heart"
  | "stethoscope"
  /* the named subjects, so no card has to borrow its neighbour's picture */
  | "wrench"
  | "building"
  | "briefcase"
  | "monitor"
  | "badge"
  | "apple"
  | "scale"
  | "database"
  | "chart"
  | "search"
  | "megaphone"
  | "lungs"
  | "anaesthetic"
  | "boxes"
  | "speech"
  | "hands"
  | "standing"
  | "book"
  | "calendar"
  | "graduation"
  | "laptop"
  | "gauge"
  | "wallet"
  | "scroll"
  | "ribbon"
  | "mosquito"
  | "hardhat"
  | "radar"
  | "document"
  | "gavel"
  | "flask"
  | "cart";

/** Module scope, so the icon is looked up rather than created during render. */
const AREA_GLYPH_ICONS: Record<AreaGlyphKey, LucideIcon> = {
  shield: ShieldPlus,
  syringe: Syringe,
  baby: Baby,
  brain: Brain,
  microscope: Microscope,
  pill: Pill,
  activity: Activity,
  wind: Wind,
  bandage: Bandage,
  truck: Truck,
  users: Users,
  clipboard: ClipboardList,
  droplets: Droplets,
  heart: HeartPulse,
  stethoscope: Stethoscope,
  wrench: Wrench,
  building: Building2,
  briefcase: Briefcase,
  monitor: MonitorCheck,
  badge: BadgeCheck,
  apple: Apple,
  scale: Scale,
  database: Database,
  chart: LineChart,
  search: SearchCheck,
  megaphone: Megaphone,
  lungs: Wind,
  anaesthetic: Moon,
  boxes: Boxes,
  speech: MessagesSquare,
  hands: HeartHandshake,
  standing: PersonStanding,
  book: BookOpen,
  calendar: CalendarCheck,
  graduation: GraduationCap,
  laptop: Laptop,
  gauge: Gauge,
  wallet: Wallet,
  scroll: ScrollText,
  ribbon: Ribbon,
  mosquito: Bug,
  hardhat: HardHat,
  radar: Radar,
  document: FileText,
  gavel: Gavel,
  flask: FlaskConical,
  cart: ShoppingCart,
};

export function areaGlyphKey(name: string): AreaGlyphKey {
  const named = NAMED_GLYPHS[name.trim().toUpperCase()];
  if (named) return named;
  return AREA_GLYPHS.find((entry) => entry.match.test(name))?.key ?? "stethoscope";
}

export function AreaTileIcon({
  name,
  size = 44,
  className = "",
}: {
  /** Kept in the signature: callers identify an area by its code. */
  code: string;
  name: string;
  size?: number;
  className?: string;
}) {
  const Glyph = AREA_GLYPH_ICONS[areaGlyphKey(name)];

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center text-ink-subtle ${className}`}
      style={{ width: size, height: size }}
    >
      <Glyph
        size={Math.round(size * 0.8)}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        color="currentColor"
        aria-hidden
      />
    </span>
  );
}
