"""
Orchestrator Platform — Technical Specification Document Generator
Produces: docs/TSD_Orchestrator_Platform.pdf

Run:
    cd c:/Users/HarishKumar/Desktop/Project/backend
    .venv/Scripts/python ../docs/generate_tsd.py
"""

from pathlib import Path
from datetime import date

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_JUSTIFY
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm, mm
from reportlab.platypus import (
    BaseDocTemplate, Frame, HRFlowable, Image, KeepTogether,
    PageBreak, PageTemplate, Paragraph, Spacer, Table, TableStyle,
    NextPageTemplate,
)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.lib.colors import HexColor

# ---------------------------------------------------------------------------
# Color palette  (Navy-indigo theme matching the app)
# ---------------------------------------------------------------------------
NAVY     = HexColor("#0f1623")
SURFACE  = HexColor("#182032")
INDIGO   = HexColor("#4f46e5")
INDIGO_L = HexColor("#818cf8")
SLATE    = HexColor("#64748b")
BORDER   = HexColor("#2a3a54")
AMBER    = HexColor("#f59e0b")
ROSE     = HexColor("#f43f5e")
EMERALD  = HexColor("#10b981")
WHITE    = colors.white
LIGHT_BG = HexColor("#f1f5f9")
LIGHT_BORDER = HexColor("#e2e8f0")
TEXT     = HexColor("#1e293b")
SUBTEXT  = HexColor("#475569")

OUT_DIR  = Path(__file__).parent
OUT_FILE = OUT_DIR / "TSD_Orchestrator_Platform.pdf"
PAGE_W, PAGE_H = A4

# ---------------------------------------------------------------------------
# Styles
# ---------------------------------------------------------------------------
def build_styles():
    base = getSampleStyleSheet()

    def S(name, **kw):
        return ParagraphStyle(name, **kw)

    return {
        "cover_title": S("cover_title",
            fontName="Helvetica-Bold", fontSize=28, textColor=WHITE,
            alignment=TA_CENTER, leading=36, spaceAfter=8),
        "cover_sub": S("cover_sub",
            fontName="Helvetica", fontSize=16, textColor=INDIGO_L,
            alignment=TA_CENTER, leading=22, spaceAfter=6),
        "cover_meta": S("cover_meta",
            fontName="Helvetica", fontSize=10, textColor=SLATE,
            alignment=TA_CENTER, leading=14),

        "h1": S("h1",
            fontName="Helvetica-Bold", fontSize=18, textColor=INDIGO,
            spaceBefore=16, spaceAfter=8, leading=24,
            borderPad=4),
        "h2": S("h2",
            fontName="Helvetica-Bold", fontSize=13, textColor=TEXT,
            spaceBefore=12, spaceAfter=6, leading=18),
        "h3": S("h3",
            fontName="Helvetica-BoldOblique", fontSize=11, textColor=INDIGO,
            spaceBefore=8, spaceAfter=4, leading=16),

        "body": S("body",
            fontName="Helvetica", fontSize=9.5, textColor=TEXT,
            leading=14, spaceAfter=4, alignment=TA_JUSTIFY),
        "body_small": S("body_small",
            fontName="Helvetica", fontSize=8.5, textColor=SUBTEXT,
            leading=12, spaceAfter=3),

        "code": S("code",
            fontName="Courier", fontSize=8, textColor=HexColor("#1d4ed8"),
            backColor=LIGHT_BG, leading=11, spaceAfter=3,
            leftIndent=8, rightIndent=8, borderPad=4),
        "code_block": S("code_block",
            fontName="Courier", fontSize=7.5, textColor=HexColor("#0f172a"),
            backColor=LIGHT_BG, leading=10.5, spaceAfter=6,
            leftIndent=8, rightIndent=8, borderPad=6),
        "bullet": S("bullet",
            fontName="Helvetica", fontSize=9.5, textColor=TEXT,
            leading=14, spaceAfter=3, leftIndent=12,
            bulletIndent=0, bulletText="•"),

        "toc1": S("toc1",
            fontName="Helvetica-Bold", fontSize=10, textColor=TEXT, leading=14),
        "toc2": S("toc2",
            fontName="Helvetica", fontSize=9, textColor=SUBTEXT,
            leading=13, leftIndent=16),

        "caption": S("caption",
            fontName="Helvetica-Oblique", fontSize=8, textColor=SLATE,
            alignment=TA_CENTER, spaceAfter=8, spaceBefore=2),
        "warn": S("warn",
            fontName="Helvetica-Bold", fontSize=9, textColor=AMBER,
            leading=13),
        "label": S("label",
            fontName="Helvetica-Bold", fontSize=8.5, textColor=INDIGO),
    }


