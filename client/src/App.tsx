import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Award, BadgeCheck, BarChart3, BookOpen, Building2, Cake, CalendarDays, Coffee, Coins, FileSpreadsheet, FileText, Flame, Flower2, Gift, GraduationCap, Heart, Home,
ClipboardCheck, Flag, Info, Lock, LogOut, Menu, MessageCircle, MessagesSquare, MoreHorizontal, Pencil, PlayCircle, Plus,
Quote, RotateCcw, Search, Send, Share2, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, Star, ThumbsUp, Ticket, Trash2,
Trophy, UserRound, Users, Video, X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import logoKei from "./assets/logo-kei.png";
import { AdminDashboardPage } from "./AdminDashboard";
import { TestimonialAvatar } from "./TestimonialAvatar";
import { partnerLogoSrc } from "./PartnerLogos";
import { fileToBase64 } from "@hatch/space-sdk/client";
import coverFundamental from "./assets/course-fundamental.jpg";
import coverWork from "./assets/course-work.jpg";
import coverHrd from "./assets/course-hrd.webp";
import coverPowerBi from "./assets/course-powerbi.png";
import coverSql from "./assets/course-sql.jpg";
import coverBundle from "./assets/course-bundle.jpg";
import coverLevel3 from "./assets/course-level3-control.jpg";
import coverLevel4 from "./assets/course-level4-dashboard.webp";
import coverLevel5 from "./assets/course-level5-automation.webp";
import coverSpreadsheet from "./assets/course-spreadsheet.jpg";
import coverWord from "./assets/course-word.jpg";
import coverMerchKaos from "./assets/merch-kaos.webp";
import coverMerchHoodie from "./assets/merch-hoodie.webp";
import coverMerchTumbler from "./assets/merch-tumbler.webp";
import coverMerchMug from "./assets/merch-mug.jpg";
import coverMerchSticker from "./assets/merch-sticker.jpg";
import coverMerchNotebook from "./assets/merch-notebook.webp";

const FIELDS = actionFields<typeof Actions>();

type Page =
  | "home" | "learning" | "community" | "chat" | "live" | "profile" | "voucher" | "store"
  | "cert" | "feedback" | "mentor" | "corporate" | "strategy" | "admin";

type Me = ApiResponse<typeof api, "me">;
type User = NonNullable<Me["user"]>;
type Course = ApiResponse<typeof api, "getCatalog">["courses"][number];
type FeaturedTestimonial = ApiResponse<typeof api, "homeShowcase">["testimonials"][number];

const LOCKED: Page[] = ["community", "chat", "profile", "voucher", "cert"];

const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");
// Cashback pembelian 10% jadi koin (sama dengan perhitungan server):
// bayar rupiah -> 10% harga / Rp100 per koin; bayar koin -> 10% harga koin.
const cashbackFromRupiah = (amount: number) => Math.floor(amount / 1000);
const cashbackFromCoins = (coins: number) => Math.floor(coins / 10);
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });
const initials = (name: string) =>
  name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "K";
const roleLabel = (role: string) =>
  role === "admin" ? "Admin KEI" : role === "mentor" ? "Mentor" : "Member";

// Rekap akun login: daftar akun yang pernah login di perangkat ini, disimpan
// lokal di browser (localStorage) — bukan di server. Kata sandi tidak pernah
// disimpan: untuk peserta/mentor, bila pilihan "ingat login" akun itu aktif,
// yang tersimpan hanya token sesi login akun tersebut (bisa dihapus/dicabut
// kapan saja), sehingga klik akun di rekap bisa langsung masuk tanpa mengetik
// kata sandi. Akun ADMIN tidak pernah disimpan loginnya: klik akun admin di
// rekap hanya mengisi email, kata sandi selalu diketik manual.
type LoginRecapAccount = {
  email: string;
  name: string;
  role: string;
  lastLoginAt: number;
  rememberLogin?: boolean;
  savedToken?: string;
};
const LOGIN_RECAP_KEY = "kei-login-recap";
const loginRecapRoleLabel = (role: string) =>
  role === "admin" ? "Admin" : role === "mentor" ? "Mentor" : "Peserta";

function loadLoginRecap(): LoginRecapAccount[] {
  try {
    const raw = localStorage.getItem(LOGIN_RECAP_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const accounts = parsed
      .filter(
        (a): a is LoginRecapAccount & { password?: unknown; rememberPassword?: unknown } =>
          typeof a === "object" && a !== null &&
          typeof (a as LoginRecapAccount).email === "string" &&
          typeof (a as LoginRecapAccount).name === "string" &&
          typeof (a as LoginRecapAccount).role === "string" &&
          typeof (a as LoginRecapAccount).lastLoginAt === "number",
      )
      // Buang field kata sandi lama bila ada: kata sandi tidak disimpan.
      .map((a) => ({
        email: a.email,
        name: a.name,
        role: a.role,
        lastLoginAt: a.lastLoginAt,
        rememberLogin:
          a.role === "admin"
            ? false
            : typeof a.rememberLogin === "boolean"
              ? a.rememberLogin
              : typeof a.rememberPassword === "boolean"
                ? a.rememberPassword
                : undefined,
        savedToken:
          a.role !== "admin" && typeof a.savedToken === "string" ? a.savedToken : undefined,
      }))
      .sort((a, b) => b.lastLoginAt - a.lastLoginAt);
    if (
      parsed.some(
        (a) =>
          typeof a === "object" && a !== null &&
          ("password" in a ||
            ((a as LoginRecapAccount).role === "admin" &&
              typeof (a as LoginRecapAccount).savedToken === "string")),
      )
    ) {
      saveLoginRecap(accounts);
    }
    return accounts;
  } catch {
    return [];
  }
}

function saveLoginRecap(accounts: LoginRecapAccount[]) {
  try {
    localStorage.setItem(LOGIN_RECAP_KEY, JSON.stringify(accounts.slice(0, 8)));
  } catch {
    // Penyimpanan tidak tersedia: rekap hanya tidak tersimpan di perangkat ini.
  }
}

function recordLoginRecap(
  user: { email: string; name: string; role: string },
  opts: { token: string; rememberLogin: boolean },
) {
  const rest = loadLoginRecap().filter(
    (a) => a.email.toLowerCase() !== user.email.toLowerCase(),
  );
  // Admin tidak pernah disimpan loginnya, apa pun pilihan di form.
  const canRemember = opts.rememberLogin && user.role !== "admin";
  saveLoginRecap([
    {
      email: user.email,
      name: user.name,
      role: user.role,
      lastLoginAt: Date.now(),
      rememberLogin: canRemember,
      ...(canRemember && opts.token ? { savedToken: opts.token } : {}),
    },
    ...rest,
  ]);
}

const fmtLastLogin = (ts: number) =>
  new Date(ts).toLocaleString("id-ID", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });

// Centang verifikasi biru dari admin, tampil di samping nama anggota terverifikasi.
function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <BadgeCheck
      size={size}
      color="#ffffff"
      fill="#1d9bf0"
      strokeWidth={2.2}
      style={{ verticalAlign: -3, flex: "none" }}
      aria-label="Akun terverifikasi"
      role="img"
    />
  );
}

const COURSE_COVERS: Record<string, { src: string; alt: string }> = {
  "level-1-fundamentals": {
    src: coverFundamental,
    alt: "Seseorang belajar spreadsheet di laptop",
  },
  "level-2-analysis": {
    src: coverWork,
    alt: "Profesional bekerja dengan laporan spreadsheet di laptop",
  },
  "level-3-control": {
    src: coverLevel3,
    alt: "Seseorang mengisi template spreadsheet yang rapi di laptop",
  },
  "level-4-dashboard": {
    src: coverLevel4,
    alt: "Dashboard laporan eksekutif di layar laptop saat rapat",
  },
  "level-5-automation": {
    src: coverLevel5,
    alt: "Seseorang menulis kode otomasi di laptop",
  },
  "paket-level-1-4": {
    src: coverBundle,
    alt: "Para wisudawan melempar topi wisuda ke udara",
  },
  "excel-for-hrd": {
    src: coverHrd,
    alt: "Tim HR berdiskusi dengan kandidat di ruang kantor",
  },
  "power-bi": {
    src: coverPowerBi,
    alt: "Dashboard analitik dengan grafik di layar laptop",
  },
  "sql-for-professional": {
    src: coverSql,
    alt: "Kode query database SQL di layar laptop",
  },
  "spreadsheet-google-sheets": {
    src: coverSpreadsheet,
    alt: "Seseorang bekerja dengan Google Sheets dan grafik lingkaran di laptop",
  },
  "word-microsoft-word": {
    src: coverWord,
    alt: "Seseorang menulis dokumen Microsoft Word di laptop",
  },
};

const LEVEL_COVERS: Record<string, { src: string; alt: string }> = {
  "LEVEL 1 · FUNDAMENTALS": { src: coverFundamental, alt: "Belajar spreadsheet" },
  "LEVEL 2 · ANALYSIS": { src: coverWork, alt: "Bekerja dengan spreadsheet" },
  "LEVEL 3 · CONTROL": { src: coverLevel3, alt: "Mengisi template spreadsheet" },
  "LEVEL 4 · DASHBOARD": { src: coverLevel4, alt: "Dashboard laporan eksekutif" },
  "LEVEL 5 · AUTOMATION": { src: coverLevel5, alt: "Kode otomasi di laptop" },
  TEMATIK: { src: coverHrd, alt: "Tim profesional di kantor" },
  "PAKET KURSUS INTI": { src: coverBundle, alt: "Wisuda dan karier" },
  "SPREADSHEET · GOOGLE SHEETS": {
    src: coverSpreadsheet,
    alt: "Bekerja dengan Google Sheets di laptop",
  },
  "WORD · MICROSOFT WORD": {
    src: coverWord,
    alt: "Menulis dokumen Microsoft Word di laptop",
  },
};

function courseCover(course: { slug: string; level: string; title: string }) {
  return (
    COURSE_COVERS[course.slug] ??
    LEVEL_COVERS[course.level] ?? { src: coverFundamental, alt: `Cover kursus ${course.title}` }
  );
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : "Terjadi kesalahan. Coba lagi.";
}

