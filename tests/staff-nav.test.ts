import { describe, expect, it } from "vitest";
import {
  STAFF_NAV_GROUPS,
  isNavItemActive,
  isStaffRole,
  visibleStaffNavGroups,
} from "@/components/staff/nav-items";
import { isStaffArea } from "@/lib/staff-area";

function hrefsFor(role: Parameters<typeof visibleStaffNavGroups>[0]): string[] {
  return visibleStaffNavGroups(role).flatMap((group) => group.items.map((item) => item.href));
}

describe("leva navigacija osoblja", () => {
  it("ne prikazuje ništa učenicima, nastavnicima ni neprijavljenima", () => {
    expect(visibleStaffNavGroups("student")).toEqual([]);
    expect(visibleStaffNavGroups("teacher")).toEqual([]);
    expect(visibleStaffNavGroups(undefined)).toEqual([]);
    expect(isStaffRole("student")).toBe(false);
    expect(isStaffRole("librarian")).toBe(true);
    expect(isStaffRole("admin")).toBe(true);
  });

  it("bibliotekar vidi rad i javni deo, ali ne administraciju", () => {
    const groups = visibleStaffNavGroups("librarian");
    expect(groups.map((g) => g.id)).toEqual(["rad", "javno"]);

    const hrefs = hrefsFor("librarian");
    expect(hrefs).toContain("/bibliotekar");
    expect(hrefs).toContain("/bibliotekar/kasnjenja");
    expect(hrefs).toContain("/bibliotekar/korisnici");
    expect(hrefs).toContain("/izvestaji");
    expect(hrefs.some((href) => href.startsWith("/admin"))).toBe(false);
  });

  it("administrator vidi sve tri grupe i oba panela", () => {
    const groups = visibleStaffNavGroups("admin");
    expect(groups.map((g) => g.id)).toEqual(["rad", "administracija", "javno"]);

    const hrefs = hrefsFor("admin");
    expect(hrefs).toContain("/bibliotekar/knjige");
    expect(hrefs).toContain("/admin/inventura");
    expect(hrefs).toContain("/admin/uvoz");
    expect(hrefs).toContain("/admin/audit");
  });

  it("administracija je adminOnly i pored dozvola koje bibliotekar ima", () => {
    // Bibliotekar ima copies:write i users:import, ali /admin stranice traže admin ulogu.
    const librarianAdminHrefs = hrefsFor("librarian").filter((href) => href.startsWith("/admin/"));
    expect(librarianAdminHrefs).toEqual([]);

    const inventura = STAFF_NAV_GROUPS.find((g) => g.id === "administracija")?.items.find(
      (item) => item.href === "/admin/inventura",
    );
    expect(inventura?.permission).toBe("copies:write");
  });

  it("stavke bez dozvole su staff-only, ne javne", () => {
    const javno = visibleStaffNavGroups("student");
    expect(javno).toEqual([]);
    expect(visibleStaffNavGroups("librarian").every((g) => !g.adminOnly)).toBe(true);
  });
});

describe("aktivna stavka navigacije", () => {
  it("Panel je aktivan samo na tačnoj putanji", () => {
    expect(isNavItemActive("/bibliotekar", "/bibliotekar", true)).toBe(true);
    expect(isNavItemActive("/bibliotekar", "/bibliotekar/knjige", true)).toBe(false);
    expect(isNavItemActive("/admin", "/admin/audit", true)).toBe(false);
  });

  it("podstranice drže aktivnu stavku", () => {
    expect(isNavItemActive("/bibliotekar/kasnjenja", "/bibliotekar/kasnjenja")).toBe(true);
    expect(isNavItemActive("/bibliotekar", "/bibliotekar/knjige")).toBe(true);
    expect(isNavItemActive("/admin/audit", "/admin/auditx")).toBe(false);
  });

  it("početna i heš-linkovi nisu aktivna stranica", () => {
    expect(isNavItemActive("/", "/")).toBe(true);
    expect(isNavItemActive("/", "/katalog")).toBe(false);
    expect(isNavItemActive("/bibliotekar#brze-akcije", "/bibliotekar")).toBe(false);
  });
});

describe("detekcija staff panela", () => {
  it("prepoznaje panele i ne hvata slične prefikse", () => {
    expect(isStaffArea("/bibliotekar")).toBe(true);
    expect(isStaffArea("/bibliotekar/kasnjenja")).toBe(true);
    expect(isStaffArea("/admin")).toBe(true);
    expect(isStaffArea("/admin/audit")).toBe(true);

    expect(isStaffArea("/")).toBe(false);
    expect(isStaffArea("/katalog")).toBe(false);
    expect(isStaffArea("/bibliotekarx")).toBe(false);
    expect(isStaffArea("/adminx")).toBe(false);
    expect(isStaffArea(null)).toBe(false);
  });
});
