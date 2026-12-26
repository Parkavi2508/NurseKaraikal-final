import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { timingSafeEqual, createHmac, createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import writeXlsxFile, { type Row, type Sheet, type FileContent } from 'write-excel-file/node';
import { CLINICAL_MODULES, WASTE_ITEMS, PPE_STEPS, PEP_ALGORITHM } from './src/data/clinicalData.js';
import { getTrustedQuestionsForModule } from './src/data/questionBank.js';
import { SessionResult, SafetyModule } from './src/types/clinical.js';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const rawPort = (process.env.PORT || '').trim();
const parsedPort = rawPort ? Number(rawPort) : NaN;
const PORT =
  Number.isFinite(parsedPort) &&
  Number.isInteger(parsedPort) &&
  parsedPort >= 1 &&
  parsedPort <= 65535
    ? parsedPort
    : 3000;

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ limit: '1mb', extended: true }));

// Baseline HTTP security headers (compatible with Cloudflare proxy & iframe previews)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (
    process.env.NODE_ENV === 'production' ||
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https'
  ) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Prevent CDN/browser caching on all dynamic API responses and /dataset (Cloudflare-safe)
const applyNoStoreHeaders = (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
};
app.use('/api', applyNoStoreHeaders);
app.use('/dataset', applyNoStoreHeaders);

// Server-only Supabase Privileged Client
// NEVER fall back to frontend anon/publishable keys on the server.
const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

let supabaseAdmin: SupabaseClient<any, any, any> | null = null;
if (isValidHttpUrl(supabaseUrl) && supabaseServiceRoleKey) {
  try {
    supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    console.log('[NurseSafe] Supabase privileged server client initialized.');
  } catch (err: any) {
    console.warn('[NurseSafe] Failed to initialize Supabase server client:', err?.message || 'Invalid configuration');
    supabaseAdmin = null;
  }
} else if (supabaseUrl && !isValidHttpUrl(supabaseUrl)) {
  console.warn('[NurseSafe] SUPABASE_URL is not a valid HTTP/HTTPS URL. Protected persistence and auth endpoints will fail closed (503).');
} else {
  console.warn('[NurseSafe] Supabase server credentials (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY) are not configured. Protected persistence and auth endpoints will fail closed (503).');
}

// ---------------------------------------------------------------------------
// RATE LIMITING (BOUNDED, EXPIRED-ENTRY PRUNING, CLOUDFLARE CLIENT IP AWARE)
// ---------------------------------------------------------------------------
interface RateRecord {
  count: number;
  resetTime: number;
}

const MAX_RATE_ENTRIES = 10_000;
const globalRateMap = new Map<string, RateRecord>();
const strictRateMap = new Map<string, RateRecord>();
const feedbackSubmitRateMap = new Map<string, RateRecord>();
const feedbackDupMap = new Map<string, number>();

