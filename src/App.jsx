import React, { useEffect, useMemo, useState } from "react";
import supabase, { hasSupabaseConfig } from "./supabaseClient";

const DEFAULT_EMPLOYEES = [
  { id: "e1", name: "Khalil", monthlySalary: 15000 },
  { id: "e2", name: "Atul", monthlySalary: 10000 },
  { id: "e3", name: "Kishan", monthlySalary: 12000 },
  { id: "e4", name: "Zubair", monthlySalary: 8000 }
];

const STANDARD_ENTRY = "09:50";
const STANDARD_EXIT = "20:00";
const HALF_DAY_THRESHOLD = "13:30";
const LATE_LIMIT = 6; // every 6 late entries
const LATE_PENALTY_UNITS = 0.5; // deduct half-day

const STORAGE_KEYS = {
  store: "salary_app_store_v1",
  employeeId: "salary_app_employee_v1",
  month: "salary_app_month_v1"
};

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_HEADER_MON_FIRST = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function getCurrentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getDaysInMonth(monthValue) {
  if (!monthValue || !monthValue.includes("-")) return 30;
  const [y, m] = monthValue.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return 30;
  const d = new Date(y, m, 0).getDate();
  return Number.isFinite(d) && d > 0 ? d : 30;
}

function makeDefaultDay() {
  return {
    status: "present",
    entry: STANDARD_ENTRY,
    exit: STANDARD_EXIT,
    note: "",
    isEntryDone: false
  };
}

function dayUnit(record) {
  if (record.status === "holiday") return 1;
  if (!record.isEntryDone) return 0;
  if (!record.entry || !record.exit) return 0;
  if (record.entry > HALF_DAY_THRESHOLD || record.exit <= HALF_DAY_THRESHOLD) return 0.5;
  return 1;
}

function getMonthRange(monthValue) {
  const [y, m] = monthValue.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, "0");
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(last).padStart(2, "0")}`
  };
}

function getMonthStart(monthValue) {
  const [y, m] = monthValue.split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}-01`;
}

function getMonthMeta(monthValue) {
  if (!monthValue || !monthValue.includes("-")) return [];
  const [y, m] = monthValue.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return [];

  const dCount = getDaysInMonth(monthValue);
  return Array.from({ length: dCount }, (_, idx) => {
    const dayNumber = idx + 1;
    const date = new Date(y, m - 1, dayNumber);
    const jsDay = date.getDay(); // 0=Sun ... 6=Sat
    return {
      dayNumber,
      weekDayLabel: WEEKDAY_SHORT[jsDay],
      isSunday: jsDay === 0,
      monFirstIndex: (jsDay + 6) % 7 // 0=Mon ... 6=Sun
    };
  });
}

