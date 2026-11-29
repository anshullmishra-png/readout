// Sign-up, sign-in, sign-out, and the signed-in user's settings and data export.
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { callsToday, appSpendToday, appSpendTotal, keyFor } from '../ai/gemini.js';
import { articlesToday, articleBlock } from '../services/sessions.js';
import {
  signUp, signIn, signOut, readCookie, setSessionCookie, clearSessionCookie, requireUser,
  publicUser, updateSettings, regenerateCaptureToken, redeemPaidCode, isOwner,
  createDemo, resumeDemo, noDemo, httpError, DEMO_COOKIE,
} from '../services/auth.js';

export const authRouter = Router();
export const meRouter = Router();

const SignUp = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(60),
  email: z.string().trim().email('Enter a valid email.').max(200),
  password: z.string().min(8, 'Use at least 8 characters.').max(200),
  invite: z.string().trim().min(1, 'Enter the invite code.').max(100),
});

authRouter.post('/signup', async (req, res) => {
  const body = SignUp.parse(req.body);
  setSessionCookie(req, res, await signUp(body));
  res.status(201).json({ ok: true });
});

authRouter.post('/signin', async (req, res) => {
  const body = z.object({ email: z.string().trim().max(200), password: z.string().max(200) }).parse(req.body);
  setSessionCookie(req, res, await signIn(body));
  res.json({ ok: true });
});

// Try-it demo from the homepage: one per browser (a year-long cookie), capped per day.
// The cookie holds the demo's key, so the same browser can come back to its demo for its week.
authRouter.post('/demo', async (req, res) => {
  const existing = readCookie(req, DEMO_COOKIE);
  if (existing) {
    const auth = await resumeDemo(existing);
    if (!auth) throw httpError(409, 'This browser has already had its demo interview. Ask for an invite code to keep practising.', { code: 'demo_used' });
    setSessionCookie(req, res, auth);
    return res.json({ ok: true, resumed: true });
  }
  const { auth, key } = await createDemo();
  setSessionCookie(req, res, auth);
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.append('Set-Cookie', `${DEMO_COOKIE}=${key}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${365 * 86400}${secure ? '; Secure' : ''}`);
  res.status(201).json({ ok: true });
});

authRouter.post('/signout', async (req, res) => {
  await signOut(readCookie(req));
  clearSessionCookie(res);
  res.json({ ok: true });
});

// ---- The signed-in user ----
meRouter.use(requireUser);

meRouter.get('/', async (req, res) => {
  const [today, articles, appSpend, appTotal, block, keyNow, owner] = await Promise.all([
    callsToday(req.user.id), articlesToday(req.user.id, req.tz), appSpendToday(), appSpendTotal(),
    articleBlock(req.user.id, req.tz), keyFor(req.user.id).catch(() => null), isOwner(req.user.id),
  ]);
  res.json({
    ...publicUser(req.user),
    ai: {
      configured: Boolean(keyNow),
      samples: config.sampleArticles,
      key_now: keyNow,
      article_block: block,
      articles_today: articles,
      // null: no per-person limit (the owner).
      articles_per_day: owner ? null : config.articlesPerDay,
      calls_today: today.total,
      daily_limit: owner ? null : config.aiDailyLimit,
      input_tokens_today: today.input_tokens,
      output_tokens_today: today.output_tokens,
      cost_today_usd: today.cost_usd,
      app_spend_today_usd: appSpend,
      app_budget_usd: config.appDailyBudgetUsd,
      app_spend_total_usd: appTotal,
      lifetime_budget_usd: config.lifetimeBudgetUsd,
    },
    demo: req.user.plan === 'demo' ? { invite_contact: config.inviteContact || null } : null,
  });
});

const Patch = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  timer_seconds: z.number().int().min(20).max(300).optional(),
  template_default: z.boolean().optional(),
}).strict();

meRouter.patch('/settings', async (req, res) => {
  await updateSettings(req.user.id, Patch.parse(req.body ?? {}));
  const u = await db.get('SELECT * FROM users WHERE id = ?', req.user.id);
  res.json(publicUser(u));
});

meRouter.post('/plan', noDemo, async (req, res) => {
  await redeemPaidCode(req.user.id, z.object({ code: z.string().max(100) }).parse(req.body ?? {}).code);
  res.json({ ok: true });
});

meRouter.post('/capture-token', noDemo, async (req, res) => {
  res.json({ capture_token: await regenerateCaptureToken(req.user.id) });
});

// Everything the user has written, as one JSON file (article text excluded).
meRouter.get('/export', async (req, res) => {
  const id = req.user.id;
  const sessions = await db.all(`SELECT id, url, source, title, author, published_at, word_count, tags, stage,
    comprehension_text, comprehension_seconds, comprehension_eval, comprehension_score, interview_score, overall_score,
    verdict, created_at FROM sessions WHERE user_id = ? ORDER BY created_at`, id);
  const ids = sessions.map((s) => s.id);
  const inList = ids.map(() => '?').join(',') || 'NULL';
  const [sets, questions, glossary, reviews] = await Promise.all([
    db.all(`SELECT * FROM question_sets WHERE session_id IN (${inList})`, ...ids),
    db.all(`SELECT q.* FROM questions q JOIN question_sets qs ON qs.id = q.set_id WHERE qs.session_id IN (${inList})`, ...ids),
    db.all('SELECT display_term, entry, extra_examples, sector, lookup_count, leitner_box, created_at FROM glossary_terms WHERE user_id = ?', id),
    db.all('SELECT period_start, period_end, content, created_at FROM weekly_reviews WHERE user_id = ?', id),
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', `attachment; filename="readout-${stamp}.json"`);
  res.json({ exported_at: new Date().toISOString(), user: { name: req.user.name, email: req.user.email }, sessions, question_sets: sets, questions, glossary, weekly_reviews: reviews });
});