function pruneRateMap(store: Map<string, RateRecord>, now: number) {
  for (const [key, entry] of store) {
    if (now > entry.resetTime) {
      store.delete(key);
    }
  }
  // Hard cap guard against memory exhaustion under IP rotation
  if (store.size >= MAX_RATE_ENTRIES) {
    const excess = store.size - MAX_RATE_ENTRIES + 1;
    let removed = 0;
    for (const key of store.keys()) {
      store.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }
}

function pruneExpiryMap(store: Map<string, number>, now: number) {
  for (const [key, expiresAt] of store) {
    if (now > expiresAt) {
      store.delete(key);
    }
  }
  if (store.size >= MAX_RATE_ENTRIES) {
    const excess = store.size - MAX_RATE_ENTRIES + 1;
    let removed = 0;
    for (const key of store.keys()) {
      store.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }
}

const rateSweepInterval = setInterval(() => {
  const now = Date.now();
  pruneRateMap(globalRateMap, now);
  pruneRateMap(strictRateMap, now);
  pruneRateMap(feedbackSubmitRateMap, now);
  pruneExpiryMap(feedbackDupMap, now);
}, 5 * 60 * 1000);
rateSweepInterval.unref?.();

const CLOUDFLARE_ORIGIN_SECRET_HEADER = 'x-cloudflare-origin-secret';

function hasValidCloudflareOriginSecret(req: Request): boolean {
  const expected = (process.env.CLOUDFLARE_ORIGIN_SECRET || '').trim();
  if (!expected) return false;
  const provided = req.headers[CLOUDFLARE_ORIGIN_SECRET_HEADER];
  if (typeof provided !== 'string') return false;
  const trimmed = provided.trim();
  if (!trimmed) return false;
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(trimmed, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

export function getClientIp(req: Request): string {
  if (hasValidCloudflareOriginSecret(req)) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string') {
      const candidate = cfIp.trim();
      if (candidate && !candidate.includes(',') && isIP(candidate) !== 0) {
        return candidate;
      }
    }
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter(store: Map<string, RateRecord>, windowMs: number, maxRequests: number, label: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    const now = Date.now();
    if (store.size >= MAX_RATE_ENTRIES) {
      pruneRateMap(store, now);
    }
    const record = store.get(ip);
    if (!record || now > record.resetTime) {
      store.set(ip, { count: 1, resetTime: now + windowMs });
      return next();
    }
    if (record.count >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(429).json({
        success: false,
        error: `Rate limit exceeded (${label}). Please wait before retrying.`
      });
      return;
    }
    record.count++;
    next();
  };
}

app.use('/api', createRateLimiter(globalRateMap, 60 * 1000, 100, 'API'));
const strictAdminRateLimiter = createRateLimiter(strictRateMap, 60 * 1000, 15, 'Admin/Auth');
const feedbackSubmitRateLimiter = createRateLimiter(feedbackSubmitRateMap, 15 * 60 * 1000, 5, 'Feedback Submission');

// Signed short-lived form token for anonymous feedback minimum-fill-time check
// Production MUST configure dedicated FEEDBACK_FORM_SECRET (never reuse Supabase keys).
const EPHEMERAL_DEV_FEEDBACK_KEY = randomBytes(32).toString('hex');
const FEEDBACK_MIN_FILL_MS = 3_000;
const FEEDBACK_TOKEN_MAX_AGE_MS = 30 * 60 * 1000;
const isProductionFeedbackEnv = () =>
  process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
let warnedMissingFeedbackSecret = false;

function getFeedbackSigningKey(): Buffer | null {
  const dedicated = (process.env.FEEDBACK_FORM_SECRET || '').trim();
  if (dedicated) {
    return createHash('sha256').update(`nursesafe-feedback-token:v1:${dedicated}`).digest();
  }
  if (isProductionFeedbackEnv()) {
    return null;
  }
  if (!warnedMissingFeedbackSecret) {
    warnedMissingFeedbackSecret = true;
    console.warn('[NurseSafe] FEEDBACK_FORM_SECRET is unset; using an ephemeral development-only key. Configure FEEDBACK_FORM_SECRET before deploying to production.');
  }
  return createHash('sha256').update(`nursesafe-feedback-token:dev:${EPHEMERAL_DEV_FEEDBACK_KEY}`).digest();
}

export function createFeedbackFormToken(issuedAtMs: number = Date.now()): string {
  const key = getFeedbackSigningKey();
  if (!key) {
    throw new Error('FEEDBACK_FORM_SECRET is required in production.');
  }
  const nonce = randomBytes(12).toString('base64url');
  const payload = `${issuedAtMs}.${nonce}`;
  const sig = createHmac('sha256', key).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyFeedbackFormToken(
  token: unknown,
  nowMs: number = Date.now()
): { valid: boolean; reason?: string; unavailable?: boolean } {
  const key = getFeedbackSigningKey();
  if (!key) {
    return {
      valid: false,
      unavailable: true,
      reason: 'Feedback verification is temporarily unavailable.'
    };
  }
  if (typeof token !== 'string') return { valid: false, reason: 'Missing form token.' };
  const parts = token.trim().split('.');
  if (parts.length !== 3) return { valid: false, reason: 'Malformed form token.' };
  const [tsRaw, nonce, sig] = parts;
  if (!/^\d{10,16}$/.test(tsRaw) || !nonce || !sig) {
    return { valid: false, reason: 'Malformed form token.' };
  }
  const payload = `${tsRaw}.${nonce}`;
  const expectedSig = createHmac('sha256', key).update(payload).digest('base64url');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(sig, 'utf8');
  if (expectedBuf.length !== providedBuf.length || !timingSafeEqual(expectedBuf, providedBuf)) {
    return { valid: false, reason: 'Invalid form token signature.' };
  }
  const issuedAt = Number(tsRaw);
  if (!Number.isFinite(issuedAt)) return { valid: false, reason: 'Invalid token timestamp.' };
  const ageMs = nowMs - issuedAt;
  if (ageMs < FEEDBACK_MIN_FILL_MS) {
    return { valid: false, reason: 'Form submitted too quickly. Please review and try again.' };
  }
  if (ageMs > FEEDBACK_TOKEN_MAX_AGE_MS) {
    return { valid: false, reason: 'Form session expired. Please refresh the page and submit again.' };
  }
  return { valid: true };
}

// Match TEXT PRIMARY KEY safely (supports current fb-<ts>-<hex> and legacy safe alphanumeric IDs)
const FEEDBACK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,99}$/;
export function isValidFeedbackId(id: unknown): id is string {
  return typeof id === 'string' && FEEDBACK_ID_PATTERN.test(id);
}

// ---------------------------------------------------------------------------
// AUTHENTICATION & AUTHORIZATION MIDDLEWARE (FAIL-CLOSED)
// ---------------------------------------------------------------------------
interface AuthenticatedRequest extends Request {
  user?: User;
  isAdmin?: boolean;
}

async function checkIsAdmin(user: User): Promise<{ isAdmin: boolean; error?: string }> {
  // 1. Trust only server-controlled app_metadata.role (never user_metadata)
  if (user.app_metadata?.role === 'admin') {
    return { isAdmin: true };
  }

  // 2. Or check server-managed admin_users table
  if (!supabaseAdmin) {
    return { isAdmin: false, error: 'Database unavailable for role verification.' };
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('admin_users')
      .select('user_id, is_active')
      .eq('user_id', user.id)
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      // Fail closed if table query fails
      return { isAdmin: false, error: error.message };
    }
    return { isAdmin: Boolean(data && data.is_active) };
  } catch (err: any) {
    return { isAdmin: false, error: err?.message || 'Role lookup failed' };
  }
}

async function verifyBearerToken(req: AuthenticatedRequest, res: Response): Promise<User | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, error: 'Unauthorized: Missing Bearer access token.' });
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ success: false, error: 'Unauthorized: Empty access token.' });
    return null;
  }

  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Service Unavailable: Authentication service is not configured.' });
    return null;
  }

  try {
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) {
      res.status(401).json({ success: false, error: 'Unauthorized: Invalid, expired, or tampered access token.' });
      return null;
    }
    return user;
  } catch {
    res.status(401).json({ success: false, error: 'Unauthorized: Token verification failed.' });
    return null;
  }
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = await verifyBearerToken(req, res);
  if (!user) return;

  const roleCheck = await checkIsAdmin(user);
  if (roleCheck.error) {
    res.status(503).json({ success: false, error: 'Service Unavailable: Unable to verify account permissions.' });
    return;
  }

  req.user = user;
  req.isAdmin = roleCheck.isAdmin;
  next();
}

async function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = await verifyBearerToken(req, res);
  if (!user) return;

  const roleCheck = await checkIsAdmin(user);
  if (roleCheck.error) {
    res.status(503).json({ success: false, error: 'Service Unavailable: Unable to verify administrator role.' });
    return;
  }

  if (!roleCheck.isAdmin) {
    res.status(403).json({ success: false, error: 'Forbidden: Administrator privileges required.' });
    return;
  }

  req.user = user;
  req.isAdmin = true;
  next();
}

// ---------------------------------------------------------------------------
// AUDIT LOGGING (EXPLICIT FAILURE HANDLING)
// ---------------------------------------------------------------------------
async function logAudit(adminId: string, action: string, targetId?: string, details?: Record<string, unknown>): Promise<void> {
  if (!supabaseAdmin) {
    throw new Error('Audit logging failed: database unavailable.');
  }

  const auditEntry = {
    id: `audit-${Date.now()}-${randomBytes(4).toString('hex')}`,
    admin_id: adminId,
    action,
    target_id: targetId || null,
    details: details || {},
    created_at: new Date().toISOString()
  };

  const { error } = await supabaseAdmin.from('audit_logs').insert(auditEntry);
  if (error) {
    throw new Error(`Audit log persistence failed: ${error.message}`);
  }
}

// ---------------------------------------------------------------------------
// HELPERS: SANITIZED MODULES, EXCEL & CSV EXPORT
// ---------------------------------------------------------------------------
function sanitizeModulesForPublic(modules: SafetyModule[]) {
  return modules.map(mod => ({
    ...mod,
    questions: mod.questions.map(q => ({
      id: q.id,
      scenario: q.scenario,
      question: q.question,
      conceptTag: q.conceptTag,
      options: q.options.map(opt => ({
        id: opt.id,
        text: opt.text
      }))
    }))
  }));
}

