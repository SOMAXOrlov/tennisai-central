// ============================================================
// Which sessions a player can still check in on. Pure.
//
// A training stores ONE `playerSessionFeedback`, whoever wrote it last. So a
// group session a team-mate has already answered is not offered: saving from
// here would erase their words.
// ============================================================
import { differenceInCalendarDays } from "date-fns";
import { feedbackBy } from "@/lib/roster/playerFile";
import type { TrainingSession } from "@/types";

/** How far back the check-in sheet offers a session. */
export const CHECKIN_WINDOW_DAYS = 14;
/** How long the home screen mentions a session with no check-in. */
export const NUDGE_WINDOW_DAYS = 3;

/** Sessions this player was in that have started: not called off, not marked away. */
export function attendedSessions(playerId: string, trainings: readonly TrainingSession[], now: Date): TrainingSession[] {
  return trainings
    .filter((s) => {
      const mark = s.attendance?.find((a) => a.playerId === playerId)?.status;
      return (
        s.playerIds.includes(playerId) &&
        s.status !== "cancelled" &&
        mark !== "absent" &&
        mark !== "excused" &&
        new Date(s.startDate).getTime() <= now.getTime()
      );
    })
    .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
}

export interface CheckInCandidates {
  /** No check-in yet, newest first. */
  open: TrainingSession[];
  /** Recent group sessions left out because a team-mate's check-in is on them. */
  takenByOthers: number;
}

export function checkInCandidates(playerId: string, trainings: readonly TrainingSession[], now: Date): CheckInCandidates {
  const recent = attendedSessions(playerId, trainings, now).filter(
    (s) => differenceInCalendarDays(now, new Date(s.startDate)) <= CHECKIN_WINDOW_DAYS,
  );
  return {
    open: recent.filter((s) => !s.playerSessionFeedback),
    takenByOthers: recent.filter((s) => s.playerSessionFeedback && !feedbackBy(playerId, s)).length,
  };
}

/**
 * The one session the home screen mentions: the latest finished one, if it is
 * a few days old at most and has no check-in. Never an older one behind it, so
 * answering (or ignoring) it does not produce the next in a queue.
 */
export function nudgeSession(playerId: string, trainings: readonly TrainingSession[], now: Date): TrainingSession | null {
  const latest = attendedSessions(playerId, trainings, now).find((s) => new Date(s.endDate).getTime() <= now.getTime());
  if (!latest || latest.playerSessionFeedback) return null;
  return differenceInCalendarDays(now, new Date(latest.endDate)) <= NUDGE_WINDOW_DAYS ? latest : null;
}