export function App() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState<Page>("home");
  const [drawer, setDrawer] = useState(false);
  const [savedToken, setSavedToken] = useState<string>(() => {
    try {
      // Sisa mode Guest dari ganti profil cepat yang sudah dihapus: sesi
      // yang dulu disembunyikan tidak dihidupkan lagi, login manual saja.
      if (localStorage.getItem("kei-guest-mode") === "1") return "";
    } catch {
      // Penyimpanan tidak tersedia: lanjut tanpa sesi tersimpan.
    }
    return localStorage.getItem("kei-token") ?? "";
  });
  const token = savedToken;
  // Bersihkan penanda ganti profil cepat lama dari perangkat ini.
  useEffect(() => {
    try {
      if (localStorage.getItem("kei-guest-mode") === "1") {
        localStorage.removeItem("kei-token");
      }
      localStorage.removeItem("kei-guest-mode");
      localStorage.removeItem("kei-admin-token");
      localStorage.removeItem("kei-peserta-token");
    } catch {
      // Penyimpanan tidak tersedia: tidak ada yang perlu dibersihkan.
    }
  }, []);
  const [authOpen, setAuthOpen] = useState(false);
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  // Pengunjung yang menekan "Bagikan Testimonimu" atau kartu Placement Test
  // di Beranda diarahkan login dulu, lalu dikembalikan ke titik awalnya
  // setelah berhasil masuk.
  const [authIntent, setAuthIntent] = useState<"testimonial" | "placement" | null>(null);
  const [testimonialFocusSignal, setTestimonialFocusSignal] = useState(0);
  const [placementFocusSignal, setPlacementFocusSignal] = useState(0);
  const [placementStartSignal, setPlacementStartSignal] = useState(0);
  // Pop-up Placement Test saat pertama kali membuka website: hanya sekali
  // per pengunjung. Penanda disimpan saat pop-up ditutup atau tes dimulai.
  const [placementPopupOpen, setPlacementPopupOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem("kei-placement-popup-seen") !== "1";
    } catch {
      return true;
    }
  });
  const placementPopupStartRef = useRef<HTMLButtonElement | null>(null);
  // Course rekomendasi Placement Test yang dibuka dari Beranda di Learning.
  const [learningCourseId, setLearningCourseId] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const [chatTargetId, setChatTargetId] = useState<number | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<"sales" | "birthday">("sales");
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3400);
  };

  const meQuery = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ token }),
  });
  const me = meQuery.data;
  const user: User | null = me?.user ?? null;

  useEffect(() => {
    if (token && meQuery.data && !meQuery.data.user) {
      localStorage.removeItem("kei-token");
      setSavedToken("");
    }
  }, [token, meQuery.data]);

  const go = (p: Page) => {
    setPage(p);
    setDrawer(false);
    window.scrollTo(0, 0);
  };

  const goChat = (userId: number) => {
    setChatTargetId(userId);
    go("chat");
  };

  const goAdminBirthdays = () => {
    setAdminInitialTab("birthday");
    go("admin");
  };

  const openAuth = (tab: "login" | "register", intent: "testimonial" | "placement" | null = null) => {
    setAuthTab(tab);
    setAuthIntent(intent);
    setAuthOpen(true);
    setDrawer(false);
  };

  const goLearningCourse = (courseId: number) => {
    setLearningCourseId(courseId);
    go("learning");
  };

  const markPlacementPopupSeen = () => {
    try {
      localStorage.setItem("kei-placement-popup-seen", "1");
    } catch {
      // Penyimpanan tidak tersedia: pop-up tetap ditutup untuk kunjungan ini.
    }
  };

  const closePlacementPopup = () => {
    markPlacementPopupSeen();
    setPlacementPopupOpen(false);
  };

  const startPlacementFromPopup = () => {
    markPlacementPopupSeen();
    setPlacementPopupOpen(false);
    setPage("home");
    setDrawer(false);
    if (!user) {
      // Alur yang sama: login dulu, lalu kembali ke kartu Placement Test
      // di Beranda untuk membuka kunci lewat WhatsApp dan mengerjakan tes.
      openAuth("login", "placement");
    } else {
      setPlacementFocusSignal((s) => s + 1);
      setPlacementStartSignal((s) => s + 1);
    }
  };

  // Pop-up pertama: fokus ke tombol utama, Esc menutup, latar tidak bergulir.
  useEffect(() => {
    if (!placementPopupOpen) return;
    placementPopupStartRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePlacementPopup();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placementPopupOpen]);

  const onAuthed = (newToken: string, name: string) => {
    localStorage.setItem("kei-token", newToken);
    setSavedToken(newToken);
    setAuthOpen(false);
    void queryClient.invalidateQueries();
    showToast(`Selamat datang, ${name}! Kamu sudah masuk.`);
    if (authIntent === "testimonial") {
      setAuthIntent(null);
      setPage("home");
      setDrawer(false);
      setTestimonialFocusSignal((s) => s + 1);
    } else if (authIntent === "placement") {
      setAuthIntent(null);
      setPage("home");
      setDrawer(false);
      setPlacementFocusSignal((s) => s + 1);
      setPlacementStartSignal((s) => s + 1);
    }
  };

  const logout = useMutation({
    mutationFn: async () => {
      // Sesi yang tersimpan di rekap login perangkat ini tidak dicabut saat
      // keluar, supaya klik akun di rekap tetap bisa langsung masuk lagi.
      // Menghapus login tersimpan dari rekap yang mencabut sesi itu.
      const savedInRecap = loadLoginRecap().some((a) => a.savedToken && a.savedToken === token);
      if (!savedInRecap) await api.logout({ token });
    },
    onSettled: () => {
      localStorage.removeItem("kei-token");
      setSavedToken("");
      setPage("home");
      setDrawer(false);
      void queryClient.invalidateQueries();
      showToast("Kamu sudah keluar. Sampai jumpa lagi!");
    },
  });

  const navItem = (p: Page, label: string, icon: ReactNode, badge?: number) => (
    <button
      key={p}
      type="button"
      className={page === p ? "active" : ""}
      onClick={() => {
        if (p === "admin") setAdminInitialTab("sales");
        go(p);
      }}
      aria-label={label}
    >
      {icon}
      {label}
      {badge !== undefined && badge > 0 ? (
        <span className="badge">{badge}</span>
      ) : LOCKED.includes(p) && !user ? (
        <Lock size={14} className="lock-ic" aria-hidden />
      ) : null}
    </button>
  );

  return (
    <div className="app">
      <div
        className={`drawer-overlay${drawer ? " show" : ""}`}
        onClick={() => setDrawer(false)}
        aria-hidden={!drawer}
      />
      <aside className={`sidebar${drawer ? " open" : ""}`} aria-label="Menu utama">
        <div className="brand">
          <img src={logoKei} alt="Logo KEI Komunitas Excel Indonesia" />
          <div>
            <div className="brand-name">KEI<span>.</span></div>
            <small>Learning Ecosystem</small>
          </div>
        </div>
        <nav className="nav">
          <div className="navlabel">Utama</div>
          {navItem("home", "Beranda", <Home size={18} />)}
          {navItem("learning", "Learning", <BookOpen size={18} />)}
          {navItem("community", "Community", <Users size={18} />)}
          {navItem("chat", "Pesan", <MessagesSquare size={18} />, me?.unreadMessages ?? 0)}
          {navItem("live", "Live Class", <Video size={18} />)}
          {navItem("profile", "Profil Saya", <UserRound size={18} />)}
          <div className="navlabel">Pertumbuhan</div>
          {navItem("voucher", "Voucher & Referral", <Ticket size={18} />)}
          {navItem("store", "Store", <ShoppingBag size={18} />)}
          {navItem("cert", "Certification", <Trophy size={18} />)}
          <div className="navlabel">Dukungan</div>
          {navItem("feedback", "Feedback KEI", <Heart size={18} />)}
          {navItem("mentor", "Mentor Pool", <GraduationCap size={18} />)}
          {navItem("corporate", "Corporate", <Building2 size={18} />)}
          {user?.role === "admin" && (
            <>
              <div className="navlabel">Khusus Admin</div>
              {navItem("admin", "Dashboard Admin", <BarChart3 size={18} />)}
              {navItem("strategy", "KEI Strategy", <ShieldCheck size={18} />)}
            </>
          )}
        </nav>
        <div className="side-user">
          {user ? (
            <>
              <div className="who">
                <b>{user.name}{user.verified ? <> <VerifiedBadge /></> : null}</b>
                {user.role === "admin" ? (
                  <span className="pill" style={{ background: "var(--lime)", color: "var(--deep)" }}>
                    Admin
                  </span>
                ) : (
                  roleLabel(user.role)
                )}{" "}
                • {user.points.toLocaleString("id-ID")} points
              </div>
              <nav className="nav">
                <button type="button" onClick={() => logout.mutate()} aria-label="Keluar (logout)">
                  <LogOut size={18} /> Keluar
                </button>
              </nav>
            </>
          ) : (
            <div style={{ display: "grid", gap: 8, padding: "0 4px" }}>
              <button type="button" className="btn lime" onClick={() => openAuth("login")}>
                Masuk
              </button>
              <button
                type="button"
                className="btn outline"
                style={{ background: "transparent", color: "#fff", borderColor: "#2a4a38" }}
                onClick={() => openAuth("register")}
              >
                Daftar Akun
              </button>
            </div>
          )}
        </div>
      </aside>

      <section className="content">
        <header className="topbar">
          <button
            type="button"
            className="hamburger"
            aria-label={drawer ? "Tutup menu" : "Buka menu"}
            aria-expanded={drawer}
            onClick={() => setDrawer((d) => !d)}
          >
            {drawer ? <X size={22} /> : <Menu size={22} />}
          </button>
          <div className="searchbox">
            <Search size={17} aria-hidden />
            <input
              aria-label="Cari kursus"
              placeholder="Cari kursus…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onFocus={() => { if (page !== "learning") go("learning"); }}
            />
          </div>
          <div className="top-actions">
            {user ? (
              <>
                <button
                  type="button"
                  className="btn soft small"
                  onClick={() => go("store")}
                  aria-label={`Saldo koin ${user.coinBalance} koin. Buka Store untuk klaim dan top up koin`}
                >
                  <Coins size={16} /> {user.coinBalance.toLocaleString("id-ID")} koin
                </button>
                <div className="avatar top-avatar" aria-hidden>{initials(user.name)}</div>
                <div className="top-user-name">
                  <b style={{ display: "block", lineHeight: 1.15 }}>
                    {user.name}{user.verified ? <> <VerifiedBadge size={15} /></> : null}
                  </b>
                  {user.role === "admin" ? (
                    <span className="pill">Admin</span>
                  ) : (
                    <small className="sub">{roleLabel(user.role)}</small>
                  )}
                </div>
                <button
                  type="button"
                  className="btn outline small top-logout"
                  onClick={() => logout.mutate()}
                  aria-label="Keluar (logout)"
                >
                  <LogOut size={16} /> <span className="top-logout-text">Keluar</span>
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn outline small" onClick={() => openAuth("login")}>
                  Masuk
                </button>
                <button type="button" className="btn primary small" onClick={() => openAuth("register")}>
                  Daftar
                </button>
              </>
            )}
          </div>
        </header>

        {page === "home" && (
          <HomePage
            me={me}
            user={user}
            go={go}
            openAuth={openAuth}
            token={token}
            showToast={showToast}
            testimonialFocusSignal={testimonialFocusSignal}
            placementFocusSignal={placementFocusSignal}
            placementStartSignal={placementStartSignal}
            onOpenBirthdays={goAdminBirthdays}
            onOpenLearningCourse={goLearningCourse}
          />
        )}
        {page === "learning" && (
          <LearningPage
            token={token}
            user={user}
            openAuth={openAuth}
            search={search}
            showToast={showToast}
            initialCourseId={learningCourseId}
            onInitialCourseConsumed={() => setLearningCourseId(null)}
          />
        )}
        {LOCKED.includes(page) && !user && (
          <main className="page">
            <div className="card lock-screen">
              <div className="lock-ic-big"><Lock size={30} /></div>
              <h1 className="title" style={{ fontSize: 26 }}>Masuk dulu, ya</h1>
              <p className="sub" style={{ maxWidth: 460, margin: "0 auto 20px" }}>
                Halaman ini khusus member KEI yang sudah punya akun, supaya data belajarmu
                tersimpan aman per akun.
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <button type="button" className="btn primary" onClick={() => openAuth("login")}>Masuk</button>
                <button type="button" className="btn outline" onClick={() => openAuth("register")}>Daftar Akun Baru</button>
              </div>
            </div>
          </main>
        )}
        {page === "community" && user && (
          <CommunityPage token={token} user={user} me={me} showToast={showToast} />
        )}
        {page === "chat" && user && (
          <ChatPage token={token} user={user} showToast={showToast} initialContactId={chatTargetId} go={go} />
        )}
        {page === "live" && (
          <LivePage token={token} user={user} openAuth={openAuth} showToast={showToast} />
        )}
        {page === "profile" && user && (
          <ProfilePage key={user.id} token={token} user={user} showToast={showToast} />
        )}
        {page === "voucher" && user && <VoucherReferralPage token={token} showToast={showToast} />}
        {page === "store" && (
          <StorePage token={token} user={user} openAuth={openAuth} showToast={showToast} />
        )}
        {page === "cert" && user && <CertPage token={token} user={user} showToast={showToast} />}
        {page === "feedback" && (
          <FeedbackPage token={token} user={user} openAuth={openAuth} showToast={showToast} />
        )}
        {page === "mentor" && (
          <MentorPage token={token} user={user} openAuth={openAuth} showToast={showToast} onChat={goChat} />
        )}
        {page === "corporate" && (
          <CorporatePage token={token} showToast={showToast} go={go} />
        )}
        {page === "admin" && user?.role === "admin" && (
          <AdminDashboardPage
            key={adminInitialTab}
            token={token}
            showToast={showToast}
            initialTab={adminInitialTab}
          />
        )}
        {page === "admin" && user?.role !== "admin" && (
          <main className="page">
            <div className="card lock-screen">
              <div className="lock-ic-big"><ShieldCheck size={30} /></div>
              <h1 className="title" style={{ fontSize: 26 }}>Khusus admin KEI</h1>
              <p className="sub">Dashboard admin hanya bisa dibuka akun admin.</p>
            </div>
          </main>
        )}
        {page === "strategy" && user?.role === "admin" && (
          <StrategyPage token={token} showToast={showToast} />
        )}
        {page === "strategy" && user?.role !== "admin" && (
          <main className="page">
            <div className="card lock-screen">
              <div className="lock-ic-big"><ShieldCheck size={30} /></div>
              <h1 className="title" style={{ fontSize: 26 }}>Khusus admin KEI</h1>
              <p className="sub">Halaman strategi internal ini hanya bisa dibuka akun admin.</p>
            </div>
          </main>
        )}
      </section>

      {placementPopupOpen && (
        <div
          className="placement-popup-back"
          role="dialog"
          aria-modal="true"
          aria-labelledby="placement-popup-title"
          onClick={closePlacementPopup}
        >
          <div className="placement-popup" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="close-btn placement-popup-close"
              aria-label="Tutup pop-up Placement Test"
              onClick={closePlacementPopup}
            >
              <X size={19} />
            </button>
            <div className="placement-icon placement-popup-icon" aria-hidden>
              <ClipboardCheck size={34} />
            </div>
            <div
              style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center", marginTop: 16 }}
              aria-hidden
            >
              <span className="pill">PLACEMENT TEST</span>
              <span className="pill">10 SOAL</span>
              <span className="pill">GRATIS • {rupiah(0)}</span>
            </div>
            <h2 id="placement-popup-title" className="placement-popup-title">
              Cek Level Excel Kamu — Gratis
            </h2>
            <p className="sub placement-popup-text">
              Penasaran kamu sebenarnya sudah di level berapa? Jawab 10 soal
              pilihan ganda gratis, lalu dapatkan rekomendasi level awalmu —
              dari Level 1 sampai Level 5.
            </p>
            <div
              style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}
              aria-label="Level yang dipetakan Placement Test"
            >
              {["Level 1 · Fundamentals", "Level 2 · Analysis", "Level 3 · Control", "Level 4 · Dashboard", "Level 5 · Automation"].map(
                (label) => (
                  <span key={label} className="pill gray">{label}</span>
                ),
              )}
            </div>
            <div className="placement-popup-actions">
              <button
                type="button"
                ref={placementPopupStartRef}
                className="btn primary placement-popup-start"
                onClick={startPlacementFromPopup}
              >
                <ClipboardCheck size={18} /> Mulai Tes
              </button>
              <button type="button" className="btn outline" onClick={closePlacementPopup}>
                Nanti saja
              </button>
            </div>
            <p className="sub placement-popup-note">
              {user
                ? "Tes terbuka setelah kamu membagikan kode referral ke WhatsApp."
                : "Masuk dulu, bagikan kode referralmu ke WhatsApp untuk membuka kuncinya, lalu kerjakan tesnya."}
            </p>
          </div>
        </div>
      )}

      {authOpen && (
        <AuthModal
          tab={authTab}
          setTab={setAuthTab}
          close={() => {
            setAuthOpen(false);
            setAuthIntent(null);
          }}
          onAuthed={onAuthed}
          notice={
            authIntent === "testimonial"
              ? "Untuk membagikan testimoni, masuk atau daftar dulu. Setelah berhasil, kamu akan kembali ke form testimoni."
              : authIntent === "placement"
                ? "Untuk mencoba Placement Test gratis, masuk atau daftar dulu. Setelah berhasil, kamu akan kembali ke kartu Placement Test di Beranda."
                : undefined
          }
        />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

// ---------- auth ----------

function AuthModal({
  tab, setTab, close, onAuthed, notice,
}: {
  tab: "login" | "register";
  setTab: (t: "login" | "register") => void;
  close: () => void;
  onAuthed: (token: string, name: string) => void;
  notice?: string;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // Rekap akun yang pernah login di perangkat ini (localStorage).
  const [loginRecap, setLoginRecap] = useState<LoginRecapAccount[]>(() => loadLoginRecap());
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"member" | "mentor">("member");
  const [headline, setHeadline] = useState("");
  const [city, setCity] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [error, setError] = useState("");
  // Pilihan "ingat login" untuk akun peserta/mentor yang sedang masuk
  // (aktif secara bawaan, bisa dimatikan per akun); tidak berlaku untuk
  // akun admin. Tersimpan per akun di rekap login perangkat ini.
  const [rememberLogin, setRememberLogin] = useState(true);

  const submit = useMutation({
    mutationFn: async (v: {
      mode: "login" | "register";
      email: string;
      password: string;
      rememberLogin: boolean;
    }) =>
      v.mode === "login"
        ? await api.login({ email: v.email, password: v.password })
        : await api.register({
            name, email: v.email, password: v.password,
            role, headline, city, birthDate, referralCode,
          }),
    onSuccess: (data, v) => {
      // Catat/perbarui akun ini di rekap login perangkat; token sesi hanya
      // ikut tersimpan bila "ingat login" akun ini aktif. Kata sandi tidak
      // pernah disimpan.
      const previous = loadLoginRecap().find(
        (a) => a.email.toLowerCase() === data.user.email.toLowerCase(),
      );
      if (previous?.savedToken && previous.savedToken !== data.token) {
        void api.logout({ token: previous.savedToken }).catch(() => undefined);
      }
      recordLoginRecap(data.user, {
        token: data.token,
        rememberLogin: v.rememberLogin,
      });
      onAuthed(data.token, data.user.name);
    },
    onError: (e) => setError(errText(e)),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    submit.mutate({ mode: tab, email, password, rememberLogin });
  };

  // Masuk langsung memakai token sesi tersimpan akun di rekap (tanpa kata
  // sandi). Token yang sudah tidak berlaku dihapus dari rekap.
  const savedLogin = useMutation({
    mutationFn: async (account: LoginRecapAccount) => {
      const data = await api.me({ token: account.savedToken ?? "" });
      if (!data.user || data.user.email.toLowerCase() !== account.email.toLowerCase()) {
        throw new Error("Sesi tersimpan sudah tidak berlaku. Masuk manual dengan kata sandimu.");
      }
      return { account, user: data.user };
    },
    onSuccess: ({ account, user }) => {
      recordLoginRecap(user, { token: account.savedToken ?? "", rememberLogin: true });
      onAuthed(account.savedToken ?? "", user.name);
    },
    onError: (e, account) => {
      const next = loginRecap.map((a) =>
        a.email === account.email ? { ...a, savedToken: undefined } : a,
      );
      setLoginRecap(next);
      saveLoginRecap(next);
      setPassword("");
      setError(errText(e));
      passwordRef.current?.focus();
    },
  });

  // Klik akun di rekap: berlogin tersimpan langsung masuk; tanpa login
  // tersimpan hanya email yang terisi, kata sandi diketik manual.
  const pickRecapAccount = (account: LoginRecapAccount) => {
    setEmail(account.email);
    setError("");
    setRememberLogin(account.role === "admin" ? false : (account.rememberLogin ?? true));
    if (account.role !== "admin" && account.savedToken) {
      setPassword("");
      savedLogin.mutate(account);
    } else {
      setPassword("");
      passwordRef.current?.focus();
    }
  };

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Masuk atau daftar akun KEI">
      <div className="modal-box">
        <div className="modal-head">
          <h2>{tab === "login" ? "Masuk ke KEI Learning" : "Daftar akun KEI Learning"}</h2>
          <button type="button" className="close-btn" aria-label="Tutup" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <p className="sub" style={{ margin: 0 }}>
          Akun didaftarkan langsung di situs ini dengan email dan kata sandi.
        </p>
        {notice && <div className="form-ok" role="status">{notice}</div>}
        <div className="tabs" role="tablist" aria-label="Pilih masuk atau daftar">
          <button type="button" role="tab" aria-selected={tab === "login"}
            className={tab === "login" ? "active" : ""} onClick={() => { setTab("login"); setError(""); }}>
            Masuk
          </button>
          <button type="button" role="tab" aria-selected={tab === "register"}
            className={tab === "register" ? "active" : ""} onClick={() => { setTab("register"); setError(""); }}>
            Daftar
          </button>
        </div>
        <form onSubmit={onSubmit}>
          {tab === "login" && loginRecap.length > 0 && (
            <section className="login-recap" aria-label="Rekap akun login di perangkat ini">
              <b className="login-recap-title">Akun yang pernah login di perangkat ini</b>
              <p className="sub login-recap-note">
                Klik akun berlogin tersimpan untuk langsung masuk tanpa mengetik
                kata sandi. Akun lain hanya mengisi email — kata sandinya diketik manual.
              </p>
              <div className="login-recap-list">
                {loginRecap.map((account) => (
                  <div key={account.email} className="login-recap-row">
                    <button
                      type="button"
                      className="login-recap-pick"
                      disabled={submit.isPending || savedLogin.isPending}
                      aria-label={
                        account.savedToken
                          ? `Masuk langsung sebagai ${account.email} (${loginRecapRoleLabel(account.role)})`
                          : `Isi email ${account.email} (${loginRecapRoleLabel(account.role)})`
                      }
                      onClick={() => pickRecapAccount(account)}
                    >
                      <span className="avatar login-recap-avatar" aria-hidden>
                        {initials(account.name)}
                      </span>
                      <span className="login-recap-main">
                        <b>
                          {account.name}{" "}
                          <span className="pill">{loginRecapRoleLabel(account.role)}</span>
                        </b>
                        <small>{account.email}</small>
                        <small>Terakhir login {fmtLastLogin(account.lastLoginAt)}</small>
                        <small>
                          {account.role === "admin"
                            ? "Akun admin — kata sandi selalu diketik manual"
                            : account.savedToken
                              ? "Login tersimpan di perangkat ini — klik untuk langsung masuk"
                              : "Login tidak tersimpan — klik hanya mengisi email"}
                        </small>
                      </span>
                    </button>
                    <span className="login-recap-actions">
                      {account.savedToken && (
                        <button
                          type="button"
                          className="login-recap-forget"
                          aria-label={`Hapus login tersimpan untuk ${account.email}`}
                          onClick={() => {
                            // Cabut sesi tersimpan di server, lalu hapus dari rekap.
                            void api.logout({ token: account.savedToken ?? "" }).catch(
                              () => undefined,
                            );
                            const next = loginRecap.map((a) =>
                              a.email === account.email
                                ? { ...a, savedToken: undefined, rememberLogin: false }
                                : a,
                            );
                            setLoginRecap(next);
                            saveLoginRecap(next);
                            if (email.toLowerCase() === account.email.toLowerCase()) {
                              setRememberLogin(false);
                              setPassword("");
                            }
                          }}
                        >
                          Hapus login tersimpan
                        </button>
                      )}
                      <button
                        type="button"
                        className="login-recap-remove"
                        aria-label={`Hapus ${account.email} dari rekap akun login`}
                        onClick={() => {
                          if (account.savedToken) {
                            void api.logout({ token: account.savedToken }).catch(
                              () => undefined,
                            );
                          }
                          const next = loginRecap.filter((a) => a.email !== account.email);
                          setLoginRecap(next);
                          saveLoginRecap(next);
                        }}
                      >
                        <X size={16} aria-hidden />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
          {tab === "register" && (
            <>
              <label className="flabel" htmlFor="auth-name">Nama lengkap</label>
              <input id="auth-name" className="field" value={name} {...FIELDS.register.name} required
                onChange={(e) => setName(e.target.value)} placeholder="Nama kamu" autoComplete="name" />
              <label className="flabel" htmlFor="auth-role">Daftar sebagai</label>
              <select id="auth-role" className="field" value={role}
                onChange={(e) => setRole(e.target.value as "member" | "mentor")}>
                <option value="member">Member (belajar)</option>
                <option value="mentor">Mentor (mengajar &amp; mendampingi)</option>
              </select>
              <label className="flabel" htmlFor="auth-headline">Headline / keahlian (opsional)</label>
              <input id="auth-headline" className="field" value={headline} {...FIELDS.register.headline}
                onChange={(e) => setHeadline(e.target.value)} placeholder="Mis. Excel • Data • Finance" />
              <label className="flabel" htmlFor="auth-city">Kota (opsional)</label>
              <input id="auth-city" className="field" value={city} {...FIELDS.register.city}
                onChange={(e) => setCity(e.target.value)} placeholder="Mis. Jakarta" />
              <label className="flabel" htmlFor="auth-birthdate">Tanggal lahir (opsional)</label>
              <input id="auth-birthdate" className="field" value={birthDate} {...FIELDS.register.birthDate}
                type="date" onChange={(e) => setBirthDate(e.target.value)} />
              <p className="sub" style={{ fontSize: 12.5, margin: "-4px 0 10px" }}>
                Isi tanggal lahirmu supaya KEI Team bisa mengirim ucapan selamat ulang
                tahun otomatis di hari ulang tahunmu. Bisa juga dilengkapi nanti di Profil Saya.
              </p>
            </>
          )}
          <label className="flabel" htmlFor="auth-email">Email</label>
          <input id="auth-email" className="field" type="email" value={email} {...FIELDS.register.email} required
            onChange={(e) => {
              setEmail(e.target.value);
              const known = loginRecap.find(
                (a) => a.email.toLowerCase() === e.target.value.trim().toLowerCase(),
              );
              if (known) {
                setRememberLogin(known.role === "admin" ? false : (known.rememberLogin ?? true));
              }
            }} placeholder="nama@email.com" autoComplete="email" />
          <label className="flabel" htmlFor="auth-password">Kata sandi</label>
          <input id="auth-password" ref={passwordRef} className="field" type="password" value={password} {...FIELDS.register.password} required
            onChange={(e) => setPassword(e.target.value)}
            placeholder={tab === "register" ? "Minimal 6 karakter" : "Kata sandi kamu"}
            autoComplete={tab === "register" ? "new-password" : "current-password"} />
          {tab === "register" && (
            <>
              <label className="flabel" htmlFor="auth-referral">Kode referral teman (opsional)</label>
              <input id="auth-referral" className="field" value={referralCode} {...FIELDS.register.referralCode}
                onChange={(e) => setReferralCode(e.target.value)} placeholder="Mis. KEI-BUDI12AB" />
              <p style={{ fontSize: 13.5, margin: "0 0 8px", color: "var(--accent-dark)", fontWeight: 700 }}>
                Daftar pakai kode referral teman dan dapatkan 50 koin.
              </p>
              <p className="sub" style={{ fontSize: 12.5, margin: "0 0 8px" }}>
                Akun baru terdaftar sebagai member atau mentor. Peran admin diberikan oleh admin KEI.
              </p>
            </>
          )}
          {loginRecap.some(
            (a) => a.role === "admin" && a.email.toLowerCase() === email.trim().toLowerCase(),
          ) ? (
            <div className="form-ok" role="status">
              Akun admin: kata sandi selalu diketik manual dan login admin tidak
              pernah disimpan di perangkat ini.
            </div>
          ) : (
          <label className="remember-password" htmlFor="auth-remember-login">
            <input
              id="auth-remember-login"
              type="checkbox"
              checked={rememberLogin}
              onChange={(e) => setRememberLogin(e.target.checked)}
            />
            <span>
              <b>Ingat login saya di perangkat ini</b>
              <small>
                Klik akun ini di rekap bisa langsung masuk tanpa mengetik kata
                sandi. Kata sandimu tidak disimpan — yang tersimpan lokal hanya
                sesi login akun ini, dan bisa dihapus kapan saja dari rekap.
                Hanya aktifkan di perangkat pribadi: siapa pun yang memegang
                perangkat ini bisa masuk ke akun tersebut.
              </small>
            </span>
          </label>
          )}
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="btn primary" style={{ width: "100%" }} disabled={submit.isPending}>
            {submit.isPending ? "Memproses…" : tab === "login" ? "Masuk" : "Daftar & Masuk"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- profil saya ----------

const fmtBirthDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric", month: "long", year: "numeric",
  });

function ProfilePage({
  token, user, showToast,
}: {
  token: string;
  user: User;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(user.name);
  const [headline, setHeadline] = useState(user.headline);
  const [city, setCity] = useState(user.city);
  const [birthDate, setBirthDate] = useState(user.birthDate ?? "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: () => api.updateProfile({ token, name, headline, city, birthDate }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast("Profil tersimpan. Terima kasih sudah melengkapi data dirimu!");
    },
    onError: (e) => setError(errText(e)),
  });

  return (
    <main className="page">
      <div className="eyebrow">Akun Saya</div>
      <h1 className="title">Profil Saya</h1>
      <p className="sub">
        Kelola nama, headline, kota, dan tanggal lahirmu. Tanggal lahir dipakai KEI Team
        untuk mengirim ucapan selamat ulang tahun otomatis ke halaman Pesanmu.
      </p>

      {!user.birthDate && (
        <section
          className="card birthday-banner soft"
          aria-label="Pengingat melengkapi tanggal lahir"
          style={{ marginTop: 20 }}
        >
          <span className="birthday-banner-icon" aria-hidden><Cake size={24} /></span>
          <span style={{ flex: 1, minWidth: 220 }}>
            <b style={{ display: "block", fontSize: 16 }}>Tanggal lahirmu belum diisi</b>
            <span className="sub" style={{ fontSize: 14 }}>
              Ucapan ulang tahun otomatis hanya bisa terkirim bila tanggal lahir sudah
              diisi. Isi kolom tanggal lahir di bawah ini, lalu simpan.
            </span>
          </span>
        </section>
      )}

      <section className="card" style={{ marginTop: 20, maxWidth: 640 }} aria-label="Form profil">
        <div className="meta" style={{ marginBottom: 16 }}>
          <span className="avatar" aria-hidden>{initials(user.name)}</span>
          <span>
            <b style={{ display: "block" }}>
              {user.name}{user.verified ? <> <VerifiedBadge /></> : null}
            </b>
            <small>
              {roleLabel(user.role)} • {user.email} • Kode referral {user.referralCode}
            </small>
          </span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) {
              setError("Nama tidak boleh kosong.");
              return;
            }
            setError("");
            save.mutate();
          }}
        >
          <label className="flabel" htmlFor="profile-name">Nama lengkap</label>
          <input
            id="profile-name" className="field" value={name} {...FIELDS.updateProfile.name}
            required onChange={(e) => setName(e.target.value)} autoComplete="name"
          />
          <label className="flabel" htmlFor="profile-headline">Headline / keahlian</label>
          <input
            id="profile-headline" className="field" value={headline}
            {...FIELDS.updateProfile.headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Mis. Excel • Data • Finance"
          />
          <label className="flabel" htmlFor="profile-city">Kota</label>
          <input
            id="profile-city" className="field" value={city} {...FIELDS.updateProfile.city}
            onChange={(e) => setCity(e.target.value)} placeholder="Mis. Jakarta"
          />
          <label className="flabel" htmlFor="profile-birthdate">Tanggal lahir</label>
          <input
            id="profile-birthdate" className="field" value={birthDate}
            {...FIELDS.updateProfile.birthDate} type="date"
            onChange={(e) => setBirthDate(e.target.value)}
          />
          <p className="sub" style={{ fontSize: 13, margin: "-4px 0 12px" }}>
            {user.birthDate
              ? `Tanggal lahir tersimpan: ${fmtBirthDate(user.birthDate)}. Di hari ulang tahunmu, KEI Team akan mengirim ucapan otomatis ke halaman Pesan.`
              : "Belum ada tanggal lahir tersimpan. Kosongkan bila belum ingin mengisinya."}
          </p>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="btn primary" disabled={save.isPending}>
            {save.isPending ? "Menyimpan…" : "Simpan Profil"}
          </button>
        </form>
      </section>
    </main>
  );
}

// ---------- beranda ----------

function HomePage({
  me, user, go, openAuth, token, showToast, testimonialFocusSignal, placementFocusSignal,
  placementStartSignal, onOpenBirthdays, onOpenLearningCourse,
}: {
  me: Me | undefined;
  user: User | null;
  go: (p: Page) => void;
  openAuth: (t: "login" | "register", intent?: "testimonial" | "placement" | null) => void;
  token: string;
  showToast: (m: string) => void;
  testimonialFocusSignal: number;
  placementFocusSignal: number;
  placementStartSignal: number;
  onOpenBirthdays: () => void;
  onOpenLearningCourse: (courseId: number) => void;
}) {
  const catalog = useQuery({ queryKey: ["catalog", token], queryFn: () => api.getCatalog({ token }) });
  const showcase = useQuery({
    queryKey: ["home-showcase", token],
    queryFn: () => api.homeShowcase({ token }),
  });
  const featuredTestimonials = showcase.data?.testimonials ?? [];
  const partners = showcase.data?.partners ?? [];
  // Detail testimoni yang diklik: foto lebih besar + isi lengkap dalam modal.
  const [selectedTestimonial, setSelectedTestimonial] = useState<FeaturedTestimonial | null>(null);
  const testimonialCloseRef = useRef<HTMLButtonElement | null>(null);
  const testimonialTriggerRef = useRef<{ el: HTMLButtonElement; restoreFocus: boolean } | null>(null);
  const closeTestimonial = () => {
    setSelectedTestimonial(null);
    const trigger = testimonialTriggerRef.current;
    // Kembalikan fokus ke kartu hanya bila dibuka lewat keyboard, agar
    // carousel tidak berhenti karena fokus tertinggal setelah klik mouse.
    if (trigger?.restoreFocus) trigger.el.focus();
    else trigger?.el.blur();
  };
  useEffect(() => {
    if (!selectedTestimonial) return;
    testimonialCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTestimonial();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTestimonial]);
  // Carousel otomatis: isi diulang secukupnya agar satu putaran selalu
  // lebih lebar dari layar, sehingga loop-nya mulus walau datanya sedikit.
  const testimonialCopies = Math.max(1, Math.ceil(6 / Math.max(1, featuredTestimonials.length)));
  const partnerCopies = Math.max(1, Math.ceil(8 / Math.max(1, partners.length)));
  const myCourses = (catalog.data?.courses ?? []).filter((c) => c.enrolled);
  const totalLessons = myCourses.reduce((s, c) => s + c.lessons.length, 0);
  const doneLessons = myCourses.reduce((s, c) => s + c.doneCount, 0);
  const pct = totalLessons > 0 ? Math.round((doneLessons / totalLessons) * 100) : 0;

  const features: Array<[Page, ReactNode, string, string]> = [
    ["learning", <BookOpen size={18} />, "Learning Path", "Tiga jalur terpisah: Excel Level 1–5, Spreadsheet (Google Sheets), dan Word (Microsoft Word)."],
    ["community", <Users size={18} />, "Community", "Diskusi, study group, sharing, mentoring, alumni dan networking daerah."],
    ["chat", <MessagesSquare size={18} />, "Pesan Langsung", "Cari anggota, chat antar member dan mentor, kirim gift memakai koin."],
    ["live", <Video size={18} />, "Live Class", "Webinar, workshop dan live learning dengan mentor."],
    ["voucher", <Ticket size={18} />, "Voucher & Referral", "Klaim voucher diskon, lihat kode referralmu, dan ajak teman untuk dapat 100 koin."],
    ["cert", <Award size={18} />, "Certification", "Assessment dan bukti kompetensi berdasarkan learning path."],
    ["feedback", <Heart size={18} />, "Feedback KEI", "Masukan langsung untuk kurikulum, mentor, LMS, dan layanan."],
    ["mentor", <GraduationCap size={18} />, "Mentor Pool", "Temukan mentor berdasarkan keahlian dan kota."],
    ["store", <ShoppingBag size={18} />, "Store", "Top up koin dan merchandise KEI, bayar pakai koin atau transfer."],
  ];

  return (
    <main className="page">
      <div className="hero">
        <div>
          <div className="eyebrow">KEI Learning Ecosystem</div>
          <h1>Belajar. Terhubung. Berkembang. <span className="lime">Buktikan.</span></h1>
          <p className="sub">
            Satu platform untuk course, komunitas, mentor, live class, project, certification,
            reward, referral dan komunikasi langsung dengan KEI Learning.
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap" }}>
            <button type="button" className="btn lime" onClick={() => go("learning")}>
              <PlayCircle size={18} /> Mulai Belajar
            </button>
            {user ? (
              <button type="button" className="btn outline" onClick={() => go("community")}>
                Masuk Community
              </button>
            ) : (
              <button type="button" className="btn outline" onClick={() => openAuth("register")}>
                Daftar Akun Gratis
              </button>
            )}
          </div>
        </div>
        <div className="hero-stat">
          {user ? (
            <>
              <small>STREAK BELAJAR</small>
              <div className="big">
                {me?.streakDays ?? 0} Hari <Flame size={26} style={{ verticalAlign: -4 }} aria-hidden />
              </div>
              <small>PROGRES KURSUSKU</small>
              <div style={{ fontSize: 23, fontWeight: 900, fontFamily: "Archivo, sans-serif", margin: "4px 0 8px" }}>
                {pct}%
              </div>
              <div className="progress"><span style={{ width: `${pct}%` }} /></div>
              <p style={{ color: "#b9cabf", fontSize: 13.5, marginBottom: 0 }}>
                {myCourses.length > 0
                  ? `${doneLessons} dari ${totalLessons} materi selesai di ${myCourses.length} kursus.`
                  : "Belum ada kursus yang kamu ambil. Yuk mulai dari Level 1 · Fundamentals, atau cek levelmu lewat Placement Test gratis di bawah ini."}
              </p>
            </>
          ) : (
            <>
              <small>KOMUNITAS KEI</small>
              <div className="big">{(me?.memberCount ?? 0).toLocaleString("id-ID")} Member</div>
              <p style={{ color: "#b9cabf", fontSize: 13.5, margin: 0 }}>
                {(me?.mentorCount ?? 0).toLocaleString("id-ID")} mentor terdaftar •{" "}
                {(me?.postCount ?? 0).toLocaleString("id-ID")} posting komunitas.
                Daftar untuk menyimpan progres belajarmu sendiri.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Placement Test juga ditampilkan di Beranda agar pengunjung penasaran
          mencobanya; alurnya sama persis dengan kartu di Learning. */}
      <PlacementCard
        variant="home"
        token={token}
        user={user}
        openAuth={(t) => openAuth(t, "placement")}
        showToast={showToast}
        focusSignal={placementFocusSignal}
        startSignal={placementStartSignal}
        onOpenCourseSlug={(slug) => {
          const target = (catalog.data?.courses ?? []).find((c) => c.slug === slug);
          if (target) onOpenLearningCourse(target.id);
          else go("learning");
        }}
      />

      {user?.role === "admin" && (me?.birthdayTodayCount ?? 0) > 0 && (
        <section className="card birthday-banner" aria-label="Pengingat ulang tahun member hari ini">
          <span className="birthday-banner-icon" aria-hidden><Cake size={24} /></span>
          <span style={{ flex: 1, minWidth: 220 }}>
            <b style={{ display: "block", fontSize: 17 }}>
              Hari ini ada {me?.birthdayTodayCount} member yang berulang tahun
            </b>
            <span className="sub" style={{ fontSize: 14 }}>
              {(me?.birthdayTodayNames ?? []).join(", ")}. Ucapan selamat ulang tahun
              otomatis dari KEI Team sudah terkirim ke halaman Pesan mereka.
            </span>
          </span>
          <button type="button" className="btn primary" onClick={onOpenBirthdays}>
            Lihat Daftar Ulang Tahun
          </button>
        </section>
      )}

      {user && !user.birthDate && (
        <section className="card birthday-banner soft" aria-label="Pengingat melengkapi tanggal lahir">
          <span className="birthday-banner-icon" aria-hidden><Cake size={24} /></span>
          <span style={{ flex: 1, minWidth: 220 }}>
            <b style={{ display: "block", fontSize: 16 }}>Tanggal lahirmu belum diisi</b>
            <span className="sub" style={{ fontSize: 14 }}>
              Lengkapi tanggal lahir di profil supaya KEI Team bisa mengirim ucapan
              selamat ulang tahun otomatis di hari ulang tahunmu.
            </span>
          </span>
          <button type="button" className="btn soft" onClick={() => go("profile")}>
            Isi Tanggal Lahir
          </button>
        </section>
      )}

      {user && <CoinWalletCard token={token} showToast={showToast} onOpenStore={() => go("store")} />}

      <h2 style={{ marginTop: 34, fontSize: 24 }}>Semua kebutuhanmu dalam satu tempat</h2>
      <div className="feature-grid">
        {features.map(([p, icon, title, desc]) => (
          <button key={p} type="button" className="feature" onClick={() => go(p)} aria-label={`Buka ${title}`}>
            <b>{icon} {title}</b>
            <small>{desc}</small>
          </button>
        ))}
      </div>

      {/* Testimoni terpilih publik: bisa dibaca siapa pun tanpa login. */}
      <section aria-label="Testimoni terpilih member KEI">
        <div className="section-head">
          <h2>Testimoni Member</h2>
          <p>
            Cerita pilihan dari member dan perusahaan yang belajar bersama KEI.
            Klik kartu testimoni untuk melihat foto dan isi lengkapnya.
          </p>
        </div>
        {featuredTestimonials.length === 0 ? (
          <div className="card empty" style={{ padding: "26px 20px" }}>
            <b>Belum ada testimoni terpilih</b>
            Testimoni pilihan member akan ditampilkan di sini dan bisa dibaca siapa saja.
          </div>
        ) : (
          <div
            className={`marquee marquee-right${selectedTestimonial ? " marquee-paused" : ""}`}
            role="region"
            aria-label="Carousel testimoni member yang bergeser otomatis ke kanan"
          >
            <div
              className="marquee-track"
              style={{ animationDuration: `${featuredTestimonials.length * testimonialCopies * 7}s` }}
            >
              {[0, 1].map((half) => (
                <div
                  key={half}
                  className="marquee-half"
                  aria-hidden={half === 1 ? true : undefined}
                >
                  {Array.from({ length: testimonialCopies }).flatMap((_, copy) =>
                    featuredTestimonials.map((t) => {
                      // Salinan carousel untuk loop mulus: tetap bisa diklik
                      // dengan mouse, tapi hanya salinan pertama yang masuk
                      // urutan Tab dan dibaca teknologi bantu.
                      const isDuplicate = half > 0 || copy > 0;
                      return (
                      <button
                        key={`${half}-${copy}-${t.id}`}
                        type="button"
                        className="card testimonial-card testimonial-card-button marquee-card"
                        aria-hidden={isDuplicate ? true : undefined}
                        aria-label={
                          isDuplicate
                            ? undefined
                            : `Lihat testimoni ${t.displayName} dengan foto lebih besar`
                        }
                        tabIndex={isDuplicate ? -1 : undefined}
                        onClick={(e) => {
                          testimonialTriggerRef.current = {
                            el: e.currentTarget,
                            restoreFocus: e.detail === 0,
                          };
                          setSelectedTestimonial(t);
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 10,
                          }}
                        >
                          <Quote size={22} style={{ color: "var(--accent)" }} aria-hidden />
                          {t.isExample && <span className="pill amber">CONTOH</span>}
                        </div>
                        <p className="testimonial-body">{t.body}</p>
                        <div className="meta" style={{ marginTop: "auto" }}>
                          <TestimonialAvatar
                            displayName={t.displayName}
                            photoUrl={t.photoUrl}
                            exampleKey={t.exampleKey}
                          />
                          <span>
                            <b style={{ display: "block", fontSize: 14.5 }}>
                              {t.displayName}{t.authorVerified ? <> <VerifiedBadge size={15} /></> : null}
                            </b>
                            <small>{t.sourceLabel || t.courseTitle || "Member KEI"}</small>
                          </span>
                        </div>
                      </button>
                      );
                    }),
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Detail testimoni yang diklik: foto yang sama dengan kartu, lebih
          besar (inisial lebih besar bila tanpa foto), nama, jabatan/
          perusahaan atau level/course, dan isi lengkap. Tutup lewat ×,
          klik di luar modal, tombol Tutup, atau Esc. */}
      {selectedTestimonial && (
        <div
          className="modal-back"
          role="dialog"
          aria-modal="true"
          aria-labelledby="testimonial-detail-name"
          onClick={closeTestimonial}
        >
          <div
            className="modal-box testimonial-detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              ref={testimonialCloseRef}
              className="close-btn testimonial-detail-close"
              aria-label="Tutup detail testimoni"
              onClick={closeTestimonial}
            >
              <X size={19} />
            </button>
            <TestimonialAvatar
              displayName={selectedTestimonial.displayName}
              photoUrl={selectedTestimonial.photoUrl}
              exampleKey={selectedTestimonial.exampleKey}
              size={176}
            />
            <h2 id="testimonial-detail-name" className="testimonial-detail-name">
              {selectedTestimonial.displayName}
              {selectedTestimonial.authorVerified ? <> <VerifiedBadge size={20} /></> : null}
            </h2>
            <p className="sub testimonial-detail-source">
              {selectedTestimonial.sourceLabel || selectedTestimonial.courseTitle || "Member KEI"}
            </p>
            {(selectedTestimonial.isExample ||
              (selectedTestimonial.sourceLabel &&
                selectedTestimonial.courseTitle &&
                selectedTestimonial.sourceLabel !== selectedTestimonial.courseTitle)) && (
              <div className="testimonial-detail-pills">
                {selectedTestimonial.isExample && <span className="pill amber">CONTOH</span>}
                {selectedTestimonial.sourceLabel &&
                  selectedTestimonial.courseTitle &&
                  selectedTestimonial.sourceLabel !== selectedTestimonial.courseTitle && (
                    <span className="pill">{selectedTestimonial.courseTitle}</span>
                  )}
              </div>
            )}
            <Quote size={26} style={{ color: "var(--accent)", marginTop: 18 }} aria-hidden />
            <p className="testimonial-detail-body">{selectedTestimonial.body}</p>
            <button
              type="button"
              className="btn outline testimonial-detail-done"
              onClick={closeTestimonial}
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Logo perusahaan partner tepat di bawah testimoni: hanya logo
          yang ditambahkan admin (perusahaan yang benar-benar pernah
          bergabung/terhubung/latihan dengan KEI); tersembunyi bila kosong. */}
      {partners.length > 0 && (
        <section aria-label="Perusahaan partner KEI" style={{ marginTop: 40 }}>
          <div className="section-head" style={{ textAlign: "center" }}>
            <h2>Dipercaya oleh Perusahaan</h2>
            <p style={{ margin: "0 auto" }}>
              Perusahaan yang pernah bergabung, terhubung, atau mengikuti pelatihan bersama KEI.
            </p>
            {partners.some((p) => p.isExample) && (
              <p style={{ margin: "6px auto 0", fontSize: 13 }}>
                Logo berlabel CONTOH adalah contoh tampilan, bukan partner resmi KEI.
              </p>
            )}
          </div>
          <div
            className="marquee marquee-right"
            role="region"
            aria-label="Carousel logo perusahaan partner yang bergeser otomatis ke kanan"
          >
            <div
              className="marquee-track"
              style={{ animationDuration: `${partners.length * partnerCopies * 4.5}s` }}
            >
              {[0, 1].map((half) => (
                <div
                  key={half}
                  className="marquee-half"
                  aria-hidden={half === 1 ? true : undefined}
                >
                  {Array.from({ length: partnerCopies }).flatMap((_, copy) =>
                    partners.map((p) => (
                      <figure
                        key={`${half}-${copy}-${p.id}`}
                        className="partner-logo marquee-logo"
                        aria-hidden={copy > 0 ? true : undefined}
                      >
                        {p.isExample && (
                          <span className="pill amber partner-example-badge">CONTOH</span>
                        )}
                        {partnerLogoSrc(p.logoUrl, p.exampleKey) ? (
                          <img
                            src={partnerLogoSrc(p.logoUrl, p.exampleKey) ?? undefined}
                            alt={`Logo ${p.name}${p.isExample ? " (contoh)" : ""}`}
                            loading="lazy"
                          />
                        ) : (
                          <span className="partner-name-only">{p.name}</span>
                        )}
                        <figcaption>{p.name}</figcaption>
                      </figure>
                    )),
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <TestimonialForm
        token={token}
        user={user}
        courses={catalog.data?.courses ?? []}
        openAuth={openAuth}
        showToast={showToast}
        focusSignal={testimonialFocusSignal}
      />
    </main>
  );
}

function TestimonialForm({
  token, user, courses, openAuth, showToast, focusSignal,
}: {
  token: string;
  user: User | null;
  courses: Course[];
  openAuth: (t: "login" | "register", intent?: "testimonial" | "placement" | null) => void;
  showToast: (m: string) => void;
  focusSignal: number;
}) {
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [courseId, setCourseId] = useState<number | "">("");
  const [body, setBody] = useState("");
  const [photo, setPhoto] = useState<{ dataBase64: string; mimeType: string; fileName: string } | null>(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (user && !nameTouched && displayName === "") setDisplayName(user.name);
  }, [user, nameTouched, displayName]);

  // Setelah login dari tombol "Bagikan Testimonimu", kembali ke form ini:
  // gulir ke form dan fokuskan kolom isi testimoni (sekali per login).
  const handledFocusRef = useRef(0);
  useEffect(() => {
    if (!user || focusSignal === 0 || handledFocusRef.current === focusSignal) return;
    handledFocusRef.current = focusSignal;
    const timer = window.setTimeout(() => {
      document
        .getElementById("bagikan-testimoni")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("testi-body")?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [user, focusSignal]);

  const submit = useMutation({
    mutationFn: () =>
      api.submitTestimonial({
        token,
        displayName,
        body,
        courseId: courseId === "" ? null : courseId,
        photo: photo ? { dataBase64: photo.dataBase64, mimeType: photo.mimeType } : null,
      }),
    onSuccess: () => {
      setBody("");
      setCourseId("");
      setPhoto(null);
      setPhotoPreview("");
      void queryClient.invalidateQueries();
      showToast(
        "Testimonimu terkirim. Terima kasih! Testimoni terpilih akan ditampilkan di Beranda.",
      );
    },
    onError: (e) => setError(errText(e)),
  });

  async function onPhotoFile(file: File | undefined) {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
      setError("Foto harus berupa gambar PNG, JPG, WebP, atau GIF.");
      return;
    }
    if (file.size > 2200000) {
      setError("Ukuran foto maksimal sekitar 2 MB. Kecilkan dulu berkasnya, ya.");
      return;
    }
    try {
      const encoded = await fileToBase64(file);
      setPhoto({ ...encoded, fileName: file.name });
      setPhotoPreview(URL.createObjectURL(file));
      setError("");
    } catch {
      setError("Berkas foto tidak bisa dibaca. Coba pilih gambar lain.");
    }
  }

  return (
    <section
      id="bagikan-testimoni"
      className="card"
      style={{ marginTop: 40, scrollMarginTop: 84 }}
      aria-label="Bagikan testimonimu"
    >
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div className="placement-icon" aria-hidden>
          <Quote size={28} />
        </div>
        <div style={{ flex: 1, minWidth: 240 }}>
          <h2 style={{ margin: "2px 0 4px", fontSize: 23 }}>Bagikan Testimonimu</h2>
          <p className="sub" style={{ margin: 0, maxWidth: 640 }}>
            Sudah belajar atau ikut kegiatan bersama KEI? Ceritakan pengalamanmu —
            testimoni terpilih akan ditampilkan di Beranda.
          </p>
        </div>
      </div>
      {user ? (
        <form
          style={{ marginTop: 18 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!displayName.trim()) {
              setError("Isi nama tampil terlebih dahulu.");
              return;
            }
            if (!body.trim()) {
              setError("Tulis testimonimu terlebih dahulu.");
              return;
            }
            setError("");
            submit.mutate();
          }}
        >
          <div className="form-2col">
            <div>
              <label className="flabel" htmlFor="testi-name">Nama tampil</label>
              <input
                id="testi-name"
                className="field"
                value={displayName}
                {...FIELDS.submitTestimonial.displayName}
                onChange={(e) => {
                  setNameTouched(true);
                  setDisplayName(e.target.value);
                }}
                placeholder="Nama yang ditampilkan di Beranda"
              />
            </div>
            <div>
              <label className="flabel" htmlFor="testi-course">Course yang diikuti (opsional)</label>
              <select
                id="testi-course"
                className="field"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value === "" ? "" : Number(e.target.value))}
              >
                <option value="">Tanpa course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>
          </div>
          <label className="flabel" htmlFor="testi-body">Isi testimoni</label>
          <textarea
            id="testi-body"
            className="field"
            style={{ height: 110 }}
            value={body}
            {...FIELDS.submitTestimonial.body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Ceritakan pengalamanmu belajar bersama KEI…"
          />
          <label className="flabel" htmlFor="testi-photo">Foto kamu (opsional)</label>
          <input
            id="testi-photo"
            className="field"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            aria-label="Unggah foto pemberi testimoni"
            onChange={(e) => void onPhotoFile(e.target.files?.[0])}
          />
          {photo ? (
            <div style={{ display: "flex", gap: 12, alignItems: "center", margin: "2px 0 14px", flexWrap: "wrap" }}>
              {photoPreview && (
                <img
                  src={photoPreview}
                  alt="Pratinjau foto testimoni kamu"
                  className="testimonial-photo"
                  style={{ width: 56, height: 56 }}
                />
              )}
              <span className="sub" style={{ fontSize: 13.5 }}>
                {photo.fileName} — foto ini tampil bulat di samping namamu.
              </span>
              <button
                type="button"
                className="btn outline small"
                onClick={() => { setPhoto(null); setPhotoPreview(""); }}
              >
                Hapus Pilihan Foto
              </button>
            </div>
          ) : (
            <p className="sub" style={{ fontSize: 13.5, margin: "2px 0 14px" }}>
              Tanpa foto, kartu testimonimu menampilkan lingkaran berisi inisial namamu.
            </p>
          )}
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="btn primary" disabled={submit.isPending}>
            <Send size={16} /> {submit.isPending ? "Mengirim…" : "Kirim Testimoni"}
          </button>
        </form>
      ) : (
        <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <span className="sub" style={{ fontSize: 14 }}>
            Testimoni terpilih di atas bisa dibaca tanpa login. Masuk dulu hanya
            jika kamu ingin membagikan testimonimu.
          </span>
          <button
            type="button"
            className="btn primary"
            onClick={() => openAuth("login", "testimonial")}
          >
            <Quote size={16} /> Bagikan Testimonimu
          </button>
          <button
            type="button"
            className="btn outline"
            onClick={() => openAuth("register", "testimonial")}
          >
            Daftar Akun
          </button>
        </div>
      )}
    </section>
  );
}

// ---------- kartu course & placement test ----------

function CourseCard({
  course, isAdmin, wide, onOpen, onEdit, onDelete,
}: {
  course: Course;
  isAdmin: boolean;
  wide?: boolean;
  onOpen: (c: Course) => void;
  onEdit: (c: Course) => void;
  onDelete: (c: Course) => void;
}) {
  const cover = courseCover(course);
  return (
    <article className={`card course${wide ? " paket-card" : ""}`}>
      <div className="cover">
        <img src={cover.src} alt={cover.alt} loading="lazy" />
        {course.enrolled ? (
          <span className="pill cover-badge">TERDAFTAR</span>
        ) : course.price === null ? (
          <span className="pill amber cover-badge">SEGERA HADIR</span>
        ) : null}
      </div>
      <div className="body">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span className="pill">{course.level}</span>
          {course.lessons.length > 0 && (
            <span className="pill gray">{course.lessons.length} materi</span>
          )}
          {course.slug === "paket-level-1-4" && <span className="pill gray">4 level inti</span>}
        </div>
        <h3>{course.title}</h3>
        <p className="sub" style={{ margin: "0 0 12px", fontSize: 14 }}>{course.tagline}</p>
        {wide && <p className="sub" style={{ margin: "0 0 12px", fontSize: 14 }}>{course.description}</p>}
        {course.enrolled && course.lessons.length > 0 && (
          <>
            <div className="progress">
              <span style={{ width: `${Math.round((course.doneCount / course.lessons.length) * 100)}%` }} />
            </div>
            <small className="sub" style={{ margin: "6px 0 10px" }}>
              {course.doneCount}/{course.lessons.length} materi selesai
            </small>
          </>
        )}
        <div style={{ marginTop: "auto", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          <span className="price">
            {course.slug === "paket-level-1-4" && course.price === 249000 && (
              <s className="sub" style={{ fontSize: 14, fontWeight: 600, marginRight: 8 }}>
                {rupiah(276000)}
              </s>
            )}
            {course.price === null ? "Segera hadir" : course.price === 0 ? "Gratis" : rupiah(course.price)}
          </span>
          <button type="button" className={`btn small ${course.enrolled ? "soft" : "primary"}`}
            onClick={() => onOpen(course)} aria-label={`Lihat detail ${course.title}`}>
            {course.enrolled ? "Lanjut Belajar" : course.price === null ? "Lihat Detail" : "Lihat & Daftar"}
          </button>
        </div>
        {!course.enrolled && course.price !== null && cashbackFromRupiah(course.price) > 0 && (
          <small style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10, color: "var(--accent-dark)", fontWeight: 700 }}>
            <Coins size={15} aria-hidden />
            Cashback 10%: dapat {cashbackFromRupiah(course.price).toLocaleString("id-ID")} koin
            setelah pembayaran lunas
          </small>
        )}
        {isAdmin && (
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            <button type="button" className="btn outline small"
              onClick={() => onEdit(course)} aria-label={`Edit course ${course.title}`}>
              <Pencil size={15} /> Edit
            </button>
            <button type="button" className="btn danger-soft small"
              onClick={() => onDelete(course)} aria-label={`Hapus course ${course.title}`}>
              <Trash2 size={15} /> Hapus
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

type PlacementResult = ApiResponse<typeof api, "submitPlacement">;

function PlacementCard({
  token, user, openAuth, showToast, onOpenCourseSlug, variant = "learning", focusSignal = 0,
  startSignal = 0,
}: {
  token: string;
  user: User | null;
  openAuth: (t: "login" | "register") => void;
  showToast: (m: string) => void;
  onOpenCourseSlug: (slug: string) => void;
  // "home": varian menonjol di Beranda (judul ajakan + CTA besar);
  // alur tesnya sama persis dengan kartu di Learning.
  variant?: "home" | "learning";
  focusSignal?: number;
  // Sinyal "Mulai Tes" dari pop-up Beranda / setelah login: bila tes sudah
  // terbuka langsung mulai mengerjakan soal, bila masih terkunci gulir ke
  // kartu ini untuk langkah bagikan kode referral ke WhatsApp.
  startSignal?: number;
}) {
  const isHome = variant === "home";
  const queryClient = useQueryClient();
  const [testOpen, setTestOpen] = useState(false);
  const [answers, setAnswers] = useState<Array<number | null>>(Array(10).fill(null));
  const [error, setError] = useState("");
  const [lastResult, setLastResult] = useState<PlacementResult | null>(null);

  const placement = useQuery({
    queryKey: ["placement", token],
    queryFn: () => api.getPlacement({ token }),
    enabled: Boolean(user),
  });
  const shared = placement.data?.shared ?? false;
  const stored = placement.data?.result ?? null;
  const questions = placement.data?.questions ?? [];
  const referralCode = placement.data?.referralCode ?? user?.referralCode ?? "";
  const waText =
    `Halo! Yuk belajar Excel bareng di KEI Learning Ecosystem — ada jalur Level 1–5, ` +
    `course tematik, dan Placement Test gratis. Daftar pakai kode referral saya: ${referralCode}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(waText)}`;

  const markShared = useMutation({
    mutationFn: () => api.markReferralShared({ token }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["placement", token] });
      showToast("Terima kasih sudah membagikan! Placement Test gratis sekarang terbuka.");
    },
    onError: (e) => showToast(errText(e)),
  });

  const submit = useMutation({
    mutationFn: () =>
      api.submitPlacement({ token, answers: answers.map((a) => a ?? 0) }),
    onSuccess: (data) => {
      setLastResult(data);
      setTestOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["placement", token] });
      showToast(`Placement Test selesai. Rekomendasi awalmu: ${data.recommendedTitle}.`);
    },
    onError: (e) => setError(errText(e)),
  });

  // Setelah login dari kartu Beranda, kembali ke kartu ini supaya alurnya
  // lanjut ke langkah berikutnya (bagikan kode referral / mulai tes).
  const handledFocusRef = useRef(0);
  useEffect(() => {
    if (!isHome || !user || focusSignal === 0 || handledFocusRef.current === focusSignal) return;
    handledFocusRef.current = focusSignal;
    const timer = window.setTimeout(() => {
      document
        .getElementById("placement-test-beranda")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [isHome, user, focusSignal]);

  const answered = answers.filter((a) => a !== null).length;
  const resultTitle = lastResult?.recommendedTitle ?? stored?.recommendedTitle;
  const resultSlug = lastResult?.recommendedSlug ?? stored?.recommendedSlug;
  const resultScore = lastResult?.score ?? stored?.score;

  const handledStartRef = useRef(0);
  useEffect(() => {
    if (!isHome || !user || startSignal === 0 || handledStartRef.current === startSignal) return;
    if (placement.isPending) return; // tunggu status kunci/hasil termuat
    handledStartRef.current = startSignal;
    if (shared && !resultTitle) {
      setAnswers(Array(10).fill(null));
      setError("");
      setTestOpen(true);
    } else {
      document
        .getElementById("placement-test-beranda")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [isHome, user, startSignal, placement.isPending, shared, resultTitle]);

  return (
    <section
      id={isHome ? "placement-test-beranda" : undefined}
      className={`card placement-card${isHome ? " placement-card-home" : ""}`}
      style={isHome ? { scrollMarginTop: 84 } : undefined}
      aria-label={isHome ? "Cek Level Excel Kamu — Placement Test gratis" : "Placement Test gratis"}
    >
      <div className="placement-icon" aria-hidden>
        <ClipboardCheck size={30} />
      </div>
      <div style={{ flex: 1, minWidth: 240 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontSize: isHome ? 27 : 23 }}>
            {isHome ? "Cek Level Excel Kamu — Gratis" : "Placement Test"}
          </h2>
          {isHome ? (
            <>
              <span className="pill">PLACEMENT TEST</span>
              <span className="pill">10 SOAL</span>
              <span className="pill">GRATIS • {rupiah(0)}</span>
            </>
          ) : (
            <span className="pill">GRATIS • {rupiah(0)}</span>
          )}
          {user && !shared && !placement.isPending && (
            <span className="pill amber"><Lock size={12} style={{ verticalAlign: -2 }} /> TERKUNCI</span>
          )}
          {user && shared && <span className="pill">TERBUKA</span>}
        </div>
        <p className="sub" style={{ margin: "8px 0 0", maxWidth: 640 }}>
          {isHome
            ? "Penasaran kamu sebenarnya sudah di level berapa? Jawab 10 soal pilihan ganda " +
              "gratis, lalu dapatkan rekomendasi level awalmu — dari Level 1 sampai Level 5 — " +
              "yang tersimpan di akunmu."
            : "Belum tahu mulai dari level berapa? Jawab 10 soal pilihan ganda yang memetakan " +
              "kemampuanmu ke Level 1–5, lalu dapatkan rekomendasi level awal yang tersimpan di akunmu."}
        </p>
        {isHome && (
          <div
            style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}
            aria-label="Level yang dipetakan Placement Test"
          >
            {["Level 1 · Fundamentals", "Level 2 · Analysis", "Level 3 · Control", "Level 4 · Dashboard", "Level 5 · Automation"].map(
              (label) => (
                <span key={label} className="pill gray">{label}</span>
              ),
            )}
          </div>
        )}

        {!user ? (
          isHome ? (
            <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" className="btn primary" onClick={() => openAuth("login")}>
                <ClipboardCheck size={17} /> Coba Placement Test Gratis
              </button>
              <button type="button" className="btn outline" onClick={() => openAuth("register")}>
                Daftar Akun Gratis
              </button>
              <span className="sub" style={{ fontSize: 14 }}>
                Masuk atau daftar dulu untuk membuka tesnya, lalu bagikan kode
                referralmu ke WhatsApp dan tes langsung terbuka.
              </span>
            </div>
          ) : (
            <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <span className="sub" style={{ fontSize: 14 }}>Masuk dulu untuk membuka Placement Test gratis ini.</span>
              <button type="button" className="btn primary small" onClick={() => openAuth("login")}>
                Masuk
              </button>
              <button type="button" className="btn outline small" onClick={() => openAuth("register")}>
                Daftar Akun
              </button>
            </div>
          )
        ) : placement.isPending ? (
          <p className="sub" style={{ marginTop: 12 }}>Memuat status Placement Test…</p>
        ) : !shared ? (
          <div style={{ marginTop: 14 }}>
            <p className="sub" style={{ margin: "0 0 10px", fontSize: 14 }}>
              Tes ini gratis dan terbuka setelah kamu membagikan kode referral pribadimu
              {" "}<b style={{ color: "var(--text)" }}>{referralCode}</b> ke WhatsApp.
            </p>
            <a
              className="btn primary"
              href={waHref}
              target="_blank"
              rel="noreferrer"
              onClick={() => markShared.mutate()}
              aria-label="Bagikan kode referral ke WhatsApp untuk membuka Placement Test"
            >
              <Share2 size={17} /> Bagikan Kode Referral ke WhatsApp
            </a>
            <p className="sub" style={{ fontSize: 12.5, margin: "8px 0 0" }}>
              Setelah kamu mengetuk tombol bagikan, Placement Test langsung terbuka di akunmu.
            </p>
          </div>
        ) : resultTitle && resultSlug ? (
          <div style={{ marginTop: 14 }}>
            <div className="form-ok" style={{ margin: 0 }}>
              Rekomendasi level awalmu: <b>{resultTitle}</b>
              {resultScore !== undefined && <> — skor {resultScore}%</>}
              {stored && !lastResult && <> • {fmtDate(stored.updatedAt)}</>}
            </div>
            {lastResult && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                {lastResult.perLevel.map((pl) => (
                  <span key={pl.level} className={`pill${pl.correct === pl.total ? "" : " gray"}`}>
                    Level {pl.level}: {pl.correct}/{pl.total} benar
                  </span>
                ))}
              </div>
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
              <button type="button" className="btn primary small"
                onClick={() => onOpenCourseSlug(resultSlug)}
                aria-label={`Lihat course rekomendasi ${resultTitle}`}>
                Lihat Course Rekomendasi
              </button>
              <button type="button" className="btn outline small"
                onClick={() => { setAnswers(Array(10).fill(null)); setError(""); setTestOpen(true); }}>
                Ulangi Placement Test
              </button>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <span className="sub" style={{ fontSize: 14 }}>
              Kode referralmu sudah dibagikan, tesnya sudah terbuka. Semangat!
            </span>
            <button type="button" className={`btn primary${isHome ? "" : " small"}`}
              onClick={() => { setAnswers(Array(10).fill(null)); setError(""); setTestOpen(true); }}>
              {isHome ? "Mulai Tes Sekarang" : "Mulai Placement Test"}
            </button>
          </div>
        )}
      </div>

      {testOpen && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Placement Test KEI">
          <div className="modal-box">
            <div className="modal-head">
              <h2>Placement Test</h2>
              <button type="button" className="close-btn" aria-label="Tutup Placement Test"
                onClick={() => setTestOpen(false)}>
                <X size={19} />
              </button>
            </div>
            <p className="sub" style={{ marginTop: 0 }}>
              10 soal dari Level 1 sampai Level 5. Jawab apa adanya, ya — hasilnya menentukan
              rekomendasi level awalmu.
            </p>
            {questions.length === 0 ? (
              <p className="sub">Memuat soal…</p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (answered < questions.length) {
                    setError(`Jawab semua soal dulu (${answered}/${questions.length} terjawab).`);
                    return;
                  }
                  setError("");
                  submit.mutate();
                }}
              >
                {questions.map((q, qi) => (
                  <fieldset key={qi} className="quiz-q" style={{ border: "1px solid var(--border)" }}>
                    <legend className="q-text" style={{ float: "left", width: "100%" }}>
                      {qi + 1}. {q.q}{" "}
                      <span className="pill gray">Level {q.level}</span>
                    </legend>
                    <div style={{ clear: "both" }}>
                      {q.options.map((opt, oi) => (
                        <label key={oi} className="quiz-opt">
                          <input
                            type="radio"
                            name={`placement-${qi}`}
                            checked={answers[qi] === oi}
                            onChange={() =>
                              setAnswers((prev) => prev.map((a, i) => (i === qi ? oi : a)))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
                {error && <div className="form-error" role="alert">{error}</div>}
                <button type="submit" className="btn primary" style={{ width: "100%" }}
                  disabled={submit.isPending}>
                  {submit.isPending
                    ? "Menilai jawaban…"
                    : `Lihat Rekomendasi Level (${answered}/${questions.length} terjawab)`}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- jalur course: Excel / Spreadsheet / Word ----------

type LearningTrack = "excel" | "spreadsheet" | "word";

const LEARNING_TRACKS: Array<{
  id: LearningTrack;
  label: string;
  note: string;
  icon: ReactNode;
}> = [
  { id: "excel", label: "Excel", note: "Level 1–5", icon: <BarChart3 size={18} /> },
  { id: "spreadsheet", label: "Spreadsheet", note: "Segera hadir", icon: <FileSpreadsheet size={18} /> },
  { id: "word", label: "Word", note: "Segera hadir", icon: <FileText size={18} /> },
];

function courseTrack(course: Course): LearningTrack {
  if (course.level.startsWith("SPREADSHEET") || course.slug === "spreadsheet-google-sheets")
    return "spreadsheet";
  if (course.level.startsWith("WORD") || course.slug === "word-microsoft-word") return "word";
  return "excel";
}

// Course Spreadsheet & Word punya 3 tingkat: Dasar (4 materi), Menengah (3),
// Lanjutan (3). Materi tersimpan berurutan, jadi tingkat ditentukan posisinya.
const COURSE_TIERS = [
  { label: "Dasar", from: 0, to: 4 },
  { label: "Menengah", from: 4, to: 7 },
  { label: "Lanjutan", from: 7, to: 10 },
] as const;

function TieredLessonList({
  course, onToggle,
}: {
  course: Course;
  onToggle?: (lessonId: number, done: boolean) => void;
}) {
  return (
    <div>
      {COURSE_TIERS.map((tier) => {
        const lessons = course.lessons.slice(tier.from, tier.to);
        if (lessons.length === 0) return null;
        return (
          <div key={tier.label} style={{ marginTop: 14 }}>
            <span className="pill">{tier.label}</span>
            <span className="sub" style={{ fontSize: 12.5, marginLeft: 8 }}>
              {lessons.length} materi
            </span>
            <div>
              {lessons.map((l, i) => (
                <div key={l.id} className="lesson-row">
                  {course.enrolled && onToggle ? (
                    <input
                      type="checkbox"
                      checked={l.done}
                      aria-label={`Tandai materi selesai: ${l.title}`}
                      onChange={(e) => onToggle(l.id, e.target.checked)}
                    />
                  ) : (
                    <span className="pill gray">{tier.from + i + 1}</span>
                  )}
                  <span
                    style={{
                      textDecoration: l.done ? "line-through" : "none",
                      color: l.done ? "var(--dim)" : "inherit",
                    }}
                  >
                    {l.title}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LearningPage({
  token, user, openAuth, search, showToast, initialCourseId = null, onInitialCourseConsumed,
}: {
  token: string;
  user: User | null;
  openAuth: (t: "login" | "register") => void;
  search: string;
  showToast: (m: string) => void;
  // Course yang langsung dibuka saat masuk dari rekomendasi Placement Test Beranda.
  initialCourseId?: number | null;
  onInitialCourseConsumed?: () => void;
}) {
  const queryClient = useQueryClient();
  const [track, setTrack] = useState<LearningTrack>("excel");
  const [openCourseId, setOpenCourseId] = useState<number | null>(initialCourseId);

  useEffect(() => {
    if (initialCourseId !== null) onInitialCourseConsumed?.();
    // Hanya sekali saat halaman dibuka dari Beranda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [editCourse, setEditCourse] = useState<Course | null>(null);
  const [addingCourse, setAddingCourse] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Course | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const isAdmin = user?.role === "admin";
  const catalog = useQuery({ queryKey: ["catalog", token], queryFn: () => api.getCatalog({ token }) });
  const courses = useMemo(() => {
    const all = catalog.data?.courses ?? [];
    const q = search.trim().toLowerCase();
    return q ? all.filter((c) => `${c.title} ${c.tagline} ${c.level}`.toLowerCase().includes(q)) : all;
  }, [catalog.data, search]);
  const searching = search.trim().length > 0;
  const byTrack = (t: LearningTrack) => courses.filter((c) => courseTrack(c) === t);
  const visibleTracks = searching
    ? LEARNING_TRACKS.filter((t) => byTrack(t.id).length > 0)
    : LEARNING_TRACKS.filter((t) => t.id === track);
  const openCourse = (catalog.data?.courses ?? []).find((c) => c.id === openCourseId) ?? null;
  const pendingOrders = (catalog.data?.orders ?? []).filter((o) => o.status !== "lunas");

  const confirm = useMutation({
    mutationFn: (orderId: number) => api.confirmPayment({ token, orderId }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(
        res.cashbackCoins > 0
          ? `Pembayaran terkonfirmasi, kursusmu aktif. Cashback ${res.cashbackCoins.toLocaleString("id-ID")} koin masuk ke saldo kamu!`
          : "Pembayaran terkonfirmasi. Kursusmu sudah aktif, selamat belajar!",
      );
    },
    onError: (e) => showToast(errText(e)),
  });

  const deleteCourse = useMutation({
    mutationFn: (courseId: number) => api.deleteCourse({ token, courseId }),
    onSuccess: () => {
      setDeleteTarget(null);
      void queryClient.invalidateQueries();
      showToast("Kursus berhasil dihapus.");
    },
    onError: (e) => showToast(errText(e)),
  });

  const resetCourses = useMutation({
    mutationFn: () => api.resetCourses({ token }),
    onSuccess: () => {
      setResetOpen(false);
      void queryClient.invalidateQueries();
      showToast("Katalog Learning dikembalikan ke kursus bawaan KEI.");
    },
    onError: (e) => showToast(errText(e)),
  });

  const cardProps = {
    isAdmin,
    onOpen: (course: Course) => setOpenCourseId(course.id),
    onEdit: setEditCourse,
    onDelete: setDeleteTarget,
  };

  const renderExcelTrack = (trackCourses: Course[]) => {
    const jalur = trackCourses.filter((c) => /^LEVEL [1-5]/.test(c.level));
    const paket = trackCourses.filter((c) => c.level === "PAKET KURSUS INTI");
    const tematik = trackCourses.filter((c) => c.level === "TEMATIK");
    const lainnya = trackCourses.filter(
      (c) => !/^LEVEL [1-5]/.test(c.level) && c.level !== "PAKET KURSUS INTI" && c.level !== "TEMATIK",
    );
    return (
      <section aria-label="Jalur Excel">
        <div className="section-head">
          <h2>Excel</h2>
          <p>
            Kurikulum Excel 2027: Level 1–4 kursus inti, Level 5 e-course lanjutan,
            Paket Level 1–4, dan course tematik/profesi di Level 5.
          </p>
        </div>

        {!searching && (
          <PlacementCard
            token={token}
            user={user}
            openAuth={openAuth}
            showToast={showToast}
            onOpenCourseSlug={(slug) => {
              const target = (catalog.data?.courses ?? []).find((c) => c.slug === slug);
              if (target) setOpenCourseId(target.id);
              else showToast("Course rekomendasi belum ditemukan di katalog.");
            }}
          />
        )}

        {jalur.length > 0 && (
          <section aria-label="Jalur belajar 5 level">
            <div className="section-head">
              <h3>Jalur Belajar 5 Level</h3>
              <p>
                Level 1–4 adalah kursus inti, Level 5 adalah e-course lanjutan.
                Naik level bertahap dari data mentah sampai laporan otomatis.
              </p>
            </div>
            <div className="grid" style={{ marginTop: 0 }}>
              {jalur.map((c) => (
                <CourseCard key={c.id} course={c} {...cardProps} />
              ))}
            </div>
          </section>
        )}

        {paket.map((c) => (
          <section key={c.id} aria-label="Paket Level 1 sampai 4" style={{ marginTop: 26 }}>
            <CourseCard course={c} wide {...cardProps} />
          </section>
        ))}

        {tematik.length > 0 && (
          <section aria-label="Course tematik di Level 5">
            <div className="section-head">
              <h3>Tematik di Level 5</h3>
              <p>
                Course tematik/profesi untuk pendalaman di Level 5, sesuai bidang kerja
                dan kebutuhan datamu.
              </p>
            </div>
            <div className="grid" style={{ marginTop: 0 }}>
              {tematik.map((c) => (
                <CourseCard key={c.id} course={c} {...cardProps} />
              ))}
            </div>
          </section>
        )}

        {lainnya.length > 0 && (
          <section aria-label="Kursus lainnya">
            <div className="section-head">
              <h3>Kursus Lainnya</h3>
              <p>Course tambahan dari KEI Learning di luar jalur level dan tematik.</p>
            </div>
            <div className="grid" style={{ marginTop: 0 }}>
              {lainnya.map((c) => (
                <CourseCard key={c.id} course={c} {...cardProps} />
              ))}
            </div>
          </section>
        )}

        {!searching && (
          <section className="card" style={{ marginTop: 30 }} aria-label="Syarat teknis belajar Excel">
            <b style={{ fontFamily: "Archivo, sans-serif", display: "flex", alignItems: "center", gap: 8, fontSize: 17 }}>
              <Info size={19} aria-hidden /> Syarat Teknis Excel
            </b>
            <ul className="sub" style={{ lineHeight: 1.65, paddingLeft: 20, margin: "10px 0 0", fontSize: 14.5 }}>
              <li>
                Gunakan <b style={{ color: "var(--text)" }}>Excel 365 atau 2021</b> — XLOOKUP di
                Level 4 dan Dynamic Array di Level 5 membutuhkan versi ini (INDEX-MATCH bisa
                menjadi alternatif).
              </li>
              <li>
                Pengguna <b style={{ color: "var(--text)" }}>Mac</b> fiturnya lebih terbatas:
                Power Query dan VBA tidak selengkap di Windows.
              </li>
              <li>
                File Macro <b style={{ color: "var(--text)" }}>.xlsm</b> sering diblokir kantor,
                jadi perhatikan kebijakan IT tempatmu bekerja.
              </li>
            </ul>
          </section>
        )}
      </section>
    );
  };

  const renderTieredTrack = (
    title: string,
    platform: string,
    trackCourses: Course[],
  ) => (
    <section aria-label={`Jalur ${title}`}>
      <div className="section-head">
        <h2>{title}</h2>
        <p>
          Course {title} dengan platform {platform}, tersusun dalam 3 tingkat —
          Dasar, Menengah, dan Lanjutan — dengan total 10 materi. Statusnya{" "}
          <b style={{ color: "var(--text)" }}>segera hadir</b>: deskripsi dan daftar
          materinya sudah bisa kamu lihat, tapi harganya belum ditentukan jadi
          belum bisa dibeli.
        </p>
      </div>
      {trackCourses.map((c) => (
        <div key={c.id} style={{ marginTop: 18 }}>
          <CourseCard course={c} wide {...cardProps} />
          {c.lessons.length > 0 && (
            <section
              className="card"
              style={{ marginTop: 18 }}
              aria-label={`Daftar materi ${c.title}`}
            >
              <b style={{ fontFamily: "Archivo, sans-serif", fontSize: 17 }}>
                Materi {title} ({c.lessons.length})
              </b>
              <TieredLessonList course={c} />
              {c.price === null && (
                <div className="form-ok" style={{ marginBottom: 0 }}>
                  Course {title} ini segera hadir. Pantau terus halaman Learning, ya —
                  begitu harganya ditentukan, course ini bisa langsung dibeli di sini.
                </div>
              )}
            </section>
          )}
        </div>
      ))}
      {trackCourses.length === 0 && (
        <div className="card empty">
          <b>Belum ada course {title}</b>
          Course {title} sedang disiapkan KEI.
        </div>
      )}
    </section>
  );

  return (
    <main className="page">
      <div className="eyebrow">Learning Center</div>
      <h1 className="title">Tiga jalur belajar: Excel, Spreadsheet, dan Word.</h1>
      <p className="sub">
        Jalur Excel Level 1–5 sudah bisa diikuti sekarang. Jalur Spreadsheet
        (Google Sheets) dan Word (Microsoft Word) segera hadir — lihat dulu
        deskripsi dan daftar materinya di tab masing-masing.
      </p>

      <div className="admin-tabs" role="tablist" aria-label="Pilih jalur course" style={{ marginTop: 22 }}>
        {LEARNING_TRACKS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={track === t.id}
            aria-label={`Jalur ${t.label}`}
            className={track === t.id ? "active" : ""}
            onClick={() => setTrack(t.id)}
          >
            {t.icon} {t.label}
            <small style={{ fontWeight: 700, opacity: 0.75 }}>{t.note}</small>
          </button>
        ))}
      </div>

      {isAdmin && (
        <div
          className="card"
          style={{
            marginTop: 18,
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            background: "var(--mint)",
          }}
        >
          <span className="pill">Admin</span>
          <b style={{ fontFamily: "Archivo, sans-serif", flex: 1, minWidth: 180 }}>
            Kelola katalog Learning
          </b>
          <button type="button" className="btn primary small" onClick={() => setAddingCourse(true)}>
            <Plus size={16} /> Tambah Course
          </button>
          <button type="button" className="btn outline small" onClick={() => setResetOpen(true)}>
            <RotateCcw size={16} /> Reset ke Default
          </button>
        </div>
      )}

      {pendingOrders.length > 0 && (
        <div className="card" style={{ marginTop: 20, borderColor: "#f3d29a", background: "#fffaf0" }}>
          <b style={{ fontFamily: "Archivo, sans-serif" }}>Menunggu pembayaran</b>
          {pendingOrders.map((o) => (
            <div key={o.id} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
              <span style={{ flex: 1, minWidth: 200 }}>
                {o.courseTitle} — <b>{rupiah(o.amount)}</b>
                {o.discount > 0 && <span className="sub"> (diskon {rupiah(o.discount)} via {o.voucherCode})</span>}
                {o.cashbackCoins > 0 && (
                  <span style={{ display: "block", color: "var(--accent-dark)", fontWeight: 700, fontSize: 13.5, marginTop: 2 }}>
                    Cashback {o.cashbackCoins.toLocaleString("id-ID")} koin (10%) masuk saldo
                    setelah pembayaran terkonfirmasi
                  </span>
                )}
              </span>
              <button type="button" className="btn primary small" disabled={confirm.isPending}
                onClick={() => confirm.mutate(o.id)} aria-label={`Konfirmasi pembayaran ${o.courseTitle}`}>
                Saya Sudah Membayar
              </button>
            </div>
          ))}
          <p className="sub" style={{ fontSize: 12.5, marginBottom: 0 }}>
            Pembayaran via transfer manual ke KEI Learning. Setelah transfer, tekan tombol di atas
            untuk mengaktifkan kursusmu.
          </p>
        </div>
      )}

      {catalog.isPending ? (
        <p className="sub" style={{ marginTop: 24 }}>Memuat katalog kursus…</p>
      ) : courses.length === 0 ? (
        <div className="card empty" style={{ marginTop: 22 }}>
          <b>Tidak ada kursus yang cocok</b>
          Coba kata kunci pencarian lain.
        </div>
      ) : (
        visibleTracks.map((t) =>
          t.id === "excel" ? (
            <div key={t.id}>{renderExcelTrack(byTrack("excel"))}</div>
          ) : t.id === "spreadsheet" ? (
            <div key={t.id}>
              {renderTieredTrack("Spreadsheet", "Google Sheets", byTrack("spreadsheet"))}
            </div>
          ) : (
            <div key={t.id}>
              {renderTieredTrack("Word", "Microsoft Word", byTrack("word"))}
            </div>
          ),
        )
      )}

      {(catalog.data?.orders ?? []).length > 0 && (
        <>
          <h2 style={{ marginTop: 36, fontSize: 22 }}>Riwayat pembelianku</h2>
          <div className="table-wrap">
            <table className="plain">
              <thead><tr><th>Kursus</th><th>Tanggal</th><th>Total</th><th>Cashback</th><th>Status</th></tr></thead>
              <tbody>
                {(catalog.data?.orders ?? []).map((o) => (
                  <tr key={o.id}>
                    <td><b>{o.courseTitle}</b>{o.voucherCode && <><br /><small className="sub">Voucher {o.voucherCode}</small></>}</td>
                    <td>{fmtDate(o.createdAt)}</td>
                    <td>{rupiah(o.amount)}</td>
                    <td>
                      {o.cashbackCoins > 0 ? (
                        <b style={{ color: "var(--accent-dark)" }}>
                          {o.status === "lunas" ? "+" : ""}
                          {o.cashbackCoins.toLocaleString("id-ID")} koin
                        </b>
                      ) : (
                        <span className="sub">—</span>
                      )}
                      {o.cashbackCoins > 0 && o.status !== "lunas" && (
                        <><br /><small className="sub">setelah lunas</small></>
                      )}
                    </td>
                    <td>
                      <span className={`pill${o.status === "lunas" ? "" : " amber"}`}>
                        {o.status === "lunas" ? "LUNAS" : "MENUNGGU PEMBAYARAN"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {openCourse && (
        <CourseModal
          course={openCourse}
          token={token}
          user={user}
          openAuth={openAuth}
          close={() => setOpenCourseId(null)}
          showToast={showToast}
        />
      )}

      {(addingCourse || editCourse) && (
        <CourseFormModal
          key={editCourse ? `edit-${editCourse.id}` : "add"}
          course={editCourse}
          token={token}
          close={() => {
            setAddingCourse(false);
            setEditCourse(null);
          }}
          showToast={showToast}
        />
      )}

      {deleteTarget && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label={`Hapus course ${deleteTarget.title}`}>
          <div className="modal-box">
            <div className="modal-head">
              <h2>Hapus course ini?</h2>
              <button type="button" className="close-btn" aria-label="Tutup" onClick={() => setDeleteTarget(null)}>
                <X size={19} />
              </button>
            </div>
            <p className="sub">
              <b>{deleteTarget.title}</b> beserta materi, enrollment, progres, dan order terkait
              akan dihapus permanen dari katalog Learning.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
              <button type="button" className="btn danger-soft" disabled={deleteCourse.isPending}
                onClick={() => deleteCourse.mutate(deleteTarget.id)}
                aria-label={`Ya, hapus course ${deleteTarget.title}`}>
                <Trash2 size={16} /> {deleteCourse.isPending ? "Menghapus…" : "Ya, Hapus Course"}
              </button>
              <button type="button" className="btn outline" onClick={() => setDeleteTarget(null)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {resetOpen && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Reset katalog Learning ke default">
          <div className="modal-box">
            <div className="modal-head">
              <h2>Reset ke default?</h2>
              <button type="button" className="close-btn" aria-label="Tutup" onClick={() => setResetOpen(false)}>
                <X size={19} />
              </button>
            </div>
            <p className="sub">
              Katalog Learning akan dikembalikan ke katalog bawaan KEI (jalur Excel Level 1–5, Paket Level 1–4, tematik, Spreadsheet, dan Word). Editan pada kursus bawaan
              dipulihkan, dan kursus tambahan yang pernah ditambah admin akan dihapus.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
              <button type="button" className="btn primary" disabled={resetCourses.isPending}
                onClick={() => resetCourses.mutate()} aria-label="Ya, reset katalog ke default">
                <RotateCcw size={16} /> {resetCourses.isPending ? "Mereset…" : "Ya, Reset ke Default"}
              </button>
              <button type="button" className="btn outline" onClick={() => setResetOpen(false)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

const COURSE_LEVELS = [
  "LEVEL 1 · FUNDAMENTALS",
  "LEVEL 2 · ANALYSIS",
  "LEVEL 3 · CONTROL",
  "LEVEL 4 · DASHBOARD",
  "LEVEL 5 · AUTOMATION",
  "TEMATIK",
  "PAKET KURSUS INTI",
  "SPREADSHEET · GOOGLE SHEETS",
  "WORD · MICROSOFT WORD",
] as const;
type CourseLevel = (typeof COURSE_LEVELS)[number];

function CourseFormModal({
  course, token, close, showToast,
}: {
  course: Course | null;
  token: string;
  close: () => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(course?.title ?? "");
  const [level, setLevel] = useState<CourseLevel>(
    COURSE_LEVELS.includes(course?.level as CourseLevel) ? (course?.level as CourseLevel) : "LEVEL 1 · FUNDAMENTALS",
  );
  const [tagline, setTagline] = useState(course?.tagline ?? "");
  const [description, setDescription] = useState(course?.description ?? "");
  const [price, setPrice] = useState(course?.price === null || course === null ? "" : String(course.price));
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const parsedPrice = price.trim() === "" ? null : Number(price.replace(/[^0-9]/g, ""));
      const payload = { token, title: title.trim(), level, tagline: tagline.trim(), description: description.trim(), price: parsedPrice };
      return course
        ? await api.updateCourse({ ...payload, courseId: course.id })
        : await api.createCourse(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast(course ? `Course ${title.trim()} berhasil diperbarui.` : `Course ${title.trim()} berhasil ditambahkan.`);
      close();
    },
    onError: (e) => setError(errText(e)),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) { setError("Judul kursus minimal 2 karakter."); return; }
    if (!description.trim()) { setError("Isi deskripsi kursus."); return; }
    if (price.trim() !== "" && Number.isNaN(Number(price.replace(/[^0-9]/g, "")))) {
      setError("Harga harus berupa angka.");
      return;
    }
    setError("");
    save.mutate();
  };

  return (
    <div className="modal-back" role="dialog" aria-modal="true"
      aria-label={course ? `Edit course ${course.title}` : "Tambah course baru"}>
      <div className="modal-box">
        <div className="modal-head">
          <h2>{course ? "Edit Course" : "Tambah Course"}</h2>
          <button type="button" className="close-btn" aria-label="Tutup form course" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <p className="sub" style={{ marginTop: 0 }}>
          Perubahan langsung tersimpan di katalog Learning dan terlihat oleh semua pengunjung.
        </p>
        <form onSubmit={onSubmit}>
          <label className="flabel" htmlFor="course-title">Judul course</label>
          <input id="course-title" className="field" value={title} {...FIELDS.createCourse.title} required
            onChange={(e) => setTitle(e.target.value)} placeholder="Mis. Excel Fundamentals & Data Cleaning" />
          <label className="flabel" htmlFor="course-level">Level</label>
          <select id="course-level" className="field" value={level}
            onChange={(e) => setLevel(e.target.value as CourseLevel)}>
            {COURSE_LEVELS.map((l) => (
              <option key={l} value={l}>{l}</option>
            ))}
          </select>
          <label className="flabel" htmlFor="course-tagline">Tagline singkat</label>
          <input id="course-tagline" className="field" value={tagline} {...FIELDS.createCourse.tagline}
            onChange={(e) => setTagline(e.target.value)} placeholder="Mis. Formula, data preparation & case" />
          <label className="flabel" htmlFor="course-description">Deskripsi</label>
          <textarea id="course-description" className="field" value={description}
            {...FIELDS.createCourse.description} required rows={4}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan isi dan manfaat course ini…" />
          <label className="flabel" htmlFor="course-price">Harga (Rp) — kosongkan untuk “Segera hadir”</label>
          <input id="course-price" className="field" value={price} inputMode="numeric"
            onChange={(e) => setPrice(e.target.value)} placeholder="Mis. 35000" />
          {error && <div className="form-error" role="alert">{error}</div>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="submit" className="btn primary" disabled={save.isPending}>
              {save.isPending ? "Menyimpan…" : course ? "Simpan Perubahan" : "Tambah Course"}
            </button>
            <button type="button" className="btn outline" onClick={close}>Batal</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CourseModal({
  course, token, user, openAuth, close, showToast,
}: {
  course: Course;
  token: string;
  user: User | null;
  openAuth: (t: "login" | "register") => void;
  close: () => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [voucherCode, setVoucherCode] = useState("");
  const [error, setError] = useState("");
  const [order, setOrder] = useState<{
    orderId: number;
    amount: number;
    discount: number;
    cashbackCoins: number;
  } | null>(null);

  const checkout = useMutation({
    mutationFn: () => api.checkout({ token, courseId: course.id, voucherCode }),
    onSuccess: (data) => {
      setOrder(data);
      void queryClient.invalidateQueries();
    },
    onError: (e) => setError(errText(e)),
  });
  const confirm = useMutation({
    mutationFn: (orderId: number) => api.confirmPayment({ token, orderId }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(
        res.cashbackCoins > 0
          ? `Kursus ${course.title} aktif. Cashback ${res.cashbackCoins.toLocaleString("id-ID")} koin masuk ke saldo kamu!`
          : `Kursus ${course.title} aktif. Selamat belajar!`,
      );
      close();
    },
    onError: (e) => setError(errText(e)),
  });
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label={`Detail kursus ${course.title}`}>
      <div className="modal-box">
        <div className="modal-head">
          <h2>{course.title}</h2>
          <button type="button" className="close-btn" aria-label="Tutup detail kursus" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <img
          src={courseCover(course).src}
          alt={courseCover(course).alt}
          style={{ width: "100%", height: 190, objectFit: "cover", borderRadius: 14, marginBottom: 14 }}
        />
        <span className="pill">{course.level}</span>
        <p className="sub">{course.description}</p>
        {/* Modal berhenti di baris meta ini (mis. "… • 10 materi • Kursus
            inti"): daftar judul materi sengaja tidak ditampilkan di modal
            detail, untuk semua course. Jumlah materi tetap terlihat di
            baris meta tersebut. */}
        <p className="sub" style={{ fontSize: 13.5 }}>{course.tagline}</p>

        {error && <div className="form-error" role="alert">{error}</div>}

        {course.price === null ? (
          <div className="form-ok">Course ini segera hadir dan belum bisa dibeli karena harganya belum ditentukan. Pantau terus halaman Learning, ya.</div>
        ) : course.enrolled ? (
          <p className="sub" style={{ fontSize: 13.5 }}>
            Kursus ini sudah aktif di akunmu
            {course.lessons.length > 0
              ? ` — progresmu ${course.doneCount} dari ${course.lessons.length} materi selesai.`
              : "."}
          </p>
        ) : order ? (
          <div className="card" style={{ background: "#fffaf0", borderColor: "#f3d29a", marginTop: 14 }}>
            <b style={{ fontFamily: "Archivo, sans-serif" }}>Selesaikan pembayaran</b>
            <p className="sub" style={{ fontSize: 14 }}>
              Total bayar <b>{rupiah(order.amount)}</b>
              {order.discount > 0 && <> (sudah termasuk diskon voucher {rupiah(order.discount)})</>}.
              Transfer manual ke KEI Learning, lalu konfirmasi di bawah ini untuk mengaktifkan kursus.
              {order.cashbackCoins > 0 && (
                <>
                  {" "}Setelah terkonfirmasi, kamu mendapat{" "}
                  <b style={{ color: "var(--accent-dark)" }}>
                    cashback {order.cashbackCoins.toLocaleString("id-ID")} koin (10%)
                  </b>{" "}
                  ke saldo koinmu.
                </>
              )}
            </p>
            <button type="button" className="btn primary" style={{ width: "100%" }}
              disabled={confirm.isPending} onClick={() => confirm.mutate(order.orderId)}>
              {confirm.isPending ? "Memproses…" : "Saya Sudah Membayar"}
            </button>
          </div>
        ) : user ? (
          <div style={{ marginTop: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span className="sub">Harga kursus</span>
              <span className="price">{rupiah(course.price)}</span>
            </div>
            {cashbackFromRupiah(course.price) > 0 && (
              <p className="sub" style={{ fontSize: 13.5, margin: "0 0 10px" }}>
                Setiap pembelian dapat{" "}
                <b style={{ color: "var(--accent-dark)" }}>cashback 10% jadi koin</b> (
                {cashbackFromRupiah(course.price).toLocaleString("id-ID")} koin dari harga
                ini; bila memakai voucher, dihitung dari total bayar) — masuk saldo setelah
                pembayaran lunas.
              </p>
            )}
            <label className="flabel" htmlFor="checkout-voucher">Kode voucher (opsional, klaim dulu di menu Voucher &amp; Referral)</label>
            <input id="checkout-voucher" className="field" value={voucherCode} {...FIELDS.checkout.voucherCode}
              onChange={(e) => setVoucherCode(e.target.value)} placeholder="Mis. KEI-WELCOME20" />
            <button type="button" className="btn primary" style={{ width: "100%" }}
              disabled={checkout.isPending} onClick={() => { setError(""); checkout.mutate(); }}>
              <ShoppingCart size={17} /> {checkout.isPending ? "Memproses…" : "Checkout Sekarang"}
            </button>
          </div>
        ) : (
          <div style={{ marginTop: 16, display: "grid", gap: 8 }}>
            <p className="sub" style={{ margin: 0, fontSize: 14 }}>
              Masuk atau daftar dulu untuk membeli kursus dan menyimpan progres belajarmu.
            </p>
            <button type="button" className="btn primary" onClick={() => { close(); openAuth("register"); }}>
              Daftar &amp; Beli {rupiah(course.price)}
            </button>
            <button type="button" className="btn outline" onClick={() => { close(); openAuth("login"); }}>
              Sudah Punya Akun, Masuk
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- community ----------

// Menu titik tiga (⋯) di tiap postingan dan komentar komunitas: berisi
// opsi Laporkan untuk semua pengguna, plus Hapus yang hanya tampil bagi
// pemilik konten itu sendiri dan admin (ditegakkan juga di server).
function ContentActionsMenu({
  menuLabel, canDelete, deleteLabel, reportLabel, onDelete, onReport,
}: {
  menuLabel: string;
  canDelete: boolean;
  deleteLabel: string;
  reportLabel: string;
  onDelete: () => void;
  onReport: () => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="content-menu-wrap" ref={wrapRef}>
      <button
        type="button"
        className="content-menu-btn"
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreHorizontal size={18} />
      </button>
      {open && (
        <div className="content-menu" role="menu" aria-label={menuLabel}>
          <button
            type="button"
            role="menuitem"
            aria-label={reportLabel}
            onClick={() => { setOpen(false); onReport(); }}
          >
            <Flag size={15} /> Laporkan
          </button>
          {canDelete && (
            <button
              type="button"
              role="menuitem"
              className="danger"
              aria-label={deleteLabel}
              onClick={() => { setOpen(false); onDelete(); }}
            >
              <Trash2 size={15} /> Hapus
            </button>
          )}
        </div>
      )}
    </div>
  );
}

type ReportTarget = {
  targetType: "post" | "comment";
  targetId: number;
  authorName: string;
  body: string;
};

function CommunityPage({
  token, user, me, showToast,
}: {
  token: string;
  user: User;
  me: Me | undefined;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [commentDraft, setCommentDraft] = useState<Record<number, string>>({});
  const [giftTarget, setGiftTarget] = useState<{ id: number; name: string; role: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [reportError, setReportError] = useState("");
  const feed = useQuery({ queryKey: ["community", token], queryFn: () => api.community({ token }) });

  const invalidate = () => void queryClient.invalidateQueries();
  const create = useMutation({
    mutationFn: () => api.createPost({ token, body }),
    onSuccess: () => { setBody(""); invalidate(); showToast("Posting berhasil diterbitkan."); },
    onError: (e) => setError(errText(e)),
  });
  const like = useMutation({
    mutationFn: (postId: number) => api.toggleLike({ token, postId }),
    onSuccess: invalidate,
    onError: (e) => showToast(errText(e)),
  });
  const comment = useMutation({
    mutationFn: (v: { postId: number; body: string }) => api.addComment({ token, ...v }),
    onSuccess: (_d, v) => {
      setCommentDraft((d) => ({ ...d, [v.postId]: "" }));
      invalidate();
    },
    onError: (e) => showToast(errText(e)),
  });
  const remove = useMutation({
    mutationFn: (postId: number) => api.deletePost({ token, postId }),
    onSuccess: () => { invalidate(); showToast("Posting dihapus."); },
    onError: (e) => showToast(errText(e)),
  });
  const removeComment = useMutation({
    mutationFn: (commentId: number) => api.deleteComment({ token, commentId }),
    onSuccess: () => { invalidate(); showToast("Komentar dihapus."); },
    onError: (e) => showToast(errText(e)),
  });
  const report = useMutation({
    mutationFn: (v: { targetType: "post" | "comment"; targetId: number; reason: string }) =>
      api.reportContent({ token, ...v }),
    onSuccess: (res) => {
      setReportTarget(null);
      setReportReason("");
      setReportError("");
      invalidate();
      showToast(res.message);
    },
    onError: (e) => setReportError(errText(e)),
  });
  const openReport = (target: ReportTarget) => {
    setReportReason("");
    setReportError("");
    setReportTarget(target);
  };

  return (
    <main className="page">
      <div className="eyebrow">KEI Community</div>
      <h1 className="title">Ruang belajar bersama.</h1>
      <p className="sub">Diskusi, berbagi ilmu, mencari mentor, mini project dan networking.</p>
      <div className="grid4">
        <div className="card"><div className="stat-num">{(me?.memberCount ?? 0).toLocaleString("id-ID")}</div><small className="sub">Member terdaftar</small></div>
        <div className="card"><div className="stat-num">{(me?.mentorCount ?? 0).toLocaleString("id-ID")}</div><small className="sub">Mentor &amp; admin</small></div>
        <div className="card"><div className="stat-num">{(me?.postCount ?? 0).toLocaleString("id-ID")}</div><small className="sub">Posting komunitas</small></div>
        <div className="card"><div className="stat-num">{user.points.toLocaleString("id-ID")}</div><small className="sub">Points kamu</small></div>
      </div>

      <div className="card" style={{ marginTop: 20 }}>
        <div className="post-box">
          <div className="avatar" aria-hidden>{initials(user.name)}</div>
          <div style={{ flex: 1 }}>
            <label className="flabel" htmlFor="post-body">Posting ke komunitas sebagai {user.name}</label>
            <textarea id="post-body" value={body} {...FIELDS.createPost.body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Bagikan pertanyaan, tips Excel, atau ide project…" />
            {error && <div className="form-error" role="alert">{error}</div>}
            <div style={{ textAlign: "right", marginTop: 8 }}>
              <button type="button" className="btn primary" disabled={create.isPending}
                onClick={() => {
                  if (!body.trim()) { setError("Tulis posting terlebih dahulu."); return; }
                  setError("");
                  create.mutate();
                }}>
                <Send size={16} /> {create.isPending ? "Menerbitkan…" : "Post ke Community"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {feed.isPending ? (
        <p className="sub" style={{ marginTop: 20 }}>Memuat feed komunitas…</p>
      ) : (feed.data?.posts ?? []).length === 0 ? (
        <div className="card empty" style={{ marginTop: 16 }}>
          <b>Belum ada posting</b>
          Jadilah yang pertama membuka diskusi di komunitas KEI.
        </div>
      ) : (
        <div style={{ marginTop: 6 }}>
          {(feed.data?.posts ?? []).map((p) => (
            <article key={p.id} className="feed-item">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div className="meta">
                  <div className="avatar" aria-hidden>{initials(p.authorName)}</div>
                  <div>
                    <b>{p.authorName}</b>{p.authorVerified ? <> <VerifiedBadge /></> : null} <span className="pill">{roleLabel(p.authorRole)}</span>
                    <br /><small>{fmtDateTime(p.createdAt)}</small>
                  </div>
                </div>
                <ContentActionsMenu
                  menuLabel={`Menu tindakan posting ${p.authorName}`}
                  canDelete={p.authorId === user.id || user.role === "admin"}
                  deleteLabel={`Hapus posting ${p.authorName}`}
                  reportLabel={`Laporkan posting ${p.authorName}`}
                  onDelete={() => remove.mutate(p.id)}
                  onReport={() =>
                    openReport({ targetType: "post", targetId: p.id, authorName: p.authorName, body: p.body })
                  }
                />
              </div>
              <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{p.body}</p>
              <div className="feed-actions">
                <button type="button" className={p.likedByMe ? "liked" : ""}
                  onClick={() => like.mutate(p.id)}
                  aria-label={`${p.likedByMe ? "Batalkan suka" : "Sukai"} posting ${p.authorName}`}>
                  <Heart size={15} /> {p.likeCount}
                </button>
                <span className="pill gray" style={{ alignSelf: "center" }}>
                  <MessageCircle size={12} style={{ verticalAlign: -2 }} /> {p.comments.length} komentar
                </span>
                {p.authorId !== user.id && (
                  <button type="button"
                    onClick={() => setGiftTarget({ id: p.authorId, name: p.authorName, role: p.authorRole })}
                    aria-label={`Kirim gift ke ${p.authorName}`}>
                    <Gift size={15} /> Kirim Gift
                  </button>
                )}
              </div>
              {p.comments.map((c) => (
                <div key={c.id} className="comment">
                  <div className="avatar" aria-hidden>{initials(c.authorName)}</div>
                  <div className="comment-bubble">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                      <span>
                        <b>{c.authorName}</b>{c.authorVerified ? <> <VerifiedBadge size={14} /></> : null} <small className="sub">• {fmtDateTime(c.createdAt)}</small>
                      </span>
                      <ContentActionsMenu
                        menuLabel={`Menu tindakan komentar ${c.authorName}`}
                        canDelete={c.authorId === user.id || user.role === "admin"}
                        deleteLabel={`Hapus komentar ${c.authorName}`}
                        reportLabel={`Laporkan komentar ${c.authorName}`}
                        onDelete={() => removeComment.mutate(c.id)}
                        onReport={() =>
                          openReport({ targetType: "comment", targetId: c.id, authorName: c.authorName, body: c.body })
                        }
                      />
                    </div>
                    <div style={{ whiteSpace: "pre-wrap" }}>{c.body}</div>
                  </div>
                </div>
              ))}
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <input
                  className="field"
                  style={{ margin: 0, flex: 1 }}
                  aria-label={`Tulis komentar untuk posting ${p.authorName}`}
                  placeholder="Tulis komentar…"
                  {...FIELDS.addComment.body}
                  value={commentDraft[p.id] ?? ""}
                  onChange={(e) => setCommentDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                />
                <button type="button" className="btn soft small"
                  aria-label={`Kirim komentar untuk posting ${p.authorName}`}
                  onClick={() => {
                    const text = (commentDraft[p.id] ?? "").trim();
                    if (!text) { showToast("Tulis komentar terlebih dahulu."); return; }
                    comment.mutate({ postId: p.id, body: text });
                  }}>
                  Kirim
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      {giftTarget && (
        <GiftModal
          token={token}
          recipient={giftTarget}
          close={() => setGiftTarget(null)}
          showToast={showToast}
        />
      )}
      {reportTarget && (
        <div
          className="modal-back"
          role="dialog"
          aria-modal="true"
          aria-label={`Laporkan ${reportTarget.targetType === "post" ? "postingan" : "komentar"} ${reportTarget.authorName}`}
        >
          <div className="modal-box">
            <div className="modal-head">
              <h2>Laporkan {reportTarget.targetType === "post" ? "Postingan" : "Komentar"} Ini?</h2>
              <button type="button" className="close-btn" aria-label="Tutup" onClick={() => setReportTarget(null)}>
                <X size={19} />
              </button>
            </div>
            <p className="sub" style={{ fontSize: 14 }}>
              Laporan masuk ke admin KEI untuk ditinjau. Isi yang dilaporkan:
            </p>
            <div className="comment-bubble" style={{ margin: "10px 0 14px" }}>
              <b>{reportTarget.authorName}</b>
              <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{reportTarget.body}</div>
            </div>
            <label className="flabel" htmlFor="report-reason">Alasan laporan (opsional)</label>
            <textarea
              id="report-reason"
              className="field"
              rows={3}
              {...FIELDS.reportContent.reason}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Mis. berisi spam, kata kasar, atau informasi menyesatkan…"
            />
            {reportError && <div className="form-error" role="alert">{reportError}</div>}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
              <button
                type="button"
                className="btn primary"
                disabled={report.isPending}
                aria-label={`Kirim laporan ${reportTarget.targetType === "post" ? "postingan" : "komentar"} ${reportTarget.authorName}`}
                onClick={() => {
                  setReportError("");
                  report.mutate({
                    targetType: reportTarget.targetType,
                    targetId: reportTarget.targetId,
                    reason: reportReason.trim(),
                  });
                }}
              >
                <Flag size={16} /> {report.isPending ? "Mengirim…" : "Kirim Laporan"}
              </button>
              <button type="button" className="btn outline" onClick={() => setReportTarget(null)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// ---------- gift virtual & koin ----------

type GiftKey = "kopi" | "jempol" | "bunga" | "bintang" | "buku";

const GIFT_CATALOG: Array<{ key: GiftKey; name: string; cost: number; icon: ReactNode }> = [
  { key: "kopi", name: "Kopi Hangat", cost: 5, icon: <Coffee size={22} /> },
  { key: "jempol", name: "Jempol", cost: 5, icon: <ThumbsUp size={22} /> },
  { key: "bunga", name: "Bunga", cost: 10, icon: <Flower2 size={22} /> },
  { key: "bintang", name: "Bintang", cost: 20, icon: <Star size={22} /> },
  { key: "buku", name: "Buku", cost: 30, icon: <BookOpen size={22} /> },
];

function giftMeta(key: string) {
  return GIFT_CATALOG.find((g) => g.key === key) ?? GIFT_CATALOG[0]!;
}

function useCountdown(targetIso: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!targetIso) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [targetIso]);
  if (!targetIso) return 0;
  return Math.max(0, new Date(targetIso).getTime() - now);
}

function fmtCountdown(ms: number): string {
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${m} mnt ${String(sec).padStart(2, "0")} dtk`;
}

function useCoinActions(token: string, showToast: (m: string) => void) {
  const queryClient = useQueryClient();
  const wallet = useQuery({
    queryKey: ["coin-wallet", token],
    queryFn: () => api.coinWallet({ token }),
  });
  const claim = useMutation({
    mutationFn: () => api.claimCoins({ token }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => showToast(errText(e)),
  });
  const topup = useMutation({
    mutationFn: (packageId: number) => api.topupCoins({ token, packageId }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(
        `Order top up ${res.coins.toLocaleString("id-ID")} koin (${rupiah(res.amount)}) dibuat. Transfer manual ke KEI, lalu tekan "Saya Sudah Membayar".`,
      );
    },
    onError: (e) => showToast(errText(e)),
  });
  const confirmTopup = useMutation({
    mutationFn: (orderId: number) => api.confirmCoinTopup({ token, orderId }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => showToast(errText(e)),
  });
  return { wallet, claim, topup, confirmTopup };
}

const COIN_TX_LABEL: Record<string, string> = {
  klaim: "Klaim koin",
  topup: "Top up",
  gift_terkirim: "Gift terkirim",
  gift_diterima: "Gift diterima",
  bonus_referral: "Bonus referral",
  beli_merchandise: "Beli merchandise",
  cashback_pembelian: "Cashback pembelian",
};

function CoinWalletCard({
  token, showToast, onOpenStore,
}: {
  token: string;
  showToast: (m: string) => void;
  onOpenStore?: () => void;
}) {
  const { wallet, claim } = useCoinActions(token, showToast);
  const data = wallet.data;
  const remaining = useCountdown(data?.canClaim ? null : (data?.nextClaimAt ?? null));
  const canClaim = Boolean(data?.canClaim) || remaining <= 0;

  return (
    <section className="card" style={{ marginTop: 20 }} aria-label="Dompet koin saya">
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div className="placement-icon" aria-hidden>
          <Coins size={30} />
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h2 style={{ margin: 0, fontSize: 22 }}>Koin Saya</h2>
          <p className="sub" style={{ margin: "6px 0 0", fontSize: 14 }}>
            Koin dipakai untuk mengirim gift ke anggota dan mentor, serta membeli
            merchandise. Setiap pembelian course dan merchandise juga mendapat{" "}
            <b style={{ color: "var(--text)" }}>cashback 10% jadi koin</b>. Klaim{" "}
            <b style={{ color: "var(--text)" }}>+{data?.claimAmount ?? 10} koin</b> setiap 1 jam,
            atau top up paket koin di tab Store.
          </p>
        </div>
        <div style={{ textAlign: "right" }}>
          <small className="sub">Saldo koin</small>
          <div className="stat-num">
            {(data?.balance ?? 0).toLocaleString("id-ID")} koin
          </div>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16, alignItems: "center" }}>
        <button
          type="button"
          className="btn primary"
          disabled={!canClaim || claim.isPending || wallet.isPending}
          onClick={() => claim.mutate()}
          aria-label="Klaim koin per jam"
        >
          <Coins size={17} />
          {claim.isPending
            ? "Mengklaim…"
            : canClaim
              ? `Klaim Koin (+${data?.claimAmount ?? 10})`
              : `Klaim lagi dalam ${fmtCountdown(remaining)}`}
        </button>
        {!canClaim && (
          <small className="sub">Klaim berikutnya terbuka otomatis setelah hitung mundur selesai.</small>
        )}
      </div>

      {onOpenStore && (
        <div style={{ marginTop: 16 }}>
          <button type="button" className="btn outline" onClick={onOpenStore}>
            <ShoppingBag size={16} /> Top Up Koin di Store
          </button>
        </div>
      )}

      <h3 style={{ margin: "22px 0 4px", fontSize: 17 }}>Riwayat Koin</h3>
      {wallet.isPending ? (
        <p className="sub" style={{ fontSize: 14 }}>Memuat riwayat koin…</p>
      ) : (data?.transactions ?? []).length === 0 ? (
        <p className="sub" style={{ fontSize: 14 }}>
          Belum ada riwayat. Klaim koin pertamamu di atas, yuk.
        </p>
      ) : (
        <div>
          {(data?.transactions ?? []).slice(0, 10).map((t) => (
            <div key={t.id} className="lesson-row">
              <span className="pill gray">{COIN_TX_LABEL[t.kind] ?? t.kind}</span>
              <span style={{ flex: 1, minWidth: 160 }}>
                {t.description}
                <br />
                <small className="sub">{fmtDateTime(t.createdAt)}</small>
              </span>
              {t.amount !== 0 && (
                <b style={{ color: t.amount > 0 ? "var(--accent-dark)" : "#be123c" }}>
                  {t.amount > 0 ? "+" : ""}
                  {t.amount.toLocaleString("id-ID")} koin
                </b>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function GiftModal({
  token, recipient, close, showToast,
}: {
  token: string;
  recipient: { id: number; name: string; role: string };
  close: () => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const { wallet, claim } = useCoinActions(token, showToast);
  const [giftKey, setGiftKey] = useState<GiftKey>("kopi");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const balance = wallet.data?.balance ?? 0;
  const selected = giftMeta(giftKey);
  const remaining = useCountdown(
    wallet.data?.canClaim ? null : (wallet.data?.nextClaimAt ?? null),
  );
  const canClaim = Boolean(wallet.data?.canClaim) || remaining <= 0;
  const enough = balance >= selected.cost;

  const send = useMutation({
    mutationFn: () =>
      api.sendGift({ token, recipientId: recipient.id, giftKey, message: message.trim() }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(res.message);
      close();
    },
    onError: (e) => setError(errText(e)),
  });

  return (
    <div
      className="modal-back"
      role="dialog"
      aria-modal="true"
      aria-label={`Kirim gift ke ${recipient.name}`}
    >
      <div className="modal-box">
        <div className="modal-head">
          <h2>Kirim Gift ke {recipient.name}</h2>
          <button type="button" className="close-btn" aria-label="Tutup kirim gift" onClick={close}>
            <X size={19} />
          </button>
        </div>
        <p className="sub" style={{ marginTop: 0 }}>
          {roleLabel(recipient.role)} • Saldo koin kamu:{" "}
          <b style={{ color: "var(--text)" }}>{balance.toLocaleString("id-ID")} koin</b>.
          Gift tampil di profil penerima dan sebagai pesan gift di chat.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))",
            gap: 10,
            margin: "14px 0",
          }}
          role="radiogroup"
          aria-label="Pilih gift"
        >
          {GIFT_CATALOG.map((g) => (
            <button
              key={g.key}
              type="button"
              role="radio"
              aria-checked={giftKey === g.key}
              aria-label={`Gift ${g.name}, ${g.cost} koin`}
              onClick={() => setGiftKey(g.key)}
              style={{
                border: `2px solid ${giftKey === g.key ? "var(--accent)" : "var(--border)"}`,
                background: giftKey === g.key ? "var(--mint)" : "#fff",
                borderRadius: 14,
                padding: "14px 8px",
                display: "grid",
                justifyItems: "center",
                gap: 5,
                color: "var(--text)",
              }}
            >
              <span style={{ color: "var(--accent-dark)" }}>{g.icon}</span>
              <b style={{ fontSize: 14 }}>{g.name}</b>
              <small className="sub">{g.cost} koin</small>
            </button>
          ))}
        </div>

        <label className="flabel" htmlFor="gift-message">Pesan singkat (opsional)</label>
        <textarea
          id="gift-message"
          className="field"
          rows={2}
          value={message}
          {...FIELDS.sendGift.message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={`Contoh: Terima kasih sudah membantu, ${recipient.name}!`}
        />

        {!enough && !wallet.isPending && (
          <div className="form-error" role="alert">
            Saldo koin tidak cukup: gift {selected.name} butuh {selected.cost} koin,
            saldo kamu {balance.toLocaleString("id-ID")} koin. Klaim koin per jam atau
            top up koin di tab Store dulu, ya.
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <button
                type="button"
                className="btn primary small"
                disabled={!canClaim || claim.isPending}
                onClick={() => claim.mutate()}
                aria-label="Klaim koin per jam"
              >
                <Coins size={15} />
                {canClaim
                  ? `Klaim Koin (+${wallet.data?.claimAmount ?? 10})`
                  : `Klaim lagi dalam ${fmtCountdown(remaining)}`}
              </button>
            </div>
          </div>
        )}
        {error && <div className="form-error" role="alert">{error}</div>}

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
          <button
            type="button"
            className="btn primary"
            disabled={send.isPending || !enough}
            onClick={() => { setError(""); send.mutate(); }}
            aria-label={`Kirim gift ${selected.name} ke ${recipient.name} seharga ${selected.cost} koin`}
          >
            <Gift size={17} />
            {send.isPending
              ? "Mengirim…"
              : `Kirim ${selected.name} (${selected.cost} koin)`}
          </button>
          <button type="button" className="btn outline" onClick={close}>
            Batal
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- pesan antar anggota & gift ----------

function ChatPage({
  token, user, showToast, initialContactId, go,
}: {
  token: string;
  user: User;
  showToast: (m: string) => void;
  initialContactId: number | null;
  go: (p: Page) => void;
}) {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(initialContactId);
  const [draft, setDraft] = useState("");
  const [chatError, setChatError] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [giftTarget, setGiftTarget] = useState<{ id: number; name: string; role: string } | null>(null);
  const inbox = useQuery({ queryKey: ["inbox", token], queryFn: () => api.inbox({ token }) });
  const contacts = useMemo(() => {
    const all = [...(inbox.data?.contacts ?? [])];
    const rank = (c: (typeof all)[number]) =>
      c.lastAt ? 0 : c.role === "admin" || c.role === "mentor" ? 1 : 2;
    all.sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (a.lastAt && b.lastAt) return b.lastAt.localeCompare(a.lastAt);
      return a.name.localeCompare(b.name);
    });
    const q = memberSearch.trim().toLowerCase();
    return q
      ? all.filter((c) =>
          `${c.name} ${c.headline} ${c.city} ${roleLabel(c.role)}`.toLowerCase().includes(q),
        )
      : all;
  }, [inbox.data, memberSearch]);
  const selected =
    (inbox.data?.contacts ?? []).find((c) => c.id === selectedId) ?? null;
  const thread = useQuery({
    queryKey: ["thread", token, selectedId],
    queryFn: () => api.thread({ token, userId: selectedId ?? 0 }),
    enabled: selectedId !== null,
  });
  const myGifts = useQuery({
    queryKey: ["gift-history", token, user.id],
    queryFn: () => api.giftHistory({ token, userId: user.id }),
  });
  const messagesRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (initialContactId) setSelectedId(initialContactId);
  }, [initialContactId]);
  useEffect(() => {
    const el = messagesRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread.data, selectedId]);

  const send = useMutation({
    mutationFn: () => api.sendMessage({ token, userId: selectedId ?? 0, body: draft }),
    onSuccess: () => {
      setDraft("");
      void queryClient.invalidateQueries();
    },
    onError: (e) => showToast(errText(e)),
  });

  return (
    <main className="page">
      <div className="eyebrow">Messaging</div>
      <h1 className="title">Pesan &amp; komunikasi.</h1>
      <p className="sub">
        Cari anggota berdasarkan nama, lalu mulai chat dengan anggota lain, mentor,
        atau tim KEI. Kamu juga bisa mengirim gift memakai koin dari dalam chat.
      </p>

      <div className="searchbox" style={{ display: "flex", maxWidth: 520, marginTop: 18 }}>
        <Search size={17} aria-hidden />
        <input
          aria-label="Cari anggota berdasarkan nama"
          placeholder="Cari anggota berdasarkan nama…"
          value={memberSearch}
          onChange={(e) => setMemberSearch(e.target.value)}
        />
      </div>

      {inbox.isPending ? (
        <p className="sub" style={{ marginTop: 20 }}>Memuat daftar anggota…</p>
      ) : (inbox.data?.contacts ?? []).length === 0 ? (
        <div className="card empty" style={{ marginTop: 20 }}>
          <b>Belum ada pengguna lain</b>
          Pesan dan gift bisa dikirim setelah ada member atau mentor lain yang terdaftar
          di situs ini. Ajak temanmu daftar lewat kode referral.
        </div>
      ) : (
        <div className="chat">
          <div className="chat-list" aria-label="Daftar anggota dan kontak">
            {contacts.length === 0 ? (
              <p className="sub" style={{ padding: 16, fontSize: 14 }}>
                Tidak ada anggota bernama “{memberSearch}”. Coba nama lain.
              </p>
            ) : (
              contacts.map((c) => (
                <button key={c.id} type="button"
                  className={`chat-item${c.id === selectedId ? " sel" : ""}`}
                  onClick={() => setSelectedId(c.id)}
                  aria-label={`Chat dengan ${c.name}`}>
                  <div className="avatar" aria-hidden>{initials(c.name)}</div>
                  <span className="grow">
                    <b>{c.name}</b>{c.verified ? <> <VerifiedBadge /></> : null} <span className="pill">{roleLabel(c.role)}</span>
                    <span className="last">
                      {c.lastMessage || c.headline || "Mulai percakapan"}
                    </span>
                  </span>
                  {c.unread > 0 && <span className="badge" style={{ background: "#ef4444", color: "#fff", borderRadius: 99, padding: "1px 7px", fontSize: 10, fontWeight: 800 }}>{c.unread}</span>}
                </button>
              ))
            )}
          </div>
          <div className="chat-main">
            <div
              className="chat-head"
              style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}
            >
              <span style={{ flex: 1, minWidth: 180 }}>
                {selected ? (
                  <>
                    {selected.name}{selected.verified ? <> <VerifiedBadge /></> : null} — {roleLabel(selected.role)}
                    <small className="sub" style={{ display: "block", fontWeight: 600, fontFamily: "system-ui, sans-serif" }}>
                      {[selected.headline, selected.city].filter(Boolean).join(" • ")}
                      {selected.giftReceivedCount > 0 &&
                        ` • ${selected.giftReceivedCount} gift diterima`}
                    </small>
                  </>
                ) : (
                  "Pilih anggota untuk mulai chat"
                )}
              </span>
              {selected && (
                <button
                  type="button"
                  className="btn soft small"
                  onClick={() =>
                    setGiftTarget({ id: selected.id, name: selected.name, role: selected.role })
                  }
                  aria-label={`Kirim gift ke ${selected.name}`}
                >
                  <Gift size={16} /> Kirim Gift
                </button>
              )}
            </div>
            <div className="messages" ref={messagesRef}>
              {!selected ? (
                <p className="sub">
                  Cari nama anggota di atas atau pilih dari daftar untuk membuka percakapan.
                </p>
              ) : thread.isPending ? (
                <p className="sub">Memuat percakapan…</p>
              ) : (thread.data?.messages ?? []).length === 0 ? (
                <p className="sub">Belum ada pesan. Sapa {selected.name} duluan, yuk.</p>
              ) : (
                (thread.data?.messages ?? []).map((m) =>
                  m.kind === "gift" ? (
                    <div key={m.id} className={`bubble${m.mine ? " me" : ""}`}>
                      <span
                        style={{
                          display: "flex", alignItems: "center", gap: 8, fontWeight: 800,
                          fontFamily: "Archivo, sans-serif",
                        }}
                      >
                        <span aria-hidden>{giftMeta(m.giftKey).icon}</span>
                        Gift: {m.giftName}
                      </span>
                      <span style={{ display: "block", fontSize: 13, opacity: 0.85, marginTop: 3 }}>
                        {m.mine ? `Kamu mengirim gift ke ${selected.name}` : `${selected.name} mengirim gift untukmu`}
                        {" "}({giftMeta(m.giftKey).cost} koin)
                      </span>
                      {m.body && (
                        <span style={{ display: "block", whiteSpace: "pre-wrap", marginTop: 5 }}>
                          {m.body}
                        </span>
                      )}
                      <small>{fmtDateTime(m.createdAt)}</small>
                    </div>
                  ) : (
                    <div key={m.id} className={`bubble${m.mine ? " me" : ""}`}>
                      <span style={{ whiteSpace: "pre-wrap" }}>{m.body}</span>
                      <small>{fmtDateTime(m.createdAt)}</small>
                    </div>
                  ),
                )
              )}
            </div>
            <form
              className="chat-input"
              onSubmit={(e) => {
                e.preventDefault();
                if (!selected) { setChatError("Pilih anggota dulu."); return; }
                if (!draft.trim()) { setChatError("Tulis pesan terlebih dahulu."); return; }
                setChatError("");
                send.mutate();
              }}
            >
              <input
                aria-label="Tulis pesan"
                placeholder={selected ? `Tulis pesan ke ${selected.name}…` : "Pilih anggota dulu"}
                value={draft}
                {...FIELDS.sendMessage.body}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="btn primary" disabled={send.isPending}>
                <Send size={16} /> Kirim
              </button>
            </form>
            {chatError && <div className="form-error" role="alert" style={{ margin: "0 12px 12px" }}>{chatError}</div>}
          </div>
        </div>
      )}

      <CoinWalletCard token={token} showToast={showToast} onOpenStore={() => go("store")} />

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <section className="card" aria-label="Gift yang saya terima">
          <h2 style={{ marginTop: 0, fontSize: 20 }}>
            Gift yang Saya Terima
            {myGifts.data && (
              <span className="pill" style={{ marginLeft: 8 }}>
                {myGifts.data.receivedCount} gift
              </span>
            )}
          </h2>
          {myGifts.isPending ? (
            <p className="sub" style={{ fontSize: 14 }}>Memuat gift…</p>
          ) : (myGifts.data?.received ?? []).length === 0 ? (
            <p className="sub" style={{ fontSize: 14 }}>
              Belum ada gift yang kamu terima. Gift dari anggota dan mentor akan tampil di sini.
            </p>
          ) : (
            (myGifts.data?.received ?? []).slice(0, 10).map((g) => (
              <div key={g.id} className="lesson-row">
                <span style={{ color: "var(--accent-dark)" }} aria-hidden>
                  {giftMeta(g.giftKey).icon}
                </span>
                <span style={{ flex: 1, minWidth: 150 }}>
                  <b>{g.giftName}</b> dari {g.fromName} ({roleLabel(g.fromRole)})
                  {g.message && <span style={{ display: "block" }}>“{g.message}”</span>}
                  <small className="sub">{fmtDateTime(g.createdAt)}</small>
                </span>
                <span className="pill gray">{g.coinCost} koin</span>
              </div>
            ))
          )}
        </section>

        <section className="card" aria-label="Gift yang saya kirim">
          <h2 style={{ marginTop: 0, fontSize: 20 }}>
            Gift yang Saya Kirim
            {myGifts.data && (
              <span className="pill" style={{ marginLeft: 8 }}>
                {myGifts.data.sentCount} gift
              </span>
            )}
          </h2>
          {myGifts.isPending ? (
            <p className="sub" style={{ fontSize: 14 }}>Memuat gift…</p>
          ) : (myGifts.data?.sent ?? []).length === 0 ? (
            <p className="sub" style={{ fontSize: 14 }}>
              Belum ada gift yang kamu kirim. Pilih anggota atau mentor, lalu tekan Kirim Gift.
            </p>
          ) : (
            (myGifts.data?.sent ?? []).slice(0, 10).map((g) => (
              <div key={g.id} className="lesson-row">
                <span style={{ color: "var(--accent-dark)" }} aria-hidden>
                  {giftMeta(g.giftKey).icon}
                </span>
                <span style={{ flex: 1, minWidth: 150 }}>
                  <b>{g.giftName}</b> untuk {g.toName} ({roleLabel(g.toRole)})
                  {g.message && <span style={{ display: "block" }}>“{g.message}”</span>}
                  <small className="sub">{fmtDateTime(g.createdAt)}</small>
                </span>
                <span className="pill gray">-{g.coinCost} koin</span>
              </div>
            ))
          )}
        </section>
      </div>

      {giftTarget && (
        <GiftModal
          token={token}
          recipient={giftTarget}
          close={() => setGiftTarget(null)}
          showToast={showToast}
        />
      )}
    </main>
  );
}

// ---------- live class ----------

function LivePage({
  token, user, openAuth, showToast,
}: {
  token: string;
  user: User | null;
  openAuth: (t: "login" | "register") => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const live = useQuery({ queryKey: ["live", token], queryFn: () => api.live({ token }) });
  const register = useMutation({
    mutationFn: (sessionId: number) => api.registerLive({ token, sessionId }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast("Kamu berhasil mendaftar. Sampai jumpa di sesi live!");
    },
    onError: (e) => showToast(errText(e)),
  });

  return (
    <main className="page">
      <div className="eyebrow">Live Learning</div>
      <h1 className="title">Belajar secara langsung.</h1>
      <p className="sub">Webinar gratis, workshop dan live class dengan mentor.</p>
      {live.isPending ? (
        <p className="sub" style={{ marginTop: 20 }}>Memuat jadwal live…</p>
      ) : (
        <div className="grid">
          {(live.data?.sessions ?? []).map((s) => (
            <article key={s.id} className="card" style={{ display: "flex", flexDirection: "column" }}>
              <span className="pill" style={{ alignSelf: "flex-start" }}>{s.kind} • {s.scheduleLabel}</span>
              <h2 style={{ fontSize: 21, margin: "12px 0 6px" }}>{s.title}</h2>
              <p className="sub" style={{ fontSize: 14 }}>{s.description}</p>
              <p className="sub" style={{ fontSize: 13 }}>
                {s.registeredCount.toLocaleString("id-ID")} peserta terdaftar
              </p>
              <div style={{ marginTop: "auto" }}>
                {s.registeredByMe ? (
                  <span className="pill">SUDAH TERDAFTAR</span>
                ) : user ? (
                  <button type="button" className="btn primary" disabled={register.isPending}
                    onClick={() => register.mutate(s.id)} aria-label={`Daftar ${s.title}`}>
                    Daftar Gratis
                  </button>
                ) : (
                  <button type="button" className="btn primary" onClick={() => openAuth("register")}
                    aria-label={`Daftar akun untuk ikut ${s.title}`}>
                    Daftar Akun untuk Ikut
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <h2 style={{ marginTop: 38, fontSize: 24 }}>
        <CalendarDays size={22} style={{ verticalAlign: -3 }} /> Agenda KEI
      </h2>
      <p className="sub">Kegiatan pelatihan yang sudah disetujui admin KEI.</p>
      {(live.data?.agenda ?? []).length === 0 ? (
        <div className="card empty" style={{ marginTop: 14 }}>
          <b>Belum ada agenda resmi</b>
          Agenda yang disetujui akan tampil di sini. Kamu juga bisa mengajukan kegiatan di bawah.
        </div>
      ) : (
        <div className="grid">
          {(live.data?.agenda ?? []).map((a) => (
            <article key={a.id} className="card">
              <span className="pill">
                {fmtDate(`${a.eventDate}T12:00:00`)}
                {a.startTime ? ` • ${a.startTime} WIB` : ""}
              </span>
              <h3 style={{ margin: "12px 0 6px", fontSize: 19 }}>{a.title}</h3>
              {a.description && <p className="sub" style={{ fontSize: 14 }}>{a.description}</p>}
              {a.proposerName && (
                <p className="sub" style={{ fontSize: 13 }}>Pengaju: {a.proposerName}</p>
              )}
            </article>
          ))}
        </div>
      )}

      <TrainingProposalForm token={token} user={user} showToast={showToast} />
    </main>
  );
}

function TrainingProposalForm({
  token, user, showToast,
}: {
  token: string;
  user: User | null;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [proposerName, setProposerName] = useState("");
  const [proposerContact, setProposerContact] = useState("");
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const submit = useMutation({
    mutationFn: () =>
      api.submitTrainingProposal({
        token,
        proposerName: proposerName.trim() || user?.name || "",
        proposerContact,
        title,
        eventDate,
        startTime,
        description,
      }),
    onSuccess: (res) => {
      setTitle(""); setEventDate(""); setStartTime(""); setDescription("");
      setProposerContact(""); setError("");
      setSent(res.message);
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => setError(errText(e)),
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!proposerName.trim() && !user) { setError("Isi nama pengaju."); return; }
    if (!title.trim()) { setError("Isi nama kegiatan."); return; }
    if (!eventDate) { setError("Pilih tanggal kegiatan."); return; }
    if (!description.trim()) { setError("Isi deskripsi kegiatan."); return; }
    setError(""); setSent("");
    submit.mutate();
  };
  return (
    <form className="card" style={{ marginTop: 34, maxWidth: 860 }} onSubmit={onSubmit}>
      <h2 style={{ marginTop: 0, fontSize: 23 }}>Ajukan Kegiatan Pelatihan</h2>
      <p className="sub" style={{ fontSize: 14 }}>
        Siapa saja bisa mengajukan kegiatan pelatihan ke KEI, tanpa harus punya akun.
        Pengajuanmu tampil di kalender plan admin dengan tanda “pengajuan”; setelah
        disetujui admin, kegiatanmu menjadi agenda resmi KEI.
      </p>
      <div className="form-2col">
        <div>
          <label className="flabel" htmlFor="proposal-name">Nama pengaju</label>
          <input id="proposal-name" className="field" value={proposerName}
            {...FIELDS.submitTrainingProposal.proposerName}
            onChange={(e) => setProposerName(e.target.value)}
            placeholder={user ? user.name : "Nama kamu / komunitasmu"} />
        </div>
        <div>
          <label className="flabel" htmlFor="proposal-contact">Kontak (opsional)</label>
          <input id="proposal-contact" className="field" value={proposerContact}
            {...FIELDS.submitTrainingProposal.proposerContact}
            onChange={(e) => setProposerContact(e.target.value)}
            placeholder="WhatsApp / email" />
        </div>
      </div>
      <label className="flabel" htmlFor="proposal-title">Nama kegiatan</label>
      <input id="proposal-title" className="field" value={title}
        {...FIELDS.submitTrainingProposal.title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Contoh: Pelatihan Excel untuk UMKM" />
      <div className="form-2col">
        <div>
          <label className="flabel" htmlFor="proposal-date">Tanggal kegiatan</label>
          <input id="proposal-date" type="date" className="field" value={eventDate}
            onChange={(e) => setEventDate(e.target.value)} />
        </div>
        <div>
          <label className="flabel" htmlFor="proposal-time">Jam mulai (WIB, opsional)</label>
          <input id="proposal-time" type="time" className="field" value={startTime}
            onChange={(e) => setStartTime(e.target.value)} />
        </div>
      </div>
      <label className="flabel" htmlFor="proposal-desc">Deskripsi kegiatan</label>
      <textarea id="proposal-desc" className="field" style={{ height: 110 }} value={description}
        {...FIELDS.submitTrainingProposal.description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Ceritakan kegiatan, peserta, dan kebutuhan pelatihannya…" />
      {error && <div className="form-error" role="alert">{error}</div>}
      {sent && <div className="form-ok" role="status">{sent}</div>}
      <button type="submit" className="btn primary" disabled={submit.isPending}>
        <Send size={16} /> {submit.isPending ? "Mengirim…" : "Kirim Pengajuan Kegiatan"}
      </button>
    </form>
  );
}


// ---------- store: top up koin & merchandise KEI ----------

const MERCH_COVERS: Record<string, { src: string; alt: string }> = {
  "kaos-kei": { src: coverMerchKaos, alt: "Kaos hijau KEI" },
  "hoodie-kei": { src: coverMerchHoodie, alt: "Hoodie hijau KEI" },
  "tumbler-kei": { src: coverMerchTumbler, alt: "Tumbler hijau KEI" },
  "mug-kei": { src: coverMerchMug, alt: "Mug keramik hijau KEI" },
  "sticker-pack-kei": { src: coverMerchSticker, alt: "Paket stiker warna-warni KEI" },
  "notebook-kei": { src: coverMerchNotebook, alt: "Notebook hijau KEI" },
};

type MerchItem = ApiResponse<typeof api, "storeCatalog">["items"][number];

function StorePage({
  token, user, openAuth, showToast,
}: {
  token: string;
  user: User | null;
  openAuth: (t: "login" | "register") => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const { wallet, claim, topup, confirmTopup } = useCoinActions(token, showToast);
  const store = useQuery({
    queryKey: ["store", token],
    queryFn: () => api.storeCatalog({ token }),
  });
  const [checkoutItem, setCheckoutItem] = useState<MerchItem | null>(null);
  const [payMethod, setPayMethod] = useState<"koin" | "transfer">("transfer");
  const [checkoutError, setCheckoutError] = useState("");
  const remaining = useCountdown(
    wallet.data?.canClaim ? null : (wallet.data?.nextClaimAt ?? null),
  );
  const canClaim = Boolean(wallet.data?.canClaim) || remaining <= 0;
  const balance = store.data?.coinBalance ?? wallet.data?.balance ?? user?.coinBalance ?? 0;

  const buy = useMutation({
    mutationFn: (v: { merchId: number; paymentMethod: "koin" | "transfer" }) =>
      api.buyMerchandise({ token, ...v }),
    onSuccess: (res) => {
      setCheckoutItem(null);
      setCheckoutError("");
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => setCheckoutError(errText(e)),
  });
  const confirmMerch = useMutation({
    mutationFn: (orderId: number) => api.confirmMerchPayment({ token, orderId }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => showToast(errText(e)),
  });

  const pendingOrders = (store.data?.myOrders ?? []).filter(
    (o) => o.status === "menunggu_pembayaran",
  );
  const pastOrders = (store.data?.myOrders ?? []).filter((o) => o.status === "lunas");

  return (
    <main className="page">
      <div className="eyebrow">Store KEI</div>
      <h1 className="title">Top up koin dan merchandise KEI.</h1>
      <p className="sub" style={{ maxWidth: 760 }}>
        Beli paket koin untuk gift dan merchandise, atau bawa pulang merchandise KEI —
        bisa dibayar dengan koin (1 koin = Rp100) maupun transfer bank manual. Setiap
        pembelian merchandise (dan course) mendapat cashback 10% yang kembali jadi koin.
      </p>

      {/* ----- top up koin ----- */}
      <section className="card" style={{ marginTop: 22 }} aria-label="Top up koin">
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div className="placement-icon" aria-hidden>
            <Coins size={30} />
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 style={{ margin: 0, fontSize: 22 }}>Top Up Koin</h2>
            <p className="sub" style={{ margin: "6px 0 0", fontSize: 14 }}>
              Koin dipakai untuk mengirim gift dan membeli merchandise. Klaim{" "}
              <b style={{ color: "var(--text)" }}>+{wallet.data?.claimAmount ?? 10} koin</b>{" "}
              setiap 1 jam, atau top up paket koin di bawah ini.
            </p>
          </div>
          {user && (
            <div style={{ textAlign: "right" }}>
              <small className="sub">Saldo koin</small>
              <div className="stat-num">{balance.toLocaleString("id-ID")} koin</div>
            </div>
          )}
        </div>

        {user ? (
          <>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16, alignItems: "center" }}>
              <button
                type="button"
                className="btn soft"
                disabled={!canClaim || claim.isPending || wallet.isPending}
                onClick={() => claim.mutate()}
                aria-label="Klaim koin per jam"
              >
                <Coins size={17} />
                {claim.isPending
                  ? "Mengklaim…"
                  : canClaim
                    ? `Klaim Koin (+${wallet.data?.claimAmount ?? 10})`
                    : `Klaim lagi dalam ${fmtCountdown(remaining)}`}
              </button>
            </div>
            <p className="sub" style={{ fontSize: 13.5, margin: "16px 0 8px" }}>
              Pilih paket, transfer manual ke KEI, lalu konfirmasi &ldquo;Saya Sudah
              Membayar&rdquo; — koin langsung masuk ke saldo.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {(store.data?.packages ?? wallet.data?.packages ?? [])
                .filter((pkg) => pkg.active)
                .map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    className="btn outline"
                    disabled={topup.isPending}
                    onClick={() => topup.mutate(pkg.id)}
                    aria-label={`Top up ${pkg.coins} koin seharga ${rupiah(pkg.price)}`}
                  >
                    <Coins size={16} /> {pkg.coins.toLocaleString("id-ID")} koin — {rupiah(pkg.price)}
                  </button>
                ))}
              {store.data && store.data.packages.filter((pkg) => pkg.active).length === 0 && (
                <span className="sub" style={{ fontSize: 14 }}>
                  Paket top up sedang tidak tersedia.
                </span>
              )}
            </div>
            {(wallet.data?.pendingTopups ?? []).map((o) => (
              <div
                key={o.id}
                style={{
                  display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 14,
                  background: "#fffaf0", border: "1px solid #f3d29a", borderRadius: 12,
                  padding: "12px 14px",
                }}
              >
                <span style={{ flex: 1, minWidth: 200, fontSize: 14 }}>
                  Top up <b>{o.coins.toLocaleString("id-ID")} koin</b> —{" "}
                  <b>{rupiah(o.amount)}</b>{" "}
                  <span className="sub">({fmtDateTime(o.createdAt)})</span>
                </span>
                <button
                  type="button"
                  className="btn primary small"
                  disabled={confirmTopup.isPending}
                  onClick={() => confirmTopup.mutate(o.id)}
                  aria-label={`Konfirmasi pembayaran top up ${o.coins} koin`}
                >
                  Saya Sudah Membayar
                </button>
              </div>
            ))}
          </>
        ) : (
          <div style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <span className="sub" style={{ fontSize: 14 }}>
              Masuk dulu untuk top up koin dan membeli merchandise.
            </span>
            <button type="button" className="btn primary small" onClick={() => openAuth("login")}>
              Masuk
            </button>
            <button type="button" className="btn outline small" onClick={() => openAuth("register")}>
              Daftar Akun
            </button>
          </div>
        )}
      </section>

      {/* ----- merchandise ----- */}
      <div className="section-head">
        <h2>Merchandise KEI</h2>
        <p>
          Bayar dengan koin (saldo langsung terpotong) atau transfer bank manual dengan
          konfirmasi &ldquo;Saya Sudah Membayar&rdquo;.
        </p>
      </div>
      {store.isPending ? (
        <p className="sub">Memuat merchandise…</p>
      ) : (store.data?.items ?? []).length === 0 ? (
        <div className="card empty">
          <b>Belum ada merchandise</b>
          Merchandise KEI akan tampil di sini begitu tersedia.
        </div>
      ) : (
        <div className="grid" style={{ marginTop: 0 }}>
          {(store.data?.items ?? []).map((item) => {
            const cover = MERCH_COVERS[item.slug];
            const soldOut = item.stock <= 0;
            return (
              <article key={item.id} className="card course">
                <div className="cover">
                  {item.coverUrl ? (
                    <img src={item.coverUrl} alt={`Foto ${item.name}`} loading="lazy" />
                  ) : cover ? (
                    <img src={cover.src} alt={cover.alt} loading="lazy" />
                  ) : null}
                  {soldOut ? (
                    <span className="pill amber cover-badge">HABIS</span>
                  ) : (
                    <span className="pill cover-badge">Stok {item.stock}</span>
                  )}
                </div>
                <div className="body">
                  <h3 style={{ marginTop: 0 }}>{item.name}</h3>
                  <p className="sub" style={{ margin: "0 0 12px", fontSize: 14 }}>
                    {item.description}
                  </p>
                  <div
                    style={{
                      marginTop: "auto", display: "flex", alignItems: "center",
                      justifyContent: "space-between", gap: 10, flexWrap: "wrap",
                    }}
                  >
                    <span>
                      <span className="price">{rupiah(item.price)}</span>
                      <small className="sub" style={{ display: "block" }}>
                        atau {item.coinPrice.toLocaleString("id-ID")} koin
                      </small>
                      {(cashbackFromRupiah(item.price) > 0 ||
                        cashbackFromCoins(item.coinPrice) > 0) && (
                        <small
                          style={{
                            display: "flex", alignItems: "center", gap: 5, marginTop: 4,
                            color: "var(--accent-dark)", fontWeight: 700,
                          }}
                        >
                          <Coins size={14} aria-hidden />
                          {cashbackFromRupiah(item.price) === cashbackFromCoins(item.coinPrice)
                            ? `Cashback ${cashbackFromRupiah(item.price).toLocaleString("id-ID")} koin (10%)`
                            : `Cashback 10%: ${cashbackFromRupiah(item.price).toLocaleString("id-ID")} koin (transfer) / ${cashbackFromCoins(item.coinPrice).toLocaleString("id-ID")} koin (koin)`}
                        </small>
                      )}
                    </span>
                    <button
                      type="button"
                      className={`btn small ${soldOut ? "outline" : "primary"}`}
                      disabled={soldOut}
                      onClick={() => {
                        if (!user) {
                          openAuth("login");
                          return;
                        }
                        setCheckoutError("");
                        setPayMethod(balance >= item.coinPrice ? "koin" : "transfer");
                        setCheckoutItem(item);
                      }}
                      aria-label={soldOut ? `${item.name} habis` : `Beli ${item.name}`}
                    >
                      {soldOut ? "Habis" : "Beli"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* ----- pesanan saya ----- */}
      {user && (pendingOrders.length > 0 || pastOrders.length > 0) && (
        <section aria-label="Pesanan merchandise saya" style={{ marginTop: 34 }}>
          <h2 style={{ fontSize: 22, margin: "0 0 6px" }}>Pesanan Merchandise Saya</h2>
          {pendingOrders.map((o) => (
            <div
              key={o.id}
              style={{
                display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 12,
                background: "#fffaf0", border: "1px solid #f3d29a", borderRadius: 12,
                padding: "12px 14px",
              }}
            >
              <span style={{ flex: 1, minWidth: 200, fontSize: 14 }}>
                <b>{o.itemName}</b> — <b>{rupiah(o.amount)}</b>{" "}
                <span className="sub">
                  (transfer manual, {fmtDateTime(o.createdAt)}) menunggu pembayaran
                </span>
                {o.cashbackCoins > 0 && (
                  <span style={{ display: "block", color: "var(--accent-dark)", fontWeight: 700, fontSize: 13.5, marginTop: 2 }}>
                    Cashback {o.cashbackCoins.toLocaleString("id-ID")} koin (10%) masuk saldo
                    setelah pembayaran terkonfirmasi
                  </span>
                )}
              </span>
              <button
                type="button"
                className="btn primary small"
                disabled={confirmMerch.isPending}
                onClick={() => confirmMerch.mutate(o.id)}
                aria-label={`Konfirmasi pembayaran ${o.itemName}`}
              >
                Saya Sudah Membayar
              </button>
            </div>
          ))}
          {pastOrders.map((o) => (
            <div key={o.id} className="lesson-row">
              <span className="pill">LUNAS</span>
              <span style={{ flex: 1, minWidth: 160 }}>
                <b>{o.itemName}</b> — {rupiah(o.amount)}
                {o.paymentMethod === "koin" &&
                  ` (${o.coinAmount.toLocaleString("id-ID")} koin)`}
                {o.cashbackCoins > 0 && (
                  <>
                    {" "}·{" "}
                    <b style={{ color: "var(--accent-dark)" }}>
                      cashback +{o.cashbackCoins.toLocaleString("id-ID")} koin
                    </b>
                  </>
                )}
                <br />
                <small className="sub">{fmtDateTime(o.createdAt)}</small>
              </span>
            </div>
          ))}
        </section>
      )}

      {/* ----- checkout merchandise ----- */}
      {checkoutItem && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label={`Checkout ${checkoutItem.name}`}>
          <div className="modal-box">
            <div className="modal-head">
              <h2>Checkout {checkoutItem.name}</h2>
              <button
                type="button"
                className="close-btn"
                aria-label="Tutup checkout"
                onClick={() => setCheckoutItem(null)}
              >
                <X size={19} />
              </button>
            </div>
            <p className="sub" style={{ marginTop: 0 }}>
              {checkoutItem.description} Stok tersisa {checkoutItem.stock}. Saldo koin kamu:{" "}
              <b style={{ color: "var(--text)" }}>{balance.toLocaleString("id-ID")} koin</b>.
            </p>
            <div className="tabs" role="tablist" aria-label="Metode pembayaran">
              <button
                type="button"
                role="tab"
                aria-selected={payMethod === "koin"}
                className={payMethod === "koin" ? "active" : ""}
                onClick={() => { setPayMethod("koin"); setCheckoutError(""); }}
              >
                Bayar dengan Koin
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={payMethod === "transfer"}
                className={payMethod === "transfer" ? "active" : ""}
                onClick={() => { setPayMethod("transfer"); setCheckoutError(""); }}
              >
                Transfer Bank
              </button>
            </div>
            {payMethod === "koin" ? (
              <p className="sub" style={{ fontSize: 14.5, lineHeight: 1.6 }}>
                Harga: <b style={{ color: "var(--text)" }}>
                  {checkoutItem.coinPrice.toLocaleString("id-ID")} koin
                </b>{" "}
                (kurs 1 koin = Rp100). Saldo koinmu langsung terpotong saat checkout.
                {cashbackFromCoins(checkoutItem.coinPrice) > 0 && (
                  <>
                    {" "}Kamu langsung mendapat{" "}
                    <b style={{ color: "var(--accent-dark)" }}>
                      cashback {cashbackFromCoins(checkoutItem.coinPrice).toLocaleString("id-ID")}{" "}
                      koin (10%)
                    </b>{" "}
                    kembali ke saldo.
                  </>
                )}
                {balance < checkoutItem.coinPrice && (
                  <>
                    {" "}Saldo kamu belum cukup — klaim koin per jam atau top up koin di
                    Store dulu, ya.
                  </>
                )}
              </p>
            ) : (
              <p className="sub" style={{ fontSize: 14.5, lineHeight: 1.6 }}>
                Harga: <b style={{ color: "var(--text)" }}>{rupiah(checkoutItem.price)}</b>.
                Setelah checkout, transfer manual ke KEI lalu tekan &ldquo;Saya Sudah
                Membayar&rdquo; pada pesananmu di halaman Store ini.
                {cashbackFromRupiah(checkoutItem.price) > 0 && (
                  <>
                    {" "}Setelah terkonfirmasi, kamu mendapat{" "}
                    <b style={{ color: "var(--accent-dark)" }}>
                      cashback {cashbackFromRupiah(checkoutItem.price).toLocaleString("id-ID")}{" "}
                      koin (10%)
                    </b>{" "}
                    ke saldo koinmu.
                  </>
                )}
              </p>
            )}
            {checkoutError && <div className="form-error" role="alert">{checkoutError}</div>}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
              <button
                type="button"
                className="btn primary"
                disabled={buy.isPending}
                onClick={() =>
                  buy.mutate({ merchId: checkoutItem.id, paymentMethod: payMethod })
                }
                aria-label={
                  payMethod === "koin"
                    ? `Bayar ${checkoutItem.name} dengan ${checkoutItem.coinPrice} koin`
                    : `Checkout ${checkoutItem.name} dengan transfer bank`
                }
              >
                {buy.isPending
                  ? "Memproses…"
                  : payMethod === "koin"
                    ? `Bayar ${checkoutItem.coinPrice.toLocaleString("id-ID")} Koin`
                    : `Checkout ${rupiah(checkoutItem.price)}`}
              </button>
              <button type="button" className="btn outline" onClick={() => setCheckoutItem(null)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// ---------- voucher & referral (satu tab, satu layar) ----------

function VoucherReferralPage({ token, showToast }: { token: string; showToast: (m: string) => void }) {
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const voucherData = useQuery({ queryKey: ["vouchers", token], queryFn: () => api.vouchers({ token }) });
  const referralData = useQuery({ queryKey: ["referral", token], queryFn: () => api.referral({ token }) });
  const claim = useMutation({
    mutationFn: (c: string) => api.claimVoucher({ token, code: c }),
    onSuccess: (res) => {
      setCode("");
      setError("");
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => setError(errText(e)),
  });
  const claimedCount = (voucherData.data?.items ?? []).filter((v) => v.claimed && !v.used).length;
  const referralCode = referralData.data?.code ?? "";
  const referred = referralData.data?.referred ?? [];
  const points = referralData.data?.points ?? voucherData.data?.points ?? 0;
  const coinBalance = referralData.data?.coinBalance ?? 0;

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      showToast("Kode referral disalin. Bagikan ke temanmu!");
    } catch {
      showToast(`Kode referral kamu: ${referralCode}`);
    }
  };

  return (
    <main className="page vr-page">
      <div className="vr-head">
        <div>
          <div className="eyebrow">Voucher &amp; Referral</div>
          <h1 className="vr-title">Voucher &amp; kode referralmu.</h1>
        </div>
        <p className="sub vr-sub">
          <b style={{ color: "var(--text)" }}>Voucher</b> = kode diskon saat checkout kursus.{" "}
          <b style={{ color: "var(--text)" }}>Kode referral</b> = kodemu sendiri untuk
          dibagikan ke teman.
        </p>
      </div>

      <div className="vr-layout">
        {/* ----- referral: kode milik pengguna, ditandai besar ----- */}
        <section aria-label="Kode referral kamu" className="vr-col">
          {referralData.isPending ? (
            <p className="sub">Memuat data referral…</p>
          ) : (
            <>
              <div className="referral-hero vr-hero">
                <div className="referral-hero-label vr-hero-label">
                  <Gift size={18} aria-hidden /> KODE REFERRAL KAMU
                </div>
                <div className="vr-code-row">
                  <div className="referral-hero-code vr-hero-code">{referralCode}</div>
                  <button type="button" className="btn lime vr-copy" onClick={() => void copyReferral()}>
                    Salin Kode Referral
                  </button>
                </div>
                <p className="referral-hero-text vr-hero-text">
                  Bagikan kode ini. Setiap teman yang mendaftar pakai kodemu, kamu mendapat
                  100 koin.
                </p>
                <p className="referral-hero-note vr-hero-note">
                  Temanmu memasukkan kode ini di kolom &ldquo;Kode referral teman&rdquo; saat
                  mendaftar, langsung dapat 50 koin, lalu punya kode referralnya sendiri.
                </p>
                <div className="referral-hero-stats vr-hero-stats">
                  <div>
                    <span className="referral-stat-num vr-stat-num">{referred.length} orang</span>
                    <span className="referral-stat-label vr-stat-label">sudah bergabung</span>
                  </div>
                  <div>
                    <span className="referral-stat-num vr-stat-num">
                      {coinBalance.toLocaleString("id-ID")} koin
                    </span>
                    <span className="referral-stat-label vr-stat-label">saldo koinmu</span>
                  </div>
                  <div>
                    <span className="referral-stat-num vr-stat-num">+100 koin</span>
                    <span className="referral-stat-label vr-stat-label">
                      per teman daftar (temanmu 50)
                    </span>
                  </div>
                </div>
              </div>
              <div className="vr-mini-row">
                <div className="card vr-mini vr-benefit">
                  <h3>
                    <Gift size={16} style={{ verticalAlign: -3 }} /> Benefit referral
                  </h3>
                  <p className="sub">
                    Temanmu bisa langsung belajar di komunitas KEI. Kamu dapat 100 koin per
                    teman yang daftar pakai kodemu; temanmu dapat 50 koin.
                  </p>
                  <p className="sub">
                    Koin <b>{coinBalance.toLocaleString("id-ID")}</b> · Points{" "}
                    <b>{points.toLocaleString("id-ID")}</b>
                  </p>
                </div>
                <div className="card vr-mini">
                  <h3>Teman yang bergabung</h3>
                  {referred.length === 0 ? (
                    <p className="sub">
                      Belum ada. Nama teman yang daftar pakai kodemu muncul di sini.
                    </p>
                  ) : (
                    <div className="vr-friends-list">
                      {referred.map((r) => (
                        <div key={`${r.name}-${r.joinedAt}`} className="meta vr-friend">
                          <div className="avatar" aria-hidden>{initials(r.name)}</div>
                          <div>
                            <b>{r.name}</b>
                            <br />
                            <small>Bergabung {fmtDate(r.joinedAt)}</small>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        {/* ----- voucher ----- */}
        <section aria-label="Voucher dan reward" className="vr-col">
          <div className="vr-voucher-head">
            <h2>Voucher &amp; Reward</h2>
            <p className="sub">
              Klaim voucher, redeem promo, dan kumpulkan points.
            </p>
          </div>
          {voucherData.isPending ? (
            <p className="sub">Memuat voucher…</p>
          ) : (
            <>
              <div className="vr-voucher-list">
                {(voucherData.data?.items ?? []).map((v) => (
                  <article key={v.id} className="voucher vr-voucher">
                    <span className="pill" style={{ background: "#fff", color: "var(--accent-dark)" }}>
                      {v.used ? "SUDAH DIPAKAI" : v.claimed ? "ADA DI AKUNMU" : "TERSEDIA"}
                    </span>
                    <h2>{v.title}</h2>
                    <p className="vr-voucher-desc">
                      {v.description} Diskon {v.percent}%.
                    </p>
                    <div className="vr-voucher-row">
                      <code>{v.code}</code>
                      {v.used ? (
                        <span className="pill gray">Sudah dipakai saat checkout</span>
                      ) : v.claimed ? (
                        <p className="vr-voucher-hint">
                          Masukkan kode ini saat checkout kursus untuk memakai diskonnya.
                        </p>
                      ) : (
                        <button
                          type="button"
                          className="btn lime small"
                          disabled={claim.isPending}
                          onClick={() => claim.mutate(v.code)}
                          aria-label={`Klaim voucher ${v.code}`}
                        >
                          Klaim Voucher
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <div className="vr-mini-row">
                <div className="card vr-mini">
                  <h3>
                    <Sparkles size={16} style={{ verticalAlign: -3 }} /> Punya kode voucher?
                  </h3>
                  <p className="sub">
                    Kode dari KEI, mentor, event, atau partner.
                  </p>
                  <label className="flabel" htmlFor="voucher-code">Kode voucher</label>
                  <div className="vr-redeem-row">
                    <input
                      id="voucher-code"
                      aria-label="Kode voucher"
                      className="field"
                      value={code}
                      {...FIELDS.claimVoucher.code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="Contoh: KEI-WELCOME20"
                    />
                    <button
                      type="button"
                      className="btn primary small"
                      disabled={claim.isPending}
                      onClick={() => {
                        if (!code.trim()) {
                          setError("Masukkan kode voucher.");
                          return;
                        }
                        claim.mutate(code.trim());
                      }}
                    >
                      Klaim
                    </button>
                  </div>
                  {error && <div className="form-error" role="alert">{error}</div>}
                </div>
                <div className="card vr-mini">
                  <h3>
                    <Award size={16} style={{ verticalAlign: -3 }} /> Reward-ku
                  </h3>
                  <p className="sub vr-reward-lines">
                    Points: <b>{(voucherData.data?.points ?? 0).toLocaleString("id-ID")}</b>
                    <br />
                    Voucher aktif di akun: <b>{claimedCount}</b>
                  </p>
                  <p className="sub">
                    Points dari menyelesaikan materi &amp; lulus assessment. Koin dari bonus
                    referral, klaim per jam, dan top up.
                  </p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}

// ---------- certification ----------

type CertLevel = "level1" | "level2" | "level3";

function CertPage({
  token, user, showToast,
}: {
  token: string;
  user: User;
  showToast: (m: string) => void;
}) {
  const [quizLevel, setQuizLevel] = useState<CertLevel | null>(null);
  const data = useQuery({
    queryKey: ["certification", token],
    queryFn: () => api.certification({ token }),
  });
  const labels: Record<string, string> = {
    level1: "LEVEL 1", level2: "LEVEL 2", level3: "LEVEL 3",
  };
  const subs: Record<string, string> = {
    level1: "Foundation competency",
    level2: "Work-ready competency",
    level3: "Advanced competency",
  };

  return (
    <main className="page">
      <div className="eyebrow">Certification</div>
      <h1 className="title">Belajar → Assessment → Certified.</h1>
      <p className="sub">
        Kerjakan assessment tiap level. Nilai minimal 70 menerbitkan sertifikat berkode unik
        atas namamu, {user.name}.
      </p>
      {data.isPending ? (
        <p className="sub" style={{ marginTop: 20 }}>Memuat jalur sertifikasi…</p>
      ) : (
        <div className="grid">
          {(data.data?.levels ?? []).map((l) =>
            l.certificateCode ? (
              <article key={l.level} className="card cert-card">
                <Award size={40} color="var(--accent-dark)" aria-hidden />
                <span className="pill" style={{ display: "block", width: "fit-content", margin: "10px auto 0" }}>
                  {labels[l.level] ?? l.level} • TERSERTIFIKASI
                </span>
                <h2 style={{ fontSize: 21, margin: "10px 0 4px" }}>{l.title}</h2>
                <p className="sub" style={{ fontSize: 13.5, margin: "0 0 10px" }}>
                  Diterbitkan untuk <b>{user.name}</b>
                  {l.issuedAt ? <> pada {fmtDate(l.issuedAt)}</> : null}
                  {l.bestScore !== null ? <> • nilai terbaik {l.bestScore}</> : null}
                </p>
                <div className="cert-code">{l.certificateCode}</div>
              </article>
            ) : (
              <article key={l.level} className="card" style={{ display: "flex", flexDirection: "column" }}>
                <span className="pill" style={{ alignSelf: "flex-start" }}>{labels[l.level] ?? l.level}</span>
                <h2 style={{ fontSize: 21, margin: "12px 0 4px" }}>{l.title}</h2>
                <p className="sub" style={{ fontSize: 14 }}>{subs[l.level] ?? ""}</p>
                <p className="sub" style={{ fontSize: 13 }}>
                  {l.bestScore === null
                    ? "Belum pernah assessment di level ini."
                    : `Nilai terbaikmu: ${l.bestScore}. Sedikit lagi, coba lagi!`}
                </p>
                <div style={{ marginTop: "auto" }}>
                  <button type="button" className="btn primary"
                    onClick={() => setQuizLevel(l.level as CertLevel)}
                    aria-label={`Mulai assessment ${l.title}`}>
                    Mulai Assessment
                  </button>
                </div>
              </article>
            ),
          )}
        </div>
      )}
      {quizLevel && (
        <QuizModal
          token={token}
          level={quizLevel}
          close={() => setQuizLevel(null)}
          showToast={showToast}
        />
      )}
    </main>
  );
}

function QuizModal({
  token, level, close, showToast,
}: {
  token: string;
  level: CertLevel;
  close: () => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ score: number; passed: boolean; certificateCode: string | null } | null>(null);
  const quiz = useQuery({
    queryKey: ["assessment", token, level],
    queryFn: () => api.getAssessment({ token, level }),
  });
  const questions = quiz.data?.questions ?? [];

  const submit = useMutation({
    mutationFn: () => api.submitAssessment({ token, level, answers }),
    onSuccess: (data) => {
      setResult(data);
      void queryClient.invalidateQueries();
      if (data.passed) showToast("Selamat, kamu lulus assessment!");
    },
    onError: (e) => setError(errText(e)),
  });

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-label="Assessment sertifikasi">
      <div className="modal-box" style={{ width: "min(640px, 100%)" }}>
        <div className="modal-head">
          <h2>Assessment {quiz.data?.title ?? ""}</h2>
          <button type="button" className="close-btn" aria-label="Tutup assessment" onClick={close}>
            <X size={19} />
          </button>
        </div>
        {result ? (
          <div style={{ textAlign: "center", padding: "14px 0 6px" }}>
            <Trophy size={44} color={result.passed ? "var(--accent-dark)" : "#b45309"} aria-hidden />
            <div className="stat-num" style={{ fontSize: 42 }}>{result.score}</div>
            {result.passed ? (
              <>
                <p className="sub">
                  Kamu lulus! Sertifikatmu sudah terbit dengan kode:
                </p>
                <div className="refcode" style={{ fontSize: 20 }}>{result.certificateCode}</div>
              </>
            ) : (
              <p className="sub">
                Belum mencapai nilai minimal 70. Pelajari lagi materinya, lalu coba assessment lagi.
              </p>
            )}
            <button type="button" className="btn primary" style={{ marginTop: 16 }} onClick={close}>
              Selesai
            </button>
          </div>
        ) : quiz.isPending ? (
          <p className="sub">Memuat soal…</p>
        ) : (
          <>
            <p className="sub" style={{ fontSize: 13.5 }}>
              {questions.length} soal pilihan ganda. Jawab semua, nilai minimal 70 untuk lulus.
            </p>
            {questions.map((q, qi) => (
              <fieldset key={qi} className="quiz-q" style={{ border: "1px solid var(--border)" }}>
                <legend className="q-text" style={{ padding: "0 6px" }}>{qi + 1}. {q.q}</legend>
                {q.options.map((opt, oi) => (
                  <label key={oi} className="quiz-opt">
                    <input
                      type="radio"
                      name={`quiz-${level}-${qi}`}
                      checked={answers[qi] === oi}
                      onChange={() =>
                        setAnswers((a) => {
                          const next = [...a];
                          next[qi] = oi;
                          return next;
                        })
                      }
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </fieldset>
            ))}
            {error && <div className="form-error" role="alert">{error}</div>}
            <button
              type="button"
              className="btn primary"
              style={{ width: "100%" }}
              disabled={submit.isPending}
              onClick={() => {
                if (answers.filter((a) => a !== undefined).length < questions.length) {
                  setError("Jawab semua soal dulu, ya.");
                  return;
                }
                setError("");
                submit.mutate();
              }}
            >
              {submit.isPending ? "Menilai…" : "Kirim Jawaban"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- feedback ----------

const FEEDBACK_CATEGORIES = [
  "Kurikulum", "Mentor", "LMS / Website", "Course / Produk",
  "Community", "Customer Service", "Ide / Feature Request",
];

function FeedbackPage({
  token, user, openAuth, showToast,
}: {
  token: string;
  user: User | null;
  openAuth: (t: "login" | "register") => void;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState(FEEDBACK_CATEGORIES[0] ?? "Kurikulum");
  const [courseId, setCourseId] = useState<number | "">("");
  const [body, setBody] = useState("");
  const catalog = useQuery({
    queryKey: ["catalog", token],
    queryFn: () => api.getCatalog({ token }),
    enabled: Boolean(user),
  });
  const myCourses = (catalog.data?.courses ?? []).filter((c) => c.enrolled);
  const [error, setError] = useState("");
  const list = useQuery({
    queryKey: ["feedback", token],
    queryFn: () => api.feedbackList({ token }),
    enabled: Boolean(user),
  });
  const submit = useMutation({
    mutationFn: () => api.submitFeedback({ token, category, courseId: courseId === "" ? null : courseId, body }),
    onSuccess: () => {
      setBody("");
      void queryClient.invalidateQueries();
      showToast("Feedback terkirim ke team KEI. Terima kasih!");
    },
    onError: (e) => setError(errText(e)),
  });
  const setStatus = useMutation({
    mutationFn: (v: { feedbackId: number; status: "Baru" | "Ditinjau" | "Dibalas" | "Selesai" }) =>
      api.setFeedbackStatus({ token, ...v }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => showToast(errText(e)),
  });

  return (
    <main className="page">
      <div className="eyebrow">Direct Feedback</div>
      <h1 className="title">Bantu KEI jadi lebih baik.</h1>
      <p className="sub">
        Kirim masukan langsung ke team KEI. Feedback dapat diberi kategori dan status tindak lanjut.
      </p>
      {user ? (
        <>
          <div className="card" style={{ maxWidth: 800, marginTop: 20 }}>
            <label className="flabel" htmlFor="fb-course">Course yang diikuti (opsional)</label>
            <select id="fb-course" className="field" value={courseId}
              onChange={(e) => setCourseId(e.target.value === "" ? "" : Number(e.target.value))}>
              <option value="">Umum (tanpa course)</option>
              {myCourses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <label className="flabel" htmlFor="fb-category">Kategori</label>
            <select id="fb-category" className="field" value={category}
              onChange={(e) => setCategory(e.target.value)}>
              {FEEDBACK_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <label className="flabel" htmlFor="fb-body">Feedback</label>
            <textarea id="fb-body" className="field" style={{ height: 130 }} value={body} {...FIELDS.submitFeedback.body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Apa yang perlu diperbaiki atau dikembangkan?" />
            {error && <div className="form-error" role="alert">{error}</div>}
            <button type="button" className="btn primary" disabled={submit.isPending}
              onClick={() => {
                if (!body.trim()) { setError("Tulis feedback terlebih dahulu."); return; }
                setError("");
                submit.mutate();
              }}>
              <Send size={16} /> {submit.isPending ? "Mengirim…" : "Kirim Feedback ke Team KEI"}
            </button>
          </div>
          <h2 style={{ marginTop: 32, fontSize: 22 }}>
            {list.data?.isAdmin ? "Semua feedback masuk" : "Feedback saya"}
          </h2>
          {list.isPending ? (
            <p className="sub">Memuat feedback…</p>
          ) : (list.data?.items ?? []).length === 0 ? (
            <div className="card empty" style={{ maxWidth: 800 }}>
              <b>Belum ada feedback</b>
              Feedback yang kamu kirim akan muncul di sini beserta statusnya.
            </div>
          ) : (
            (list.data?.items ?? []).map((f) => (
              <article key={f.id} className="card" style={{ maxWidth: 800, marginTop: 12 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span className="pill">{f.courseTitle ?? "Umum (tanpa course)"}</span>
                  <span className="pill gray">{f.category}</span>
                  <span className={`pill${f.status === "Selesai" || f.status === "Dibalas" ? "" : " amber"}`}>{f.status.toUpperCase()}</span>
                  <small className="sub">
                    {list.data?.isAdmin ? `${f.authorName} • ` : ""}{fmtDateTime(f.createdAt)}
                  </small>
                </div>
                <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55, marginBottom: 0 }}>{f.body}</p>
                {list.data?.isAdmin && (
                  <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                    {(["Baru", "Ditinjau", "Dibalas", "Selesai"] as const).map((s) => (
                      <button key={s} type="button"
                        className={`btn small ${f.status === s ? "primary" : "outline"}`}
                        onClick={() => setStatus.mutate({ feedbackId: f.id, status: s })}
                        aria-label={`Tandai feedback ${f.id} sebagai ${s}`}>
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </>
      ) : (
        <div className="card lock-screen" style={{ marginTop: 20 }}>
          <div className="lock-ic-big"><Heart size={30} /></div>
          <h2 style={{ fontSize: 22 }}>Masuk untuk mengirim feedback</h2>
          <p className="sub" style={{ maxWidth: 440, margin: "0 auto 18px" }}>
            Supaya team KEI bisa menindaklanjuti dan kamu bisa memantau statusnya dari akunmu.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" className="btn primary" onClick={() => openAuth("login")}>Masuk</button>
            <button type="button" className="btn outline" onClick={() => openAuth("register")}>Daftar Akun Baru</button>
          </div>
        </div>
      )}
    </main>
  );
}

// ---------- mentor ----------

function MentorPage({
  token, user, openAuth, showToast, onChat,
}: {
  token: string;
  user: User | null;
  openAuth: (t: "login" | "register") => void;
  showToast: (m: string) => void;
  onChat: (userId: number) => void;
}) {
  const queryClient = useQueryClient();
  const [note, setNote] = useState("");
  const [giftTarget, setGiftTarget] = useState<{ id: number; name: string; role: string } | null>(null);
  const data = useQuery({ queryKey: ["mentors", token], queryFn: () => api.mentors({ token }) });
  const request = useMutation({
    mutationFn: (mentorId: number) => api.requestMentor({ token, mentorId, note }),
    onSuccess: (res) => {
      setNote("");
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => showToast(errText(e)),
  });
  const decide = useMutation({
    mutationFn: (v: { requestId: number; decision: "setujui" | "tolak" }) =>
      api.decideMentorRequest({ token, ...v }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => showToast(errText(e)),
  });
  const become = useMutation({
    mutationFn: () => api.becomeMentor({ token }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast("Selamat! Akunmu sekarang berperan mentor di KEI.");
    },
    onError: (e) => showToast(errText(e)),
  });
  const statusPill = (status: string) =>
    status === "Ditetapkan admin"
      ? ""
      : status.startsWith("Ditolak")
        ? " gray"
        : " amber";
  const hasActiveRequest = (data.data?.myRequests ?? []).some((r) =>
    [
      "Menunggu persetujuan mentor",
      "Disetujui mentor — menunggu penetapan admin",
      "Ditetapkan admin",
    ].includes(r.status),
  );

  return (
    <main className="page">
      <div className="eyebrow">Talent Pool</div>
      <h1 className="title">Temukan mentor.</h1>
      <p className="sub">
        Setiap member bebas memilih mentornya masing-masing. Alurnya: kamu mengajukan
        permintaan → mentor menyetujui atau menolak → admin menetapkan (mendelegasikan)
        kamu ke mentor tersebut. Mentor mendapat poin kredensial +10 setiap peserta
        ditetapkan kepadanya dan +25 setiap peserta binaannya menyelesaikan sebuah course.
      </p>
      {user && user.role !== "member" && (
        <div className="card" style={{ marginTop: 16, maxWidth: 520 }}>
          <small className="sub">Poin kredensial kamu sebagai mentor</small>
          <div className="stat-num">
            {(data.data?.myCredentialPoints ?? user.credentialPoints).toLocaleString("id-ID")} poin
          </div>
        </div>
      )}
      {user && !hasActiveRequest && (
        <div style={{ maxWidth: 640, marginTop: 18 }}>
          <label className="flabel" htmlFor="mentor-note">Catatan untuk mentor (opsional)</label>
          <textarea
            id="mentor-note"
            className="field"
            style={{ height: 72 }}
            value={note}
            {...FIELDS.requestMentor.note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Contoh: Saya ingin dibimbing PivotTable untuk laporan kerja."
          />
        </div>
      )}
      {data.isPending ? (
        <p className="sub" style={{ marginTop: 20 }}>Memuat direktori mentor…</p>
      ) : (
        <div className="grid">
          {(data.data?.mentors ?? []).map((m) => (
            <article key={m.id} className="card" style={{ display: "flex", flexDirection: "column" }}>
              <div className="meta">
                <div className="avatar" aria-hidden>{initials(m.name)}</div>
                <div>
                  <b>{m.name}</b>{m.verified ? <> <VerifiedBadge /></> : null} <span className="pill">{roleLabel(m.role)}</span>
                  {m.isExample && <span className="pill amber" style={{ marginLeft: 6 }}>MENTOR CONTOH</span>}
                  <br />
                  <small>{[m.headline, m.city].filter(Boolean).join(" • ") || "Mentor KEI"}</small>
                </div>
              </div>
              <p className="sub" style={{ fontSize: 14, margin: "14px 0 0" }}>
                Poin kredensial: <b>{m.credentialPoints.toLocaleString("id-ID")} poin</b>
                <br />
                Peserta binaan: <b>{m.menteeCount} orang</b>
                <br />
                Gift diterima: <b>{m.giftReceivedCount} gift</b>
              </p>
              {m.myStatus && (
                <p style={{ margin: "10px 0 0" }}>
                  <span className={`pill${statusPill(m.myStatus)}`}>{m.myStatus.toUpperCase()}</span>
                </p>
              )}
              <div style={{ marginTop: "auto", paddingTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {m.isMe ? (
                  <span className="pill">INI KAMU</span>
                ) : user ? (
                  <>
                    <button type="button" className="btn primary small"
                      disabled={request.isPending || hasActiveRequest}
                      onClick={() => request.mutate(m.id)}
                      aria-label={`Pilih ${m.name} sebagai mentor`}>
                      Pilih Mentor
                    </button>
                    <button type="button" className="btn outline small" onClick={() => onChat(m.id)}
                      aria-label={`Kirim pesan ke ${m.name}`}>
                      Kirim Pesan
                    </button>
                    <button type="button" className="btn soft small"
                      onClick={() => setGiftTarget({ id: m.id, name: m.name, role: m.role })}
                      aria-label={`Kirim gift ke ${m.name}`}>
                      <Gift size={15} /> Kirim Gift
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn primary small" onClick={() => openAuth("register")}
                    aria-label={`Daftar akun untuk memilih mentor ${m.name}`}>
                    Daftar untuk Memilih Mentor
                  </button>
                )}
              </div>
            </article>
          ))}
          <div className="card">
            <h3 style={{ marginTop: 0 }}><Sparkles size={18} style={{ verticalAlign: -3 }} /> Jadi Mentor KEI</h3>
            <p className="sub" style={{ fontSize: 14 }}>
              Punya skill Excel dan ingin berkontribusi? Masuk ke talent pool KEI, dampingi
              member lain, dan kumpulkan poin kredensial dari peserta binaanmu.
            </p>
            {user?.role === "member" ? (
              <button type="button" className="btn outline" disabled={become.isPending}
                onClick={() => become.mutate()}>
                {become.isPending ? "Memproses…" : "Daftar Jadi Mentor"}
              </button>
            ) : user ? (
              <span className="pill">KAMU SUDAH {roleLabel(user.role).toUpperCase()}</span>
            ) : (
              <button type="button" className="btn outline" onClick={() => openAuth("register")}>
                Daftar Akun Mentor
              </button>
            )}
          </div>
        </div>
      )}

      {(data.data?.incomingRequests ?? []).length > 0 && (
        <>
          <h2 style={{ marginTop: 34, fontSize: 22 }}>Permintaan peserta ke kamu</h2>
          <p className="sub" style={{ fontSize: 14 }}>
            Setujui atau tolak peserta yang memilihmu. Setelah kamu setujui, admin yang
            menetapkan peserta tersebut kepadamu.
          </p>
          {(data.data?.incomingRequests ?? []).map((r) => (
            <article key={r.id} className="card" style={{ maxWidth: 800, marginTop: 12 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <b>{r.menteeName}</b>
                <span className={`pill${statusPill(r.status)}`}>{r.status.toUpperCase()}</span>
                <small className="sub">{r.menteeEmail} • {fmtDate(r.createdAt)}</small>
              </div>
              {r.note && <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{r.note}</p>}
              {r.status === "Menunggu persetujuan mentor" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  <button type="button" className="btn primary small" disabled={decide.isPending}
                    onClick={() => decide.mutate({ requestId: r.id, decision: "setujui" })}
                    aria-label={`Setujui peserta ${r.menteeName}`}>
                    Setujui Peserta
                  </button>
                  <button type="button" className="btn danger-soft small" disabled={decide.isPending}
                    onClick={() => decide.mutate({ requestId: r.id, decision: "tolak" })}
                    aria-label={`Tolak peserta ${r.menteeName}`}>
                    Tolak
                  </button>
                </div>
              )}
            </article>
          ))}
        </>
      )}

      {(data.data?.myRequests ?? []).length > 0 && (
        <>
          <h2 style={{ marginTop: 34, fontSize: 22 }}>Pilihan mentor saya</h2>
          <div className="table-wrap" style={{ maxWidth: 800 }}>
            <table className="plain">
              <thead><tr><th>Mentor</th><th>Tanggal</th><th>Status</th></tr></thead>
              <tbody>
                {(data.data?.myRequests ?? []).map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.mentorName}</b>{r.note ? <><br /><small className="sub">{r.note}</small></> : null}</td>
                    <td>{fmtDate(r.createdAt)}</td>
                    <td><span className={`pill${statusPill(r.status)}`}>{r.status.toUpperCase()}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {giftTarget && (
        <GiftModal
          token={token}
          recipient={giftTarget}
          close={() => setGiftTarget(null)}
          showToast={showToast}
        />
      )}
    </main>
  );
}

// ---------- corporate ----------

function CorporatePage({
  token, showToast, go,
}: {
  token: string;
  showToast: (m: string) => void;
  go: (p: Page) => void;
}) {
  const [company, setCompany] = useState("");
  const [contact, setContact] = useState("");
  const [need, setNeed] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const submit = useMutation({
    mutationFn: () => api.corporateRequest({ token, company, contact, need }),
    onSuccess: () => {
      setSent(true);
      setCompany(""); setContact(""); setNeed("");
      showToast("Permintaan proposal terkirim ke team KEI.");
    },
    onError: (e) => setError(errText(e)),
  });

  return (
    <main className="page">
      <div className="eyebrow">KEI for Business</div>
      <h1 className="title">Learning untuk organisasi.</h1>
      <p className="sub">
        In-house training, mentor regional, studi kasus industri dan program pengembangan kompetensi.
      </p>
      <div className="grid">
        <div className="card">
          <h2 style={{ fontSize: 21, marginTop: 0 }}>In-House Training</h2>
          <p className="sub" style={{ fontSize: 14 }}>Training Excel sesuai kebutuhan perusahaan.</p>
          <a href="#proposal" className="btn primary small" style={{ textDecoration: "none" }}>Request Proposal</a>
        </div>
        <div className="card">
          <h2 style={{ fontSize: 21, marginTop: 0 }}>Industry Case</h2>
          <p className="sub" style={{ fontSize: 14 }}>Materi disusun berdasarkan kebutuhan pekerjaan nyata.</p>
          <button type="button" className="btn outline small" onClick={() => go("learning")}>Lihat Kursus Tematik</button>
        </div>
        <div className="card">
          <h2 style={{ fontSize: 21, marginTop: 0 }}>Regional Mentor</h2>
          <p className="sub" style={{ fontSize: 14 }}>Akses mentor berdasarkan kompetensi dan lokasi.</p>
          <button type="button" className="btn outline small" onClick={() => go("mentor")}>Cari Mentor</button>
        </div>
      </div>

      <div className="card" id="proposal" style={{ maxWidth: 800, marginTop: 26 }}>
        <h2 style={{ fontSize: 22, marginTop: 0 }}>Request proposal training</h2>
        {sent && (
          <div className="form-ok" role="status">
            Permintaanmu sudah terkirim dan tersimpan. Team KEI akan menghubungimu lewat kontak yang kamu isi.
          </div>
        )}
        <label className="flabel" htmlFor="corp-company">Perusahaan / organisasi</label>
        <input id="corp-company" className="field" value={company} {...FIELDS.corporateRequest.company}
          onChange={(e) => setCompany(e.target.value)} placeholder="Nama perusahaan" />
        <label className="flabel" htmlFor="corp-contact">Kontak (email / WhatsApp)</label>
        <input id="corp-contact" className="field" value={contact} {...FIELDS.corporateRequest.contact}
          onChange={(e) => setContact(e.target.value)} placeholder="Mis. hrd@perusahaan.com" />
        <label className="flabel" htmlFor="corp-need">Kebutuhan training</label>
        <textarea id="corp-need" className="field" style={{ height: 120 }} value={need} {...FIELDS.corporateRequest.need}
          onChange={(e) => setNeed(e.target.value)}
          placeholder="Mis. Training Excel untuk 25 staf finance, fokus laporan dan dashboard…" />
        {error && <div className="form-error" role="alert">{error}</div>}
        <button type="button" className="btn primary" disabled={submit.isPending}
          onClick={() => {
            if (company.trim().length < 2) { setError("Isi nama perusahaan/organisasi."); return; }
            if (contact.trim().length < 3) { setError("Isi kontak yang bisa dihubungi."); return; }
            if (need.trim().length < 3) { setError("Ceritakan kebutuhan training-nya."); return; }
            setError("");
            setSent(false);
            submit.mutate();
          }}>
          <Send size={16} /> {submit.isPending ? "Mengirim…" : "Kirim Permintaan Proposal"}
        </button>
      </div>
    </main>
  );
}

// ---------- strategy (admin) ----------

function StrategyPage({ token, showToast }: { token: string; showToast: (m: string) => void }) {
  const queryClient = useQueryClient();
  const [vCode, setVCode] = useState("");
  const [vTitle, setVTitle] = useState("");
  const [vDesc, setVDesc] = useState("");
  const [vPercent, setVPercent] = useState("10");
  const [vError, setVError] = useState("");
  const data = useQuery({ queryKey: ["strategy", token], queryFn: () => api.strategy({ token }) });
  const setRole = useMutation({
    mutationFn: (v: { userId: number; role: "member" | "mentor" | "admin" }) =>
      api.setUserRole({ token, ...v }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast("Peran pengguna diperbarui.");
    },
    onError: (e) => showToast(errText(e)),
  });
  const createVoucher = useMutation({
    mutationFn: () =>
      api.createVoucher({
        token, code: vCode, title: vTitle, description: vDesc,
        percent: Number.parseInt(vPercent, 10) || 0,
      }),
    onSuccess: () => {
      setVCode(""); setVTitle(""); setVDesc("");
      void queryClient.invalidateQueries();
      showToast("Voucher baru dibuat.");
    },
    onError: (e) => setVError(errText(e)),
  });

  if (data.isPending) {
    return (
      <main className="page">
        <p className="sub">Memuat halaman strategy…</p>
      </main>
    );
  }
  if (data.isError || !data.data) {
    return (
      <main className="page">
        <div className="card lock-screen">
          <div className="lock-ic-big"><ShieldCheck size={30} /></div>
          <h1 className="title" style={{ fontSize: 26 }}>Khusus admin KEI</h1>
          <p className="sub">{data.isError ? errText(data.error) : "Data tidak tersedia."}</p>
        </div>
      </main>
    );
  }
  const d = data.data;

  return (
    <main className="page">
      <div className="eyebrow">KEI Strategy Hub • Khusus Admin</div>
      <h1 className="title">SWOT → Product → Feature.</h1>
      <p className="sub">
        Halaman internal ini menerjemahkan SWOT dan 23 strategi TOWS KEI menjadi ekosistem fitur digital.
        Hanya akun admin yang bisa membukanya.
      </p>

      <div className="grid4">
        <div className="card"><div className="stat-num">{d.users.length}</div><small className="sub">Pengguna terdaftar</small></div>
        <div className="card"><div className="stat-num">{d.orderCount}</div><small className="sub">Total order</small></div>
        <div className="card"><div className="stat-num">{d.paidOrderCount}</div><small className="sub">Order lunas</small></div>
        <div className="card"><div className="stat-num" style={{ fontSize: 24 }}>{rupiah(d.revenue)}</div><small className="sub">Pendapatan tercatat</small></div>
      </div>

      <div className="swot">
        {d.swot.map((box) => (
          <div key={box.title} className={`swot-box ${box.tone}`}>
            <h3>{box.title}</h3>
            <ul>{box.items.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>
        ))}
      </div>

      <h2 style={{ marginTop: 36, fontSize: 24 }}>23 strategi TOWS yang diterjemahkan ke platform</h2>
      <div className="table-wrap">
        <table className="plain">
          <thead><tr><th>#</th><th>Strategi</th><th>Implementasi pada platform</th></tr></thead>
          <tbody>
            {d.tows.map((t, i) => (
              <tr key={t.name}><td>{i + 1}</td><td><b>{t.name}</b></td><td>{t.impl}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 style={{ marginTop: 36, fontSize: 24 }}>Kelola pengguna &amp; peran</h2>
      <div className="table-wrap">
        <table className="plain">
          <thead><tr><th>Nama</th><th>Email</th><th>Points</th><th>Bergabung</th><th>Peran</th></tr></thead>
          <tbody>
            {d.users.map((u) => (
              <tr key={u.id}>
                <td><b>{u.name}</b>{u.verified ? <> <VerifiedBadge size={15} /></> : null}</td>
                <td>{u.email}</td>
                <td>{u.points.toLocaleString("id-ID")}</td>
                <td>{fmtDate(u.createdAt)}</td>
                <td>
                  <select
                    aria-label={`Peran ${u.name}`}
                    value={u.role}
                    onChange={(e) =>
                      setRole.mutate({ userId: u.id, role: e.target.value as "member" | "mentor" | "admin" })
                    }
                    style={{ border: "1px solid var(--border)", borderRadius: 8, padding: "7px 9px", background: "#fff" }}
                  >
                    <option value="member">Member</option>
                    <option value="mentor">Mentor</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid" style={{ gridTemplateColumns: undefined }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Buat voucher baru</h3>
          <label className="flabel" htmlFor="new-voucher-code">Kode</label>
          <input id="new-voucher-code" className="field" value={vCode} {...FIELDS.createVoucher.code}
            onChange={(e) => setVCode(e.target.value)} placeholder="Mis. KEI-MERDEKA25" />
          <label className="flabel" htmlFor="new-voucher-title">Judul</label>
          <input id="new-voucher-title" className="field" value={vTitle} {...FIELDS.createVoucher.title}
            onChange={(e) => setVTitle(e.target.value)} placeholder="Mis. Promo Merdeka" />
          <label className="flabel" htmlFor="new-voucher-desc">Deskripsi</label>
          <input id="new-voucher-desc" className="field" value={vDesc} {...FIELDS.createVoucher.description}
            onChange={(e) => setVDesc(e.target.value)} placeholder="Diskon untuk semua kursus" />
          <label className="flabel" htmlFor="new-voucher-percent">Diskon (%)</label>
          <input id="new-voucher-percent" className="field" type="number" {...FIELDS.createVoucher.percent} value={vPercent}
            onChange={(e) => setVPercent(e.target.value)} />
          {vError && <div className="form-error" role="alert">{vError}</div>}
          <button type="button" className="btn primary" disabled={createVoucher.isPending}
            onClick={() => {
              if (vCode.trim().length < 3) { setVError("Kode voucher minimal 3 karakter."); return; }
              if (vTitle.trim().length < 2) { setVError("Isi judul voucher."); return; }
              const pct = Number.parseInt(vPercent, 10);
              if (!pct || pct < 1 || pct > 90) { setVError("Diskon harus 1–90%."); return; }
              setVError("");
              createVoucher.mutate();
            }}>
            Buat Voucher
          </button>
        </div>
        <div className="card" style={{ gridColumn: "span 2" }}>
          <h3 style={{ marginTop: 0 }}>Permintaan corporate masuk</h3>
          {d.corporateRequests.length === 0 ? (
            <p className="sub" style={{ fontSize: 14 }}>Belum ada permintaan proposal dari halaman Corporate.</p>
          ) : (
            d.corporateRequests.map((c) => (
              <div key={c.id} style={{ padding: "10px 0", borderBottom: "1px solid #edf2ee" }}>
                <b>{c.company}</b> <small className="sub">• {c.contact} • {fmtDateTime(c.createdAt)}</small>
                <p className="sub" style={{ fontSize: 14, whiteSpace: "pre-wrap", margin: "4px 0 0" }}>{c.need}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
