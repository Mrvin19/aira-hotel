"use client";

import { useCallback, useEffect, useState } from "react";

interface ReportSummary {
  range: { startDate: string; endDate: string };
  summary: {
    totalReservations: number;
    grossPayment: number;
    cashCollection: number;
    recognizedRevenue: number;
    completedRefunds: number;
    netRevenue: number;
    outstandingFolioBalance: number;
    paidRoomNights: number;
    occupiedRoomCount: number;
    availableRoomCount: number;
    activeRoomCount: number;
    occupancyRate: number;
    pendingHousekeepingTasks: number;
    unresolvedMaintenanceReports: number;
    cancellationRequests: number;
    reservationsByStatus: Array<{ status: string; count: number }>;
    reservationsByChannel: Array<{ channel: string; count: number }>;
  };
  roomTypePerformance: Array<{
    roomTypeName: string;
    paidRoomNights: number;
    revenue: number;
  }>;
}

interface DailyOperations {
  date: string;
  arrivals: Array<{ reference: string; status: string; paymentStatus: string; assigned: boolean }>;
  departures: Array<{ reference: string; status: string; assigned: boolean }>;
  currentStays: number;
  unassignedReservations: number;
  blockedRooms: Array<{ roomNumber: string; floor: number; operationalStatus: string }>;
  pendingHousekeepingTasks: number;
}

