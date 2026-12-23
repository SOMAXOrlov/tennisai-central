import { useState } from "react";
import { Link } from "react-router-dom";
import { Link2 } from "lucide-react";
import { academiesApi } from "@/api/endpoints/academies";
import { useAcademyMutation } from "@/hooks/api/academies";
import { DashboardCard } from "@/components/dashboard/DashboardCard";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/shared";
import { useT } from "@/lib/i18n";
import type { AcademyDetail, AcademyMember } from "@/types/academies";
import { ConfirmButton, ManagedAcademy } from "./shared";

const fullName = (m: AcademyMember) => `${m.firstName} ${m.lastName}`;

function PlayerCoaches({ academy, player, coaches }: {
  academy: AcademyDetail;
  player: AcademyMember;
  coaches: AcademyMember[];
}) {
  const { t } = useT();
  const [coachId, setCoachId] = useState("");
  const assign = useAcademyMutation(
    (id: string) => academiesApi.assign(academy.id, id, player.userId),
    "assigned",
    "assignFailed",
  );
  const end = useAcademyMutation(
    (id: string) => academiesApi.unassign(academy.id, id, player.userId),
    "unassigned",
    "unassignFailed",
  );

  const assignedIds = new Set(academy.assignments.filter((a) => a.playerId === player.userId).map((a) => a.coachId));
  const assigned = coaches.filter((c) => assignedIds.has(c.userId));
  const free = coaches.filter((c) => !assignedIds.has(c.userId));
  const playerName = fullName(player);

  return (
    <DashboardCard title={playerName} description={player.publicId} icon={<Link2 className="h-4 w-4" />}>
      {assigned.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("academy.assignments.noCoach")}</p>
      ) : (
        <ul className="space-y-1">
          {assigned.map((c) => (
            <li key={c.userId} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-foreground">{fullName(c)}</span>
              <ConfirmButton
                label={t("academy.assignments.end")}
                title={t("academy.assignments.endTitle", { coach: fullName(c), player: playerName })}
                body={t("academy.assignments.endBody")}
                disabled={end.isPending}
                onConfirm={() => end.mutate(c.userId)}
              />
            </li>
          ))}
        </ul>
      )}
      {free.length > 0 && (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row">
          <Select value={coachId} onValueChange={setCoachId}>
            <SelectTrigger className="flex-1" aria-label={t("academy.assignments.chooseFor", { player: playerName })}>
              <SelectValue placeholder={t("academy.assignments.choose")} />
            </SelectTrigger>
            <SelectContent>
              {free.map((c) => <SelectItem key={c.userId} value={c.userId}>{fullName(c)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button
            disabled={!free.some((c) => c.userId === coachId) || assign.isPending}
            onClick={() => assign.mutate(coachId, { onSuccess: () => setCoachId("") })}
          >
            {t("academy.assignments.assign")}
          </Button>
        </div>
      )}
    </DashboardCard>
  );
}

export default function AssignmentsPage() {
  const { t } = useT();
  return (
    <ManagedAcademy title={t("academy.assignments.title")}>
      {(academy) => {
        const joined = academy.members.filter((m) => m.status === "member");
        const players = joined.filter((m) => m.role === "player");
        // An admin who holds a coach account can be given players too.
        const coaches = joined.filter(
          (m) => (m.role === "coach" || m.role === "admin") && m.accountRole === "coach",
        );
        if (!players.length || !coaches.length) {
          return (
            <EmptyState
              icon={<Link2 className="h-6 w-6 text-muted-foreground" />}
              title={t("academy.assignments.emptyTitle")}
              description={t("academy.assignments.emptyDescription")}
              action={
                <Button asChild variant="outline">
                  <Link to="/academy/members">{t("academy.tabs.members")}</Link>
                </Button>
              }
            />
          );
        }
        return (
          <>
            <p className="text-sm text-muted-foreground">{t("academy.assignments.help")}</p>
            <div className="grid gap-4 lg:grid-cols-2">
              {players.map((p) => <PlayerCoaches key={p.userId} academy={academy} player={p} coaches={coaches} />)}
            </div>
          </>
        );
      }}
    </ManagedAcademy>
  );
}
