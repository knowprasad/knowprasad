// Zero-dependency Mochi editorial static SVG asset generator for github.com/knowprasad.
// Generates light & dark SVGs into ../assets/ matching YourTomo's exact Mochi palette,
// softer light paper grain, Hanken Grotesk typography, and paper-craft filters.
// Run with Node 24+: `node scripts/build-assets.ts`

import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type ThemeName = "light" | "dark";

interface MochiTheme {
    bg: string;
    surface: string;
    border: string;
    ink: string;
    muted: string;
    rim: string;
    grain: [number, number];
    sheet: number;
    edge: number;
    shadowColor: string;
    shadowOpacity: number;
}

// Exact Mochi palette with softened light-mode grain for airy #ffffff harmony
const THEMES: Record<ThemeName, MochiTheme> = {
    light: {
        bg: "#f5f2ec",
        surface: "#ece7dd",
        border: "#ddd6ca",
        ink: "#222021",
        muted: "#76726d",
        rim: "#6e655f",
        grain: [0.32, 0.22],
        sheet: 0.42,
        edge: 0.025,
        shadowColor: "#1c0d06",
        shadowOpacity: 0.07,
    },
    dark: {
        bg: "#131315",
        surface: "#1c1c20",
        border: "#2a2a30",
        ink: "#eeebe6",
        muted: "#9a9894",
        rim: "#c9c0b6",
        grain: [0.4, 0.1],
        sheet: 0.12,
        edge: 0.1,
        shadowColor: "#000000",
        shadowOpacity: 0.35,
    },
};

// Exact Mochi wardrobe & gouache accents (from YourTomo/src/mochiTheme.ts)
const BLUSH = "#f2b3c3";
const BLUSH_DEEP = "#e595aa";
const LAVENDER = "#c6b8f3";
const LAVENDER_DEEP = "#a996e8";
const PLUM_SOFT = "#dfb7e3";
const PLUM_DEEP = "#b082b8";
const MATCHA = "#9bbf99";
const MATCHA_DEEP = "#6e936d";
const GOLD = "#e8c07d";
const GOLD_DEEP = "#cfa054";
const PAPER = "#f8f4ec";
const FRAME = "#6e655f";
const EYE = "#16171d";

// Character widths in hundredths of an em for Hanken Grotesk (ASCII 32..126)
const WIDTHS = [
    26, 24, 34, 70, 56, 75, 69, 17, 22, 22, 40, 56, 24, 33, 24, 42, 56, 56, 56, 56, 56, 56, 56, 56, 56, 56,
    24, 24, 56, 56, 56, 52, 87, 64, 60, 70, 68, 58, 56, 73, 68, 25, 55, 63, 50, 84, 68, 75, 55, 77, 60, 56,
    59, 66, 66, 96, 64, 60, 58, 26, 45, 26, 55, 40, 29, 54, 59, 52, 59, 54, 34, 51, 55, 23, 23, 53, 26, 83,
    55, 58, 59, 59, 41, 47, 35, 55, 52, 75, 52, 52, 47, 24, 26, 24, 56,
];

function wide(ch: string): number {
    const code = ch.charCodeAt(0);
    if (code > 0x2e7f) return 1.0;
    if (code >= 32 && code <= 126) return WIDTHS[code - 32] / 100;
    return 0.55;
}

function textWidthEm(text: string): number {
    let sum = 0;
    for (const ch of text) sum += wide(ch);
    return sum;
}

function n(v: number): string {
    const s = v.toFixed(2).replace(/\.?0+$/, "");
    return s === "-0" || s === "" ? "0" : s;
}

function escXml(s: string): string {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function mix(a: string, b: string, t: number): string {
    let out = "#";
    for (const i of [1, 3, 5]) {
        const ca = parseInt(a.slice(i, i + 2), 16);
        const cb = parseInt(b.slice(i, i + 2), 16);
        out += Math.round(ca * (1 - t) + cb * t).toString(16).padStart(2, "0");
    }
    return out;
}

function speckle(
    r: number,
    g: number,
    b: number,
    channel: "R" | "G" | "B" | "A",
    gain: number,
    bias: number,
    name: string,
    source: string,
): string {
    const row = ["0", "0", "0", "0"];
    row["RGBA".indexOf(channel)] = n(gain);
    return `<feColorMatrix in="${source}" type="matrix" values="0 0 0 0 ${n(r)}  0 0 0 0 ${n(g)}  0 0 0 0 ${n(b)}  ${row.join(" ")} ${n(bias)}" result="${name}"/>`;
}

function paperDefs(t: MochiTheme, w: number, h: number, opts?: { scrap?: boolean; wash?: boolean }): string {
    const [dark, light] = t.grain;
    const whole = `filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}" color-interpolation-filters="sRGB"`;
    const turb = (bf: string, seed: number, res: string) =>
        `<feTurbulence type="fractalNoise" baseFrequency="${bf}" numOctaves="2" seed="${seed}" result="${res}"/>`;
    const parts: string[] = [
        `<filter id="grain" ${whole}>${turb(".87", 2, "g")}` +
            speckle(0.12, 0.1, 0.09, "R", dark, -0.5 * dark, "d", "g") +
            speckle(1, 0.98, 0.95, "G", -light, 0.5 * light, "l", "g") +
            `<feMerge><feMergeNode in="d"/><feMergeNode in="l"/></feMerge><feComposite in2="SourceAlpha" operator="in"/></filter>`,
        `<filter id="sheet" ${whole}>${turb(".005", 5, "p")}` +
            speckle(0.3, 0.27, 0.25, "R", 0.34, -0.16, "pd", "p") +
            turb(".02", 17, "q") +
            speckle(0.75, 0.82, 0.95, "G", 0.3, -0.15, "ql", "q") +
            `<feMerge><feMergeNode in="pd"/><feMergeNode in="ql"/></feMerge><feComposite in2="SourceAlpha" operator="in"/></filter>`,
        `<radialGradient id="edge" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#1a0f08" stop-opacity="0"/><stop offset="1" stop-color="#1a0f08" stop-opacity="${n(t.edge)}"/></radialGradient>`,
    ];
    if (opts?.scrap) {
        parts.push(
            `<filter id="scrap" filterUnits="userSpaceOnUse" x="-4" y="-4" width="${w + 8}" height="${h + 8}" color-interpolation-filters="sRGB">` +
                `${turb(".045", 3, "w")}` +
                `<feDisplacementMap in="SourceGraphic" in2="w" scale="1.4" xChannelSelector="R" yChannelSelector="G"/>` +
                `</filter>`,
        );
    }
    if (opts?.wash) {
        parts.push(
            `<filter id="softwash" filterUnits="userSpaceOnUse" x="-40" y="-40" width="${w + 80}" height="${h + 80}" color-interpolation-filters="sRGB">` +
                `<feGaussianBlur stdDeviation="24"/></filter>`,
        );
    }
    return parts.join("");
}

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, "..", "assets");

