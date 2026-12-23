// Academy screens: what each person is offered, the states, and which write
// each control sends. The API module is the seam that is faked; the hooks and
// pages are real.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import en from "@/locales/en.json";
import type { AcademyDetail, MyAcademies } from "@/types/academies";
import type { ConnectionRequest } from "@/types";

let activeRelationships: ConnectionRequest[] = [];
const refresh = vi.fn();

vi.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "me", role: "coach", firstName: "Head", lastName: "Coach" } }),
}));
vi.mock("@/store/ConnectionStore", () => ({
  useConnections: () => ({ activeRelationships, connectedPlayers: [], requests: [], refresh }),
}));

const api = vi.hoisted(() => ({
  mine: vi.fn(), get: vi.fn(), create: vi.fn(), invite: vi.fn(), accept: vi.fn(), decline: vi.fn(),
  setRole: vi.fn(), removeMember: vi.fn(), assign: vi.fn(), unassign: vi.fn(), assignedPlayers: vi.fn(),
}));
vi.mock("@/api/endpoints/academies", () => ({ academiesApi: api }));

import AcademyPage from "@/pages/academy/AcademyPage";
import MembersPage from "@/pages/academy/MembersPage";
import AssignmentsPage from "@/pages/academy/AssignmentsPage";

const A = en.academy;

const nothing: MyAcademies = { canCreate: false, academies: [], invitations: [] };
const running: MyAcademies = {
  canCreate: false,
  invitations: [],
  academies: [{ id: "A", name: "Baseline", myRole: "admin", admins: [], myCoaches: [], myPlayers: [] }],
};
const member = (userId: string, role: "admin" | "coach" | "player", status: "member" | "invited" = "member") => ({
  userId, publicId: `TAI-${userId}`, firstName: userId, lastName: "Test",
  accountRole: role === "player" ? "player" : "coach", role, status,
});
const detail: AcademyDetail = {
  id: "A",
  name: "Baseline",
  members: [member("me", "admin"), member("Cora", "coach"), member("Pat", "player")],
  assignments: [],
};

function show(page: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  activeRelationships = [];
  api.mine.mockResolvedValue({ data: running });
  api.get.mockResolvedValue({ data: detail });
  for (const write of [api.create, api.invite, api.accept, api.removeMember, api.assign, api.unassign]) {
    write.mockResolvedValue({ data: null });
  }
});
afterEach(cleanup);

describe("academy overview", () => {
  it("offers a coach without an academy the form to create one", async () => {
    api.mine.mockResolvedValue({ data: { ...nothing, canCreate: true } });
    show(<AcademyPage />);
    const user = userEvent.setup();
    const submit = await screen.findByRole("button", { name: A.create.submit });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText(A.create.nameLabel), "Baseline");
    await user.click(submit);
    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.calls[0][0]).toBe("Baseline");
    expect(screen.queryByRole("link", { name: A.tabs.members })).not.toBeInTheDocument();
  });

  it("states what accepting shares, then sends the answer", async () => {
    api.mine.mockResolvedValue({
      data: { ...nothing, invitations: [{ id: "A", name: "Baseline", admins: ["Head Coach"], role: "player" }] },
    });
    show(<AcademyPage />);
    expect(await screen.findByText(A.invitation.consent.player)).toBeInTheDocument();
    expect(api.accept).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: A.invitation.accept }));
    await waitFor(() => expect(api.accept.mock.calls[0]?.[0]).toBe("A"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("asks before leaving", async () => {
    show(<AcademyPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: A.leave.action }));
    expect(api.removeMember).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.leave.action }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith("A", "me"));
  });

  it("shows the empty state to someone with nothing and nothing to create", async () => {
    api.mine.mockResolvedValue({ data: nothing });
    show(<AcademyPage />);
    expect(await screen.findByText(A.empty.title)).toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    api.mine.mockRejectedValue(new Error("boom"));
    show(<AcademyPage />);
    expect(await screen.findByText(A.loadError)).toBeInTheDocument();
  });
});

describe("members", () => {
  it("lists members and offers no way out for the only admin", async () => {
    show(<MembersPage />);
    const mine = await screen.findByTestId("member-me");
    expect(within(mine).getByText(A.members.onlyAdmin)).toBeInTheDocument();
    expect(within(mine).queryByRole("button")).not.toBeInTheDocument();
  });

  it("removes a member only after confirmation", async () => {
    show(<MembersPage />);
    const user = userEvent.setup();
    const row = await screen.findByTestId("member-Pat");
    await user.click(within(row).getByRole("button", { name: A.members.remove }));
    expect(api.removeMember).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.members.remove }));
    await waitFor(() => expect(api.removeMember).toHaveBeenCalledWith("A", "Pat"));
  });

  it("sends nobody to invite to the connections page", async () => {
    show(<MembersPage />);
    expect(await screen.findByRole("link", { name: A.invite.connect })).toHaveAttribute("href", "/connections");
  });

  it("tells a non-admin these screens are not theirs, without asking for members", async () => {
    api.mine.mockResolvedValue({ data: nothing });
    show(<MembersPage />);
    expect(await screen.findByText(A.notAdmin.title)).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });
});

describe("assignments", () => {
  it("explains what is missing when there is nobody to pair", async () => {
    api.get.mockResolvedValue({ data: { ...detail, members: [member("me", "admin")] } });
    show(<AssignmentsPage />);
    expect(await screen.findByText(A.assignments.emptyTitle)).toBeInTheDocument();
  });

  it("ends an assignment after confirmation", async () => {
    api.get.mockResolvedValue({
      data: { ...detail, assignments: [{ coachId: "Cora", playerId: "Pat", since: "2026-12-01T00:00:00Z" }] },
    });
    show(<AssignmentsPage />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: A.assignments.end }));
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: A.assignments.end }));
    await waitFor(() => expect(api.unassign).toHaveBeenCalledWith("A", "Cora", "Pat"));
  });
});