export function ManagementDashboard({ compact = false }: { compact?: boolean }) {
  const today = getJakartaDate();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(today);
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [daily, setDaily] = useState<DailyOperations | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [dailyErrorMessage, setDailyErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const load = useCallback(async () => {
    setErrorMessage("");
    setDailyErrorMessage("");
    setIsLoading(true);
    const params = new URLSearchParams({ startDate, endDate });
    try {
      const [reportResponse, dailyResponse] = await Promise.all([
        fetch(`/api/staff/reports/summary?${params}`, { cache: "no-store" }),
        fetch("/api/staff/operations/daily", { cache: "no-store" }),
      ]);
      const reportBody = (await reportResponse.json()) as {
        report?: ReportSummary;
        message?: string;
      };
      const dailyBody = (await dailyResponse.json()) as {
        operations?: DailyOperations;
        message?: string;
      };
      if (!reportResponse.ok || !reportBody.report) {
        throw new Error(reportBody.message ?? "Reports could not be loaded.");
      }
      setReport(reportBody.report);
      if (dailyResponse.ok && dailyBody.operations) {
        setDaily(dailyBody.operations);
      } else {
        setDaily(null);
        setDailyErrorMessage(
          dailyBody.message ?? "Daily operations could not be loaded.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [startDate, endDate]);

  const applyPeriod = useCallback(() => {
    void load().catch((error: unknown) =>
      setErrorMessage(
        error instanceof Error ? error.message : "Dashboard could not be loaded.",
      ),
    );
  }, [load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      applyPeriod();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [applyPeriod]);

  const summary = report?.summary;
  return (
    <section className="management-dashboard" aria-busy={isLoading}>
      <div className="management-toolbar">
        <div className="management-toolbar__context">
          <strong>Reporting period</strong>
          <span>Figures use the selected dates and existing recognition rules.</span>
        </div>
        <div className="management-dashboard__filters">
          <label htmlFor="management-start-date">From<input className="staff-field" id="management-start-date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
          <label htmlFor="management-end-date">To<input className="staff-field" id="management-end-date" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
          <button className="staff-primary-button" type="button" onClick={applyPeriod} disabled={isLoading}>
            {isLoading ? "Loading…" : "Apply"}
          </button>
          <a
            className="staff-secondary-button"
            href={`/api/staff/reports/export?${new URLSearchParams({ startDate, endDate })}`}
          >
            Export CSV
          </a>
        </div>
      </div>
      {errorMessage ? <p className="staff-form-error" role="alert">{errorMessage}</p> : null}
      {dailyErrorMessage ? <p className="staff-inline-error" role="status">{dailyErrorMessage}</p> : null}
      {summary ? (
        <>
          <div className="manager-kpi-grid">
            <article><span>Recognized revenue</span><strong>{formatRupiah(summary.recognizedRevenue)}</strong><small>By stay and service date</small></article>
            <article><span>Current occupancy</span><strong>{summary.occupancyRate}%</strong><small>{summary.occupiedRoomCount} occupied · {summary.activeRoomCount} active rooms</small></article>
            <article><span>Reservations</span><strong>{summary.totalReservations}</strong><small>Arrivals in selected period</small></article>
            <article><span>Paid room nights</span><strong>{summary.paidRoomNights}</strong><small>Verified allocations only</small></article>
            <article><span>Cash collection</span><strong>{formatRupiah(summary.cashCollection)}</strong><small>Verified paid payments</small></article>
            <article><span>Open folio balance</span><strong>{formatRupiah(summary.outstandingFolioBalance)}</strong><small>Current posted charges less paid allocations</small></article>
          </div>
          <div className="manager-analytics-grid">
            <section className="manager-analytics-card">
              <div className="manager-analytics-card__heading"><div><p>Reservation performance</p><h2>Reservations by status</h2></div><span>{summary.totalReservations} total</span></div>
              <BarList
                items={summary.reservationsByStatus.map((item) => ({ label: humanize(item.status), value: item.count, display: String(item.count) }))}
                emptyText="No reservation data for this period."
              />
            </section>
            <section className="manager-analytics-card">
              <div className="manager-analytics-card__heading"><div><p>Recognized revenue</p><h2>Room-type performance</h2></div><span>{summary.paidRoomNights} paid nights</span></div>
              <BarList
                items={report.roomTypePerformance.map((item) => ({ label: item.roomTypeName, value: item.revenue, display: formatRupiah(item.revenue) }))}
                emptyText="No room-type revenue in this period."
                formatValue={formatCompactRupiah}
              />
              <div className="manager-room-night-list">
                {report.roomTypePerformance.map((item) => <span key={item.roomTypeName}>{item.roomTypeName}<strong>{item.paidRoomNights} nights</strong></span>)}
              </div>
            </section>
            {!compact ? (
              <section className="manager-analytics-card">
                <div className="manager-analytics-card__heading"><div><p>Booking mix</p><h2>By reservation source</h2></div></div>
                <BarList
                  items={summary.reservationsByChannel.map((item) => ({ label: humanize(item.channel), value: item.count, display: String(item.count) }))}
                  emptyText="No booking-source data for this period."
                />
              </section>
            ) : null}
          </div>
          <p className="manager-report-note">Net revenue excludes operating expenses. Expense data is unavailable, so operating profit is not calculated.</p>
          <div className="manager-operational-summary">
            <span>Operational follow-up</span>
            <p>{summary.cancellationRequests} cancellation requests <i /> {summary.pendingHousekeepingTasks} open housekeeping tasks <i /> {summary.unresolvedMaintenanceReports} unresolved maintenance reports</p>
          </div>
        </>
      ) : isLoading ? <div className="manager-loading" role="status">Loading management report…</div> : null}

      {daily ? (
        <section className="manager-daily-board">
          <div className="manager-analytics-card__heading"><div><p>Hotel operations · {formatDate(daily.date)}</p><h2>Today at a glance</h2></div></div>
          <div className="manager-daily-grid">
            <Count label="Arrivals" value={daily.arrivals.length} />
            <Count label="Departures" value={daily.departures.length} />
            <Count label="In-house" value={daily.currentStays} />
            <Count label="Room assignment needed" value={daily.unassignedReservations} />
            <Count label="Blocked rooms" value={daily.blockedRooms.length} />
            <Count label="Open housekeeping" value={daily.pendingHousekeepingTasks} />
          </div>
        </section>
      ) : null}
    </section>
  );
}

function BarList({
  items,
  emptyText,
  formatValue = (value: number) => String(value),
}: {
  items: Array<{ label: string; value: number; display: string }>;
  emptyText: string;
  formatValue?: (value: number) => string;
}) {
  const max = Math.max(0, ...items.map((item) => item.value));
  if (!items.length || max <= 0) return <p className="manager-empty-state">{emptyText}</p>;
  return (
    <ul className="manager-bar-list">
      {items.map((item, index) => (
        <li key={item.label}>
          <div><span>{item.label}</span><strong>{item.display}</strong></div>
          <span className="manager-bar-track" role="img" aria-label={`${item.label}: ${item.display} (${formatValue(item.value)})`}>
            <span className={index === 0 ? "manager-bar-fill manager-bar-fill--accent" : "manager-bar-fill"} style={{ width: `${Math.max((item.value / max) * 100, item.value ? 3 : 0)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return <article><span>{label}</span><strong>{value}</strong></article>;
}

function humanize(value: string) {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatCompactRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-ID", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${value}T00:00:00+07:00`));
}

function getJakartaDate() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function formatRupiah(amount: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}