# ---------------------------------------------------------------------------
# Shared table style helpers
# ---------------------------------------------------------------------------
def header_table_style(header_color=INDIGO):
    return TableStyle([
        # Header row
        ("BACKGROUND",  (0, 0), (-1, 0), header_color),
        ("TEXTCOLOR",   (0, 0), (-1, 0), WHITE),
        ("FONTNAME",    (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE",    (0, 0), (-1, 0), 8.5),
        ("ALIGN",       (0, 0), (-1, 0), "CENTER"),
        # Data rows
        ("FONTNAME",    (0, 1), (-1, -1), "Helvetica"),
        ("FONTSIZE",    (0, 1), (-1, -1), 8),
        ("ALIGN",       (0, 1), (-1, -1), "LEFT"),
        ("VALIGN",      (0, 0), (-1, -1), "MIDDLE"),
        # Alternating rows
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, LIGHT_BG]),
        # Grid
        ("GRID",        (0, 0), (-1, -1), 0.5, LIGHT_BORDER),
        ("LINEABOVE",   (0, 0), (-1, 0), 1.5, header_color),
        ("LINEBELOW",   (0, -1), (-1, -1), 1, LIGHT_BORDER),
        # Padding
        ("TOPPADDING",  (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 5),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING",(0, 0), (-1, -1), 6),
    ])


def mono_table_style():
    """Style for code/file reference tables."""
    s = header_table_style(SURFACE)
    s.add("FONTNAME", (0, 1), (0, -1), "Courier")
    s.add("FONTSIZE", (0, 1), (0, -1), 7.5)
    s.add("TEXTCOLOR", (0, 1), (0, -1), HexColor("#1d4ed8"))
    return s


# ---------------------------------------------------------------------------
# Diagram helpers (draw architecture boxes as flowable tables)
# ---------------------------------------------------------------------------
def diagram_box(title, lines, st, width=None):
    """Return a Table that looks like a bordered diagram box."""
    w = width or (PAGE_W - 4*cm)
    header = Paragraph(f"<b>{title}</b>", ParagraphStyle(
        "dh", fontName="Helvetica-Bold", fontSize=9, textColor=WHITE,
        alignment=TA_CENTER, leading=13))
    body_lines = [Paragraph(ln, ParagraphStyle(
        "db", fontName="Courier", fontSize=7.5, textColor=HexColor("#0f172a"),
        leading=11)) for ln in lines]

    data = [[header]] + [[b] for b in body_lines]
    ts = TableStyle([
        ("BACKGROUND",   (0, 0), (-1, 0), SURFACE),
        ("BACKGROUND",   (0, 1), (-1, -1), LIGHT_BG),
        ("BOX",          (0, 0), (-1, -1), 1.5, BORDER),
        ("LINEBELOW",    (0, 0), (-1, 0), 1, INDIGO),
        ("LEFTPADDING",  (0, 0), (-1, -1), 10),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING",   (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 4),
    ])
    return Table(data, colWidths=[w], style=ts)


# ---------------------------------------------------------------------------
# Cover page builder
# ---------------------------------------------------------------------------
def cover_page(canvas, doc):
    canvas.saveState()
    # Navy background
    canvas.setFillColor(NAVY)
    canvas.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    # Indigo accent bar top
    canvas.setFillColor(INDIGO)
    canvas.rect(0, PAGE_H - 12*mm, PAGE_W, 12*mm, fill=1, stroke=0)
    # Accent bar bottom
    canvas.rect(0, 0, PAGE_W, 8*mm, fill=1, stroke=0)
    # Subtle diagonal stripe pattern (decorative)
    canvas.setStrokeColor(HexColor("#1e2d47"))
    canvas.setLineWidth(0.5)
    for x in range(-40, int(PAGE_W) + 40, 20):
        canvas.line(x, 0, x + PAGE_H, PAGE_H)
    canvas.restoreState()


def inner_page(canvas, doc):
    canvas.saveState()
    # Light top bar
    canvas.setFillColor(INDIGO)
    canvas.rect(0, PAGE_H - 10*mm, PAGE_W, 10*mm, fill=1, stroke=0)
    # Header text
    canvas.setFont("Helvetica-Bold", 8)
    canvas.setFillColor(WHITE)
    canvas.drawString(1.5*cm, PAGE_H - 7*mm, "Job Orchestrator Platform")
    canvas.drawRightString(PAGE_W - 1.5*cm, PAGE_H - 7*mm,
                           "Technical Specification Document")
    # Footer line
    canvas.setStrokeColor(LIGHT_BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(1.5*cm, 1.4*cm, PAGE_W - 1.5*cm, 1.4*cm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(SLATE)
    canvas.drawString(1.5*cm, 0.9*cm, f"Version 1.0.0  |  {date.today().strftime('%B %Y')}")
    canvas.drawRightString(PAGE_W - 1.5*cm, 0.9*cm, f"Page {doc.page}")
    canvas.restoreState()


# ---------------------------------------------------------------------------
# Document builder
# ---------------------------------------------------------------------------
class TSDDoc(BaseDocTemplate):
    def __init__(self, filename, styles):
        self.styles = styles
        super().__init__(
            filename,
            pagesize=A4,
            leftMargin=1.8*cm,
            rightMargin=1.8*cm,
            topMargin=2.2*cm,
            bottomMargin=2.2*cm,
        )
        # Two page templates: cover (no header/footer) and inner
        cover_frame = Frame(0, 0, PAGE_W, PAGE_H, id="cover")
        body_frame  = Frame(1.8*cm, 2*cm, PAGE_W - 3.6*cm, PAGE_H - 3.5*cm, id="body")

        self.addPageTemplates([
            PageTemplate(id="Cover",  frames=[cover_frame],  onPage=cover_page),
            PageTemplate(id="Inner",  frames=[body_frame],   onPage=inner_page),
        ])
        self.toc = TableOfContents()
        self.toc.levelStyles = [styles["toc1"], styles["toc2"]]

    def afterFlowable(self, flowable):
        """Register headings for TOC."""
        if isinstance(flowable, Paragraph):
            style = flowable.style.name
            txt   = flowable.getPlainText()
            if style == "h1":
                self.notify("TOCEntry", (0, txt, self.page))
            elif style == "h2":
                self.notify("TOCEntry", (1, txt, self.page))


# ---------------------------------------------------------------------------
# Content builders
# ---------------------------------------------------------------------------
def P(text, style): return Paragraph(text, style)
def SP(h=4):        return Spacer(1, h)
def HR():           return HRFlowable(width="100%", thickness=0.5, color=LIGHT_BORDER, spaceAfter=4)
def PB():           return PageBreak()


def section_heading(title, number, st):
    """H1-level section with colored number badge."""
    return [
        P(f'<font color="#4f46e5"><b>{number}</b></font>  {title}', st["h1"]),
        HRFlowable(width="100%", thickness=2, color=INDIGO, spaceAfter=8),
    ]


# ==========================================================================
# SECTION CONTENT
# ==========================================================================

def build_cover(st):
    items = [
        NextPageTemplate("Cover"),
        SP(80),
        P("JOB ORCHESTRATOR PLATFORM", st["cover_title"]),
        SP(6),
        P("Technical Specification Document", st["cover_sub"]),
        SP(30),
    ]
    meta = [
        ["Version",   "1.0.0"],
        ["Date",      date.today().strftime("%d %B %Y")],
        ["Status",    "Released"],
        ["Category",  "Platform Engineering"],
        ["Stack",     "Python 3.12 · FastAPI · React 18 · TypeScript · SQLite / PostgreSQL"],
    ]
    tbl = Table(meta, colWidths=[3.5*cm, 11*cm])
    tbl.setStyle(TableStyle([
        ("FONTNAME",    (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME",    (1, 0), (1, -1), "Helvetica"),
        ("FONTSIZE",    (0, 0), (-1, -1), 9),
        ("TEXTCOLOR",   (0, 0), (-1, -1), HexColor("#94a3b8")),
        ("TEXTCOLOR",   (1, 0), (-1, -1), WHITE),
        ("ALIGN",       (0, 0), (0, -1), "RIGHT"),
        ("LINEBELOW",   (0, 0), (-1, -1), 0.3, HexColor("#1e2d47")),
        ("TOPPADDING",  (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING",(0, 0), (-1, -1), 5),
        ("LEFTPADDING", (1, 0), (1, -1), 12),
    ]))
    items.append(tbl)
    items.append(SP(20))
    items.append(P("CONFIDENTIAL — INTERNAL USE", ParagraphStyle(
        "warn", fontName="Helvetica-Bold", fontSize=8,
        textColor=HexColor("#475569"), alignment=TA_CENTER)))
    items.append(NextPageTemplate("Inner"))
    items.append(PB())
    return items


def build_toc(doc, st):
    items = []
    items += section_heading("Table of Contents", "", st)
    items.append(doc.toc)
    items.append(PB())
    return items


def build_overview(st):
    items = []
    items += section_heading("Overview", "1", st)

    items.append(P("<b>What is Orchestrator?</b>", st["h2"]))
    items.append(P(
        "The <b>Job Orchestrator Platform</b> is a production-ready job scheduling and workflow "
        "automation system inspired by Apache Airflow and Prefect. It provides a visual web UI, "
        "a REST API, and a powerful execution engine capable of running shell commands, Python "
        "scripts, PowerShell, and batch files — on demand or on a schedule.",
        st["body"]))
    items.append(P(
        "Unlike heavyweight enterprise schedulers, Orchestrator runs entirely natively — no "
        "Docker, no Kubernetes, no cloud account required. It installs with two commands and "
        "runs on a developer's laptop or a production server with equal ease.",
        st["body"]))
    items.append(SP(6))

    items.append(P("<b>Key Features</b>", st["h2"]))
    features = [
        ("Jobs", "Shell, Python, PowerShell, Batch, Command — with env vars, timeout, retries"),
        ("Schedules", "Cron and interval triggers with full timezone support (IANA database)"),
        ("Workflows", "Visual DAG editor using ReactFlow; topological execution order"),
        ("Executions", "Live log streaming via SSE; cancel, retry, purge; status history"),
        ("Variables", "Global/project-scoped; Fernet-encrypted secrets; template syntax {{ VAR }}"),
        ("Credentials", "Encrypted credential vault (API keys, passwords, certificates)"),
        ("Monitoring", "CPU, RAM, disk, network gauges; composite health score"),
        ("Audit Log", "Tamper-evident record of every create/update/delete action"),
        ("REST API", "Full OpenAPI 3.1 specification at /docs; Swagger UI + ReDoc"),
        ("Configuration", "Single orchestrator.yaml; env-var overrides for CI/CD"),
        ("Executable", "PyInstaller bundle for zero-dependency distribution"),
    ]
    data = [["Feature", "Description"]] + features
    tbl = Table(data, colWidths=[3.5*cm, 12.5*cm])
    tbl.setStyle(header_table_style())
    items += [tbl, SP(10)]

    items.append(P("<b>Technology Stack</b>", st["h2"]))
    stack = [
        ["Layer", "Technology", "Version", "Role"],
        ["Runtime", "Python", "3.10+", "Backend application runtime"],
        ["API Framework", "FastAPI", "0.111", "HTTP + WebSocket + SSE"],
        ["ASGI Server", "Uvicorn", "0.29", "High-performance async server"],
        ["ORM", "SQLAlchemy", "2.0", "Database access layer"],
        ["Migrations", "Alembic", "1.13", "Schema version control"],
        ["Scheduler", "APScheduler", "3.10", "Cron / interval job triggers"],
        ["Validation", "Pydantic v2", "2.x", "Request/response schema validation"],
        ["Settings", "pydantic-settings", "2.2", "Config from env + YAML"],
        ["Encryption", "cryptography (Fernet)", "42.0", "Symmetric secret encryption"],
        ["Metrics", "psutil", "5.9", "System health metrics"],
        ["YAML parsing", "PyYAML", "6.0", "Config file parsing"],
        ["Frontend", "React + TypeScript", "18 / 5.x", "Single-page application"],
        ["Build tool", "Vite", "5.x", "Frontend bundler + dev server"],
        ["Styling", "Tailwind CSS", "3.4", "Utility-first CSS"],
        ["HTTP client", "Axios", "1.7", "Frontend API calls"],
        ["DAG UI", "ReactFlow", "11.x", "Visual workflow editor"],
        ["State", "Zustand", "4.5", "Global frontend state"],
        ["Database (dev)", "SQLite", "3.x", "Zero-config file database"],
        ["Database (prod)", "PostgreSQL", "14+", "Production relational database"],
    ]
    tbl2 = Table(data=stack,
                 colWidths=[3.5*cm, 3.5*cm, 2.5*cm, 6.5*cm])
    tbl2.setStyle(header_table_style())
    items += [tbl2, SP(10)]

    items.append(P("<b>System Requirements</b>", st["h2"]))
    reqs = [
        ["Component", "Minimum", "Recommended"],
        ["OS", "Windows 10, Ubuntu 20.04, macOS 12", "Windows 11 / Ubuntu 22.04 LTS"],
        ["Python", "3.10", "3.12"],
        ["Node.js", "18 LTS", "20 LTS"],
        ["RAM", "1 GB", "4 GB"],
        ["Disk", "500 MB (+ DB growth)", "10 GB (logs & executions)"],
        ["CPU", "1 core", "4 cores (for parallel jobs)"],
    ]
    tbl3 = Table(reqs, colWidths=[3.5*cm, 6*cm, 6.5*cm])
    tbl3.setStyle(header_table_style())
    items += [tbl3, PB()]
    return items


def build_architecture(st):
    items = []
    items += section_heading("Architecture", "2", st)

    # ---- 2.1 Logical Architecture ----------------------------------------
    items.append(P("<b>2.1  Logical Architecture</b>", st["h2"]))
    items.append(P(
        "The platform is organized into four logical tiers: Presentation, API Gateway, "
        "Business Logic + Execution Engine, and Persistence. The presentation tier is a "
        "React SPA; the API layer is FastAPI; the engine tier handles scheduling, DAG "
        "orchestration, and job runners; persistence uses SQLAlchemy over SQLite or PostgreSQL.",
        st["body"]))
    items.append(SP(6))

    logical_lines = [
        "┌─────────────────────────────────────────────────────────────────────────┐",
        "│                        PRESENTATION TIER                                │",
        "│   React 18 SPA  │  Vite HMR  │  Tailwind CSS  │  Zustand State Store   │",
        "│   ReactFlow DAG │  Axios API client  │  SSE live log hook               │",
        "└────────────────────────────┬────────────────────────────────────────────┘",
        "                             │  REST / SSE   (HTTP / EventSource)          ",
        "┌────────────────────────────▼────────────────────────────────────────────┐",
        "│                      API GATEWAY TIER (FastAPI)                         │",
        "│  /api/v1/jobs  /schedules  /workflows  /executions  /variables          │",
        "│  /credentials  /monitoring  /audit-logs  /dashboard  /events            │",
        "│  Pydantic validation │ CORS middleware │ Request-ID middleware           │",
        "└──────────┬────────────────────────────────────────┬──────────────────── ┘",
        "           │  Service calls                          │  SSE events          ",
        "┌──────────▼──────────────────────┐  ┌──────────────▼───────────────────┐",
        "│    BUSINESS LOGIC SERVICES      │  │      EXECUTION ENGINE            │",
        "│  job_service   sched_service    │  │  Executor  (async slot pool)     │",
        "│  workflow_svc  variable_svc     │  │  Scheduler (APScheduler)         │",
        "│  execution_svc credential_svc   │  │  WorkflowEngine (DAG topol.)     │",
        "│  dashboard_svc audit_service    │  │  Runners: Shell│Python│CMD│PS    │",
        "└──────────┬──────────────────────┘  └──────────────────────────────────┘",
        "           │  SQLAlchemy ORM                                               ",
        "┌──────────▼──────────────────────────────────────────────────────────────┐",
        "│                      PERSISTENCE TIER                                   │",
        "│   jobs │ schedules │ workflows │ executions │ variables │ credentials   │",
        "│   audit_logs                                                            │",
        "│                 SQLite (dev)  or  PostgreSQL (prod)                     │",
        "└─────────────────────────────────────────────────────────────────────────┘",
    ]
    items.append(diagram_box("LOGICAL ARCHITECTURE DIAGRAM", logical_lines, st))
    items.append(P("Figure 1 — Four-tier logical architecture showing presentation, API, business logic, and persistence layers.", st["caption"]))
    items.append(SP(10))

    # ---- 2.2 Technical Architecture --------------------------------------
    items.append(KeepTogether([
        P("<b>2.2  Technical Architecture</b>", st["h2"]),
        P(
            "This diagram shows the actual technology components and their direct dependencies. "
            "Each box represents a deployable or importable unit with its version. "
            "Arrows show data or control flow direction.",
            st["body"]),
        SP(6),
    ]))

    technical_lines = [
        "  BROWSER                                                                   ",
        "  ┌──────────────────────────────────────────────────────────────────────┐  ",
        "  │  React 18 · TypeScript 5 · Vite 5 · Tailwind CSS 3                  │  ",
        "  │  ReactFlow 11 (DAG)   Zustand 4 (state)   Axios 1.7 (HTTP)          │  ",
        "  │  useSSE hook (EventSource)   lucide-react (icons)   date-fns         │  ",
        "  └───────────────────┬──────────────────────────────┬───────────────────┘  ",
        "    HTTP REST (Axios) │                              │ SSE EventSource       ",
        "  ┌───────────────────▼──────────────────────────────▼───────────────────┐  ",
        "  │  Uvicorn 0.29 (ASGI server)       FastAPI 0.111 (HTTP framework)     │  ",
        "  │  CORSMiddleware  RequestContextMiddleware  AppError handlers          │  ",
        "  │  pydantic-settings 2.2 (config)   pydantic v2 (validation)           │  ",
        "  │  python-dotenv  PyYAML                                                │  ",
        "  └──────┬────────────┬─────────────┬────────────────┬───────────────────┘  ",
        "         │            │             │                │                        ",
        "    ┌────▼────┐  ┌───▼─────┐  ┌───▼──────┐  ┌──────▼─────────┐             ",
        "    │APScheduler│ │SQLAlch- │  │Fernet    │  │psutil 5.9      │             ",
        "    │3.10      │ │emy 2.0  │  │cryptogr. │  │(CPU/RAM/disk)  │             ",
        "    │(triggers)│ │+Alembic │  │42.0      │  │                │             ",
        "    └────┬─────┘ │1.13     │  │(secrets) │  └────────────────┘             ",
        "         │       └────┬────┘  └──────────┘                                  ",
        "    ┌────▼─────┐      │                                                      ",
        "    │Executor  │      │                                                      ",
        "    │(asyncio  │  ┌───▼─────────────────┐                                   ",
        "    │slot pool)│  │  SQLite 3   OR        │                                  ",
        "    └────┬─────┘  │  PostgreSQL 14+       │                                  ",
        "         │        └──────────────────────┘                                   ",
        "    Runners (subprocess):                                                    ",
        "    Shell(bash/sh)  |  Command(cmd.exe)  |  PowerShell  |  Python(venv)     ",
    ]
    items.append(diagram_box("TECHNICAL ARCHITECTURE DIAGRAM", technical_lines, st))
    items.append(P("Figure 2 — Technology components and their dependencies (actual library names and versions).", st["caption"]))
    items.append(PB())

    # ---- 2.3 Deployment Architecture -------------------------------------
    items.append(P("<b>2.3  Deployment Architecture</b>", st["h2"]))
    items.append(P(
        "The platform supports three deployment topologies: development mode (two processes), "
        "production single-process (FastAPI serves built frontend), and production with "
        "nginx reverse proxy (for TLS, load balancing, and static asset caching).",
        st["body"]))
    items.append(SP(6))

    deployment_lines = [
        "  DEVELOPMENT MODE (two processes)                                           ",
        "  ┌────────────────────────────┐    ┌────────────────────────────────────┐  ",
        "  │  Vite Dev Server :5173     │    │  Uvicorn :8000 (--reload)          │  ",
        "  │  Hot Module Replacement    │───▶│  FastAPI + SQLite                  │  ",
        "  │  (npm run dev)             │    │  APScheduler + Executor            │  ",
        "  └────────────────────────────┘    └────────────────────────────────────┘  ",
        "                                                                             ",
        "  PRODUCTION SINGLE-PROCESS (recommended)                                   ",
        "  ┌──────────────────────────────────────────────────────────────────────┐  ",
        "  │  Uvicorn :8000  (--workers 4)                                        │  ",
        "  │  FastAPI serves:                                                      │  ",
        "  │    /api/v1/*        →  REST API + SSE                                │  ",
        "  │    /assets/*        →  Built React static files (frontend/dist/)     │  ",
        "  │    /*               →  SPA fallback (index.html)                     │  ",
        "  │  PostgreSQL  │  APScheduler  │  Executor slot pool                   │  ",
        "  └──────────────────────────────────────────────────────────────────────┘  ",
        "                                                                             ",
        "  PRODUCTION WITH NGINX REVERSE PROXY                                       ",
        "  ┌──────────┐    ┌───────────────────────────────────────────────────────┐ ",
        "  │ Internet │───▶│  Nginx :443  (TLS termination, Let's Encrypt)         │ ",
        "  └──────────┘    │    /assets/* → cached static files (expires 1 year)  │ ",
        "                  │    /*        → proxy_pass http://127.0.0.1:8000       │ ",
        "                  └──────────────────────┬────────────────────────────────┘ ",
        "                                         │                                   ",
        "                              ┌──────────▼─────────────┐                    ",
        "                              │  Uvicorn :8000         │                    ",
        "                              │  FastAPI + PostgreSQL  │                    ",
        "                              └────────────────────────┘                    ",
        "                                                                             ",
        "  EXECUTABLE (.exe) DISTRIBUTION                                            ",
        "  ┌──────────────────────────────────────────────────────────────────────┐  ",
        "  │  orchestrator.exe  (PyInstaller bundle)                               │  ",
        "  │  Embeds: Python runtime + all packages + compiled React frontend      │  ",
        "  │  Configured by: orchestrator.yaml  (same directory as the exe)        │  ",
        "  │  Zero dependencies on target machine                                  │  ",
        "  └──────────────────────────────────────────────────────────────────────┘  ",
    ]
    items.append(diagram_box("DEPLOYMENT ARCHITECTURE DIAGRAM", deployment_lines, st))
    items.append(P("Figure 3 — Four deployment topologies: dev, production single-process, nginx-proxied, and bundled executable.", st["caption"]))
    items.append(PB())

    # ---- 2.4 End-to-End Flow Diagram -------------------------------------
    items.append(P("<b>2.4  End-to-End Flow Diagram</b>", st["h2"]))
    items.append(P(
        "This sequence diagram traces the complete lifecycle of a job execution — from the "
        "user clicking 'Run' in the browser through to the final persisted execution record "
        "and audit log entry. SSE events keep the UI updated in real time throughout.",
        st["body"]))
    items.append(SP(6))

    e2e_lines = [
        "  Browser           FastAPI          Executor         Runner          Database",
        "     │                 │                │                │               │   ",
        "     │  POST /jobs/    │                │                │               │   ",
        "     │  {id}/run  ────▶│                │                │               │   ",
        "     │                 │── start_exec() ▶│                │               │   ",
        "     │                 │                 │── Acquire slot │               │   ",
        "     │                 │                 │  (or queue     │               │   ",
        "     │                 │                 │   as pending)  │               │   ",
        "     │                 │                 │                │               │   ",
        "     │◀─ 202 Accepted ─│                 │── Resolve vars ▶──────────────▶│   ",
        "     │                 │                 │◀── env dict ───│◀── variables ─│   ",
        "     │                 │                 │                │               │   ",
        "     │                 │                 │── spawn Runner()▶               │   ",
        "     │                 │                 │                │               │   ",
        "     │◀──── SSE: status=running ─────────│◀─ output line ─│               │   ",
        "     │◀──── SSE: execution.log ──────────│◀─ output line ─│               │   ",
        "     │      (live stream)                │◀─ output line ─│               │   ",
        "     │                 │                 │                │               │   ",
        "     │                 │                 │                │── exit code   │   ",
        "     │                 │                 │◀───────────────│               │   ",
        "     │                 │                 │── persist ─────────────────────▶│   ",
        "     │                 │                 │   output/status│               │   ",
        "     │                 │                 │── write audit ─────────────────▶│   ",
        "     │◀──── SSE: status=success/failed ──│                │               │   ",
        "     │      (final)    │                 │                │               │   ",
        "     │                 │                 │── Release slot │               │   ",
        "     │                 │                 │   (next pending│               │   ",
        "     │                 │                 │    job starts) │               │   ",
        "  ───────────────────────────────────────────────────────────────────────── ",
        "  RETRY PATH: if exit_code != 0 and retry_count < max_retries:              ",
        "    wait retry_delay seconds → loop back to 'spawn Runner()'                ",
    ]
    items.append(diagram_box("END-TO-END FLOW DIAGRAM — Job Execution Lifecycle", e2e_lines, st))
    items.append(P("Figure 4 — Sequence diagram: Browser → FastAPI → Executor → Runner → Database, with SSE real-time feedback.", st["caption"]))
    items.append(SP(10))

    # ---- Scheduler trigger flow
    sched_lines = [
        "  APScheduler           Executor          Runner          Database         ",
        "       │                    │                │                │            ",
        "  Cron/interval fires       │                │                │            ",
        "       │── trigger_job() ──▶│                │                │            ",
        "       │                    │── Create exec record (pending) ─▶│            ",
        "       │                    │                │                │            ",
        "       │                    │── Acquire slot │                │            ",
        "       │                    │── start_exec() │                │            ",
        "       │                    │                │  (same as manual run)       ",
        "       │                    │                │                │            ",
        "  WORKFLOW ENGINE FLOW:                                                     ",
        "       │                    WorkflowEngine       Step Jobs                 ",
        "       │── run_workflow() ──▶│                                              ",
        "                            │── Topological sort DAG                       ",
        "                            │── For each step (in order):                  ",
        "                            │     ├── Wait for all deps to complete         ",
        "                            │     └── trigger_job(step.job_id)             ",
        "                            │── All steps done → update WorkflowExecution  ",
    ]
    items.append(diagram_box("TRIGGER FLOWS — Scheduler and Workflow Engine", sched_lines, st))
    items.append(P("Figure 5 — Scheduled trigger flow and workflow DAG execution flow.", st["caption"]))
    items.append(PB())

    # ---- 2.5 FMA Diagram -------------------------------------------------
    items.append(P("<b>2.5  Failure Mode Analysis — Overview Diagram</b>", st["h2"]))
    items.append(P(
        "The diagram below shows the system's major failure points and their recovery paths. "
        "A detailed FMA table covering 10 subsystems and 30+ failure modes is in Section 7.",
        st["body"]))
    items.append(SP(6))

    fma_lines = [
        "  FAILURE ENTRY POINTS AND RECOVERY PATHS                                   ",
        "                                                                             ",
        "  [DATABASE FAILURE]                                                        ",
        "  SQLite locked ──────────────▶ HTTP 500 ──────▶ Reduce to workers=1       ",
        "  PostgreSQL down ─────────────▶ /health → 503 ─▶ Restart DB service       ",
        "  Migration fails ─────────────▶ Startup abort ─▶ Fix SQL, run manually    ",
        "                                                                             ",
        "  [SCHEDULER FAILURE]                                                       ",
        "  Missed trigger ──────────────▶ No execution ──▶ Manual re-run            ",
        "  APScheduler crash ───────────▶ No new fires ──▶ Restart application      ",
        "  Duplicate triggers ──────────▶ Double runs ───▶ Disable on extra workers ",
        "                                                                             ",
        "  [EXECUTION FAILURE]                                                       ",
        "  Slot pool full ──────────────▶ status=pending ▶ Increase MAX_WORKERS     ",
        "  Process crash ───────────────▶ status=failed ─▶ Check logs, fix command  ",
        "  Timeout ─────────────────────▶ Process killed ▶ Increase timeout or fix  ",
        "  Server crash (orphans) ───────▶ Orphan detect ─▶ Auto-recover on restart ",
        "                                                                             ",
        "  [SECURITY / CONFIG FAILURE]                                               ",
        "  Default SECRET_KEY ──────────▶ WARNING logged ▶ Set strong key           ",
        "  Encryption key rotation ──────▶ Decrypt fails ─▶ Re-encrypt before swap  ",
        "  Bad YAML syntax ─────────────▶ Startup crash ─▶ Validate YAML syntax     ",
        "  CORS misconfigured ──────────▶ Browser blocked▶ Add origin to config     ",
        "                                                                             ",
        "  [FRONTEND FAILURE]                                                        ",
        "  Blank page ──────────────────▶ JS error ──────▶ Check browser console    ",
        "  API unreachable ─────────────▶ Network error ─▶ Start backend; check CORS",
        "  SSE dropped ─────────────────▶ Stream paused ─▶ Auto-reconnect (hook)    ",
        "                                                                             ",
        "  DETECTION SIGNALS:                                                        ",
        "  • /health endpoint: { status: ok|degraded, database: ok|unavailable }     ",
        "  • Structured logs (LOG_FORMAT=json) → ship to Datadog/Loki/Splunk         ",
        "  • Audit log: gaps indicate missed scheduled runs                          ",
        "  • Execution table: stale 'running' records indicate orphaned processes    ",
    ]
    items.append(diagram_box("FAILURE MODE ANALYSIS — OVERVIEW DIAGRAM", fma_lines, st))
    items.append(P("Figure 6 — Failure entry points, observable signals, and recovery paths for all major subsystems.", st["caption"]))
    items.append(PB())
    return items


def build_module_reference(st):
    items = []
    items += section_heading("Module Reference", "3", st)

    items.append(P("<b>3.1  Backend Module Map</b>", st["h2"]))
    backend_modules = [
        ["File / Module", "Layer", "Purpose & Key Exports"],
        ["app/main.py", "Entry", "FastAPI factory, lifespan, middleware, SPA serving"],
        ["app/config.py", "Config", "Settings (pydantic-settings); reads orchestrator.yaml → env → .env"],
        ["app/database.py", "DB", "SQLAlchemy engine, SessionLocal, check_database_connection()"],
        ["app/exceptions.py", "Core", "AppError, NotFoundError, ConflictError, ValidationError hierarchy"],
        ["app/api/v1/router.py", "API", "Assembles all sub-routers onto /api/v1"],
        ["app/api/v1/jobs.py", "API", "CRUD, run, clone, bulk-delete — /jobs"],
        ["app/api/v1/schedules.py", "API", "Schedule CRUD, enable/disable — /schedules"],
        ["app/api/v1/workflows.py", "API", "Workflow CRUD, run, step status — /workflows"],
        ["app/api/v1/executions.py", "API", "List, cancel, retry, purge — /executions"],
        ["app/api/v1/variables.py", "API", "Variable CRUD — /variables"],
        ["app/api/v1/credentials.py", "API", "Credential vault CRUD — /credentials"],
        ["app/api/v1/monitoring.py", "API", "CPU/RAM/disk/net metrics — /monitoring"],
        ["app/api/v1/audit_logs.py", "API", "Paginated audit log — /audit-logs"],
        ["app/api/v1/dashboard.py", "API", "Aggregate stats — /dashboard"],
        ["app/api/v1/sse.py", "API", "Server-Sent Events stream — /events"],
        ["app/engine/executor.py", "Engine", "Async slot pool; run/cancel/retry; orphan recovery"],
        ["app/engine/scheduler.py", "Engine", "APScheduler wrapper; add/remove/pause triggers"],
        ["app/engine/workflow_engine.py", "Engine", "DAG topological sort; step fan-out; orphan recovery"],
        ["app/engine/triggers.py", "Engine", "Dispatch: manual / schedule / workflow triggers"],
        ["app/engine/runners/base.py", "Runner", "BaseRunner, ExecutionContext, JobSpec, OutputBuffer"],
        ["app/engine/runners/shell_runner.py", "Runner", "bash/sh subprocess runner"],
        ["app/engine/runners/command_runner.py", "Runner", "cmd.exe / PowerShell runner"],
        ["app/engine/runners/python_runner.py", "Runner", "Python venv runner; auto-installs packages"],
        ["app/models/job.py", "Model", "Job ORM; JobType enum"],
        ["app/models/execution.py", "Model", "Execution ORM; ExecutionStatus, TriggerType enums"],
        ["app/models/schedule.py", "Model", "Schedule ORM; cron_expr / interval_seconds"],
        ["app/models/workflow.py", "Model", "Workflow + WorkflowExecution ORM"],
        ["app/models/variable.py", "Model", "Variable ORM; VariableScope, VariableType"],
        ["app/models/credential.py", "Model", "Credential ORM; CredentialType"],
        ["app/models/audit_log.py", "Model", "AuditLog ORM"],
        ["app/services/job_service.py", "Service", "Job CRUD business logic, bulk operations"],
        ["app/services/execution_service.py", "Service", "Start, cancel, retry, purge executions"],
        ["app/services/schedule_service.py", "Service", "Sync schedules to APScheduler"],
        ["app/services/workflow_service.py", "Service", "Build + validate DAG, run workflows"],
        ["app/services/variable_service.py", "Service", "Variable CRUD; resolve_variables(); template render"],
        ["app/services/credential_service.py", "Service", "Fernet encrypt/decrypt credentials"],
        ["app/services/dashboard_service.py", "Service", "Aggregate stats queries"],
        ["app/services/audit_service.py", "Service", "log() and list_logs() for audit trail"],
        ["app/utils/encryption.py", "Util", "Fernet key derivation, encrypt(), decrypt(), mask()"],
        ["app/utils/logging.py", "Util", "setup_logging(), get_logger(); text or JSON format"],
        ["app/utils/dag.py", "Util", "topological_sort(), detect_cycle()"],
        ["app/utils/datetime_utils.py", "Util", "utcnow(), timezone conversion helpers"],
        ["alembic/versions/0001_initial.py", "Migration", "Base tables: jobs, schedules, executions, variables, workflows"],
        ["alembic/versions/0002_credentials.py", "Migration", "credentials table"],
        ["alembic/versions/0003_enterprise.py", "Migration", "audit_logs table"],
        ["alembic/versions/0004_remove_enterprise_extras.py", "Migration", "Cleanup: dropped api_keys table"],
    ]
    tbl = Table(backend_modules, colWidths=[5.5*cm, 2*cm, 8.5*cm])
    tbl.setStyle(mono_table_style())
    items += [tbl, SP(10)]

    items.append(P("<b>3.2  Frontend Module Map</b>", st["h2"]))
    frontend_modules = [
        ["File / Module", "Category", "Purpose"],
        ["src/App.tsx", "Router", "React Router v6 route definitions"],
        ["src/main.tsx", "Entry", "React DOM render, theme initialization"],
        ["src/index.css", "Style", "Tailwind directives, dark mode overrides, page-in animations"],
        ["src/store/index.ts", "State", "Zustand store: theme, compactSidebar, notifications"],
        ["src/api/client.ts", "API", "Axios instance with /api base URL"],
        ["src/api/jobs.ts", "API", "Jobs CRUD, run, clone, bulk-delete"],
        ["src/api/executions.ts", "API", "Executions list, cancel, retry, purge"],
        ["src/api/schedules.ts", "API", "Schedule CRUD, enable/disable"],
        ["src/api/workflows.ts", "API", "Workflow CRUD, run"],
        ["src/api/variables.ts", "API", "Variable CRUD"],
        ["src/api/credentials.ts", "API", "Credential vault CRUD"],
        ["src/api/monitoring.ts", "API", "System health metrics"],
        ["src/api/audit_logs.ts", "API", "Audit log paginated fetch"],
        ["src/api/dashboard.ts", "API", "Dashboard stats aggregate"],
        ["src/hooks/useSSE.ts", "Hook", "EventSource hook for live execution log streaming"],
        ["src/pages/Dashboard.tsx", "Page", "Stat cards (clickable→filtered), 15s auto-refresh"],
        ["src/pages/Jobs.tsx", "Page", "Job table, create/edit modal, bulk ops, run"],
        ["src/pages/JobDetail.tsx", "Page", "Single job detail + execution history"],
        ["src/pages/Executions.tsx", "Page", "Filterable list; URL ?status= param; SSE updates"],
        ["src/pages/ExecutionDetail.tsx", "Page", "Full log viewer, live streaming"],
        ["src/pages/Schedules.tsx", "Page", "Schedule list, create/edit cron/interval"],
        ["src/pages/Workflows.tsx", "Page", "Workflow table: name, status, job count, deps"],
        ["src/pages/WorkflowDetail.tsx", "Page", "ReactFlow DAG canvas"],
        ["src/pages/Variables.tsx", "Page", "Variable list, masked secrets"],
        ["src/pages/Credentials.tsx", "Page", "Credential vault CRUD"],
        ["src/pages/Monitoring.tsx", "Page", "CPU/RAM/disk/network gauges + health score"],
        ["src/pages/AuditLog.tsx", "Page", "Paginated audit log, filters, expandable JSON"],
        ["src/pages/Settings.tsx", "Page", "Appearance, general, notifications, audit, about"],
        ["src/components/Layout/Layout.tsx", "Layout", "Shell: Sidebar + Header + main outlet"],
        ["src/components/Layout/Sidebar.tsx", "Layout", "Nav links, compact mode (Zustand)"],
        ["src/components/Layout/Header.tsx", "Layout", "Bell/notifications dropdown, theme toggle"],
        ["src/components/WorkflowBuilder.tsx", "Component", "ReactFlow DAG editor with JobNode + edges"],
        ["src/components/JobForm.tsx", "Component", "Job create/edit form"],
        ["src/components/ExecutionLog.tsx", "Component", "Streaming log viewer"],
        ["src/components/StatusBadge.tsx", "Component", "Colored pill for execution status"],
        ["src/components/ui/", "UI", "Design system: Badge, Button, Card, Input, Modal, Select, Spinner, Table"],
    ]
    tbl2 = Table(frontend_modules, colWidths=[5.5*cm, 2.5*cm, 8*cm])
    tbl2.setStyle(mono_table_style())
    items += [tbl2, PB()]
    return items


def build_configuration(st):
    items = []
    items += section_heading("Configuration Reference", "4", st)
    items.append(P(
        "All settings are controlled via <b>orchestrator.yaml</b> at the project root. "
        "Each setting can be overridden with an environment variable (highest priority) "
        "or a <b>backend/.env</b> entry. The table below documents every option.",
        st["body"]))
    items.append(SP(8))

    config_data = [
        ["YAML Path", "Env Var", "Default", "Type", "Description"],

        # server
        ["server.host", "SERVER_HOST", "127.0.0.1", "str", "Bind address. Use 0.0.0.0 to expose on network."],
        ["server.port", "SERVER_PORT", "8000", "int", "HTTP port uvicorn listens on."],
        ["server.reload", "SERVER_RELOAD", "false", "bool", "Hot-reload on file change. Dev only; forces workers=1."],
        ["server.workers", "SERVER_WORKERS", "1", "int", "Uvicorn worker processes. >1 requires PostgreSQL."],

        # database
        ["database.url", "DATABASE_URL", "sqlite:///./orchestrator.db", "str", "SQLAlchemy connection string. sqlite or postgresql."],
        ["database.pool_size", "DB_POOL_SIZE", "5", "int", "Connection pool size. Ignored for SQLite."],
        ["database.max_overflow", "DB_MAX_OVERFLOW", "10", "int", "Extra connections above pool_size."],
        ["database.echo", "DB_ECHO", "false", "bool", "Log every SQL statement to console."],

        # scheduler
        ["scheduler.enabled", "SCHEDULER_ENABLED", "true", "bool", "Set false on replica instances to avoid duplicate triggers."],
        ["scheduler.max_workers", "SCHEDULER_MAX_WORKERS", "4", "int", "Max simultaneous job executions. Tune to CPU cores."],
        ["scheduler.timezone", "SCHEDULER_TIMEZONE", "UTC", "str", "IANA timezone for cron schedules (e.g. America/New_York)."],

        # execution
        ["execution.timeout", "EXECUTION_TIMEOUT", "3600", "int", "Default max seconds per job. Jobs can override."],
        ["execution.max_output_chars", "MAX_OUTPUT_CHARS", "1000000", "int", "Max characters captured per execution (truncation limit)."],
        ["execution.retry_delay", "DEFAULT_RETRY_DELAY", "60", "int", "Seconds between automatic retries."],
        ["execution.retention_days", "EXECUTION_RETENTION_DAYS", "30", "int", "Delete finished executions older than N days. 0 = keep forever."],

        # security
        ["security.secret_key", "SECRET_KEY", "(default)", "str", "REQUIRED in prod. Used to derive encryption key. Generate: secrets.token_hex(32)."],
        ["security.encryption_key", "ENCRYPTION_KEY", "(derived)", "str", "Fernet key for credentials/variables. Derived from secret_key if empty."],
        ["security.cors_origins", "CORS_ORIGINS", "localhost:5173", "str", "Comma-separated allowed browser origins. Restrict in production."],

        # logging
        ["logging.level", "LOG_LEVEL", "INFO", "str", "DEBUG | INFO | WARNING | ERROR | CRITICAL"],
        ["logging.format", "LOG_FORMAT", "text", "str", "text (human) or json (for log aggregators)."],
        ["logging.file", "LOG_FILE", "(stdout)", "str", "Write logs to this file path in addition to stdout."],

        # monitoring
        ["monitoring.metrics_interval", "MONITORING_METRICS_INTERVAL", "5", "int", "Seconds between metric refreshes on the monitoring endpoint."],
        ["monitoring.disk_path", "MONITORING_DISK_PATH", "/", "str", "Filesystem path to monitor for disk usage. Windows: C:\\."],

        # credentials
        ["credentials.max_per_service", "CREDENTIALS_MAX_PER_SERVICE", "50", "int", "Maximum stored credentials per service type."],

        # frontend
        ["frontend.serve", "SERVE_FRONTEND", "true", "bool", "Serve built React app from FastAPI. Set false when using nginx."],
        ["frontend.dist_dir", "FRONTEND_DIST_DIR", "../frontend/dist", "str", "Path to built React app."],

        # runners
        ["runners.workspace_dir", "WORKSPACE_DIR", "./workspace", "str", "Working directory root for file-based jobs."],
        ["runners.venv_base_dir", "VENV_BASE_DIR", "./venvs", "str", "Python virtual environments for Python-type jobs."],
    ]

    tbl = Table(config_data, colWidths=[3.5*cm, 3.5*cm, 2.2*cm, 1.1*cm, 5.7*cm])
    tbl.setStyle(header_table_style())
    items += [tbl, PB()]
    return items


def build_api_reference(st):
    items = []
    items += section_heading("API Reference", "5", st)
    items.append(P(
        "Full interactive documentation is available at <b>http://localhost:8000/docs</b> (Swagger UI) "
        "and <b>http://localhost:8000/redoc</b>. The base URL for all endpoints is "
        "<font face='Courier'>/api/v1</font>.",
        st["body"]))
    items.append(SP(8))

    endpoints = [
        ["Method", "Endpoint", "Description"],
        # Jobs
        ["GET",    "/jobs",                   "List jobs (paginated; search, filter by type/status)"],
        ["POST",   "/jobs",                   "Create a job"],
        ["GET",    "/jobs/{id}",              "Get job with last execution and next run"],
        ["PUT",    "/jobs/{id}",              "Update job fields"],
        ["DELETE", "/jobs/{id}",              "Delete job (and its executions/schedules)"],
        ["POST",   "/jobs/{id}/run",          "Trigger immediate execution"],
        ["POST",   "/jobs/{id}/clone",        "Clone a job with a new name"],
        ["DELETE", "/jobs",                   "Bulk delete jobs by ID list"],
        # Schedules
        ["GET",    "/schedules",              "List schedules (optionally filter by job)"],
        ["POST",   "/schedules",              "Create cron or interval schedule"],
        ["GET",    "/schedules/{id}",         "Get schedule detail"],
        ["PUT",    "/schedules/{id}",         "Update schedule"],
        ["DELETE", "/schedules/{id}",         "Delete schedule"],
        ["POST",   "/schedules/{id}/enable",  "Enable schedule"],
        ["POST",   "/schedules/{id}/disable", "Disable schedule"],
        # Workflows
        ["GET",    "/workflows",              "List workflows"],
        ["POST",   "/workflows",              "Create workflow with DAG definition"],
        ["GET",    "/workflows/{id}",         "Get workflow with step definitions"],
        ["PUT",    "/workflows/{id}",         "Update workflow"],
        ["DELETE", "/workflows/{id}",         "Delete workflow"],
        ["POST",   "/workflows/{id}/run",     "Execute workflow DAG"],
        ["GET",    "/workflows/{id}/executions", "List workflow execution history"],
        # Executions
        ["GET",    "/executions",             "List executions (filter: status, job_id, page)"],
        ["GET",    "/executions/{id}",        "Get execution with full output log"],
        ["POST",   "/executions/{id}/cancel", "Cancel a running execution"],
        ["POST",   "/executions/{id}/retry",  "Retry failed/cancelled execution"],
        ["DELETE", "/executions",             "Bulk delete executions by ID"],
        ["DELETE", "/executions/purge",       "Delete executions older than N days"],
        # Variables
        ["GET",    "/variables",              "List variables (filter by scope, project)"],
        ["POST",   "/variables",              "Create variable (optionally encrypted)"],
        ["GET",    "/variables/{id}",         "Get variable (value masked if encrypted)"],
        ["PUT",    "/variables/{id}",         "Update variable"],
        ["DELETE", "/variables/{id}",         "Delete variable"],
        # Credentials
        ["GET",    "/credentials",            "List credentials (data never returned in list)"],
        ["POST",   "/credentials",            "Create encrypted credential"],
        ["GET",    "/credentials/{id}",       "Get credential (data field encrypted)"],
        ["PUT",    "/credentials/{id}",       "Update credential"],
        ["DELETE", "/credentials/{id}",       "Delete credential"],
        # Monitoring
        ["GET",    "/monitoring/metrics",     "Current CPU, RAM, disk, network stats"],
        ["GET",    "/monitoring/history",     "Metric history for graphs"],
        # Other
        ["GET",    "/audit-logs",             "Paginated audit log (filter by action, resource)"],
        ["GET",    "/dashboard/stats",        "Aggregate: total jobs, running, failed, success rate"],
        ["GET",    "/events",                 "SSE stream — real-time execution status and log events"],
        ["GET",    "/health",                 "Health check: { status, database, scheduler, version }"],
    ]

    # Color-code rows by method
    method_colors = {"GET": EMERALD, "POST": INDIGO, "PUT": AMBER, "DELETE": ROSE}
    tbl = Table(endpoints, colWidths=[1.5*cm, 5.5*cm, 9*cm])
    tbl_style = header_table_style()
    for i, row in enumerate(endpoints[1:], 1):
        c = method_colors.get(row[0], SUBTEXT)
        tbl_style.add("TEXTCOLOR", (0, i), (0, i), c)
        tbl_style.add("FONTNAME", (0, i), (0, i), "Courier-Bold")
        tbl_style.add("FONTSIZE", (0, i), (0, i), 7.5)
        tbl_style.add("FONTNAME", (1, i), (1, i), "Courier")
        tbl_style.add("FONTSIZE", (1, i), (1, i), 7.5)
    tbl.setStyle(tbl_style)
    items += [tbl, PB()]
    return items


def build_fma(st):
    items = []
    items += section_heading("Failure Mode Analysis", "6", st)
    items.append(P(
        "This section provides a systematic analysis of failure modes across all major platform "
        "subsystems. Impact levels: "
        "<b><font color='#f43f5e'>Critical</font></b> (data loss) · "
        "<b><font color='#f59e0b'>High</font></b> (feature unavailable) · "
        "<b><font color='#4f46e5'>Medium</font></b> (degraded) · "
        "<b><font color='#10b981'>Low</font></b> (cosmetic).",
        st["body"]))
    items.append(SP(8))

    subsystems = [
        ("Database", SURFACE, [
            ["Mode", "Cause", "Impact", "Detection", "Recovery"],
            ["SQLite locked", "Multi-process writes", "High", "HTTP 500; 'database is locked'", "Use workers=1 with SQLite"],
            ["SQLite WAL corrupt", "Power loss during write", "Critical", "Startup OperationalError", "Restore backup; PRAGMA integrity_check"],
            ["PostgreSQL down", "DB server crash/network", "Critical", "/health → 503", "Restart PostgreSQL; fix network"],
            ["Pool exhausted", "Too many concurrent requests", "High", "Slow responses; timeout in logs", "Increase DB_POOL_SIZE; add replicas"],
            ["Migration failure", "Schema conflict", "High", "Startup abort; alembic error", "alembic history; fix conflict; run manually"],
        ]),
        ("Scheduler", SURFACE, [
            ["Mode", "Cause", "Impact", "Detection", "Recovery"],
            ["Missed trigger", "Server down during schedule", "Medium", "No execution at expected time", "Trigger manually; set misfire_grace_time"],
            ["APScheduler crash", "Unhandled exception", "High", "No new schedules fire", "Restart app; scheduler restores from DB"],
            ["Duplicate triggers", "Multiple instances, all with SCHEDULER_ENABLED=true", "High", "Duplicate execution records", "Set SCHEDULER_ENABLED=false on replicas"],
            ["Schedule silent miss", "Cron expr error; job inactive", "Medium", "No execution; last_run mismatch", "Validate cron; check is_active flag"],
        ]),
        ("Execution Engine", SURFACE, [
            ["Mode", "Cause", "Impact", "Detection", "Recovery"],
            ["Stuck in pending", "SCHEDULER_MAX_WORKERS exhausted", "Medium", "status=pending long-running", "Increase MAX_WORKERS; cancel stuck jobs"],
            ["Process crash", "Bad command; missing dependency", "Low", "status=failed; output captured", "Fix command; use max_retries"],
            ["Timeout", "Job exceeds EXECUTION_TIMEOUT", "Low", "status=failed; 'timed out' in log", "Increase job timeout; fix slow logic"],
            ["Orphaned executions", "Server killed while running", "Medium", "Stale running records after restart", "recover_orphans() auto-marks failed on startup"],
            ["Output truncated", "Job exceeds MAX_OUTPUT_CHARS", "Low", "Truncation notice in log viewer", "Increase MAX_OUTPUT_CHARS; redirect to file"],
        ]),
        ("Workflow Engine", SURFACE, [
            ["Mode", "Cause", "Impact", "Detection", "Recovery"],
            ["Cycle in DAG", "User created dependency loop", "High", "API 400 'cycle detected'", "Remove cyclic edge in workflow editor"],
            ["Partial step failure", "One node fails; downstream skipped", "Medium", "WorkflowExecution status=failed", "Fix failing job; re-run workflow"],
            ["Orphaned workflow run", "Server killed mid-workflow", "Medium", "Stale running WorkflowExecution", "recover_orphans() on startup"],
            ["Missing job in workflow", "Job deleted after workflow created", "High", "API 404/422 on run", "Remove deleted job from workflow; re-save"],
        ]),
        ("Variables & Credentials", ROSE, [
            ["Mode", "Cause", "Impact", "Detection", "Recovery"],
            ["Missing variable", "Template {{ VAR }} has no DB match", "Medium", "Literal {{ }} in job command", "Create variable; check name and scope"],
            ["Decryption failure", "Encryption key changed after store", "High", "EncryptionError in logs; 500", "Restore old key; re-create variable"],
            ["Key rotation failure", "ENCRYPTION_KEY changed without re-encrypting", "High", "All secrets unreadable", "Keep old key active; re-encrypt; then rotate"],
        ]),
        ("Frontend", INDIGO, [
            ["Mode", "Cause", "Impact", "Detection", "Recovery"],
            ["Blank page", "JS TypeError on null data", "High", "Browser console error", "Guard nullable values with ?. and ?? 0"],
            ["API unreachable", "Backend not running; wrong CORS", "High", "Network tab shows ECONNREFUSED", "Start backend; fix CORS_ORIGINS"],
            ["Stale UI", "SSE dropped; Zustand state not cleared", "Low", "Old badge counts", "Refresh page; SSE auto-reconnects"],
        ]),
        ("Configuration", AMBER, [
            ["Mode", "Cause", "Impact", "Detection", "Recovery"],
            ["Invalid YAML", "Syntax error in orchestrator.yaml", "High", "Startup crash; yaml.YAMLError", "Validate: python -c \"import yaml; yaml.safe_load(open('orchestrator.yaml'))\""],
            ["Default SECRET_KEY", "Not changed for production", "Medium", "WARNING in startup logs", "Generate: secrets.token_hex(32)"],
            ["Wrong DATABASE_URL", "Typo or bad credentials", "Critical", "SQLAlchemy error at startup", "Correct URL; test with psql/sqlite3"],
            ["CORS misconfigured", "Frontend origin not in list", "High", "Browser DevTools CORS errors", "Add origin to security.cors_origins"],
        ]),
    ]

    impact_colors = {
        "Critical": ROSE, "High": AMBER, "Medium": INDIGO, "Low": EMERALD
    }

    for (subsystem, color, rows) in subsystems:
        items.append(KeepTogether([
            P(f"<b>6.{subsystems.index((subsystem, color, rows))+1}  {subsystem}</b>", st["h2"]),
        ]))
        tbl = Table(rows, colWidths=[3.5*cm, 3.5*cm, 1.5*cm, 4*cm, 3.5*cm])
        ts = header_table_style(color)
        # Color-code impact column
        for i, row in enumerate(rows[1:], 1):
            ic = impact_colors.get(row[2], SLATE)
            ts.add("TEXTCOLOR", (2, i), (2, i), ic)
            ts.add("FONTNAME", (2, i), (2, i), "Helvetica-Bold")
        tbl.setStyle(ts)
        items += [tbl, SP(10)]

    items.append(PB())
    return items


def build_installation(st):
    items = []
    items += section_heading("Installation & Deployment", "7", st)

    items.append(P("<b>7.1  Development Setup</b>", st["h2"]))
    items.append(P("One-command startup (installs all dependencies automatically):", st["body"]))
    items.append(SP(4))

    setup_data = [
        ["Platform", "Command", "What It Does"],
        ["Windows", "start.bat", "Installs deps, runs migrations, opens backend (:8000) + frontend dev server (:5173)"],
        ["Linux/Mac", "./start.sh", "Same as above, bash version"],
        ["Production (Windows)", "start-production.bat", "Builds React, runs single uvicorn serving everything on :8000"],
        ["Production (Linux)", "./start-production.sh", "Same as above, bash version"],
    ]
    tbl = Table(setup_data, colWidths=[2.5*cm, 4*cm, 9.5*cm])
    tbl.setStyle(header_table_style())
    items += [tbl, SP(10)]

    items.append(P("<b>7.2  Manual Setup</b>", st["h2"]))
    manual_steps = [
        ["Step", "Command", "Notes"],
        ["1. Backend venv", "python -m venv .venv && .venv/Scripts/activate", "Windows — use bin/activate on Linux/Mac"],
        ["2. Install deps", "pip install -r backend/requirements.txt", "From project root or backend/ dir"],
        ["3. Configure", "Edit orchestrator.yaml", "Set secret_key; configure DB URL"],
        ["4. Migrate DB", "alembic upgrade head", "Run from backend/ dir with venv active"],
        ["5. Start API", "uvicorn app.main:app --host 127.0.0.1 --port 8000", "Add --reload for dev"],
        ["6. Install npm", "npm install (in frontend/)", "One-time; creates node_modules/"],
        ["7. Start UI", "npm run dev (in frontend/)", "Dev server on port 5173"],
        ["8. Access", "http://localhost:5173", "Development (Vite proxy to :8000)"],
    ]
    tbl2 = Table(manual_steps, colWidths=[2.5*cm, 6*cm, 7.5*cm])
    tbl2.setStyle(header_table_style())
    items += [tbl2, SP(10)]

    items.append(P("<b>7.3  Switching to PostgreSQL</b>", st["h2"]))
    pg_steps = [
        ["Step", "Action"],
        ["1", "CREATE DATABASE orchestrator; CREATE USER orchestrator WITH PASSWORD '...';"],
        ["2", "Edit orchestrator.yaml: database.url: postgresql://user:pass@host:5432/orchestrator"],
        ["3", "alembic upgrade head (auto-runs on startup too)"],
        ["4", "Restart application — PostgreSQL active"],
    ]
    tbl3 = Table(pg_steps, colWidths=[1*cm, 15*cm])
    tbl3.setStyle(header_table_style())
    items += [tbl3, SP(10)]

    items.append(P("<b>7.4  Linux Systemd Service</b>", st["h2"]))
    items.append(Paragraph("""\
[Unit]
Description=Orchestrator Platform
After=network.target postgresql.service

[Service]
Type=simple
User=orchestrator
WorkingDirectory=/opt/orchestrator/backend
Environment=PATH=/opt/orchestrator/backend/.venv/bin:/usr/bin:/bin
ExecStart=/opt/orchestrator/backend/.venv/bin/uvicorn app.main:app \\
    --host 0.0.0.0 --port 8000 --workers 4
Restart=always

[Install]
WantedBy=multi-user.target""", st["code_block"]))
    items.append(P("sudo systemctl enable --now orchestrator", st["code"]))
    items.append(SP(10))

    items.append(P("<b>7.5  Windows Service (NSSM)</b>", st["h2"]))
    items.append(Paragraph("""\
nssm install Orchestrator "C:\\Apps\\orchestrator\\backend\\.venv\\Scripts\\uvicorn.exe"
nssm set Orchestrator AppParameters "app.main:app --host 0.0.0.0 --port 8000 --workers 4"
nssm set Orchestrator AppDirectory "C:\\Apps\\orchestrator\\backend"
nssm set Orchestrator Start SERVICE_AUTO_START
nssm start Orchestrator""", st["code_block"]))

    items.append(SP(10))
    items.append(P("<b>7.6  Building the .exe Executable</b>", st["h2"]))
    items.append(P(
        "The <b>executable/</b> folder contains a complete PyInstaller build system. "
        "The resulting bundle requires no Python or Node.js on the target machine.",
        st["body"]))
    exe_steps = [
        ["Step", "Command / Action"],
        ["1. Build", "cd executable && build.bat   (Windows) or ./build.sh (Linux/Mac)"],
        ["2. Output", "executable/dist/orchestrator/orchestrator.exe"],
        ["3. Distribute", "Copy the entire orchestrator/ folder to target machine"],
        ["4. Configure", "Edit orchestrator.yaml next to the exe"],
        ["5. Run", "Double-click orchestrator.exe  or  ./orchestrator --host 0.0.0.0"],
        ["Service (Win)", "nssm install Orchestrator C:\\path\\orchestrator.exe"],
        ["Service (Lin)", "Create systemd unit with ExecStart=/opt/orchestrator/orchestrator"],
    ]
    tbl4 = Table(exe_steps, colWidths=[2.5*cm, 13.5*cm])
    tbl4.setStyle(header_table_style())
    items += [tbl4, PB()]
    return items


def build_production_checklist(st):
    items = []
    items += section_heading("Production Hardening Checklist", "8", st)

    checks = [
        ["Category", "Item", "Status"],
        ["Security", "SECRET_KEY set to strong random value (not 'change-me')", "[ ]"],
        ["Security", "ENCRYPTION_KEY set for credential/variable encryption", "[ ]"],
        ["Security", "CORS_ORIGINS restricted to known frontend domain(s)", "[ ]"],
        ["Security", "Database password is strong and unique", "[ ]"],
        ["Security", "Application runs as non-root OS user", "[ ]"],
        ["Security", "Firewall blocks port 8000 from public internet (nginx handles it)", "[ ]"],
        ["Security", "TLS/HTTPS enabled via nginx + Let's Encrypt", "[ ]"],
        ["Database", "PostgreSQL instead of SQLite (for multi-user/multi-worker)", "[ ]"],
        ["Database", "DB backups: pg_dump cron job or WAL archiving enabled", "[ ]"],
        ["Database", "EXECUTION_RETENTION_DAYS set to control DB growth", "[ ]"],
        ["Reliability", "Systemd / NSSM configured for auto-restart on crash", "[ ]"],
        ["Reliability", "Disk monitoring alert at 80% capacity", "[ ]"],
        ["Reliability", "LOG_FILE set and rotated (logrotate or Windows Task Scheduler)", "[ ]"],
        ["Performance", "SCHEDULER_MAX_WORKERS tuned to CPU core count", "[ ]"],
        ["Performance", "DB_POOL_SIZE sized for expected concurrent requests", "[ ]"],
        ["Performance", "Frontend built with npm run build (not Vite dev server)", "[ ]"],
        ["Performance", "Nginx caches /assets/* with Cache-Control: immutable", "[ ]"],
        ["Multi-worker", "SCHEDULER_ENABLED=false on all but one worker/instance", "[ ]"],
        ["Multi-worker", "workers: 1 set when using SQLite (no multi-writer support)", "[ ]"],
    ]

    tbl = Table(checks, colWidths=[2.5*cm, 12*cm, 1.5*cm])
    ts = header_table_style()
    ts.add("ALIGN", (2, 0), (2, -1), "CENTER")
    tbl.setStyle(ts)
    items += [tbl, SP(16)]

    items.append(P("<b>Quick Health Verification Commands</b>", st["h2"]))
    items.append(Paragraph("""\
# Backend health
curl http://localhost:8000/health
# → {"status":"ok","database":"ok","scheduler":"running","version":"1.0.0"}

# DB migration status
alembic current
alembic history --verbose

# YAML syntax validation
python -c "import yaml; yaml.safe_load(open('orchestrator.yaml')); print('OK')"

# PostgreSQL connectivity
psql postgresql://user:pass@host:5432/orchestrator -c "SELECT 1;"

# Check systemd service
journalctl -u orchestrator -f""", st["code_block"]))
    items.append(PB())
    return items


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    st = build_styles()
    doc = TSDDoc(str(OUT_FILE), st)

    story = []
    story += build_cover(st)
    story += build_toc(doc, st)
    story += build_overview(st)
    story += build_architecture(st)
    story += build_module_reference(st)
    story += build_configuration(st)
    story += build_api_reference(st)
    story += build_fma(st)
    story += build_installation(st)
    story += build_production_checklist(st)

    # Back cover
    story.append(P("— End of Document —", ParagraphStyle(
        "end", fontName="Helvetica-Oblique", fontSize=10,
        textColor=SLATE, alignment=TA_CENTER, spaceBefore=40)))

    doc.multiBuild(story)
    print(f"[OK] TSD generated: {OUT_FILE}")
    print(f"     Size: {OUT_FILE.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
