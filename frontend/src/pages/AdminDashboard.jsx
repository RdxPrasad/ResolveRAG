import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Activity, AlertTriangle, BookOpen, Building2, CheckCircle2, FileText,
  Layers3, Plus, RefreshCw, Search, ShieldCheck, Trash2, Upload, Users, X
} from "lucide-react";
import api from "../api";
import { notifyToast } from "../components/ui/Toast";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import SectionHeader from "../components/ui/SectionHeader";
import Skeleton from "../components/ui/Skeleton";
import { PriorityBadge, StatusBadge } from "../components/ui/Badge";

const TABS = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "users", label: "Users & roles", icon: Users },
  { id: "depts", label: "Departments & categories", icon: Building2 },
  { id: "policies", label: "Policy library", icon: BookOpen },
];

const emptyUser = { name: "", email: "", password: "", role: "staff", department_id: "" };
const emptyResource = { name: "", description: "" };

function Stat({ label, value, icon: Icon, hint, loading = false }) {
  return (
    <Card padding="p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-wide text-[var(--text-muted)]">{label}</span>
        <span className="rounded-lg bg-[var(--accent-tint)] p-2 text-[var(--accent)]"><Icon size={17} /></span>
      </div>
      {loading ? <Skeleton className="mt-3 h-9 w-16" /> : <p className="mt-3 text-3xl font-bold text-[var(--text-primary)]">{value}</p>}
      <p className="mt-1 text-xs text-[var(--text-muted)]">{hint}</p>
    </Card>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-[var(--text-primary)]">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }) {
  return <label className="block space-y-1.5"><span className="text-xs font-semibold text-[var(--text-secondary)]">{label}</span>{children}</label>;
}

const inputClass = "w-full rounded-lg border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/10";

export default function AdminDashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = new URLSearchParams(location.search).get("tab") || "overview";
  const [users, setUsers] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [grievances, setGrievances] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [policySearch, setPolicySearch] = useState("");
  const [modal, setModal] = useState("");
  const [editing, setEditing] = useState(null);
  const [userForm, setUserForm] = useState(emptyUser);
  const [resourceForm, setResourceForm] = useState(emptyResource);
  const [resourceKind, setResourceKind] = useState("department");
  const [policy, setPolicy] = useState({ title: "", content: "", department_id: "" });
  const [policyFile, setPolicyFile] = useState(null);
  const [uploadMeta, setUploadMeta] = useState({ title: "", department_id: "" });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const currentUser = useMemo(() => {
    try { return JSON.parse(localStorage.getItem("user") || "{}"); }
    catch { return {}; }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, d, c, g, p] = await Promise.all([
        api.get("/users/"), api.get("/departments/"), api.get("/categories/"), api.get("/grievances/"), api.get("/ai/policies")
      ]);
      setUsers(u.data); setDepartments(d.data); setCategories(c.data); setGrievances(g.data); setPolicies(p.data);
    } catch (error) {
      notifyToast(error.response?.data?.detail || "Unable to load admin data", "error");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const counts = useMemo(() => ({
    open: grievances.filter((g) => g.status === "Open").length,
    progress: grievances.filter((g) => g.status === "In Progress").length,
    resolved: grievances.filter((g) => g.status === "Resolved").length,
    urgent: grievances.filter((g) => ["Urgent", "High"].includes(g.priority) && g.status !== "Resolved").length,
  }), [grievances]);

  const filteredUsers = users.filter((u) =>
    [u.name, u.email, u.role, String(u.id)].join(" ").toLowerCase().includes(search.toLowerCase())
  );

  const filteredPolicies = policies.filter((p) =>
    [p.title, p.department_name || "Institution-wide", p.uploader_name || ""].join(" ").toLowerCase().includes(policySearch.toLowerCase())
  );

  const changeTab = (tab) => navigate(tab === "overview" ? "/admin" : `/admin?tab=${tab}`);

  const openUserModal = (user = null) => {
    setEditing(user);
    setUserForm(user ? {
      name: user.name, email: user.email, password: "", role: user.role,
      department_id: user.department_id == null ? "" : String(user.department_id)
    } : emptyUser);
    setModal("user");
  };

  const saveUser = async (e) => {
    e.preventDefault(); setSaving(true);
    const payload = {
      name: userForm.name.trim(), email: userForm.email.trim(), role: userForm.role,
      department_id: userForm.department_id ? Number(userForm.department_id) : null,
      ...(editing ? {} : { password: userForm.password })
    };
    try {
      if (editing) await api.put(`/users/${editing.id}`, payload);
      else await api.post("/users/", payload);
      notifyToast(editing ? "User updated" : "User created", "success");
      setModal(""); await loadData();
    } catch (error) { notifyToast(error.response?.data?.detail || "Could not save user", "error"); }
    finally { setSaving(false); }
  };

  const openResourceModal = (kind, item = null) => {
    setResourceKind(kind); setEditing(item);
    setResourceForm(item ? { name: item.name, description: item.description || "" } : emptyResource);
    setModal("resource");
  };

  const saveResource = async (e) => {
    e.preventDefault(); setSaving(true);
    const base = resourceKind === "department" ? "/departments/" : "/categories/";
    try {
      if (editing) await api.put(`${base}${editing.id}`, resourceForm);
      else await api.post(base, resourceForm);
      notifyToast(`${resourceKind === "department" ? "Department" : "Category"} saved`, "success");
      setModal(""); await loadData();
    } catch (error) { notifyToast(error.response?.data?.detail || "Could not save item", "error"); }
    finally { setSaving(false); }
  };

  const openDeleteModal = (kind, item) => {
    setConfirmDelete({
      kind,
      item,
      label: kind === "user" ? item.email : (kind === "policy" ? item.title : item.name),
    });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || deleting) return;
    setDeleting(true);
    const { kind, item } = confirmDelete;
    const endpoint =
      kind === "user"
        ? `/users/${item.id}`
        : kind === "policy"
          ? `/ai/policies/${item.id}`
          : `/${kind === "department" ? "departments" : "categories"}/${item.id}`;
    try {
      await api.delete(endpoint);
      notifyToast(kind === "user" ? "User deleted" : kind === "policy" ? "Policy deleted" : "Deleted successfully", "success");
      setConfirmDelete(null);
      await loadData();
    } catch (error) {
      notifyToast(
        error.response?.data?.detail || (kind === "user" ? "Delete failed. The user may have linked records." : "Delete failed. Check linked records."),
        "error"
      );
    } finally {
      setDeleting(false);
    }
  };

  const ingestPolicy = async (e) => {
    e.preventDefault(); setSaving(true);
    try {
      await api.post("/ai/policies", {
        title: policy.title.trim(), content: policy.content.trim(),
        department_id: policy.department_id ? Number(policy.department_id) : null
      });
      notifyToast("Policy ingested into the RAG knowledge base", "success");
      setPolicy({ title: "", content: "", department_id: "" });
      await loadData();
    } catch (error) { notifyToast(error.response?.data?.detail || "Policy ingestion failed", "error"); }
    finally { setSaving(false); }
  };

  const handlePolicyFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) { setPolicyFile(null); return; }
    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx")) {
      notifyToast("Only PDF (.pdf) and Word (.docx) files are supported.", "error");
      e.target.value = "";
      setPolicyFile(null);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notifyToast("File size must be 10 MB or less.", "error");
      e.target.value = "";
      setPolicyFile(null);
      return;
    }
    setPolicyFile(file);
  };

  const uploadPolicyFile = async (e) => {
    e.preventDefault();
    if (!policyFile || uploading) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", policyFile);
      if (uploadMeta.title.trim()) formData.append("title", uploadMeta.title.trim());
      if (uploadMeta.department_id) formData.append("department_id", uploadMeta.department_id);
      await api.post("/ai/policies/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      notifyToast("Policy document uploaded and vectorized", "success");
      setPolicyFile(null);
      setUploadMeta({ title: "", department_id: "" });
      await loadData();
    } catch (error) {
      notifyToast(error.response?.data?.detail || "Policy upload failed", "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader eyebrow="Administration" title="Institution control centre"
        subtitle="Manage access, institutional structure and the policy knowledge base."
        right={<Button variant="secondary" onClick={loadData} disabled={loading}><RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh data</Button>} />

      <div className="flex gap-1 overflow-x-auto border-b border-[var(--border-default)]">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => changeTab(id)}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition ${activeTab === id ? "border-[var(--accent)] text-[var(--accent)]" : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"}`}>
            <Icon size={16} />{label}
          </button>
        ))}
      </div>

      {activeTab === "overview" && <>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Stat label="Total users" value={users.length} loading={loading} icon={Users} hint={`${users.filter(u => u.role === "student").length} students · ${users.filter(u => u.role === "staff").length} staff`} />
          <Stat label="Total grievances" value={grievances.length} loading={loading} icon={FileText} hint="Across all departments" />
          <Stat label="Open / in progress" value={counts.open + counts.progress} loading={loading} icon={Activity} hint={`${counts.open} open · ${counts.progress} in progress`} />
          <Stat label="High priority" value={counts.urgent} loading={loading} icon={AlertTriangle} hint="High or urgent, not resolved" />
        </div>
        <div className="grid gap-5 xl:grid-cols-3">
          <Card className="xl:col-span-2" padding="p-5">
            <div className="mb-4 flex items-center justify-between"><h3 className="font-semibold text-[var(--text-primary)]">Grievance status</h3><span className="text-xs text-[var(--text-muted)]">Live database totals</span></div>
            {["Open", "In Progress", "Resolved", "Rejected"].map((status) => {
              const n = grievances.filter(g => g.status === status).length;
              const pct = grievances.length ? Math.round(n / grievances.length * 100) : 0;
              return <div key={status} className="mb-4 last:mb-0">
                <div className="mb-1.5 flex justify-between text-sm"><span className="text-[var(--text-secondary)]">{status}</span><span className="font-medium text-[var(--text-primary)]">{n} <span className="text-xs text-[var(--text-muted)]">({pct}%)</span></span></div>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} /></div>
              </div>;
            })}
          </Card>
          <Card padding="p-5">
            <h3 className="mb-4 font-semibold text-[var(--text-primary)]">Institution structure</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-[var(--text-secondary)]"><Building2 size={16} /> Departments</span><strong>{loading ? "—" : departments.length}</strong></div>
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-[var(--text-secondary)]"><Layers3 size={16} /> Categories</span><strong>{loading ? "—" : categories.length}</strong></div>
              <div className="flex items-center justify-between"><span className="flex items-center gap-2 text-sm text-[var(--text-secondary)]"><CheckCircle2 size={16} /> Resolved</span><strong>{loading ? "—" : counts.resolved}</strong></div>
            </div>
            <div className="mt-5 rounded-xl bg-[var(--accent-tint)] p-3 text-xs leading-relaxed text-[var(--accent)]"><ShieldCheck size={16} className="mb-1" /> Admin actions are protected by the backend's admin role dependency.</div>
          </Card>
        </div>
        <Card padding="p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold text-[var(--text-primary)]">Recent grievances</h3><button onClick={() => changeTab("depts")} className="text-xs font-semibold text-[var(--accent)]">Manage structure</button></div>
          {loading ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : grievances.slice(0, 6).map(g => <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] py-3 first:border-0">
            <div className="min-w-0"><p className="text-sm font-medium text-[var(--text-primary)]">GRV-{g.id} · Student #{g.submitted_by}</p><p className="max-w-xl truncate text-xs text-[var(--text-muted)]">{g.complaint}</p></div>
            <div className="flex items-center gap-2"><PriorityBadge priority={g.priority} /><StatusBadge status={g.status} /></div>
          </div>)}
          {!loading && grievances.length === 0 && <p className="py-6 text-center text-sm text-[var(--text-muted)]">No grievances recorded yet.</p>}
        </Card>
      </>}

      {activeTab === "users" && <Card padding="p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h3 className="font-semibold text-[var(--text-primary)]">User directory</h3><p className="text-xs text-[var(--text-muted)]">{users.length} registered accounts</p></div>
          <div className="flex gap-2"><div className="relative"><Search size={15} className="absolute left-3 top-3 text-[var(--text-muted)]" /><input className={inputClass + " pl-9"} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users..." /></div><Button onClick={() => openUserModal()}><Plus size={15} /> Add user</Button></div>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b border-[var(--border-default)] text-xs uppercase text-[var(--text-muted)]"><th className="px-3 py-3">User</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Department</th><th className="px-3 py-3 text-right">Actions</th></tr></thead>
          <tbody>{loading ? [1, 2, 3, 4].map((i) => (
            <tr key={i} className="border-b border-[var(--border-default)] last:border-0">
              <td className="px-3 py-3"><Skeleton className="h-4 w-36" /><Skeleton className="mt-1.5 h-3 w-44" /></td>
              <td className="px-3 py-3"><Skeleton className="h-6 w-16 rounded-full" /></td>
              <td className="px-3 py-3"><Skeleton className="h-4 w-28" /></td>
              <td className="px-3 py-3 text-right"><Skeleton className="ml-auto h-4 w-20" /></td>
            </tr>
          )) : filteredUsers.map(u => {
            const isSelf = u.id === currentUser.id;
            return <tr key={u.id} className="border-b border-[var(--border-default)] last:border-0"><td className="px-3 py-3"><p className="font-medium text-[var(--text-primary)]">{u.name}</p><p className="text-xs text-[var(--text-muted)]">{u.email}</p></td><td className="px-3 py-3"><span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-xs capitalize">{u.role}</span></td><td className="px-3 py-3 text-[var(--text-secondary)]">{departments.find(d => d.id === u.department_id)?.name || "—"}</td><td className="px-3 py-3 text-right"><button onClick={() => openUserModal(u)} className="mr-3 text-xs font-semibold text-[var(--accent)]">Edit</button>{isSelf ? <span title="You cannot delete your own account." className="cursor-not-allowed text-xs text-[var(--text-muted)]">You cannot delete your own account</span> : <button onClick={() => openDeleteModal("user", u)} className="text-xs font-semibold text-red-600">Delete</button>}</td></tr>;
          })}</tbody>
        </table></div>
        {!loading && filteredUsers.length === 0 && <p className="py-8 text-center text-sm text-[var(--text-muted)]">No users match this search.</p>}
      </Card>}

      {activeTab === "depts" && <div className="grid gap-5 xl:grid-cols-2">
        <Card padding="p-5">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-[var(--text-primary)]">Departments</h3><p className="text-xs text-[var(--text-muted)]">Organizational units handling grievances</p></div><Button size="sm" onClick={() => openResourceModal("department")}><Plus size={14} /> Add</Button></div>
          {loading ? (
            <div className="space-y-3 py-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : departments.map(d => <div key={d.id} className="flex items-start justify-between gap-3 border-t border-[var(--border-default)] py-3 first:border-0"><div><p className="text-sm font-medium text-[var(--text-primary)]">{d.name}</p><p className="text-xs text-[var(--text-muted)]">{d.description || "No description"}</p></div><div className="flex shrink-0 gap-3"><button onClick={() => openResourceModal("department", d)} className="text-xs font-semibold text-[var(--accent)]">Edit</button><button onClick={() => openDeleteModal("department", d)} aria-label={`Delete ${d.name}`} className="text-red-600"><Trash2 size={15} /></button></div></div>)}
          {!loading && !departments.length && <p className="py-6 text-center text-sm text-[var(--text-muted)]">No departments found.</p>}
        </Card>
        <Card padding="p-5">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-[var(--text-primary)]">Grievance categories</h3><p className="text-xs text-[var(--text-muted)]">Classification labels available to AI and users</p></div><Button size="sm" onClick={() => openResourceModal("category")}><Plus size={14} /> Add</Button></div>
          {loading ? (
            <div className="space-y-3 py-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : categories.map(c => <div key={c.id} className="flex items-start justify-between gap-3 border-t border-[var(--border-default)] py-3 first:border-0"><div><p className="text-sm font-medium text-[var(--text-primary)]">{c.name}</p><p className="text-xs text-[var(--text-muted)]">{c.description || "No description"}</p></div><div className="flex shrink-0 gap-3"><button onClick={() => openResourceModal("category", c)} className="text-xs font-semibold text-[var(--accent)]">Edit</button><button onClick={() => openDeleteModal("category", c)} aria-label={`Delete ${c.name}`} className="text-red-600"><Trash2 size={15} /></button></div></div>)}
          {!loading && !categories.length && <p className="py-6 text-center text-sm text-[var(--text-muted)]">No categories found.</p>}
        </Card>
      </div>}

      {activeTab === "policies" && <div className="space-y-5">
        <Card padding="p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-semibold text-[var(--text-primary)]">Policy library</h3>
              <p className="text-xs text-[var(--text-muted)]">{policies.length} ingested policy {policies.length === 1 ? "document" : "documents"} in pgvector</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-3 text-[var(--text-muted)]" />
                <input className={inputClass + " pl-9"} value={policySearch} onChange={e => setPolicySearch(e.target.value)} placeholder="Search policies..." />
              </div>
              <Button variant="secondary" onClick={loadData} disabled={loading}>
                <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3 py-2">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : filteredPolicies.length > 0 ? (
            <div className="divide-y divide-[var(--border-default)]">
              {filteredPolicies.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text-primary)]">{p.title}</p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {p.department_name || "Institution-wide"} · {p.chunk_count} {p.chunk_count === 1 ? "chunk" : "chunks"}
                      {p.uploader_name ? ` · Uploaded by ${p.uploader_name}` : ""}
                      {p.created_at ? ` · ${new Date(p.created_at).toLocaleDateString()}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openDeleteModal("policy", p)}
                    aria-label={`Delete ${p.title}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:text-red-700"
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">
              {policies.length === 0 ? "No policy documents ingested yet. Upload a PDF/DOCX or paste policy text below." : "No policies match this search."}
            </p>
          )}
        </Card>

        <div className="grid gap-5 xl:grid-cols-5">
          <Card className="xl:col-span-2" padding="p-5">
            <h3 className="font-semibold text-[var(--text-primary)]">Upload PDF or DOCX</h3>
            <p className="mb-4 mt-1 text-xs leading-relaxed text-[var(--text-muted)]">Upload an institutional handbook or SOP (.pdf or .docx, max 10 MB) to extract text and vectorize it.</p>
            <form onSubmit={uploadPolicyFile} className="space-y-4">
              <Field label="Policy file (.pdf, .docx)">
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={handlePolicyFileChange}
                  className={inputClass + " file:mr-3 file:rounded-md file:border-0 file:bg-[var(--accent-tint)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[var(--accent)]"}
                />
              </Field>
              {policyFile && (
                <p className="text-xs text-[var(--text-secondary)]">
                  Selected: <strong>{policyFile.name}</strong> ({(policyFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
              <Field label="Document title (optional)">
                <input className={inputClass} value={uploadMeta.title} onChange={e => setUploadMeta({ ...uploadMeta, title: e.target.value })} placeholder="Defaults to filename" />
              </Field>
              <Field label="Department (optional)">
                <select className={inputClass} value={uploadMeta.department_id} onChange={e => setUploadMeta({ ...uploadMeta, department_id: e.target.value })}>
                  <option value="">Institution-wide policy</option>
                  {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </Field>
              <Button type="submit" disabled={!policyFile || uploading} className="w-full justify-center">
                {uploading ? "Uploading & vectorizing..." : <><Upload size={15} /> Upload policy</>}
              </Button>
            </form>
          </Card>

          <Card className="xl:col-span-3" padding="p-5">
            <h3 className="font-semibold text-[var(--text-primary)]">Paste policy text</h3>
            <p className="mb-4 mt-1 text-xs leading-relaxed text-[var(--text-muted)]">Paste policy or SOP text directly to chunk, embed and store it in the pgvector knowledge base. At least 50 characters are required.</p>
            <form onSubmit={ingestPolicy} className="space-y-4">
              <Field label="Document title"><input required className={inputClass} value={policy.title} onChange={e => setPolicy({ ...policy, title: e.target.value })} placeholder="e.g. Student Code of Conduct" /></Field>
              <Field label="Department (optional)"><select className={inputClass} value={policy.department_id} onChange={e => setPolicy({ ...policy, department_id: e.target.value })}><option value="">Institution-wide policy</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
              <Field label="Policy content"><textarea required minLength={50} rows={8} className={inputClass + " resize-y"} value={policy.content} onChange={e => setPolicy({ ...policy, content: e.target.value })} placeholder="Paste the complete policy or SOP text here..." /></Field>
              <div className="flex items-center justify-between gap-3"><span className="text-xs text-[var(--text-muted)]">{policy.content.length} characters</span><Button type="submit" disabled={saving || policy.content.trim().length < 50}>{saving ? "Processing..." : <><BookOpen size={15} /> Ingest policy</>}</Button></div>
            </form>
          </Card>
        </div>
      </div>}

      {modal === "user" && <Modal title={editing ? "Edit user" : "Create user"} onClose={() => setModal("")}>
        <form onSubmit={saveUser} className="space-y-3">
          <Field label="Full name"><input required className={inputClass} value={userForm.name} onChange={e => setUserForm({ ...userForm, name: e.target.value })} /></Field>
          <Field label="Email address"><input required type="email" className={inputClass} value={userForm.email} onChange={e => setUserForm({ ...userForm, email: e.target.value })} /></Field>
          {!editing && <Field label="Temporary password"><input required minLength={8} type="password" className={inputClass} value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} /></Field>}
          <Field label="Role"><select className={inputClass} value={userForm.role} onChange={e => setUserForm({ ...userForm, role: e.target.value })}><option value="student">Student</option><option value="staff">Staff</option><option value="admin">Admin</option></select></Field>
          <Field label="Department (optional)"><select className={inputClass} value={userForm.department_id} onChange={e => setUserForm({ ...userForm, department_id: e.target.value })}><option value="">Not assigned</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
          <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={() => setModal("")}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save user"}</Button></div>
        </form>
      </Modal>}

      {modal === "resource" && <Modal title={`${editing ? "Edit" : "Create"} ${resourceKind}`} onClose={() => setModal("")}>
        <form onSubmit={saveResource} className="space-y-3">
          <Field label="Name"><input required className={inputClass} value={resourceForm.name} onChange={e => setResourceForm({ ...resourceForm, name: e.target.value })} /></Field>
          <Field label="Description"><textarea rows={4} className={inputClass} value={resourceForm.description} onChange={e => setResourceForm({ ...resourceForm, description: e.target.value })} /></Field>
          <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="secondary" onClick={() => setModal("")}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save"}</Button></div>
        </form>
      </Modal>}

      {confirmDelete && <Modal title={`Delete ${confirmDelete.kind}`} onClose={() => !deleting && setConfirmDelete(null)}>
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Are you sure you want to delete <strong className="text-[var(--text-primary)]">{confirmDelete.label}</strong>? This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setConfirmDelete(null)} disabled={deleting}>Cancel</Button>
            <Button type="button" onClick={handleConfirmDelete} disabled={deleting} className="bg-red-600 text-white hover:bg-red-700">
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </div>
        </div>
      </Modal>}
    </div>
  );
}
