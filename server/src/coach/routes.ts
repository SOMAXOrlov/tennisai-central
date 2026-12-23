// ============================================================================
// Coach — the coach's own players, and when each of them last logged anything.
//
// Mounted at /api/coach.
//   GET /players   every player this coach may read, with `lastLogged`
//
// Who is in the list is decided by `readablePlayerIds` (authz.ts) and nothing
// here: an active assignment or an active connection, players only.
//
// "Last logged" answers "who do I chase?", so it counts what the PLAYER did,
// by the moment they did it (not the date they wrote on the record), and only
// where the record can say so. A session the coach created, a match the coach
// recorded or an expense a parent entered is not the player logging. The rules
// per source are in lastLogged.ts.
// ============================================================================

import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { asyncHandler, requireAuth, ok, type AuthedRequest } from "../http";
import { readablePlayerIds, requireRole } from "../authz";
import { latestPerPlayer, type LoggedFact } from "./lastLogged";

export const coachRouter = Router();
coachRouter.use(requireAuth);

coachRouter.get(
  "/players",
  requireRole("coach"),
  asyncHandler(async (req: AuthedRequest, res) => {
    const ids = (await readablePlayerIds(req.userId!)).filter((id) => id !== req.userId);
    if (ids.length === 0) return ok(res, []);

    const mine = { playerId: { in: ids } };
    const [players, sessions, matches, notes, expenses, items, setups] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: ids }, role: "player" },
        select: { id: true, publicId: true, firstName: true, lastName: true },
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
      }),
      prisma.training.findMany({
        where: { participants: { some: mine }, playerSessionFeedback: { not: Prisma.AnyNull } },
        select: { playerSessionFeedback: true },
      }),
      prisma.match.groupBy({ by: ["playerId", "createdBy"], where: mine, _max: { createdAt: true } }),
      prisma.matchIssue.groupBy({ by: ["authorId"], where: { authorId: { in: ids } }, _max: { createdAt: true } }),
      // Expenses only. A coach may not see income, and "last logged yesterday"
      // with no expense behind it would tell them there was some.
      prisma.financeEntry.groupBy({
        by: ["playerId", "createdById"],
        where: { ...mine, kind: "expense" },
        _max: { createdAt: true },
      }),
      prisma.equipmentItem.groupBy({ by: ["playerId"], where: mine, _max: { createdAt: true } }),
      prisma.stringSetup.groupBy({ by: ["playerId"], where: mine, _max: { createdAt: true } }),
    ]);

    const facts: LoggedFact[] = [
      ...(sessions ?? []).map((s) => feedbackFact(s.playerSessionFeedback)),
      ...(matches ?? []).map((m) => ({
        playerId: m.playerId, authorId: m.createdBy, at: m._max.createdAt, kind: "match" as const,
      })),
      ...(notes ?? []).map((n) => ({
        playerId: n.authorId, authorId: n.authorId, at: n._max.createdAt, kind: "match_note" as const,
      })),
      ...(expenses ?? []).map((e) => ({
        // No author means the row predates grants (2026-09-21), when the route
        // let nobody but the player write one.
        playerId: e.playerId, authorId: e.createdById ?? e.playerId, at: e._max.createdAt, kind: "expense" as const,
      })),
      // Only the player can add equipment (equipment/routes.ts).
      ...(items ?? []).map((i) => ({
        playerId: i.playerId, authorId: i.playerId, at: i._max.createdAt, kind: "equipment" as const,
      })),
      // A string job has no author column, and a coach may record one too. It
      // is counted, and `kind` travels with it so the coach recognises theirs.
      ...(setups ?? []).map((s) => ({
        playerId: s.playerId, authorId: s.playerId, at: s._max.createdAt, kind: "stringing" as const,
      })),
    ];
    const latest = latestPerPlayer(facts, new Date());

    return ok(
      res,
      (players ?? []).map((p) => ({
        id: p.id,
        playerPublicId: p.publicId,
        firstName: p.firstName,
        lastName: p.lastName,
        lastLogged: latest.get(p.id) ?? null,
      })),
    );
  }),
);

/**
 * A training holds ONE feedback blob, so on a team session it belongs to
 * whoever submitted last. `submittedBy` / `submittedAt` are stamped by
 * PATCH /trainings/:id/feedback; without them it is nobody's.
 */
function feedbackFact(blob: Prisma.JsonValue): LoggedFact {
  const f = (blob && typeof blob === "object" && !Array.isArray(blob) ? blob : {}) as Record<string, unknown>;
  const by = typeof f.submittedBy === "string" ? f.submittedBy : "";
  return {
    playerId: by,
    authorId: by,
    at: typeof f.submittedAt === "string" ? new Date(f.submittedAt) : null,
    kind: "session_feedback",
  };
}