function loadFontCss(): string {
    const candidates = [
        join(HERE, "HankenGrotesk.woff2"),
        join(HERE, "..", "..", "YourTomo", "assets", "HankenGrotesk.woff2"),
    ];
    for (const p of candidates) {
        if (existsSync(p)) {
            const b64 = readFileSync(p).toString("base64");
            return `@font-face{font-family:HG;font-weight:400 700;src:url(data:font/woff2;base64,${b64}) format('woff2')}`;
        }
    }
    throw new Error(`HankenGrotesk.woff2 not found in: ${candidates.join(", ")}`);
}

const FONT_CSS = loadFontCss();
const FONT_STACK = "HG,ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif";

function svgDoc(w: number, h: number, label: string, defs: string, body: string, extraCss = ""): string {
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${escXml(label)}">` +
        `<title>${escXml(label)}</title>` +
        `<defs><style>${FONT_CSS}${extraCss}</style>${defs}</defs>` +
        body +
        `</svg>`
    );
}

// ---------------------------------------------------------------------------
// 1. Selected Work Bento Cards (408 x 168, rx="14") — Metrics + Click Badges
// ---------------------------------------------------------------------------

interface ProjectCardSpec {
    id: string;
    title: string;
    meta: string;
    ctaLabel: string;
    desc1: string;
    desc2: string;
    tags: [string, string, string];
    accent: string;
    accentDeep: string;
    icon: (ink: string, accent: string) => string;
}

const PROJECT_CARDS: ProjectCardSpec[] = [
    {
        id: "yourtomo",
        title: "YourTomo",
        meta: "20★ · GitHub Action",
        ctaLabel: "Repo ↗",
        desc1: "A living cat for your GitHub profile that",
        desc2: "reacts to real commits as animated SVG.",
        tags: ["TypeScript", "Bun", "GitHub Actions"],
        accent: BLUSH,
        accentDeep: BLUSH_DEEP,
        icon: (ink, accent) =>
            `<path d="M4 9.5L4.8 4.2L8.4 6.8C9.4 6.5 10.6 6.5 11.6 6.8L15.2 4.2L16 9.5C16.8 11.2 16.4 14.8 13.8 15.8C12.2 16.4 7.8 16.4 6.2 15.8C3.6 14.8 3.2 11.2 4 9.5Z" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linejoin="round"/>` +
            `<circle cx="7.8" cy="11.2" r="0.9" fill="${ink}"/>` +
            `<circle cx="12.2" cy="11.2" r="0.9" fill="${ink}"/>` +
            `<path d="M9.1 12.9Q10 13.8 10.9 12.9" fill="none" stroke="${ink}" stroke-width="1.2" stroke-linecap="round"/>` +
            `<circle cx="6.2" cy="12.6" r="1.1" fill="${accent}" opacity="0.75"/>` +
            `<circle cx="13.8" cy="12.6" r="1.1" fill="${accent}" opacity="0.75"/>`,
    },
    {
        id: "platewise",
        title: "PlateWise 2.0",
        meta: "94.2% hit rate · ~12ms cache",
        ctaLabel: "Live App ↗",
        desc1: "Multi-tenant Hybrid Agentic RAG over docs",
        desc2: "with pgvector + BM25 RRF & eval suite.",
        tags: ["FastAPI", "React 19", "pgvector"],
        accent: LAVENDER,
        accentDeep: LAVENDER_DEEP,
        icon: (ink, accent) =>
            `<rect x="4" y="3.5" width="10.5" height="13" rx="2.2" fill="none" stroke="${ink}" stroke-width="1.45"/>` +
            `<line x1="6.8" y1="7.5" x2="11.7" y2="7.5" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>` +
            `<line x1="6.8" y1="10.4" x2="10.8" y2="10.4" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>` +
            `<line x1="6.8" y1="13.2" x2="9.3" y2="13.2" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>` +
            `<path d="M15.2 9.8L16 11.8L18 12.6L16 13.4L15.2 15.4L14.4 13.4L12.4 12.6L14.4 11.8Z" fill="${accent}" stroke="${ink}" stroke-width="0.9" stroke-linejoin="round"/>`,
    },
    {
        id: "meraelaka",
        title: "Mera Elaka",
        meta: "Co-built · Civic App",
        ctaLabel: "Live App ↗",
        desc1: "Co-built 6-city Civic Help routing, localized",
        desc2: "UX & RTI flow on a Kaun.city-derived app.",
        tags: ["Next.js", "PostGIS", "Leaflet"],
        accent: GOLD,
        accentDeep: GOLD_DEEP,
        icon: (ink, accent) =>
            `<path d="M10 3.2C6.9 3.2 4.6 5.5 4.6 8.5C4.6 12.4 10 16.8 10 16.8C10 16.8 15.4 12.4 15.4 8.5C15.4 5.5 13.1 3.2 10 3.2Z" fill="${accent}" fill-opacity="0.32" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>` +
            `<circle cx="10" cy="8.4" r="2.1" fill="none" stroke="${ink}" stroke-width="1.35"/>`,
    },
    {
        id: "dia-hibernate",
        title: "Dia Hibernate",
        meta: "2★ · Manifest V3",
        ctaLabel: "Repo ↗",
        desc1: "Sleeps idle tabs & hidden profiles in Dia;",
        desc2: "saves 450–650 MB RAM with ~50ms wake.",
        tags: ["JavaScript", "Chrome APIs", "Zero-Dep"],
        accent: MATCHA,
        accentDeep: MATCHA_DEEP,
        icon: (ink, accent) =>
            `<path d="M13.8 12.6A5.6 5.6 0 0 1 7.4 6.2A5.6 5.6 0 1 0 13.8 12.6Z" fill="${accent}" fill-opacity="0.35" stroke="${ink}" stroke-width="1.45" stroke-linejoin="round"/>` +
            `<path d="M12.6 4.8H15.4L12.8 7.6H15.6" fill="none" stroke="${ink}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>`,
    },
];

