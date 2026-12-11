import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck, BarChart3, Building2, Cake, CalendarDays, Check, ChevronLeft, ChevronRight, Coins,
  Flag, Gift, GraduationCap, Heart, Pencil, Plus, Search, Send, ShoppingBag, Trash2, Trophy,
  Users, X,
} from "lucide-react";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { TestimonialAvatar } from "./TestimonialAvatar";
import { partnerLogoSrc } from "./PartnerLogos";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();

type Dashboard = ApiResponse<typeof api, "adminDashboard">;
type Order = Dashboard["orders"][number];
type ReferralCode = Dashboard["referralCodes"][number];
type Tab = "sales" | "members" | "birthday" | "completion" | "feedback" | "reports" | "calendar" | "referral" | "mentor" | "coins" | "showcase" | "merch";
type Period = "daily" | "weekly" | "monthly";

const rupiah = (n: number) => "Rp" + n.toLocaleString("id-ID");
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
const fmtBirthDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString("id-ID", {
    day: "numeric", month: "long", year: "numeric",
  });
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("id-ID", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
const roleLabel = (role: string) =>
  role === "admin" ? "Admin KEI" : role === "mentor" ? "Mentor" : "Member";
const pct = (part: number, total: number) =>
  total === 0 ? "0%" : `${Math.round((part / total) * 1000) / 10}%`.replace(".", ",");

function errText(e: unknown): string {
  return e instanceof Error ? e.message : "Terjadi kesalahan. Coba lagi.";
}

// Tanggal kalender Asia/Jakarta (WIB) dari sebuah timestamp ISO: "YYYY-MM-DD".
function jakartaKey(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "01";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function todayJakartaKey(): string {
  return jakartaKey(new Date().toISOString());
}
function addDaysKey(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function mondayKey(key: string): string {
  const d = new Date(`${key}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Senin = 0
  return addDaysKey(key, -dow);
}
const MONTHS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
function labelDayKey(key: string): string {
  const [y = "1970", m = "01", d = "01"] = key.split("-");
  return `${Number(d)} ${MONTHS_ID[Number(m) - 1] ?? ""} ${y}`;
}

type Bucket = {
  key: string;
  label: string;
  orders: number;
  paid: number;
  pending: number;
  revenue: number;
  discount: number;
};

function buildBuckets(orders: Order[], period: Period): { buckets: Bucket[]; inRange: Order[] } {
  const today = todayJakartaKey();
  const defs: Array<{ key: string; label: string; match: (dayKey: string) => boolean }> = [];
  if (period === "daily") {
    for (let i = 13; i >= 0; i--) {
      const key = addDaysKey(today, -i);
      defs.push({ key, label: labelDayKey(key), match: (d) => d === key });
    }
  } else if (period === "weekly") {
    const thisMonday = mondayKey(today);
    for (let i = 7; i >= 0; i--) {
      const start = addDaysKey(thisMonday, -7 * i);
      const end = addDaysKey(start, 6);
      defs.push({
        key: start,
        label: `${labelDayKey(start)} – ${labelDayKey(end)}`,
        match: (d) => d >= start && d <= end,
      });
    }
  } else {
    const [ty = 1970, tm = 1] = today.split("-").map(Number);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(ty, tm - 1 - i, 1));
      const key = d.toISOString().slice(0, 7);
      defs.push({
        key,
        label: `${MONTHS_ID[d.getUTCMonth()] ?? ""} ${d.getUTCFullYear()}`,
        match: (day) => day.slice(0, 7) === key,
      });
    }
  }
  const buckets: Bucket[] = defs.map((d) => ({
    key: d.key, label: d.label, orders: 0, paid: 0, pending: 0, revenue: 0, discount: 0,
  }));
  const inRange: Order[] = [];
  for (const o of orders) {
    const dayKey = jakartaKey(o.status === "lunas" && o.paidAt ? o.paidAt : o.createdAt);
    const idx = defs.findIndex((d) => d.match(dayKey));
    if (idx < 0) continue;
    inRange.push(o);
    const b = buckets[idx];
    if (!b) continue;
    b.orders += 1;
    if (o.status === "lunas") {
      b.paid += 1;
      b.revenue += o.amount;
      b.discount += o.discount;
    } else {
      b.pending += 1;
    }
  }
  return { buckets, inRange };
}

export function AdminDashboardPage({
  token, showToast, initialTab,
}: {
  token: string;
  showToast: (m: string) => void;
  initialTab?: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab ?? "sales");
  const data = useQuery({
    queryKey: ["admin-dashboard", token],
    queryFn: () => api.adminDashboard({ token }),
  });
  const d = data.data;

  const tabs: Array<{ id: Tab; label: string; icon: React.ReactNode }> = [
    { id: "sales", label: "Rekap Penjualan", icon: <BarChart3 size={16} /> },
    { id: "members", label: "Rekap Anggota", icon: <Users size={16} /> },
    {
      id: "birthday",
      label:
        (d?.birthdays.today.length ?? 0) > 0
          ? `Ulang Tahun (${d?.birthdays.today.length} hari ini)`
          : "Ulang Tahun",
      icon: <Cake size={16} />,
    },
    { id: "completion", label: "Penyelesaian Course", icon: <Trophy size={16} /> },
    { id: "feedback", label: "Feedback Peserta", icon: <Heart size={16} /> },
    {
      id: "reports",
      label:
        (d?.reports.filter((r) => r.status === "Baru").length ?? 0) > 0
          ? `Laporan Konten (${d?.reports.filter((r) => r.status === "Baru").length} baru)`
          : "Laporan Konten",
      icon: <Flag size={16} />,
    },
    { id: "calendar", label: "Kalender Plan", icon: <CalendarDays size={16} /> },
    { id: "referral", label: "Kode Referral", icon: <Gift size={16} /> },
    { id: "mentor", label: "Mentor", icon: <GraduationCap size={16} /> },
    { id: "coins", label: "Paket Koin", icon: <Coins size={16} /> },
    { id: "showcase", label: "Partner & Testimoni", icon: <Building2 size={16} /> },
    { id: "merch", label: "Merchandise", icon: <ShoppingBag size={16} /> },
  ];

  return (
    <main className="page">
      <div className="eyebrow">Khusus Admin</div>
      <h1 className="title">Dashboard Admin</h1>
      <p className="sub">
        Rekap penjualan, anggota, ulang tahun member, penyelesaian course, feedback
        peserta, laporan konten komunitas, kalender plan, kode referral, mentor, paket top up koin, logo partner,
        testimoni Beranda, dan stok merchandise Store.
      </p>
      {d && d.birthdays.today.length > 0 && tab !== "birthday" && (
        <section className="card birthday-banner" aria-label="Pengingat ulang tahun member hari ini">
          <span className="birthday-banner-icon" aria-hidden><Cake size={24} /></span>
          <span style={{ flex: 1, minWidth: 220 }}>
            <b style={{ display: "block", fontSize: 17 }}>
              Hari ini ada {d.birthdays.today.length} member yang berulang tahun
            </b>
            <span className="sub" style={{ fontSize: 14 }}>
              {d.birthdays.today.map((b) => b.name).join(", ")}. Ucapan otomatis dari
              KEI Team terkirim ke halaman Pesan mereka.
            </span>
          </span>
          <button type="button" className="btn primary" onClick={() => setTab("birthday")}>
            Lihat Daftar Ulang Tahun
          </button>
        </section>
      )}
      <div className="admin-tabs" role="tablist" aria-label="Menu dashboard admin">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? "active" : ""}
            onClick={() => setTab(t.id)}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>
      {data.isPending ? (
        <p className="sub" style={{ marginTop: 20 }}>Memuat dashboard admin…</p>
      ) : data.isError || !d ? (
        <div className="card empty" style={{ marginTop: 20 }}>
          <b>Dashboard tidak bisa dimuat</b>
          {data.isError ? errText(data.error) : "Coba muat ulang halaman."}
        </div>
      ) : (
        <>
          {tab === "sales" && <SalesTab orders={d.orders} />}
          {tab === "members" && (
            <MembersTab members={d.members} token={token} showToast={showToast} />
          )}
          {tab === "birthday" && (
            <BirthdayTab birthdays={d.birthdays} token={token} showToast={showToast} />
          )}
          {tab === "completion" && <CompletionTab completion={d.completion} />}
          {tab === "feedback" && (
            <FeedbackTab feedback={d.feedback} token={token} showToast={showToast} />
          )}
          {tab === "reports" && (
            <ReportsTab reports={d.reports} token={token} showToast={showToast} />
          )}
          {tab === "calendar" && (
            <CalendarTab
              calendar={d.calendar}
              liveSessions={d.liveSessions}
              token={token}
              showToast={showToast}
            />
          )}
          {tab === "mentor" && (
            <MentorTab mentors={d.mentors} requests={d.mentorRequests} token={token} showToast={showToast} />
          )}
          {tab === "coins" && <CoinsTab token={token} showToast={showToast} />}
          {tab === "showcase" && <ShowcaseTab token={token} showToast={showToast} />}
          {tab === "merch" && <MerchandiseTab token={token} showToast={showToast} />}
          {tab === "referral" && (
            <ReferralTab codes={d.referralCodes} members={d.members} token={token} showToast={showToast} />
          )}
        </>
      )}
    </main>
  );
}

// ---------- 1. Rekap Penjualan ----------

function SalesTab({ orders }: { orders: Order[] }) {
  const [period, setPeriod] = useState<Period>("daily");
  const { buckets, inRange } = useMemo(() => buildBuckets(orders, period), [orders, period]);
  const totalRevenue = buckets.reduce((s, b) => s + b.revenue, 0);
  const totalOrders = buckets.reduce((s, b) => s + b.orders, 0);
  const totalPaid = buckets.reduce((s, b) => s + b.paid, 0);
  const totalPending = buckets.reduce((s, b) => s + b.pending, 0);
  const totalDiscount = buckets.reduce((s, b) => s + b.discount, 0);
  const rangeLabel =
    period === "daily" ? "14 hari terakhir" : period === "weekly" ? "8 minggu terakhir" : "6 bulan terakhir";
  const periodLabel = period === "daily" ? "Harian" : period === "weekly" ? "Mingguan" : "Bulanan";

  const perCourse = useMemo(() => {
    const map = new Map<string, { title: string; orders: number; paid: number; revenue: number }>();
    for (const o of inRange) {
      const row = map.get(o.courseTitle) ?? { title: o.courseTitle, orders: 0, paid: 0, revenue: 0 };
      row.orders += 1;
      if (o.status === "lunas") {
        row.paid += 1;
        row.revenue += o.amount;
      }
      map.set(o.courseTitle, row);
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }, [inRange]);

  return (
    <section>
      <div className="tabs" style={{ maxWidth: 520 }} role="tablist" aria-label="Periode penjualan">
        {(["daily", "weekly", "monthly"] as Period[]).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={period === p}
            className={period === p ? "active" : ""}
            onClick={() => setPeriod(p)}
          >
            {p === "daily" ? "Harian" : p === "weekly" ? "Mingguan" : "Bulanan"}
          </button>
        ))}
      </div>
      <p className="sub" style={{ fontSize: 13.5 }}>
        Periode {periodLabel.toLowerCase()} • {rangeLabel} • waktu WIB. Pendapatan dihitung
        dari order yang sudah lunas.
      </p>
      <div className="grid4">
        <div className="card"><div className="stat-num">{rupiah(totalRevenue)}</div><small className="sub">Total pendapatan (lunas)</small></div>
        <div className="card"><div className="stat-num">{totalOrders.toLocaleString("id-ID")}</div><small className="sub">Jumlah order</small></div>
        <div className="card"><div className="stat-num">{totalPaid.toLocaleString("id-ID")}</div><small className="sub">Order lunas</small></div>
        <div className="card"><div className="stat-num">{totalPending.toLocaleString("id-ID")}</div><small className="sub">Menunggu pembayaran</small></div>
      </div>
      <p className="sub" style={{ fontSize: 13.5, marginTop: 10 }}>
        Total diskon voucher pada order lunas periode ini: <b>{rupiah(totalDiscount)}</b>
      </p>

      <h2 className="admin-h2">Rincian {periodLabel}</h2>
      <div className="table-wrap">
        <table className="plain">
          <thead>
            <tr><th>Periode</th><th>Order</th><th>Lunas</th><th>Menunggu</th><th>Pendapatan</th></tr>
          </thead>
          <tbody>
            {[...buckets].reverse().map((b) => (
              <tr key={b.key}>
                <td>{b.label}</td>
                <td>{b.orders}</td>
                <td>{b.paid}</td>
                <td>{b.pending}</td>
                <td><b>{rupiah(b.revenue)}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="admin-h2">Rincian per Course &amp; Merchandise</h2>
      {perCourse.length === 0 ? (
        <div className="card empty"><b>Belum ada penjualan</b>Belum ada order pada periode ini.</div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead><tr><th>Course / Merchandise</th><th>Order</th><th>Lunas</th><th>Pendapatan</th></tr></thead>
            <tbody>
              {perCourse.map((c) => (
                <tr key={c.title}>
                  <td>{c.title}</td><td>{c.orders}</td><td>{c.paid}</td><td><b>{rupiah(c.revenue)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="admin-h2">Order Terakhir</h2>
      {orders.length === 0 ? (
        <div className="card empty"><b>Belum ada order</b>Order checkout peserta akan muncul di sini.</div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr><th>Tanggal</th><th>Pembeli</th><th>Course / Merchandise</th><th>Nominal</th><th>Status</th></tr>
            </thead>
            <tbody>
              {orders.slice(0, 30).map((o) => (
                <tr key={`${o.itemKind}-${o.id}`}>
                  <td>{fmtDateTime(o.paidAt ?? o.createdAt)}</td>
                  <td>{o.buyerName}<br /><small className="sub">{o.buyerEmail}</small></td>
                  <td>
                    {o.courseTitle}
                    <br />
                    <small className="sub">
                      {o.itemKind === "merchandise" ? "Merchandise" : "Course"} • {o.paymentLabel}
                    </small>
                    {o.voucherCode ? <><br /><small className="sub">Voucher {o.voucherCode}</small></> : null}
                  </td>
                  <td>
                    <b>{rupiah(o.amount)}</b>
                    {o.discount > 0 ? <><br /><small className="sub">Diskon {rupiah(o.discount)}</small></> : null}
                    {o.cashbackCoins > 0 ? (
                      <><br /><small style={{ color: "var(--accent-dark)", fontWeight: 700 }}>
                        Cashback {o.status === "lunas" ? "+" : ""}{o.cashbackCoins.toLocaleString("id-ID")} koin
                        {o.status === "lunas" ? "" : " (setelah lunas)"}
                      </small></>
                    ) : null}
                  </td>
                  <td><span className={`pill${o.status === "lunas" ? "" : " amber"}`}>{o.status === "lunas" ? "LUNAS" : "MENUNGGU PEMBAYARAN"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------- 2. Rekap Anggota ----------

function MembersTab({
  members, token, showToast,
}: {
  members: Dashboard["members"];
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const setVerified = useMutation({
    mutationFn: (v: { userId: number; verified: boolean }) =>
      api.setUserVerified({ token, ...v }),
    onSuccess: (_res, v) => {
      void queryClient.invalidateQueries();
      showToast(
        v.verified
          ? "Centang verifikasi biru diberikan."
          : "Centang verifikasi biru dicabut.",
      );
    },
    onError: (e) => showToast(errText(e)),
  });
  const [role, setRole] = useState("semua");
  const filtered = members.filter((m) => {
    if (role !== "semua" && m.role !== role) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [m.name, m.email, m.city, m.headline, m.birthDate ?? "", m.referralCode, m.referredCode]
      .join(" ").toLowerCase().includes(q);
  });
  const counts = {
    total: members.length,
    member: members.filter((m) => m.role === "member").length,
    mentor: members.filter((m) => m.role === "mentor").length,
    admin: members.filter((m) => m.role === "admin").length,
  };
  return (
    <section>
      <div className="grid4">
        <div className="card"><div className="stat-num">{counts.total}</div><small className="sub">Total anggota terdaftar</small></div>
        <div className="card"><div className="stat-num">{counts.member}</div><small className="sub">Member</small></div>
        <div className="card"><div className="stat-num">{counts.mentor}</div><small className="sub">Mentor</small></div>
        <div className="card"><div className="stat-num">{counts.admin}</div><small className="sub">Admin</small></div>
      </div>
      <div className="admin-filter">
        <div className="searchbox" style={{ display: "flex", maxWidth: 420 }}>
          <Search size={17} aria-hidden />
          <input
            aria-label="Cari anggota"
            placeholder="Cari nama, email, kota, kode referral…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label className="flabel" htmlFor="member-role-filter">Filter role</label>
        <select
          id="member-role-filter"
          className="field"
          style={{ width: "auto", margin: 0 }}
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="semua">Semua role</option>
          <option value="member">Member</option>
          <option value="mentor">Mentor</option>
          <option value="admin">Admin</option>
        </select>
      </div>
      <p className="sub" style={{ fontSize: 13.5 }}>
        Menampilkan {filtered.length} dari {members.length} anggota.
      </p>
      {filtered.length === 0 ? (
        <div className="card empty"><b>Tidak ada anggota yang cocok</b>Coba ubah kata pencarian atau filter role.</div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr>
                <th>Nama</th><th>Email</th><th>Role</th><th>Tanggal Daftar</th>
                <th>Tanggal Lahir</th>
                <th>Kota / Headline</th><th>Kode Referral</th><th>Bergabung via</th>
                <th>Points</th><th>Course Diikuti</th><th>Belanja Lunas</th><th>Verifikasi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((m) => (
                <tr key={m.id}>
                  <td>
                    <b>{m.name}</b>
                    {m.verified && (
                      <>
                        {" "}
                        <BadgeCheck
                          size={16}
                          color="#ffffff"
                          fill="#1d9bf0"
                          strokeWidth={2.2}
                          style={{ verticalAlign: -3 }}
                          aria-label="Akun terverifikasi"
                          role="img"
                        />
                      </>
                    )}
                  </td>
                  <td>{m.email}</td>
                  <td><span className="pill">{roleLabel(m.role).toUpperCase()}</span></td>
                  <td>{fmtDate(m.createdAt)}</td>
                  <td>
                    {m.birthDate ? (
                      fmtBirthDate(m.birthDate)
                    ) : (
                      <span className="pill gray">Belum diisi</span>
                    )}
                  </td>
                  <td>{[m.city, m.headline].filter(Boolean).join(" • ") || "—"}</td>
                  <td><code>{m.referralCode}</code></td>
                  <td>{m.referredCode ? <><code>{m.referredCode}</code>{m.referredByName ? <><br /><small className="sub">dari {m.referredByName}</small></> : null}</> : "—"}</td>
                  <td>{m.points.toLocaleString("id-ID")}</td>
                  <td>{m.enrolledCount}</td>
                  <td>{m.paidOrderCount} order<br /><b>{rupiah(m.totalSpent)}</b></td>
                  <td>
                    <button
                      type="button"
                      className={`btn small ${m.verified ? "outline" : "soft"}`}
                      disabled={setVerified.isPending}
                      onClick={() =>
                        setVerified.mutate({ userId: m.id, verified: !m.verified })
                      }
                      aria-label={
                        m.verified
                          ? `Cabut centang verifikasi ${m.name}`
                          : `Berikan centang verifikasi biru kepada ${m.name}`
                      }
                    >
                      <BadgeCheck size={15} />
                      {m.verified ? "Cabut Verifikasi" : "Verifikasi"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------- Ulang Tahun Member ----------

type Birthdays = Dashboard["birthdays"];
type BirthdayEntry = Birthdays["today"][number];

function BirthdayTable({
  title, entries, emptyText,
}: {
  title: string;
  entries: BirthdayEntry[];
  emptyText: string;
}) {
  return (
    <>
      <h2 className="admin-h2">{title}</h2>
      {entries.length === 0 ? (
        <div className="card empty" style={{ padding: "22px 18px" }}>
          <b>{emptyText}</b>
          Hanya member yang sudah mengisi tanggal lahir di profilnya yang masuk daftar ini.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr>
                <th>Nama</th><th>Tanggal Lahir</th><th>Tanggal Ulang Tahun</th>
                <th>Umur yang Diraih</th><th>Status Ucapan</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((b) => (
                <tr key={`${b.id}-${b.occurrenceDate}`} className={b.isToday ? "birthday-today-row" : undefined}>
                  <td>
                    <b>{b.name}</b>
                    {b.verified && (
                      <>
                        {" "}
                        <BadgeCheck
                          size={16}
                          color="#ffffff"
                          fill="#1d9bf0"
                          strokeWidth={2.2}
                          style={{ verticalAlign: -3 }}
                          aria-label="Akun terverifikasi"
                          role="img"
                        />
                      </>
                    )}
                    {b.isToday && (
                      <>
                        {" "}
                        <span className="pill amber">HARI INI</span>
                      </>
                    )}
                    <br />
                    <small className="sub">{b.email} • {roleLabel(b.role)}</small>
                  </td>
                  <td>{fmtBirthDate(b.birthDate)}</td>
                  <td>{fmtBirthDate(b.occurrenceDate)}</td>
                  <td><b>{b.turningAge} tahun</b></td>
                  <td>
                    {b.greetingSent ? (
                      <span className="pill">Terkirim</span>
                    ) : b.isToday ? (
                      <span className="pill amber">Belum terkirim</span>
                    ) : (
                      <span className="pill gray">Terjadwal</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function BirthdayTab({
  birthdays, token, showToast,
}: {
  birthdays: Birthdays;
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [template, setTemplate] = useState(birthdays.template);
  const [templateError, setTemplateError] = useState("");

  const sendNow = useMutation({
    mutationFn: () => api.sendBirthdayGreetings({}),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(
        res.sent > 0
          ? `Ucapan ulang tahun terkirim ke ${res.sent} member.`
          : res.totalToday > 0
            ? "Ucapan ulang tahun hari ini sudah terkirim semua."
            : "Tidak ada member yang berulang tahun hari ini.",
      );
    },
    onError: (e) => showToast(errText(e)),
  });

  const saveTemplate = useMutation({
    mutationFn: () => api.saveBirthdayTemplate({ token, template }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast("Template ucapan ulang tahun tersimpan. Ucapan berikutnya memakai template ini.");
    },
    onError: (e) => setTemplateError(errText(e)),
  });

  return (
    <section>
      <div className="grid4">
        <div className="card birthday-today-card">
          <div className="stat-num">{birthdays.today.length}</div>
          <small className="sub">Berulang tahun hari ini</small>
        </div>
        <div className="card">
          <div className="stat-num">{birthdays.week.length}</div>
          <small className="sub">Berulang tahun minggu ini (Senin–Minggu)</small>
        </div>
        <div className="card">
          <div className="stat-num">{birthdays.month.length}</div>
          <small className="sub">Berulang tahun bulan ini</small>
        </div>
        <div className="card">
          <div className="stat-num">{birthdays.withBirthDateCount}</div>
          <small className="sub">
            Member sudah mengisi tanggal lahir
            {birthdays.withoutBirthDateCount > 0
              ? ` • ${birthdays.withoutBirthDateCount} belum mengisi`
              : ""}
          </small>
        </div>
      </div>

      <p className="sub" style={{ fontSize: 13.5, marginTop: 16 }}>
        Setiap pagi sistem memeriksa member yang berulang tahun hari itu dan mengirim
        ucapan otomatis dari KEI Team ke halaman Pesan mereka, sekali per member per
        tahun. Member yang lahir 29 Februari dirayakan 28 Februari pada tahun bukan kabisat.
      </p>
      <button
        type="button"
        className="btn primary"
        disabled={sendNow.isPending || birthdays.today.length === 0}
        onClick={() => sendNow.mutate()}
        aria-label="Kirim ucapan ulang tahun hari ini sekarang"
      >
        <Cake size={16} />
        {sendNow.isPending ? "Mengirim…" : "Kirim Ucapan Hari Ini Sekarang"}
      </button>
      {birthdays.today.length === 0 && (
        <small className="sub" style={{ display: "block", marginTop: 8 }}>
          Tombol aktif bila ada member yang berulang tahun hari ini.
        </small>
      )}

      <BirthdayTable
        title="Berulang Tahun Hari Ini"
        entries={birthdays.today}
        emptyText="Tidak ada member yang berulang tahun hari ini"
      />
      <BirthdayTable
        title="Berulang Tahun Minggu Ini"
        entries={birthdays.week}
        emptyText="Tidak ada member yang berulang tahun minggu ini"
      />
      <BirthdayTable
        title="Berulang Tahun Bulan Ini"
        entries={birthdays.month}
        emptyText="Tidak ada member yang berulang tahun bulan ini"
      />

      <h2 className="admin-h2">Daftar Pengiriman Ucapan</h2>
      <p className="sub" style={{ fontSize: 13.5 }}>
        Riwayat ucapan selamat ulang tahun otomatis yang sudah terkirim dari KEI Team.
      </p>
      {birthdays.greetings.length === 0 ? (
        <div className="card empty" style={{ padding: "22px 18px" }}>
          <b>Belum ada ucapan yang terkirim</b>
          Ucapan pertama akan tercatat di sini pada hari ulang tahun member yang sudah
          mengisi tanggal lahir.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr>
                <th>Penerima</th><th>Tanggal Kirim</th><th>Status</th><th>Isi Ucapan</th>
              </tr>
            </thead>
            <tbody>
              {birthdays.greetings.map((g) => (
                <tr key={g.id}>
                  <td>
                    <b>{g.recipientName}</b>
                    <br />
                    <small className="sub">{g.recipientEmail}</small>
                  </td>
                  <td>{fmtDateTime(g.sentAt)}</td>
                  <td>
                    <span className="pill">
                      {g.status === "terkirim" ? "Terkirim" : g.status}
                    </span>
                  </td>
                  <td style={{ whiteSpace: "pre-wrap", minWidth: 240 }}>{g.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="admin-h2">Template Ucapan Ulang Tahun</h2>
      <section className="card" aria-label="Template ucapan ulang tahun" style={{ maxWidth: 720 }}>
        <p className="sub" style={{ fontSize: 13.5, marginTop: 0 }}>
          Teks ini dikirim otomatis dari KEI Team pada hari ulang tahun member. Gunakan{" "}
          <code>{"{nama}"}</code> untuk nama member dan <code>{"{umur}"}</code> untuk umur
          yang diraih. Template harus memuat <code>{"{nama}"}</code>.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!template.trim()) {
              setTemplateError("Template ucapan tidak boleh kosong.");
              return;
            }
            setTemplateError("");
            saveTemplate.mutate();
          }}
        >
          <label className="flabel" htmlFor="birthday-template">Template ucapan</label>
          <textarea
            id="birthday-template"
            className="field"
            rows={7}
            value={template}
            {...FIELDS.saveBirthdayTemplate.template}
            onChange={(e) => setTemplate(e.target.value)}
          />
          {templateError && <div className="form-error" role="alert">{templateError}</div>}
          <button type="submit" className="btn primary" disabled={saveTemplate.isPending}>
            {saveTemplate.isPending ? "Menyimpan…" : "Simpan Template"}
          </button>
        </form>
      </section>
    </section>
  );
}

// ---------- 3. Penyelesaian Course ----------

function CompletionTab({ completion }: { completion: Dashboard["completion"] }) {
  const totalEnrolled = completion.reduce((s, c) => s + c.enrolled, 0);
  const totalCompleted = completion.reduce((s, c) => s + c.completed, 0);
  const totalNot = totalEnrolled - totalCompleted;
  return (
    <section>
      <p className="sub" style={{ fontSize: 13.5 }}>
        Peserta dihitung selesai bila semua materi course-nya sudah ditandai selesai.
      </p>
      <div className="grid4">
        <div className="card"><div className="stat-num">{totalEnrolled}</div><small className="sub">Total peserta terdaftar course</small></div>
        <div className="card"><div className="stat-num">{pct(totalCompleted, totalEnrolled)}</div><small className="sub">Sudah menyelesaikan ({totalCompleted} peserta)</small></div>
        <div className="card"><div className="stat-num">{pct(totalNot, totalEnrolled)}</div><small className="sub">Belum menyelesaikan ({totalNot} peserta)</small></div>
        <div className="card">
          <small className="sub">Progres penyelesaian keseluruhan</small>
          <div className="progress" style={{ marginTop: 12 }} role="img"
            aria-label={`Penyelesaian keseluruhan ${pct(totalCompleted, totalEnrolled)}`}>
            <span style={{ width: totalEnrolled === 0 ? "0%" : `${(totalCompleted / totalEnrolled) * 100}%` }} />
          </div>
          <small className="sub">{totalCompleted} dari {totalEnrolled} peserta selesai</small>
        </div>
      </div>
      <h2 className="admin-h2">Per Course</h2>
      <div className="table-wrap">
        <table className="plain">
          <thead>
            <tr>
              <th>Course</th><th>Materi</th><th>Peserta</th>
              <th>Selesai</th><th>% Selesai</th><th>Belum Selesai</th><th>% Belum</th><th>Progres</th>
            </tr>
          </thead>
          <tbody>
            {completion.map((c) => (
              <tr key={c.courseId}>
                <td><b>{c.courseTitle}</b><br /><small className="sub">{c.level}</small></td>
                <td>{c.lessonCount}</td>
                <td>{c.enrolled}</td>
                <td>{c.completed}</td>
                <td><b>{pct(c.completed, c.enrolled)}</b></td>
                <td>{c.notCompleted}</td>
                <td><b>{pct(c.notCompleted, c.enrolled)}</b></td>
                <td style={{ minWidth: 120 }}>
                  <div className="progress" role="img"
                    aria-label={`${c.courseTitle} selesai ${pct(c.completed, c.enrolled)}`}>
                    <span style={{ width: c.enrolled === 0 ? "0%" : `${(c.completed / c.enrolled) * 100}%` }} />
                  </div>
                  {c.lessonCount === 0 && <small className="sub">Materi belum ada</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- 4. Feedback Peserta ----------

function FeedbackTab({
  feedback, token, showToast,
}: {
  feedback: Dashboard["feedback"];
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [status, setStatusFilter] = useState("semua");
  const [query, setQuery] = useState("");
  const setStatus = useMutation({
    mutationFn: (v: { feedbackId: number; status: "Baru" | "Ditinjau" | "Dibalas" | "Selesai" }) =>
      api.setFeedbackStatus({ token, ...v }),
    onSuccess: () => void queryClient.invalidateQueries(),
    onError: (e) => showToast(errText(e)),
  });
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [replyError, setReplyError] = useState<Record<number, string>>({});
  const reply = useMutation({
    mutationFn: (v: { feedbackId: number; body: string }) =>
      api.replyFeedback({ token, ...v }),
    onSuccess: (res, v) => {
      setReplyDrafts((d) => ({ ...d, [v.feedbackId]: "" }));
      setReplyError((d) => ({ ...d, [v.feedbackId]: "" }));
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e, v) =>
      setReplyError((d) => ({ ...d, [v.feedbackId]: errText(e) })),
  });
  const filtered = feedback.filter((f) => {
    if (status !== "semua" && f.status !== status) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [f.authorName, f.authorEmail, f.courseTitle ?? "", f.category, f.body]
      .join(" ").toLowerCase().includes(q);
  });
  return (
    <section>
      <div className="grid4">
        <div className="card"><div className="stat-num">{feedback.length}</div><small className="sub">Total feedback masuk</small></div>
        <div className="card"><div className="stat-num">{feedback.filter((f) => f.status === "Baru").length}</div><small className="sub">Baru</small></div>
        <div className="card"><div className="stat-num">{feedback.filter((f) => f.status === "Ditinjau").length}</div><small className="sub">Ditinjau</small></div>
        <div className="card"><div className="stat-num">{feedback.filter((f) => f.status === "Dibalas").length}</div><small className="sub">Dibalas</small></div>
        <div className="card"><div className="stat-num">{feedback.filter((f) => f.status === "Selesai").length}</div><small className="sub">Selesai</small></div>
      </div>
      <div className="admin-filter">
        <div className="searchbox" style={{ display: "flex", maxWidth: 420 }}>
          <Search size={17} aria-hidden />
          <input
            aria-label="Cari feedback"
            placeholder="Cari nama peserta, course, isi feedback…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <label className="flabel" htmlFor="feedback-status-filter">Filter status</label>
        <select
          id="feedback-status-filter"
          className="field"
          style={{ width: "auto", margin: 0 }}
          value={status}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="semua">Semua status</option>
          <option value="Baru">Baru</option>
          <option value="Ditinjau">Ditinjau</option>
          <option value="Dibalas">Dibalas</option>
          <option value="Selesai">Selesai</option>
        </select>
      </div>
      {filtered.length === 0 ? (
        <div className="card empty">
          <b>Belum ada feedback peserta</b>
          Saran dan masukan peserta course akan muncul di sini.
        </div>
      ) : (
        filtered.map((f) => (
          <article key={f.id} className="card" style={{ marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <b>{f.authorName}</b>
              <span className="pill">{f.courseTitle ?? "Umum (tanpa course)"}</span>
              <span className="pill gray">{f.category}</span>
              <span className={`pill${f.status === "Selesai" || f.status === "Dibalas" ? "" : " amber"}`}>{f.status.toUpperCase()}</span>
              <small className="sub">{f.authorEmail} • {fmtDateTime(f.createdAt)}</small>
            </div>
            <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55, marginBottom: 0 }}>{f.body}</p>
            <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              {(["Baru", "Ditinjau", "Dibalas", "Selesai"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`btn small ${f.status === s ? "primary" : "outline"}`}
                  disabled={setStatus.isPending}
                  onClick={() => setStatus.mutate({ feedbackId: f.id, status: s })}
                  aria-label={`Tandai feedback ${f.id} sebagai ${s}`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div style={{ marginTop: 14, borderTop: "1px solid #edf2ee", paddingTop: 12 }}>
              <label className="flabel" htmlFor={`feedback-reply-${f.id}`}>
                Balas feedback {f.authorName} (masuk ke chat pengirim)
              </label>
              <textarea
                id={`feedback-reply-${f.id}`}
                className="field"
                style={{ height: 76, marginBottom: 8 }}
                value={replyDrafts[f.id] ?? ""}
                {...FIELDS.replyFeedback.body}
                onChange={(e) =>
                  setReplyDrafts((d) => ({ ...d, [f.id]: e.target.value }))
                }
                placeholder={`Tulis balasan untuk ${f.authorName}…`}
              />
              {replyError[f.id] && (
                <div className="form-error" role="alert">{replyError[f.id]}</div>
              )}
              <button
                type="button"
                className="btn primary small"
                disabled={reply.isPending}
                onClick={() => {
                  const body = (replyDrafts[f.id] ?? "").trim();
                  if (!body) {
                    setReplyError((d) => ({
                      ...d,
                      [f.id]: "Tulis balasan terlebih dahulu.",
                    }));
                    return;
                  }
                  reply.mutate({ feedbackId: f.id, body });
                }}
                aria-label={`Kirim balasan feedback ke chat ${f.authorName}`}
              >
                <Send size={15} /> {reply.isPending ? "Mengirim…" : "Kirim Balasan ke Chat"}
              </button>
              <small className="sub" style={{ display: "block", marginTop: 8 }}>
                Balasan tampil di halaman Pesan pengirim dalam percakapan dengan admin,
                lengkap dengan konteks feedback ini. Status feedback menjadi Dibalas.
              </small>
            </div>
          </article>
        ))
      )}
    </section>
  );
}

// ---------- Laporan Konten Komunitas ----------

function ReportsTab({
  reports, token, showToast,
}: {
  reports: Dashboard["reports"];
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const invalidate = () => void queryClient.invalidateQueries();
  const setStatus = useMutation({
    mutationFn: (v: { reportId: number; status: "Baru" | "Ditinjau" | "Selesai" }) =>
      api.setReportStatus({ token, ...v }),
    onSuccess: () => { invalidate(); showToast("Status laporan diperbarui."); },
    onError: (e) => showToast(errText(e)),
  });
  const removeContent = useMutation({
    mutationFn: async (r: Dashboard["reports"][number]) =>
      r.targetType === "post"
        ? await api.deletePost({ token, postId: r.targetId })
        : await api.deleteComment({ token, commentId: r.targetId }),
    onSuccess: () => { invalidate(); showToast("Konten yang dilaporkan dihapus."); },
    onError: (e) => showToast(errText(e)),
  });

  return (
    <section aria-label="Laporan konten komunitas">
      <div className="grid4" style={{ marginTop: 16 }}>
        <div className="card"><div className="stat-num">{reports.length}</div><small className="sub">Total laporan masuk</small></div>
        <div className="card"><div className="stat-num">{reports.filter((r) => r.status === "Baru").length}</div><small className="sub">Baru</small></div>
        <div className="card"><div className="stat-num">{reports.filter((r) => r.status === "Ditinjau").length}</div><small className="sub">Ditinjau</small></div>
        <div className="card"><div className="stat-num">{reports.filter((r) => r.status === "Selesai").length}</div><small className="sub">Selesai</small></div>
      </div>
      {reports.length === 0 ? (
        <div className="card empty" style={{ marginTop: 12 }}>
          <b>Belum ada laporan konten</b>
          Laporan postingan atau komentar dari menu titik tiga di Community akan muncul di sini untuk ditinjau.
        </div>
      ) : (
        reports.map((r) => (
          <article key={r.id} className="card" style={{ marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span className="pill">{r.targetType === "post" ? "Postingan" : "Komentar"}</span>
              <span className={`pill${r.status === "Selesai" ? "" : " amber"}`}>{r.status.toUpperCase()}</span>
              {!r.targetExists && <span className="pill gray">Konten sudah dihapus</span>}
              <small className="sub">{fmtDateTime(r.createdAt)}</small>
            </div>
            <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55, marginBottom: 0 }}>{r.contentSnapshot}</p>
            <p className="sub" style={{ fontSize: 13.5, margin: "10px 0 0" }}>
              Penulis: <b style={{ color: "var(--text)" }}>{r.authorName}</b>
              {r.authorEmail ? ` (${r.authorEmail})` : ""} • Dilaporkan oleh:{" "}
              <b style={{ color: "var(--text)" }}>{r.reporterName}</b>
              {r.reporterEmail ? ` (${r.reporterEmail})` : ""}
            </p>
            {r.reason && (
              <p className="sub" style={{ fontSize: 13.5, margin: "6px 0 0" }}>
                Alasan pelapor: {r.reason}
              </p>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
              {(["Baru", "Ditinjau", "Selesai"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`btn small ${r.status === s ? "primary" : "outline"}`}
                  disabled={setStatus.isPending}
                  onClick={() => setStatus.mutate({ reportId: r.id, status: s })}
                  aria-label={`Tandai laporan ${r.id} sebagai ${s}`}
                >
                  {s}
                </button>
              ))}
              {r.targetExists && (
                <button
                  type="button"
                  className="btn small danger-soft"
                  disabled={removeContent.isPending}
                  onClick={() => removeContent.mutate(r)}
                  aria-label={`Hapus ${r.targetType === "post" ? "postingan" : "komentar"} yang dilaporkan ${r.authorName}`}
                >
                  <Trash2 size={15} /> Hapus Konten Ini
                </button>
              )}
            </div>
          </article>
        ))
      )}
    </section>
  );
}

// ---------- 5. Kalender Plan ----------

function CalendarTab({
  calendar, liveSessions, token, showToast,
}: {
  calendar: Dashboard["calendar"];
  liveSessions: Dashboard["liveSessions"];
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const today = todayJakartaKey();
  const [cursor, setCursor] = useState(() => today.slice(0, 7)); // YYYY-MM
  const [selected, setSelected] = useState(today);
  const [title, setTitle] = useState("");
  const [eventDate, setEventDate] = useState(today);
  const [startTime, setStartTime] = useState("");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const invalidate = () => void queryClient.invalidateQueries();
  const createEvent = useMutation({
    mutationFn: () => api.adminCreateEvent({ token, title, eventDate, startTime, description }),
    onSuccess: () => {
      setTitle(""); setDescription(""); setStartTime(""); setFormError("");
      invalidate();
      showToast("Agenda resmi ditambahkan ke kalender plan.");
    },
    onError: (e) => setFormError(errText(e)),
  });
  const decide = useMutation({
    mutationFn: (v: { eventId: number; decision: "disetujui" | "ditolak" }) =>
      api.decideProposal({ token, ...v }),
    onSuccess: (_res, v) => {
      invalidate();
      showToast(v.decision === "disetujui"
        ? "Pengajuan disetujui dan menjadi agenda resmi."
        : "Pengajuan ditolak.");
    },
    onError: (e) => showToast(errText(e)),
  });
  const remove = useMutation({
    mutationFn: (eventId: number) => api.deleteCalendarEvent({ token, eventId }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      invalidate();
      showToast("Kegiatan dihapus dari kalender.");
    },
    onError: (e) => showToast(errText(e)),
  });

  const [cy = 1970, cm = 1] = cursor.split("-").map(Number);
  const firstKey = `${cursor}-01`;
  const firstDow = (new Date(`${firstKey}T12:00:00Z`).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(cy, cm, 0)).getUTCDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      `${cursor}-${String(i + 1).padStart(2, "0")}`),
  ];
  const moveMonth = (delta: number) => {
    const d = new Date(Date.UTC(cy, cm - 1 + delta, 1));
    setCursor(d.toISOString().slice(0, 7));
  };
  const visible = calendar.filter((e) => e.status !== "ditolak");
  const byDate = new Map<string, typeof visible>();
  for (const e of visible) {
    const arr = byDate.get(e.eventDate) ?? [];
    arr.push(e);
    byDate.set(e.eventDate, arr);
  }
  const selectedEvents = calendar.filter((e) => e.eventDate === selected);
  const pending = calendar.filter((e) => e.status === "pengajuan");

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setFormError("Isi nama agenda."); return; }
    if (!eventDate) { setFormError("Pilih tanggal agenda."); return; }
    setFormError("");
    createEvent.mutate();
  };

  return (
    <section>
      <div className="grid4">
        <div className="card"><div className="stat-num">{calendar.filter((e) => e.status === "disetujui").length}</div><small className="sub">Agenda resmi</small></div>
        <div className="card"><div className="stat-num">{pending.length}</div><small className="sub">Pengajuan menunggu keputusan</small></div>
        <div className="card"><div className="stat-num">{calendar.filter((e) => e.status === "ditolak").length}</div><small className="sub">Pengajuan ditolak</small></div>
        <div className="card"><div className="stat-num">{liveSessions.length}</div><small className="sub">Jadwal live class</small></div>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ margin: 0, fontSize: 21, flex: 1 }}>
            {MONTHS_ID[cm - 1]} {cy}
          </h2>
          <button type="button" className="btn outline small" onClick={() => moveMonth(-1)}
            aria-label="Bulan sebelumnya"><ChevronLeft size={16} /> Sebelumnya</button>
          <button type="button" className="btn outline small"
            onClick={() => { setCursor(today.slice(0, 7)); setSelected(today); }}>
            Hari Ini
          </button>
          <button type="button" className="btn outline small" onClick={() => moveMonth(1)}
            aria-label="Bulan berikutnya">Berikutnya <ChevronRight size={16} /></button>
        </div>
        <p className="sub" style={{ fontSize: 13 }}>
          <span className="pill">AGENDA RESMI</span>{" "}
          <span className="pill amber">PENGAJUAN</span>{" "}
          Ketuk tanggal untuk melihat kegiatannya.
        </p>
        <div className="calendar-grid" role="grid" aria-label={`Kalender ${MONTHS_ID[cm - 1]} ${cy}`}>
          {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
            <div key={d} className="calendar-dow">{d}</div>
          ))}
          {cells.map((key, i) =>
            key === null ? (
              <div key={`empty-${i}`} className="calendar-cell empty-cell" />
            ) : (
              <button
                key={key}
                type="button"
                className={`calendar-cell${key === today ? " today" : ""}${key === selected ? " selected" : ""}`}
                onClick={() => setSelected(key)}
                aria-label={`${labelDayKey(key)}${(byDate.get(key) ?? []).length ? `, ${(byDate.get(key) ?? []).length} kegiatan` : ""}`}
                aria-pressed={key === selected}
              >
                <span className="calendar-day">{Number(key.slice(8, 10))}</span>
                {(byDate.get(key) ?? []).slice(0, 3).map((e) => (
                  <span key={e.id} className={`calendar-chip${e.status === "pengajuan" ? " pending" : ""}`}>
                    {e.status === "pengajuan" ? "Pengajuan: " : ""}{e.title}
                  </span>
                ))}
                {(byDate.get(key) ?? []).length > 3 && (
                  <span className="calendar-chip more">+{(byDate.get(key) ?? []).length - 3} lainnya</span>
                )}
              </button>
            ),
          )}
        </div>
        <h3 style={{ marginBottom: 4 }}>{labelDayKey(selected)}</h3>
        {selectedEvents.length === 0 ? (
          <p className="sub" style={{ fontSize: 14 }}>Tidak ada kegiatan pada tanggal ini.</p>
        ) : (
          selectedEvents.map((e) => (
            <div key={e.id} className="lesson-row">
              <div style={{ flex: 1 }}>
                <b>{e.title}</b>{" "}
                <span className={`pill${e.status === "disetujui" ? "" : e.status === "pengajuan" ? " amber" : " gray"}`}>
                  {e.status === "disetujui" ? "AGENDA RESMI" : e.status.toUpperCase()}
                </span>
                <div className="sub" style={{ fontSize: 13.5 }}>
                  {e.startTime ? `${e.startTime} WIB • ` : ""}Pengaju: {e.proposerName || "—"}
                  {e.proposerContact ? ` • ${e.proposerContact}` : ""}
                </div>
                {e.description && <div style={{ fontSize: 14, whiteSpace: "pre-wrap" }}>{e.description}</div>}
              </div>
            </div>
          ))
        )}
      </div>

      <h2 className="admin-h2">Pengajuan Kegiatan Pelatihan</h2>
      {pending.length === 0 ? (
        <div className="card empty">
          <b>Tidak ada pengajuan menunggu</b>
          Pengajuan dari form “Ajukan Kegiatan Pelatihan” di halaman Live Class akan muncul di sini.
        </div>
      ) : (
        pending.map((e) => (
          <article key={e.id} className="card" style={{ marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <b>{e.title}</b>
              <span className="pill amber">PENGAJUAN</span>
              <small className="sub">
                {labelDayKey(e.eventDate)}{e.startTime ? ` • ${e.startTime} WIB` : ""} • diajukan {fmtDate(e.createdAt)}
              </small>
            </div>
            <p className="sub" style={{ fontSize: 14, margin: "8px 0 0" }}>
              Pengaju: <b>{e.proposerName}</b>{e.proposerContact ? ` • ${e.proposerContact}` : ""}
            </p>
            {e.description && <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{e.description}</p>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <button type="button" className="btn primary small" disabled={decide.isPending}
                onClick={() => decide.mutate({ eventId: e.id, decision: "disetujui" })}
                aria-label={`Setujui pengajuan ${e.title}`}>
                <Check size={15} /> Setujui
              </button>
              <button type="button" className="btn danger-soft small" disabled={decide.isPending}
                onClick={() => decide.mutate({ eventId: e.id, decision: "ditolak" })}
                aria-label={`Tolak pengajuan ${e.title}`}>
                <X size={15} /> Tolak
              </button>
            </div>
          </article>
        ))
      )}

      <div className="grid" style={{ alignItems: "start" }}>
        <form className="card" onSubmit={onSubmit}>
          <h3 style={{ marginTop: 0 }}><Plus size={18} style={{ verticalAlign: -3 }} /> Tambah Agenda Resmi</h3>
          <label className="flabel" htmlFor="agenda-title">Nama agenda</label>
          <input id="agenda-title" className="field" value={title} {...FIELDS.adminCreateEvent.title}
            onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Workshop Excel untuk HRD" />
          <div className="form-2col">
            <div>
              <label className="flabel" htmlFor="agenda-date">Tanggal</label>
              <input id="agenda-date" type="date" className="field" value={eventDate}
                onChange={(e) => setEventDate(e.target.value)} />
            </div>
            <div>
              <label className="flabel" htmlFor="agenda-time">Jam mulai (WIB, opsional)</label>
              <input id="agenda-time" type="time" className="field" value={startTime}
                onChange={(e) => setStartTime(e.target.value)} />
            </div>
          </div>
          <label className="flabel" htmlFor="agenda-desc">Deskripsi</label>
          <textarea id="agenda-desc" className="field" style={{ height: 90 }} value={description}
            {...FIELDS.adminCreateEvent.description}
            onChange={(e) => setDescription(e.target.value)} placeholder="Keterangan agenda…" />
          {formError && <div className="form-error" role="alert">{formError}</div>}
          <button type="submit" className="btn primary" disabled={createEvent.isPending}>
            <Plus size={16} /> {createEvent.isPending ? "Menyimpan…" : "Tambah Agenda"}
          </button>
        </form>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Jadwal Live Class</h3>
          <p className="sub" style={{ fontSize: 13.5 }}>
            Sesi live yang sudah ada; jadwalnya berupa label, belum bertanggal kalender.
          </p>
          {liveSessions.length === 0 ? (
            <p className="sub">Belum ada jadwal live class.</p>
          ) : (
            liveSessions.map((s) => (
              <div key={s.id} className="lesson-row">
                <div style={{ flex: 1 }}>
                  <span className="pill">{s.kind} • {s.scheduleLabel}</span>
                  <div style={{ marginTop: 6 }}><b>{s.title}</b></div>
                  <div className="sub" style={{ fontSize: 13.5 }}>
                    {s.description} • {s.registeredCount} peserta terdaftar
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <h2 className="admin-h2">Semua Kegiatan di Kalender</h2>
      {calendar.length === 0 ? (
        <div className="card empty"><b>Kalender masih kosong</b>Tambah agenda resmi atau tunggu pengajuan kegiatan masuk.</div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr><th>Tanggal</th><th>Kegiatan</th><th>Pengaju</th><th>Status</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {calendar.map((e) => (
                <tr key={e.id}>
                  <td>{labelDayKey(e.eventDate)}{e.startTime ? <><br /><small className="sub">{e.startTime} WIB</small></> : null}</td>
                  <td><b>{e.title}</b>{e.description ? <><br /><small className="sub">{e.description}</small></> : null}</td>
                  <td>{e.proposerName || "—"}{e.proposerContact ? <><br /><small className="sub">{e.proposerContact}</small></> : null}</td>
                  <td>
                    <span className={`pill${e.status === "disetujui" ? "" : e.status === "pengajuan" ? " amber" : " gray"}`}>
                      {e.status === "disetujui" ? "AGENDA RESMI" : e.status.toUpperCase()}
                    </span>
                  </td>
                  <td>
                    {confirmDeleteId === e.id ? (
                      <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                        <button type="button" className="btn danger-soft small" disabled={remove.isPending}
                          onClick={() => remove.mutate(e.id)} aria-label={`Konfirmasi hapus ${e.title}`}>
                          Ya, hapus
                        </button>
                        <button type="button" className="btn outline small"
                          onClick={() => setConfirmDeleteId(null)}>Batal</button>
                      </span>
                    ) : (
                      <button type="button" className="btn outline small"
                        onClick={() => setConfirmDeleteId(e.id)} aria-label={`Hapus kegiatan ${e.title}`}>
                        <Trash2 size={14} /> Hapus
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------- 6. Kode Referral ----------

function ReferralTab({
  codes, members, token, showToast,
}: {
  codes: ReferralCode[];
  members: Dashboard["members"];
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ReferralCode | null>(null);
  const [kind, setKind] = useState<"personal" | "event">("event");
  const [code, setCode] = useState("");
  const [ownerUserId, setOwnerUserId] = useState<number | "">("");
  const [eventName, setEventName] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [kindFilter, setKindFilter] = useState("semua");

  const invalidate = () => void queryClient.invalidateQueries();
  const resetForm = () => {
    setEditing(null); setKind("event"); setCode(""); setOwnerUserId("");
    setEventName(""); setDescription(""); setActive(true); setFormError("");
  };
  const create = useMutation({
    mutationFn: () =>
      api.createReferralCode({
        token, kind, code: code.trim().toUpperCase(),
        ownerUserId: kind === "personal" && ownerUserId !== "" ? ownerUserId : null,
        eventName: kind === "event" ? eventName : "",
        description,
      }),
    onSuccess: (res) => { resetForm(); invalidate(); showToast(res.message); },
    onError: (e) => setFormError(errText(e)),
  });
  const update = useMutation({
    mutationFn: () =>
      api.updateReferralCode({
        token, id: editing?.id ?? 0, kind, code: code.trim().toUpperCase(),
        ownerUserId: kind === "personal" && ownerUserId !== "" ? ownerUserId : null,
        eventName: kind === "event" ? eventName : "",
        description, active,
      }),
    onSuccess: () => { resetForm(); invalidate(); showToast("Kode referral diperbarui."); },
    onError: (e) => setFormError(errText(e)),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteReferralCode({ token, id }),
    onSuccess: (res) => { setConfirmDeleteId(null); invalidate(); showToast(res.message); },
    onError: (e) => showToast(errText(e)),
  });

  const startEdit = (c: ReferralCode) => {
    setEditing(c);
    setKind(c.kind === "personal" ? "personal" : "event");
    setCode(c.code);
    setOwnerUserId(c.ownerUserId ?? "");
    setEventName(c.eventName);
    setDescription(c.description);
    setActive(c.active);
    setFormError("");
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim()) { setFormError("Isi kode referral custom."); return; }
    if (kind === "personal" && ownerUserId === "") {
      setFormError("Pilih anggota pemilik kode referral pribadi.");
      return;
    }
    if (kind === "event" && !eventName.trim()) {
      setFormError("Isi nama event untuk kode referral event.");
      return;
    }
    setFormError("");
    if (editing) update.mutate();
    else create.mutate();
  };

  const filtered = codes.filter((c) => kindFilter === "semua" || c.kind === kindFilter);
  const totalUsage = codes.reduce((s, c) => s + c.usageCount, 0);

  return (
    <section>
      <div className="grid4">
        <div className="card"><div className="stat-num">{codes.filter((c) => c.kind === "personal").length}</div><small className="sub">Kode referral pribadi</small></div>
        <div className="card"><div className="stat-num">{codes.filter((c) => c.kind === "event").length}</div><small className="sub">Kode referral event</small></div>
        <div className="card"><div className="stat-num">{totalUsage}</div><small className="sub">Total pemakaian kode</small></div>
        <div className="card"><div className="stat-num">{codes.filter((c) => c.active).length}</div><small className="sub">Kode aktif</small></div>
      </div>
      <p className="sub" style={{ fontSize: 13.5 }}>
        Kode dipakai saat pendaftaran akun baru. Membuat kode pribadi untuk anggota yang sudah
        punya kode akan mengganti kodenya. Menghapus kode pribadi memberi anggota itu kode
        otomatis baru.
      </p>

      <form className="card" style={{ marginTop: 16 }} onSubmit={onSubmit}>
        <h3 style={{ marginTop: 0 }}>
          {editing ? `Edit Kode Referral ${editing.code}` : "Buat Kode Referral Custom"}
        </h3>
        <div className="form-2col">
          <div>
            <label className="flabel" htmlFor="ref-kind">Jenis referral</label>
            <select id="ref-kind" className="field" value={kind}
              onChange={(e) => setKind(e.target.value as "personal" | "event")}>
              <option value="personal">Referral pribadi (per anggota)</option>
              <option value="event">Referral event (per acara)</option>
            </select>
          </div>
          <div>
            <label className="flabel" htmlFor="ref-code">Kode custom</label>
            <input id="ref-code" className="field" value={code} {...FIELDS.createReferralCode.code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Contoh: KEI-WEBINAR2026" />
          </div>
        </div>
        {kind === "personal" ? (
          <>
            <label className="flabel" htmlFor="ref-owner">Anggota pemilik kode</label>
            <select id="ref-owner" className="field" value={ownerUserId}
              onChange={(e) => setOwnerUserId(e.target.value === "" ? "" : Number(e.target.value))}>
              <option value="">Pilih anggota…</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.email}) — kode sekarang {m.referralCode}
                </option>
              ))}
            </select>
          </>
        ) : (
          <>
            <label className="flabel" htmlFor="ref-event">Nama event</label>
            <input id="ref-event" className="field" value={eventName} {...FIELDS.createReferralCode.eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="Contoh: Webinar Excel untuk Jobseeker" />
          </>
        )}
        <label className="flabel" htmlFor="ref-desc">Deskripsi (opsional)</label>
        <input id="ref-desc" className="field" value={description} {...FIELDS.createReferralCode.description}
          onChange={(e) => setDescription(e.target.value)} placeholder="Keterangan kode ini…" />
        {editing && (
          <label style={{ display: "flex", gap: 9, alignItems: "center", margin: "4px 0 12px", fontWeight: 700, fontSize: 14 }}>
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)}
              style={{ width: 19, height: 19, accentColor: "var(--accent)" }} />
            Kode aktif (bisa dipakai saat pendaftaran)
          </label>
        )}
        {formError && <div className="form-error" role="alert">{formError}</div>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="submit" className="btn primary" disabled={create.isPending || update.isPending}>
            {editing ? <><Pencil size={15} /> Simpan Perubahan</> : <><Plus size={15} /> Buat Kode Referral</>}
          </button>
          {editing && (
            <button type="button" className="btn outline" onClick={resetForm}>Batal Edit</button>
          )}
        </div>
      </form>

      <div className="admin-filter">
        <label className="flabel" htmlFor="ref-kind-filter">Filter jenis</label>
        <select id="ref-kind-filter" className="field" style={{ width: "auto", margin: 0 }}
          value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
          <option value="semua">Semua jenis</option>
          <option value="personal">Referral pribadi</option>
          <option value="event">Referral event</option>
        </select>
        <span className="sub" style={{ fontSize: 13.5 }}>
          Menampilkan {filtered.length} dari {codes.length} kode.
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty"><b>Belum ada kode referral</b>Buat kode pribadi atau event dengan form di atas.</div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr>
                <th>Kode</th><th>Jenis</th><th>Pemilik / Event</th><th>Deskripsi</th>
                <th>Pemakaian</th><th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id}>
                  <td><code style={{ fontWeight: 900 }}>{c.code}</code></td>
                  <td>
                    <span className={`pill${c.kind === "event" ? " amber" : ""}`}>
                      {c.kind === "personal" ? "PRIBADI" : "EVENT"}
                    </span>
                  </td>
                  <td>{c.kind === "personal" ? (c.ownerName || "—") : (c.eventName || "—")}</td>
                  <td>{c.description || "—"}</td>
                  <td><b>{c.usageCount}</b> orang</td>
                  <td>
                    <span className={`pill${c.active ? "" : " gray"}`}>
                      {c.active ? "AKTIF" : "NONAKTIF"}
                    </span>
                  </td>
                  <td>
                    {confirmDeleteId === c.id ? (
                      <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                        <button type="button" className="btn danger-soft small" disabled={remove.isPending}
                          onClick={() => remove.mutate(c.id)}
                          aria-label={`Konfirmasi hapus kode ${c.code}`}>
                          Ya, hapus
                        </button>
                        <button type="button" className="btn outline small"
                          onClick={() => setConfirmDeleteId(null)}>Batal</button>
                      </span>
                    ) : (
                      <span style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                        <button type="button" className="btn outline small" onClick={() => startEdit(c)}
                          aria-label={`Edit kode referral ${c.code}`}>
                          <Pencil size={14} /> Edit
                        </button>
                        <button type="button" className="btn outline small"
                          onClick={() => setConfirmDeleteId(c.id)}
                          aria-label={`Hapus kode referral ${c.code}`}>
                          <Trash2 size={14} /> Hapus
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------- 7. Mentor & Poin Kredensial ----------

function MentorTab({
  mentors, requests, token, showToast,
}: {
  mentors: Dashboard["mentors"];
  requests: Dashboard["mentorRequests"];
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const assign = useMutation({
    mutationFn: (v: { requestId: number; decision: "tetapkan" | "tolak" }) =>
      api.assignMentorRequest({ token, ...v }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries();
      showToast(res.message);
    },
    onError: (e) => showToast(errText(e)),
  });
  const waitingAdmin = requests.filter(
    (r) => r.status === "Disetujui mentor — menunggu penetapan admin",
  );
  const statusPill = (status: string) =>
    status === "Ditetapkan admin" ? "" : status.startsWith("Ditolak") ? " gray" : " amber";
  return (
    <section>
      <p className="sub" style={{ fontSize: 13.5 }}>
        Alur pilih mentor: member mengajukan → mentor menyetujui → admin menetapkan
        (mendelegasikan) peserta ke mentor. Mentor mendapat poin kredensial +10 setiap
        peserta ditetapkan kepadanya dan +25 setiap peserta binaannya menyelesaikan
        sebuah course.
      </p>
      <div className="grid4">
        <div className="card"><div className="stat-num">{mentors.length}</div><small className="sub">Mentor &amp; admin di Mentor Pool</small></div>
        <div className="card"><div className="stat-num">{waitingAdmin.length}</div><small className="sub">Menunggu penetapan admin</small></div>
        <div className="card"><div className="stat-num">{requests.filter((r) => r.status === "Ditetapkan admin").length}</div><small className="sub">Peserta sudah ditetapkan</small></div>
        <div className="card"><div className="stat-num">{mentors.reduce((sum, m) => sum + m.credentialPoints, 0).toLocaleString("id-ID")}</div><small className="sub">Total poin kredensial mentor</small></div>
      </div>

      <h2 className="admin-h2">Antrian Penetapan Peserta</h2>
      {waitingAdmin.length === 0 ? (
        <div className="card empty">
          <b>Tidak ada yang menunggu penetapan</b>
          Peserta yang sudah disetujui mentornya akan muncul di sini untuk ditetapkan admin.
        </div>
      ) : (
        waitingAdmin.map((r) => (
          <article key={r.id} className="card" style={{ marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <b>{r.menteeName}</b>
              <span className="pill amber">{r.status.toUpperCase()}</span>
              <small className="sub">{r.menteeEmail} • diajukan {fmtDate(r.createdAt)}</small>
            </div>
            <p className="sub" style={{ fontSize: 14, margin: "8px 0 0" }}>
              Mentor pilihan: <b>{r.mentorName}</b> (sudah menyetujui)
            </p>
            {r.note && <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.55 }}>{r.note}</p>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <button type="button" className="btn primary small" disabled={assign.isPending}
                onClick={() => assign.mutate({ requestId: r.id, decision: "tetapkan" })}
                aria-label={`Tetapkan ${r.menteeName} ke mentor ${r.mentorName}`}>
                <Check size={15} /> Tetapkan ke Mentor
              </button>
              <button type="button" className="btn danger-soft small" disabled={assign.isPending}
                onClick={() => assign.mutate({ requestId: r.id, decision: "tolak" })}
                aria-label={`Tolak penetapan ${r.menteeName}`}>
                <X size={15} /> Tolak
              </button>
            </div>
          </article>
        ))
      )}

      <h2 className="admin-h2">Mentor &amp; Poin Kredensial</h2>
      {mentors.length === 0 ? (
        <div className="card empty"><b>Belum ada mentor</b>Mentor akan muncul di sini.</div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr>
                <th>Mentor</th><th>Keahlian</th><th>Kota</th><th>Role</th>
                <th>Peserta Binaan</th><th>Poin Kredensial</th>
              </tr>
            </thead>
            <tbody>
              {[...mentors]
                .sort((a, b) => b.credentialPoints - a.credentialPoints)
                .map((m) => (
                  <tr key={m.id}>
                    <td>
                      <b>{m.name}</b>
                      {m.isExample && <span className="pill amber" style={{ marginLeft: 6 }}>CONTOH</span>}
                      <br /><small className="sub">{m.email}</small>
                    </td>
                    <td>{m.headline || "—"}</td>
                    <td>{m.city || "—"}</td>
                    <td><span className="pill">{roleLabel(m.role).toUpperCase()}</span></td>
                    <td>{m.menteeCount} orang</td>
                    <td><b>{m.credentialPoints.toLocaleString("id-ID")} poin</b></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="admin-h2">Semua Pengajuan Mentor</h2>
      {requests.length === 0 ? (
        <div className="card empty">
          <b>Belum ada pengajuan mentor</b>
          Member memilih mentor dari halaman Mentor Pool.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr><th>Peserta</th><th>Mentor Pilihan</th><th>Tanggal</th><th>Status</th></tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.menteeName}</b><br /><small className="sub">{r.menteeEmail}</small></td>
                  <td>{r.mentorName}{r.note ? <><br /><small className="sub">{r.note}</small></> : null}</td>
                  <td>{fmtDate(r.createdAt)}</td>
                  <td><span className={`pill${statusPill(r.status)}`}>{r.status.toUpperCase()}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}


// ---------- Paket top up koin ----------

type CoinPackage = ApiResponse<typeof api, "coinWallet">["packages"][number];

function CoinsTab({ token, showToast }: { token: string; showToast: (m: string) => void }) {
  const queryClient = useQueryClient();
  const wallet = useQuery({
    queryKey: ["coin-wallet", token],
    queryFn: () => api.coinWallet({ token }),
  });
  const [editing, setEditing] = useState<CoinPackage | null>(null);
  const [coins, setCoins] = useState("");
  const [price, setPrice] = useState("");
  const [active, setActive] = useState(true);
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.saveCoinPackage({
        token,
        packageId: editing?.id ?? null,
        coins: Number(coins),
        price: Number(price),
        active,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      setEditing(null);
      setCoins("");
      setPrice("");
      setActive(true);
      showToast("Paket top up koin tersimpan.");
    },
    onError: (e) => setError(errText(e)),
  });
  const remove = useMutation({
    mutationFn: (packageId: number) => api.deleteCoinPackage({ token, packageId }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      setConfirmDeleteId(null);
      showToast("Paket top up koin dihapus.");
    },
    onError: (e) => showToast(errText(e)),
  });

  const startEdit = (pkg: CoinPackage) => {
    setEditing(pkg);
    setCoins(String(pkg.coins));
    setPrice(String(pkg.price));
    setActive(pkg.active);
    setError("");
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!coins.trim() || Number.isNaN(Number(coins)) || Number(coins) < 1) {
      setError("Isi jumlah koin (minimal 1).");
      return;
    }
    if (!price.trim() || Number.isNaN(Number(price)) || Number(price) < 0) {
      setError("Isi harga paket dalam Rupiah.");
      return;
    }
    setError("");
    save.mutate();
  };

  return (
    <section aria-label="Paket top up koin">
      <h2 className="admin-h2">Paket Top Up Koin</h2>
      <p className="sub" style={{ fontSize: 14 }}>
        Paket ini yang dilihat member saat top up koin untuk mengirim gift. Ubah jumlah
        koin atau harganya di sini; perubahan langsung berlaku.
      </p>

      <div className="card" style={{ marginTop: 16, maxWidth: 640 }}>
        <h3 style={{ marginTop: 0, fontSize: 18 }}>
          {editing ? `Edit Paket ${editing.coins.toLocaleString("id-ID")} Koin` : "Tambah Paket Koin"}
        </h3>
        <form onSubmit={onSubmit}>
          <div className="form-2col">
            <div>
              <label className="flabel" htmlFor="coin-package-coins">Jumlah koin</label>
              <input
                id="coin-package-coins"
                className="field"
                inputMode="numeric"
                value={coins}
                {...FIELDS.saveCoinPackage.coins}
                onChange={(e) => setCoins(e.target.value)}
                placeholder="Mis. 100"
              />
            </div>
            <div>
              <label className="flabel" htmlFor="coin-package-price">Harga (Rp)</label>
              <input
                id="coin-package-price"
                className="field"
                inputMode="numeric"
                value={price}
                {...FIELDS.saveCoinPackage.price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Mis. 10000"
              />
            </div>
          </div>
          <label style={{ display: "flex", gap: 9, alignItems: "center", margin: "4px 0 14px" }}>
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              style={{ width: 19, height: 19, accentColor: "var(--accent)" }}
            />
            Paket aktif (bisa dibeli member)
          </label>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="submit" className="btn primary" disabled={save.isPending}>
              {save.isPending ? "Menyimpan…" : editing ? "Simpan Paket" : "Tambah Paket"}
            </button>
            {editing && (
              <button
                type="button"
                className="btn outline"
                onClick={() => { setEditing(null); setCoins(""); setPrice(""); setActive(true); }}
              >
                Batal Edit
              </button>
            )}
          </div>
        </form>
      </div>

      {wallet.isPending ? (
        <p className="sub" style={{ marginTop: 18 }}>Memuat paket koin…</p>
      ) : (wallet.data?.packages ?? []).length === 0 ? (
        <div className="card empty" style={{ marginTop: 18 }}>
          <b>Belum ada paket koin</b>
          Tambah paket top up pertama lewat form di atas.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr><th>Paket</th><th>Harga</th><th>Status</th><th>Aksi</th></tr>
            </thead>
            <tbody>
              {(wallet.data?.packages ?? []).map((pkg) => (
                <tr key={pkg.id}>
                  <td><b>{pkg.coins.toLocaleString("id-ID")} koin</b></td>
                  <td>{rupiah(pkg.price)}</td>
                  <td>
                    <span className={`pill${pkg.active ? "" : " gray"}`}>
                      {pkg.active ? "AKTIF" : "NONAKTIF"}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn outline small"
                        onClick={() => startEdit(pkg)}
                        aria-label={`Edit paket ${pkg.coins} koin`}
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      {confirmDeleteId === pkg.id ? (
                        <button
                          type="button"
                          className="btn danger-soft small"
                          disabled={remove.isPending}
                          onClick={() => remove.mutate(pkg.id)}
                          aria-label={`Ya, hapus paket ${pkg.coins} koin`}
                        >
                          Ya, Hapus
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn danger-soft small"
                          onClick={() => setConfirmDeleteId(pkg.id)}
                          aria-label={`Hapus paket ${pkg.coins} koin`}
                        >
                          <Trash2 size={14} /> Hapus
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------- 9. Partner & Testimoni Beranda ----------

function ShowcaseTab({ token, showToast }: { token: string; showToast: (m: string) => void }) {
  const queryClient = useQueryClient();
  const [companyName, setCompanyName] = useState("");
  const [logo, setLogo] = useState<{ dataBase64: string; mimeType: string; fileName: string } | null>(
    null,
  );
  const [logoPreview, setLogoPreview] = useState("");
  const [error, setError] = useState("");
  const [confirmDeletePartnerId, setConfirmDeletePartnerId] = useState<number | null>(null);
  const [confirmDeleteTestimonialId, setConfirmDeleteTestimonialId] = useState<number | null>(null);

  const data = useQuery({
    queryKey: ["admin-showcase", token],
    queryFn: () => api.adminShowcase({ token }),
  });
  const partners = data.data?.partners ?? [];
  const testimonials = data.data?.testimonials ?? [];

  const refresh = () => void queryClient.invalidateQueries();

  const addPartner = useMutation({
    mutationFn: () => {
      if (!logo) throw new Error("Pilih berkas logo perusahaan terlebih dahulu.");
      return api.addPartnerCompany({
        token,
        name: companyName,
        logo: { dataBase64: logo.dataBase64, mimeType: logo.mimeType },
      });
    },
    onSuccess: () => {
      setCompanyName("");
      setLogo(null);
      setLogoPreview("");
      refresh();
      showToast("Perusahaan partner ditambahkan dan tampil di Beranda di bawah testimoni.");
    },
    onError: (e) => setError(errText(e)),
  });

  const deletePartner = useMutation({
    mutationFn: (id: number) => api.deletePartnerCompany({ token, id }),
    onSuccess: () => {
      setConfirmDeletePartnerId(null);
      refresh();
      showToast("Perusahaan partner dihapus dari Beranda.");
    },
    onError: (e) => showToast(errText(e)),
  });

  const setFeatured = useMutation({
    mutationFn: (v: { id: number; featured: boolean }) =>
      api.setTestimonialFeatured({ token, ...v }),
    onSuccess: (_res, v) => {
      refresh();
      showToast(
        v.featured
          ? "Testimoni ditandai terpilih dan tampil di Beranda."
          : "Testimoni disembunyikan dari Beranda.",
      );
    },
    onError: (e) => showToast(errText(e)),
  });

  const setTestimonialPhoto = useMutation({
    mutationFn: (v: { id: number; photo: { dataBase64: string; mimeType: string } | null }) =>
      api.setTestimonialPhoto({ token, ...v }),
    onSuccess: (_res, v) => {
      refresh();
      showToast(
        v.photo
          ? "Foto pemberi testimoni diganti dan tampil di kartu Beranda."
          : "Foto unggahan dihapus; kartu kembali menampilkan inisial atau potret contoh bawaan.",
      );
    },
    onError: (e) => showToast(errText(e)),
  });

  async function onTestimonialPhotoFile(id: number, file: File | undefined) {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
      showToast("Foto harus berupa gambar PNG, JPG, WebP, atau GIF.");
      return;
    }
    if (file.size > 2200000) {
      showToast("Ukuran foto maksimal sekitar 2 MB. Kecilkan dulu berkasnya, ya.");
      return;
    }
    try {
      const encoded = await fileToBase64(file);
      setTestimonialPhoto.mutate({ id, photo: encoded });
    } catch {
      showToast("Berkas foto tidak bisa dibaca. Coba pilih gambar lain.");
    }
  }

  const deleteTestimonial = useMutation({
    mutationFn: (id: number) => api.deleteTestimonial({ token, id }),
    onSuccess: () => {
      setConfirmDeleteTestimonialId(null);
      refresh();
      showToast("Testimoni dihapus.");
    },
    onError: (e) => showToast(errText(e)),
  });

  async function onLogoFile(file: File | undefined) {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
      setError("Logo harus berupa gambar PNG, JPG, WebP, atau GIF.");
      return;
    }
    if (file.size > 2200000) {
      setError("Ukuran logo maksimal sekitar 2 MB. Kecilkan dulu berkasnya, ya.");
      return;
    }
    try {
      const encoded = await fileToBase64(file);
      setLogo({ ...encoded, fileName: file.name });
      setLogoPreview(URL.createObjectURL(file));
      setError("");
    } catch {
      setError("Berkas logo tidak bisa dibaca. Coba pilih gambar lain.");
    }
  }

  return (
    <section aria-label="Partner dan testimoni Beranda">
      <h2 className="admin-h2">Logo Perusahaan Partner</h2>
      <p className="sub">
        Perusahaan yang pernah bergabung, terhubung, atau mengikuti pelatihan dengan KEI
        (misalnya in-house training lewat Corporate). Logo tampil di Beranda tepat di bawah
        testimoni dan bergerak ke kanan; bila daftar kosong, bagian itu tidak ditampilkan.
        Logo berlabel CONTOH adalah contoh pengisi carousel (bukan partner asli) yang bisa
        dihapus kapan saja untuk diganti logo perusahaan yang sebenarnya.
      </p>
      <div className="card" style={{ marginTop: 16 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!companyName.trim()) {
              setError("Isi nama perusahaan terlebih dahulu.");
              return;
            }
            if (!logo) {
              setError("Pilih berkas logo perusahaan terlebih dahulu.");
              return;
            }
            setError("");
            addPartner.mutate();
          }}
        >
          <div className="form-2col">
            <div>
              <label className="flabel" htmlFor="partner-name">Nama perusahaan</label>
              <input
                id="partner-name"
                className="field"
                value={companyName}
                {...FIELDS.addPartnerCompany.name}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Mis. PT Contoh Sejahtera"
              />
            </div>
            <div>
              <label className="flabel" htmlFor="partner-logo">Logo perusahaan (gambar, wajib)</label>
              <input
                id="partner-logo"
                className="field"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                aria-label="Pilih berkas logo perusahaan"
                onChange={(e) => void onLogoFile(e.target.files?.[0])}
              />
            </div>
          </div>
          {logo && (
            <div style={{ display: "flex", gap: 12, alignItems: "center", margin: "2px 0 14px", flexWrap: "wrap" }}>
              {logoPreview && (
                <img
                  src={logoPreview}
                  alt="Pratinjau logo perusahaan"
                  style={{ height: 48, maxWidth: 170, objectFit: "contain" }}
                />
              )}
              <span className="sub" style={{ fontSize: 13.5 }}>{logo.fileName}</span>
              <button
                type="button"
                className="btn outline small"
                onClick={() => { setLogo(null); setLogoPreview(""); }}
              >
                Hapus Pilihan Logo
              </button>
            </div>
          )}
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="btn primary" disabled={addPartner.isPending}>
            <Plus size={16} /> {addPartner.isPending ? "Menambah…" : "Tambah Perusahaan Partner"}
          </button>
        </form>
      </div>

      {data.isPending ? (
        <p className="sub" style={{ marginTop: 18 }}>Memuat daftar partner…</p>
      ) : data.isError ? (
        <div className="card empty" style={{ marginTop: 18 }}>
          <b>Daftar partner tidak bisa dimuat</b>
          {errText(data.error)}
        </div>
      ) : partners.length === 0 ? (
        <div className="card empty" style={{ marginTop: 18 }}>
          <b>Belum ada perusahaan partner</b>
          Tambah perusahaan pertama lewat form di atas; logonya langsung tampil di Beranda.
        </div>
      ) : (
        <div className="partner-row" style={{ justifyContent: "flex-start", marginTop: 18 }}>
          {partners.map((p) => (
            <figure key={p.id} className="partner-logo">
              {p.isExample && <span className="pill amber partner-example-badge">CONTOH</span>}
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
              {confirmDeletePartnerId === p.id ? (
                <button
                  type="button"
                  className="btn danger-soft small"
                  disabled={deletePartner.isPending}
                  onClick={() => deletePartner.mutate(p.id)}
                  aria-label={`Ya, hapus perusahaan partner ${p.name}`}
                >
                  Ya, Hapus
                </button>
              ) : (
                <button
                  type="button"
                  className="btn danger-soft small"
                  onClick={() => setConfirmDeletePartnerId(p.id)}
                  aria-label={`Hapus perusahaan partner ${p.name}`}
                >
                  <Trash2 size={14} /> Hapus
                </button>
              )}
            </figure>
          ))}
        </div>
      )}

      <h2 className="admin-h2">Testimoni Member</h2>
      <p className="sub">
        Testimoni yang dikirim member lewat form “Bagikan Testimonimu” di Beranda. Tandai
        “Tampilkan di Beranda” untuk menjadikannya testimoni terpilih; hanya yang ditandai
        yang muncul di Beranda. Testimoni berlabel CONTOH adalah contoh pengisi carousel
        (perusahaan dan perorangan) yang bisa disembunyikan atau dihapus kapan saja untuk
        diganti testimoni asli.
      </p>
      {data.isPending ? (
        <p className="sub" style={{ marginTop: 18 }}>Memuat testimoni…</p>
      ) : testimonials.length === 0 ? (
        <div className="card empty" style={{ marginTop: 18 }}>
          <b>Belum ada testimoni masuk</b>
          Member bisa mengirim testimoni lewat form “Bagikan Testimonimu” di Beranda.
        </div>
      ) : (
        testimonials.map((t) => (
          <article key={t.id} className="card" style={{ marginTop: 12 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <TestimonialAvatar
                displayName={t.displayName}
                photoUrl={t.photoUrl}
                exampleKey={t.exampleKey}
              />
              {t.isExample && (
                <span className="pill amber">
                  CONTOH · {t.exampleKind === "perusahaan" ? "PERUSAHAAN" : "PERORANGAN"}
                </span>
              )}
              <span className={`pill${t.featured ? "" : " gray"}`}>
                {t.featured ? "TERPILIH · TAMPIL DI BERANDA" : "BELUM DITAMPILKAN"}
              </span>
              {!t.isExample && t.courseTitle && (
                <span className="pill gray">{t.courseTitle}</span>
              )}
              <small className="sub">
                {t.isExample
                  ? `${t.displayName} · ${t.sourceLabel || t.accountName}`
                  : `${t.displayName} (akun ${t.accountName})`}{" "}
                • {fmtDateTime(t.createdAt)}
              </small>
            </div>
            <p style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, margin: "12px 0 0" }}>{t.body}</p>
            <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
              <button
                type="button"
                className={`btn small ${t.featured ? "outline" : "primary"}`}
                disabled={setFeatured.isPending}
                onClick={() => setFeatured.mutate({ id: t.id, featured: !t.featured })}
                aria-label={
                  t.featured
                    ? `Sembunyikan testimoni ${t.displayName} dari Beranda`
                    : `Tampilkan testimoni ${t.displayName} di Beranda`
                }
              >
                {t.featured ? (
                  <><X size={14} /> Sembunyikan dari Beranda</>
                ) : (
                  <><Check size={14} /> Tampilkan di Beranda</>
                )}
              </button>
              <label
                className="btn outline small"
                style={{ cursor: "pointer" }}
                aria-label={`Ganti foto testimoni ${t.displayName}`}
              >
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  aria-label={`Pilih foto baru untuk testimoni ${t.displayName}`}
                  style={{ display: "none" }}
                  onChange={(e) => void onTestimonialPhotoFile(t.id, e.target.files?.[0])}
                />
                Ganti Foto
              </label>
              {t.hasUploadedPhoto && (
                <button
                  type="button"
                  className="btn outline small"
                  disabled={setTestimonialPhoto.isPending}
                  onClick={() => setTestimonialPhoto.mutate({ id: t.id, photo: null })}
                  aria-label={`Hapus foto unggahan testimoni ${t.displayName}`}
                >
                  Hapus Foto
                </button>
              )}
              {confirmDeleteTestimonialId === t.id ? (
                <button
                  type="button"
                  className="btn danger-soft small"
                  disabled={deleteTestimonial.isPending}
                  onClick={() => deleteTestimonial.mutate(t.id)}
                  aria-label={`Ya, hapus testimoni ${t.displayName}`}
                >
                  Ya, Hapus
                </button>
              ) : (
                <button
                  type="button"
                  className="btn danger-soft small"
                  onClick={() => setConfirmDeleteTestimonialId(t.id)}
                  aria-label={`Hapus testimoni ${t.displayName}`}
                >
                  <Trash2 size={14} /> Hapus
                </button>
              )}
            </div>
          </article>
        ))
      )}
    </section>
  );
}


// ---------- 10. Merchandise Store & stok ----------

type MerchAdminItem = ApiResponse<typeof api, "adminMerchandise">["items"][number];

function StockCell({
  item, token, showToast,
}: {
  item: MerchAdminItem;
  token: string;
  showToast: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(String(item.stock));
  const setStock = useMutation({
    mutationFn: (stock: number) => api.setMerchStock({ token, id: item.id, stock }),
    onSuccess: (_res, stock) => {
      void queryClient.invalidateQueries();
      showToast(
        stock === 0
          ? `Stok ${item.name} ditandai habis.`
          : `Stok ${item.name} sekarang ${stock} pcs.`,
      );
    },
    onError: (e) => showToast(errText(e)),
  });
  const apply = (stock: number) => {
    if (!Number.isFinite(stock) || stock < 0) {
      showToast("Stok harus berupa angka 0 atau lebih.");
      return;
    }
    setStock.mutate(Math.floor(stock));
  };
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      <button
        type="button"
        className="btn outline small"
        disabled={setStock.isPending || item.stock <= 0}
        onClick={() => apply(item.stock - 1)}
        aria-label={`Kurangi stok ${item.name}`}
      >
        −
      </button>
      <input
        className="field"
        style={{ width: 72, margin: 0, padding: "7px 9px", textAlign: "center" }}
        inputMode="numeric"
        value={value}
        {...FIELDS.setMerchStock.stock}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Jumlah stok ${item.name}`}
      />
      <button
        type="button"
        className="btn outline small"
        disabled={setStock.isPending}
        onClick={() => apply(item.stock + 1)}
        aria-label={`Tambah stok ${item.name}`}
      >
        +
      </button>
      <button
        type="button"
        className="btn soft small"
        disabled={setStock.isPending}
        onClick={() => apply(Number(value))}
        aria-label={`Simpan stok ${item.name}`}
      >
        Simpan
      </button>
      <button
        type="button"
        className="btn danger-soft small"
        disabled={setStock.isPending || item.stock === 0}
        onClick={() => apply(0)}
        aria-label={`Tandai ${item.name} habis`}
      >
        Tandai Habis
      </button>
    </div>
  );
}

function MerchandiseTab({ token, showToast }: { token: string; showToast: (m: string) => void }) {
  const queryClient = useQueryClient();
  const data = useQuery({
    queryKey: ["admin-merchandise", token],
    queryFn: () => api.adminMerchandise({ token }),
  });
  const items = data.data?.items ?? [];
  const orders = data.data?.orders ?? [];

  const [editing, setEditing] = useState<MerchAdminItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [coinPrice, setCoinPrice] = useState("");
  const [stock, setStock] = useState("20");
  const [active, setActive] = useState(true);
  const [cover, setCover] = useState<{ dataBase64: string; mimeType: string; fileName: string } | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [error, setError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const resetForm = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setPrice("");
    setCoinPrice("");
    setStock("20");
    setActive(true);
    setCover(null);
    setCoverPreview("");
    setError("");
  };

  const save = useMutation({
    mutationFn: () =>
      api.saveMerchandise({
        token,
        id: editing?.id ?? null,
        name,
        description,
        price: Number(price),
        coinPrice: Number(coinPrice),
        stock: Number(stock),
        active,
        cover: cover ? { dataBase64: cover.dataBase64, mimeType: cover.mimeType } : null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
      showToast(editing ? "Merchandise diperbarui." : "Merchandise ditambahkan ke Store.");
      resetForm();
    },
    onError: (e) => setError(errText(e)),
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.deleteMerchandise({ token, id }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      void queryClient.invalidateQueries();
      showToast("Merchandise dihapus dari Store.");
    },
    onError: (e) => showToast(errText(e)),
  });

  const startEdit = (item: MerchAdminItem) => {
    setEditing(item);
    setName(item.name);
    setDescription(item.description);
    setPrice(String(item.price));
    setCoinPrice(String(item.coinPrice));
    setStock(String(item.stock));
    setActive(item.active);
    setCover(null);
    setCoverPreview(item.coverUrl ?? "");
    setError("");
  };

  async function onCoverFile(file: File | undefined) {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp", "image/gif"];
    if (!allowed.includes(file.type)) {
      setError("Cover harus berupa gambar PNG, JPG, WebP, atau GIF.");
      return;
    }
    if (file.size > 2200000) {
      setError("Ukuran cover maksimal sekitar 2 MB. Kecilkan dulu berkasnya, ya.");
      return;
    }
    try {
      const encoded = await fileToBase64(file);
      setCover({ ...encoded, fileName: file.name });
      setCoverPreview(URL.createObjectURL(file));
      setError("");
    } catch {
      setError("Berkas cover tidak bisa dibaca. Coba pilih gambar lain.");
    }
  }

  return (
    <section aria-label="Merchandise Store dan stok">
      <h2 className="admin-h2">Daftar Stok Merchandise</h2>
      <p className="sub">
        Stok berkurang otomatis setiap ada pembelian merchandise yang berhasil, baik dibayar
        dengan koin maupun transfer bank. Stok 0 berarti habis dan tidak bisa dibeli.
      </p>
      {data.isPending ? (
        <p className="sub" style={{ marginTop: 18 }}>Memuat merchandise…</p>
      ) : data.isError ? (
        <div className="card empty" style={{ marginTop: 18 }}>
          <b>Merchandise tidak bisa dimuat</b>
          {errText(data.error)}
        </div>
      ) : items.length === 0 ? (
        <div className="card empty" style={{ marginTop: 18 }}>
          <b>Belum ada merchandise</b>
          Tambah merchandise pertama lewat form di bawah.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr>
                <th>Merchandise</th><th>Harga</th><th>Stok Saat Ini</th>
                <th>Status</th><th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <b>{item.name}</b>
                    {item.description && (
                      <><br /><small className="sub">{item.description}</small></>
                    )}
                  </td>
                  <td>
                    {rupiah(item.price)}
                    <br />
                    <small className="sub">{item.coinPrice.toLocaleString("id-ID")} koin</small>
                  </td>
                  <td>
                    <StockCell
                      key={`${item.id}-${item.stock}`}
                      item={item}
                      token={token}
                      showToast={showToast}
                    />
                  </td>
                  <td>
                    {!item.active ? (
                      <span className="pill gray">NONAKTIF</span>
                    ) : item.stock > 0 ? (
                      <span className="pill">TERSEDIA</span>
                    ) : (
                      <span className="pill amber">HABIS</span>
                    )}
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="btn outline small"
                        onClick={() => startEdit(item)}
                        aria-label={`Edit merchandise ${item.name}`}
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      {confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          className="btn danger-soft small"
                          disabled={remove.isPending}
                          onClick={() => remove.mutate(item.id)}
                          aria-label={`Ya, hapus merchandise ${item.name}`}
                        >
                          Ya, Hapus
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn danger-soft small"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Hapus merchandise ${item.name}`}
                        >
                          <Trash2 size={14} /> Hapus
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="admin-h2">{editing ? `Edit ${editing.name}` : "Tambah Merchandise"}</h2>
      <div className="card" style={{ marginTop: 12 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) {
              setError("Isi nama merchandise terlebih dahulu.");
              return;
            }
            if (!price.trim() || Number(price) < 0 || !Number.isFinite(Number(price))) {
              setError("Isi harga merchandise (Rp) yang valid.");
              return;
            }
            if (!coinPrice.trim() || Number(coinPrice) < 0 || !Number.isFinite(Number(coinPrice))) {
              setError("Isi harga koin yang valid (kurs 1 koin = Rp100).");
              return;
            }
            if (!stock.trim() || Number(stock) < 0 || !Number.isFinite(Number(stock))) {
              setError("Isi jumlah stok yang valid.");
              return;
            }
            setError("");
            save.mutate();
          }}
        >
          <div className="form-2col">
            <div>
              <label className="flabel" htmlFor="merch-name">Nama merchandise</label>
              <input
                id="merch-name"
                className="field"
                value={name}
                {...FIELDS.saveMerchandise.name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Mis. Kaos KEI"
              />
            </div>
            <div>
              <label className="flabel" htmlFor="merch-cover">Cover / foto (gambar)</label>
              <input
                id="merch-cover"
                className="field"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                aria-label="Pilih berkas cover merchandise"
                onChange={(e) => void onCoverFile(e.target.files?.[0])}
              />
            </div>
          </div>
          {coverPreview && (
            <div style={{ display: "flex", gap: 12, alignItems: "center", margin: "2px 0 14px", flexWrap: "wrap" }}>
              <img
                src={coverPreview}
                alt="Pratinjau cover merchandise"
                style={{ height: 64, width: 64, objectFit: "cover", borderRadius: 10 }}
              />
              {cover && <span className="sub" style={{ fontSize: 13.5 }}>{cover.fileName}</span>}
            </div>
          )}
          <label className="flabel" htmlFor="merch-desc">Deskripsi singkat</label>
          <textarea
            id="merch-desc"
            className="field"
            style={{ height: 76 }}
            value={description}
            {...FIELDS.saveMerchandise.description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ceritakan singkat merchandise ini…"
          />
          <div className="form-2col">
            <div>
              <label className="flabel" htmlFor="merch-price">Harga (Rp)</label>
              <input
                id="merch-price"
                className="field"
                inputMode="numeric"
                value={price}
                {...FIELDS.saveMerchandise.price}
                onChange={(e) => {
                  setPrice(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 0) setCoinPrice(String(Math.round(n / 100)));
                }}
                placeholder="Mis. 89000"
              />
            </div>
            <div>
              <label className="flabel" htmlFor="merch-coin-price">Harga koin (1 koin = Rp100)</label>
              <input
                id="merch-coin-price"
                className="field"
                inputMode="numeric"
                value={coinPrice}
                {...FIELDS.saveMerchandise.coinPrice}
                onChange={(e) => setCoinPrice(e.target.value)}
                placeholder="Mis. 890"
              />
            </div>
          </div>
          <div className="form-2col">
            <div>
              <label className="flabel" htmlFor="merch-stock">Stok (pcs)</label>
              <input
                id="merch-stock"
                className="field"
                inputMode="numeric"
                value={stock}
                {...FIELDS.saveMerchandise.stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="Mis. 20"
              />
            </div>
            <label style={{ display: "flex", gap: 9, alignItems: "center", marginTop: 26 }}>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                style={{ width: 19, height: 19, accentColor: "var(--accent)" }}
              />
              Aktif (tampil dan bisa dibeli di Store)
            </label>
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="submit" className="btn primary" disabled={save.isPending}>
              {save.isPending ? "Menyimpan…" : editing ? "Simpan Merchandise" : "Tambah Merchandise"}
            </button>
            {editing && (
              <button type="button" className="btn outline" onClick={resetForm}>
                Batal Edit
              </button>
            )}
          </div>
        </form>
      </div>

      <h2 className="admin-h2">Pesanan Merchandise Terakhir</h2>
      {orders.length === 0 ? (
        <div className="card empty">
          <b>Belum ada pesanan merchandise</b>
          Pesanan dari Store akan muncul di sini dan masuk rekap penjualan.
        </div>
      ) : (
        <div className="table-wrap">
          <table className="plain">
            <thead>
              <tr><th>Tanggal</th><th>Pembeli</th><th>Merchandise</th><th>Pembayaran</th><th>Status</th></tr>
            </thead>
            <tbody>
              {orders.slice(0, 30).map((o) => (
                <tr key={o.id}>
                  <td>{fmtDateTime(o.createdAt)}</td>
                  <td>{o.buyerName}</td>
                  <td>{o.itemName}</td>
                  <td>
                    {o.paymentMethod === "koin"
                      ? `${o.coinAmount.toLocaleString("id-ID")} koin`
                      : `Transfer ${rupiah(o.amount)}`}
                    {o.cashbackCoins > 0 ? (
                      <><br /><small style={{ color: "var(--accent-dark)", fontWeight: 700 }}>
                        Cashback {o.status === "lunas" ? "+" : ""}{o.cashbackCoins.toLocaleString("id-ID")} koin
                        {o.status === "lunas" ? "" : " (setelah lunas)"}
                      </small></>
                    ) : null}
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
      )}
    </section>
  );
}