function normalizeFeedbackRow(row: any) {
  const base = row?.feedback_data && typeof row.feedback_data === 'object'
    ? row.feedback_data
    : {
        id: row.id,
        name: row.student_id,
        category: row.category,
        rating: row.rating,
        comments: row.comments,
        recommendation: row.recommendation,
        timestamp: row.created_at
      };

  return {
    ...base,
    id: base.id ?? row.id,
    name: base.name ?? row.student_id,
    category: base.category ?? row.category,
    rating: base.rating ?? row.rating,
    comments: base.comments ?? row.comments,
    recommendation: base.recommendation ?? row.recommendation,
    timestamp: base.timestamp ?? row.created_at,
    status: row.status ?? base.status ?? 'Pending'
  };
}

// Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '');
  if (/^[\t\r\n ]*[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value).replace(/"/g, '""');
  return `"${safe}"`;
}

async function generateExcelBuffer(sessions: SessionResult[], feedback?: any[]): Promise<Buffer> {
  const sessionHeader: Row = [
    'Session ID',
    'Date & Time',
    'Learner Name',
    'Age',
    'Module ID',
    'Module Title',
    'Marks Scored',
    'Total Questions',
    'Accuracy (%)',
    'Points Earned',
    'Max Streak',
    'Duration (Seconds)',
    'Status',
    'Wrong Questions',
  ].map(label => ({ value: label, type: String, fontWeight: 'bold' as const }));

  const sessionRows: Row[] = sessions.map(s => [
    { value: sanitizeSpreadsheetCell(s.id), type: String },
    { value: sanitizeSpreadsheetCell(s.timestamp), type: String },
    { value: sanitizeSpreadsheetCell(s.studentName), type: String },
    { value: sanitizeSpreadsheetCell(s.age !== undefined ? s.age : 'N/A'), type: String },
    { value: sanitizeSpreadsheetCell(s.moduleId), type: String },
    { value: sanitizeSpreadsheetCell(s.moduleTitle), type: String },
    { value: Number(s.score) || 0, type: Number },
    { value: Number(s.totalQuestions) || 0, type: Number },
    { value: sanitizeSpreadsheetCell(`${s.percentage}%`), type: String },
    { value: Number(s.points || s.score * 10) || 0, type: Number },
    { value: Number(s.maxStreak || 0) || 0, type: Number },
    { value: Number(s.timeSpentSeconds || 0) || 0, type: Number },
    { value: s.passed ? 'PASS' : 'RETRY', type: String },
    { value: sanitizeSpreadsheetCell(s.wrongQuestionsList || 'None'), type: String },
  ]);

  const sheets: Sheet<FileContent>[] = [
    {
      sheet: 'Clinical Sessions',
      data: [sessionHeader, ...sessionRows],
      columns: [
        { width: 22 }, { width: 26 }, { width: 22 }, { width: 8 }, { width: 18 }, { width: 32 },
        { width: 14 }, { width: 16 }, { width: 14 }, { width: 14 }, { width: 12 }, { width: 18 },
        { width: 10 }, { width: 26 },
      ],
    },
  ];

  if (feedback) {
    const feedbackHeader: Row = [
      'Feedback ID',
      'Date & Time',
      'Student / ID',
      'Category',
      'Rating (Stars)',
      'Recommendation',
      'Status',
      'Comments',
    ].map(label => ({ value: label, type: String, fontWeight: 'bold' as const }));

    const feedbackRows: Row[] = feedback.map(f => [
      { value: sanitizeSpreadsheetCell(f.id), type: String },
      { value: sanitizeSpreadsheetCell(f.timestamp), type: String },
      { value: sanitizeSpreadsheetCell(f.name), type: String },
      { value: sanitizeSpreadsheetCell(f.category), type: String },
      { value: Number(f.rating) || 0, type: Number },
      { value: sanitizeSpreadsheetCell(f.recommendation || 'Yes'), type: String },
      { value: sanitizeSpreadsheetCell(f.status || 'Pending'), type: String },
      { value: sanitizeSpreadsheetCell(f.comments), type: String },
    ]);

    sheets.push({
      sheet: 'Student Feedback',
      data: [feedbackHeader, ...feedbackRows],
      columns: [
        { width: 22 }, { width: 26 }, { width: 22 }, { width: 22 },
        { width: 14 }, { width: 16 }, { width: 12 }, { width: 48 },
      ],
    });
  }

  return writeXlsxFile(sheets).toBuffer();
}

function generateCSVString(sessions: SessionResult[]): string {
  const header = 'Session_ID,Timestamp_UTC,Learner_Name,Age,Module_ID,Module_Title,Score_Marks,Total_Questions,Accuracy_Percent,Points_Earned,Max_Streak,Time_Spent_Seconds,Result_Status,Wrong_Question_IDs\n';
  const rows = sessions.map(s => [
    escapeCsvCell(s.id),
    escapeCsvCell(s.timestamp),
    escapeCsvCell(s.studentName || ''),
    escapeCsvCell(s.age !== undefined ? s.age : 'N/A'),
    escapeCsvCell(s.moduleId),
    escapeCsvCell(s.moduleTitle || ''),
    s.score,
    s.totalQuestions,
    escapeCsvCell(`${s.percentage}%`),
    s.points || s.score * 10,
    s.maxStreak || 0,
    s.timeSpentSeconds || 0,
    s.passed ? 'PASS' : 'RETRY',
    escapeCsvCell(s.wrongQuestionsList || '')
  ].join(',')).join('\n');
  return header + rows;
}

// ---------------------------------------------------------------------------
// PUBLIC CURRICULUM & HEALTH ROUTES (NO SENSITIVE DATA OR CORRECT ANSWERS)
// ---------------------------------------------------------------------------
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    project: 'NurseSafe Karaikal Clinical Safety Project',
    timestamp: new Date().toISOString(),
    activeModulesCount: CLINICAL_MODULES.length,
    supabaseConnected: Boolean(supabaseAdmin)
  });
});

app.get('/api/modules', (_req: Request, res: Response) => {
  res.json({ success: true, data: sanitizeModulesForPublic(CLINICAL_MODULES) });
});

app.get('/api/modules/:id', (req: Request, res: Response) => {
  const mod = CLINICAL_MODULES.find(m => m.id === req.params.id);
  if (!mod) {
    res.status(404).json({ success: false, error: 'Module not found' });
    return;
  }
  res.json({ success: true, data: sanitizeModulesForPublic([mod])[0] });
});

app.get('/api/tools/waste-items', (_req: Request, res: Response) => {
  res.json({ success: true, data: WASTE_ITEMS });
});

