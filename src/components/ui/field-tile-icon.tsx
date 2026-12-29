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
 * Ten programme hues, one per area, stable for life.
 *
 * The colour is an identifier: the same Programme Area wears the same hue on the
 * library grid, the catalogue, a dashboard and the public index, so a reader
 * learns "administration is the green one" and keeps it. Hues live in
 * `globals.css` as `--hue-1…10` with matching tints, so both themes are correct
 * without a second definition here.
 *
 * The glyph sits on a tinted rounded square — the shape a modern product uses for
 * a category — instead of a gradient-filled object with a blurred copy beneath.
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

export type FieldTint = { hue: string; tint: string; index: number };

/** Stable per code: same code, same hue, on every screen. */
export function fieldTint(code: string): FieldTint {
  let hash = 0;
  for (let index = 0; index < code.length; index += 1) hash = (hash * 31 + code.charCodeAt(index)) % 9973;
  const slot = (hash % 10) + 1;
  return { hue: `var(--hue-${slot})`, tint: `var(--hue-${slot}-tint)`, index: slot };
}

/** The fallback glyph for a code that has no named one yet. */
function fallbackGlyphIndex(code: string): number {
  let hash = 0;
  for (let index = 0; index < code.length; index += 1) hash = (hash * 31 + code.charCodeAt(index)) % 9973;
  return hash % FALLBACK_GLYPHS.length;
}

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
  // *created* during render.
  const Glyph = FIELD_GLYPHS[code.toUpperCase()] ?? FALLBACK_GLYPHS[fallbackGlyphIndex(code)];
  const tint = fieldTint(code);

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-control ${className}`}
      style={{ width: size, height: size, backgroundColor: tint.tint, color: tint.hue }}
    >
      <Glyph
        size={Math.round(size * 0.52)}
        strokeWidth={1.9}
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
  code,
  name,
  size = 44,
  className = "",
}: {
  code: string;
  name: string;
  size?: number;
  className?: string;
}) {
  const Glyph = AREA_GLYPH_ICONS[areaGlyphKey(name)];
  const tint = fieldTint(code);

  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-control ${className}`}
      style={{ width: size, height: size, backgroundColor: tint.tint, color: tint.hue }}
    >
      <Glyph
        size={Math.round(size * 0.52)}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        color="currentColor"
        aria-hidden
      />
    </span>
  );
}