const UI = {
  page: {
    minHeight: "100vh",
    padding: "20px",
    background: "linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)",
    color: "#0f172a"
  },
  authCenter: {
    minHeight: "100vh",
    display: "grid",
    placeItems: "center",
    padding: 20,
    background: "linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)"
  },
  authCard: {
    width: "100%",
    maxWidth: 440
  },
  shell: { maxWidth: 1280, margin: "0 auto" },
  heading: { margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: -0.3 },
  subText: { margin: "6px 0 0", color: "#475569", fontSize: 14 },
  stickyBar: {
    position: "sticky",
    top: 12,
    zIndex: 20,
    display: "flex",
    gap: 10,
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 14,
    marginBottom: 14,
    padding: 10,
    border: "1px solid #dbeafe",
    borderRadius: 12,
    background: "rgba(255,255,255,0.9)",
    backdropFilter: "blur(6px)",
    boxShadow: "0 8px 24px rgba(15,23,42,0.06)"
  },
  card: {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: 14,
    boxShadow: "0 6px 20px rgba(15,23,42,0.05)",
    padding: 14
  },
  sectionTitle: { margin: "0 0 10px", fontSize: 18, fontWeight: 700 },
  controlsWrap: { display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" },
  btn: {
    height: 38,
    padding: "0 14px",
    borderRadius: 10,
    border: "1px solid #cbd5e1",
    background: "#fff",
    fontWeight: 600,
    cursor: "pointer"
  },
  btnPrimary: {
    height: 38,
    padding: "0 14px",
    borderRadius: 10,
    border: "1px solid #1d4ed8",
    background: "#2563eb",
    color: "#fff",
    fontWeight: 700,
    cursor: "pointer"
  },
  navBtnActive: {
    height: 36,
    padding: "0 12px",
    borderRadius: 10,
    border: "1px solid #1d4ed8",
    background: "#2563eb",
    color: "#fff",
    fontWeight: 700
  },
  navBtn: {
    height: 36,
    padding: "0 12px",
    borderRadius: 10,
    border: "1px solid #cbd5e1",
    background: "#fff",
    fontWeight: 600,
    cursor: "pointer"
  },
  chipBtn: {
    padding: "8px 10px",
    borderRadius: 999,
    border: "1px solid #cbd5e1",
    background: "#f8fafc",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 13
  },
  rule: {
    marginTop: 12,
    border: "1px solid #bfdbfe",
    background: "#eff6ff",
    color: "#1e3a8a",
    borderRadius: 12,
    padding: "10px 12px",
    fontSize: 14
  },
  error: {
    marginBottom: 12,
    border: "1px solid #fecaca",
    background: "#fef2f2",
    color: "#991b1b",
    borderRadius: 10,
    padding: "8px 10px"
  },
  calendarCard: { ...this?.card, padding: 12 },
  gridHeader: {
    fontWeight: 700,
    padding: "8px 10px",
    background: "#f1f5f9",
    borderRadius: 10,
    textAlign: "center",
    color: "#334155"
  },
  dayCard: {
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: 10,
    background: "#ffffff",
    boxShadow: "0 2px 8px rgba(15,23,42,0.03)"
  },
  sundayDayCard: {
    border: "1px solid #fed7aa",
    borderRadius: 12,
    padding: 10,
    background: "#fff7ed",
    boxShadow: "0 2px 8px rgba(124,45,18,0.04)"
  },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: 10
  },
  metric: {
    border: "1px solid #e2e8f0",
    borderRadius: 12,
    padding: "10px 12px",
    background: "#f8fafc"
  },
  metricLabel: { fontSize: 12, color: "#64748b", marginBottom: 4 },
  metricValue: { fontSize: 18, fontWeight: 800, color: "#0f172a" },
  payable: {
    border: "1px solid #86efac",
    background: "#f0fdf4"
  },
  empTableWrap: { marginTop: 12, overflowX: "auto" },
  empTable: { minWidth: 1300, display: "grid", gap: 8 },
  empHead: {
    display: "grid",
    gridTemplateColumns: "220px 130px 100px 140px 120px 220px 120px 140px 120px",
    gap: 8,
    fontWeight: 700,
    color: "#334155",
    padding: "6px 4px"
  },
  empRow: {
    display: "grid",
    gridTemplateColumns: "220px 130px 100px 140px 120px 220px 120px 140px 120px",
    gap: 8,
    alignItems: "center",
    border: "1px solid #e2e8f0",
    borderRadius: 10,
    padding: 8,
    background: "#fff"
  },
  miniBtn: {
    height: 34,
    padding: "0 10px",
    borderRadius: 8,
    border: "1px solid #cbd5e1",
    background: "#fff",
    fontWeight: 600,
    cursor: "pointer"
  }
};

