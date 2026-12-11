import { NextResponse } from "next/server";
import { notifyStaffOfNewRegistration } from "@/db/futprepRegistrationNotices";
import { bodyOf, readJson } from "@/lib/api/body";
import { FUTPREP_CLOSED_MESSAGE, FUTPREP_PORTPASS_URL, publicFutprepWriteAllowed } from "@/lib/futprepOffSite";
import { futprepOrganization } from "@/db/growth";
import { memberEarlyAccess, recordOnlineRedemption } from "@/db/memberPerks";
import { afterResponse } from "@/lib/afterResponse";
import {
  createFutprepRegistration,
  type FutprepRegistrationInput,
} from "@/db/registrations";
import { cleanHost, isHeardAnswer, type HeardAnswer } from "@/lib/attribution";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { getSession } from "@/lib/auth/session";
import { sendFutprepRegistrationReceivedEmail } from "@/lib/email";
import { nassauToday } from "@/lib/futprepTerms";
import { normalizePhoneE164 } from "@/lib/phone";
import { ageWords, dobFromAgeMonths, howToPayLines, quickChildDob } from "@/lib/quickRegistration";
import { loadFutprepHowToPay } from "@/db/futprepHowToPay";

// The consent wording of the three-tap form (brief 27, C), recorded on the
// registration so staff can tell which words a parent agreed to.
const QUICK_CONSENT_VERSION = "futprep-quick-2026-10";

// Phones are stored as E.164 when they can be read as a number (the form
// sends them that way); anything else is kept as typed rather than
// rejected, so a registration is never lost over a phone format.
function phone(body: Record<string, unknown>, field: string): string {
  const raw = clean(body, field);
  return normalizePhoneE164(raw) ?? raw;
}

const limits: Record<string, number> = {
  parentName: 120, parentEmail: 180, parentPhone: 40, relationship: 60,
  childName: 120, childDob: 10, gender: 40,
  emergencyContactName: 120, emergencyContactPhone: 40,
  allergies: 1000, medicalConditions: 1000, medications: 1000,
  // healthNotes lands in medicalConditions, so it has the same ceiling.
  specialNeeds: 1500, authorizedPickup: 1000, additionalNotes: 1500, healthNotes: 1000,
  programSlug: 40, paymentFrequency: 20, paymentMethod: 30,
  photoConsent: 10, signatureName: 120,
  // Growth tracking (28 Sept): the parent's answer, an optional referral
  // code, and the attribution the page read from the cookie / URL.
  heardAboutUs: 40, referralCode: 40, utmSource: 80, utmMedium: 80, utmCampaign: 80, referrerHost: 120,
};

// Each submission sends an email to whatever address was typed, so the
// form is limited per address and per parent email: generous enough for a
// busy sign-up table on one Wi-Fi, tight enough that it can't be used to
// flood someone's inbox. (In memory, per server instance.)
const perAddress = createRateLimiter(30, 10 * 60 * 1000);
const perParentEmail = createRateLimiter(6, 10 * 60 * 1000);

function clean(body: Record<string, unknown>, field: string) {
  return (typeof body[field] === "string" ? body[field].trim() : "").slice(0, limits[field] ?? 250);
}

// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["parentName", "parentEmail", "parentPhone", "relationship", "childName", "childDob", "gender", "authorizedPickup", "emergencyContactName", "emergencyContactPhone", "allergies", "medicalConditions", "medications", "specialNeeds", "additionalNotes", "offerKey", "paymentFrequency", "paymentMethod", "photoConsent", "signatureName", "consentAccepted", "heardAboutUs", "referralCode", "programSlug", "termId", "mode", "returnToken", "trialSessionId", "joinFromTrialCode", "utmSource", "utmMedium", "utmCampaign", "referrerHost", "viaPortpass", "childAgeMonths", "healthNotes"]);

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    const read = await readJson(request, Body);
    if (!read.ok) return read.response;
    body = read.value;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  // Futprep is off PortPass's public pages (lib/futprepOffSite.ts): a new
  // registration comes only through register.futprep.com; a returning
  // family's own link still finishes here.
  if (!publicFutprepWriteAllowed(request.headers.get("host"), { returnToken: body.returnToken })) {
    return NextResponse.json({ error: FUTPREP_CLOSED_MESSAGE, url: FUTPREP_PORTPASS_URL }, { status: 410 });
  }

  const typedEmail = clean(body, "parentEmail").toLowerCase();
  if (perAddress(clientIp(request)) || (typedEmail && perParentEmail(typedEmail))) {
    return NextResponse.json({ error: "That's a lot of registrations in a short time. Wait a few minutes and try again, or message Futprep on WhatsApp." }, { status: 429 });
  }

  // Part C (brief 06 v2): a free trial and a waitlist entry owe nothing
  // yet, so they don't ask how the parent will pay.
  const mode = body.mode === "trial" ? "trial" : body.mode === "waitlist" ? "waitlist" : body.mode === "quick" ? "quick" : "standard";
  if (mode === "trial" || mode === "waitlist") {
    if (!clean(body, "paymentFrequency")) body.paymentFrequency = "weekly";
    if (!clean(body, "paymentMethod")) body.paymentMethod = "cash";
  }

  // Booking in three taps (brief 27, C): the parent gives their name and
  // phone (email optional), the child's name and age, one health-notes
  // box, how they will pay, the photo answer and one combined consent.
  // The rest of the record is filled from that: the parent is the
  // emergency contact and the pickup person until they say otherwise at
  // the registration detail (a coach enters what the parent sends on
  // WhatsApp); the date of birth is derived from the age (the first of the
  // month, "turned it this month") and the notes say so; the health notes
  // go in medical_conditions.
  if (mode === "quick") {
    const today = nassauToday();
    // The new register (V4) sends the exact birthday; older pages send the
    // age in months, from which an approximate date of birth is made. The
    // class's age rule is checked against it either way (AGE_MISMATCH).
    const exactDob = quickChildDob(clean(body, "childDob"), today);
    const ageMonths = Number(body.childAgeMonths);
    if (!exactDob && (!Number.isInteger(ageMonths) || ageMonths < 0 || ageMonths > 18 * 12)) {
      return NextResponse.json({ error: body.childAgeMonths === undefined ? "Enter the child's birthday." : "Enter the child's age." }, { status: 400 });
    }
    const parentName = clean(body, "parentName");
    body.childDob = exactDob ?? dobFromAgeMonths(ageMonths, today);
    body.relationship = clean(body, "relationship") || "Parent/guardian";
    body.gender = "Not given";
    body.emergencyContactName = parentName;
    body.emergencyContactPhone = clean(body, "parentPhone");
    body.authorizedPickup = parentName;
    body.signatureName = parentName;
    body.allergies = "";
    body.medications = "";
    body.specialNeeds = "";
    body.medicalConditions = clean(body, "healthNotes");
    body.additionalNotes = exactDob
      ? "Quick form: emergency contact and pickup default to the parent."
      : `Quick form: age given as ${ageWords(ageMonths)} on ${today}, so the date of birth is approximate. Emergency contact and pickup default to the parent.`;
  }

  const required = [
    "parentName","parentEmail","parentPhone","relationship","childName","childDob","gender",
    "emergencyContactName","emergencyContactPhone","authorizedPickup","programSlug",
    "paymentFrequency","paymentMethod","photoConsent","signatureName",
  ].filter((field) => mode !== "quick" || field !== "parentEmail");

  if (required.some((field) => !clean(body, field))) {
    return NextResponse.json({ error: "Please complete all required fields." }, { status: 400 });
  }

  // An email is optional on the three-tap form; everywhere else it is required.
  const parentEmail = clean(body, "parentEmail");
  if (parentEmail ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail) : mode !== "quick") {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }

  const programSlug = clean(body, "programSlug");
  if (!programSlug) {
    return NextResponse.json({ error: "Choose a valid class." }, { status: 400 });
  }

  const paymentFrequency = clean(body, "paymentFrequency");
  if (!["weekly","term"].includes(paymentFrequency)) {
    return NextResponse.json({ error: "Choose a valid payment frequency." }, { status: 400 });
  }

  const paymentMethod = clean(body, "paymentMethod");
  if (!["cash","bank_transfer","online_banking"].includes(paymentMethod)) {
    return NextResponse.json({ error: "Choose Cash, Bank Transfer, or Online Banking Transfer." }, { status: 400 });
  }

  const photoConsent = clean(body, "photoConsent");
  if (!["yes","no"].includes(photoConsent)) {
    return NextResponse.json({ error: "Please choose a photo/video permission option." }, { status: 400 });
  }

  if (body.consentAccepted !== true) {
    return NextResponse.json({ error: "Parent/guardian consent is required to register." }, { status: 400 });
  }

  // The three-tap form doesn't ask; brief 05's UTM and referrer still arrive.
  const heardAnswer = clean(body, "heardAboutUs");
  const heardAboutUs: HeardAnswer | null = isHeardAnswer(heardAnswer) ? heardAnswer : null;
  if (!heardAboutUs && mode !== "quick") {
    return NextResponse.json({ error: "Tell us how you heard about Futprep." }, { status: 400 });
  }

  // Member early access (brief 10): a signed-in member may register in the
  // hours before a term opens to everyone, when Futprep has a live
  // early-access perk. Decided here from the session, never from the form;
  // a hiccup reading the perk leaves the public rules in force.
  const session = await getSession();
  const early = session && (mode === "standard" || mode === "quick")
    ? await futprepOrganization().then(async (organization) => (organization ? { organizationId: organization.id, perk: await memberEarlyAccess(organization.id, session.userId) } : null)).catch(() => null)
    : null;

  const input: FutprepRegistrationInput = {
    parentName: clean(body,"parentName"),
    parentEmail,
    parentPhone: phone(body,"parentPhone"),
    relationship: clean(body,"relationship"),
    childName: clean(body,"childName"),
    childDob: clean(body,"childDob"),
    gender: clean(body,"gender"),
    emergencyContactName: clean(body,"emergencyContactName"),
    emergencyContactPhone: phone(body,"emergencyContactPhone"),
    allergies: clean(body,"allergies"),
    medicalConditions: clean(body,"medicalConditions"),
    medications: clean(body,"medications"),
    specialNeeds: clean(body,"specialNeeds"),
    authorizedPickup: clean(body,"authorizedPickup"),
    additionalNotes: clean(body,"additionalNotes"),
    programSlug: programSlug as FutprepRegistrationInput["programSlug"],
    termId: Number.isInteger(Number(body.termId)) && Number(body.termId) > 0 ? Number(body.termId) : null,
    paymentFrequency: paymentFrequency as FutprepRegistrationInput["paymentFrequency"],
    paymentMethod: paymentMethod as FutprepRegistrationInput["paymentMethod"],
    photoConsent: photoConsent as FutprepRegistrationInput["photoConsent"],
    consentAccepted: true,
    signatureName: clean(body,"signatureName"),
    heardAboutUs,
    referralCode: clean(body, "referralCode") || null,
    mode: mode === "quick" ? "standard" : mode,
    consentVersion: mode === "quick" ? QUICK_CONSENT_VERSION : null,
    returnToken: typeof body.returnToken === "string" ? body.returnToken.slice(0, 80) : null,
    trialSessionId: Number.isInteger(Number(body.trialSessionId)) && Number(body.trialSessionId) > 0 ? Number(body.trialSessionId) : null,
    joinFromTrialCode: typeof body.joinFromTrialCode === "string" ? body.joinFromTrialCode.slice(0, 40) : null,
    // A free trial is a member perk: only for a signed-in parent. The
    // session comes from the cookie, never the request body.
    signedInUserId: mode === "trial" ? session?.userId ?? null : null,
    memberEarlyHours: early?.perk?.hours ?? null,
    attribution: {
      utmSource: clean(body, "utmSource") || null,
      utmMedium: clean(body, "utmMedium") || null,
      utmCampaign: clean(body, "utmCampaign") || null,
      referrerHost: cleanHost(clean(body, "referrerHost")),
      viaPortpass: body.viaPortpass === true,
    },
  };

  try {
    const registration = await createFutprepRegistration(input);
    // Booked in the members-only window: the perk is on the record, with
    // the registration's reference. Never a reason to fail the booking.
    if (registration.memberEarlyAccess && session && early?.perk) {
      await recordOnlineRedemption(early.organizationId, early.perk.perkId, session.userId, registration.referenceCode).catch((error) => console.error("member early access not recorded", error instanceof Error ? error.message : ""));
    }
    // The "registration received" email carries an amount due and payment
    // instructions, so it goes only for a real place; a waitlist entry or
    // a free trial gets its confirmation on screen.
    const origin = new URL(request.url).origin;
    if (registration.registrationStatus === "pending" && input.parentEmail) afterResponse(async () => sendFutprepRegistrationReceivedEmail({
      organizationId: (await futprepOrganization().catch(() => null))?.id ?? null,
      parentEmail: input.parentEmail,
      parentName: input.parentName,
      childName: input.childName,
      programName: `${registration.program.name} · ${registration.term.name}`,
      day: registration.program.day,
      time: registration.program.time,
      endTime: registration.program.endTime,
      location: registration.term.location,
      amountDueCents: registration.amountDueCents,
      referenceCode: registration.referenceCode,
      statusUrl: `${origin}/futprep/my/${registration.referenceCode}`,
      // The same "How to pay" the Done screen shows. Online banking is a
      // bank transfer from the parent's own app.
      howToPay: await (async () => {
        const method = paymentMethod === "cash" ? "cash" : "bank_transfer";
        const { howToPay } = await loadFutprepHowToPay();
        return { title: method === "cash" ? "How to pay: cash" : "How to pay: bank transfer", lines: howToPayLines(method, howToPay, registration.referenceCode) };
      })(),
    }));
    // Futprep's desk hears about every new registration, place, waitlist
    // or taster: first name, programme, term and reference only.
    afterResponse(() => notifyStaffOfNewRegistration(registration.organizationId, {
      childName: input.childName,
      programName: registration.program.name,
      termName: registration.term.name,
      referenceCode: registration.referenceCode,
      registrationStatus: registration.registrationStatus,
    }));
    return NextResponse.json({ registration }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVALID_PROGRAM" || message === "PROGRAM_NOT_AVAILABLE") return NextResponse.json({ error: "Choose a valid class." }, { status: 400 });
    if (message === "AGE_MISMATCH") return NextResponse.json({ error: "The child’s age does not match the selected class." }, { status: 400 });
    if (message === "TRIAL_SIGN_IN_REQUIRED") return NextResponse.json({ error: "Sign in to PortPass to book the free taster Saturday." }, { status: 401 });
    if (message === "TRIAL_NOT_AVAILABLE") return NextResponse.json({ error: "That isn't the taster Saturday for this class." }, { status: 400 });
    if (message === "TRIAL_FULL") return NextResponse.json({ error: "The free taster spots for this class are taken. Register for the term, or message Futprep on WhatsApp." }, { status: 409 });
    if (message === "TRIAL_ALREADY_USED") return NextResponse.json({ error: "This child has already had a free taster. Register for the term to keep playing." }, { status: 409 });
    if (message === "RETURN_LINK_INVALID") return NextResponse.json({ error: "This early-access link isn't valid any more. Message Futprep on WhatsApp for a new one." }, { status: 400 });
    if (message === "JOIN_LINK_INVALID") return NextResponse.json({ error: "This join link doesn't match the class. Message Futprep on WhatsApp." }, { status: 400 });
    if (message === "TERM_CLOSED") return NextResponse.json({ error: "Registration for that session has closed. Message Futprep on WhatsApp if you still need a spot." }, { status: 409 });
    if (message === "SPOT_OPEN") return NextResponse.json({ error: "Good news: a spot has just opened in this class. Reload the page to register for it." }, { status: 409 });
    if (message === "PROGRAM_FULL") return NextResponse.json({ error: "That class has reached capacity." }, { status: 409 });
    // The existing code is not returned: anyone who knows a parent's email and
    // a child's name and birthday could otherwise collect it here.
    if (message.startsWith("DUPLICATE:")) return NextResponse.json({ error: "A registration for this child has already been received for this session. Your reference code was on the confirmation screen and in the email we sent, if you gave one; message Futprep on WhatsApp if you can't find it." }, { status: 409 });
    console.error("Futprep registration error", error);
    return NextResponse.json({ error: "We couldn’t complete the registration. Please try again." }, { status: 500 });
  }
}