app.get('/api/tools/ppe-steps', (_req: Request, res: Response) => {
  res.json({ success: true, data: PPE_STEPS });
});

app.get('/api/tools/pep-algorithm', (_req: Request, res: Response) => {
  res.json({ success: true, data: PEP_ALGORITHM });
});

// Auth verification helper endpoint so frontend can inspect verified role
app.get('/api/auth/me', strictAdminRateLimiter, requireAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({
    success: true,
    user: {
      id: req.user?.id,
      email: req.user?.email,
      isAdmin: Boolean(req.isAdmin)
    }
  });
});

// ---------------------------------------------------------------------------
// PROTECTED SESSIONS & SERVER-SIDE ASSESSMENT VALIDATION
// ---------------------------------------------------------------------------
app.get('/api/sessions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    let query = supabaseAdmin
      .from('clinical_sessions')
      .select('session_data, user_id, created_at')
      .order('created_at', { ascending: false });

    if (!req.isAdmin) {
      query = query.eq('user_id', req.user!.id);
    }

    const { data, error } = await query;
    if (error) {
      console.error('[NurseSafe] GET /api/sessions query failed:', error.message);
      res.status(500).json({ success: false, error: 'Failed to load sessions.' });
      return;
    }

    const sessions = (data || []).map((row: any) => row.session_data as SessionResult);
    res.json({ success: true, data: sessions });
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/sessions unexpected error:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to load sessions.' });
  }
});

app.post('/api/sessions', strictAdminRateLimiter, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable. Assessment cannot be saved.' });
    return;
  }

  const body = req.body;
  if (!body || typeof body.moduleId !== 'string' || !Array.isArray(body.answers)) {
    res.status(400).json({ success: false, error: 'Invalid payload: moduleId and answers array are required.' });
    return;
  }

  const mod = CLINICAL_MODULES.find(m => m.id === body.moduleId);
  const trustedQuestions = getTrustedQuestionsForModule(body.moduleId);
  if (!mod || trustedQuestions.length === 0) {
    res.status(400).json({ success: false, error: 'Invalid clinical module ID.' });
    return;
  }

  const submissionNonce = typeof body.submissionNonce === 'string' && body.submissionNonce.trim()
    ? body.submissionNonce.trim().slice(0, 128)
    : null;

  if (!submissionNonce) {
    res.status(400).json({ success: false, error: 'submissionNonce is required to prevent duplicate submissions.' });
    return;
  }

  // Build trusted question map
  const questionMap = new Map(trustedQuestions.map(q => [q.id, q]));
  const seenQuestions = new Set<string>();

  if (body.answers.length === 0 || body.answers.length > trustedQuestions.length) {
    res.status(400).json({ success: false, error: `Invalid answers count. Expected between 1 and ${trustedQuestions.length} answers.` });
    return;
  }

  let serverScore = 0;
  let currentStreak = 0;
  let serverMaxStreak = 0;
  let serverPoints = 0;
  const wrongIds: string[] = [];

  for (const ans of body.answers) {
    if (!ans || typeof ans.questionId !== 'string' || typeof ans.selectedOptionId !== 'string') {
      res.status(400).json({ success: false, error: 'Each answer must include questionId and selectedOptionId.' });
      return;
    }

    if (seenQuestions.has(ans.questionId)) {
      res.status(400).json({ success: false, error: `Duplicate answer submitted for question ${ans.questionId}.` });
      return;
    }
    seenQuestions.add(ans.questionId);

    const trustedQ = questionMap.get(ans.questionId);
    if (!trustedQ) {
      res.status(400).json({ success: false, error: `Question ${ans.questionId} does not belong to module ${body.moduleId}.` });
      return;
    }

    const chosenOpt = trustedQ.options.find(o => o.id === ans.selectedOptionId);
    if (!chosenOpt) {
      res.status(400).json({ success: false, error: `Invalid optionId ${ans.selectedOptionId} for question ${ans.questionId}.` });
      return;
    }

    if (chosenOpt.isCorrect) {
      serverScore += 1;
      currentStreak += 1;
      if (currentStreak > serverMaxStreak) serverMaxStreak = currentStreak;
      const bonus = currentStreak > 1 ? currentStreak * 2 : 0;
      serverPoints += 10 + bonus;
    } else {
      currentStreak = 0;
      wrongIds.push(trustedQ.id);
    }
  }

  const totalQuestions = trustedQuestions.length;
  const percentage = Math.round((serverScore / totalQuestions) * 100);
  const passed = percentage >= 80;
  const timeSpentSeconds = Math.max(1, Math.min(7200, parseInt(String(body.timeSpentSeconds || 60), 10) || 60));
  const parsedAge = body.age !== undefined && body.age !== '' ? parseInt(String(body.age), 10) : undefined;
  const validAge = parsedAge && parsedAge >= 16 && parsedAge <= 99 ? parsedAge : undefined;

  const rawStudentName = typeof body.studentName === 'string' ? body.studentName.trim().slice(0, 100) : '';
  const resolvedStudentName =
    rawStudentName && rawStudentName.toLowerCase() !== 'learner'
      ? rawStudentName
      : (req.user!.email || 'Learner');

  const newSession: SessionResult = {
    id: `sess-${Date.now()}-${randomBytes(4).toString('hex')}`,
    userId: req.user!.id,
    moduleId: body.moduleId,
    moduleTitle: mod.title.en,
    studentName: resolvedStudentName,
    age: validAge,
    score: serverScore,
    totalQuestions,
    percentage,
    points: serverPoints,
    maxStreak: serverMaxStreak,
    timeSpentSeconds,
    wrongQuestionsList: wrongIds.join('; '),
    passed,
    timestamp: new Date().toISOString()
  };

  try {
    const { error } = await supabaseAdmin
      .from('clinical_sessions')
      .insert({
        id: newSession.id,
        user_id: req.user!.id,
        submission_nonce: submissionNonce,
        created_at: newSession.timestamp,
        session_data: newSession
      });

    if (error) {
      if (error.code === '23505') {
        const { data: existingRow, error: lookupError } = await supabaseAdmin
          .from('clinical_sessions')
          .select('session_data')
          .eq('user_id', req.user!.id)
          .eq('submission_nonce', submissionNonce)
          .maybeSingle();

        if (lookupError) {
          console.error('[NurseSafe] POST /api/sessions 409 lookup failed:', lookupError.message);
        }

        res.status(409).json({
          success: false,
          duplicate: true,
          error: 'Duplicate submission detected for this attempt.',
          data: (existingRow?.session_data as SessionResult | undefined) ?? null
        });
        return;
      }
      console.error('[NurseSafe] POST /api/sessions insert failed:', error.message);
      res.status(500).json({ success: false, error: 'Failed to save assessment session.' });
      return;
    }

    res.status(201).json({ success: true, data: newSession });
  } catch (err: any) {
    console.error('[NurseSafe] POST /api/sessions unexpected error:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to save assessment session.' });
  }
});