function renderProjectCard(card: ProjectCardSpec, theme: ThemeName): string {
    const t = THEMES[theme];
    const W = 408;
    const H = 168;
    const washOp = theme === "light" ? 0.22 : 0.12;
    const accentTagFill = mix(t.surface, card.accent, theme === "light" ? 0.34 : 0.16);
    const accentTagBorder = mix(t.border, card.accentDeep, theme === "light" ? 0.45 : 0.35);
    const chipInk = mix(t.ink, t.muted, 0.16);

    // Assert description lines fit comfortably inside card width
    for (const line of [card.desc1, card.desc2]) {
        const lw = textWidthEm(line) * 13.0;
        if (20 + lw > W - 18) {
            throw new Error(`Project card ${card.id} line overflow: "${line}" (${Math.round(20 + lw)} > ${W - 18})`);
        }
    }

    // Top-right explicit click affordance badge (Repo ↗ / Live App ↗)
    const ctaFont = 10.6;
    const ctaW = Math.round(textWidthEm(card.ctaLabel) * ctaFont + 16);
    const ctaX = W - 18 - ctaW;
    const ctaFill = mix(t.surface, card.accent, theme === "light" ? 0.18 : 0.1);
    const ctaBorder = mix(t.border, card.accentDeep, theme === "light" ? 0.35 : 0.28);

    // Verify title doesn't crowd the CTA pill
    const titleEnd = 66 + textWidthEm(card.title) * 16.5;
    if (titleEnd > ctaX - 10) {
        throw new Error(`Project card ${card.id} title collides with CTA pill`);
    }

    let chipX = 20;
    const chipsXml: string[] = [];
    card.tags.forEach((tag, idx) => {
        const tw = textWidthEm(tag) * 11.2;
        const cw = Math.round(tw + 18);
        const fill = idx === 0 ? accentTagFill : t.surface;
        const stroke = idx === 0 ? accentTagBorder : t.border;
        chipsXml.push(
            `<rect x="${chipX}" y="124" width="${cw}" height="24" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1"/>` +
                `<text x="${n(chipX + cw / 2)}" y="139.6" text-anchor="middle" font-family="${FONT_STACK}" font-size="11.2" font-weight="550" fill="${idx === 0 ? t.ink : chipInk}">${escXml(tag)}</text>`,
        );
        chipX += cw + 8;
    });
    if (chipX > W - 16) {
        throw new Error(`Project card ${card.id} tags overflow width: ${chipX}`);
    }

    const defs =
        paperDefs(t, W, H, { wash: true }) +
        `<clipPath id="clip"><rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14"/></clipPath>`;

    const body =
        `<g clip-path="url(#clip)">` +
        `<rect width="${W}" height="${H}" fill="${t.bg}"/>` +
        `<ellipse cx="${W - 44}" cy="24" rx="110" ry="66" fill="${card.accent}" opacity="${washOp}" filter="url(#softwash)"/>` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="${n(t.sheet)}" filter="url(#sheet)"/>` +
        `<rect width="${W}" height="${H}" fill="url(#edge)"/>` +
        `<rect x="20" y="20" width="36" height="36" rx="9" fill="${t.surface}" stroke="${t.border}" stroke-width="1"/>` +
        `<g transform="translate(28,28)">${card.icon(t.ink, card.accentDeep)}</g>` +
        `<text x="66" y="36" font-family="${FONT_STACK}" font-size="16.5" font-weight="650" letter-spacing="-0.02em" fill="${t.ink}">${escXml(card.title)}</text>` +
        `<text x="66" y="52.5" font-family="${FONT_STACK}" font-size="11.5" font-weight="500" fill="${t.muted}">${escXml(card.meta)}</text>` +
        `<rect x="${ctaX}" y="20" width="${ctaW}" height="21" rx="6.5" fill="${ctaFill}" stroke="${ctaBorder}" stroke-width="1"/>` +
        `<text x="${n(ctaX + ctaW / 2)}" y="34" text-anchor="middle" font-family="${FONT_STACK}" font-size="${ctaFont}" font-weight="600" fill="${t.ink}">${escXml(card.ctaLabel)}</text>` +
        `<text x="20" y="82" font-family="${FONT_STACK}" font-size="13" font-weight="400" fill="${t.muted}">${escXml(card.desc1)}</text>` +
        `<text x="20" y="101.5" font-family="${FONT_STACK}" font-size="13" font-weight="400" fill="${t.muted}">${escXml(card.desc2)}</text>` +
        chipsXml.join("") +
        `<rect width="${W}" height="${H}" fill="#fff" filter="url(#grain)"/>` +
        `</g>` +
        `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="${t.border}" stroke-width="1"/>`;

    return svgDoc(W, H, `${card.title} — ${card.meta} (${card.ctaLabel})`, defs, body);
}

// ---------------------------------------------------------------------------
// 2. Mochi "Open-Source Notes" Summary Card (830 x 240, rx="14")
// ---------------------------------------------------------------------------

interface OssRowSpec {
    org: string;
    summary: string;
    countLabel: string;
    pillWidth: number;
    accent: string;
    accentDeep: string;
}

const OSS_ROWS: OssRowSpec[] = [
    {
        org: "Kestra",
        summary: "Java plugins, HTTP retries, Vue UI & cloud blueprints",
        countLabel: "10 code + 10 yaml",
        pillWidth: 112,
        accent: BLUSH,
        accentDeep: BLUSH_DEEP,
    },
    {
        org: "SymPy",
        summary: "3D plane-distance math, solvers, matrices & printing",
        countLabel: "6 PRs",
        pillWidth: 64,
        accent: LAVENDER,
        accentDeep: LAVENDER_DEEP,
    },
    {
        org: "OpenSSF cve-bin-tool",
        summary: "Scanner state-mutation & binary/XML/CPE/env parsers",
        countLabel: "5 PRs",
        pillWidth: 64,
        accent: GOLD,
        accentDeep: GOLD_DEEP,
    },
    {
        org: "OpenTelemetry",
        summary: "Python SDK hash caching, Prometheus units & types",
        countLabel: "4 PRs",
        pillWidth: 64,
        accent: MATCHA,
        accentDeep: MATCHA_DEEP,
    },
    {
        org: "MetaBrainz Picard",
        summary: "Qt script editor tooltips, album filters & ISRC",
        countLabel: "4 PRs",
        pillWidth: 64,
        accent: PLUM_SOFT,
        accentDeep: PLUM_DEEP,
    },
    {
        org: "CCExtractor",
        summary: "Type guards and None-safety in signature verification",
        countLabel: "1 PR",
        pillWidth: 64,
        accent: LAVENDER,
        accentDeep: LAVENDER_DEEP,
    },
];

function renderOssCard(theme: ThemeName): string {
    const t = THEMES[theme];
    const W = 830;
    const H = 240;
    const washOp = theme === "light" ? 0.16 : 0.08;
    const rowH = 31;
    const startY = 44;

    // Header strip with clear verify-on-GitHub click affordance
    const verifyLabel = "verify 40 PRs on GitHub ↗";
    const verifyFont = 11;
    const verifyW = Math.round(textWidthEm(verifyLabel) * verifyFont + 18);
    const verifyX = W - 22 - verifyW;
    const verifyFill = mix(t.surface, LAVENDER, theme === "light" ? 0.22 : 0.14);
    const verifyBorder = mix(t.border, LAVENDER_DEEP, theme === "light" ? 0.4 : 0.3);

    const headerXml =
        `<text x="24" y="26.5" font-family="${FONT_STACK}" font-size="10.8" font-weight="650" letter-spacing="0.09em" fill="${t.muted}">40 MERGED UPSTREAM PRS · 30 CODE &amp; PERF + 10 BLUEPRINTS</text>` +
        `<rect x="${verifyX}" y="12" width="${verifyW}" height="21" rx="6.5" fill="${verifyFill}" stroke="${verifyBorder}" stroke-width="1"/>` +
        `<text x="${n(verifyX + verifyW / 2)}" y="26" text-anchor="middle" font-family="${FONT_STACK}" font-size="${verifyFont}" font-weight="600" fill="${t.ink}">${escXml(verifyLabel)}</text>` +
        `<line x1="22" y1="40" x2="${W - 22}" y2="40" stroke="${t.border}" stroke-width="1" opacity="0.85"/>`;

    const rowsXml: string[] = [];
    OSS_ROWS.forEach((row, idx) => {
        const y = startY + idx * rowH;
        const cy = y + rowH / 2;

        if (idx > 0) {
            rowsXml.push(
                `<line x1="22" y1="${y}" x2="${W - 22}" y2="${y}" stroke="${t.border}" stroke-width="1" opacity="0.6"/>`,
            );
        }

        const pillW = row.pillWidth;
        const pillX = W - 22 - pillW;
        const pillFill = mix(t.surface, row.accent, theme === "light" ? 0.36 : 0.18);
        const pillStroke = mix(t.border, row.accentDeep, theme === "light" ? 0.48 : 0.36);

        const sumW = textWidthEm(row.summary) * 12.5;
        if (208 + sumW > pillX - 14) {
            throw new Error(`OSS row ${row.org} summary too wide: ${Math.round(208 + sumW)} > ${pillX - 14}`);
        }

        rowsXml.push(
            `<circle cx="28" cy="${cy}" r="3.1" fill="${row.accentDeep}" opacity="0.9"/>` +
                `<text x="41" y="${n(cy + 4.3)}" font-family="${FONT_STACK}" font-size="13.2" font-weight="650" fill="${t.ink}">${escXml(row.org)}</text>` +
                `<text x="208" y="${n(cy + 4.2)}" font-family="${FONT_STACK}" font-size="12.5" font-weight="400" fill="${t.muted}">${escXml(row.summary)}</text>` +
                `<rect x="${pillX}" y="${n(cy - 10.5)}" width="${pillW}" height="21" rx="10.5" fill="${pillFill}" stroke="${pillStroke}" stroke-width="1"/>` +
                `<text x="${n(pillX + pillW / 2)}" y="${n(cy + 3.8)}" text-anchor="middle" font-family="${FONT_STACK}" font-size="10.8" font-weight="650" fill="${t.ink}">${escXml(row.countLabel)}</text>`,
        );
    });

    const defs =
        paperDefs(t, W, H, { wash: true }) +
        `<clipPath id="clip"><rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14"/></clipPath>`;

    const body =
        `<g clip-path="url(#clip)">` +
        `<rect width="${W}" height="${H}" fill="${t.bg}"/>` +
        `<ellipse cx="755" cy="36" rx="145" ry="70" fill="${LAVENDER}" opacity="${washOp}" filter="url(#softwash)"/>` +
        `<ellipse cx="105" cy="215" rx="140" ry="62" fill="${BLUSH}" opacity="${washOp * 0.85}" filter="url(#softwash)"/>` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="${n(t.sheet)}" filter="url(#sheet)"/>` +
        `<rect width="${W}" height="${H}" fill="url(#edge)"/>` +
        headerXml +
        rowsXml.join("") +
        `<rect width="${W}" height="${H}" fill="#fff" filter="url(#grain)"/>` +
        `</g>` +
        `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="${t.border}" stroke-width="1"/>`;

    return svgDoc(W, H, "Open-Source Notes — 40 merged upstream PRs (30 code & perf + 10 blueprints), verify on GitHub", defs, body);
}

// ---------------------------------------------------------------------------
// 3. Soft Matcha Availability Status Pill (236 x 28, rx="14")
// ---------------------------------------------------------------------------

function renderStatusPill(theme: ThemeName): string {
    const t = THEMES[theme];
    const W = 236;
    const H = 28;
    const label = "open to sde & ai internships";
    const fill = mix(t.bg, MATCHA, theme === "light" ? 0.24 : 0.14);
    const border = mix(t.border, MATCHA_DEEP, theme === "light" ? 0.45 : 0.35);
    const dotColor = theme === "light" ? MATCHA_DEEP : MATCHA;

    const defs =
        paperDefs(t, W, H) +
        `<clipPath id="clip"><rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14"/></clipPath>`;

    const body =
        `<g clip-path="url(#clip)">` +
        `<rect width="${W}" height="${H}" fill="${fill}"/>` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="${n(t.sheet * 0.45)}" filter="url(#sheet)"/>` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="0.5" filter="url(#grain)"/>` +
        `</g>` +
        `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="none" stroke="${border}" stroke-width="1"/>` +
        `<circle cx="20" cy="14" r="5.5" fill="${MATCHA}" opacity="${theme === "light" ? "0.35" : "0.25"}"/>` +
        `<circle cx="20" cy="14" r="3" fill="${dotColor}"/>` +
        `<text x="33" y="17.8" font-family="${FONT_STACK}" font-size="12" font-weight="580" letter-spacing="0.01em" fill="${t.ink}">${escXml(label)}</text>`;

    return svgDoc(W, H, "Status: open to SDE & AI internships", defs, body);
}

