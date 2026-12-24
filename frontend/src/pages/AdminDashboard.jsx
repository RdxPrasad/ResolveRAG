import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Activity, AlertTriangle, BookOpen, Building2, CheckCircle2, FileText,
  Layers3, Plus, RefreshCw, Search, ShieldCheck, Trash2, Users, X
} from "lucide-react";
import api from "../api";
import { notifyToast } from "../components/ui/Toast";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import SectionHeader from "../components/ui/SectionHeader";
import { PriorityBadge, StatusBadge } from "../components/ui/Badge";

const TABS = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "users", label: "Users & roles", icon: Users },
  { id: "depts", label: "Departments & categories", icon: Building2 },
  { id: "policies", label: "Policy library", icon: BookOpen },
];

const emptyUser = { name: "", email: "", password: "", role: "staff", department_id: "" };
const emptyResource = { name: "", description: "" };

function Stat({ label, value, icon: Icon, hint }) {
  return (
    <Card padding="p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono uppercase tracking-wide text-[var(--text-muted)]">{label}</span>
        <span className="rounded-lg bg-[var(--accent-tint)] p-2 text-[var(--accent)]"><Icon size={17} /></span>
      </div>
      <p className="mt-3 text-3xl font-bold text-[var(--text-primary)]">{value}</p>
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
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState("");
  const [editing, setEditing] = useState(null);
  const [userForm, setUserForm] = useState(emptyUser);
  const [resourceForm, setResourceForm] = useState(emptyResource);
  const [resourceKind, setResourceKind] = useState("department");
  const [policy, setPolicy] = useState({ title: "", content: "", department_id: "" });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, d, c, g] = await Promise.all([
        api.get("/users/"), api.get("/departments/"), api.get("/categories/"), api.get("/grievances/")
      ]);
      setUsers(u.data); setDepartments(d.data); setCategories(c.data); setGrievances(g.data);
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

  const deleteResource = async (kind, item) => {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    try {
      await api.delete(`/${kind === "department" ? "departments" : "categories"}/${item.id}`);
      notifyToast("Deleted successfully", "success"); await loadData();
    } catch (error) { notifyToast(error.response?.data?.detail || "Delete failed. Check linked records.", "error"); }
  };

  const deleteUser = async (user) => {
    if (!window.confirm(`Delete user ${user.email}? This cannot be undone.`)) return;
    try { await api.delete(`/users/${user.id}`); notifyToast("User deleted", "success"); await loadData(); }
    catch (error) { notifyToast(error.response?.data?.detail || "Delete failed. The user may have linked records.", "error"); }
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
    } catch (error) { notifyToast(error.response?.data?.detail || "Policy ingestion failed", "error"); }
    finally { setSaving(false); }
  };

  const title = TABS.find((t) => t.id === activeTab)?.label || "Overview";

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
          <Stat label="Total users" value={loading ? "—" : users.length} icon={Users} hint={`${users.filter(u => u.role === "student").length} students · ${users.filter(u => u.role === "staff").length} staff`} />
          <Stat label="Total grievances" value={loading ? "—" : grievances.length} icon={FileText} hint="Across all departments" />
          <Stat label="Open / in progress" value={loading ? "—" : counts.open + counts.progress} icon={Activity} hint={`${counts.open} open · ${counts.progress} in progress`} />
          <Stat label="High priority" value={loading ? "—" : counts.urgent} icon={AlertTriangle} hint="High or urgent, not resolved" />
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
          {grievances.slice(0, 6).map(g => <div key={g.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-default)] py-3 first:border-0">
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
          <tbody>{filteredUsers.map(u => <tr key={u.id} className="border-b border-[var(--border-default)] last:border-0"><td className="px-3 py-3"><p className="font-medium text-[var(--text-primary)]">{u.name}</p><p className="text-xs text-[var(--text-muted)]">{u.email}</p></td><td className="px-3 py-3"><span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-1 text-xs capitalize">{u.role}</span></td><td className="px-3 py-3 text-[var(--text-secondary)]">{departments.find(d => d.id === u.department_id)?.name || "—"}</td><td className="px-3 py-3 text-right"><button onClick={() => openUserModal(u)} className="mr-3 text-xs font-semibold text-[var(--accent)]">Edit</button><button onClick={() => deleteUser(u)} className="text-xs font-semibold text-red-600">Delete</button></td></tr>)}</tbody>
        </table></div>
        {!loading && filteredUsers.length === 0 && <p className="py-8 text-center text-sm text-[var(--text-muted)]">No users match this search.</p>}
      </Card>}

      {activeTab === "depts" && <div className="grid gap-5 xl:grid-cols-2">
        <Card padding="p-5">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-[var(--text-primary)]">Departments</h3><p className="text-xs text-[var(--text-muted)]">Organizational units handling grievances</p></div><Button size="sm" onClick={() => openResourceModal("department")}><Plus size={14} /> Add</Button></div>
          {departments.map(d => <div key={d.id} className="flex items-start justify-between gap-3 border-t border-[var(--border-default)] py-3 first:border-0"><div><p className="text-sm font-medium text-[var(--text-primary)]">{d.name}</p><p className="text-xs text-[var(--text-muted)]">{d.description || "No description"}</p></div><div className="flex shrink-0 gap-3"><button onClick={() => openResourceModal("department", d)} className="text-xs font-semibold text-[var(--accent)]">Edit</button><button onClick={() => deleteResource("department", d)} aria-label={`Delete ${d.name}`} className="text-red-600"><Trash2 size={15} /></button></div></div>)}
          {!departments.length && <p className="py-6 text-center text-sm text-[var(--text-muted)]">No departments found.</p>}
        </Card>
        <Card padding="p-5">
          <div className="mb-4 flex items-center justify-between"><div><h3 className="font-semibold text-[var(--text-primary)]">Grievance categories</h3><p className="text-xs text-[var(--text-muted)]">Classification labels available to AI and users</p></div><Button size="sm" onClick={() => openResourceModal("category")}><Plus size={14} /> Add</Button></div>
          {categories.map(c => <div key={c.id} className="flex items-start justify-between gap-3 border-t border-[var(--border-default)] py-3 first:border-0"><div><p className="text-sm font-medium text-[var(--text-primary)]">{c.name}</p><p className="text-xs text-[var(--text-muted)]">{c.description || "No description"}</p></div><div className="flex shrink-0 gap-3"><button onClick={() => openResourceModal("category", c)} className="text-xs font-semibold text-[var(--accent)]">Edit</button><button onClick={() => deleteResource("category", c)} aria-label={`Delete ${c.name}`} className="text-red-600"><Trash2 size={15} /></button></div></div>)}
          {!categories.length && <p className="py-6 text-center text-sm text-[var(--text-muted)]">No categories found.</p>}
        </Card>
      </div>}

      {activeTab === "policies" && <div className="grid gap-5 xl:grid-cols-5">
        <Card className="xl:col-span-3" padding="p-5">
          <h3 className="font-semibold text-[var(--text-primary)]">Ingest a policy document</h3>
          <p className="mb-4 mt-1 text-xs leading-relaxed text-[var(--text-muted)]">Paste policy or SOP text to chunk, embed and store it in the pgvector knowledge base. At least 50 characters are required by the API.</p>
          <form onSubmit={ingestPolicy} className="space-y-4">
            <Field label="Document title"><input required className={inputClass} value={policy.title} onChange={e => setPolicy({ ...policy, title: e.target.value })} placeholder="e.g. Student Code of Conduct" /></Field>
            <Field label="Department (optional)"><select className={inputClass} value={policy.department_id} onChange={e => setPolicy({ ...policy, department_id: e.target.value })}><option value="">Institution-wide policy</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
            <Field label="Policy content"><textarea required minLength={50} rows={10} className={inputClass + " resize-y"} value={policy.content} onChange={e => setPolicy({ ...policy, content: e.target.value })} placeholder="Paste the complete policy or SOP text here..." /></Field>
            <div className="flex items-center justify-between gap-3"><span className="text-xs text-[var(--text-muted)]">{policy.content.length} characters</span><Button type="submit" disabled={saving || policy.content.trim().length < 50}>{saving ? "Processing..." : <><BookOpen size={15} /> Ingest policy</>}</Button></div>
          </form>
        </Card>
        <Card className="xl:col-span-2" padding="p-5">
          <h3 className="font-semibold text-[var(--text-primary)]">Knowledge base status</h3>
          <div className="mt-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4"><BookOpen size={20} className="mb-2 text-[var(--accent)]" /><p className="text-sm font-semibold text-[var(--text-primary)]">Text ingestion available</p><p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">Documents submitted here are embedded and stored through the existing /ai/policies endpoint.</p></div>
          <div className="mt-3 rounded-xl bg-amber-50 p-4 text-xs leading-relaxed text-amber-800"><AlertTriangle size={16} className="mb-1" /> The current backend does not expose policy listing or deletion endpoints. This screen intentionally does not display fabricated document counts. PDF/DOCX upload will be added after the backend ingestion API is implemented.</div>
        </Card>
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
    </div>
  );
}
