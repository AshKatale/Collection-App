/**
 * Collect-screen sequence: the order in which a user goes through their customers.
 *
 *   everyone          their own sequence
 *   Owner             also the sequence of their own collectors
 *   Admin             also the sequence of any collector
 *
 * One sequence per user, used every day. The last save wins.
 */
const prisma = require('../db');

const MAX_CUSTOMERS = 20000;
const fail = (res, status, message) => res.status(status).json({ success: false, message });

/** The user whose sequence is addressed (?userId= / body.userId, default: the caller), if allowed. */
async function targetUser(req, userId) {
  const me = req.user;
  if (!userId || userId === me.id) return { user: me };
  if (me.role === 'COLLECTOR') return { error: [403, 'You can only arrange your own sequence'] };
  const user = await prisma.user.findUnique({
    where: { id: String(userId) },
    select: { id: true, role: true, ownerId: true, isActive: true },
  });
  if (!user || user.role !== 'COLLECTOR' || !user.isActive) return { error: [404, 'Collector not found'] };
  if (me.role === 'OWNER' && user.ownerId !== me.id) return { error: [403, 'Not your collector'] };
  return { user };
}

/** Of the given ids, those that are customers this user collects from. */
async function visibleIds(user, ids) {
  const where = { id: { in: ids }, isActive: true };
  if (user.role === 'OWNER') where.ownerId = user.id;
  if (user.role === 'COLLECTOR') where.assignments = { some: { collectorId: user.id } };
  const rows = await prisma.customer.findMany({ where, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

const present = (userId, row) => ({
  userId,
  customerIds: row?.customerIds ?? [],
  updatedAt: row?.updatedAt ?? null,
  updatedByName: row?.updatedByName ?? null,
});

const handle = (fn) => async (req, res) => {
  try {
    const target = await targetUser(req, req.query.userId || req.body?.userId);
    if (target.error) return fail(res, ...target.error);
    return await fn(req, res, target.user);
  } catch (err) {
    console.error('Collect sequence error:', err);
    return fail(res, 500, 'Internal server error');
  }
};

/** GET /api/collect-sequence?userId= */
const getSequence = handle(async (req, res, user) => {
  const row = await prisma.collectSequence.findUnique({ where: { userId: user.id } });
  res.json({ success: true, data: present(user.id, row) });
});

/** PUT /api/collect-sequence  { userId?, customerIds: [...] } */
const saveSequence = handle(async (req, res, user) => {
  const ids = req.body.customerIds;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_CUSTOMERS || ids.some((id) => typeof id !== 'string' || id.length > 64)) {
    return fail(res, 400, 'customerIds must be a list of customer ids');
  }
  const unique = [...new Set(ids)];
  // Customers removed or reassigned in the meantime are simply left out
  const allowed = await visibleIds(user, unique);
  const customerIds = unique.filter((id) => allowed.has(id));
  const data = { customerIds, updatedById: req.user.id, updatedByName: req.user.name };
  const row = await prisma.collectSequence.upsert({ where: { userId: user.id }, create: { userId: user.id, ...data }, update: data });
  res.json({ success: true, data: present(user.id, row) });
});

/** DELETE /api/collect-sequence?userId=  -> back to account-number order */
const resetSequence = handle(async (req, res, user) => {
  await prisma.collectSequence.deleteMany({ where: { userId: user.id } });
  res.json({ success: true, data: present(user.id, null) });
});

module.exports = { getSequence, saveSequence, resetSequence };
