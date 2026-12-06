import { describe, expect, it } from "vitest";
import { canAccessPage, defaultPage, displayRoleName } from "./product";

const worker = { role: "support_worker", permissions: { roster: ["read", "perform"] } };
const coordinator = { role: "roster_coordinator", permissions: { workforce: ["read"], participants: ["read", "manage"], roster: ["read", "manage"], shift_notes: ["read", "review"], reports: ["read"] } };
const teamLeader = { role: "support_worker", roleName: "Team leader", customRoleId: "x", permissions: { roster: ["read", "perform"], shift_notes: ["review"], access: ["read"] } };

describe("permission-based navigation", () => {
  it("sends frontline workers to My shifts, not the manager roster", () => {
    expect(canAccessPage(worker, "shifts")).toBe(true);
    expect(canAccessPage(worker, "roster")).toBe(false);
    expect(canAccessPage(worker, "notes")).toBe(false);
    expect(canAccessPage(worker, "settings")).toBe(true);
    expect(defaultPage(worker)).toBe("shifts");
  });

  it("follows the permission map, not the role name", () => {
    expect(canAccessPage(coordinator, "roster")).toBe(true);
    expect(canAccessPage(coordinator, "notes")).toBe(true);
    expect(canAccessPage(coordinator, "finance")).toBe(false);
    expect(canAccessPage(coordinator, "access")).toBe(false);
    expect(defaultPage(coordinator)).toBe("dashboard");
    expect(canAccessPage(teamLeader, "notes")).toBe(true);
    expect(canAccessPage(teamLeader, "access")).toBe(true);
  });

  it("shows the custom role name", () => {
    expect(displayRoleName(teamLeader)).toBe("Team leader");
    expect(displayRoleName({ role: "hr_manager" })).toBe("Hr manager");
  });

  it("falls back to the built-in role map without permissions (demo)", () => {
    expect(canAccessPage({ role: "owner" }, "finance")).toBe(true);
    expect(canAccessPage(undefined, "dashboard")).toBe(false);
  });
});