app.delete('/api/sessions', strictAdminRateLimiter, requireAdminAuth, (_req: Request, res: Response) => {
  res.status(403).json({
    success: false,
    error: 'Read-only dataset: deletion is strictly disabled to preserve official clinical records.'
  });
});

// ---------------------------------------------------------------------------
// PROTECTED STUDENT FEEDBACK & ADMIN MANAGEMENT ROUTES
// ---------------------------------------------------------------------------
const ALLOWED_FEEDBACK_CATEGORIES = new Set([
  'Overall Experience',
  'Learning Materials',
  'Clinical Modules',
  'Quiz and Assessments',
  'Website Design',
  'Technical Issues'
]);

const ALLOWED_RECOMMENDATIONS = new Set(['Yes', 'No', 'Maybe']);

// Issue a signed short-lived form token for anonymous feedback spam/timing protection
app.get('/api/feedback/form-token', (_req: Request, res: Response) => {
  try {
    const token = createFeedbackFormToken();
    res.json({
      success: true,
      token,
      minFillSeconds: Math.ceil(FEEDBACK_MIN_FILL_MS / 1000)
    });
  } catch (err: any) {
    console.error('[NurseSafe] Feedback form token unavailable:', err?.message || err);
    res.status(503).json({ success: false, error: 'Feedback service is temporarily unavailable.' });
  }
});

// Admin-only feedback retrieval (reuses existing GET /api/feedback — no duplicate endpoint)
app.get('/api/feedback', strictAdminRateLimiter, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('student_feedback')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      res.status(500).json({ success: false, error: 'Failed to fetch feedback.' });
      return;
    }

    const records = (data || []).map(normalizeFeedbackRow);
    res.json({ success: true, data: records });
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/feedback failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to load feedback.' });
  }
});

// Public anonymous feedback submission (no login, email, password, or registration required)
app.post('/api/feedback', feedbackSubmitRateLimiter, async (req: Request, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable. Feedback cannot be saved.' });
    return;
  }

  const body = req.body;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ success: false, error: 'Invalid feedback payload.' });
    return;
  }

  // Honeypot trap (hidden input left empty by real users)
  const honeypot = typeof body.website === 'string' ? body.website.trim() : '';
  if (honeypot.length > 0) {
    res.status(400).json({ success: false, error: 'Submission rejected.' });
    return;
  }

  // Server-signed minimum-fill-time token verification
  const tokenCheck = verifyFeedbackFormToken(body.formToken);
  if (!tokenCheck.valid) {
    const statusCode = tokenCheck.unavailable ? 503 : 400;
    res.status(statusCode).json({ success: false, error: tokenCheck.reason || 'Invalid form token.' });
    return;
  }

  const ratingNum = Number(body.rating);
  const comments = typeof body.comments === 'string' ? body.comments.trim() : '';
  const category = typeof body.category === 'string' ? body.category.trim() : '';
  const recommendation = typeof body.recommendation === 'string' ? body.recommendation.trim() : 'Yes';
  const studentDisplay = typeof body.name === 'string' && body.name.trim()
    ? body.name.trim().slice(0, 100)
    : 'Anonymous';

  if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
    res.status(400).json({ success: false, error: 'Rating must be an integer between 1 and 5.' });
    return;
  }
  if (!ALLOWED_FEEDBACK_CATEGORIES.has(category)) {
    res.status(400).json({ success: false, error: 'Invalid feedback category.' });
    return;
  }
  if (!ALLOWED_RECOMMENDATIONS.has(recommendation)) {
    res.status(400).json({ success: false, error: 'Recommendation must be Yes, No, or Maybe.' });
    return;
  }
  if (!comments || comments.length > 2000) {
    res.status(400).json({ success: false, error: 'Comments are required and must be under 2000 characters.' });
    return;
  }

  // Duplicate-comment burst protection per validated client IP (10-minute window)
  const now = Date.now();
  const clientIp = getClientIp(req);
  const normalizedComment = comments.toLowerCase().replace(/\s+/g, ' ');
  const dupKey = createHash('sha256').update(`${clientIp}|${normalizedComment}`).digest('hex');
  if (feedbackDupMap.size >= MAX_RATE_ENTRIES) {
    pruneExpiryMap(feedbackDupMap, now);
  }
  const dupExpires = feedbackDupMap.get(dupKey);
  if (dupExpires && now <= dupExpires) {
    res.status(429).json({ success: false, error: 'Duplicate feedback detected. Please wait before submitting again.' });
    return;
  }

  const newFeedback = {
    id: `fb-${Date.now()}-${randomBytes(4).toString('hex')}`,
    userId: null,
    name: studentDisplay,
    category,
    rating: ratingNum,
    recommendation,
    comments,
    status: 'Pending' as const,
    timestamp: new Date().toISOString()
  };

  try {
    const { error } = await supabaseAdmin
      .from('student_feedback')
      .insert({
        id: newFeedback.id,
        user_id: null,
        student_id: newFeedback.name,
        rating: newFeedback.rating,
        category: newFeedback.category,
        comments: newFeedback.comments,
        recommendation: newFeedback.recommendation,
        status: 'Pending',
        created_at: newFeedback.timestamp,
        feedback_data: newFeedback
      });

    if (error) {
      console.error('[NurseSafe] Feedback insert failed:', error.message);
      res.status(500).json({ success: false, error: 'Failed to save feedback.' });
      return;
    }

    feedbackDupMap.set(dupKey, now + 10 * 60 * 1000);
    // Return minimal confirmation only — never echo stored records back
    res.status(201).json({ success: true, id: newFeedback.id });
  } catch (err: any) {
    console.error('[NurseSafe] Feedback persistence error:', err?.message || err);
    res.status(500).json({ success: false, error: 'Database persistence error.' });
  }
});