export default function App() {
  const [employees, setEmployees] = useState(DEFAULT_EMPLOYEES);
  const [employeeId, setEmployeeId] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.employeeId, "");
    return saved || DEFAULT_EMPLOYEES[0].id;
  });
  const [month, setMonth] = useState(() => readStorage(STORAGE_KEYS.month, getCurrentMonth()));
  const [store, setStore] = useState(() => readStorage(STORAGE_KEYS.store, {}));
  const [session, setSession] = useState(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(true);
  const [loadingMonth, setLoadingMonth] = useState(false);
  const [savingMonth, setSavingMonth] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const [loadingUsers, setLoadingUsers] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [editUserId, setEditUserId] = useState("");
  const [userName, setUserName] = useState("");
  const [userSalary, setUserSalary] = useState("");

  const [page, setPage] = useState(() =>
    window.location.hash === "#/employees" ? "employees" : "attendance"
  );
  const [employeeDrafts, setEmployeeDrafts] = useState({}); // { [id]: { name, monthlySalary } }
  const [borrowDrafts, setBorrowDrafts] = useState({}); // { [id]: { date, amount, note } }
  const [borrowTotals, setBorrowTotals] = useState({}); // { [id]: number }
  const [borrowHistory, setBorrowHistory] = useState({}); // { [id]: [{ id, borrow_date, amount, note }] }
  const [payrollDrafts, setPayrollDrafts] = useState({}); // { [id]: { netPayable, note } }
  const [savingBorrowId, setSavingBorrowId] = useState("");
  const [savingPayrollId, setSavingPayrollId] = useState("");
  const [selectedEmployeeInfoId, setSelectedEmployeeInfoId] = useState("");

  const key = `${employeeId || "none"}__${month}`;
  const days = getDaysInMonth(month);

  const rows = useMemo(() => {
    const current = store[key] || [];
    if (current.length === days) return current;
    return Array.from({ length: days }, (_, i) => current[i] || makeDefaultDay());
  }, [store, key, days]);

  const employee = employees.find((e) => e.id === employeeId) || employees[0] || null;

  const loadUsersFromDb = async () => {
    if (!session || !supabase) return;
    setLoadingUsers(true);
    setErrorMsg("");
    try {
      const { data, error } = await supabase
        .from("employees")
        .select("id,name,monthly_salary")
        .order("name", { ascending: true });

      if (error) throw error;

      const mapped = (data || []).map((u) => ({
        id: u.id,
        name: u.name,
        monthlySalary: Number(u.monthly_salary || 0)
      }));

      if (mapped.length > 0) {
        setEmployees(mapped);
        setEmployeeDrafts(
          Object.fromEntries(
            mapped.map((e) => [e.id, { name: e.name, monthlySalary: String(e.monthlySalary) }])
          )
        );
        if (!mapped.some((e) => e.id === employeeId)) setEmployeeId(mapped[0].id);
      } else {
        setEmployees(DEFAULT_EMPLOYEES);
        setEmployeeDrafts(
          Object.fromEntries(
            DEFAULT_EMPLOYEES.map((e) => [
              e.id,
              { name: e.name, monthlySalary: String(e.monthlySalary) }
            ])
          )
        );
        if (!DEFAULT_EMPLOYEES.some((e) => e.id === employeeId)) {
          setEmployeeId(DEFAULT_EMPLOYEES[0].id);
        }
      }
    } catch (e) {
      setErrorMsg(e.message || "Failed to load users.");
      if (!employees.length) {
        setEmployees(DEFAULT_EMPLOYEES);
        setEmployeeDrafts(
          Object.fromEntries(
            DEFAULT_EMPLOYEES.map((emp) => [
              emp.id,
              { name: emp.name, monthlySalary: String(emp.monthlySalary) }
            ])
          )
        );
        setEmployeeId(DEFAULT_EMPLOYEES[0].id);
      }
    } finally {
      setLoadingUsers(false);
    }
  };

  const saveUserToDb = async () => {
    if (!session || !supabase) return;
    const name = userName.trim();
    const salary = Number(userSalary);

    if (!name) return setErrorMsg("Employee name is required.");
    if (!Number.isFinite(salary) || salary < 0) return setErrorMsg("Valid salary is required.");

    setSavingUser(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const newId = `u_${Date.now()}`;
      const { error } = await supabase.from("employees").insert({
        id: newId,
        name,
        monthly_salary: salary
      });
      if (error) throw error;

      setUserName("");
      setUserSalary("");
      await loadUsersFromDb();
      setSuccessMsg("Employee added.");
    } catch (e) {
      setErrorMsg(e.message || "Failed to save user.");
    } finally {
      setSavingUser(false);
    }
  };

  const saveEmployeeInline = async (id) => {
    if (!session || !supabase) return;
    const draft = employeeDrafts[id];
    if (!draft?.name?.trim()) return setErrorMsg("Employee name is required.");
    if (draft.monthlySalary === "" || Number(draft.monthlySalary) < 0) {
      return setErrorMsg("Valid salary is required.");
    }

    setSavingUser(true);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const { error } = await supabase
        .from("employees")
        .update({ name: draft.name.trim(), monthly_salary: Number(draft.monthlySalary) })
        .eq("id", id);

      if (error) throw error;
      await loadUsersFromDb();
      setSuccessMsg("Employee profile updated.");
    } catch (e) {
      setErrorMsg(e.message || "Failed to update employee.");
    } finally {
      setSavingUser(false);
    }
  };

  // Missing handlers required by Employees page:
  const setBorrowDraftField = (id, field, value) => {
    setBorrowDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value }
    }));
  };

  const addBorrowForEmployee = async (id) => {
    if (!session || !supabase) return;
    const draft = borrowDrafts[id] || {};
    const amount = Number(draft.amount);

    if (!draft.date) return setErrorMsg("Borrow date is required.");
    if (!Number.isFinite(amount) || amount <= 0) {
      return setErrorMsg("Borrow amount must be greater than 0.");
    }

    setSavingBorrowId(id);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const { error } = await supabase.from("employee_borrows").insert({
        employee_id: id,
        borrow_date: draft.date,
        amount,
        note: draft.note || ""
      });
      if (error) throw error;

      setBorrowDrafts((prev) => ({
        ...prev,
        [id]: { ...(prev[id] || {}), amount: "", note: "" }
      }));
      await loadEmployeeFinanceForMonth();
      setSuccessMsg("Borrow entry added.");
    } catch (e) {
      setErrorMsg(e.message || "Failed to add borrow entry.");
    } finally {
      setSavingBorrowId("");
    }
  };

  const setPayrollDraftField = (id, field, value) => {
    setPayrollDrafts((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || {}), [field]: value }
    }));
  };

  const savePayrollForEmployee = async (id) => {
    if (!session || !supabase) return;
    const draft = payrollDrafts[id] || {};
    const net = Number(draft.netPayable);
    const emp = employees.find((e) => e.id === id);

    if (!emp) return setErrorMsg("Employee not found.");
    if (!Number.isFinite(net) || net < 0) return setErrorMsg("Net payable must be 0 or more.");

    setSavingPayrollId(id);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const gross = Number(emp.monthlySalary || 0);
      const borrowTotal = Number(borrowTotals[id] || 0);

      const { error } = await supabase.from("payroll_monthly").upsert(
        {
          employee_id: id,
          month_start: getMonthStart(month),
          gross_payable: gross,
          borrow_total: borrowTotal,
          net_payable: net,
          note: draft.note || ""
        },
        { onConflict: "employee_id,month_start" }
      );
      if (error) throw error;

      setSuccessMsg("Monthly payroll saved.");
    } catch (e) {
      setErrorMsg(e.message || "Failed to save payroll.");
    } finally {
      setSavingPayrollId("");
    }
  };

  useEffect(() => {
    if (!hasSupabaseConfig || !supabase) {
      setAuthLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null));
    return () => listener.subscription.unsubscribe();
  }, []);

  const loadEmployeeFinanceForMonth = async () => {
    if (!session || !supabase || !employees.length) return;
    setErrorMsg("");
    try {
      const { from, to } = getMonthRange(month);

      const [{ data: borrows, error: borrowErr }, { data: payrollRows, error: payrollErr }] =
        await Promise.all([
          supabase
            .from("employee_borrows")
            .select("id,employee_id,borrow_date,amount,note")
            .gte("borrow_date", from)
            .lte("borrow_date", to)
            .order("borrow_date", { ascending: false }),
          supabase
            .from("payroll_monthly")
            .select("employee_id,net_payable,note")
            .eq("month_start", getMonthStart(month))
        ]);

      if (borrowErr) throw borrowErr;
      if (payrollErr) throw payrollErr;

      const totals = {};
      const history = {};
      employees.forEach((e) => {
        totals[e.id] = 0;
        history[e.id] = [];
      });

      (borrows || []).forEach((b) => {
        totals[b.employee_id] = (totals[b.employee_id] || 0) + Number(b.amount || 0);
        history[b.employee_id] = [
          ...(history[b.employee_id] || []),
          {
            id: b.id,
            borrow_date: b.borrow_date,
            amount: Number(b.amount || 0),
            note: b.note || ""
          }
        ];
      });

      setBorrowTotals(totals);
      setBorrowHistory(history);

      const payrollMap = new Map((payrollRows || []).map((p) => [p.employee_id, p]));
      setPayrollDrafts(
        Object.fromEntries(
          employees.map((e) => {
            const saved = payrollMap.get(e.id);
            const fallbackNet = Math.max(0, Number(e.monthlySalary) - Number(totals[e.id] || 0));
            return [
              e.id,
              {
                netPayable: String(saved?.net_payable ?? fallbackNet),
                note: saved?.note ?? ""
              }
            ];
          })
        )
      );

      setBorrowDrafts((prev) => ({
        ...Object.fromEntries(
          employees.map((e) => [
            e.id,
            prev[e.id] || { date: from, amount: "", note: "" }
          ])
        ),
        ...prev
      }));
    } catch (e) {
      setErrorMsg(e.message || "Failed to load borrow/payroll info.");
    }
  };

  useEffect(() => {
    if (session) loadUsersFromDb();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  useEffect(() => {
    if (session && employees.length) loadEmployeeFinanceForMonth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, month, employees.length]);

  const loadMonthFromDb = async () => {
    if (!session || !supabase || !employeeId) return;
    setErrorMsg("");
    setLoadingMonth(true);
    try {
      const { from, to } = getMonthRange(month);
      const { data, error } = await supabase
        .from("attendance")
        .select("day_date,status,entry_time,exit_time,note,is_entry_done")
        .eq("employee_id", employeeId)
        .gte("day_date", from)
        .lte("day_date", to);

      if (error) throw error;

      const map = new Map(
        (data || []).map((r) => [Number(String(r.day_date).slice(-2)), r])
      );

      const merged = Array.from({ length: days }, (_, i) => {
        const r = map.get(i + 1);
        return r
          ? {
              status: r.status ?? "present",
              entry: (r.entry_time || STANDARD_ENTRY).slice(0, 5),
              exit: (r.exit_time || STANDARD_EXIT).slice(0, 5),
              note: r.note ?? "",
              isEntryDone: Boolean(r.is_entry_done)
            }
          : makeDefaultDay();
      });

      setStore((prev) => ({ ...prev, [key]: merged }));
    } catch (e) {
      setErrorMsg(e.message || "Failed to load month data.");
    } finally {
      setLoadingMonth(false);
    }
  };

  const saveMonthToDb = async () => {
    if (!session || !supabase || !employeeId) return;
    setErrorMsg("");
    setSavingMonth(true);
    try {
      const [y, m] = month.split("-").map(Number);
      const payload = rows.map((r, i) => ({
        employee_id: employeeId,
        day_date: `${y}-${String(m).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`,
        status: r.status,
        entry_time: r.entry || null,
        exit_time: r.exit || null,
        note: r.note || "",
        is_entry_done: Boolean(r.isEntryDone)
      }));

      const { error } = await supabase.from("attendance").upsert(payload, {
        onConflict: "employee_id,day_date"
      });
      if (error) throw error;
    } catch (e) {
      setErrorMsg(e.message || "Failed to save month data.");
    } finally {
      setSavingMonth(false);
    }
  };

  useEffect(() => {
    if (session) loadMonthFromDb();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, employeeId, month]);

  const setRow = (index, field, value) => {
    setStore((prev) => {
      const current = prev[key] || Array.from({ length: days }, () => makeDefaultDay());
      const next = [...current];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, [key]: next };
    });
  };

  const monthMeta = useMemo(() => getMonthMeta(month), [month]);
  const workingDays = useMemo(() => monthMeta.length, [monthMeta]); // Sundays included

  const metrics = useMemo(() => {
    let fullDays = 0;
    let halfDays = 0;
    let holidays = 0;
    let absent = 0;
    let sundays = 0;
    let entryDone = 0;
    let pendingEntry = 0;
    let lateCount = 0;

    rows.forEach((r, i) => {
      const isSunday = monthMeta[i]?.isSunday;
      if (isSunday) sundays += 1; // informational only (not excluded)

      if (r.isEntryDone) entryDone += 1;
      else pendingEntry += 1;

      if (r.status === "holiday") {
        holidays += 1;
        return;
      }

      if (r.isEntryDone && r.entry && r.entry > STANDARD_ENTRY) {
        lateCount += 1;
      }

      const unit = dayUnit(r);
      if (unit === 1) fullDays += 1;
      else if (unit === 0.5) halfDays += 1;
      else absent += 1;
    });

    const basePaidUnits = fullDays + halfDays * 0.5 + holidays;
    const latePenaltyUnits = Math.floor(lateCount / LATE_LIMIT) * LATE_PENALTY_UNITS;
    const paidUnits = Math.max(0, basePaidUnits - latePenaltyUnits);

    const monthlySalary = employee?.monthlySalary ?? 0;
    const perDay = workingDays > 0 ? monthlySalary / workingDays : 0;
    const payable = paidUnits * perDay;

    return {
      fullDays,
      halfDays,
      holidays,
      absent,
      sundays,
      paidUnits,
      perDay,
      payable,
      entryDone,
      pendingEntry,
      lateCount,
      latePenaltyUnits,
      basePaidUnits
    };
  }, [rows, employee, monthMeta, workingDays]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.store, JSON.stringify(store));
  }, [store]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.employeeId, JSON.stringify(employeeId));
  }, [employeeId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.month, JSON.stringify(month));
  }, [month]);

  const leadingBlanks = monthMeta.length ? monthMeta[0].monFirstIndex : 0;
  const cells = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...monthMeta.map((meta, i) => ({ meta, row: rows[i], index: i }))
  ];

  useEffect(() => {
    const onHashChange = () => {
      setPage(window.location.hash === "#/employees" ? "employees" : "attendance");
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const goToPage = (nextPage) => {
    const hash = nextPage === "employees" ? "#/employees" : "#/attendance";
    if (window.location.hash !== hash) window.location.hash = hash;
    setPage(nextPage);
  };

  useEffect(() => {
    if (!employees.length) {
      setSelectedEmployeeInfoId("");
      return;
    }
    if (!selectedEmployeeInfoId || !employees.some((e) => e.id === selectedEmployeeInfoId)) {
      setSelectedEmployeeInfoId(employees[0].id);
    }
  }, [employees, selectedEmployeeInfoId]);

  if (!hasSupabaseConfig) {
    return (
      <div style={UI.page}>
        <div style={UI.shell}>
          <h1 style={UI.heading}>Govind Readymade Store Payroll System</h1>
          <p style={UI.rule}>Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable auth + DB.</p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return (
      <div style={UI.page}>
        <div style={UI.shell}>
          <h1 style={UI.heading}>Govind Readymade Store Payroll System</h1>
          <p style={UI.subText}>Loading...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div style={UI.authCenter}>
        <div style={{ ...UI.card, ...UI.authCard }}>
          <h1 style={{ ...UI.heading, fontSize: 24, marginBottom: 8 }}>
            Govind Readymade Store Payroll System
          </h1>
          <p style={{ ...UI.subText, marginBottom: 12 }}>Admin Login</p>
          <div>
            <label>
              Email
              <input value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} type="email" />
            </label>
            <label>
              Password
              <input
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                type="password"
              />
            </label>
            <button style={UI.btnPrimary} onClick={async () => {
              setErrorMsg("");
              const { error } = await supabase.auth.signInWithPassword({
                email: authEmail,
                password: authPassword
              });
              if (error) setErrorMsg(error.message);
            }}>
              Sign in
            </button>
            {!!errorMsg && <p style={UI.error}>{errorMsg}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={UI.page}>
      <div style={UI.shell}>
        <h1 style={UI.heading}>Govind Readymade Store Payroll System</h1>
        <p style={UI.subText}>Simple admin dashboard for employees, attendance, and salary.</p>

        <div style={UI.stickyBar}>
          <button
            onClick={() => goToPage("attendance")}
            disabled={page === "attendance"}
            style={page === "attendance" ? UI.navBtnActive : UI.navBtn}
          >
            Attendance
          </button>
          <button
            onClick={() => goToPage("employees")}
            disabled={page === "employees"}
            style={page === "employees" ? UI.navBtnActive : UI.navBtn}
          >
            Employees
          </button>
          <div style={{ marginLeft: "auto" }}>
            <button style={UI.btn} onClick={() => supabase.auth.signOut()}>
              Sign out
            </button>
          </div>
        </div>

        {!!errorMsg && <p style={UI.error}>{errorMsg}</p>}
        {!!successMsg && (
          <p style={{ ...UI.rule, borderColor: "#86efac", background: "#f0fdf4", color: "#166534" }}>
            {successMsg}
          </p>
        )}

        {page === "employees" ? (
          <div style={UI.card}>
            <h2 style={UI.sectionTitle}>Employees</h2>

            <div style={{ ...UI.controlsWrap, marginBottom: 12 }}>
              <input
                type="text"
                placeholder="Employee name"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
              />
              <input
                type="number"
                min="0"
                placeholder="Monthly salary"
                value={userSalary}
                onChange={(e) => setUserSalary(e.target.value)}
              />
              <button style={UI.btnPrimary} onClick={saveUserToDb} disabled={savingUser}>
                {savingUser ? "Saving..." : "Add Employee"}
              </button>
              <button style={UI.btn} onClick={loadUsersFromDb} disabled={loadingUsers}>
                {loadingUsers ? "Loading..." : "Reload Employees"}
              </button>
            </div>

            <div style={{ ...UI.controlsWrap, marginBottom: 12 }}>
              <label>
                Select Employee
                <select
                  value={selectedEmployeeInfoId}
                  onChange={(e) => setSelectedEmployeeInfoId(e.target.value)}
                  disabled={!employees.length}
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name} (₹{e.monthlySalary})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {selectedEmployeeInfoId ? (
              <>
                <div style={{ ...UI.card, marginBottom: 10 }}>
                  <h3 style={{ marginTop: 0 }}>Profile</h3>
                  <div style={{ ...UI.controlsWrap }}>
                    <input
                      type="text"
                      value={(employeeDrafts[selectedEmployeeInfoId] || {}).name || ""}
                      onChange={(e) =>
                        setEmployeeDraftField(selectedEmployeeInfoId, "name", e.target.value)
                      }
                      placeholder="Employee name"
                    />
                    <input
                      type="number"
                      min="0"
                      value={(employeeDrafts[selectedEmployeeInfoId] || {}).monthlySalary || ""}
                      onChange={(e) =>
                        setEmployeeDraftField(
                          selectedEmployeeInfoId,
                          "monthlySalary",
                          e.target.value
                        )
                      }
                      placeholder="Monthly salary"
                    />
                    <button
                      style={UI.btnPrimary}
                      onClick={() => saveEmployeeInline(selectedEmployeeInfoId)}
                      disabled={savingUser}
                    >
                      {savingUser ? "Saving..." : "Save Profile"}
                    </button>
                  </div>
                </div>

                <div style={{ ...UI.card, marginBottom: 10 }}>
                  <h3 style={{ marginTop: 0 }}>Borrow / Advance ({month})</h3>
                  <div style={{ ...UI.controlsWrap }}>
                    <input
                      type="date"
                      value={(borrowDrafts[selectedEmployeeInfoId] || {}).date || ""}
                      onChange={(e) =>
                        setBorrowDraftField(selectedEmployeeInfoId, "date", e.target.value)
                      }
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Amount"
                      value={(borrowDrafts[selectedEmployeeInfoId] || {}).amount || ""}
                      onChange={(e) =>
                        setBorrowDraftField(selectedEmployeeInfoId, "amount", e.target.value)
                      }
                    />
                    <input
                      type="text"
                      placeholder="Note"
                      value={(borrowDrafts[selectedEmployeeInfoId] || {}).note || ""}
                      onChange={(e) =>
                        setBorrowDraftField(selectedEmployeeInfoId, "note", e.target.value)
                      }
                    />
                    <button
                      style={UI.btn}
                      onClick={() => addBorrowForEmployee(selectedEmployeeInfoId)}
                      disabled={savingBorrowId === selectedEmployeeInfoId}
                    >
                      {savingBorrowId === selectedEmployeeInfoId ? "Saving..." : "Add Borrow"}
                    </button>
                  </div>
                  <p style={{ margin: "8px 0 10px", color: "#475569", fontSize: 13 }}>
                    This month total borrow: ₹
                    {Number(borrowTotals[selectedEmployeeInfoId] || 0).toFixed(2)}
                  </p>

                  <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: 10 }}>
                    <h4 style={{ margin: "0 0 8px" }}>Borrow Entries</h4>
                    {(borrowHistory[selectedEmployeeInfoId] || []).length === 0 ? (
                      <p style={{ margin: 0, color: "#64748b", fontSize: 13 }}>
                        No borrow entries for this month.
                      </p>
                    ) : (
                      <div style={{ display: "grid", gap: 6 }}>
                        {(borrowHistory[selectedEmployeeInfoId] || []).map((row) => (
                          <div
                            key={row.id}
                            style={{
                              display: "grid",
                              gridTemplateColumns: "120px 120px 1fr",
                              gap: 8,
                              border: "1px solid #e2e8f0",
                              borderRadius: 8,
                              padding: "8px 10px",
                              background: "#f8fafc"
                            }}
                          >
                            <div>{row.borrow_date}</div>
                            <div>₹{row.amount.toFixed(2)}</div>
                            <div>{row.note || "-"}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div style={UI.card}>
                  <h3 style={{ marginTop: 0 }}>Final Payroll ({month})</h3>
                  <div style={{ ...UI.controlsWrap }}>
                    <input
                      type="number"
                      min="0"
                      placeholder="Net payable"
                      value={(payrollDrafts[selectedEmployeeInfoId] || {}).netPayable || ""}
                      onChange={(e) =>
                        setPayrollDraftField(selectedEmployeeInfoId, "netPayable", e.target.value)
                      }
                    />
                    <input
                      type="text"
                      placeholder="Payroll note"
                      value={(payrollDrafts[selectedEmployeeInfoId] || {}).note || ""}
                      onChange={(e) =>
                        setPayrollDraftField(selectedEmployeeInfoId, "note", e.target.value)
                      }
                    />
                    <button
                      style={UI.btnPrimary}
                      onClick={() => savePayrollForEmployee(selectedEmployeeInfoId)}
                      disabled={savingPayrollId === selectedEmployeeInfoId}
                    >
                      {savingPayrollId === selectedEmployeeInfoId ? "Saving..." : "Save Payroll"}
                    </button>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        ) : (
          <>
            <div style={UI.card}>
              <div style={UI.controlsWrap}>
                <label>
                  Employee
                  <select
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    disabled={!employees.length}
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} (₹{e.monthlySalary.toLocaleString()}/month)
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Month
                  <input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value || getCurrentMonth())}
                  />
                </label>
                <button style={UI.btn} onClick={loadMonthFromDb} disabled={loadingMonth}>
                  {loadingMonth ? "Loading..." : "Reload from DB"}
                </button>
                <button style={UI.btnPrimary} onClick={saveMonthToDb} disabled={savingMonth}>
                  {savingMonth ? "Saving..." : "Save to DB"}
                </button>
              </div>

              <p style={UI.rule}>
                Rules: Standard entry <b>{STANDARD_ENTRY}</b>, standard exit <b>{STANDARD_EXIT}</b>.
                Half-day if entry is after <b>{HALF_DAY_THRESHOLD}</b> or exit is at/before{" "}
                <b>{HALF_DAY_THRESHOLD}</b>. <b>Sundays are counted as working days.</b> Late rule:
                if entry is after <b>{STANDARD_ENTRY}</b> (even 1 minute), late count increases; every{" "}
                <b>{LATE_LIMIT}</b> lates deducts <b>{LATE_PENALTY_UNITS}</b> day.
              </p>
            </div>

            <div style={{ ...UI.card, marginTop: 12, overflowX: "auto" }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(7, minmax(160px, 1fr))",
                  gap: 10,
                  minWidth: 1120
                }}
              >
                {WEEKDAY_HEADER_MON_FIRST.map((d) => (
                  <div key={d} style={UI.gridHeader}>{d}</div>
                ))}

                {cells.map((cell, idx) =>
                  cell === null ? (
                    <div key={`blank-${idx}`} />
                  ) : (
                    <div key={cell.index} style={cell.meta.isSunday ? UI.sundayDayCard : UI.dayCard}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <b>Day {cell.meta.dayNumber}</b>
                        <span style={{ fontSize: 12, opacity: 0.8 }}>{cell.meta.weekDayLabel}</span>
                      </div>

                      <label style={{ display: "block", marginBottom: 6 }}>
                        Status
                        <select
                          value={cell.row.status}
                          onChange={(e) => setRow(cell.index, "status", e.target.value)}
                        >
                          <option value="present">Present</option>
                          <option value="holiday">Holiday</option>
                        </select>
                      </label>

                      <label style={{ display: "block", marginBottom: 6 }}>
                        Entry
                        <input
                          type="time"
                          value={cell.row.entry}
                          onChange={(e) => setRow(cell.index, "entry", e.target.value)}
                        />
                      </label>

                      <label style={{ display: "block", marginBottom: 6 }}>
                        Exit
                        <input
                          type="time"
                          value={cell.row.exit}
                          onChange={(e) => setRow(cell.index, "exit", e.target.value)}
                        />
                      </label>

                      <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                        <input
                          type="checkbox"
                          checked={!!cell.row.isEntryDone}
                          onChange={(e) => setRow(cell.index, "isEntryDone", e.target.checked)}
                        />
                        Entry Done
                      </label>

                      <div style={{ fontSize: 13, marginBottom: 6 }}>
                        Day Value: <b>{dayUnit(cell.row)}</b>
                      </div>

                      <div style={{ fontSize: 12, color: "#475569", marginBottom: 6 }}>
                        Late:{" "}
                        <b>
                          {cell.row.status !== "holiday" &&
                          cell.row.isEntryDone &&
                          cell.row.entry &&
                          cell.row.entry > STANDARD_ENTRY
                            ? "Yes"
                            : "No"}
                        </b>
                      </div>

                      <input
                        type="text"
                        placeholder="Optional note"
                        value={cell.row.note}
                        onChange={(e) => setRow(cell.index, "note", e.target.value)}
                      />
                    </div>
                  )
                )}
              </div>
            </div>

            <div style={{ ...UI.card, marginTop: 12 }}>
              <h2 style={UI.sectionTitle}>Monthly Summary</h2>
              <div style={UI.summaryGrid}>
                <div style={UI.metric}><div style={UI.metricLabel}>Working days (including Sunday)</div><div style={UI.metricValue}>{workingDays}</div></div>
                <div style={UI.metric}><div style={UI.metricLabel}>Sundays (info)</div><div style={UI.metricValue}>{metrics.sundays}</div></div>
                <div style={UI.metric}><div style={UI.metricLabel}>Base paid units</div><div style={UI.metricValue}>{metrics.basePaidUnits.toFixed(2)}</div></div>
                <div style={UI.metric}><div style={UI.metricLabel}>Late count</div><div style={UI.metricValue}>{metrics.lateCount}</div></div>
                <div style={UI.metric}><div style={UI.metricLabel}>Late penalty (units)</div><div style={UI.metricValue}>{metrics.latePenaltyUnits.toFixed(2)}</div></div>
                <div style={UI.metric}><div style={UI.metricLabel}>Final paid units</div><div style={UI.metricValue}>{metrics.paidUnits.toFixed(2)}</div></div>
                <div style={UI.metric}><div style={UI.metricLabel}>Per-day salary</div><div style={UI.metricValue}>₹{metrics.perDay.toFixed(2)}</div></div>
                <div style={{ ...UI.metric, ...UI.payable }}>
                  <div style={UI.metricLabel}>Payable salary</div>
                  <div style={UI.metricValue}>₹{metrics.payable.toFixed(2)}</div>
                </div>
                <div style={UI.metric}><div style={UI.metricLabel}>Entry done (Mon-Sat)</div><div style={UI.metricValue}>{metrics.entryDone}</div></div>
                <div style={UI.metric}><div style={UI.metricLabel}>Pending entry (Mon-Sat)</div><div style={UI.metricValue}>{metrics.pendingEntry}</div></div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