// ---------------------------------------------------------------------------
// 4. Tactile Pastel Mochi Paper-Scrap Interactive Buttons
// ---------------------------------------------------------------------------

interface ButtonSpec {
    id: string;
    label: string;
    width: number;
    height: number;
    accent: string;
    accentDeep: string;
    pastelTint: number;
    icon: (ink: string, accent: string, accentDeep: string) => string;
}

const CARE_BUTTONS: ButtonSpec[] = [
    {
        id: "btn-pet",
        label: "Pet Neko",
        width: 124,
        height: 34,
        accent: BLUSH,
        accentDeep: BLUSH_DEEP,
        pastelTint: 0.24,
        icon: (_ink, accent, deep) =>
            `<path d="M8 13.4C8 13.4 2.5 9.8 2.5 6.1C2.5 4.2 3.9 2.9 5.6 2.9C6.7 2.9 7.6 3.5 8 4.4C8.4 3.5 9.3 2.9 10.4 2.9C12.1 2.9 13.5 4.2 13.5 6.1C13.5 9.8 8 13.4 8 13.4Z" fill="${accent}" stroke="${deep}" stroke-width="1.2" stroke-linejoin="round"/>`,
    },
    {
        id: "btn-fish",
        label: "Feed Taiyaki",
        width: 124,
        height: 34,
        accent: GOLD,
        accentDeep: GOLD_DEEP,
        pastelTint: 0.22,
        icon: (ink, accent, deep) =>
            `<path d="M2.2 8C3.8 5 7.4 4.2 10.6 5.6L13.8 4L12.8 8L13.8 12L10.6 10.4C7.4 11.8 3.8 11 2.2 8Z" fill="${accent}" stroke="${deep}" stroke-width="1.2" stroke-linejoin="round"/>` +
            `<circle cx="5.4" cy="7.4" r="0.9" fill="${ink}"/>`,
    },
    {
        id: "btn-matcha",
        label: "Pour Matcha",
        width: 124,
        height: 34,
        accent: MATCHA,
        accentDeep: MATCHA_DEEP,
        pastelTint: 0.22,
        icon: (ink, accent, deep) =>
            `<path d="M3.2 6.5H11.2V10.6C11.2 12.1 10 13.2 8.5 13.2H5.9C4.4 13.2 3.2 12.1 3.2 10.6V6.5Z" fill="${accent}" stroke="${deep}" stroke-width="1.2" stroke-linejoin="round"/>` +
            `<path d="M11.2 7.5H12.5C13.4 7.5 13.9 8.1 13.9 9C13.9 9.9 13.4 10.5 12.5 10.5H11.2" fill="none" stroke="${deep}" stroke-width="1.2"/>` +
            `<path d="M5.6 4.5C5.6 3.6 6.4 3.4 6.4 2.5M8.4 4.5C8.4 3.6 9.2 3.4 9.2 2.5" fill="none" stroke="${ink}" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>`,
    },
    {
        id: "btn-yarn",
        label: "Toss Yarn",
        width: 124,
        height: 34,
        accent: LAVENDER,
        accentDeep: LAVENDER_DEEP,
        pastelTint: 0.24,
        icon: (_ink, accent, deep) =>
            `<circle cx="7.6" cy="8" r="4.8" fill="${accent}" stroke="${deep}" stroke-width="1.2"/>` +
            `<path d="M4.2 5.4C6.4 6.2 9.2 7.8 11.2 10.4M4.8 11.2C6.4 8.8 8.8 6.4 11.4 5.6M11.6 11.6C12.8 12.4 13.8 12.2 14.5 11.2" fill="none" stroke="${deep}" stroke-width="1.15" stroke-linecap="round"/>`,
    },
    {
        id: "btn-hat",
        label: "Swap Hat",
        width: 124,
        height: 34,
        accent: PLUM_SOFT,
        accentDeep: PLUM_DEEP,
        pastelTint: 0.24,
        icon: (_ink, accent, deep) =>
            `<circle cx="8" cy="3.2" r="1.4" fill="${accent}" stroke="${deep}" stroke-width="1.1"/>` +
            `<path d="M3.4 10.4C3.4 6.8 5.2 4.8 8 4.8C10.8 4.8 12.6 6.8 12.6 10.4Z" fill="${accent}" stroke="${deep}" stroke-width="1.2" stroke-linejoin="round"/>` +
            `<rect x="2.6" y="10" width="10.8" height="2.8" rx="1.3" fill="${PAPER}" stroke="${deep}" stroke-width="1.15"/>`,
    },
];