app.patch('/api/feedback/:id/review', strictAdminRateLimiter, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidFeedbackId(id)) {
    res.status(400).json({ success: false, error: 'Invalid feedback ID format.' });
    return;
  }

  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  const adminId = req.user!.id;

  try {
    const { data: existing, error: fetchError } = await supabaseAdmin
      .from('student_feedback')
      .select('id, feedback_data')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) {
      console.error('[NurseSafe] PATCH /api/feedback/:id/review lookup failed:', fetchError.message);
      res.status(500).json({ success: false, error: 'Failed to look up feedback record.' });
      return;
    }
    if (!existing) {
      res.status(404).json({ success: false, error: 'Feedback record not found.' });
      return;
    }

    const updatedFeedbackData = existing.feedback_data && typeof existing.feedback_data === 'object'
      ? { ...existing.feedback_data, status: 'Reviewed' }
      : { id, status: 'Reviewed' };

    const { data, error } = await supabaseAdmin
      .from('student_feedback')
      .update({ status: 'Reviewed', feedback_data: updatedFeedbackData })
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('[NurseSafe] PATCH /api/feedback/:id/review update failed:', error.message);
      res.status(500).json({ success: false, error: 'Failed to update feedback record.' });
      return;
    }
    if (!data) {
      res.status(404).json({ success: false, error: 'Feedback record not found.' });
      return;
    }

    let auditLogged = true;
    try {
      await logAudit(adminId, 'MARK_FEEDBACK_REVIEWED', id, { status: 'Reviewed' });
    } catch (auditErr: any) {
      auditLogged = false;
      console.error('[NurseSafe] Audit log failed after MARK_FEEDBACK_REVIEWED:', auditErr?.message || auditErr);
    }

    res.json({
      success: true,
      message: 'Marked as reviewed',
      auditLogged,
      ...(auditLogged ? {} : { warning: 'Status updated, but audit log recording failed.' })
    });
  } catch (err: any) {
    console.error('[NurseSafe] PATCH /api/feedback/:id/review unexpected error:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to update feedback record.' });
  }
});

app.delete('/api/feedback/:id', strictAdminRateLimiter, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { id } = req.params;
  if (!isValidFeedbackId(id)) {
    res.status(400).json({ success: false, error: 'Invalid feedback ID format.' });
    return;
  }

  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  const adminId = req.user!.id;

  try {
    const { data, error } = await supabaseAdmin
      .from('student_feedback')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();

    if (error) {
      console.error('[NurseSafe] DELETE /api/feedback/:id failed:', error.message);
      res.status(500).json({ success: false, error: 'Failed to delete feedback record.' });
      return;
    }
    if (!data) {
      res.status(404).json({ success: false, error: 'Feedback record not found.' });
      return;
    }

    let auditLogged = true;
    try {
      await logAudit(adminId, 'DELETE_FEEDBACK', id);
    } catch (auditErr: any) {
      auditLogged = false;
      console.error('[NurseSafe] Audit log failed after DELETE_FEEDBACK:', auditErr?.message || auditErr);
    }

    res.json({
      success: true,
      message: 'Feedback deleted',
      auditLogged,
      ...(auditLogged ? {} : { warning: 'Feedback deleted, but audit log recording failed.' })
    });
  } catch (err: any) {
    console.error('[NurseSafe] DELETE /api/feedback/:id unexpected error:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to delete feedback record.' });
  }
});

// ---------------------------------------------------------------------------
// ADMIN PORTAL READ-ONLY ANALYTICS, ROSTER, CONTENT INSPECTION & EXPORTS
// ---------------------------------------------------------------------------
function buildQuestionBankSummary() {
  const modules = CLINICAL_MODULES.map(mod => {
    const questions = getTrustedQuestionsForModule(mod.id);
    const byNormQuestion = new Map<string, string[]>();
    for (const q of questions) {
      const key = q.question.en.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      const ids = byNormQuestion.get(key) || [];
      ids.push(q.id);
      byNormQuestion.set(key, ids);
    }
    const duplicateGroups = [...byNormQuestion.values()].filter(ids => ids.length > 1);
    const uniqueCount = byNormQuestion.size;
    return {
      moduleId: mod.id,
      title: mod.title,
      rawCount: questions.length,
      uniqueCount,
      duplicateCount: questions.length - uniqueCount,
      duplicateGroups,
      formalApprovalStatus: 'unreviewed' as const,
      sampleIds: questions.slice(0, 5).map(q => q.id),
    };
  });

  const totalRaw = modules.reduce((acc, m) => acc + m.rawCount, 0);
  const totalUnique = modules.reduce((acc, m) => acc + m.uniqueCount, 0);
  return {
    totalModules: modules.length,
    totalRaw,
    totalUnique,
    totalDuplicates: totalRaw - totalUnique,
    formalApprovalRecordPresent: false,
    modules,
  };
}

function buildClinicalContentSummary() {
  return {
    formalApprovalRecordPresent: false,
    note: 'Read-only inspection of source curriculum data. No formal database approval records exist yet.',
    counts: {
      pepSteps: PEP_ALGORITHM.length,
      ppeDonningSteps: PPE_STEPS.filter(s => s.phase === 'donning').length,
      ppeDoffingSteps: PPE_STEPS.filter(s => s.phase === 'doffing').length,
      wasteItems: WASTE_ITEMS.length,
    },
    pepSteps: PEP_ALGORITHM.map(s => ({
      key: `pep_step:${s.step}`,
      step: s.step,
      title: s.title,
      instruction: s.instruction,
      warningNote: s.warningNote,
      status: 'pending_faculty_review' as const,
    })),
    ppeSteps: PPE_STEPS.map(s => ({
      key: `ppe_step:${s.id}`,
      id: s.id,
      phase: s.phase,
      order: s.order,
      name: s.name,
      tip: s.tip,
      status: 'pending_faculty_review' as const,
    })),
    wasteItems: WASTE_ITEMS.map(w => ({
      key: `waste_item:${w.id}`,
      id: w.id,
      name: w.name,
      correctBin: w.correctBin,
      explanation: w.explanation,
      status: 'pending_faculty_review' as const,
    })),
  };
}

