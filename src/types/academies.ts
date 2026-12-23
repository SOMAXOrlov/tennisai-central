// Shapes returned by server/src/academies/routes.ts.

export type AcademyMemberRole = "admin" | "coach" | "player" | "observer";

export interface AcademyPerson {
  id: string;
  name: string;
}

export interface AcademySummary {
  id: string;
  name: string;
  admins: string[];
  myRole: AcademyMemberRole;
  myCoaches: AcademyPerson[];
  myPlayers: AcademyPerson[];
}

export interface AcademyInvitation {
  id: string;
  name: string;
  admins: string[];
  role: "coach" | "player";
}

export interface MyAcademies {
  canCreate: boolean;
  academies: AcademySummary[];
  invitations: AcademyInvitation[];
}

export interface AcademyMember {
  userId: string;
  publicId: string;
  firstName: string;
  lastName: string;
  accountRole: string;
  role: AcademyMemberRole;
  status: "member" | "invited";
}

export interface AcademyDetail {
  id: string;
  name: string;
  members: AcademyMember[];
  assignments: Array<{ coachId: string; playerId: string; since: string }>;
}
