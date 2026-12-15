import { clearSession, getRefreshToken, setSession } from "@/lib/session";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  status: number;
  /** The backend's closed error code for a {error, message} detail (for example "no_share_consent"), when it sent one. */
  code?: string;
  /** The rest of a structured error detail (for example the list of workspaces in a "multiple_workspaces" answer). */
  details?: Record<string, unknown>;
  constructor(status: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * Retries a request on failures that are plausibly transient — a network/
 * CORS-reported failure (fetch throws something other than our own
 * ApiError for those: a connection reset, a timeout, a proxy hiccup) or a
 * 5xx/429 from the server — with exponential backoff. A real application
 * error (401/403/404/422, "not authenticated", "not found", a validation
 * error) is an ApiError with a 4xx status other than 429, and is rethrown
 * immediately on the first attempt: retrying those would just repeat the
 * same wrong request and delay the real error reaching the user.
 *
 * Built for the dashboard's own fan-out of ~16 independent calls, where
 * intermittent host-level flakiness (observed live: the same call
 * succeeding standalone but occasionally failing under concurrent load,
 * reported by the browser as a misleading "CORS" error) was leaving
 * individual sections perpetually stuck on their loading skeleton.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options?: { retries?: number; baseDelayMs?: number }
): Promise<T> {
  const retries = options?.retries ?? 2;
  const baseDelayMs = options?.baseDelayMs ?? 500;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const retryable = err instanceof ApiError ? err.status >= 500 || err.status === 429 : true;
      if (!retryable || attempt === retries) throw err;
      const delay = baseDelayMs * 2 ** attempt + Math.random() * 200;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastError;
}

// Silent access-token refresh (Phase 12): a 401 on an authenticated call no
// longer forces an immediate re-login — it's tried against /auth/refresh
// (which was previously issued and stored but never actually consumed by
// anything) once, transparently, before giving up. Concurrent 401s share
// one in-flight refresh call rather than each firing their own.
let refreshPromise: Promise<string | null> | null = null;

async function trySilentRefresh(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
      .then(async (res) => {
        if (res.status === 401) clearSession(); // the refresh token is revoked or expired: this session is over
        if (!res.ok) return null;
        const body = await res.json();
        setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
        return body.access_token as string;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

// FastAPI's own validation errors (422) put `detail` as an array of
// Pydantic error objects ({type, loc, msg, ...}) rather than a string —
// left unhandled, JSON.stringify used to dump that raw structure straight
// into every error banner in the app. Render the human `msg` instead.
function formatErrorDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && !Array.isArray(detail) && typeof (detail as { message?: unknown }).message === "string") return (detail as { message: string }).message;
  if (Array.isArray(detail)) {
    const messages = detail
      .map((e) => (e && typeof e === "object" && typeof (e as { msg?: unknown }).msg === "string" ? (e as { msg: string }).msg : null))
      .filter((m): m is string => m !== null);
    if (messages.length > 0) return messages.join("; ");
  }
  return JSON.stringify(detail);
}

export async function request<T>(path: string, init?: RequestInit, _isRetry = false): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401 && !_isRetry && !path.startsWith("/api/v1/auth/")) {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    if (headers.Authorization) {
      const newAccessToken = await trySilentRefresh();
      if (newAccessToken) {
        return request<T>(
          path,
          { ...init, headers: { ...headers, Authorization: `Bearer ${newAccessToken}` } },
          true
        );
      }
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    const detail = formatErrorDetail(body.detail ?? body);
    const code = body.detail && typeof body.detail === "object" && typeof (body.detail as { error?: unknown }).error === "string" ? (body.detail as { error: string }).error : undefined;
    const details = body.detail && typeof body.detail === "object" && !Array.isArray(body.detail) ? (body.detail as Record<string, unknown>) : undefined;
    throw new ApiError(res.status, detail || "Request failed", code, details);
  }

  // 202 Accepted for an APPROVAL_REQUIRED tool call: FastAPI's HTTPException
  // always wraps its body under "detail", so unwrap that one shape here
  // rather than making every caller know about the wrapper.
  if (res.status === 202) {
    const body = await res.json();
    return (body.detail ?? body) as T;
  }

  // Bug B regression (Agent tool-permissions UI sync, Round 3): a 204 No
  // Content response (e.g. DELETE /agents/{id}/tool-permissions/{tool} —
  // revokeAgentToolPermission, declared `request<void>`) has no body at
  // all. Calling `res.json()` unconditionally here throws ("Unexpected end
  // of JSON input") even though the request genuinely succeeded — the
  // caller's `await` then rejects, landing in its `catch` block instead of
  // its success path. In frontend/app/agents/[id]/page.tsx's
  // ToolPermissionsSection this meant: the backend revoke/grant actually
  // completed (confirmed via a real 204/201 over the wire), but
  // `onChanged(...)` on the success path never ran (the throw happened
  // inside this very `await`, before the caller could reach it) — so the
  // checkbox stayed on its pre-mutation value (stale checkbox) and the
  // generic catch set a "Unable to update this tool's permission." error
  // banner despite nothing actually failing (spurious error). Reading the
  // body as text first and only parsing non-empty bodies as JSON fixes
  // this for every `void`/204 endpoint, not just this one — the root
  // cause was in this shared helper, not in any one caller.
  const text = await res.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}

export function authHeaders(token: string): HeadersInit {
  return { Authorization: `Bearer ${token}` };
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

export interface UserResponse {
  id: string;
  tenant_id: string;
  email: string;
  full_name: string;
  role: string;
}

export function login(organization_slug: string | null, email: string, password: string) {
  return request<TokenResponse>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ organization_slug, email, password }),
  });
}

export function register(organization_name: string, full_name: string, email: string, password: string) {
  return request<{ organization_slug: string; user: UserResponse; tokens: TokenResponse }>(
    "/api/v1/auth/register",
    {
      method: "POST",
      body: JSON.stringify({ organization_name, full_name, email, password }),
    }
  );
}