const STAMP_BUTTONS: ButtonSpec[] = [
    {
        id: "stamp-coffee",
        label: "Coffee",
        width: 112,
        height: 32,
        accent: GOLD,
        accentDeep: FRAME,
        pastelTint: 0.16,
        icon: (_ink, accent, deep) =>
            `<path d="M3.4 6.2H10.8V10.6C10.8 12 9.7 13 8.3 13H5.9C4.5 13 3.4 12 3.4 10.6Z" fill="${accent}" stroke="${deep}" stroke-width="1.15"/>` +
            `<path d="M10.8 7.3H12.2C13 7.3 13.5 7.9 13.5 8.8C13.5 9.7 13 10.3 12.2 10.3H10.8" fill="none" stroke="${deep}" stroke-width="1.15"/>` +
            `<path d="M5.8 4.2V2.6M8.3 4.2V2.6" stroke="${deep}" stroke-width="1.1" stroke-linecap="round"/>`,
    },
    {
        id: "stamp-ramen",
        label: "Ramen",
        width: 112,
        height: 32,
        accent: BLUSH,
        accentDeep: BLUSH_DEEP,
        pastelTint: 0.18,
        icon: (_ink, accent, deep) =>
            `<path d="M2.5 7.4H13.5C13.2 11 10.9 13 8 13C5.1 13 2.8 11 2.5 7.4Z" fill="${accent}" stroke="${deep}" stroke-width="1.15" stroke-linejoin="round"/>` +
            `<path d="M4.2 5.4L13.2 3.6M4.8 6.4L13.4 5.2" stroke="${FRAME}" stroke-width="1.1" stroke-linecap="round"/>`,
    },
    {
        id: "stamp-monstera",
        label: "Monstera",
        width: 112,
        height: 32,
        accent: MATCHA,
        accentDeep: MATCHA_DEEP,
        pastelTint: 0.18,
        icon: (_ink, accent, deep) =>
            `<path d="M8 2.4C4.4 2.8 2.8 5.6 3.4 8.8C3.9 11.4 6.2 12.6 8 12.8C9.8 12.6 12.1 11.4 12.6 8.8C13.2 5.6 11.6 2.8 8 2.4Z" fill="${accent}" stroke="${deep}" stroke-width="1.15"/>` +
            `<path d="M8 4.4V13.8M8 7.2L5.6 6.2M8 9.2L10.4 8.2" stroke="${deep}" stroke-width="1.1" stroke-linecap="round"/>`,
    },
    {
        id: "stamp-vinyl",
        label: "Vinyl",
        width: 112,
        height: 32,
        accent: LAVENDER,
        accentDeep: LAVENDER_DEEP,
        pastelTint: 0.18,
        icon: (ink, accent, deep) =>
            `<circle cx="8" cy="8" r="5.3" fill="${ink}" opacity="0.85" stroke="${deep}" stroke-width="1"/>` +
            `<circle cx="8" cy="8" r="2.2" fill="${accent}"/>` +
            `<circle cx="8" cy="8" r="0.65" fill="${ink}"/>`,
    },
    {
        id: "stamp-star",
        label: "Star",
        width: 112,
        height: 32,
        accent: GOLD,
        accentDeep: GOLD_DEEP,
        pastelTint: 0.18,
        icon: (_ink, accent, deep) =>
            `<path d="M8 2.2L9.7 5.8L13.6 6.3L10.7 9L11.5 12.9L8 11L4.5 12.9L5.3 9L2.4 6.3L6.3 5.8Z" fill="${accent}" stroke="${deep}" stroke-width="1.15" stroke-linejoin="round"/>`,
    },
];

