import { describe, expect, it } from "vitest";
import { messagingNumber, PARENT_MESSAGE_LABELS, parentMessage, smsHref, whatsappHref, type ParentMessageKind } from "./parentMessages";

const ctx = {
  parentName: "Parent A Demo",
  childName: "Player A Demo",
  className: "Kickers",
  date: "2027-01-09",
  time: "9:00 AM",
  place: "Lyford Cay field",
  from: "Coach Demo",
};

describe("parentMessage", () => {
  it("uses first names, the class, the day and time", () => {
    expect(parentMessage("late", ctx)).toBe("Hi Parent, it's Coach Demo from Futprep. We're running a few minutes late for Kickers on Saturday 9 Jan at 9:00 AM. Thanks for your patience, see Player soon!");
    expect(parentMessage("reminder", ctx)).toContain("Player has Kickers on Saturday 9 Jan at 9:00 AM at Lyford Cay field.");
    expect(parentMessage("cancelled", ctx)).toContain("Kickers on Saturday 9 Jan at 9:00 AM is cancelled");
  });

  it("never says card payments work, and names no amount", () => {
    const text = parentMessage("payment", ctx);
    expect(text).toMatch(/cash or bank transfer/);
    expect(text).not.toMatch(/card|\$\d/i);
  });

  it("copes with no parent name, no sender and no date", () => {
    expect(parentMessage("cancelled", { parentName: null, childName: "Player A Demo", className: "Juniors" })).toBe("Hi, it's Futprep. Sorry, Juniors is cancelled. We'll let you know about the next one.");
  });

  it("has only the fields it's given: no health or emergency details can reach a message", () => {
    // The context type has no field for them; every kind is built from it alone.
    for (const kind of Object.keys(PARENT_MESSAGE_LABELS) as ParentMessageKind[]) {
      const text = parentMessage(kind, { ...ctx, ...({ allergies: "peanuts", medications: "inhaler", emergencyContactPhone: "+12425550100" } as object) });
      expect(text).not.toMatch(/peanut|inhaler|5550100/);
    }
  });
});

describe("links", () => {
  it("reads Bahamian numbers Bahamas-first and builds wa.me and sms: links", () => {
    expect(messagingNumber("242-555-0123")).toBe("12425550123");
    expect(messagingNumber("+1 242 555 0123")).toBe("12425550123");
    expect(messagingNumber("555-0123")).toBe("12425550123");
    expect(whatsappHref("+12425550123", "Hi & bye")).toBe("https://wa.me/12425550123?text=Hi%20%26%20bye");
    expect(smsHref("+12425550123", "Hi & bye")).toBe("sms:+12425550123?&body=Hi%20%26%20bye");
  });

  it("gives no link for a number it can't read", () => {
    expect(whatsappHref("", "x")).toBeNull();
    expect(smsHref("12", "x")).toBeNull();
    expect(messagingNumber(null)).toBeNull();
  });
});