export function getCurrentUser(accessToken: string) {
  return request<UserResponse>("/api/v1/users/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

// --- Team management ---

export interface TeamMember {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: string;
  status: string;
  created_at: string;
  expires_at: string;
}

export function listTeamMembers(token: string) {
  return request<{ members: TeamMember[] }>("/api/v1/users", { headers: authHeaders(token) });
}

export function updateTeamMember(token: string, userId: string, body: { role?: string; is_active?: boolean }) {
  return request<{ member: TeamMember }>(`/api/v1/users/${userId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function createTeamInvite(token: string, email: string, role: string) {
  return request<{ invite: TeamInvite; invite_url_path: string; email_sent: boolean }>("/api/v1/users/invites", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ email, role }),
  });
}

export function listTeamInvites(token: string) {
  return request<{ invites: TeamInvite[] }>("/api/v1/users/invites", { headers: authHeaders(token) });
}

export function revokeTeamInvite(token: string, inviteId: string) {
  return request<{ invite: TeamInvite }>(`/api/v1/users/invites/${inviteId}/revoke`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function getInvitePreview(inviteToken: string) {
  return request<{ organization_name: string; email: string; role: string }>(
    `/api/v1/public/invites/${inviteToken}`
  );
}

export function acceptInvite(inviteToken: string, fullName: string, password: string) {
  return request<{ user: UserResponse; tokens: TokenResponse }>(`/api/v1/public/invites/${inviteToken}/accept`, {
    method: "POST",
    body: JSON.stringify({ full_name: fullName, password }),
  });
}

export function logout(accessToken: string) {
  return request<void>("/api/v1/auth/logout", {
    method: "POST",
    headers: authHeaders(accessToken),
  });
}

// --- CRM: leads ---

export interface LeadNote {
  id: string;
  author_type: string;
  author_id: string | null;
  body: string;
  created_at: string;
}

export function listLeadNotes(token: string, leadId: string) {
  return request<{ notes: LeadNote[] }>(`/api/v1/leads/${leadId}/notes`, { headers: authHeaders(token) });
}

export interface Lead {
  id: string;
  customer_id: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  source: string;
  service_requested: string | null;
  location: string | null;
  urgency: string;
  estimated_value: number | null;
  status: string;
  lead_score: number | null;
  qualification_status: string;
  score_reason: string | null;
  assigned_user_id: string | null;
  created_at: string;
}

export interface CreateLeadPayload {
  name: string;
  source: string;
  phone?: string;
  email?: string;
  service_requested?: string;
  description?: string;
  location?: string;
  urgency?: string;
  estimated_value?: number;
  idempotency_key?: string;
  /** Required by a consent-gated (Medical Tourism) workspace: what the patient agreed to, as told to the person entering them. */
  consent?: { scopes: string[]; wording_version: string };
}

export function createLead(token: string, payload: CreateLeadPayload) {
  return request<{ lead: Lead; deduplicated: boolean }>("/api/v1/leads", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export interface LeadImportRow {
  name: string;
  phone?: string;
  email?: string;
  service_requested?: string;
  description?: string;
  location?: string;
  estimated_value?: number;
}

export function bulkImportLeads(token: string, rows: LeadImportRow[]) {
  return request<{ created_count: number; matched_existing_customer_count: number; lead_ids: string[] }>(
    "/api/v1/leads/import",
    {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(rows),
    }
  );
}

export function searchLeads(
  token: string,
  params: { status?: string; source?: string; q?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ leads: Lead[]; total: number }>(`/api/v1/leads?${qs.toString()}`, {
    headers: authHeaders(token),
  });
}

export function getLead(token: string, leadId: string) {
  return request<{ lead: Lead }>(`/api/v1/leads/${leadId}`, { headers: authHeaders(token) });
}

export function updateLead(
  token: string,
  leadId: string,
  payload: { status?: string; assigned_user_id?: string; description?: string }
) {
  return request<{ lead: Lead }>(`/api/v1/leads/${leadId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function qualifyLead(token: string, leadId: string) {
  return request<{ lead_id: string; qualification_status: string; score: number; reason: string }>(
    `/api/v1/leads/${leadId}/qualify`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface AIQualifyLeadAdvisory {
  available: boolean;
  qualification_score: number | null;
  intent: string | null;
  urgency: string | null;
  buying_signal: string | null;
  summary: string | null;
  recommended_next_action: string | null;
  unavailable_reason: string | null;
}

// Advisory only — never persists anything to the lead. A human still
// applies a reviewed recommendation via the existing qualifyLead() call
// above, or by editing the lead directly.
export function aiQualifyLeadAdvisory(token: string, leadId: string) {
  return request<AIQualifyLeadAdvisory>(`/api/v1/leads/${leadId}/ai-qualify-advisory`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

// section 4: the explicit lead -> customer -> appointment -> job chain, as
// one idempotent action -- matches an existing customer by email/phone or
// creates one, books the appointment, and creates the job together.
export function convertLeadAndBook(
  token: string,
  body: { lead_id: string; title: string; start_time: string; end_time: string; assigned_user_id?: string }
) {
  return request<{
    lead_id: string;
    customer_id: string;
    customer_created: boolean;
    appointment_id: string;
    job: Record<string, unknown>;
    deduplicated: boolean;
  }>("/api/v1/jobs/convert-lead", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

// --- CRM: customers ---

export interface Customer {
  id: string;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  status: string;
  created_at: string;
}

export function createCustomer(
  token: string,
  payload: { name: string; email?: string; phone?: string; company_name?: string }
) {
  return request<{ customer: Customer }>("/api/v1/customers", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export interface CustomerImportRow {
  name: string;
  company_name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  postal_code?: string;
}

export function bulkImportCustomers(token: string, rows: CustomerImportRow[]) {
  return request<{ created_count: number; skipped_duplicate_count: number; customer_ids: string[] }>(
    "/api/v1/customers/import",
    {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(rows),
    }
  );
}

export function searchCustomers(token: string, params: { q?: string; limit?: number; offset?: number } = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ customers: Customer[]; total: number }>(`/api/v1/customers?${qs.toString()}`, {
    headers: authHeaders(token),
  });
}

export function getCustomer(token: string, customerId: string) {
  return request<{ customer: Customer }>(`/api/v1/customers/${customerId}`, { headers: authHeaders(token) });
}

export function updateCustomer(
  token: string,
  customerId: string,
  body: { name?: string; email?: string; phone?: string; address?: string; status?: string; notes?: string }
) {
  return request<{ customer: Customer }>(`/api/v1/customers/${customerId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface TimelineEntry {
  type: string;
  timestamp: string;
  summary: string;
}

export function getCustomerTimeline(token: string, customerId: string) {
  return request<{ customer_id: string; entries: TimelineEntry[] }>(
    `/api/v1/customers/${customerId}/timeline`,
    { headers: authHeaders(token) }
  );
}

export function getCustomerSummary(token: string, customerId: string) {
  return request<{ customer_id: string; summary: string }>(`/api/v1/customers/${customerId}/summary`, {
    headers: authHeaders(token),
  });
}

export function createCustomerNote(token: string, customerId: string, body: string) {
  return request<{ note_id: string }>(`/api/v1/customers/${customerId}/notes`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ body }),
  });
}

// --- CRM: appointments / calendar ---

export interface Appointment {
  id: string;
  lead_id: string | null;
  customer_id: string;
  assigned_user_id: string | null;
  title: string;
  service: string | null;
  location: string | null;
  start_time: string;
  end_time: string;
  status: string;
  notes: string | null;
  external_provider: string | null;
  external_id: string | null;
}

export interface TimeSlot {
  start_time: string;
  end_time: string;
}

export function listAppointments(token: string, params: { date_from: string; date_to: string }) {
  const qs = new URLSearchParams(params);
  return request<{ appointments: Appointment[] }>(`/api/v1/appointments?${qs.toString()}`, {
    headers: authHeaders(token),
  });
}

export function checkAvailability(
  token: string,
  params: { date_from: string; date_to: string; duration_minutes?: number }
) {
  const qs = new URLSearchParams({
    date_from: params.date_from,
    date_to: params.date_to,
    duration_minutes: String(params.duration_minutes ?? 60),
  });
  return request<{ calendar_provider: string; slots: TimeSlot[] }>(
    `/api/v1/appointments/availability?${qs.toString()}`,
    { headers: authHeaders(token) }
  );
}

export function createAppointment(
  token: string,
  payload: {
    customer_id: string;
    title: string;
    start_time: string;
    end_time: string;
    lead_id?: string;
    service?: string;
    location?: string;
    notes?: string;
  }
) {
  return request<{ appointment: Appointment }>("/api/v1/appointments", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function cancelAppointment(token: string, appointmentId: string) {
  return request<{ appointment: Appointment }>(`/api/v1/appointments/${appointmentId}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}

export function rescheduleAppointment(token: string, appointmentId: string, start_time: string, end_time: string) {
  return request<{ appointment: Appointment }>(`/api/v1/appointments/${appointmentId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify({ start_time, end_time }),
  });
}

// --- CRM: cockpit metrics ---

export interface CrmMetrics {
  new_leads_today: number;
  qualified_leads: number;
  appointments_today: number;
  conversion_rate_pct: number;
  uncontacted_leads: number;
  at_risk_leads: number;
}

export function getCrmMetrics(token: string) {
  return request<CrmMetrics>("/api/v1/crm/metrics", { headers: authHeaders(token) });
}

// --- Operations: jobs ---

export interface Job {
  id: string;
  customer_id: string;
  lead_id: string | null;
  appointment_id: string | null;
  job_number: string;
  title: string;
  description: string | null;
  service_type: string | null;
  status: string;
  priority: string;
  location: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  assigned_user_id: string | null;
  actual_start: string | null;
  actual_end: string | null;
  estimated_revenue: number | null;
  estimated_cost: number | null;
  customer_notes: string | null;
  internal_notes: string | null;
  completed_at: string | null;
  created_at: string;
}

export function createJob(
  token: string,
  payload: { title: string; customer_id: string; priority?: string; service_type?: string; description?: string }
) {
  return request<{ job: Job; deduplicated: boolean }>("/api/v1/jobs", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function searchJobs(
  token: string,
  params: { status?: string; priority?: string; q?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ jobs: Job[]; total: number }>(`/api/v1/jobs?${qs.toString()}`, {
    headers: authHeaders(token),
  });
}

export function getJob(token: string, jobId: string) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}`, { headers: authHeaders(token) });
}

export function updateJob(
  token: string,
  jobId: string,
  body: { title?: string; description?: string; priority?: string; customer_notes?: string; internal_notes?: string }
) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function getJobTimeline(token: string, jobId: string) {
  return request<{ job_id: string; entries: TimelineEntry[] }>(`/api/v1/jobs/${jobId}/timeline`, {
    headers: authHeaders(token),
  });
}

export function listJobTasks(token: string, jobId: string) {
  return request<{ tasks: JobTask[] }>(`/api/v1/jobs/${jobId}/tasks`, { headers: authHeaders(token) });
}

export function listJobMaterials(token: string, jobId: string) {
  return request<{ materials: JobMaterial[] }>(`/api/v1/jobs/${jobId}/materials`, { headers: authHeaders(token) });
}

export function listJobAttachments(token: string, jobId: string) {
  return request<{ attachments: JobAttachment[] }>(`/api/v1/jobs/${jobId}/attachments`, {
    headers: authHeaders(token),
  });
}

// Auth is a bearer header, so a plain <a href> can't carry it — fetch the
// real bytes ourselves and hand back a blob: URL the caller can open in a
// new tab or set as an <a download> href.
export async function downloadJobAttachment(token: string, jobId: string, attachmentId: string): Promise<string> {
  const res = await fetch(`${API_URL}/api/v1/jobs/${jobId}/attachments/${attachmentId}/download`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ detail: res.statusText }));
    throw new ApiError(res.status, typeof body.detail === "string" ? body.detail : "Download failed");
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function getJobSummary(token: string, jobId: string) {
  return request<{ job_id: string; summary: string }>(`/api/v1/jobs/${jobId}/summary`, {
    headers: authHeaders(token),
  });
}

export function scheduleJob(token: string, jobId: string, start_time: string, end_time: string) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}/schedule`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ start_time, end_time }),
  });
}

export function assignJob(token: string, jobId: string, worker_id: string) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}/assign`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ worker_id }),
  });
}

export function transitionJob(token: string, jobId: string, action: string, body: Record<string, unknown> = {}) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}/${action}`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface JobTask {
  id: string;
  job_id: string;
  title: string;
  description: string | null;
  status: string;
  required: boolean;
  completed_at: string | null;
}

export function createTask(token: string, jobId: string, title: string, required = true) {
  return request<{ task: JobTask }>(`/api/v1/jobs/${jobId}/tasks`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ title, required }),
  });
}

export function completeTask(token: string, taskId: string, skip = false) {
  return request<{ task: JobTask }>(`/api/v1/jobs/tasks/${taskId}/complete`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ skip }),
  });
}

export interface JobMaterial {
  id: string;
  job_id: string;
  name: string;
  quantity: number;
  unit: string | null;
  status: string;
}

export function addMaterial(token: string, jobId: string, name: string, quantity = 1) {
  return request<{ material: JobMaterial }>(`/api/v1/jobs/${jobId}/materials`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ name, quantity }),
  });
}

export interface JobAttachment {
  id: string;
  job_id: string;
  kind: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  storage_provider: string;
  transcription_status: string | null;
}

export async function uploadJobFile(
  token: string,
  jobId: string,
  kind: "documents" | "photos" | "voice-notes",
  file: File
) {
  const form = new FormData();
  form.append("file", file);
  return request<{ attachment: JobAttachment }>(`/api/v1/jobs/${jobId}/${kind}`, {
    method: "POST",
    headers: authHeaders(token),
    body: form,
  });
}

export function startQA(token: string, jobId: string) {
  return request<{ qa: Record<string, unknown> }>(`/api/v1/jobs/${jobId}/qa/start`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function completeQA(token: string, jobId: string) {
  return request<{ qa: Record<string, unknown> }>(`/api/v1/jobs/${jobId}/qa/complete`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function failQA(token: string, jobId: string, reason: string) {
  return request<{ qa: Record<string, unknown> }>(`/api/v1/jobs/${jobId}/qa/fail`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ reason }),
  });
}

export function generateCompletionPacket(token: string, jobId: string) {
  return request<{ packet: { id: string; status: string; summary: Record<string, unknown> } }>(
    `/api/v1/jobs/${jobId}/completion-packet`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function closeJob(token: string, jobId: string) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}/close`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function blockJob(token: string, jobId: string, reason: string) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}/block`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ reason }),
  });
}

export function unblockJob(token: string, jobId: string, targetStatus: string) {
  return request<{ job: Job }>(`/api/v1/jobs/${jobId}/unblock`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ target_status: targetStatus }),
  });
}

export interface ScopeChange {
  id: string;
  job_id: string;
  description: string;
  reason: string | null;
  estimated_cost: number | null;
  estimated_revenue: number | null;
  margin_impact: number | null;
  status: string;
}

export function createScopeChange(
  token: string,
  jobId: string,
  body: { description: string; reason?: string; estimated_cost?: number; estimated_revenue?: number }
) {
  return request<{ scope_change: ScopeChange }>(`/api/v1/jobs/${jobId}/scope-changes`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function requestScopeChangeApproval(token: string, scopeChangeId: string, justification: string) {
  return request<{ acknowledged: boolean }>(`/api/v1/jobs/scope-changes/${scopeChangeId}/request-approval`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ justification }),
  });
}

export function recordJobSignoff(token: string, jobId: string, signedBy: string) {
  return request<{
    signoff: { id: string; job_id: string; signed_by: string; signed_at: string; signature_reference: string; provider: string };
  }>(`/api/v1/jobs/${jobId}/signoff`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ signed_by: signedBy }),
  });
}

export function createJobPurchaseOrderDraft(token: string, jobId: string, supplier?: string) {
  return request<{
    purchase_order: { id: string; job_id: string; status: string; supplier: string | null };
    items: { id: string; name: string; quantity: number; unit: string | null; estimated_unit_cost: number | null }[];
  }>(`/api/v1/jobs/${jobId}/purchase-order-draft`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ supplier: supplier || undefined }),
  });
}

// --- Operations: workers ---

export interface Worker {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  status: string;
  skills: string[];
  service_types: string[];
  location: string | null;
  active: boolean;
}

export function createWorker(
  token: string,
  body: { name: string; email?: string; phone?: string; role?: string; skills?: string[]; service_types?: string[]; location?: string }
) {
  return request<{ worker: Worker }>("/api/v1/workers", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listWorkers(token: string, activeOnly = true) {
  const qs = new URLSearchParams({ active_only: String(activeOnly) });
  return request<{ workers: Worker[] }>(`/api/v1/workers?${qs.toString()}`, { headers: authHeaders(token) });
}

export function updateWorkerStatus(token: string, workerId: string, status: string) {
  return request<{ worker: Worker }>(`/api/v1/workers/${workerId}/status`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify({ status }),
  });
}

// --- Vendors / subcontractors ---

export interface Vendor {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
}

export interface VendorBill {
  id: string;
  vendor_id: string;
  job_id: string | null;
  amount: string;
  due_date: string;
  status: string;
}

export function createVendor(token: string, body: { name: string; email?: string; phone?: string }) {
  return request<{ vendor: Vendor }>("/api/v1/vendors", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listVendors(token: string) {
  return request<{ vendors: Vendor[] }>("/api/v1/vendors", { headers: authHeaders(token) });
}

export function recordVendorBill(
  token: string,
  body: { vendor_id: string; job_id?: string; amount: string; due_date: string }
) {
  return request<{ vendor_bill: VendorBill }>("/api/v1/vendors/bills", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listVendorBills(token: string, vendorId?: string) {
  const qs = vendorId ? `?${new URLSearchParams({ vendor_id: vendorId }).toString()}` : "";
  return request<{ vendor_bills: VendorBill[] }>(`/api/v1/vendors/bills${qs}`, { headers: authHeaders(token) });
}

export function recordVendorPayout(token: string, billId: string, vendorId: string) {
  return request<{ status: string; approval_request_id?: string }>(`/api/v1/vendors/bills/${billId}/payout`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ vendor_id: vendorId, bill_id: billId }),
  });
}

// --- Compliance: licenses, insurance, bonds, certifications ---

export interface License {
  id: string;
  type: string;
  name: string;
  license_number: string | null;
  issuing_authority: string | null;
  holder_name: string | null;
  holder_user_id: string | null;
  issue_date: string | null;
  expiry_date: string;
  status: string;
  document_url: string | null;
  notes: string | null;
}

export function createLicense(
  token: string,
  body: {
    type: string;
    name: string;
    license_number?: string;
    issuing_authority?: string;
    holder_name?: string;
    issue_date?: string;
    expiry_date: string;
    document_url?: string;
    notes?: string;
  }
) {
  return request<{ license: License }>(`/api/v1/compliance/licenses`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listLicenses(token: string, filters?: { status?: string; type?: string }) {
  const qs = new URLSearchParams();
  if (filters?.status) qs.set("status", filters.status);
  if (filters?.type) qs.set("type", filters.type);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<{ licenses: License[] }>(`/api/v1/compliance/licenses${suffix}`, { headers: authHeaders(token) });
}

export function renewLicense(
  token: string,
  licenseId: string,
  body: { issue_date?: string; expiry_date: string; document_url?: string }
) {
  return request<{ license: License }>(`/api/v1/compliance/licenses/${licenseId}/renew`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function detectExpiringLicenses(token: string) {
  return request<{ newly_expiring_soon: string[]; newly_expired: string[] }>(
    `/api/v1/compliance/detect-expiring`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface Warranty {
  id: string;
  customer_id: string;
  job_id: string | null;
  item_description: string;
  start_date: string;
  expiry_date: string;
  status: string;
  last_checked_in_at: string | null;
  notes: string | null;
}

export function createWarranty(
  token: string,
  body: { customer_id: string; job_id?: string; item_description: string; start_date: string; expiry_date: string; notes?: string }
) {
  return request<{ warranty: Warranty }>(`/api/v1/warranties`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listWarranties(token: string, filters?: { customer_id?: string; status?: string }) {
  const qs = new URLSearchParams();
  if (filters?.customer_id) qs.set("customer_id", filters.customer_id);
  if (filters?.status) qs.set("status", filters.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return request<{ warranties: Warranty[] }>(`/api/v1/warranties${suffix}`, { headers: authHeaders(token) });
}

export function checkInWarranty(token: string, warrantyId: string, notes?: string) {
  return request<{ warranty: Warranty }>(`/api/v1/warranties/${warrantyId}/check-in`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ notes }),
  });
}

export function detectExpiringWarranties(token: string) {
  return request<{ newly_expiring_soon: string[]; newly_expired: string[] }>(`/api/v1/warranties/detect-expiring`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Operations: exceptions ---

export interface OpsException {
  id: string;
  type: string;
  severity: string;
  entity_type: string;
  entity_id: string;
  description: string;
  recommended_action: string | null;
  status: string;
  created_at: string;
}

export function listExceptions(token: string, status = "OPEN") {
  const qs = new URLSearchParams({ status });
  return request<{ exceptions: OpsException[] }>(`/api/v1/exceptions?${qs.toString()}`, {
    headers: authHeaders(token),
  });
}

export function resolveException(token: string, exceptionId: string) {
  return request<{ exception: OpsException }>(`/api/v1/exceptions/${exceptionId}/resolve`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function detectDelays(token: string) {
  return request<Record<string, number>>("/api/v1/exceptions/detect", {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Operations: dashboard ---

export interface OperationsDashboard {
  jobs_today: number;
  unassigned_jobs: number;
  at_risk_jobs: number;
  blocked_jobs: number;
  in_progress_jobs: number;
  qa_pending_jobs: number;
  completed_today: number;
  open_exceptions: number;
}

export function getOperationsDashboard(token: string) {
  return request<OperationsDashboard>("/api/v1/operations/dashboard", { headers: authHeaders(token) });
}

// --- Finance ---

export interface Invoice {
  id: string;
  invoice_number: string;
  customer_id: string;
  job_id: string | null;
  status: string;
  issue_date: string;
  due_date: string;
  currency: string;
  subtotal: string;
  tax: string;
  discount: string;
  total: string;
  amount_paid: string;
  amount_due: string;
  notes: string | null;
  sent_at: string | null;
  paid_at: string | null;
  voided_at: string | null;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount: string;
  tax_rate: string;
  line_total: string;
}

export function listInvoices(token: string, params: { status?: string; customer_id?: string; job_id?: string } = {}) {
  const qs = new URLSearchParams(params as Record<string, string>);
  return request<{ invoices: Invoice[] }>(`/api/v1/invoices?${qs.toString()}`, { headers: authHeaders(token) });
}

export function getInvoice(token: string, invoiceId: string) {
  return request<Invoice & { line_items: InvoiceLineItem[] }>(`/api/v1/invoices/${invoiceId}`, {
    headers: authHeaders(token),
  });
}

export function requestInvoiceApproval(token: string, invoiceId: string) {
  return request<{ invoice: Invoice }>(`/api/v1/invoices/${invoiceId}/request-approval`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function approveInvoice(token: string, invoiceId: string) {
  return request<{ invoice: Invoice }>(`/api/v1/invoices/${invoiceId}/approve`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function rejectInvoice(token: string, invoiceId: string) {
  return request<{ invoice: Invoice }>(`/api/v1/invoices/${invoiceId}/reject`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function sendInvoice(token: string, invoiceId: string) {
  return request<{ invoice: Invoice } | { status: string; approval_request_id: string }>(
    `/api/v1/invoices/${invoiceId}/send`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function voidInvoice(token: string, invoiceId: string, reason: string) {
  const qs = new URLSearchParams({ reason });
  return request<{ invoice: Invoice }>(`/api/v1/invoices/${invoiceId}/void?${qs.toString()}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function createInvoiceCheckout(
  token: string,
  invoiceId: string,
  body: { success_url: string; cancel_url: string; customer_email?: string }
) {
  return request<{ checkout_url: string; checkout_session_id: string }>(
    `/api/v1/invoices/${invoiceId}/checkout`,
    { method: "POST", headers: authHeaders(token), body: JSON.stringify(body) }
  );
}

export function syncInvoiceToQuickBooks(token: string, invoiceId: string) {
  return request<{ quickbooks_invoice_id: string; quickbooks_customer_id: string; already_synced: boolean }>(
    `/api/v1/invoices/${invoiceId}/sync-to-quickbooks`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface Refund {
  id: string;
  payment_id: string;
  invoice_id: string | null;
  amount: string;
  reason: string;
  status: string;
}

// Refunds/write-offs/credit-notes always land as a pending request with a
// real ApprovalRequest attached (see backend/app/services/adjustments_service.py,
// payment_service.py) -- approve/reject happens generically via the
// existing /approvals page (approveApproval/rejectApproval below), not a
// dedicated endpoint here.
export function createRefundRequest(
  token: string,
  body: { payment_id: string; invoice_id?: string; amount: string; reason: string }
) {
  return request<{ refund: Refund }>("/api/v1/refunds", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface WriteOff {
  id: string;
  invoice_id: string;
  amount: string;
  reason: string;
  status: string;
}

export function createWriteOffRequest(token: string, body: { invoice_id: string; amount: string; reason: string }) {
  return request<{ writeoff: WriteOff }>("/api/v1/writeoffs", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface CreditNote {
  id: string;
  invoice_id: string;
  credit_note_number: string | null;
  reason: string;
  total: string;
  status: string;
}

export function createCreditNoteRequest(
  token: string,
  body: { invoice_id: string; reason: string; line_items: { description: string; amount: string }[] }
) {
  return request<{ credit_note: CreditNote }>("/api/v1/credit-notes", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface InvoiceLineItemDraft {
  description: string;
  quantity: string;
  unit_price: string;
  discount?: string;
  tax_rate?: string;
}

export function createInvoiceDraft(
  token: string,
  body: { customer_id: string; job_id?: string; line_items: InvoiceLineItemDraft[]; due_date?: string }
) {
  return request<{ invoice: Invoice }>(`/api/v1/invoices`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function updateInvoiceDraft(token: string, invoiceId: string, lineItems: InvoiceLineItemDraft[]) {
  return request<{ invoice: Invoice }>(`/api/v1/invoices/${invoiceId}`, {
    method: "PATCH",
    headers: authHeaders(token),
    body: JSON.stringify({ line_items: lineItems }),
  });
}

export function triggerInvoiceFromJob(token: string, jobId: string) {
  const qs = new URLSearchParams({ job_id: jobId });
  return request<{ invoice: Invoice; deduplicated: boolean }>(`/api/v1/invoices/trigger-from-job?${qs.toString()}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface InvoiceImportRow {
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  invoice_number?: string;
  issue_date: string;
  due_date: string;
  amount: string;
  amount_paid?: string;
  description?: string;
}

export interface InvoiceImportResult {
  created_count: number;
  skipped_count: number;
  customers_created_count: number;
  results: { customer_name: string; status: string; invoice_id: string | null; reason: string | null }[];
}

export function bulkImportInvoices(token: string, rows: InvoiceImportRow[]) {
  return request<InvoiceImportResult>("/api/v1/invoices/import", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(rows),
  });
}

// --- Phase 14: Quotes/Estimates. Internal (authenticated, staff-facing)
// CRUD/send below; the public customer view/accept/decline functions are
// separate and deliberately never send an Authorization header — the
// signed `token` query param IS the auth for those (see
// app/api/v1/public_quotes.py). ---

export interface Quote {
  id: string;
  quote_number: string;
  customer_id: string;
  lead_id: string | null;
  job_id: string | null;
  status: string;
  currency: string;
  subtotal: string;
  tax: string;
  discount: string;
  total: string;
  notes: string | null;
  terms: string | null;
  valid_until: string | null;
  sent_at: string | null;
  viewed_at: string | null;
  decided_at: string | null;
  decline_reason: string | null;
  deposit_type: string | null;
  deposit_value: string | null;
  deposit_amount: string | null;
}

export interface QuoteLineItem {
  id: string;
  description: string;
  quantity: string;
  unit_price: string;
  discount: string;
  tax_rate: string;
  line_total: string;
}

export interface QuoteLineItemInput {
  description: string;
  quantity: string;
  unit_price: string;
  discount?: string;
  tax_rate?: string;
}

export function listQuotes(token: string, params: { status_filter?: string; customer_id?: string } = {}) {
  const qs = new URLSearchParams(params as Record<string, string>);
  return request<{ quotes: Quote[] }>(`/api/v1/quotes?${qs.toString()}`, { headers: authHeaders(token) });
}

export function getQuote(token: string, quoteId: string) {
  return request<Quote & { line_items: QuoteLineItem[] }>(`/api/v1/quotes/${quoteId}`, {
    headers: authHeaders(token),
  });
}

export function createQuoteDraft(
  token: string,
  body: {
    customer_id: string;
    lead_id?: string;
    line_items: QuoteLineItemInput[];
    notes?: string;
    terms?: string;
    deposit_type?: "FIXED" | "PERCENTAGE";
    deposit_value?: string;
  }
) {
  return request<{ quote: Quote; deduplicated: boolean }>("/api/v1/quotes", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function updateQuoteDraft(
  token: string,
  quoteId: string,
  body: {
    line_items: QuoteLineItemInput[];
    notes?: string;
    terms?: string;
    deposit_type?: "FIXED" | "PERCENTAGE";
    deposit_value?: string;
    clear_deposit?: boolean;
  }
) {
  return request<{ quote: Quote }>(`/api/v1/quotes/${quoteId}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function sendQuote(token: string, quoteId: string) {
  return request<{ quote: Quote; view_url_path: string }>(`/api/v1/quotes/${quoteId}/send`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function detectExpiredQuotes(token: string) {
  return request<{ expired_quote_ids: string[] }>("/api/v1/quotes/detect-expired", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function createStaffQuoteDepositCheckout(
  token: string,
  quoteId: string,
  body: { success_url: string; cancel_url: string }
) {
  return request<{ checkout_url: string; checkout_session_id: string }>(
    `/api/v1/quotes/${quoteId}/deposit/checkout`,
    {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(body),
    }
  );
}

// --- Public (unauthenticated) quote view — Klaros' first customer-facing
// surface with no login. Never pass authHeaders here. ---

export interface PublicQuote {
  id: string;
  quote_number: string;
  status: string;
  currency: string;
  subtotal: string;
  tax: string;
  discount: string;
  total: string;
  notes: string | null;
  terms: string | null;
  valid_until: string | null;
  decided_at: string | null;
  // Phase 15/16: whether a deposit is required, and its frozen amount once
  // known (set once the customer accepts — null before that). Never
  // includes deposit_type/deposit_value (internal configuration) or any
  // Stripe/payment identifier — this is the honest, redacted shape the
  // backend's public endpoint actually returns (app/api/v1/public_quotes.py).
  deposit_required: boolean;
  deposit_amount: string | null;
  line_items: QuoteLineItem[];
}

export function getPublicQuote(quoteId: string, token: string) {
  const qs = new URLSearchParams({ token });
  return request<PublicQuote>(`/api/v1/public/quotes/${quoteId}?${qs.toString()}`);
}

export function acceptPublicQuote(quoteId: string, token: string) {
  const qs = new URLSearchParams({ token });
  return request<{ quote: PublicQuote; job_created: boolean }>(
    `/api/v1/public/quotes/${quoteId}/accept?${qs.toString()}`,
    { method: "POST" }
  );
}

export function declinePublicQuote(quoteId: string, token: string, reason?: string) {
  const qs = new URLSearchParams({ token });
  return request<{ quote: PublicQuote }>(`/api/v1/public/quotes/${quoteId}/decline?${qs.toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

// Phase 16: starts the customer's deposit payment via a real, hosted
// Stripe Checkout Session. The backend computes the amount from the
// quote's own frozen deposit_amount and builds success/cancel redirect
// URLs itself (never accepts them from this client) — this function sends
// nothing but the same quote_view token already used to view/accept the
// quote. The browser is expected to navigate to the returned checkout_url
// itself (e.g. `window.location.href = checkout_url`), not treat this
// call as payment confirmation.
export function createPublicQuoteDepositCheckout(quoteId: string, token: string) {
  const qs = new URLSearchParams({ token });
  return request<{ checkout_url: string }>(
    `/api/v1/public/quotes/${quoteId}/deposit/checkout?${qs.toString()}`,
    { method: "POST" }
  );
}

// --- Commercial pipeline (Quote -> Contract -> Deposit -> Job), surfaced
// on /dashboard. Consumes the existing backend aggregation endpoint —
// this file never computes these numbers itself. ---

export interface CommercialPipeline {
  quotes_awaiting_response: number;
  quotes_accepted: number;
  quotes_accepted_value: string;
  contracts_awaiting_signature: number;
  contracts_signed: number;
  deposits_awaiting_payment: number;
  deposits_awaiting_value: string;
  deposits_collected: string;
  jobs_from_quotes: number;
  needs_attention: boolean;
}

export function getCommercialPipeline(token: string) {
  return request<CommercialPipeline>("/api/v1/finance/commercial-pipeline", { headers: authHeaders(token) });
}

// --- Contracts (Phase 30/32): the sales agreement between quote
// acceptance and payment. Internal attestation only — no third-party
// e-signature provider is integrated; never represented as one. Staff
// (authenticated) list/get/send below; the public customer view/sign/
// decline functions mirror the public quote pattern exactly — never send
// authHeaders there, the signed `token` query param IS the auth. ---

export interface Contract {
  id: string;
  contract_number: string;
  quote_id: string;
  customer_id: string;
  status: string;
  content: string;
  sent_at: string | null;
  viewed_at: string | null;
  decided_at: string | null;
  signer_name: string | null;
  signer_email: string | null;
  decline_reason: string | null;
  created_at: string;
}

export function listContracts(
  token: string,
  params: { status_filter?: string; quote_id?: string; customer_id?: string } = {}
) {
  const qs = new URLSearchParams(params as Record<string, string>);
  return request<{ contracts: Contract[] }>(`/api/v1/contracts?${qs.toString()}`, { headers: authHeaders(token) });
}

export function getContract(token: string, contractId: string) {
  return request<Contract>(`/api/v1/contracts/${contractId}`, { headers: authHeaders(token) });
}

export function sendContract(token: string, contractId: string) {
  return request<{ contract: Record<string, unknown>; view_url_path: string }>(
    `/api/v1/contracts/${contractId}/send`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function detectPendingContracts(token: string) {
  return request<{ expired_contract_ids: string[] }>(`/api/v1/contracts/detect-pending`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Public (unauthenticated) contract view/sign/decline. ---

export interface PublicContract {
  id: string;
  contract_number: string;
  status: string;
  content: string;
  sent_at: string | null;
  viewed_at: string | null;
  decided_at: string | null;
  signer_name: string | null;
}

export function getPublicContract(contractId: string, token: string) {
  const qs = new URLSearchParams({ token });
  return request<PublicContract>(`/api/v1/public/contracts/${contractId}?${qs.toString()}`);
}

export function signPublicContract(contractId: string, token: string, signerName: string, signerEmail?: string) {
  const qs = new URLSearchParams({ token });
  return request<PublicContract>(`/api/v1/public/contracts/${contractId}/sign?${qs.toString()}`, {
    method: "POST",
    body: JSON.stringify({ signer_name: signerName, signer_email: signerEmail ?? null }),
  });
}

export function declinePublicContract(contractId: string, token: string, reason?: string) {
  const qs = new URLSearchParams({ token });
  return request<PublicContract>(`/api/v1/public/contracts/${contractId}/decline?${qs.toString()}`, {
    method: "POST",
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

export interface Payment {
  id: string;
  customer_id: string;
  amount: string;
  status: string;
  payment_method: string | null;
  provider: string;
  external_id: string | null;
  received_at: string;
}

export function listPayments(token: string, customerId?: string) {
  const qs = customerId ? `?${new URLSearchParams({ customer_id: customerId }).toString()}` : "";
  return request<{ payments: Payment[] }>(`/api/v1/payments${qs}`, { headers: authHeaders(token) });
}

export function recordTestPayment(
  token: string,
  body: { customer_id: string; amount: string; allocations: { invoice_id: string; amount: string }[] }
) {
  return request<{ payment: Payment }>("/api/v1/payments/test-payment", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface AgingSummary {
  current: string;
  days_1_30: string;
  days_31_60: string;
  days_61_90: string;
  days_90_plus: string;
  total: string;
}

export function getARAging(token: string) {
  return request<AgingSummary>("/api/v1/ar/aging", { headers: authHeaders(token) });
}

export interface CollectionActionRow {
  id: string;
  invoice_id: string;
  invoice_number: string;
  action_type: string;
  scheduled_for: string;
  status: string;
  attempt: number;
}

export function listCollectionActions(token: string) {
  return request<{ collection_actions: CollectionActionRow[] }>("/api/v1/ar/collections", {
    headers: authHeaders(token),
  });
}

export function detectOverdueInvoices(token: string) {
  return request<{ newly_overdue_invoice_ids: string[] }>("/api/v1/ar/detect-overdue", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function executeDueCollections(token: string) {
  return request<{ executed_action_ids: string[] }>("/api/v1/ar/collections/execute-due", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface JobProfitability {
  job_id: string;
  job_number: string;
  title: string;
  estimated_revenue: string | null;
  estimated_cost: string | null;
  estimated_margin_pct: number | null;
  actual_revenue: string | null;
  actual_cost: string | null;
  actual_margin_pct: number | null;
  cost_breakdown: Record<string, string>;
}

export function listProfitability(token: string) {
  return request<{ jobs: JobProfitability[] }>("/api/v1/profitability", { headers: authHeaders(token) });
}

export function getJobProfitability(token: string, jobId: string) {
  return request<JobProfitability>(`/api/v1/profitability/jobs/${jobId}`, { headers: authHeaders(token) });
}

export interface JobCost {
  id: string;
  job_id: string;
  category: string;
  description: string | null;
  quantity: string;
  unit_cost: string;
  total_cost: string;
  source: string;
}

export function recordJobCost(
  token: string,
  body: { job_id: string; category: string; description?: string; quantity?: string; unit_cost: string }
) {
  return request<{ job_cost: Record<string, unknown> }>("/api/v1/job-costs", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listJobCosts(token: string, jobId: string) {
  const qs = new URLSearchParams({ job_id: jobId });
  return request<{ job_costs: JobCost[] }>(`/api/v1/job-costs?${qs.toString()}`, { headers: authHeaders(token) });
}

export function syncMaterialCosts(token: string, jobId: string) {
  const qs = new URLSearchParams({ job_id: jobId });
  return request<{ created: number }>(`/api/v1/job-costs/sync-materials?${qs.toString()}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface CashForecastWeek {
  week_start: string;
  inflow: string;
  outflow: string;
  net: string;
  projected_balance: string;
  items: { type: string; source: string; amount: string; confidence: string }[];
}

export interface CashForecastResult {
  forecast_id: string;
  generated_at: string;
  starting_cash: string | null;
  starting_cash_source: string;
  weeks: CashForecastWeek[];
}

export function generateCashForecast(token: string) {
  return request<CashForecastResult>("/api/v1/cash/forecast/generate", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface FinanceSummary {
  total_ar: string;
  overdue_invoice_count: number;
  pending_approval_invoice_count: number;
  draft_invoice_count: number;
  total_paid: string;
  open_finance_exception_count: number;
  needs_attention: boolean;
}

export function getFinanceSummary(token: string) {
  return request<FinanceSummary>("/api/v1/finance/summary", { headers: authHeaders(token) });
}

// --- Marketing ---

export interface MarketingSummary {
  campaign_count: number;
  marketing_spend: string;
  leads: number;
  total_leads: number;
  qualified_total: number;
  leads_by_source: Record<string, number>;
  unattributed_leads: number;
  qualified_leads: number;
  appointments_booked: number;
  jobs_won: number;
  revenue: string;
  collected_revenue: string;
  cac: string | null;
  cac_note: string | null;
  roas: string | null;
  roas_note: string | null;
  conversion_rate_pct: number | null;
  open_marketing_exception_count: number;
  needs_attention: boolean;
}

export function getMarketingSummary(token: string) {
  return request<MarketingSummary>("/api/v1/marketing/summary", { headers: authHeaders(token) });
}

export interface AdsProviderStatus {
  provider: string;
  status: string;
  detail: string;
}

export function getAdsProviderStatus(token: string) {
  return request<{ providers: AdsProviderStatus[] }>("/api/v1/marketing/ads-provider-status", {
    headers: authHeaders(token),
  });
}

export interface Campaign {
  id: string;
  name: string;
  channel: string;
  objective: string;
  status: string;
  monthly_budget: string | null;
  total_budget: string | null;
  start_date: string | null;
  end_date: string | null;
  external_provider: string | null;
}

export interface CampaignPerformance {
  spend: string;
  leads: number;
  qualified_leads: number;
  booked: number;
  jobs_created: number;
  jobs_closed: number;
  invoiced_count: number;
  revenue: string;
  collected_revenue: string;
  cac: string | null;
  cac_note: string | null;
  revenue_per_lead: string | null;
  roas: string | null;
  roas_note: string | null;
}

export function listCampaigns(token: string) {
  return request<{ campaigns: Campaign[] }>("/api/v1/marketing/campaigns", { headers: authHeaders(token) });
}

export function getCampaign(token: string, campaignId: string) {
  return request<Campaign & { performance: CampaignPerformance }>(`/api/v1/marketing/campaigns/${campaignId}`, {
    headers: authHeaders(token),
  });
}

export interface CampaignBudgetStatus {
  budget: string | null;
  spend_to_date: string;
  remaining: string | null;
  utilization_pct: number | null;
  alert: string | null;
}

export function getCampaignBudgetStatus(token: string, campaignId: string) {
  return request<CampaignBudgetStatus>(`/api/v1/marketing/campaigns/${campaignId}/budget`, {
    headers: authHeaders(token),
  });
}

export function createCampaign(
  token: string,
  body: { name: string; channel: string; objective?: string; total_budget?: string; monthly_budget?: string }
) {
  return request<{ campaign: Campaign }>("/api/v1/marketing/campaigns", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function setCampaignStatus(token: string, campaignId: string, status: string) {
  const qs = new URLSearchParams({ status });
  return request<{ campaign: Campaign }>(`/api/v1/marketing/campaigns/${campaignId}/status?${qs.toString()}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function recordCampaignSpend(
  token: string,
  campaignId: string,
  body: { channel: string; amount: string; spend_date: string; source?: string }
) {
  return request<{ spend_id: string; amount: string }>(`/api/v1/marketing/campaigns/${campaignId}/spend`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function detectMarketingExceptions(token: string) {
  return request<{ flagged_campaign_ids: string[] }>("/api/v1/marketing/campaigns/detect-exceptions", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface LeadAttribution {
  id: string;
  lead_id: string;
  campaign_id: string | null;
  source: string | null;
  medium: string | null;
  attribution_model: string;
}

export function attributeLead(
  token: string,
  body: {
    lead_id: string;
    campaign_id?: string;
    source?: string;
    medium?: string;
    landing_page?: string;
    referral_source?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_term?: string;
    utm_content?: string;
    click_id?: string;
    attribution_model?: string;
  }
) {
  return request<{ attribution: LeadAttribution }>("/api/v1/marketing/attribution/leads", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface MarketingContentItem {
  id: string;
  source_job_id: string | null;
  title: string;
  summary: string | null;
  status: string;
  ai_generated: boolean;
}

export function listContent(token: string, status?: string) {
  const qs = status ? `?${new URLSearchParams({ status }).toString()}` : "";
  return request<{ content: MarketingContentItem[] }>(`/api/v1/marketing/content${qs}`, { headers: authHeaders(token) });
}

export function getContent(token: string, contentId: string) {
  return request<MarketingContentItem & { variants: { id: string; channel: string; body_text: string | null; status: string }[] }>(
    `/api/v1/marketing/content/${contentId}`,
    { headers: authHeaders(token) }
  );
}

export function createContentIdea(token: string, title: string, summary?: string) {
  return request<{ content: MarketingContentItem }>("/api/v1/marketing/content/ideas", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ title, summary }),
  });
}

export function generateContentFromJob(token: string, jobId: string) {
  const qs = new URLSearchParams({ job_id: jobId });
  return request<{ content: MarketingContentItem }>(`/api/v1/marketing/content/generate-from-job?${qs.toString()}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function addContentVariant(token: string, contentId: string, channel: string, body_text?: string) {
  return request<{ variant: Record<string, unknown> }>(`/api/v1/marketing/content/${contentId}/variants`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ channel, body_text }),
  });
}

export function requestContentApproval(token: string, contentId: string) {
  return request<{ content: MarketingContentItem }>(`/api/v1/marketing/content/${contentId}/request-approval`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function approveContent(token: string, contentId: string) {
  return request<{ content: MarketingContentItem }>(`/api/v1/marketing/content/${contentId}/approve`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function rejectContent(token: string, contentId: string) {
  return request<{ content: MarketingContentItem }>(`/api/v1/marketing/content/${contentId}/reject`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function publishContentVariant(token: string, contentVariantId: string) {
  return request<{ publication_id: string; status: string; provider: string } | { status: string; approval_request_id: string }>(
    `/api/v1/marketing/content/variants/${contentVariantId}/publish`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface SEOPageSummary {
  id: string;
  service: string;
  location: string;
  status: string;
  title: string | null;
  url_slug: string | null;
  ai_generated: boolean;
}

export function listSEOPages(token: string) {
  return request<{ pages: SEOPageSummary[] }>("/api/v1/marketing/seo/pages", { headers: authHeaders(token) });
}

export function generateSEOPage(token: string, service: string, location: string) {
  return request<{ page: SEOPageSummary }>("/api/v1/marketing/seo/pages/generate", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ service, location }),
  });
}

export function publishSEOPage(token: string, pageId: string) {
  return request<{ page: SEOPageSummary } | { status: string; approval_request_id: string }>(
    `/api/v1/marketing/seo/pages/${pageId}/publish`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface SEOKeywordRow {
  id: string;
  keyword: string;
  target_location: string | null;
  search_volume: number | null;
  current_ranking: number | null;
  page_id: string | null;
}

export function listSEOKeywords(token: string) {
  return request<{ keywords: SEOKeywordRow[] }>("/api/v1/marketing/seo/keywords", { headers: authHeaders(token) });
}

export function recordSEOKeyword(
  token: string,
  body: { keyword: string; target_location?: string; page_id?: string; search_volume?: number; current_ranking?: number }
) {
  return request<{ keyword_id: string; keyword: string }>("/api/v1/marketing/seo/keywords", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function createSEOOpportunity(
  token: string,
  body: { service: string; location: string; rationale?: string; priority?: string }
) {
  return request<{ opportunity_id: string }>("/api/v1/marketing/seo/opportunities", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface LocalListingRow {
  id: string;
  business_name: string;
  city: string | null;
  state: string | null;
  provider: string | null;
}

export function listLocalListings(token: string) {
  return request<{ listings: LocalListingRow[] }>("/api/v1/marketing/seo/local/listings", {
    headers: authHeaders(token),
  });
}

export function createLocalListing(
  token: string,
  body: { business_name: string; address?: string; city?: string; state?: string }
) {
  return request<{ listing_id: string }>("/api/v1/marketing/seo/local/listings", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface LocalReviewRow {
  id: string;
  listing_id: string;
  rating: number;
  author: string | null;
  body: string | null;
  responded: boolean;
}

export function listLocalReviews(token: string, listingId?: string) {
  const qs = listingId ? `?${new URLSearchParams({ listing_id: listingId }).toString()}` : "";
  return request<{ reviews: LocalReviewRow[] }>(`/api/v1/marketing/seo/local/reviews${qs}`, {
    headers: authHeaders(token),
  });
}

export function recordLocalReview(
  token: string,
  body: { listing_id: string; rating: number; author?: string; body?: string; source?: string }
) {
  return request<{ review_id: string }>("/api/v1/marketing/seo/local/reviews", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function respondToLocalReview(token: string, reviewId: string, responseText: string) {
  const qs = new URLSearchParams({ response_text: responseText });
  return request<{ review_id: string } | { status: string; approval_request_id: string }>(
    `/api/v1/marketing/seo/local/reviews/${reviewId}/respond?${qs.toString()}`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface OutboundListRow {
  id: string;
  name: string;
  description: string | null;
}

export interface OutboundContactRow {
  id: string;
  list_id: string;
  company: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  source: string;
  enrichment_status: string;
  qualification_status: string;
}

export function listOutboundLists(token: string) {
  return request<{ lists: OutboundListRow[] }>("/api/v1/marketing/outbound/lists", { headers: authHeaders(token) });
}

export function createOutboundList(token: string, name: string, description?: string) {
  return request<{ list_id: string; name: string }>("/api/v1/marketing/outbound/lists", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ name, description }),
  });
}

export function listOutboundContacts(token: string, listId?: string) {
  const qs = listId ? `?${new URLSearchParams({ list_id: listId }).toString()}` : "";
  return request<{ contacts: OutboundContactRow[] }>(`/api/v1/marketing/outbound/contacts${qs}`, { headers: authHeaders(token) });
}

export function addOutboundContact(
  token: string,
  body: { list_id: string; company?: string; contact_name?: string; email?: string; phone?: string }
) {
  return request<{ contact_id: string }>("/api/v1/marketing/outbound/contacts", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface OutboundSequenceRow {
  id: string;
  name: string;
  status: string;
}

export function listOutboundSequences(token: string) {
  return request<{ sequences: OutboundSequenceRow[] }>("/api/v1/marketing/outbound/sequences", {
    headers: authHeaders(token),
  });
}

export function createOutboundSequence(token: string, name: string, description?: string) {
  return request<{ sequence_id: string }>("/api/v1/marketing/outbound/sequences", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ name, description }),
  });
}

export function addOutboundStep(
  token: string,
  sequenceId: string,
  body: { day_offset: number; channel?: string; subject?: string; body?: string; sort_order?: number }
) {
  return request<{ step_id: string }>(`/api/v1/marketing/outbound/sequences/${sequenceId}/steps`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function enrollOutboundContact(token: string, sequenceId: string, contactId: string) {
  return request<{ enrollment_id: string; status: string }>("/api/v1/marketing/outbound/enrollments", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ sequence_id: sequenceId, contact_id: contactId }),
  });
}

export function executeDueOutboundActivities(token: string) {
  return request<{ executed_activity_ids: string[] }>("/api/v1/marketing/outbound/activities/execute-due", {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Marketing nurture sequences (stale leads / unbooked qualified leads) ---

export interface NurtureSequenceRow {
  id: string;
  name: string;
  trigger_type: string;
  status: string;
}

export function listNurtureSequences(token: string) {
  return request<{ sequences: NurtureSequenceRow[] }>("/api/v1/marketing/nurture/sequences", {
    headers: authHeaders(token),
  });
}

export function createNurtureSequence(token: string, name: string, triggerType?: string) {
  return request<{ sequence_id: string }>("/api/v1/marketing/nurture/sequences", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ name, trigger_type: triggerType }),
  });
}

export function findStaleLeadCandidates(token: string) {
  return request<{ lead_ids: string[] }>("/api/v1/marketing/nurture/candidates/stale-leads", {
    headers: authHeaders(token),
  });
}

export function enrollLeadInNurture(token: string, sequenceId: string, leadId: string) {
  return request<{ enrollment_id: string; status: string }>("/api/v1/marketing/nurture/enrollments", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ sequence_id: sequenceId, lead_id: leadId }),
  });
}

export interface NurtureEnrollmentRow {
  id: string;
  sequence_id: string;
  lead_id: string;
  status: string;
}

export function listNurtureEnrollments(token: string) {
  return request<{ enrollments: NurtureEnrollmentRow[] }>("/api/v1/marketing/nurture/enrollments", {
    headers: authHeaders(token),
  });
}

export function executeDueNurtureActivities(token: string) {
  return request<{ executed_activity_ids: string[] }>("/api/v1/marketing/nurture/activities/execute-due", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface ReactivationCampaignRow {
  id: string;
  name: string;
  status: string;
}

export interface ReactivationCandidateRow {
  id: string;
  campaign_id: string;
  customer_id: string | null;
  lead_id: string | null;
  reason: string;
  score: number;
  status: string;
}

export function listReactivationCampaigns(token: string) {
  return request<{ campaigns: ReactivationCampaignRow[] }>("/api/v1/marketing/reactivation/campaigns", { headers: authHeaders(token) });
}

export function createReactivationCampaign(token: string, name: string, target_criteria?: string) {
  return request<{ campaign_id: string }>("/api/v1/marketing/reactivation/campaigns", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ name, target_criteria }),
  });
}

export function listReactivationCandidates(token: string, campaignId?: string) {
  const qs = campaignId ? `?${new URLSearchParams({ campaign_id: campaignId }).toString()}` : "";
  return request<{ candidates: ReactivationCandidateRow[] }>(`/api/v1/marketing/reactivation/candidates${qs}`, {
    headers: authHeaders(token),
  });
}

export function identifyInactiveCustomers(token: string, campaignId: string) {
  return request<{ candidate_ids: string[] }>(`/api/v1/marketing/reactivation/campaigns/${campaignId}/identify-inactive-customers`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function identifyUnbookedQualifiedLeads(token: string, campaignId: string) {
  return request<{ candidate_ids: string[] }>(
    `/api/v1/marketing/reactivation/campaigns/${campaignId}/identify-unbooked-qualified-leads`,
    { method: "POST", headers: authHeaders(token) }
  );
}

// --- Retention & Referral ---

export interface RetentionSummary {
  active_customers: number;
  repeat_customers: number;
  at_risk_customers: number;
  inactive_customers: number;
  retention_opportunities_open: number;
  upcoming_service_reminders: number;
  review_requests_sent: number;
  positive_feedback_count: number;
  negative_feedback_count: number;
  referral_leads: number;
  referral_conversions: number;
  referral_revenue: string;
  repeat_customer_revenue: string;
  open_retention_exception_count: number;
  needs_attention: boolean;
}

export function getRetentionSummary(token: string) {
  return request<RetentionSummary>("/api/v1/retention/summary", { headers: authHeaders(token) });
}

export interface RetentionAnalytics {
  retention_rate: number | null;
  retention_rate_note: string;
  repeat_customer_rate: number | null;
  repeat_customer_rate_note: string;
  customer_reactivation_rate: number | null;
  customer_reactivation_rate_note: string;
  average_customer_value: string | null;
  average_customer_value_note: string;
  referral_conversion_rate: number | null;
  referral_conversion_rate_note: string;
  referral_revenue: string;
  revenue_from_repeat_customers: string;
  revenue_from_referrals: string;
}

export function getRetentionAnalytics(token: string) {
  return request<RetentionAnalytics>("/api/v1/retention/analytics", { headers: authHeaders(token) });
}

export interface CustomerHealth {
  lifecycle_state: string;
  total_jobs: number;
  completed_jobs: number;
  cancelled_jobs: number;
  total_invoiced: string;
  total_collected: string;
  open_balance: string;
  last_completed_job_at: string | null;
  last_service_type: string | null;
  average_days_between_jobs: number | null;
  last_review_request_at: string | null;
  last_referral_at: string | null;
}

export function getCustomerHealth(token: string, customerId: string) {
  return request<CustomerHealth>(`/api/v1/retention/customers/${customerId}/health`, { headers: authHeaders(token) });
}

export interface RetentionOpportunityRow {
  id: string;
  customer_id: string;
  type: string;
  reason: string;
  detected_at: string;
  priority: string;
  status: string;
  source_event: string | null;
  recommended_action: string | null;
}

export function listRetentionOpportunities(token: string, status?: string, customerId?: string) {
  const params: Record<string, string> = {};
  if (status) params.status = status;
  if (customerId) params.customer_id = customerId;
  const qs = Object.keys(params).length ? `?${new URLSearchParams(params).toString()}` : "";
  return request<{ opportunities: RetentionOpportunityRow[] }>(`/api/v1/retention/opportunities${qs}`, { headers: authHeaders(token) });
}

export function updateOpportunityStatus(token: string, opportunityId: string, status: string) {
  const qs = new URLSearchParams({ status });
  return request<{ opportunity_id: string; status: string }>(`/api/v1/retention/opportunities/${opportunityId}/status?${qs.toString()}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface RiskSignalRow {
  id: string;
  customer_id: string;
  signal_type: string;
  severity: string;
  description: string;
  detected_at: string;
  resolved: boolean;
}

export interface AdvocateCandidateRow {
  id: string;
  customer_id: string;
  reason: string;
  signals: string[];
  priority: string;
  status: string;
  identified_at: string;
}

export function listRiskSignals(token: string, resolved: boolean = false) {
  const qs = new URLSearchParams({ resolved: String(resolved) });
  return request<{ risk_signals: RiskSignalRow[] }>(`/api/v1/retention/risk-signals?${qs.toString()}`, {
    headers: authHeaders(token),
  });
}

export function listAdvocateCandidates(token: string, status?: string) {
  const qs = status ? `?${new URLSearchParams({ status }).toString()}` : "";
  return request<{ advocate_candidates: AdvocateCandidateRow[] }>(`/api/v1/retention/advocate-candidates${qs}`, {
    headers: authHeaders(token),
  });
}

export function detectAtRisk(token: string) {
  return request<{ changed_customer_ids: string[] }>(`/api/v1/retention/detect-at-risk`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function detectPaymentRisk(token: string) {
  return request<{ flagged_customer_ids: string[] }>(`/api/v1/retention/detect-payment-risk`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function detectAdvocates(token: string) {
  return request<{ candidate_customer_ids: string[] }>(`/api/v1/retention/detect-advocates`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface ServiceReminderRow {
  id: string;
  customer_id: string;
  source_job_id: string | null;
  service_type: string | null;
  reminder_date: string;
  reason: string | null;
  status: string;
}

export function listServiceReminders(token: string, customerId?: string) {
  const qs = customerId ? `?${new URLSearchParams({ customer_id: customerId }).toString()}` : "";
  return request<{ reminders: ServiceReminderRow[] }>(`/api/v1/retention/reminders${qs}`, { headers: authHeaders(token) });
}

export function markDueReminders(token: string) {
  return request<{ due_reminder_ids: string[] }>("/api/v1/retention/reminders/mark-due", { method: "POST", headers: authHeaders(token) });
}

export function updateReminderStatus(token: string, reminderId: string, status: string) {
  const qs = new URLSearchParams({ status });
  return request<{ reminder_id: string; status: string }>(`/api/v1/retention/reminders/${reminderId}/status?${qs.toString()}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface ReviewRequestRow {
  id: string;
  customer_id: string;
  job_id: string | null;
  channel: string;
  status: string;
  requested_at: string | null;
}

export interface FeedbackRow {
  id: string;
  customer_id: string;
  job_id: string | null;
  rating: number | null;
  sentiment: string | null;
  comment: string | null;
  received_at: string;
  // null = never asked, false = declined, true = explicitly granted —
  // never inferred; see retention.record_review_consent.
  consent_to_use_publicly: boolean | null;
}

export function listReviewRequests(token: string, customerId?: string) {
  const qs = customerId ? `?${new URLSearchParams({ customer_id: customerId }).toString()}` : "";
  return request<{ review_requests: ReviewRequestRow[] }>(`/api/v1/retention/reviews/requests${qs}`, { headers: authHeaders(token) });
}

export function sendReviewRequest(token: string, reviewRequestId: string) {
  return request<{ review_request_id: string; status: string; channel: string } | { status: string; approval_request_id: string }>(
    `/api/v1/retention/reviews/requests/${reviewRequestId}/send`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function listFeedback(token: string, sentiment?: string, customerId?: string) {
  const params: Record<string, string> = {};
  if (sentiment) params.sentiment = sentiment;
  if (customerId) params.customer_id = customerId;
  const qs = Object.keys(params).length ? `?${new URLSearchParams(params).toString()}` : "";
  return request<{ feedback: FeedbackRow[] }>(`/api/v1/retention/reviews/feedback${qs}`, { headers: authHeaders(token) });
}

export function recordFeedback(token: string, body: { customer_id: string; job_id?: string; rating?: number; comment?: string }) {
  return request<{ feedback_id: string; sentiment: string | null }>("/api/v1/retention/reviews/feedback", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

// A human recording a fact confirmed with the customer directly (never
// inferred, never AI-settable — see retention.record_review_consent).
export function recordReviewConsent(token: string, feedbackId: string, consent: boolean) {
  return request<{ feedback_id: string; consent_to_use_publicly: boolean | null }>(
    `/api/v1/retention/reviews/feedback/${feedbackId}/consent`,
    { method: "POST", headers: authHeaders(token), body: JSON.stringify({ consent }) }
  );
}

// Only succeeds server-side when the review is both eligible (real rating
// bar) and consented (real, human-recorded consent) — APPROVAL_REQUIRED
// by policy, so a real ApprovalRequest is created, not immediate content.
export function createContentFromReview(token: string, feedbackId: string) {
  return request<{ content: Record<string, unknown> } | { status: string; approval_request_id: string }>(
    `/api/v1/retention/reviews/feedback/${feedbackId}/create-content`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface ReferralProgramRow {
  id: string;
  name: string;
  campaign_id: string;
  reward_type: string;
  reward_amount: string | null;
  status: string;
}

export interface ReferralRow {
  id: string;
  program_id: string;
  referrer_customer_id: string;
  lead_id: string | null;
  referred_customer_id: string | null;
  status: string;
  revenue_amount: string | null;
  collected_amount: string | null;
}

export interface ReferralRewardRow {
  id: string;
  referral_id: string;
  customer_id: string;
  amount: string;
  status: string;
}

export function listReferralPrograms(token: string) {
  return request<{ programs: ReferralProgramRow[] }>("/api/v1/retention/referrals/programs", { headers: authHeaders(token) });
}

export function createReferralProgram(token: string, body: { name: string; reward_type?: string; reward_amount?: string }) {
  return request<{ program_id: string; campaign_id: string }>("/api/v1/retention/referrals/programs", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function getOrCreateReferralCode(token: string, programId: string, customerId: string) {
  return request<{ code_id: string; code: string }>("/api/v1/retention/referrals/codes", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ program_id: programId, customer_id: customerId }),
  });
}

export function listReferrals(token: string) {
  return request<{ referrals: ReferralRow[] }>("/api/v1/retention/referrals", { headers: authHeaders(token) });
}

export function createReferral(token: string, referralCodeId: string) {
  return request<{ referral_id: string; status: string }>("/api/v1/retention/referrals", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ referral_code_id: referralCodeId }),
  });
}

export function convertReferralToLead(token: string, referralId: string, body: { name: string; phone?: string; email?: string; service_requested?: string }) {
  return request<{ referral_id: string; status: string }>(`/api/v1/retention/referrals/${referralId}/convert-to-lead`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listReferralRewards(token: string) {
  return request<{ rewards: ReferralRewardRow[] }>("/api/v1/retention/referrals/rewards", { headers: authHeaders(token) });
}

export function approveReferralReward(token: string, rewardId: string) {
  return request<{ reward_id: string; status: string }>(`/api/v1/retention/referrals/rewards/${rewardId}/approve`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function rejectReferralReward(token: string, rewardId: string) {
  return request<{ reward_id: string; status: string }>(`/api/v1/retention/referrals/rewards/${rewardId}/reject`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function issueReferralReward(token: string, rewardId: string) {
  return request<{ reward_id: string; status: string }>(`/api/v1/retention/referrals/rewards/${rewardId}/issue`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Retention campaigns (win-back / post-job follow-up / VIP / etc.) ---

export interface RetentionCampaignRow {
  id: string;
  name: string;
  type: string;
  status: string;
}

export function listRetentionCampaigns(token: string) {
  return request<{ campaigns: RetentionCampaignRow[] }>("/api/v1/retention/campaigns", {
    headers: authHeaders(token),
  });
}

export function createRetentionCampaign(token: string, name: string, type: string) {
  return request<{ campaign_id: string; status: string }>("/api/v1/retention/campaigns", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ name, type }),
  });
}

export function setRetentionCampaignStatus(token: string, campaignId: string, status: string) {
  const qs = new URLSearchParams({ status });
  return request<{ campaign_id: string; status: string }>(
    `/api/v1/retention/campaigns/${campaignId}/status?${qs.toString()}`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function enrollCustomerInRetentionCampaign(token: string, campaignId: string, customerId: string) {
  const qs = new URLSearchParams({ customer_id: customerId });
  return request<{ enrollment_id: string; status: string }>(
    `/api/v1/retention/campaigns/${campaignId}/enroll?${qs.toString()}`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function executeDueRetentionActivities(token: string) {
  return request<{ executed_activity_ids: string[] }>("/api/v1/retention/campaigns/activities/execute-due", {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Phase 8: Event Worker admin ---

export interface EventRow {
  event_id: string;
  event_type: string;
  status: string;
  retry_count: number;
  entity_type: string | null;
  entity_id: string | null;
  created_at: string;
}

export interface ProcessingAttemptRow {
  handler_name: string;
  status: string;
  attempts: number;
  last_error: string | null;
  last_attempt_at: string | null;
  processed_at: string | null;
}

export interface EventDetail {
  event_id: string;
  event_type: string;
  status: string;
  retry_count: number;
  payload: Record<string, unknown>;
  created_at: string;
  attempts: ProcessingAttemptRow[];
}

export interface DeadLetterRow {
  dead_letter_id: string;
  event_id: string;
  event_type: string;
  handler_name: string;
  reason: string;
  replayed: boolean;
  replayed_at: string | null;
  created_at: string;
}

export interface EventWorkerMetrics {
  events_processed: number;
  events_failed: number;
  events_retried: number;
  events_dead_lettered: number;
  events_deduplicated: number;
  ticks: number;
  started_at: string | null;
  last_tick_at: string | null;
  last_tick_duration_ms: number | null;
  per_event_type: Record<string, Record<string, number>>;
}

export function listEvents(token: string, statusFilter?: string) {
  const qs = statusFilter ? `?${new URLSearchParams({ status_filter: statusFilter }).toString()}` : "";
  return request<{ events: EventRow[] }>(`/api/v1/events${qs}`, { headers: authHeaders(token) });
}

export function getEventDetail(token: string, eventId: string) {
  return request<EventDetail>(`/api/v1/events/${eventId}/detail`, { headers: authHeaders(token) });
}

export function listDeadLetters(token: string, includeReplayed = false) {
  const qs = `?${new URLSearchParams({ include_replayed: String(includeReplayed) }).toString()}`;
  return request<{ dead_letters: DeadLetterRow[] }>(`/api/v1/events/dead-letters${qs}`, { headers: authHeaders(token) });
}

export function replayDeadLetter(token: string, deadLetterId: string) {
  return request<{ dead_letter_id: string; event_id: string; handler_name: string; result: string }>(
    `/api/v1/events/dead-letters/${deadLetterId}/replay`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function getEventWorkerMetrics(token: string) {
  return request<EventWorkerMetrics>("/api/v1/events/metrics", { headers: authHeaders(token) });
}

// --- Phase 8: Morning Brief ---

export interface MorningBriefInsightRow {
  insight_id: string;
  category: string;
  priority: string;
  summary: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
}

export interface MorningBriefRecommendationRow {
  recommendation_id: string;
  what: string;
  why: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  next_action: string;
  executable: boolean;
  status: string;
  approval_request_id: string | null;
}

export interface MorningBriefData {
  brief_id: string | null;
  brief_date: string | null;
  generated_at: string | null;
  mode: string | null;
  generated_by: string | null;
  headline: string | null;
  ai_provider: string | null;
  ai_model: string | null;
  insights: MorningBriefInsightRow[];
  recommendations: MorningBriefRecommendationRow[];
}

export interface MorningBriefSettings {
  enabled: boolean;
  local_time: string;
  timezone: string;
}

export function getLatestMorningBrief(token: string) {
  return request<MorningBriefData>("/api/v1/morning-brief/latest", { headers: authHeaders(token) });
}

export function generateMorningBrief(token: string) {
  return request<{ brief_id: string; headline: string; mode: string }>("/api/v1/morning-brief/generate", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function executeRecommendation(token: string, recommendationId: string) {
  return request<{
    recommendation_id: string;
    status: string;
    tool_result: Record<string, unknown> | null;
    approval_request_id: string | null;
  }>(`/api/v1/morning-brief/recommendations/${recommendationId}/execute`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function dismissRecommendation(token: string, recommendationId: string) {
  return request<{ recommendation_id: string; status: string }>(
    `/api/v1/morning-brief/recommendations/${recommendationId}/dismiss`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export function getMorningBriefSettings(token: string) {
  return request<MorningBriefSettings>("/api/v1/morning-brief/settings", { headers: authHeaders(token) });
}

export function updateMorningBriefSettings(token: string, settings: MorningBriefSettings) {
  return request<MorningBriefSettings>("/api/v1/morning-brief/settings", {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(settings),
  });
}

// --- Phase 9: Approval orchestration ---

export interface ApprovalRow {
  id: string;
  tool_name: string;
  action_type: string;
  reason: string;
  status: string;
  execution_status: string;
  requested_by_type: string;
  created_at: string;
  decided_at: string | null;
  executed_at: string | null;
}

export interface ApprovalDetail {
  approval_request_id: string;
  tenant_id: string;
  tool_name: string;
  action_type: string;
  reason: string;
  tool_input: Record<string, unknown>;
  status: string;
  requested_by_type: string;
  requested_by_id: string | null;
  decided_by: string | null;
  decision_note: string | null;
  execution_status: string;
  execution_result: Record<string, unknown> | null;
  execution_error: string | null;
  execution_attempts: number;
  created_at: string;
  decided_at: string | null;
  executed_at: string | null;
}

export function listApprovals(token: string, status?: string) {
  const qs = status ? `?${new URLSearchParams({ status_filter: status }).toString()}` : "";
  return request<{ approvals: ApprovalRow[] }>(`/api/v1/approvals${qs}`, { headers: authHeaders(token) });
}

export function getApprovalDetail(token: string, approvalId: string) {
  return request<ApprovalDetail>(`/api/v1/approvals/${approvalId}`, { headers: authHeaders(token) });
}

export function approveApproval(token: string, approvalId: string, decisionNote?: string) {
  return request<ApprovalDetail>(`/api/v1/approvals/${approvalId}/approve`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ decision_note: decisionNote ?? null }),
  });
}

export function rejectApproval(token: string, approvalId: string, decisionNote?: string) {
  return request<ApprovalDetail>(`/api/v1/approvals/${approvalId}/reject`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ decision_note: decisionNote ?? null }),
  });
}

export function retryApprovalExecution(token: string, approvalId: string) {
  return request<ApprovalDetail>(`/api/v1/approvals/${approvalId}/retry`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Phase 9: AI activity (reuses AuditLog, no second audit store) ---

export interface AIActivityRow {
  id: string;
  actor_type: string;
  actor_id: string | null;
  action: string;
  tool: string | null;
  entity_type: string | null;
  entity_id: string | null;
  result: string;
  approval_id: string | null;
  created_at: string;
}

export function listAIActivity(token: string, limit = 100) {
  const qs = `?${new URLSearchParams({ limit: String(limit) }).toString()}`;
  return request<{ rows: AIActivityRow[] }>(`/api/v1/ai-activity${qs}`, { headers: authHeaders(token) });
}

// --- Phase 10A: per-tenant automation policy ---

export interface PolicyRow {
  tool_name: string;
  default_policy: string;
  current_policy: string;
  has_override: boolean;
  system_blocked: boolean;
  configured_by: string | null;
  updated_at: string | null;
  version: number;
}

export function listAutomationPolicies(token: string) {
  return request<{ policies: PolicyRow[] }>("/api/v1/automation/policies", { headers: authHeaders(token) });
}

export function setAutomationPolicy(token: string, toolName: string, policy: string) {
  return request<PolicyRow>(`/api/v1/automation/policies/${encodeURIComponent(toolName)}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ policy }),
  });
}

export function resetAutomationPolicy(token: string, toolName: string) {
  return request<PolicyRow>("/api/v1/automation/policies/reset", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ tool_name: toolName }),
  });
}

// --- Phase 10B: notifications ---

export interface NotificationRow {
  id: string;
  type: string;
  priority: string;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  status: string;
  read_at: string | null;
  created_at: string;
}

export function listNotifications(token: string, unreadOnly = false, limit = 50) {
  const qs = `?${new URLSearchParams({ unread_only: String(unreadOnly), limit: String(limit) }).toString()}`;
  return request<{ notifications: NotificationRow[] }>(`/api/v1/notifications${qs}`, {
    headers: authHeaders(token),
  });
}

export function getUnreadNotificationCount(token: string) {
  return request<{ unread_count: number }>("/api/v1/notifications/unread-count", { headers: authHeaders(token) });
}

export function markNotificationRead(token: string, id: string) {
  return request<NotificationRow>(`/api/v1/notifications/${id}/read`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function markAllNotificationsRead(token: string) {
  return request<{ marked_count: number }>("/api/v1/notifications/read-all", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function dismissNotification(token: string, id: string) {
  return request<NotificationRow>(`/api/v1/notifications/${id}/dismiss`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface NotificationPreferenceRow {
  type: string;
  channel: string;
  enabled: boolean;
}

export function getNotificationPreferences(token: string) {
  return request<{ preferences: NotificationPreferenceRow[] }>("/api/v1/notifications/preferences", {
    headers: authHeaders(token),
  });
}

export function setNotificationPreference(token: string, type: string, channel: string, enabled: boolean) {
  return request<NotificationPreferenceRow>("/api/v1/notifications/preferences", {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ type, channel, enabled }),
  });
}

// --- Integration connection status (used by the Automation Settings page
// to show Email/SMS as honestly NOT_CONNECTED when no real credentials
// exist — never fabricated) ---

export interface IntegrationStatusRow {
  provider: string;
  status: string;
  detail: string;
}

export function listIntegrationStatus(token: string) {
  return request<IntegrationStatusRow[]>("/api/v1/integrations", { headers: authHeaders(token) });
}

// --- Phase 12D: tenant-scoped integration connections (for providers
// where each tenant has their OWN external account — QuickBooks, Google
// Calendar, etc. — distinct from the platform-level providers above) ---

export interface IntegrationConnectionRow {
  provider: string;
  status: string;
  external_account_id: string | null;
  scopes: string | null;
  last_verified_at: string | null;
  last_error: string | null;
}

export function listIntegrationConnections(token: string) {
  return request<IntegrationConnectionRow[]>("/api/v1/integrations/connections", {
    headers: authHeaders(token),
  });
}

export function connectIntegration(
  token: string,
  provider: string,
  credential: Record<string, string>
) {
  return request<IntegrationConnectionRow>(`/api/v1/integrations/connections/${provider}/connect`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ credential }),
  });
}

export function verifyIntegrationConnection(token: string, provider: string) {
  return request<IntegrationConnectionRow>(`/api/v1/integrations/connections/${provider}/verify`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function disconnectIntegration(token: string, provider: string) {
  return request<IntegrationConnectionRow>(`/api/v1/integrations/connections/${provider}/disconnect`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface QuickBooksImportResult {
  customers_created: number;
  customers_matched: number;
  invoices_created: number;
  invoices_skipped: number;
  invoice_results: { quickbooks_invoice_id: string; status: string; invoice_id: string | null; reason: string | null }[];
}

export function importFromQuickBooks(token: string, maxRecords = 300) {
  return request<QuickBooksImportResult>("/api/v1/integrations/quickbooks/import", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ max_records: maxRecords }),
  });
}

// --- Phase 13: QuickBooks Online OAuth2 connect flow. Distinct from the
// generic connect() above (that's for a credential the caller already
// has in hand, like Stripe's secret key) — QuickBooks requires a real
// browser redirect through Intuit's own consent page, so the frontend
// only ever asks the backend for that real URL and sends the browser
// there; the backend's own callback (never called from the frontend
// directly) does the actual token exchange. ---

export function getQuickBooksAuthorizeUrl(token: string) {
  return request<{ authorization_url: string }>("/api/v1/integrations/quickbooks/authorize", {
    headers: authHeaders(token),
  });
}

// --- Phase 14: Google Calendar OAuth2 connect flow + appointment sync.
// Same shape as the QuickBooks flow above (real browser redirect through
// Google's own consent page; the backend's callback does the token
// exchange server-side, the frontend never sees a Google credential). ---

export function getGoogleCalendarAuthorizeUrl(token: string) {
  return request<{ authorization_url: string }>("/api/v1/integrations/google-calendar/authorize", {
    headers: authHeaders(token),
  });
}

export interface GoogleCalendarEntry {
  id: string;
  summary: string | null;
  primary: boolean;
  time_zone: string | null;
}

export function listGoogleCalendars(token: string) {
  return request<{ calendars: GoogleCalendarEntry[] }>("/api/v1/calendar/google/calendars", {
    headers: authHeaders(token),
  });
}

export function syncAppointmentToGoogle(token: string, appointmentId: string, calendarId = "primary") {
  const qs = new URLSearchParams({ calendar_id: calendarId });
  return request<{ action: string; google_event_id: string | null }>(
    `/api/v1/calendar/google/appointments/${appointmentId}/sync?${qs.toString()}`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface GoogleCalendarImportResult {
  appointments_created: number;
  appointments_skipped: number;
  results: { google_event_id: string; status: string; appointment_id: string | null; reason: string | null }[];
}

export function importFromGoogleCalendar(
  token: string,
  params: { calendar_id?: string; time_min: string; time_max: string; max_records?: number }
) {
  return request<GoogleCalendarImportResult>("/api/v1/calendar/google/import", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({
      calendar_id: params.calendar_id ?? "primary",
      time_min: params.time_min,
      time_max: params.time_max,
      max_records: params.max_records ?? 300,
    }),
  });
}

export interface AutonomyStats {
  date: string;
  automatic: number;
  approval_required: number;
  blocked: number;
  failed: number;
  total: number;
}

export function getAutonomyStats(token: string) {
  return request<AutonomyStats>("/api/v1/automation/autonomy-stats", { headers: authHeaders(token) });
}

// --- Phase 12: the Company-OS Knowledge Layer ---

export interface KnowledgeFileRow {
  path: string;
  content: string;
  updated_by: string | null;
  updated_at: string;
}

export function listKnowledgeFiles(token: string, prefix?: string) {
  const qs = prefix ? `?${new URLSearchParams({ prefix }).toString()}` : "";
  return request<{ files: KnowledgeFileRow[] }>(`/api/v1/knowledge/files${qs}`, { headers: authHeaders(token) });
}

export function getKnowledgeFile(token: string, path: string) {
  return request<KnowledgeFileRow>(`/api/v1/knowledge/files/${path}`, { headers: authHeaders(token) });
}

export function setKnowledgeFile(token: string, path: string, content: string) {
  return request<KnowledgeFileRow>(`/api/v1/knowledge/files/${path}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ content }),
  });
}

export function deleteKnowledgeFile(token: string, path: string) {
  return request<{ deleted: boolean }>(`/api/v1/knowledge/files/${path}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}

export function indexKnowledgeFile(token: string, path: string) {
  return request<{ file_path: string; status: string; chunk_count: number }>(
    `/api/v1/knowledge/files/${path}/index`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface KnowledgeSearchResultRow {
  file_path: string;
  chunk_index: number;
  content: string;
  score: number;
}

export interface KnowledgeSearchResponse {
  results: KnowledgeSearchResultRow[];
  available: boolean;
  error_detail: string | null;
}

export function searchKnowledge(token: string, query: string) {
  return request<KnowledgeSearchResponse>(`/api/v1/knowledge/search`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ query }),
  });
}

export interface KnowledgeAskCitation {
  file_path: string;
  chunk_index: number;
  score: number;
}

export interface KnowledgeAskResponse {
  available: boolean;
  answer: string | null;
  answered_from_excerpts: boolean | null;
  sources: string[] | null;
  citations: KnowledgeAskCitation[] | null;
  error_detail: string | null;
}

export function askKnowledge(token: string, question: string) {
  return request<KnowledgeAskResponse>(`/api/v1/knowledge/ask`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ question }),
  });
}

export interface VoiceSettings {
  enabled: boolean;
  greeting: string;
  business_hours_note: string | null;
  voice_name: string | null;
  updated_at: string;
  stt_provider: string;
  tts_provider: string;
}

export function getVoiceSettings(token: string) {
  return request<VoiceSettings>(`/api/v1/voice/settings`, { headers: authHeaders(token) });
}

export function updateVoiceSettings(
  token: string,
  body: Partial<Pick<VoiceSettings, "enabled" | "greeting" | "business_hours_note" | "voice_name">>
) {
  return request<VoiceSettings>(`/api/v1/voice/settings`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export interface VoiceCallRow {
  id: string;
  provider: string;
  external_call_id: string;
  direction: string;
  caller_number: string | null;
  status: string;
  outcome: string | null;
  started_at: string;
  ended_at: string | null;
  customer_id: string | null;
  lead_id: string | null;
  appointment_id: string | null;
  handoff_requested: boolean;
  handoff_reason: string | null;
  failure_reason: string | null;
  transcript: { role: string; text: string }[];
  booking: {
    state: string | null;
    service_type: string | null;
    service_summary: string | null;
    selected_slot: { start_time: string; end_time: string; label: string } | null;
  } | null;
  latency_ms: { conversation_ms: number | null; tts_ms: number | null; total_ms: number | null }[];
}

export function listVoiceCalls(token: string) {
  return request<{ calls: VoiceCallRow[] }>(`/api/v1/voice/calls`, { headers: authHeaders(token) });
}

export function getVoiceCall(token: string, callId: string) {
  return request<VoiceCallRow>(`/api/v1/voice/calls/${callId}`, { headers: authHeaders(token) });
}

// --- Automation Engine ---

export interface AutomationStep {
  action: string;
  params: Record<string, unknown>;
}

export interface ConditionNode {
  field?: string;
  op?: string;
  value?: unknown;
  and?: ConditionNode[];
  or?: ConditionNode[];
  not?: ConditionNode;
}

export interface AutomationRow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  published_version_id: string | null;
  created_at: string;
  next_scheduled_run?: string | null;
}

export interface AutomationVersionRow {
  id: string;
  automation_id: string;
  version_number: number;
  trigger_type: string;
  trigger_config: Record<string, unknown>;
  condition: ConditionNode | null;
  steps: AutomationStep[];
  created_at: string;
}

export interface AutomationExecutionStepRow {
  id: string;
  step_index: number;
  action: string;
  status: string;
  result: Record<string, unknown> | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface AutomationExecutionRow {
  id: string;
  automation_id: string;
  automation_version_id: string;
  trigger_type: string;
  status: string;
  current_step_index: number;
  context: Record<string, unknown>;
  error: string | null;
  retry_count: number;
  temporal_workflow_id: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export interface AutomationExecutionDetail extends AutomationExecutionRow {
  steps: AutomationExecutionStepRow[];
}

export interface AutomationSummary {
  automations_total: number;
  automations_enabled: number;
  automations_scheduled: number;
  executions_running: number;
  executions_failed: number;
  executions_completed_today: number;
  pending_approvals: number;
}

export function getAutomationSummary(token: string) {
  return request<AutomationSummary>(`/api/v1/automations/summary`, { headers: authHeaders(token) });
}

// Phase 26: the Owner Attention Queue — one deterministic, prioritized
// list of everything across the business that deserves the owner's
// attention right now, built entirely from existing domain tables.
export interface AttentionItem {
  category: string;
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  score: number;
  title: string;
  reason: string;
  entity_type: string;
  entity_id: string;
  link: string;
  age_days: number | null;
  monetary_value: string | null;
}

export interface AttentionQueue {
  items: AttentionItem[];
  critical_count: number;
  high_count: number;
}

export function getAttentionQueue(token: string) {
  return request<AttentionQueue>(`/api/v1/dashboard/attention`, { headers: authHeaders(token) });
}

export interface AiHealth {
  provider_configured: boolean;
  provider_name: string;
  invocations_24h: number;
  invocations_24h_succeeded: number;
  invocations_24h_failed: number;
}

export function getAiHealth(token: string) {
  return request<AiHealth>(`/api/v1/dashboard/ai-health`, { headers: authHeaders(token) });
}

// --- AI kill switch — an org-wide emergency control (OWNER only to set,
// enforced for real in ToolRegistry.execute() for every non-human actor). ---

export interface KillSwitchStatus {
  ai_paused: boolean;
  ai_paused_at: string | null;
  ai_paused_by: string | null;
}

export function getKillSwitchStatus(token: string) {
  return request<KillSwitchStatus>("/api/v1/organization/kill-switch", { headers: authHeaders(token) });
}

export function setKillSwitch(token: string, active: boolean) {
  return request<KillSwitchStatus>("/api/v1/organization/kill-switch", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ active }),
  });
}

// Phase 27: the Owner Activity Feed — read-only, human-readable business
// history aggregated from existing persisted sources.
export interface ActivityItem {
  id: string;
  timestamp: string;
  activity_type: string;
  category: string;
  title: string;
  description: string;
  severity: "INFO" | "WARNING" | "ERROR";
  actor_type: string;
  actor_name: string | null;
  entity_type: string | null;
  entity_id: string | null;
  entity_label: string | null;
  link: string | null;
  status: string | null;
  metadata: Record<string, unknown> | null;
}

export interface ActivityFeed {
  items: ActivityItem[];
  total: number;
  page: number;
  page_size: number;
}

export function getActivityFeed(token: string, opts?: { page?: number; pageSize?: number; category?: string }) {
  const params = new URLSearchParams();
  if (opts?.page) params.set("page", String(opts.page));
  if (opts?.pageSize) params.set("page_size", String(opts.pageSize));
  if (opts?.category) params.set("category", opts.category);
  const qs = params.toString();
  return request<ActivityFeed>(`/api/v1/dashboard/activity${qs ? `?${qs}` : ""}`, { headers: authHeaders(token) });
}

export function listAutomations(token: string) {
  return request<{ automations: AutomationRow[] }>(`/api/v1/automations`, { headers: authHeaders(token) });
}

export function getAutomation(token: string, automationId: string) {
  return request<AutomationRow>(`/api/v1/automations/${automationId}`, { headers: authHeaders(token) });
}

export function listAutomationVersions(token: string, automationId: string) {
  return request<{ versions: AutomationVersionRow[] }>(`/api/v1/automations/${automationId}/versions`, {
    headers: authHeaders(token),
  });
}

export function createAutomation(
  token: string,
  body: {
    name: string;
    description?: string | null;
    trigger_type: string;
    trigger_config: Record<string, unknown>;
    condition: ConditionNode | null;
    steps: AutomationStep[];
  }
) {
  return request<AutomationRow>(`/api/v1/automations`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function updateAutomation(
  token: string,
  automationId: string,
  body: {
    trigger_type: string;
    trigger_config: Record<string, unknown>;
    condition: ConditionNode | null;
    steps: AutomationStep[];
  }
) {
  return request<AutomationVersionRow>(`/api/v1/automations/${automationId}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function publishAutomation(token: string, automationId: string) {
  return request<AutomationRow>(`/api/v1/automations/${automationId}/publish`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function setAutomationEnabled(token: string, automationId: string, enabled: boolean) {
  return request<AutomationRow>(`/api/v1/automations/${automationId}/enabled`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ enabled }),
  });
}

export function triggerAutomation(token: string, automationId: string, context: Record<string, unknown> = {}) {
  return request<AutomationExecutionRow | { deduplicated: true }>(`/api/v1/automations/${automationId}/trigger`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ context }),
  });
}

export function listAutomationExecutions(token: string, automationId: string) {
  return request<{ executions: AutomationExecutionRow[] }>(`/api/v1/automations/${automationId}/executions`, {
    headers: authHeaders(token),
  });
}

export function getAutomationExecution(token: string, executionId: string) {
  return request<AutomationExecutionDetail>(`/api/v1/automations/executions/${executionId}`, {
    headers: authHeaders(token),
  });
}

export function getAutomationTimezone(token: string) {
  return request<{ timezone: string }>(`/api/v1/automations/timezone`, { headers: authHeaders(token) });
}

export function setAutomationTimezone(token: string, tz: string) {
  return request<{ timezone: string }>(`/api/v1/automations/timezone`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ timezone: tz }),
  });
}

export function dispatchScheduledTick(token: string) {
  return request<{ dispatched_execution_ids: string[] }>(`/api/v1/automations/scheduled/dispatch-tick`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Company Memory ---

export interface CompanyMemoryRow {
  id: string;
  memory_type: string;
  key: string;
  value: string;
  description: string | null;
  source: string;
  source_entity_type: string | null;
  source_entity_id: string | null;
  created_by: string | null;
  status: string;
  confidence: number | null;
  effective_from: string | null;
  effective_until: string | null;
  supersedes_id: string | null;
  reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyMemoryContextEntry {
  memory_type: string;
  key: string;
  value: string;
  source: string;
}

export function listCompanyMemories(
  token: string,
  filters?: { memory_type?: string; status_filter?: string; key?: string; source?: string }
) {
  const qs = filters
    ? "?" + new URLSearchParams(Object.entries(filters).filter(([, v]) => v) as [string, string][]).toString()
    : "";
  return request<{ memories: CompanyMemoryRow[] }>(`/api/v1/memory${qs}`, { headers: authHeaders(token) });
}

export function getCompanyMemoryContext(token: string) {
  return request<{ context: CompanyMemoryContextEntry[] }>(`/api/v1/memory/context`, { headers: authHeaders(token) });
}

export function getCompanyMemoryHistory(token: string, key: string) {
  return request<{ history: CompanyMemoryRow[] }>(`/api/v1/memory/history/${encodeURIComponent(key)}`, {
    headers: authHeaders(token),
  });
}

export function createCompanyMemory(
  token: string,
  body: {
    memory_type: string;
    key: string;
    value: string;
    description?: string | null;
    source?: string;
    effective_from?: string | null;
    effective_until?: string | null;
    reason?: string | null;
  }
) {
  return request<CompanyMemoryRow>(`/api/v1/memory`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function updatePendingMemory(token: string, memoryId: string, value: string, description?: string | null) {
  return request<CompanyMemoryRow>(`/api/v1/memory/${memoryId}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ value, description }),
  });
}

export function confirmMemory(token: string, memoryId: string) {
  return request<CompanyMemoryRow>(`/api/v1/memory/${memoryId}/confirm`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function rejectMemory(token: string, memoryId: string, reason?: string) {
  return request<CompanyMemoryRow>(`/api/v1/memory/${memoryId}/reject`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

export function revokeMemory(token: string, memoryId: string, reason?: string) {
  return request<CompanyMemoryRow>(`/api/v1/memory/${memoryId}/revoke`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

// --- Klaros's own SaaS subscription billing (real Stripe Checkout in
// subscription mode + Billing Portal) — a separate integration from the
// tenant's own Stripe key in Settings -> Integrations, which collects
// THAT tenant's own customer payments. ---

export interface BillingStatus {
  plan: string;
  billing_status: string;
  trial_ends_at: string | null;
  current_period_end: string | null;
  ai_usage_this_month: number;
  ai_usage_limit: number | null;
  /** False when this Klaros is run for the owner's own businesses: no trial, no subscription, nothing is gated. Missing (an older backend) means it is enforced. */
  enforced?: boolean;
}

export function getBillingStatus(token: string) {
  return request<BillingStatus>("/api/v1/billing/status", { headers: authHeaders(token) });
}

export function createBillingCheckout(
  token: string,
  plan: "solo" | "growth",
  successUrl: string,
  cancelUrl: string
) {
  return request<{ checkout_url: string }>("/api/v1/billing/checkout", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ plan, success_url: successUrl, cancel_url: cancelUrl }),
  });
}

export function createBillingPortalSession(token: string, returnUrl: string) {
  return request<{ portal_url: string }>("/api/v1/billing/portal", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ return_url: returnUrl }),
  });
}

// --- Phase 12: Website Builder — authenticated tenant-side editor API
// (backend/app/api/v1/websites.py). Every write here is re-validated
// server-side against the closed WebsiteSpecification schema; nothing in
// this client is a second source of truth for what's a valid section. ---

export interface Website {
  id: string;
  name: string;
  slug: string;
  blueprint_id: string | null;
  current_published_version_id: string | null;
}

export interface WebsiteVersion {
  id: string;
  website_id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED" | "SUPERSEDED";
  theme: Record<string, unknown>;
  navigation: Record<string, unknown>;
  seo_defaults: Record<string, unknown>;
  generation_provenance: Record<string, unknown>;
  published_at: string | null;
  created_at: string;
}

export interface WebsiteSection {
  component_type:
    | "HERO"
    | "TEXT"
    | "CTA"
    | "FEATURE_GRID"
    | "PROVIDER_DIRECTORY"
    | "PROCEDURE_LIST"
    | "CONTACT_FORM"
    | "FOOTER"
    | "STEPS"
    | "FAQ"
    | "TRUST_BAR"
    | "SHOWCASE"
    | "SPLIT";
  props: Record<string, unknown>;
  data_source?: { provider_key: string; params?: Record<string, unknown> } | null;
  order_index?: number;
}

export interface RenderedSection {
  component_type: string;
  props: Record<string, unknown>;
  data?: unknown;
  // Editor-only field: present only on the authenticated preview endpoint
  // (GET /websites/{id}/versions/{id}/preview), never on the public render
  // path (getPublicWebsite) — see backend/app/api/v1/websites.py's
  // preview_version(). Lets the Website Builder editor rehydrate a saved
  // PROVIDER_DIRECTORY/PROCEDURE_LIST section's data source after reload.
  data_source?: { provider_key: string; params?: Record<string, unknown> } | null;
}

export interface RenderedPage {
  slug: string;
  title: string;
  seo: { title: string | null; description: string | null; og_image_url: string | null };
  sections: RenderedSection[];
}

export interface RenderedWebsite {
  theme: Record<string, unknown>;
  navigation: { items: { label: string; page_slug: string }[] };
  seo_defaults: { title: string | null; description: string | null; og_image_url: string | null };
  pages: RenderedPage[];
}

export function generateWebsite(token: string) {
  return request<{ website: Website; version: WebsiteVersion; ai_used: boolean }>(
    "/api/v1/websites/generate",
    { method: "POST", headers: authHeaders(token) }
  );
}

export function getMyWebsite(token: string) {
  return request<Website | null>("/api/v1/websites", { headers: authHeaders(token) });
}

export function listWebsiteVersions(token: string, websiteId: string) {
  return request<WebsiteVersion[]>(`/api/v1/websites/${websiteId}/versions`, { headers: authHeaders(token) });
}

export function previewWebsiteVersion(token: string, websiteId: string, versionId: string) {
  return request<RenderedWebsite>(`/api/v1/websites/${websiteId}/versions/${versionId}/preview`, {
    headers: authHeaders(token),
  });
}

export function addWebsitePage(
  token: string,
  websiteId: string,
  versionId: string,
  body: { slug: string; title: string; sections?: WebsiteSection[] }
) {
  return request<{ id: string; slug: string; title: string }>(
    `/api/v1/websites/${websiteId}/versions/${versionId}/pages`,
    { method: "POST", headers: authHeaders(token), body: JSON.stringify(body) }
  );
}

export function replaceWebsitePageSections(
  token: string,
  websiteId: string,
  versionId: string,
  slug: string,
  sections: WebsiteSection[]
) {
  return request<{ id: string; slug: string; section_count: number }>(
    `/api/v1/websites/${websiteId}/versions/${versionId}/pages/${slug}/sections`,
    { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ sections }) }
  );
}

export function updateWebsiteTheme(token: string, websiteId: string, versionId: string, theme: Record<string, unknown>) {
  return request<WebsiteVersion>(`/api/v1/websites/${websiteId}/versions/${versionId}/theme`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(theme),
  });
}

export function newWebsiteDraft(token: string, websiteId: string, versionId: string) {
  return request<WebsiteVersion>(`/api/v1/websites/${websiteId}/versions/${versionId}/new-draft`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function publishWebsiteVersion(token: string, websiteId: string, versionId: string) {
  return request<WebsiteVersion>(`/api/v1/websites/${websiteId}/versions/${versionId}/publish`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function unpublishWebsite(token: string, websiteId: string) {
  return request<Website>(`/api/v1/websites/${websiteId}/unpublish`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

// --- Public (unauthenticated) website runtime. Mirrors the public
// quote/contract/lead pattern: no Authorization header, ever. The path
// parameter is an unguessable tenant UUID, not a role/selector — the
// backend (app/api/v1/public_websites.py) never trusts anything else from
// this client, and only ever resolves the tenant's current PUBLISHED
// version. ---

export function getPublicWebsite(tenantId: string) {
  return request<RenderedWebsite>(`/api/v1/public/websites/${tenantId}`);
}

// Public, unauthenticated lead submission from a rendered CONTACT_FORM
// section (backend/app/api/v1/public_leads.py) — the same endpoint an
// embedded chat widget would use. Never send tenant_id in the body; it is
// only ever a path parameter naming which tenant's public form this is.
export interface PublicLeadFormInput {
  name: string;
  email?: string;
  phone?: string;
  description?: string;
  website?: string; // honeypot field — always left empty by a real visitor
  /** The visitor's own answers, and the version of the wording they saw. Required by a business that must collect consent. */
  consent?: { scopes: string[]; wording_version: string };
}

export interface ConsentWording {
  version: string;
  text: string;
  language: string;
  approved_at: string | null;
}

export interface ConsentWordingList {
  wordings: ConsentWording[];
  suggested_text: string;
  min_length: number;
  max_length: number;
}

export function listConsentWordings(token: string) {
  return request<ConsentWordingList>(`/api/v1/consent-wordings`, { headers: authHeaders(token) });
}

/** Approving creates the next numbered version; a wording is never edited. */
export function approveConsentWording(token: string, body: { text: string; language: "en" | "ar" }) {
  return request<ConsentWording>(`/api/v1/consent-wordings`, { method: "POST", headers: authHeaders(token), body: JSON.stringify(body) });
}

export interface PublicConsentState {
  required: boolean;
  open: boolean;
  version?: string;
  text?: string;
  language?: string;
}

/** What a published form needs to collect consent: whether the business must, and the exact wording to show. Public: no sign-in. */
export function getPublicConsent(tenantId: string) {
  return request<PublicConsentState>(`/api/v1/public/websites/${tenantId}/consent`);
}

export function submitPublicWebsiteLead(tenantId: string, body: PublicLeadFormInput) {
  // patient_lead_id is non-null only when the submitting tenant has the
  // medical_tourism vertical enabled (app/api/v1/public_leads.py) — null
  // for every other tenant's generic submission. The public contact form
  // itself doesn't need to branch on it today; it's exposed here so a
  // future medical-tourism-aware public form (collecting procedure/
  // destination fields) can read back which extension row was created.
  return request<{ received: boolean; lead_id: string | null; patient_lead_id: string | null }>(
    `/api/v1/public/leads/${tenantId}`,
    {
      method: "POST",
      body: JSON.stringify({ ...body, source: "WEB" }),
    }
  );
}

// --- Business Journey / Discovery / Blueprint / Recommendations (Phase 14
// frontend). Thin typed wrappers around Phase 13's business-journey API
// (app/api/v1/business_journey.py) and the underlying Phase 2/3 Discovery,
// Blueprint and Recommendation APIs it orchestrates. The journey is the
// frontend's source of truth for where a tenant is in the "build your
// business" flow — these functions never infer state client-side, they
// only call the named backend actions and return exactly what the server
// says. Tenant identity always comes from the bearer token; no function
// here ever takes or sends a tenant_id/role/actor_type. ---

export type BusinessJourneyStatus =
  | "DISCOVERY_ACTIVE"
  | "BLUEPRINT_REVIEW"
  | "BLUEPRINT_ACTIVE"
  | "RECOMMENDATIONS_READY"
  | "COMPLETED"
  | "ABANDONED";

export interface BusinessJourney {
  id: string;
  status: BusinessJourneyStatus;
  discovery_session_id: string | null;
  blueprint_id: string | null;
  recommendation_run_id: string | null;
  created_by: string | null;
  completed_at: string | null;
  abandoned_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export function startBusinessJourney(token: string, businessIdea: string) {
  return request<BusinessJourney>("/api/v1/business-journey", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ business_idea: businessIdea }),
  });
}

/** Resume entry point. Returns null (not an error) when the tenant has no
 * active journey — the backend 404s in that case, which this wrapper is
 * the one place that translates into a plain "nothing yet" value, exactly
 * like getMyWebsite() does for websites. */
export async function getCurrentBusinessJourney(token: string): Promise<BusinessJourney | null> {
  try {
    return await request<BusinessJourney>("/api/v1/business-journey", { headers: authHeaders(token) });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export function getBusinessJourney(token: string, journeyId: string) {
  return request<BusinessJourney>(`/api/v1/business-journey/${journeyId}`, { headers: authHeaders(token) });
}

export function listBusinessJourneys(token: string) {
  return request<BusinessJourney[]>("/api/v1/business-journey/history", { headers: authHeaders(token) });
}

export function completeDiscoveryJourneyStep(token: string, journeyId: string) {
  return request<BusinessJourney>(`/api/v1/business-journey/${journeyId}/complete-discovery`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function confirmBlueprintJourneyStep(token: string, journeyId: string) {
  return request<BusinessJourney>(`/api/v1/business-journey/${journeyId}/confirm-blueprint`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function generateRecommendationsJourneyStep(token: string, journeyId: string) {
  return request<BusinessJourney>(`/api/v1/business-journey/${journeyId}/generate-recommendations`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function completeBusinessJourney(token: string, journeyId: string) {
  return request<BusinessJourney>(`/api/v1/business-journey/${journeyId}/complete`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function abandonBusinessJourney(token: string, journeyId: string, reason?: string) {
  return request<BusinessJourney>(`/api/v1/business-journey/${journeyId}/abandon`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

// --- Business Discovery (Phase 2) ---

export interface DiscoveryTurnResponse {
  session_id: string;
  session_status: string;
  questions_asked: number;
  turn_sequence: number;
  proposed_claim_ids: string[];
  next_question: string | null;
  extraction_available: boolean;
  extraction_error: string | null;
}

export interface DiscoverySession {
  id: string;
  blueprint_id: string | null;
  status: string;
  business_idea: string;
  questions_asked: number;
  max_questions: number;
  created_at: string;
  updated_at: string;
}

export interface DiscoveryTurn {
  id: string;
  sequence: number;
  kind: string;
  question: string | null;
  answer: string | null;
  extraction_error: string | null;
  created_at: string;
}

export function startDiscoverySession(token: string, description: string) {
  return request<DiscoveryTurnResponse>("/api/v1/business-discovery/sessions", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ description }),
  });
}

export function answerDiscoveryQuestion(token: string, sessionId: string, answer: string) {
  return request<DiscoveryTurnResponse>(`/api/v1/business-discovery/sessions/${sessionId}/answer`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ answer }),
  });
}

/** The user's explicit "that's enough" — ends Discovery early (idempotent). */
export function finishDiscoverySession(token: string, sessionId: string) {
  return request<{ session: DiscoverySession }>(`/api/v1/business-discovery/sessions/${sessionId}/finish`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function getDiscoverySession(token: string, sessionId: string) {
  return request<{ session: DiscoverySession; turns: DiscoveryTurn[] }>(
    `/api/v1/business-discovery/sessions/${sessionId}`,
    { headers: authHeaders(token) }
  );
}

// --- Business Blueprint (Phase 2) ---

export const BLUEPRINT_SECTION_KEYS = [
  "IDENTITY",
  "INDUSTRY",
  "BUSINESS_MODEL",
  "CUSTOMERS",
  "PRODUCTS_SERVICES",
  "SUPPLIERS_PROVIDERS",
  "GEOGRAPHY",
  "CHANNELS",
  "REVENUE",
  "CUSTOMER_JOURNEY",
  "OPERATIONS",
  "FINANCE",
  "MARKETING",
  "COMMUNICATIONS",
  "COMPLIANCE",
  "REQUIRED_CAPABILITIES",
  "CONSTRAINTS",
  "ASSUMPTIONS",
  "DECISIONS",
  "GOALS",
] as const;

export type BlueprintSectionKey = (typeof BLUEPRINT_SECTION_KEYS)[number];

/** Product-facing labels for the fixed 20 section keys — presentation only,
 * never a second schema: every key here must exist in BLUEPRINT_SECTION_KEYS. */
export const BLUEPRINT_SECTION_LABELS: Record<BlueprintSectionKey, string> = {
  IDENTITY: "Business Identity",
  INDUSTRY: "Industry",
  BUSINESS_MODEL: "Business Model",
  CUSTOMERS: "Target Customers",
  PRODUCTS_SERVICES: "Products & Services",
  SUPPLIERS_PROVIDERS: "Suppliers & Providers",
  GEOGRAPHY: "Geography",
  CHANNELS: "Channels",
  REVENUE: "Revenue",
  CUSTOMER_JOURNEY: "Customer Journey",
  OPERATIONS: "Operations",
  FINANCE: "Finance",
  MARKETING: "Marketing",
  COMMUNICATIONS: "Communications",
  COMPLIANCE: "Compliance",
  REQUIRED_CAPABILITIES: "Required Capabilities",
  CONSTRAINTS: "Constraints",
  ASSUMPTIONS: "Assumptions",
  DECISIONS: "Decisions",
  GOALS: "Goals",
};

export interface BusinessBlueprint {
  id: string;
  status: "DRAFT" | "ACTIVE" | "SUPERSEDED" | string;
  version: number;
  created_by: string | null;
  confirmed_at: string | null;
  vertical_extension_id: string | null;
  supersedes_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface BlueprintSection {
  id: string;
  section_key: string;
  status: "EMPTY" | "DRAFT" | "COMPLETE" | string;
  data: Record<string, unknown>;
  updated_by: string | null;
  updated_at: string;
}

export interface BlueprintClaim {
  id: string;
  blueprint_id: string;
  section_key: string;
  claim_type: string;
  key: string;
  value: unknown;
  confidence: number | null;
  provenance: string;
  discovery_turn_id: string | null;
  evidence_ref: string | null;
  status: "PROPOSED" | "CONFIRMED" | "REJECTED" | "SUPERSEDED" | string;
  confirmed_by: string | null;
  confirmed_at: string | null;
  rejected_reason: string | null;
}

export interface FullBlueprintResponse {
  blueprint: BusinessBlueprint;
  sections: BlueprintSection[];
  claims: BlueprintClaim[];
}

export async function getActiveBlueprint(token: string): Promise<FullBlueprintResponse | null> {
  try {
    return await request<FullBlueprintResponse>("/api/v1/business-blueprint", { headers: authHeaders(token) });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export function getDraftBlueprint(token: string) {
  return request<FullBlueprintResponse>("/api/v1/business-blueprint/draft", { headers: authHeaders(token) });
}

export function updateBlueprintSection(
  token: string,
  sectionKey: string,
  blueprintId: string,
  data: Record<string, unknown>
) {
  return request<{ blueprint: BusinessBlueprint; section: BlueprintSection }>(
    `/api/v1/business-blueprint/sections/${sectionKey}`,
    {
      method: "PUT",
      headers: authHeaders(token),
      body: JSON.stringify({ blueprint_id: blueprintId, data }),
    }
  );
}

export function activateBlueprint(token: string, blueprintId: string) {
  return request<BusinessBlueprint>("/api/v1/business-blueprint/activate", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ blueprint_id: blueprintId }),
  });
}

export function confirmBlueprintClaim(token: string, claimId: string) {
  return request<BlueprintClaim>(`/api/v1/business-blueprint/claims/${claimId}/confirm`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function rejectBlueprintClaim(token: string, claimId: string, reason?: string) {
  return request<BlueprintClaim>(`/api/v1/business-blueprint/claims/${claimId}/reject`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

// --- Recommendations (Phase 3) ---

export interface Recommendation {
  id: string;
  run_id: string;
  blueprint_id: string;
  blueprint_version: number;
  type: "CAPABILITY" | "INTEGRATION" | "TOOL" | string;
  capability_key: string | null;
  provider_key: string | null;
  provider_implementation_status: string | null;
  tool_name: string | null;
  what: string;
  why: string;
  based_on: unknown;
  dependencies: string[] | null;
  cost_estimate: unknown;
  required: boolean;
  alternatives: unknown;
  confidence: number | null;
  source: string;
  source_vertical_key: string | null;
  status: "PROPOSED" | "ACCEPTED" | "REJECTED" | "SUPERSEDED" | string;
  decided_by: string | null;
  decided_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecommendationRun {
  id: string;
  blueprint_id: string;
  blueprint_version: number;
  status: "COMPLETED" | "FAILED" | string;
  triggered_by: string | null;
  verticals_considered: unknown;
  recommendation_count: number;
  completed_at: string | null;
  created_at: string;
}

export function listRecommendations(
  token: string,
  filters?: { blueprintId?: string; status?: string; type?: string }
) {
  const params = new URLSearchParams();
  if (filters?.blueprintId) params.set("blueprint_id", filters.blueprintId);
  if (filters?.status) params.set("status_filter", filters.status);
  if (filters?.type) params.set("type_filter", filters.type);
  const qs = params.toString();
  return request<Recommendation[]>(`/api/v1/recommendations${qs ? `?${qs}` : ""}`, {
    headers: authHeaders(token),
  });
}

export function getRecommendationRun(token: string, runId: string) {
  return request<RecommendationRun>(`/api/v1/recommendations/runs/${runId}`, { headers: authHeaders(token) });
}

export function acceptRecommendation(token: string, recommendationId: string) {
  return request<Recommendation>(`/api/v1/recommendations/${recommendationId}/accept`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function rejectRecommendation(token: string, recommendationId: string, reason?: string) {
  return request<Recommendation>(`/api/v1/recommendations/${recommendationId}/reject`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ reason: reason ?? null }),
  });
}

// --- Phase 15 (Agent Configuration Frontend) ---------------------------
//
// Every shape below mirrors the ACTUAL response dicts built by
// backend/app/api/v1/agents.py's `_agent_to_dict` / `_version_to_dict` /
// `_grant_to_dict` / `_execution_to_dict` / `_step_to_dict`, and
// backend/app/api/v1/tools.py's `ToolCatalogEntryResponse` — read from
// source, not guessed, per the Phase 14 mocked-contract lesson. The
// backend is the sole authority for validation/authorization/versioning/
// autonomy/approvals/execution: this client only calls its existing
// endpoints and reconciles the state it returns.

export interface ToolCatalogEntry {
  name: string;
  description: string;
  required_permission: string | null;
  tenant_scoped: boolean;
  counts_toward_ai_usage: boolean;
}

export function getToolCatalog(token: string) {
  return request<ToolCatalogEntry[]>("/api/v1/tools/catalog", { headers: authHeaders(token) });
}

export interface Agent {
  id: string;
  name: string;
  purpose: string;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED" | string;
  autonomy_tier: "OBSERVE" | "RECOMMEND" | "EXECUTE_WITH_APPROVAL" | "EXECUTE_AUTONOMOUS" | string;
  acting_role: string;
  current_version_id: string | null;
  source_blueprint_id: string | null;
  source_blueprint_version: number | null;
  source_recommendation_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentVersion {
  id: string;
  agent_id: string;
  version: number;
  status: "DRAFT" | "PUBLISHED" | "DEPRECATED" | string;
  instructions_snapshot: string;
  tool_permissions_snapshot: { tool_name: string; constraint: Record<string, unknown> | null }[];
  memory_refs: string[];
  triggers: {
    schedule?: { enabled: boolean; frequency?: string; time?: string; weekdays?: number[]; goal?: string };
    event?: { enabled: boolean; event_type?: string; conditions?: Record<string, unknown>; goal?: string };
  };
  max_executions_per_hour: number;
  max_concurrent_executions: number;
  max_tool_chain_depth: number;
  approval_policy_override: string | null;
  created_at: string;
}

export interface AgentToolPermissionGrant {
  id: string;
  agent_id: string;
  tool_name: string;
  constraint: Record<string, unknown> | null;
  created_at: string;
}

export interface AgentExecution {
  id: string;
  agent_id: string;
  agent_version_id: string;
  trigger_source: "MANUAL" | "SCHEDULED" | "EVENT" | string;
  status: "PENDING" | "RUNNING" | "WAITING_APPROVAL" | "COMPLETED" | "FAILED" | "HALTED" | string;
  mode: "SINGLE_ACTION" | "REASONING" | string;
  tool_name: string | null;
  tool_input_summary: Record<string, unknown>;
  result_summary: Record<string, unknown> | null;
  error_message: string | null;
  goal: string | null;
  final_response: string | null;
  termination_reason: string | null;
  step_count: number;
  approval_request_id: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface AgentExecutionStep {
  id: string;
  execution_id: string;
  step_number: number;
  step_type: "TOOL_CALL" | "COMPLETE" | string;
  status: "EXECUTED" | "APPROVAL_REQUIRED" | "REJECTED" | "FAILED" | "BLOCKED" | "DENIED" | string;
  tool_name: string | null;
  input_summary: Record<string, unknown> | null;
  output_summary: Record<string, unknown> | null;
  decision_summary: string | null;
  error_code: string | null;
  started_at: string | null;
  completed_at: string | null;
}

export function listAgents(token: string, statusFilter?: string) {
  const qs = statusFilter ? `?status_filter=${encodeURIComponent(statusFilter)}` : "";
  return request<Agent[]>(`/api/v1/agents${qs}`, { headers: authHeaders(token) });
}

export function createAgent(token: string, body: { name: string; purpose?: string; autonomy_tier?: string }) {
  return request<Agent>("/api/v1/agents", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function getAgent(token: string, agentId: string) {
  return request<Agent>(`/api/v1/agents/${agentId}`, { headers: authHeaders(token) });
}

export function updateAgent(
  token: string,
  agentId: string,
  body: { name?: string; purpose?: string; autonomy_tier?: string }
) {
  return request<Agent>(`/api/v1/agents/${agentId}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function activateAgent(token: string, agentId: string) {
  return request<Agent>(`/api/v1/agents/${agentId}/activate`, { method: "POST", headers: authHeaders(token) });
}

export function pauseAgent(token: string, agentId: string) {
  return request<Agent>(`/api/v1/agents/${agentId}/pause`, { method: "POST", headers: authHeaders(token) });
}

export function archiveAgent(token: string, agentId: string) {
  return request<Agent>(`/api/v1/agents/${agentId}/archive`, { method: "POST", headers: authHeaders(token) });
}

export function listAgentToolPermissions(token: string, agentId: string) {
  return request<AgentToolPermissionGrant[]>(`/api/v1/agents/${agentId}/tool-permissions`, {
    headers: authHeaders(token),
  });
}

export function grantAgentToolPermission(
  token: string,
  agentId: string,
  body: { tool_name: string; constraint?: Record<string, unknown> | null }
) {
  return request<AgentToolPermissionGrant>(`/api/v1/agents/${agentId}/tool-permissions`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function revokeAgentToolPermission(token: string, agentId: string, toolName: string) {
  return request<void>(`/api/v1/agents/${agentId}/tool-permissions/${encodeURIComponent(toolName)}`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
}

export function listAgentVersions(token: string, agentId: string) {
  return request<AgentVersion[]>(`/api/v1/agents/${agentId}/versions`, { headers: authHeaders(token) });
}

export function createAgentVersion(
  token: string,
  agentId: string,
  body: {
    instructions: string;
    memory_refs?: string[];
    triggers?: AgentVersion["triggers"];
    max_executions_per_hour?: number;
    max_concurrent_executions?: number;
    max_tool_chain_depth?: number;
    approval_policy_override?: string | null;
  }
) {
  return request<AgentVersion>(`/api/v1/agents/${agentId}/versions`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function publishAgentVersion(token: string, agentId: string, versionId: string) {
  return request<AgentVersion>(`/api/v1/agents/${agentId}/versions/${versionId}/publish`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function executeAgent(
  token: string,
  agentId: string,
  body: { tool_name?: string; tool_input?: Record<string, unknown>; goal?: string; idempotency_key?: string }
) {
  return request<AgentExecution>(`/api/v1/agents/${agentId}/execute`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function listAgentExecutions(token: string, agentId: string) {
  return request<AgentExecution[]>(`/api/v1/agents/${agentId}/executions`, { headers: authHeaders(token) });
}

export function getAgentExecution(token: string, agentId: string, executionId: string) {
  return request<AgentExecution>(`/api/v1/agents/${agentId}/executions/${executionId}`, {
    headers: authHeaders(token),
  });
}

export function listAgentExecutionSteps(token: string, agentId: string, executionId: string) {
  return request<AgentExecutionStep[]>(`/api/v1/agents/${agentId}/executions/${executionId}/steps`, {
    headers: authHeaders(token),
  });
}

// --- Medical Tourism (Klaros Medical Tourism completion task) --------------

export interface MedicalTourismProvider {
  id: string;
  name: string;
  practitioner_name: string | null;
  country: string;
  city: string | null;
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  description: string | null;
  status: string;
  /** UNVERIFIED | UNDER_REVIEW | VERIFIED | SUSPENDED | EXPIRED. Only an active, currently verified provider can be matched or referred to. */
  verification_status?: string;
  created_at: string;
}

export function listMedicalTourismProviders(
  token: string,
  params: { country?: string; status?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ providers: MedicalTourismProvider[]; total: number; limit: number; offset: number }>(
    `/api/v1/medical-tourism/providers?${qs.toString()}`,
    { headers: authHeaders(token) }
  );
}

export function getMedicalTourismProvider(token: string, providerId: string) {
  return request<{ provider: MedicalTourismProvider }>(`/api/v1/medical-tourism/providers/${providerId}`, {
    headers: authHeaders(token),
  });
}

export function createMedicalTourismProvider(
  token: string,
  payload: {
    name: string;
    country: string;
    practitioner_name?: string;
    city?: string;
    address?: string;
    contact_email?: string;
    contact_phone?: string;
    description?: string;
  }
) {
  return request<{ provider: MedicalTourismProvider; deduplicated: boolean }>("/api/v1/medical-tourism/providers", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export interface MedicalTourismProviderCredential {
  id: string;
  provider_id: string;
  credential_type: string;
  issuing_authority: string | null;
  credential_number: string | null;
  issued_date?: string | null;
  expiry_date?: string | null;
  status: string;
  verified_at: string | null;
}

export function listProviderCredentials(token: string, providerId: string) {
  return request<{ credentials: MedicalTourismProviderCredential[] }>(
    `/api/v1/medical-tourism/providers/${providerId}/credentials`,
    { headers: authHeaders(token) }
  );
}

export function addProviderCredential(
  token: string,
  providerId: string,
  payload: { credential_type: string; issuing_authority?: string; credential_number?: string; issued_date?: string; expiry_date?: string }
) {
  return request<{ credential: MedicalTourismProviderCredential }>(
    `/api/v1/medical-tourism/providers/${providerId}/credentials`,
    { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) }
  );
}

/** A person records that they checked this credential with the issuing authority. Only a checked, unexpired credential lets a clinic be marked Verified. */
export function verifyProviderCredential(token: string, providerId: string, credentialId: string) {
  return request<{ credential: MedicalTourismProviderCredential }>(
    `/api/v1/medical-tourism/providers/${providerId}/credentials/${credentialId}/verify`,
    { method: "POST", headers: authHeaders(token) }
  );
}

export interface MedicalTourismProcedure {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  typical_destination_countries: string | null;
  status: string;
  created_at: string;
}

export function listMedicalTourismProcedures(
  token: string,
  params: { category?: string; status?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ procedures: MedicalTourismProcedure[]; total: number; limit: number; offset: number }>(
    `/api/v1/medical-tourism/procedures?${qs.toString()}`,
    { headers: authHeaders(token) }
  );
}

export function getMedicalTourismProcedure(token: string, procedureId: string) {
  return request<{ procedure: MedicalTourismProcedure }>(`/api/v1/medical-tourism/procedures/${procedureId}`, {
    headers: authHeaders(token),
  });
}

export function createMedicalTourismProcedure(
  token: string,
  payload: { name: string; category?: string; description?: string; typical_destination_countries?: string }
) {
  return request<{ procedure: MedicalTourismProcedure; deduplicated: boolean }>(
    "/api/v1/medical-tourism/procedures",
    { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) }
  );
}

export interface MedicalTourismOffering {
  id: string;
  provider_id: string;
  procedure_id: string;
  estimated_price: string | null;
  currency: string | null;
  status: string;
}

export function listMedicalTourismOfferings(
  token: string,
  params: { provider_id?: string; procedure_id?: string; status?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ offerings: MedicalTourismOffering[]; total: number; limit: number; offset: number }>(
    `/api/v1/medical-tourism/offerings?${qs.toString()}`,
    { headers: authHeaders(token) }
  );
}

export function createMedicalTourismOffering(
  token: string,
  payload: { provider_id: string; procedure_id: string; estimated_price?: string; currency?: string }
) {
  return request<{ offering: MedicalTourismOffering; deduplicated: boolean }>("/api/v1/medical-tourism/offerings", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export interface MedicalTourismPilotStage {
  stage: string;
  stage_label: string;
  escalated: boolean;
  needs_provider_assignment: boolean;
  safety_flagged: boolean;
}

export interface MedicalTourismPatientLead {
  id: string;
  lead_id: string;
  procedure_id: string | null;
  preferred_destination_country: string | null;
  travel_start_date: string | null;
  travel_end_date: string | null;
  has_insurance: boolean | null;
  /** Whether health information is on file — the text itself is only returned by the single-record view, to managers. */
  has_medical_history?: boolean;
  patient_country?: string | null;
  preferred_language?: string | null;
  preferred_contact_time?: string | null;
  budget_range?: string | null;
  inquiry_type?: string | null;
  urgency_type?: string | null;
  contact_consent?: boolean | null;
  contact_preference?: string | null;
  medical_info_consent?: boolean | null;
  consent_recorded_at?: string | null;
  consent_wording_version?: string | null;
  safety_flagged?: boolean;
  safety_category?: string | null;
  preferred_provider_id?: string | null;
  /** Single-record view for managers only. */
  medical_history_summary?: string | null;
  insurance_notes?: string | null;
  pilot?: MedicalTourismPilotStage | null;
  created_at: string;
}

export function listPatientLeads(
  token: string,
  params: { procedure_id?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ patient_leads: MedicalTourismPatientLead[]; total: number; limit: number; offset: number }>(
    `/api/v1/medical-tourism/patient-leads?${qs.toString()}`,
    { headers: authHeaders(token) }
  );
}

export function getPatientLead(token: string, patientLeadId: string) {
  return request<{ patient_lead: MedicalTourismPatientLead }>(
    `/api/v1/medical-tourism/patient-leads/${patientLeadId}`,
    { headers: authHeaders(token) }
  );
}

export function createPatientLead(
  token: string,
  payload: {
    lead_id: string;
    procedure_id?: string;
    preferred_destination_country?: string;
    medical_history_summary?: string;
    travel_start_date?: string;
    travel_end_date?: string;
    has_insurance?: boolean;
    insurance_notes?: string;
    patient_country?: string;
    preferred_language?: string;
    preferred_contact_time?: string;
    budget_range?: string;
    inquiry_type?: string;
    urgency_type?: string;
    contact_consent?: boolean;
    contact_preference?: string;
    medical_info_consent?: boolean;
  }
) {
  return request<{ patient_lead: MedicalTourismPatientLead }>("/api/v1/medical-tourism/patient-leads", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export interface MedicalTourismConsultation {
  id: string;
  appointment_id: string;
  provider_id: string;
  procedure_id: string | null;
  status: string;
  notes: string | null;
  created_at: string;
}

export function listConsultations(
  token: string,
  params: { provider_id?: string; status?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ consultations: MedicalTourismConsultation[]; total: number; limit: number; offset: number }>(
    `/api/v1/medical-tourism/consultations?${qs.toString()}`,
    { headers: authHeaders(token) }
  );
}

export function getConsultation(token: string, consultationId: string) {
  return request<{ consultation: MedicalTourismConsultation }>(
    `/api/v1/medical-tourism/consultations/${consultationId}`,
    { headers: authHeaders(token) }
  );
}

export function createConsultation(
  token: string,
  payload: { appointment_id: string; provider_id: string; procedure_id?: string; notes?: string }
) {
  return request<{ consultation: MedicalTourismConsultation }>("/api/v1/medical-tourism/consultations", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(payload),
  });
}

export function updateConsultation(token: string, consultationId: string, payload: { status?: string; notes?: string }) {
  return request<{ consultation: MedicalTourismConsultation }>(
    `/api/v1/medical-tourism/consultations/${consultationId}`,
    { method: "PATCH", headers: authHeaders(token), body: JSON.stringify(payload) }
  );
}

export interface MedicalTourismReferralCommission {
  id: string;
  referral_id: string;
  provider_id: string | null;
  basis: string;
  commission_percentage: string | null;
  flat_amount: string | null;
  computed_amount: string | null;
  currency: string;
  status: string;
  created_at: string;
}

export function listReferralCommissions(
  token: string,
  params: { provider_id?: string; status?: string; limit?: number; offset?: number } = {}
) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{
    referral_commissions: MedicalTourismReferralCommission[];
    total: number;
    limit: number;
    offset: number;
  }>(`/api/v1/medical-tourism/referral-commissions?${qs.toString()}`, { headers: authHeaders(token) });
}

export function createReferralCommission(
  token: string,
  payload: {
    referral_id: string;
    currency: string;
    provider_id?: string;
    basis?: string;
    commission_percentage?: string;
    flat_amount?: string;
  }
) {
  return request<{ referral_commission: MedicalTourismReferralCommission }>(
    "/api/v1/medical-tourism/referral-commissions",
    { method: "POST", headers: authHeaders(token), body: JSON.stringify(payload) }
  );
}

export function updateReferralCommissionStatus(token: string, commissionId: string, status: string) {
  return request<{ referral_commission: MedicalTourismReferralCommission }>(
    `/api/v1/medical-tourism/referral-commissions/${commissionId}/status`,
    { method: "PATCH", headers: authHeaders(token), body: JSON.stringify({ status }) }
  );
}

// --- Business Builder (requirements / business map / next actions) ---
// Read-only views derived server-side from the tenant's Business Blueprint
// (app/api/v1/business_builder.py). Nothing here is computed in the
// browser: the map, the requirement states and the "connected" claims all
// come from the backend, which is the only place that knows what is
// actually connected.

/** The shared status vocabulary. Never display anything softer than this. */
export type ReadinessState =
  | "READY"
  | "CONFIGURATION_REQUIRED"
  | "CONNECTED"
  | "NOT_CONNECTED"
  | "PLANNED"
  | "NOT_READY"
  | "AVAILABLE" // a real adapter exists; not connected yet
  | "INTEGRATION_REQUIRED"; // no adapter exists, so there is nothing to connect

export interface BuilderProviderView {
  provider_key: string;
  display_name: string;
  implementation_status: string;
  state: ReadinessState;
  adapter_required: boolean;
}

export interface BuilderRequirementEvidence {
  kind: "blueprint_claim" | "vertical_extension";
  claim_id?: string | null;
  section_key?: string | null;
  statement?: string | null;
  vertical_key?: string | null;
}

export interface BuilderRequirement {
  key: string;
  label: string;
  group: string;
  description: string;
  required: boolean;
  why: string;
  technical_why: string;
  source: "blueprint" | "industry_module";
  confidence: number;
  evidence: BuilderRequirementEvidence[];
  klaros_support: "NATIVE" | "INTEGRATION" | "PLANNED";
  native_route: string | null;
  readiness: ReadinessState;
  readiness_detail: string;
  workforce_addressable: boolean;
  providers: BuilderProviderView[];
  next_step: { text: string; route: string | null };
  recommendation_id: string | null;
  recommendation_ids: string[];
  recommendation_status: string | null;
}

export interface BusinessMapNode {
  id: string;
  kind: "actor" | "core" | "capability" | "system" | "workforce" | "outcome";
  label: string;
  sublabel: string | null;
  lane: number;
  state: ReadinessState | null;
  why: string | null;
  route: string | null;
  planned: boolean;
  required?: boolean;
}

export interface BusinessMapEdge {
  source: string;
  target: string;
  kind: string;
}

export interface BusinessMap {
  nodes: BusinessMapNode[];
  edges: BusinessMapEdge[];
  lanes: string[];
}

export interface BuilderNextAction {
  id: string;
  title: string;
  detail: string;
  state: ReadinessState;
  route: string | null;
  kind: "link" | "enable_vertical";
  vertical_key?: string;
}

export interface BuilderStage {
  key: string;
  label: string;
  state: "done" | "current" | "todo";
  route: string;
}

export interface WorkforceStatus {
  provider: string;
  status: "NOT_CONNECTED" | "CONNECTING" | "CONFIGURATION_REQUIRED" | "NEEDS_ATTENTION" | "CONNECTED" | "ERROR";
  mode?: "none" | "development" | "live";
  adapter_implemented: boolean;
  message: string;
  agent_id: string | null;
  capabilities: { key: string; label: string; description: string }[];
}

export interface BuilderOverview {
  journey: BusinessJourney | null;
  blueprint: { id: string; version: number; status: string } | null;
  business: {
    name: string | null;
    summary: string | null;
    industry: string | null;
    business_model: string | null;
    customers: string | null;
  };
  requirements: BuilderRequirement[];
  business_map: BusinessMap;
  next_actions: BuilderNextAction[];
  launch: {
    items: {
      key: string;
      label: string;
      status: ReadinessState;
      detail: string;
      required: boolean;
      route: string | null;
      done: boolean;
    }[];
    ready: boolean;
    verdict: "READY" | "NOT_READY";
    blocking: string[];
    launched: boolean;
  };
  progress: { key: string; label: string; status: ReadinessState; detail: string; route: string | null }[];
  stages: BuilderStage[];
  website: { exists: boolean; published: boolean; has_draft: boolean; pages: string[] };
  workforce: WorkforceStatus;
  operations: {
    lead_count: number;
    modules: { key: string; label: string; count: number; route: string | null }[];
  };
  modules: { key: string; name: string; status: string; enabled: boolean; has_domain_module: boolean }[];
}

export function getBuilderOverview(token: string) {
  return request<BuilderOverview>("/api/v1/business-builder/overview", { headers: authHeaders(token) });
}

export function getWorkforceStatus(token: string) {
  return request<WorkforceStatus>("/api/v1/business-builder/workforce", { headers: authHeaders(token) });
}

export function enableIndustryModule(token: string, key: string) {
  return request<{ key: string; name: string; enabled: boolean }>(
    `/api/v1/business-builder/modules/${encodeURIComponent(key)}/enable`,
    { method: "POST", headers: authHeaders(token) }
  );
}

// --- Business operations (operating console, workflows, lead operations) ---
// Read models computed server-side from real records (backend business_operations_service.py,
// medical_tourism_operations.py). Nothing here is derived or simulated in the browser.

export interface OpsLeadRow {
  id: string;
  name: string;
  source: string;
  status?: string;
  created_at: string;
}

export interface OpsMetric {
  key: string;
  label: string;
  value?: number;
  count?: number;
  route?: string | null;
}

export interface OpsWorkflow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger: string | null;
  trigger_event: string | null;
  actions: string[];
  published: boolean;
  runs: number;
  failed_runs: number;
  last_run: { status: string; at: string } | null;
}

export interface OpsPipelineStage {
  key: string;
  label: string;
  kind: "SYSTEM" | "AUTOMATED" | "ASSISTED" | "MANUAL";
  state: ReadinessState;
  detail: string;
  route?: string | null;
}

export interface OpsAgent {
  id: string;
  name: string;
  purpose: string;
  status: string;
  autonomy_tier: string;
  tools: string[];
  executions: number;
  last_execution: { status: string; at: string } | null;
}

export interface OpsIntegration {
  provider_key: string;
  name: string;
  category: string;
  purpose: string | null;
  capabilities: string[];
  state: ReadinessState;
  implementation: string;
  last_error: string | null;
}

export interface BusinessOperations {
  leads: {
    total: number;
    new_7d: number;
    by_status: Record<string, number>;
    by_source: Record<string, number>;
    qualified: number;
    website_enquiries: number;
    waiting: OpsLeadRow[];
    recent: OpsLeadRow[];
  };
  customers: number;
  workflows: OpsWorkflow[];
  lead_pipeline: OpsPipelineStage[];
  agents: OpsAgent[];
  activity: { at: string; kind: string; text: string; route?: string | null }[];
  integrations: OpsIntegration[];
  integration_groups: string[];
  attention: { id: string; text: string; route: string; count: number }[];
  module: {
    metrics: OpsMetric[];
    data: OpsMetric[];
    breakdowns: { key: string; label: string; items: { label: string; value: number }[] }[];
  };
  starter_workflow_exists: boolean;
  escalation_workflow_exists?: boolean;
  ai: { events: Record<string, number>; interactions: number; qualified: number; escalated: number; needs_person: number };
}

export function getBusinessOperations(token: string) {
  return request<BusinessOperations>("/api/v1/business-builder/operations", { headers: authHeaders(token) });
}

export interface WorkflowDetail {
  id: string;
  name: string;
  description: string | null;
  status: string;
  trigger: string | null;
  trigger_event: string | null;
  steps: { action: string }[];
  published: boolean;
  totals: { runs: number; completed: number; failed: number };
  runs: { id: string; status: string; at: string; error: string | null; steps: { index: number; action: string; status: string; error: string | null }[] }[];
}

export function getWorkflowDetail(token: string, id: string) {
  return request<WorkflowDetail>(`/api/v1/business-builder/workflows/${id}`, { headers: authHeaders(token) });
}

// --- AI workforce (Klaros side of the Halla boundary) and the lead board ---

export type InteractionState =
  | "NOT_CONNECTED"
  | "CONFIGURATION_REQUIRED"
  | "WAITING_FOR_HALLA"
  | "IN_PROGRESS"
  | "QUALIFICATION_PENDING"
  | "QUALIFIED"
  | "ESCALATED"
  | "APPOINTMENT_REQUESTED"
  | "APPOINTMENT_CONFIRMED";

export interface WorkforceSetup {
  status: { provider: string; status: string; adapter_implemented: boolean; mode: "none" | "development" | "live"; message: string; agent_id: string | null };
  /** Present only when the real Halla adapter is enabled. Never contains a credential. */
  halla?: HallaConnectionInfo;
  channels: string[];
  members: { key: string; name: string; purpose: string; status: "ACTIVE" | "NOT_CONFIGURED" | "AVAILABLE_THROUGH_HALLA"; status_label: string; capabilities: string[] }[];
  steps: { key: string; label: string; state: "DONE" | "READY" | "BLOCKED"; detail: string }[];
  context: {
    business_name: string | null;
    industry: string | null;
    summary: string | null;
    customers: string | null;
    services: string[];
    markets: string[];
    qualification_fields: string[];
    escalation_triggers: string[];
    booking_rules: string[];
  };
  dev_simulator: boolean;
}

export interface HallaConnectionInfo {
  halla_tenant_id: string | null;
  has_credential: boolean;
  has_signing_secret: boolean;
  last_verified_at: string | null;
  last_error: string | null;
  webhook_url: string | null;
<<<<<<< Updated upstream
  /** True when this deployment can have Halla create the receptionist, so the owner enters no credential. */
  provisioning_available?: boolean;
=======
>>>>>>> Stashed changes
}

export interface HallaStatusResult {
  status: string;
  mode: string;
  message: string;
  adapter_implemented: boolean;
  halla?: HallaConnectionInfo;
}

const HALLA = "/api/v1/business-builder/workforce/halla";

/** The credential is sent once, over TLS, to the Klaros backend — which encrypts it at once and never returns it. */
export function connectHalla(token: string, body: { halla_tenant_id: string; api_key: string; signing_secret: string }) {
  return request<HallaStatusResult>(`${HALLA}/connection`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(body) });
}

<<<<<<< Updated upstream
/** Klaros asks Halla to create this business's receptionist. No credential is sent or returned: the backend keeps what Halla gives it, encrypted. */
export function provisionHalla(token: string) {
  return request<HallaStatusResult & { configured: boolean }>(`${HALLA}/provision`, { method: "POST", headers: authHeaders(token) });
}

export interface HallaPhoneOption {
  phone_number: string;
  friendly_name: string | null;
}

export interface HallaPhoneStatus {
  numbers: { phone_number: string; status: string; agent: string | null }[];
  /** The business's own existing number: where hard cases are handed to a person. */
  business_number: string | null;
  human_handoff: boolean;
  plan: { plan: string; status: string; trial_expires_at: string | null; trial_minutes_used: number } | null;
  can_buy: boolean;
  monthly_cost_usd: number | null;
  /** True when Halla has a newer version of the receptionist than the one this business is running. */
  template_outdated?: boolean;
}

export function getHallaPhone(token: string) {
  return request<HallaPhoneStatus>(`${HALLA}/phone`, { headers: authHeaders(token) });
}

/** Rolls Halla's current receptionist version out to this business (the agents' instructions only), then re-sends the business context. */
export function refreshHallaReceptionist(token: string) {
  return request<{ updated: boolean; template_version: string | null; configured: boolean }>(`${HALLA}/refresh`, { method: "POST", headers: authHeaders(token) });
}

export function searchHallaPhone(token: string, area_code: string) {
  return request<{ numbers: HallaPhoneOption[]; monthly_cost_usd: number | null }>(`${HALLA}/phone/search`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ area_code }) });
}

/** Spends money: the backend refuses unless the monthly cost the owner was shown is sent back as accepted. */
export function buyHallaPhone(token: string, body: { phone_number: string; accepted_monthly_cost_usd: number }) {
  return request<{ phone_number: string; monthly_cost_usd: number | null; receptionist_pinned: boolean }>(`${HALLA}/phone/buy`, { method: "POST", headers: authHeaders(token), body: JSON.stringify(body) });
}

export function setHallaBusinessNumber(token: string, business_number: string) {
  return request<{ business_number: string | null; human_handoff: boolean }>(`${HALLA}/phone/business-number`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ business_number }) });
}

=======
>>>>>>> Stashed changes
export function disconnectHalla(token: string) {
  return request<HallaStatusResult>(`${HALLA}/connection`, { method: "DELETE", headers: authHeaders(token) });
}

export function checkHallaHealth(token: string) {
  return request<HallaStatusResult>(`${HALLA}/health`, { method: "POST", headers: authHeaders(token) });
}

export function configureHalla(token: string) {
  return request<{ sent: Record<string, number | boolean> }>(`${HALLA}/configure`, { method: "POST", headers: authHeaders(token) });
}

export interface HallaAgent {
  id: string;
  name: string;
  role: string | null;
  status: string | null;
  available: boolean | null;
}

export function listHallaAgents(token: string) {
  return request<{ agents: HallaAgent[] }>(`${HALLA}/agents`, { headers: authHeaders(token) });
}

export function syncLeadToHalla(token: string, leadId: string) {
  return request<{ synced: boolean; created: boolean }>(`/api/v1/business-builder/leads/${leadId}/halla/sync`, { method: "POST", headers: authHeaders(token) });
}

export function askHallaToCall(token: string, leadId: string, body: { reason?: string; opening_context?: string } = {}) {
  return request<{ requested: boolean; call_id: string | null }>(`/api/v1/business-builder/leads/${leadId}/halla/call`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

export function getWorkforceSetup(token: string) {
  return request<WorkforceSetup>("/api/v1/business-builder/workforce/setup", { headers: authHeaders(token) });
}

export interface LeadInteraction {
  state: InteractionState;
  label: string;
  workforce: { status: string; mode: string; adapter_implemented: boolean; message: string };
  events: { type: string; text: string; at: string; channel: string | null; summary: string | null; simulated: boolean }[];
  summary: string | null;
  next_action: { text: string; route: string } | null;
}

export function getLeadInteraction(token: string, leadId: string) {
  return request<LeadInteraction>(`/api/v1/business-builder/leads/${leadId}/interaction`, { headers: authHeaders(token) });
}

export interface LeadBoardRow {
  id: string;
  name: string;
  status: string;
  source: string;
  created_at: string;
  priority: string;
  assigned_to: string | null;
  country: string | null;
  service: string | null;
  next_action: { text: string; route: string } | null;
  ai_state: InteractionState;
  ai_label: string;
}

export function getLeadBoard(token: string, params: { status?: string; source?: string; q?: string; limit?: number; offset?: number } = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  });
  return request<{ leads: LeadBoardRow[]; total: number; limit: number; offset: number }>(`/api/v1/business-builder/leads?${qs.toString()}`, {
    headers: authHeaders(token),
  });
}

export function createStarterWorkflow(token: string, kind: "new_lead" | "escalation" = "new_lead") {
  return request<{ id: string; name: string; status: string; created: boolean }>(`/api/v1/business-builder/workflows/starter?kind=${kind}`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export interface ProviderMatch {
  provider_id: string;
  name: string;
  location: string;
  score: number;
  fit: "STRONG" | "PARTIAL";
  reasons: string[];
  offerings: string[];
}

export interface LeadOperations {
  patient: {
    treatment: string | null;
    destination_country: string | null;
    medical_history_summary: string | null;
    travel_start: string | null;
    travel_end: string | null;
    has_insurance: boolean | null;
    insurance_notes: string | null;
  };
  matching: {
    basis: { procedures: string[]; procedure_source: string | null; destination_country: string | null; criteria: string[] };
    matches: ProviderMatch[];
    none_reason: string | null;
  };
  consultations: { id: string; provider: string; status: string; notes: string | null; created_at: string }[];
  timeline: { at: string; kind: string; text: string }[];
  next_action: { text: string; route: string | null; state: ReadinessState };
}

/** A lead's operating context. Returns null (not an error) for a lead that has no
 * industry-specific details — the panel simply isn't shown. */
export async function getLeadOperations(token: string, leadId: string): Promise<LeadOperations | null> {
  try {
    return await request<LeadOperations>(`/api/v1/medical-tourism/leads/${leadId}/operations`, { headers: authHeaders(token) });
  } catch (err) {
    if (err instanceof ApiError && (err.status === 404 || err.status === 403)) return null;
    throw err;
  }
}

<<<<<<< Updated upstream
/** The business modules this organisation has enabled (e.g. "medical_tourism"). The UI shows a module's pages only when it is in this list. */
export function getTenantModules(token: string) {
  return request<{ modules: string[] }>("/api/v1/tenant/modules", { headers: authHeaders(token) });
}

// --- Medical Tourism pilot console ---

/** Whether this organisation is a consent-gated Medical Tourism pilot (the UI then shows the focused pilot navigation). */
export interface MedicalTourismMode {
  pilot_console: boolean;
  consent_gated: boolean;
}

export function getMedicalTourismMode(token: string) {
  return request<MedicalTourismMode>("/api/v1/medical-tourism/mode", { headers: authHeaders(token) });
}

/** Counts only (backend mt_funnel.py): no names, contact details, text or ids. Every stage has its own strict definition. */
export interface MedicalTourismFunnel {
  received: number;
  consent: {
    no_evidence: number;
    contact_granted: number;
    store_personal_data_granted: number;
    store_medical_information_granted: number;
    frozen: number;
  };
  qualification: { qualified: number; unqualified: number; held_for_person: number; pending: number };
  appointments: {
    confirmed: number;
    confirmed_by_halla: number;
    tentative_not_a_booking: number;
    cancelled: number;
    completed: number;
    no_show: number;
  };
  consultations: Record<string, number>;
  escalations_requested: { klaros_safety_screen: number; halla: number };
  delivery: {
    halla_events_processed: number;
    halla_events_failed: number;
    halla_events_in_flight: number;
    halla_events_stuck_past_lease: number;
    outbound_blocked_by_consent: number;
  };
  drop_off: {
    no_consent_evidence: number;
    frozen_after_withdrawal_or_decline: number;
    awaiting_qualification: number;
    held_for_person: number;
  };
  definitions: string;
}

export function getMedicalTourismFunnel(token: string) {
  return request<MedicalTourismFunnel>("/api/v1/medical-tourism/funnel", { headers: authHeaders(token) });
}

/** What the newest consent decision for a lead allows (backend halla_consent.describe_for_lead): scopes and times only, never contact details. */
export interface LeadConsentState {
  evidence_recorded: boolean;
  granted_scopes: string[];
  contact: boolean;
  store_personal_data: boolean;
  store_medical_information: boolean;
  as_of: string | null;
  wording_version: string | null;
  method: string | null;
  history_count: number;
  note: string | null;
}

export function getLeadConsent(token: string, leadId: string) {
  return request<LeadConsentState>(`/api/v1/business-builder/leads/${leadId}/halla/consent`, { headers: authHeaders(token) });
}

/** A team member records what the patient told them: the COMPLETE set of scopes agreed to; an empty list records a withdrawal of everything. */
export function attestLeadConsent(token: string, leadId: string, scopes: string[], wordingVersion?: string) {
  return request<LeadConsentState>(`/api/v1/leads/${leadId}/consent`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ scopes, ...(wordingVersion ? { wording_version: wordingVersion } : {}) }),
  });
}

/** Refused by the backend (409) while personal-data consent is still granted. */
export function eraseLeadPersonalData(token: string, leadId: string) {
  return request<{ erased: boolean }>(`/api/v1/business-builder/leads/${leadId}/halla/erase-personal-data`, { method: "POST", headers: authHeaders(token) });
}

// --- Medical Tourism: pipeline, provider referrals, handoff tasks, verification, revenue (backend mt_*.py) ---
const MTR = "/api/v1/medical-tourism";
const post = <T,>(token: string, path: string, body?: unknown) =>
  request<T>(path, { method: "POST", headers: authHeaders(token), ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

export type PipelineStage = "NEW_ENQUIRY" | "CONSENT" | "QUALIFICATION" | "PROVIDER_OPTIONS" | "PATIENT_APPROVAL" | "REFERRED" | "CLINIC_RESPONSE" | "OUTCOME";

export interface PipelineLead {
  lead_id: string;
  /** null when the patient has not agreed to us keeping their details */
  name: string | null;
  stage: PipelineStage;
  stage_number: number;
  next_action: string;
  held_for_person: boolean;
  consent_frozen: boolean;
  /** What the enquiry is about; each value is null unless the patient's consent allows it to be shown. */
  intake: { procedure: string | null; destination: string | null; timeframe: string | null; language: string | null; contact_time: string | null };
  referrals: {
    id: string;
    provider_id: string;
    provider_name: string | null;
    status: string;
    sent_at: string | null;
    clinic_response_at: string | null;
    outcome_reported_at: string | null;
    /** The commission on this referral, or null when none has been set up yet. */
    commission_status?: string | null;
  }[];
  open_tasks: number;
  assigned_user_id: string | null;
  created_at: string | null;
}

export interface MedicalTourismPipeline {
  stages: PipelineStage[];
  counts: Record<PipelineStage, number>;
  leads: PipelineLead[];
  definitions: string;
}

export function getMedicalTourismPipeline(token: string) {
  return request<MedicalTourismPipeline>(`${MTR}/pipeline`, { headers: authHeaders(token) });
}

export interface ProviderReferral {
  id: string;
  lead_id: string;
  provider_id: string;
  status: "DRAFT" | "APPROVED" | "SENT" | "ACCEPTED" | "DECLINED" | "OUTCOME_REPORTED" | "CANCELLED";
  permitted_fields: string[];
  sent_at: string | null;
  send_attempts: number;
  blocked_reason: string | null;
  clinic_response_at: string | null;
  outcome: string | null;
  outcome_reported_at: string | null;
  created_at: string | null;
}

export interface ReferralApprovalRecord {
  id: string;
  decision: "GRANTED" | "DECLINED" | "WITHDRAWN";
  fields: string[];
  patient_informed: boolean;
  wording_version: string;
  source: string;
  channel: string | null;
  recorded_by: string;
  recorded_at: string;
}

export interface ProviderReferralDetail {
  referral: ProviderReferral;
  /** Would a send be allowed right now? `code` is the closed reason when not. */
  gate: { allowed: boolean; code: string | null; fields: string[] };
  approvals: ReferralApprovalRecord[];
  deliveries: { id: string; transport: string; fields_sent: string[]; sent_at: string }[];
}

export function listProviderReferrals(token: string, params: { lead_id?: string; status?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.lead_id) qs.set("lead_id", params.lead_id);
  if (params.status) qs.set("status", params.status);
  return request<{ referrals: ProviderReferral[] }>(`${MTR}/referrals?${qs.toString()}`, { headers: authHeaders(token) });
}

export function getProviderReferral(token: string, id: string) {
  return request<ProviderReferralDetail>(`${MTR}/referrals/${id}`, { headers: authHeaders(token) });
}

export function createProviderReferral(token: string, body: { lead_id: string; provider_id: string }) {
  return post<{ referral: ProviderReferral; created: boolean }>(token, `${MTR}/referrals`, body);
}

/** A coordinator records the PATIENT'S decision about sharing with this provider. Never recorded by AI; a grant needs patient_informed. */
export function recordReferralApproval(
  token: string,
  id: string,
  body: { decision: "GRANTED" | "DECLINED" | "WITHDRAWN"; permitted_fields: string[]; patient_informed: boolean; wording_version: string; channel?: string }
) {
  return post<{ referral: ProviderReferral; approval_id: string }>(token, `${MTR}/referrals/${id}/approval`, body);
}

export function sendProviderReferral(token: string, id: string) {
  return post<{ referral: ProviderReferral; newly_sent: boolean }>(token, `${MTR}/referrals/${id}/send`);
}

export function recordClinicResponse(token: string, id: string, accepted: boolean) {
  return post<{ referral: ProviderReferral }>(token, `${MTR}/referrals/${id}/clinic-response`, { accepted });
}

export interface OutcomeCommissionResult { commission_id: string | null; status: string | null; invoice_id: string | null; note: string | null }
export function recordReferralOutcome(token: string, id: string, body: { outcome: string; evidence: string; treatment_amount?: string; currency?: string }) {
  return post<{ referral: ProviderReferral; commission?: OutcomeCommissionResult }>(token, `${MTR}/referrals/${id}/outcome`, body);
}

export interface HandoffTask {
  id: string;
  lead_id: string;
  kind: string;
  reason_code: string | null;
  status: "OPEN" | "ACCEPTED" | "DONE" | "CANCELLED";
  owner_user_id: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  note: string | null;
  created_at: string | null;
}

export function listHandoffTasks(token: string, params: { status?: string; lead_id?: string } = {}) {
  const qs = new URLSearchParams();
  if (params.status) qs.set("status", params.status);
  if (params.lead_id) qs.set("lead_id", params.lead_id);
  return request<{ tasks: HandoffTask[]; total: number }>(`${MTR}/tasks?${qs.toString()}`, { headers: authHeaders(token) });
}

export const acceptHandoffTask = (token: string, id: string) => post<{ task: HandoffTask }>(token, `${MTR}/tasks/${id}/accept`);
export const completeHandoffTask = (token: string, id: string, note?: string) => post<{ task: HandoffTask }>(token, `${MTR}/tasks/${id}/complete`, { note });
export const cancelHandoffTask = (token: string, id: string, note?: string) => post<{ task: HandoffTask }>(token, `${MTR}/tasks/${id}/cancel`, { note });

export type ClinicSourcingResult = {
  status: "ok" | "not_configured" | "ai_unavailable";
  queries: number;
  pages_read: number;
  added: { id: string; name: string; country: string; city: string | null; has_email: boolean; accreditation_claimed: boolean; source_url: string }[];
  skipped_duplicate: number;
  rejected_unsupported: number;
  notes: string[];
};
export const runClinicSourcing = (token: string, countries: string[], procedures: string[]) =>
  post<ClinicSourcingResult>(token, `${MTR}/clinic-sourcing/run`, { countries, procedures });

export function setProviderVerification(token: string, providerId: string, status: string, note?: string) {
  return request<{ provider_id: string; verification_status: string }>(`${MTR}/providers/${providerId}/verification`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ status, note }),
  });
}

export type CommissionStatus = "PENDING" | "CONFIRMED" | "INVOICED" | "PAID" | "DISPUTED" | "CANCELLED";

export interface RevenueSummary {
  by_currency: Record<string, Record<CommissionStatus, { count: number; amount: string }>>;
  definitions: string;
}

export function getMedicalTourismRevenue(token: string) {
  return request<RevenueSummary>(`${MTR}/revenue`, { headers: authHeaders(token) });
}

// --- One-form business setup (backend mt_setup.py / business_setup.py) ---
export interface BusinessType {
  key: string;
  name: string;
  available: boolean;
  description: string;
}

export interface SetupChecklistItem {
  key: string;
  label: string;
  status: "DONE" | "TODO" | "NEEDS_INFORMATION" | "NEEDS_APPROVAL";
  why: string;
  route: string | null;
}

export interface SetupDraft {
  status: string;
  needs: string;
  items?: string[];
  text?: string;
  stages?: string[];
  scopes?: string[];
  note?: string;
}

export interface MedicalTourismSetup {
  configured: boolean;
  profile?: { business_name: string; patient_markets: string[]; destinations: string[]; business_model: string; business_model_label: string; procedures: string[] };
  checklist?: SetupChecklistItem[];
  ready_to_launch?: boolean;
  open_items?: number;
  drafts?: Record<string, SetupDraft>;
  note?: string;
}

export function getBusinessTypes(token: string) {
  return request<{ types: BusinessType[] }>("/api/v1/business-setup/types", { headers: authHeaders(token) });
}

export function getMedicalTourismSetup(token: string) {
  return request<MedicalTourismSetup>("/api/v1/business-setup/medical-tourism", { headers: authHeaders(token) });
}

export function submitMedicalTourismSetup(token: string, body: { business_name: string; patient_markets: string[]; destinations: string[]; procedures: string[]; business_model: string }) {
  return request<MedicalTourismSetup>("/api/v1/business-setup/medical-tourism", { method: "POST", headers: authHeaders(token), body: JSON.stringify(body) });
}

export function confirmSetupItem(token: string, key: string, confirmed: boolean) {
  return request<MedicalTourismSetup>("/api/v1/business-setup/medical-tourism/confirm", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ key, confirmed }) });
}

// --- Account lifecycle (backend auth.py / account_service.py) ---
export function forgotPassword(email: string) {
  return request<{ message: string }>("/api/v1/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
}

export function resetPassword(token: string, new_password: string) {
  return request<void>("/api/v1/auth/reset-password", { method: "POST", body: JSON.stringify({ token, new_password }) });
}

export function changePassword(accessToken: string, current_password: string, new_password: string) {
  return request<TokenResponse>("/api/v1/auth/change-password", {
    method: "POST",
    headers: authHeaders(accessToken),
    body: JSON.stringify({ current_password, new_password }),
  });
}

export function sendContactMessage(body: { name: string; email: string; message: string; website?: string }) {
  return request<{ message: string }>("/api/v1/public/contact", { method: "POST", body: JSON.stringify(body) });
}

// --- Commission desk (backend mt_commission.py) ---
export interface DeskCommission {
  id: string;
  lead_id: string | null;
  provider_name: string | null;
  provider_referral_id: string | null;
  basis: string;
  commission_percentage: string | null;
  flat_amount: string | null;
  computed_amount: string | null;
  currency: string;
  status: CommissionStatus;
  qualifying_outcome: string;
  outcome: string | null;
  outcome_evidence: string | null;
  status_note: string | null;
}

export interface AwaitingCommission {
  referral_id: string;
  lead_id: string;
  provider_name: string | null;
  outcome: string;
  outcome_evidence: string | null;
}

export function getCommissionDesk(token: string) {
  return request<{ commissions: DeskCommission[]; awaiting: AwaitingCommission[] }>(`${MTR}/commissions`, { headers: authHeaders(token) });
}

export function createProviderCommission(
  token: string,
  referralId: string,
  body: { currency: string; basis: "FLAT" | "PERCENTAGE"; flat_amount?: string; commission_percentage?: string; reference_amount?: string; qualifying_outcome: string }
) {
  return post<{ commission: DeskCommission }>(token, `${MTR}/referrals/${referralId}/commission`, body);
}

export function transitionCommission(token: string, commissionId: string, status: CommissionStatus, note?: string) {
  return post<{ commission: DeskCommission }>(token, `${MTR}/commissions/${commissionId}/transition`, { status, note });
}

// ---------------------------------------------------------------------------
// App Builder (backend/app/builder): requirements-driven multi-page projects.
// Generated projects are static files; the preview is a signed, sandboxed URL.
// ---------------------------------------------------------------------------

export type BuilderRunState = "queued" | "planning" | "generating" | "validating" | "repairing" | "ready" | "failed" | "cancelled";
export const BUILDER_ACTIVE_STATES: BuilderRunState[] = ["queued", "planning", "generating", "validating", "repairing"];

export interface BuilderFeature {
  key: string;
  label: string;
  status: "implemented" | "client_side" | "needs_setup" | "unsupported";
  note: string;
}

export interface BuilderRoute {
  path: string;
  title: string;
  nav: boolean;
  detail: boolean;
}

export interface BuilderProject {
  id: string;
  name: string;
  slug: string;
  status: "new" | "working" | "ready" | "failed";
  current_version_id: string | null;
  published_version_id: string | null;
  published_at: string | null;
  routes: BuilderRoute[];
  features: BuilderFeature[];
  assumptions: string[];
  design: Record<string, unknown> | null;
  locked_paths: string[];
  updated_at: string | null;
}

export interface BuilderIssue {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
}

export interface BuilderValidation {
  ok: boolean;
  errors: number;
  warnings: number;
  checks: Record<string, boolean>;
  stats: Record<string, number>;
  issues?: BuilderIssue[];
}

export interface BuilderRun {
  id: string;
  project_id: string;
  kind: "create" | "edit";
  state: BuilderRunState;
  source: "ai" | "deterministic" | null;
  progress: { at: string; state: BuilderRunState; message: string }[];
  error: string | null;
  validation: BuilderValidation | null;
  usage: { calls?: number; input_tokens?: number; output_tokens?: number; models?: string[] };
  repair_attempts: number;
  cancel_requested: boolean;
  result_version_id: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface BuilderVersion {
  id: string;
  number: number;
  kind: "create" | "edit" | "file_edit" | "rollback";
  summary: string;
  prompt: string;
  created_at: string;
  changes: { added?: string[]; removed?: string[]; changed?: string[] };
  validation: Partial<BuilderValidation>;
}

export interface BuilderMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  run_id: string | null;
  created_at: string;
}

export const builderApi = {
  list: (token: string) => request<BuilderProject[]>("/api/v1/builder/projects", { headers: authHeaders(token) }),
  create: (token: string, prompt: string, name?: string) =>
    request<{ project: BuilderProject; run: BuilderRun }>("/api/v1/builder/projects", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ prompt, name: name || null }) }),
  importSite: (token: string, name: string, files: Record<string, string>) =>
    request<{ project: BuilderProject; validation: BuilderValidation }>("/api/v1/builder/projects/import", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ name, files }) }),
  get: (token: string, id: string) => request<{ project: BuilderProject; latest_run: BuilderRun | null }>(`/api/v1/builder/projects/${id}`, { headers: authHeaders(token) }),
  remove: (token: string, id: string) => request<void>(`/api/v1/builder/projects/${id}`, { method: "DELETE", headers: authHeaders(token) }),
  run: (token: string, id: string, runId: string) => request<BuilderRun>(`/api/v1/builder/projects/${id}/runs/${runId}`, { headers: authHeaders(token) }),
  cancel: (token: string, id: string, runId: string) => request<BuilderRun>(`/api/v1/builder/projects/${id}/runs/${runId}/cancel`, { method: "POST", headers: authHeaders(token) }),
  send: (token: string, id: string, message: string) => request<{ run: BuilderRun }>(`/api/v1/builder/projects/${id}/messages`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ message }) }),
  messages: (token: string, id: string) => request<BuilderMessage[]>(`/api/v1/builder/projects/${id}/messages`, { headers: authHeaders(token) }),
  versions: (token: string, id: string) => request<BuilderVersion[]>(`/api/v1/builder/projects/${id}/versions`, { headers: authHeaders(token) }),
  restore: (token: string, id: string, versionId: string) => request<BuilderVersion>(`/api/v1/builder/projects/${id}/versions/${versionId}/restore`, { method: "POST", headers: authHeaders(token) }),
  files: (token: string, id: string) => request<{ version_id: string; files: { path: string; sha: string; size: number }[]; validation: BuilderValidation }>(`/api/v1/builder/projects/${id}/files`, { headers: authHeaders(token) }),
  file: (token: string, id: string, path: string) => request<{ path: string; content: string }>(`/api/v1/builder/projects/${id}/files/${path}`, { headers: authHeaders(token) }),
  saveFile: (token: string, id: string, path: string, content: string) =>
    request<BuilderVersion>(`/api/v1/builder/projects/${id}/files/${path}`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ content }) }),
  previewToken: (token: string, id: string) => request<{ url: string; expires_at: number; version_id: string }>(`/api/v1/builder/projects/${id}/preview-token`, { method: "POST", headers: authHeaders(token) }),
  publish: (token: string, id: string, acknowledgeExamples: boolean) =>
    request<{ project: BuilderProject; url: string }>(`/api/v1/builder/projects/${id}/publish`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ acknowledge_examples: acknowledgeExamples }) }),
  unpublish: (token: string, id: string) => request<{ project: BuilderProject }>(`/api/v1/builder/projects/${id}/publish`, { method: "DELETE", headers: authHeaders(token) }),
  exportUrl: (id: string) => `${API_URL}/api/v1/builder/projects/${id}/export`,
  async downloadExport(token: string, id: string, filename: string) {
    const res = await fetch(`${API_URL}/api/v1/builder/projects/${id}/export`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new ApiError(res.status, "Could not export the project");
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  },
};


// --- Operating crew: the standing AI team that runs the business from the tenant's playbook ---
export type OperatingCrewMember = { key: string; name: string; purpose: string; trigger: string; status: string; running: boolean; switched_off?: boolean; agent_id: string | null };
export type OperatingCrew = { verticals: string[]; members: OperatingCrewMember[]; running: number; total: number; auto_provision?: boolean };
export type OperatingCrewProvision = { verticals: string[]; created: string[]; already_running: string[]; skipped_tools: Record<string, string[]>; failed: Record<string, string> };

export function getOperatingCrew(token: string) {
  return request<OperatingCrew>("/api/v1/operating-crew", { headers: authHeaders(token) });
}

export type CrewActivityMember = {
  key: string;
  name: string;
  agent_id: string | null;
  runs: number;
  failed: number;
  last: { status: string; at: string; trigger: string; summary: string | null } | null;
};
export type CrewActivity = { days: number; members: CrewActivityMember[] };

/** What each crew member last did and how its recent runs went (read-only). */
export function getCrewActivity(token: string, days = 7) {
  return request<CrewActivity>(`/api/v1/operating-crew/activity?days=${days}`, { headers: authHeaders(token) });
}

// --- Setup plan: what it takes to run this business on Klaros, the same for every business ---
export type SetupStep = { key: string; title: string; why: string; owner: "klaros" | "you"; state: "done" | "todo" | "platform"; href: string | null };
export type SetupPlan = { verticals: string[]; crew: { running: number; total: number }; steps: SetupStep[]; todo: number; activated?: string[] };

export function getSetupPlan(token: string) {
  return request<SetupPlan>("/api/v1/setup-plan", { headers: authHeaders(token) });
}

export function activateSetupPlan(token: string) {
  return request<SetupPlan>("/api/v1/setup-plan/activate", { method: "POST", headers: authHeaders(token) });
}

/** Which external AI providers the OWNER allows to process this business's own data (owner-only to change; requires an acknowledgement). */
export type AIProcessingSetting = { external_providers: string[]; acknowledged_by?: string | null; acknowledged_at?: string | null };

export function getAIProcessing(token: string) {
  return request<AIProcessingSetting>("/api/v1/tenant/settings/ai-processing", { headers: authHeaders(token) });
}

export function updateAIProcessing(token: string, body: { external_providers: string[]; acknowledged: boolean }) {
  return request<AIProcessingSetting>("/api/v1/tenant/settings/ai-processing", {
    method: "PUT",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** The tenant's own crew choices: set the crew up automatically, and which members are switched off (the full list each time). */
export function updateOperatingCrewSettings(token: string, body: { auto_provision?: boolean; disabled_members?: string[] }) {
  return request<{ auto_provision: boolean; disabled_members: string[] }>("/api/v1/operating-crew/settings", {
    method: "PUT",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function provisionOperatingCrew(token: string) {
  return request<OperatingCrewProvision>("/api/v1/operating-crew/provision", { method: "POST", headers: authHeaders(token) });
}

// --- Own site upload and custom domains ---

export interface HostedUpload { id: string; version: number; status: "DRAFT" | "PUBLISHED" | "ARCHIVED"; source_name: string; file_count: number; total_bytes: number; created_at: string | null; published_at: string | null }
export interface HostedDomain {
  id: string; hostname: string; status: "PENDING" | "VERIFIED"; verified_at: string | null;
  txt_name: string; txt_value: string; dns_target: { a_record: string; cname: string };
  edge_status: "NOT_AUTOMATED" | "REGISTERING" | "WAITING_FOR_DNS" | "LIVE" | "ERROR"; edge_detail: string | null; automated: boolean;
}
export interface SiteHostingOverview { tenant_id: string; uploads: HostedUpload[]; domains: HostedDomain[] }

export const apiBaseUrl = API_URL;
export function getSiteHosting(token: string) {
  return request<SiteHostingOverview>("/api/v1/site-hosting", { headers: authHeaders(token) });
}
export function uploadHostedSite(token: string, filename: string, contentBase64: string) {
  return request<HostedUpload>("/api/v1/site-hosting/uploads", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ filename, content_base64: contentBase64 }) });
}
export function publishHostedSite(token: string, id: string) {
  return request<HostedUpload>(`/api/v1/site-hosting/uploads/${id}/publish`, { method: "POST", headers: authHeaders(token) });
}
export function unpublishHostedSite(token: string) {
  return request<{ unpublished: number }>("/api/v1/site-hosting/unpublish", { method: "POST", headers: authHeaders(token) });
}
export function addHostedDomain(token: string, hostname: string) {
  return request<HostedDomain>("/api/v1/site-hosting/domains", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ hostname }) });
}
export function verifyHostedDomain(token: string, id: string) {
  return request<{ verified: boolean; domain: HostedDomain }>(`/api/v1/site-hosting/domains/${id}/verify`, { method: "POST", headers: authHeaders(token) });
}
export function removeHostedDomain(token: string, id: string) {
  return request<void>(`/api/v1/site-hosting/domains/${id}`, { method: "DELETE", headers: authHeaders(token) });
}

// --- Clinic commercial terms ---

export interface ClinicTerms {
  set: boolean; commission_basis: "PERCENTAGE" | "FLAT" | null; commission_percentage: string | null; flat_amount: string | null; currency: string | null; qualifying_outcome: string | null;
  agreement_reference: string | null;
}
export function getClinicTerms(token: string, providerId: string) {
  return request<{ terms: ClinicTerms }>(`${MTR}/providers/${providerId}/terms`, { headers: authHeaders(token) });
}
export function saveClinicTerms(token: string, providerId: string, terms: Partial<Record<keyof ClinicTerms, string | null>>) {
  return request<{ terms: ClinicTerms }>(`${MTR}/providers/${providerId}/terms`, { method: "PUT", headers: authHeaders(token), body: JSON.stringify(terms) });
}

export interface ClinicScorecard { sent: number; accepted: number; declined: number; unanswered: number; treatments_completed: number; acceptance_rate: number | null; avg_response_hours: number | null }
export type OnboardingStage = "needs_contact" | "ready_to_invite" | "awaiting_reply" | "needs_terms" | "needs_agreement" | "needs_verification" | "live";
export interface ClinicAgreementRow { provider_id: string; name: string; country: string; verification_status: string; referrals_sent: number; terms: ClinicTerms; stage?: OnboardingStage; next_step?: string; scorecard?: ClinicScorecard }
export function getClinicAgreements(token: string) {
  return request<{ clinics: ClinicAgreementRow[]; with_terms: number; without_terms: number; stages?: Record<OnboardingStage, number> }>(`${MTR}/agreements`, { headers: authHeaders(token) });
}

export interface QuoteCommission { agreed: boolean; basis: string | null; percentage: string | null; flat_amount: string | null; currency: string | null; estimated: string | null; estimated_currency: string | null }
export interface ClinicQuoteRow {
  id: string; provider_id: string; provider_name: string; country: string | null; verified: boolean; procedure: string | null;
  amount: string; currency: string; includes: string; excludes: string | null; valid_until: string | null; expired: boolean; reference: string | null;
  recorded_at: string | null; lowest_in_currency: boolean; disclosure: string;
  /** Present for managers only. */
  commission?: QuoteCommission;
}
export interface LeadQuotes { lead_id: string; quotes: ClinicQuoteRow[]; order_note: string; general_disclosure: string; currencies: string[] }
export interface NewClinicQuote { provider_id: string; procedure_id?: string; amount: string; currency: string; includes: string; excludes?: string; valid_until?: string; reference?: string }
export function getLeadQuotes(token: string, leadId: string) {
  return request<LeadQuotes>(`${MTR}/leads/${leadId}/quotes`, { headers: authHeaders(token) });
}
export function recordLeadQuote(token: string, leadId: string, body: NewClinicQuote) {
  return request<LeadQuotes>(`${MTR}/leads/${leadId}/quotes`, { method: "POST", headers: authHeaders(token), body: JSON.stringify(body) });
}
export function withdrawLeadQuote(token: string, quoteId: string) {
  return request<LeadQuotes>(`${MTR}/quotes/${quoteId}/withdraw`, { method: "POST", headers: authHeaders(token) });
}

export function getBusinessName(token: string) {
  return request<{ name: string }>("/api/v1/organization/name", { headers: authHeaders(token) });
}
export interface RenameResult { name: string; unchanged?: boolean; organization: boolean; medical_tourism_profile: boolean; blueprint: boolean; content_topics: boolean }
export function renameBusiness(token: string, name: string) {
  return request<RenameResult>("/api/v1/organization/name", { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ name }) });
}

export interface ClinicContact { contact_email?: string; contact_phone?: string; city?: string; address?: string }
export function updateClinicContact(token: string, providerId: string, contact: ClinicContact) {
  return request<{ provider: { id: string; name: string; contact_email: string | null; contact_phone: string | null; city: string | null; address: string | null } }>(
    `${MTR}/providers/${providerId}/contact`, { method: "PATCH", headers: authHeaders(token), body: JSON.stringify(contact) });
}

export interface CleanupClinic { id: string; name: string; country: string; city: string | null; verified: boolean; has_terms: boolean; has_email: boolean; live_referrals: number }
export interface ClinicCleanupPreview { groups: { keep: CleanupClinic; redundant: CleanupClinic[] }[]; junk: CleanupClinic[]; suggested_ids: string[]; active_clinics: number }
export function getClinicCleanup(token: string) {
  return request<ClinicCleanupPreview>(`${MTR}/clinics/cleanup`, { headers: authHeaders(token) });
}
export function applyClinicCleanup(token: string, providerIds: string[]) {
  return request<{ suspended: number }>(`${MTR}/clinics/cleanup/apply`, { method: "POST", headers: authHeaders(token), body: JSON.stringify({ provider_ids: providerIds }) });
}

export interface InboxReply { id: string; entity_type: "lead" | "provider"; entity_id: string; about: string | null; from_address: string; from_name: string | null; subject: string | null; body_text: string | null; body_stored: boolean; sender_matches: boolean; attachment_count: number; received_at: string }
export function getInboxReplies(token: string) {
  return request<{ replies: InboxReply[] }>("/api/v1/inbox/replies", { headers: authHeaders(token) });
}

// --- One-click connectors: one list for every outside service a business can connect (QuickBooks, ads, WhatsApp, bank feed, e-signature). ---

export interface ConnectorField {
  name: string;
  label: string;
  secret: boolean;
  help: string;
}

export interface ConnectorRow {
  key: string;
  name: string;
  category: string;
  description: string;
  mode: "oauth" | "link" | "credentials";
  built_in: boolean;
  platform_ready: boolean;
  missing_platform_settings: string[];
  redirect_uri: string | null;
  start_path: string | null;
  owner_steps: string[];
  fields: ConnectorField[];
  status: string;
  last_error: string | null;
  external_account_id: string | null;
}

export function listConnectors(token: string) {
  return request<ConnectorRow[]>("/api/v1/integrations/connectors", { headers: authHeaders(token) });
}

export function startConnector(token: string, key: string, startPath?: string | null) {
  if (startPath) {
    return request<Record<string, string>>(`/api/v1${startPath}`, { headers: authHeaders(token) });
  }
  return request<Record<string, string>>(`/api/v1/integrations/connectors/${key}/start`, {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function completeConnector(token: string, key: string, params: Record<string, unknown>) {
  return request<ConnectorRow>(`/api/v1/integrations/connectors/${key}/complete`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ params }),
  });
}

// --- Bank feed (Plaid): connected accounts, imported transactions and their match to invoices. Money values are strings. ---

export interface BankFeedAccounts {
  connected: boolean;
  connection_status: string;
  connection_error: string | null;
  last_sync_at: string | null;
  last_sync_status: string | null;
  last_sync_error: string | null;
  accounts: { id: string; name: string; mask: string | null; type: string | null; subtype: string | null; current_balance: string | null; currency: string; last_synced_at: string | null }[];
}

export interface BankTransactionRow {
  id: string;
  posted_date: string;
  amount: string;
  currency: string;
  description: string | null;
  merchant: string | null;
  pending: boolean;
  direction: "IN" | "OUT";
  match_status: "UNMATCHED" | "SUGGESTED" | "MATCHED" | "IGNORED";
  matched_entity_id: string | null;
  match_candidates: { invoice_id: string; invoice_number: string; score: number; reason: string }[] | null;
}

export function getBankFeedAccounts(token: string) {
  return request<BankFeedAccounts>("/api/v1/bank-feed/accounts", { headers: authHeaders(token) });
}

export function listBankTransactions(token: string, status?: string) {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  return request<BankTransactionRow[]>(`/api/v1/bank-feed/transactions${q}`, { headers: authHeaders(token) });
}

export function syncBankFeed(token: string) {
  return request<{ status: string; added: number; modified: number; removed: number; message: string | null }>("/api/v1/bank-feed/sync", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function matchBankTransaction(token: string, id: string, invoiceId: string) {
  return request<BankTransactionRow>(`/api/v1/bank-feed/transactions/${id}/match`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ entity_type: "invoice", entity_id: invoiceId }),
  });
}

export function ignoreBankTransaction(token: string, id: string) {
  return request<BankTransactionRow>(`/api/v1/bank-feed/transactions/${id}/ignore`, { method: "POST", headers: authHeaders(token) });
}

export function getWhatsAppWebhookInfo(token: string) {
  return request<{ callback_url: string; verify_token: string; signature_check: boolean; note?: string }>("/api/v1/integrations/whatsapp/webhook-info", {
    headers: authHeaders(token),
  });
}

// --- Clinic outreach (shadow mode only: nothing is sent) ---

export interface OutreachConfig {
  term_sheet: { basis: "PERCENTAGE" | "FLAT"; min_value: string; max_value: string; payment_days: number; currency: string; qualifying_outcome: string };
  sender: { display_name: string; signature: string; company_name: string; postal_address: string };
  limits: { daily_cap: number; ramp_start: number; max_emails_per_clinic: number; send_window_start: number; send_window_end: number; weekdays_only: boolean };
  countries: string[];
}

export interface EligibleOutreachClinic {
  id: string;
  name: string;
  country: string | null;
  city: string | null;
  has_email: boolean;
}

export interface OutreachClinicRow {
  provider_id: string;
  name: string;
  country: string | null;
  city: string | null;
  stage: string;
  contact_email: string | null;
  contact_source: string | null;
  contact_checked_at: string | null;
}

export interface OutreachCampaignDetail {
  campaign: { id: string; name: string; status: string };
  config: OutreachConfig | null;
  mode: string;
  funnel: Record<string, number>;
  clinics: OutreachClinicRow[];
  /** Present once the campaign is live. */
  live?: OutreachLiveStats;
}

export interface OutreachLiveStats {
  sent_total: number;
  sent_today: number;
  replies: number;
  interested: number;
  asked_terms: number;
  bounced: number;
  opted_out: number;
  declined: number;
  needs_person: number;
}

export interface OutreachFindContactsResult {
  status: string;
  checked: number;
  found: number;
  no_email: number;
  search_failed: number;
  search_configured: boolean;
}

export function listEligibleOutreachClinics(token: string, countries: string[]) {
  return request<{ clinics: EligibleOutreachClinic[] }>(`/api/v1/outreach/eligible-clinics?countries=${encodeURIComponent(countries.join(","))}`, {
    headers: authHeaders(token),
  });
}

export function createOutreachCampaign(token: string, body: { name: string; config: OutreachConfig; provider_ids?: string[] }) {
  return request<{ campaign_id: string }>("/api/v1/outreach/campaigns", {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify(body),
  });
}

/** A 404 means the id is not a clinic outreach campaign (or not this workspace's), so callers fall back to the ordinary campaign page. */
export function getOutreachCampaign(token: string, campaignId: string) {
  return request<OutreachCampaignDetail>(`/api/v1/outreach/campaigns/${campaignId}`, { headers: authHeaders(token) });
}

export function findOutreachContacts(token: string, campaignId: string) {
  return request<OutreachFindContactsResult>(`/api/v1/outreach/campaigns/${campaignId}/find-contacts`, { method: "POST", headers: authHeaders(token) });
}

export function setOutreachContact(token: string, campaignId: string, providerId: string, email: string) {
  return request<{ status: string }>(`/api/v1/outreach/campaigns/${campaignId}/contacts/${providerId}`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ email }),
  });
}

export function startOutreachCampaign(token: string, campaignId: string) {
  return request<{ status: string }>(`/api/v1/outreach/campaigns/${campaignId}/start`, { method: "POST", headers: authHeaders(token) });
}

export function pauseOutreachCampaign(token: string, campaignId: string) {
  return request<{ status: string }>(`/api/v1/outreach/campaigns/${campaignId}/pause`, { method: "POST", headers: authHeaders(token) });
}

export function stopOutreachCampaign(token: string, campaignId: string) {
  return request<{ status: string }>(`/api/v1/outreach/campaigns/${campaignId}/stop`, { method: "POST", headers: authHeaders(token) });
}

// --- Outreach wording and shadow review (drafts only: nothing is sent) ---

export interface OutreachBlocks {
  status: "DRAFT" | "APPROVED";
  version: number;
  approved_by: string | null;
  approved_at: string | null;
  blocks: Record<string, string>;
}

export interface OutreachMessageRow {
  id: string;
  provider_id: string;
  clinic: string;
  kind: string;
  status: string;
  subject: string;
  scheduled_for: string | null;
  review_mark: "GOOD" | "FLAGGED" | null;
  review_reason: string | null;
  blocked_reason: string | null;
  body?: string;
}

export interface OutreachSequenceMessage {
  kind: string;
  subject: string;
  body: string;
  problems: string[];
}

export interface OutreachShadowProgress {
  days_in_shadow: number;
  shadow_messages: number;
  reviewed: number;
  flagged: number;
  flagged_share: number;
  blocked: number;
  engine_last_run_at: string | null;
  blocks_status: "DRAFT" | "APPROVED";
  needs_you: { provider_id: string; clinic: string; reason: string }[];
  next_sends: { provider_id: string; clinic: string; kind: string; next_action_at: string | null }[];
  try_a_reply_tests: number;
  try_a_reply_available: boolean;
  golive_checks?: OutreachGoLiveChecks;
}

export interface OutreachGoLiveChecks {
  shadow_days: { required: number; actual: number; ok: boolean };
  reviewed: { required: number; actual: number; flagged_share: number; max_flagged_share: number; ok: boolean };
  reply_tests: { required_kinds: string[]; covered: string[]; total: number; ok: boolean };
  settings: { ok: boolean };
  all_ok: boolean;
}

export interface OutreachReplyTry {
  label: string;
  confidence: number;
  reasons: string[];
  next_stage: string | null;
  suppress: boolean;
  handoff_reason: string | null;
  problems: string[];
  draft: { subject: string; body: string } | null;
}

export function getOutreachBlocks(token: string) {
  return request<OutreachBlocks>("/api/v1/outreach/blocks", { headers: authHeaders(token) });
}

export function saveOutreachBlocks(token: string, blocks: Record<string, string>) {
  return request<OutreachBlocks>("/api/v1/outreach/blocks", { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ blocks }) });
}

export function approveOutreachBlocks(token: string) {
  return request<OutreachBlocks>("/api/v1/outreach/blocks/approve", { method: "POST", headers: authHeaders(token) });
}

export function listOutreachMessages(token: string, campaignId: string, params: { stage?: string; status?: string; review?: string; limit?: number; offset?: number } = {}) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== "" && q.set(k, String(v)));
  const qs = q.toString();
  return request<{ items: OutreachMessageRow[]; total: number }>(`/api/v1/outreach/campaigns/${campaignId}/messages${qs ? `?${qs}` : ""}`, { headers: authHeaders(token) });
}

export function getOutreachMessage(token: string, campaignId: string, messageId: string) {
  return request<OutreachMessageRow>(`/api/v1/outreach/campaigns/${campaignId}/messages/${messageId}`, { headers: authHeaders(token) });
}

export function reviewOutreachMessage(token: string, campaignId: string, messageId: string, mark: "GOOD" | "FLAGGED" | null, reason?: string) {
  return request<{ status: string }>(`/api/v1/outreach/campaigns/${campaignId}/messages/${messageId}/review`, {
    method: "PUT",
    headers: authHeaders(token),
    body: JSON.stringify({ mark, reason: reason ?? null }),
  });
}

export function previewOutreachSequence(token: string, campaignId: string, providerId: string) {
  return request<{ messages: OutreachSequenceMessage[] }>(`/api/v1/outreach/campaigns/${campaignId}/clinics/${providerId}/preview-sequence`, { headers: authHeaders(token) });
}

export function getOutreachShadowProgress(token: string, campaignId: string) {
  return request<OutreachShadowProgress>(`/api/v1/outreach/campaigns/${campaignId}/shadow-progress`, { headers: authHeaders(token) });
}

export function tryOutreachReply(token: string, campaignId: string, text: string, providerId?: string) {
  return request<OutreachReplyTry>(`/api/v1/outreach/campaigns/${campaignId}/try-reply`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ text, provider_id: providerId ?? null }),
  });
}

export function goLiveOutreachCampaign(token: string, campaignId: string) {
  return request<{ status: string; mode: string; clinics_restarted: number }>(`/api/v1/outreach/campaigns/${campaignId}/go-live`, {
    method: "POST",
    headers: authHeaders(token),
    body: JSON.stringify({ confirm: true }),
  });
=======

// --- Medical Tourism pilot ---------------------------------------------------------------------------

export interface PilotKnowledgeCategory {
  key: string;
  title: string;
  path: string;
  exists: boolean;
  provenance: string | null;
  placeholder: boolean;
  verified: boolean;
}

export interface MedicalTourismPilotReadiness {
  demo_mode?: string | null;
  providers: number;
  procedures: number;
  patient_leads: number;
  knowledge: { categories: PilotKnowledgeCategory[]; total: number; seeded: number; verified: number; placeholders: number };
  workforce_status: string;
  ready_for_live_patients: boolean;
  blockers: string[];
  halla_side_gap: string;
}

export interface MedicalTourismPilotAgent {
  key: string;
  name: string;
  purpose: string;
  responsibilities: string[];
  never: string[];
  hands_over_when: string[];
  knowledge_categories: string[];
  deployment_status: string;
}

export interface MedicalTourismPilotBlueprint {
  version: string;
  ai_workforce: { deployment_status: string; agents: MedicalTourismPilotAgent[]; halla_side_gap: string };
  human_escalation: { triggers: string[] };
  customer_journey: string[];
  qualification_criteria: { qualified_threshold: number; required_for_qualified: string[] };
  kpis: string[];
}

export function getPilotReadiness(token: string) {
  return request<MedicalTourismPilotReadiness>("/api/v1/medical-tourism/pilot/readiness", { headers: authHeaders(token) });
}

export function getPilotBlueprint(token: string) {
  return request<MedicalTourismPilotBlueprint>("/api/v1/medical-tourism/pilot/blueprint", { headers: authHeaders(token) });
}

export function seedPilotKnowledge(token: string) {
  return request<{ created: string[]; existing: string[] }>("/api/v1/medical-tourism/pilot/knowledge/seed", {
    method: "POST",
    headers: authHeaders(token),
  });
}

export function assignPatientProvider(token: string, patientLeadId: string, providerId: string) {
  return request<{ provider_id: string; consultations_attached: number }>(
    `/api/v1/medical-tourism/patient-leads/${patientLeadId}/provider`,
    { method: "PUT", headers: authHeaders(token), body: JSON.stringify({ provider_id: providerId }) }
  );
}

// ---------------------------------------------------------------------------
// Dropshipping pilot (Klaros-side records only: no payment, supplier or carrier integration)
// ---------------------------------------------------------------------------

export interface DropshippingMetric {
  key: string;
  label: string;
  value: number | string | null;
  quality: "REAL" | "UNAVAILABLE" | "MOCKED";
  note?: string;
  route?: string;
}

export interface DropshippingOverview {
  demo_mode?: string | null;
  dashboard: {
    metrics: DropshippingMetric[];
    funnel: { stage: string; label: string; count: number }[];
    breakdowns: { key: string; label: string; items: { label: string; value: number }[] }[];
    follow_up: Record<string, number>;
    attention: { id: string; label: string; count?: number; route?: string }[];
    mocked: { orders: number; label: string; note: string };
    data_quality: Record<string, string>;
  };
  readiness: {
    products: number;
    knowledge: { categories: PilotKnowledgeCategory[]; total: number; seeded: number; verified: number; placeholders: number };
    blockers: string[];
    ready_for_live_customers: boolean;
    workforce_label: string;
    halla_side_gap: string;
  };
  workforce: {
    status: string;
    label: string;
    halla_side_gap: string;
    agents: { key: string; name: string; purpose: string; never: string[]; deployment_status: string }[];
  };
}

export interface DropshippingProduct {
  id: string;
  sku: string;
  name: string;
  category: string | null;
  status: string;
  currency: string | null;
  selling_price: string | null;
  margin_pct: string | null;
  availability_status: string;
  stock_quantity: number | null;
  delivery_window: string | null;
  return_eligible: boolean | null;
  data_gaps: string[];
}

export interface DropshippingEnquiry {
  id: string;
  lead_id: string;
  name: string | null;
  product_name: string | null;
  quantity: number | null;
  shipping_country: string | null;
  purchase_intent: string | null;
  safety_flagged: boolean;
  safety_category: string | null;
  pilot: { stage: string; stage_label?: string } | null;
}

export interface DropshippingOrder {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  fulfillment_status: string;
  total: string | null;
  currency: string | null;
  data_origin: string;
  fulfillment_adapter: string;
  ship_to_country: string | null;
}

export interface DropshippingReturn {
  id: string;
  order_id: string;
  status: string;
  reason_code: string;
  eligibility: string;
  refund_status: string;
  has_reason_detail?: boolean;
}

export interface DropshippingReviewQueue {
  enquiries: { lead_id: string; name: string | null; safety_category: string | null; stage: string | null }[];
  returns: DropshippingReturn[];
  failed_orders: { id: string; order_number: string }[];
}

function dsGet<T>(token: string, path: string) {
  return request<T>(`/api/v1/dropshipping${path}`, { headers: authHeaders(token) });
}

export const getDropshippingOverview = (token: string) => dsGet<DropshippingOverview>(token, "/pilot/overview");
export const listDropshippingProducts = (token: string) => dsGet<{ products: DropshippingProduct[]; total: number }>(token, "/products?limit=50");
export const listDropshippingEnquiries = (token: string) => dsGet<{ enquiries: DropshippingEnquiry[]; total: number }>(token, "/enquiries?limit=50");
export const listDropshippingOrders = (token: string) => dsGet<{ orders: DropshippingOrder[]; total: number }>(token, "/orders?limit=50");
export const listDropshippingReturns = (token: string) => dsGet<{ returns: DropshippingReturn[]; total: number }>(token, "/returns?limit=50");
export const getDropshippingReviewQueue = (token: string) => dsGet<DropshippingReviewQueue>(token, "/review-queue");
export function seedDropshippingKnowledge(token: string) {
  return request<{ created: string[]; existing: string[] }>("/api/v1/dropshipping/pilot/knowledge/seed", { method: "POST", headers: authHeaders(token) });
}

// ---------------------------------------------------------------------------
// Pilot activation (generic over verticals): readiness, blockers, local synthetic demo
// ---------------------------------------------------------------------------

export type PilotStatus = "READY" | "BLOCKED" | "NOT_READY" | "DEMO_ONLY";

export interface PilotDimension {
  status: PilotStatus;
  reasons: string[];
}

export interface PilotBlocker {
  key: string;
  blocker: string;
  why: string;
  owner: string;
  what_is_needed: string;
  status: "OPEN" | "BLOCKED_EXTERNAL" | "RESOLVED";
}

export interface PilotChainNode {
  key: string;
  label: string;
  status: PilotStatus;
  detail: string;
}

export interface PilotReport {
  key: string;
  title: string;
  enabled: boolean;
  mode: "UNSET" | "DEMO_SYNTHETIC";
  demo_label: string | null;
  demo_seeded_at: string | null;
  status: PilotStatus;
  dimensions: Record<string, PilotDimension>;
  checks: { key: string; dimension: string; status: PilotStatus; reason: string }[];
  blockers: PilotBlocker[];
  chain: PilotChainNode[];
  halla_limitation: string;
}

export interface PilotsOverview {
  pilots: Pick<PilotReport, "key" | "title" | "enabled" | "mode" | "demo_label" | "status" | "dimensions" | "blockers">[];
  production_ready_count: number;
  halla_limitation: string;
}

export const getPilotsOverview = (token: string) => request<PilotsOverview>("/api/v1/pilots", { headers: authHeaders(token) });
export const getPilotReport = (token: string, key: string) => request<PilotReport>(`/api/v1/pilots/${key}`, { headers: authHeaders(token) });
export function seedPilotDemo(token: string, key: string) {
  return request<{ already_seeded: boolean; summary: Record<string, unknown> }>(`/api/v1/pilots/${key}/demo/seed`, { method: "POST", headers: authHeaders(token) });
>>>>>>> Stashed changes
}