function renderScrapButton(btn: ButtonSpec, theme: ThemeName): string {
    const t = THEMES[theme];
    const W = btn.width;
    const H = btn.height;
    const fontSize = H >= 34 ? 12 : 11.8;
    const iconW = 16;
    const gap = 6;
    const labelW = textWidthEm(btn.label) * fontSize;
    const contentW = iconW + gap + labelW;
    const startX = Math.max(9, (W - contentW) / 2);
    const iconY = (H - 16) / 2 - 0.5;

    const baseBg = theme === "light" ? t.bg : t.surface;
    const tintAmt = theme === "light" ? btn.pastelTint : btn.pastelTint * 0.45;
    const bgFill = mix(baseBg, btn.accent, tintAmt);
    const borderStroke = mix(t.border, btn.accentDeep, theme === "light" ? 0.36 : 0.28);

    const defs =
        paperDefs(t, W, H, { scrap: true }) +
        `<clipPath id="clip"><rect x="1.5" y="1" width="${W - 3}" height="${H - 3}" rx="9"/></clipPath>`;

    const body =
        `<rect x="2" y="2.4" width="${W - 4}" height="${H - 3}" rx="9" fill="${t.shadowColor}" opacity="${n(t.shadowOpacity)}"/>` +
        `<g filter="url(#scrap)">` +
        `<rect x="1.5" y="1" width="${W - 3}" height="${H - 3}" rx="9" fill="${bgFill}" stroke="${borderStroke}" stroke-width="1.1"/>` +
        `</g>` +
        `<g clip-path="url(#clip)">` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="${n(t.sheet * 0.5)}" filter="url(#sheet)"/>` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="0.55" filter="url(#grain)"/>` +
        `</g>` +
        `<g transform="translate(${n(startX)}, ${n(iconY)})">${btn.icon(t.ink, btn.accent, btn.accentDeep)}</g>` +
        `<text x="${n(startX + iconW + gap)}" y="${n(H / 2 + 3.5)}" font-family="${FONT_STACK}" font-size="${fontSize}" font-weight="650" fill="${t.ink}">${escXml(btn.label)}</text>`;

    return svgDoc(W, H, btn.label, defs, body);
}