app.get('/api/admin/overview', strictAdminRateLimiter, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    const [sessRes, fbRes, auditRes] = await Promise.all([
      supabaseAdmin.from('clinical_sessions').select('user_id, session_data'),
      supabaseAdmin.from('student_feedback').select('status'),
      supabaseAdmin.from('audit_logs').select('id', { count: 'exact', head: true }),
    ]);

    if (sessRes.error) throw sessRes.error;
    if (fbRes.error) throw fbRes.error;
    if (auditRes.error) throw auditRes.error;

    const sessRows = sessRes.data || [];
    const distinctLearners = new Set<string>();
    let passedSessions = 0;
    let totalPercentage = 0;
    for (const row of sessRows as any[]) {
      const sd = row.session_data as SessionResult | undefined;
      if (row.user_id) distinctLearners.add(String(row.user_id));
      else if (sd?.studentName) distinctLearners.add(`legacy:${sd.studentName}`);
      if (sd?.passed) passedSessions++;
      totalPercentage += Number(sd?.percentage) || 0;
    }

    const fbRows = fbRes.data || [];
    const pendingFeedback = fbRows.filter((f: any) => (f.status || 'Pending') === 'Pending').length;
    const reviewedFeedback = fbRows.filter((f: any) => f.status === 'Reviewed').length;

    const qSummary = buildQuestionBankSummary();
    const cSummary = buildClinicalContentSummary();

    res.json({
      success: true,
      data: {
        totalSessions: sessRows.length,
        passedSessions,
        passRate: sessRows.length > 0 ? Math.round((passedSessions / sessRows.length) * 100) : 0,
        avgScore: sessRows.length > 0 ? Math.round(totalPercentage / sessRows.length) : 0,
        distinctLearners: distinctLearners.size,
        pendingFeedback,
        reviewedFeedback,
        totalFeedback: fbRows.length,
        auditLogCount: auditRes.count ?? 0,
        questionCounts: {
          modules: qSummary.totalModules,
          raw: qSummary.totalRaw,
          unique: qSummary.totalUnique,
          duplicates: qSummary.totalDuplicates,
        },
        contentCounts: cSummary.counts,
      },
    });
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/admin/overview failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to load admin overview.' });
  }
});

app.get('/api/admin/students', strictAdminRateLimiter, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    const { data: sessRows, error: sessError } = await supabaseAdmin
      .from('clinical_sessions')
      .select('user_id, session_data, created_at');
    if (sessError) throw sessError;

    // Aggregate per user_id
    const statsByUser = new Map<string, { count: number; passed: number; pctSum: number; lastSessionAt: string }>();
    for (const row of (sessRows || []) as any[]) {
      if (!row.user_id) continue;
      const uid = String(row.user_id);
      const sd = row.session_data as SessionResult | undefined;
      const cur = statsByUser.get(uid) || { count: 0, passed: 0, pctSum: 0, lastSessionAt: '' };
      cur.count += 1;
      if (sd?.passed) cur.passed += 1;
      cur.pctSum += Number(sd?.percentage) || 0;
      const ts = sd?.timestamp || row.created_at || '';
      if (ts && (!cur.lastSessionAt || ts > cur.lastSessionAt)) cur.lastSessionAt = ts;
      statsByUser.set(uid, cur);
    }

    // List auth users safely (project only safe learner fields — never passwords/tokens/secrets)
    const users: any[] = [];
    let page = 1;
    const perPage = 100;
    while (page <= 10) {
      const { data: listData, error: listError } = await supabaseAdmin.auth.admin.listUsers({ page, perPage });
      if (listError) throw listError;
      const batch = listData?.users || [];
      users.push(...batch);
      if (batch.length < perPage) break;
      page += 1;
    }

    const roster = users.map(u => {
      const st = statsByUser.get(u.id);
      return {
        id: u.id,
        email: u.email || null,
        createdAt: u.created_at || null,
        lastSignInAt: u.last_sign_in_at || null,
        sessionCount: st?.count || 0,
        avgScore: st && st.count > 0 ? Math.round(st.pctSum / st.count) : null,
        passedCount: st?.passed || 0,
        lastSessionAt: st?.lastSessionAt || null,
      };
    });

    res.json({ success: true, data: roster });
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/admin/students failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to load learner roster.' });
  }
});

app.get('/api/admin/analytics', strictAdminRateLimiter, requireAdminAuth, async (_req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('clinical_sessions')
      .select('session_data, created_at')
      .order('created_at', { ascending: true });
    if (error) throw error;

    const moduleMap = new Map<string, { title: string; attempts: number; passed: number; pctSum: number; scoreSum: number; totalQSum: number }>();
    for (const mod of CLINICAL_MODULES) {
      moduleMap.set(mod.id, { title: mod.title.en, attempts: 0, passed: 0, pctSum: 0, scoreSum: 0, totalQSum: 0 });
    }

    const distribution = { '0-39': 0, '40-59': 0, '60-79': 0, '80-100': 0 };
    const dailyMap = new Map<string, { date: string; attempts: number; passed: number }>();

    for (const row of (data || []) as any[]) {
      const sd = row.session_data as SessionResult | undefined;
      if (!sd) continue;
      const entry = moduleMap.get(sd.moduleId) || {
        title: sd.moduleTitle || sd.moduleId,
        attempts: 0,
        passed: 0,
        pctSum: 0,
        scoreSum: 0,
        totalQSum: 0,
      };
      const pct = Number(sd.percentage) || 0;
      entry.attempts += 1;
      if (sd.passed) entry.passed += 1;
      entry.pctSum += pct;
      entry.scoreSum += Number(sd.score) || 0;
      entry.totalQSum += Number(sd.totalQuestions) || 0;
      moduleMap.set(sd.moduleId, entry);

      if (pct < 40) distribution['0-39'] += 1;
      else if (pct < 60) distribution['40-59'] += 1;
      else if (pct < 80) distribution['60-79'] += 1;
      else distribution['80-100'] += 1;

      const day = String(sd.timestamp || row.created_at || '').slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        const dEntry = dailyMap.get(day) || { date: day, attempts: 0, passed: 0 };
        dEntry.attempts += 1;
        if (sd.passed) dEntry.passed += 1;
        dailyMap.set(day, dEntry);
      }
    }

    const perModule = [...moduleMap.entries()].map(([moduleId, st]) => ({
      moduleId,
      title: st.title,
      attempts: st.attempts,
      passRate: st.attempts > 0 ? Math.round((st.passed / st.attempts) * 100) : 0,
      avgAccuracy: st.totalQSum > 0 ? Math.round((st.scoreSum / st.totalQSum) * 100) : (st.attempts > 0 ? Math.round(st.pctSum / st.attempts) : 0),
    }));

    const trends = [...dailyMap.values()].slice(-30);
    res.json({
      success: true,
      data: {
        totalAttempts: (data || []).length,
        perModule,
        scoreDistribution: distribution,
        trends,
      },
    });
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/admin/analytics failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to load cohort analytics.' });
  }
});

app.get('/api/admin/questions', strictAdminRateLimiter, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json({ success: true, data: buildQuestionBankSummary() });
});

app.get('/api/admin/content-summary', strictAdminRateLimiter, requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
  res.json({ success: true, data: buildClinicalContentSummary() });
});

