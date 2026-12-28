import { describe, expect, it } from "vitest";
import { isValidStaffPassword, staffPasswordProblem } from "./staffPassword";

describe("staff password rule", () => {
  it("accepts a 10+ character password of letters, numbers, spaces or symbols", () => {
    expect(isValidStaffPassword("test password 7!")).toBe(true);
    expect(isValidStaffPassword("1234567890")).toBe(true);
  });
  it("refuses a short or over-long one, and a six-digit PIN as a new password", () => {
    expect(staffPasswordProblem("123456")).toBe("length");
    expect(staffPasswordProblem("a".repeat(9) + "b")).toBeNull();
    expect(staffPasswordProblem("ab".repeat(33))).toBe("length");
  });
  it("refuses one repeated character and the account name", () => {
    expect(staffPasswordProblem("aaaaaaaaaaaa")).toBe("repeated");
    expect(staffPasswordProblem("Coach-Jordan", "coach-jordan")).toBe("account_name");
  });
  it("refuses control characters", () => {
    expect(staffPasswordProblem("good-password\n1")).toBe("characters");
  });
});