// ---------------------------------------------------------------------------
// 5. Connect-4 Column Drop Pills (c4-1..c4-7, 54 x 30)
// ---------------------------------------------------------------------------

function renderConnect4Pill(col: number, theme: ThemeName): string {
    const t = THEMES[theme];
    const W = 54;
    const H = 30;
    const baseBg = theme === "light" ? t.bg : t.surface;
    const bgFill = mix(baseBg, GOLD, theme === "light" ? 0.14 : 0.07);
    const borderStroke = mix(t.border, GOLD_DEEP, theme === "light" ? 0.36 : 0.3);

    const defs =
        paperDefs(t, W, H, { scrap: true }) +
        `<clipPath id="clip"><rect x="1.5" y="1" width="${W - 3}" height="${H - 3}" rx="8"/></clipPath>`;

    const body =
        `<rect x="2" y="2.4" width="${W - 4}" height="${H - 3}" rx="8" fill="${t.shadowColor}" opacity="${n(t.shadowOpacity)}"/>` +
        `<g filter="url(#scrap)">` +
        `<rect x="1.5" y="1" width="${W - 3}" height="${H - 3}" rx="8" fill="${bgFill}" stroke="${borderStroke}" stroke-width="1.1"/>` +
        `</g>` +
        `<g clip-path="url(#clip)">` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="${n(t.sheet * 0.45)}" filter="url(#sheet)"/>` +
        `<rect width="${W}" height="${H}" fill="#fff" opacity="0.55" filter="url(#grain)"/>` +
        `</g>` +
        `<circle cx="13.5" cy="14.5" r="3.6" fill="${GOLD}" stroke="${GOLD_DEEP}" stroke-width="1"/>` +
        `<text x="27.5" y="18.6" text-anchor="middle" font-family="${FONT_STACK}" font-size="12.5" font-weight="650" fill="${t.ink}">${col}</text>` +
        `<path d="M38.5 12.8L41.5 16L44.5 12.8" fill="none" stroke="${t.muted}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>`;

    return svgDoc(W, H, `Drop piece in column ${col}`, defs, body);
}

// ---------------------------------------------------------------------------
// 6. Hairline Editorial Section Dividers (with Peeking-Neko on Playground!)
// ---------------------------------------------------------------------------

interface DividerSpec {
    id: string;
    label: string;
    accent: string;
    peekingNeko?: boolean;
}

const DIVIDERS: DividerSpec[] = [
    { id: "div-work", label: "SELECTED WORK", accent: BLUSH_DEEP },
    { id: "div-oss", label: "OPEN SOURCE", accent: LAVENDER_DEEP },
    { id: "div-activity", label: "LIVE ACTIVITY", accent: GOLD_DEEP },
    { id: "div-playground", label: "PLAYGROUND", accent: BLUSH_DEEP, peekingNeko: true },
];