app.get('/api/admin/exports/:format', strictAdminRateLimiter, requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  const format = String(req.params.format || '').toLowerCase();
  if (!['excel', 'csv', 'json'].includes(format)) {
    res.status(400).json({ success: false, error: 'Invalid export format. Use excel, csv, or json.' });
    return;
  }

  try {
    const [sessRes, fbRes] = await Promise.all([
      supabaseAdmin.from('clinical_sessions').select('session_data, created_at').order('created_at', { ascending: false }),
      supabaseAdmin.from('student_feedback').select('*').order('created_at', { ascending: false }),
    ]);
    if (sessRes.error) throw sessRes.error;
    if (fbRes.error) throw fbRes.error;

    const sessions = (sessRes.data || []).map((r: any) => r.session_data as SessionResult);
    const feedback = (fbRes.data || []).map(normalizeFeedbackRow);

    try {
      await logAudit(req.user!.id, 'ADMIN_EXPORT_DATASET', format, {
        sessionCount: sessions.length,
        feedbackCount: feedback.length,
      });
    } catch (auditErr: any) {
      console.error('[NurseSafe] Audit log failed after ADMIN_EXPORT_DATASET:', auditErr?.message || auditErr);
    }

    if (format === 'excel') {
      const buffer = await generateExcelBuffer(sessions, feedback);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="nursesafe_cohort_export.xlsx"');
      res.send(buffer);
      return;
    }

    if (format === 'csv') {
      const csv = generateCSVString(sessions);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="nursesafe_cohort_sessions.csv"');
      res.send(csv);
      return;
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="nursesafe_cohort_export.json"');
    res.send(JSON.stringify({ exportedAt: new Date().toISOString(), sessions, feedback }, null, 2));
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/admin/exports failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to generate cohort export.' });
  }
});

// ---------------------------------------------------------------------------
// PROTECTED AUDIT LOGS & EXPORT / DATASET ROUTES
// ---------------------------------------------------------------------------
app.get('/api/audit-logs', strictAdminRateLimiter, requireAdminAuth, async (_req: Request, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('audit_logs')
      .select('id, admin_id, action, target_id, details, created_at')
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      console.error('[NurseSafe] GET /api/audit-logs query failed:', error.message);
      res.status(500).json({ success: false, error: 'Failed to retrieve audit logs.' });
      return;
    }

    res.json({ success: true, data: data || [] });
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/audit-logs unexpected error:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to retrieve audit logs.' });
  }
});

app.get('/api/download/excel', strictAdminRateLimiter, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    let sessQuery = supabaseAdmin
      .from('clinical_sessions')
      .select('session_data, user_id, created_at')
      .order('created_at', { ascending: false });

    if (!req.isAdmin) {
      sessQuery = sessQuery.eq('user_id', req.user!.id);
    }

    const { data: sessData, error: sessError } = await sessQuery;
    if (sessError) throw sessError;

    const sessions = (sessData || []).map((r: any) => r.session_data as SessionResult);
    let feedback: any[] | undefined;

    if (req.isAdmin) {
      const { data: fbData, error: fbError } = await supabaseAdmin
        .from('student_feedback')
        .select('*')
        .order('created_at', { ascending: false });
      if (fbError) throw fbError;
      feedback = (fbData || []).map(normalizeFeedbackRow);
    }

    const buffer = await generateExcelBuffer(sessions, feedback);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="nursesafe_karaikal_clinical_dataset.xlsx"');
    res.send(buffer);
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/download/excel failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to generate Excel file.' });
  }
});

app.get('/api/download/csv', strictAdminRateLimiter, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    let query = supabaseAdmin
      .from('clinical_sessions')
      .select('session_data, user_id, created_at')
      .order('created_at', { ascending: false });

    if (!req.isAdmin) {
      query = query.eq('user_id', req.user!.id);
    }

    const { data, error } = await query;
    if (error) throw error;

    const sessions = (data || []).map((r: any) => r.session_data as SessionResult);
    const csvContent = generateCSVString(sessions);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="clinical_sessions_dataset.csv"');
    res.send(csvContent);
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/download/csv failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to generate CSV file.' });
  }
});

app.get('/api/download/json', strictAdminRateLimiter, requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    let query = supabaseAdmin
      .from('clinical_sessions')
      .select('session_data, user_id, created_at')
      .order('created_at', { ascending: false });

    if (!req.isAdmin) {
      query = query.eq('user_id', req.user!.id);
    }

    const { data, error } = await query;
    if (error) throw error;

    const sessions = (data || []).map((r: any) => r.session_data as SessionResult);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="clinical_sessions_dataset.json"');
    res.send(JSON.stringify(sessions, null, 2));
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/download/json failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to generate JSON file.' });
  }
});

app.get('/api/dataset', strictAdminRateLimiter, requireAdminAuth, async (_req: Request, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('clinical_sessions')
      .select('session_data, created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    const sessions = (data || []).map((r: any) => r.session_data as SessionResult);

    res.json({
      success: true,
      totalRecords: sessions.length,
      downloadUrls: {
        excel: '/api/download/excel',
        csv: '/api/download/csv',
        json: '/api/download/json'
      },
      records: sessions
    });
  } catch (err: any) {
    console.error('[NurseSafe] GET /api/dataset failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to load dataset.' });
  }
});

app.get('/dataset', strictAdminRateLimiter, requireAdminAuth, async (_req: Request, res: Response) => {
  if (!supabaseAdmin) {
    res.status(503).json({ success: false, error: 'Database service unavailable.' });
    return;
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('clinical_sessions')
      .select('session_data, created_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const sessions = (data || []).map((r: any) => r.session_data as SessionResult);
    res.json({ success: true, totalRecords: sessions.length, records: sessions });
  } catch (err: any) {
    console.error('[NurseSafe] GET /dataset failed:', err?.message || err);
    res.status(500).json({ success: false, error: 'Failed to load dataset.' });
  }
});

// Unknown /api/* routes MUST return JSON 404 rather than SPA HTML
app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ success: false, error: 'API endpoint not found.' });
});

// VITE OR STATIC SERVING
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const viteModule = 'vite';
    const { createServer: createViteServer } = await import(/* @vite-ignore */ viteModule);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) {
        return next();
      }
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        let template = fs.readFileSync(htmlPath, 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const candidates = [
      path.resolve(__dirname, 'dist'),
      path.resolve(process.cwd(), 'dist'),
      path.resolve(__dirname, '../dist'),
      path.resolve(process.cwd(), '../dist'),
      path.resolve(__dirname, '../../dist'),
      path.resolve('/var/task/dist'),
    ];
    const actualDist = candidates.find(p => fs.existsSync(path.resolve(p, 'index.html'))) || candidates[0];

    if (fs.existsSync(actualDist)) {
      app.use(express.static(actualDist));
    }

    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api') || req.path === '/dataset') {
        return next();
      }
      const indexPath = path.resolve(actualDist, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Frontend static bundle (dist/index.html) not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[NurseSafe] Server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch(err => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
