import { Link, NavLink } from "react-router-dom";
import { Building2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/shared";
import { useAuth } from "@/auth/AuthContext";
import { useAcademy, useMyAcademies } from "@/hooks/api/academies";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { AcademyDetail } from "@/types/academies";

/** Overview / members / assignments — only for someone who runs an academy. */
export function AcademyTabs() {
  const { t } = useT();
  const tabs = [
    ["/academy", t("academy.tabs.overview")],
    ["/academy/members", t("academy.tabs.members")],
    ["/academy/assignments", t("academy.tabs.assignments")],
  ];
  return (
    <nav className="flex flex-wrap gap-1 border-b border-border" aria-label={t("academy.tabs.label")}>
      {tabs.map(([to, label]) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            cn(
              "border-b-2 px-3 py-2 text-sm font-medium coarse:min-h-11",
              isActive ? "border-primary text-primary" : "border-transparent text-muted-foreground",
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

/** A destructive action that asks first. */
export function ConfirmButton({ label, title, body, onConfirm, disabled }: {
  label: string;
  title: string;
  body: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const { t } = useT();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={disabled} className="text-destructive hover:text-destructive">
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction className={buttonVariants({ variant: "destructive" })} onClick={onConfirm}>
            {label}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Loading, error and "you run no academy" states for the two admin screens. */
export function ManagedAcademy({ title, children }: {
  title: string;
  children: (academy: AcademyDetail) => React.ReactNode;
}) {
  const { t } = useT();
  const { user } = useAuth();
  const mine = useMyAcademies(user?.id);
  const academyId = mine.data?.academies.find((a) => a.myRole === "admin")?.id;
  const detail = useAcademy(academyId);

  const body = () => {
    const failed = mine.error ? mine : detail.error ? detail : null;
    if (failed) {
      return <ErrorState message={t("academy.loadError")} error={failed.error} onRetry={() => void failed.refetch()} />;
    }
    if (mine.isLoading || (academyId && !detail.data)) return <LoadingState />;
    if (!detail.data) {
      return (
        <EmptyState
          icon={<Building2 className="h-6 w-6 text-muted-foreground" />}
          title={t("academy.notAdmin.title")}
          description={t("academy.notAdmin.description")}
          action={<Button asChild variant="outline"><Link to="/academy">{t("academy.notAdmin.action")}</Link></Button>}
        />
      );
    }
    return (
      <>
        <AcademyTabs />
        {children(detail.data)}
      </>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        {detail.data && <p className="text-muted-foreground">{detail.data.name}</p>}
      </div>
      {body()}
    </div>
  );
}