function renderDivider(div: DividerSpec, theme: ThemeName): string {
    const t = THEMES[theme];
    const W = 830;
    const H = div.peekingNeko ? 36 : 28;
    const lineY = div.peekingNeko ? 23 : 14;
    const fontSize = 11;
    const textW = textWidthEm(div.label) * fontSize + Math.max(0, div.label.length - 1) * fontSize * 0.16;
    const textX = 24;
    const ruleStart = Math.round(textX + textW + 14);

    if (!div.peekingNeko) {
        const body =
            `<g transform="translate(3, ${lineY - 5.5})" fill="${div.accent}" opacity="${theme === "light" ? "0.78" : "0.72"}">` +
            `<ellipse cx="6.2" cy="7.6" rx="3.1" ry="2.4"/>` +
            `<circle cx="2.7" cy="4.2" r="1.35"/>` +
            `<circle cx="6.2" cy="2.6" r="1.45"/>` +
            `<circle cx="9.7" cy="4.2" r="1.35"/>` +
            `</g>` +
            `<text x="${textX}" y="${lineY + 3.8}" font-family="${FONT_STACK}" font-size="${fontSize}" font-weight="650" letter-spacing="0.16em" fill="${t.muted}">${escXml(div.label)}</text>` +
            `<line x1="${ruleStart}" y1="${lineY}" x2="${W - 10}" y2="${lineY}" stroke="${t.border}" stroke-width="1"/>` +
            `<circle cx="${W - 4}" cy="${lineY}" r="2" fill="${t.border}"/>`;
        return svgDoc(W, H, div.label, "", body);
    }

    const catX = ruleStart + 18;
    const catFill = mix(LAVENDER, "#b7a696", 0.2);
    const catStroke = theme === "light" ? mix(FRAME, LAVENDER_DEEP, 0.35) : mix(t.rim, LAVENDER, 0.35);
    const earInner = BLUSH;
    const pawFill = mix(catFill, PAPER, 0.25);

    const body =
        `<g transform="translate(3, ${lineY - 5.5})" fill="${div.accent}" opacity="${theme === "light" ? "0.78" : "0.72"}">` +
        `<ellipse cx="6.2" cy="7.6" rx="3.1" ry="2.4"/>` +
        `<circle cx="2.7" cy="4.2" r="1.35"/>` +
        `<circle cx="6.2" cy="2.6" r="1.45"/>` +
        `<circle cx="9.7" cy="4.2" r="1.35"/>` +
        `</g>` +
        `<text x="${textX}" y="${lineY + 3.8}" font-family="${FONT_STACK}" font-size="${fontSize}" font-weight="650" letter-spacing="0.16em" fill="${t.muted}">${escXml(div.label)}</text>` +
        `<line x1="${ruleStart}" y1="${lineY}" x2="${catX - 4}" y2="${lineY}" stroke="${t.border}" stroke-width="1"/>` +
        `<line x1="${catX + 42}" y1="${lineY}" x2="${W - 10}" y2="${lineY}" stroke="${t.border}" stroke-width="1"/>` +
        `<circle cx="${W - 4}" cy="${lineY}" r="2" fill="${t.border}"/>` +
        `<g transform="translate(${catX}, 3)">` +
        `<path d="M5 20C5 13 6.5 9.5 8 4.6C8.5 3.1 10.2 3 11.4 4.3L14.5 7.8C16.8 7.1 21.2 7.1 23.5 7.8L26.6 4.3C27.8 3 29.5 3.1 30 4.6C31.5 9.5 33 13 33 20Z" fill="${catFill}" stroke="${catStroke}" stroke-width="1.15" stroke-linejoin="round"/>` +
        `<path d="M8.8 10.2L9.8 5.9L12.7 9Z" fill="${earInner}" opacity="0.85"/>` +
        `<path d="M29.2 10.2L28.2 5.9L25.3 9Z" fill="${earInner}" opacity="0.85"/>` +
        `<ellipse cx="14.5" cy="14.4" rx="1.6" ry="2.1" fill="${EYE}"/>` +
        `<circle cx="15" cy="13.5" r="0.55" fill="#fff8ee"/>` +
        `<ellipse cx="23.5" cy="14.4" rx="1.6" ry="2.1" fill="${EYE}"/>` +
        `<circle cx="24" cy="13.5" r="0.55" fill="#fff8ee"/>` +
        `<ellipse cx="19" cy="16.3" rx="1.35" ry="0.9" fill="${BLUSH_DEEP}"/>` +
        `<ellipse cx="11.2" cy="16.6" rx="2.1" ry="1.15" fill="${BLUSH}" opacity="0.72"/>` +
        `<ellipse cx="26.8" cy="16.6" rx="2.1" ry="1.15" fill="${BLUSH}" opacity="0.72"/>` +
        `<line x1="-4" y1="20" x2="42" y2="20" stroke="${t.border}" stroke-width="1"/>` +
        `<ellipse cx="9.8" cy="20.8" rx="4.1" ry="2.6" fill="${pawFill}" stroke="${catStroke}" stroke-width="1.05"/>` +
        `<ellipse cx="28.2" cy="20.8" rx="4.1" ry="2.6" fill="${pawFill}" stroke="${catStroke}" stroke-width="1.05"/>` +
        `</g>`;

    return svgDoc(W, H, div.label, "", body);
}

// ---------------------------------------------------------------------------
// Main Build Runner (cleans obsolete SVGs so assets/ stays 100% tidy)
// ---------------------------------------------------------------------------

mkdirSync(OUT_DIR, { recursive: true });

const written = new Set<string>();
function emit(filename: string, svg: string): void {
    const outPath = join(OUT_DIR, filename);
    writeFileSync(outPath, svg, "utf8");
    written.add(filename);
}

for (const theme of ["light", "dark"] as ThemeName[]) {
    for (const card of PROJECT_CARDS) {
        emit(`card-${card.id}-${theme}.svg`, renderProjectCard(card, theme));
    }
    emit(`oss-${theme}.svg`, renderOssCard(theme));
    emit(`status-open-${theme}.svg`, renderStatusPill(theme));
    for (const btn of CARE_BUTTONS) {
        emit(`${btn.id}-${theme}.svg`, renderScrapButton(btn, theme));
    }
    for (const btn of STAMP_BUTTONS) {
        emit(`${btn.id}-${theme}.svg`, renderScrapButton(btn, theme));
    }
    for (let col = 1; col <= 7; col++) {
        emit(`c4-${col}-${theme}.svg`, renderConnect4Pill(col, theme));
    }
    for (const div of DIVIDERS) {
        emit(`${div.id}-${theme}.svg`, renderDivider(div, theme));
    }
}

// Prune obsolete static SVGs from assets/ (NEVER touches dist/!)
let pruned = 0;
for (const existing of readdirSync(OUT_DIR)) {
    if (existing.endsWith(".svg") && !written.has(existing)) {
        unlinkSync(join(OUT_DIR, existing));
        pruned++;
    }
}

console.log(`Generated ${written.size} Mochi SVG assets in ${OUT_DIR} (pruned ${pruned} obsolete files)`);
