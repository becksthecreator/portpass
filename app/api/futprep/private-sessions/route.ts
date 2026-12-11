import { NextResponse } from "next/server";
import { bodyOf, readJson } from "@/lib/api/body";
import { createPrivateSessionRequest } from "@/db/coaches";
import { notifyNewPrivateSessionRequest } from "@/db/privateSessionNotices";
import { afterResponse } from "@/lib/afterResponse";
import { clientIp, createRateLimiter } from "@/lib/auth/rateLimit";
import { cleanHost, tag } from "@/lib/attribution";
import { isEmail } from "@/lib/paymentRequests/input";
import { cleanExtraChildren, extraChildrenNote } from "@/lib/privateSessionForm";
import { FUTPREP_CLOSED_MESSAGE, FUTPREP_PORTPASS_URL, publicFutprepWriteAllowed } from "@/lib/futprepOffSite";

// @public-route: parents request a private session or party here.
const limited = createRateLimiter(8, 10 * 60_000);
// A request now sends email (Brief 29, part A), so one typed address gets a
// few a day, not a stream: the form is not a way to make Futprep write to
// someone.
const perEmail = createRateLimiter(3, 60 * 60_000);

// The fields this route reads, and no others (lib/api/body.ts).
const Body = bodyOf(["requestType", "serviceSlug", "childrenCount", "preferredCoachId", "availabilityId", "parentName", "parentEmail", "parentPhone", "childName", "childAge", "requestedDate", "requestedStartTime", "durationMinutes", "locationId", "locationPreference", "sessionGoal", "notes", "extraChildren", "utmSource", "utmMedium", "utmCampaign", "referrerHost", "viaPortpass"]);
const utm=(value:unknown)=>tag(typeof value==="string"?value:null);

export async function POST(request:Request){
  // Futprep is off PortPass's public pages (lib/futprepOffSite.ts): new
  // requests come only through register.futprep.com.
  if(!publicFutprepWriteAllowed(request.headers.get("host"))) return NextResponse.json({error:FUTPREP_CLOSED_MESSAGE,url:FUTPREP_PORTPASS_URL},{status:410});
  if(limited(clientIp(request))) return NextResponse.json({error:"Too many requests. Try again in a few minutes."},{status:429});
  const read=await readJson(request,Body);
  if(!read.ok) return read.response;
  const body:Record<string,unknown>=read.value;
  const requestType=body.requestType==="birthday"?"birthday":"private_lesson";
  const parentName=String(body.parentName??"").trim().slice(0,120);
  const parentEmail=String(body.parentEmail??"").trim().slice(0,180);
  const parentPhone=String(body.parentPhone??"").trim().slice(0,40);
  const childName=String(body.childName??"").trim().slice(0,120);
  const childAge=Number(body.childAge);
  const availabilityId=Number.isInteger(Number(body.availabilityId))&&Number(body.availabilityId)>0?Number(body.availabilityId):null;
  const serviceSlug=typeof body.serviceSlug==="string"&&body.serviceSlug?body.serviceSlug.slice(0,40):null;
  const requestedDate=String(body.requestedDate??"");
  const requestedStartTime=String(body.requestedStartTime??"");
  const durationMinutes=Number(body.durationMinutes);
  // A picked slot supplies the date and time; otherwise they are required.
  const timeOk=availabilityId!==null||(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(requestedDate)&&/^[0-9]{2}:[0-9]{2}$/.test(requestedStartTime));
  // With a service, the length comes from its row (Brief 29, part B); the
  // browser's number is only read for the old no-service request.
  const durationOk=serviceSlug!==null||(Number.isInteger(durationMinutes)&&durationMinutes>=15&&durationMinutes<=480);
  if(!parentName||!isEmail(parentEmail)||!parentPhone||!childName||!Number.isInteger(childAge)||childAge<1||childAge>18||!timeOk||!durationOk){
    return NextResponse.json({error:"Please complete the required session details."},{status:400});
  }
  // "Add another child" (Bex, 11 Dec 2026): a first name and an age each,
  // kept as the first line of the notes for the coach. The service's own
  // child count and price are unchanged: the coach confirms the price.
  const extraChildren=cleanExtraChildren(body.extraChildren);
  if(extraChildren===null) return NextResponse.json({error:"Add a first name and an age (1 to 18) for each extra child, up to three."},{status:400});
  if(perEmail(parentEmail.toLowerCase())) return NextResponse.json({error:"That email address has sent a few requests already. Futprep will be in touch; try again later."},{status:429});
  if(availabilityId===null&&requestedDate<new Date().toISOString().slice(0,10)) return NextResponse.json({error:"Choose a future date."},{status:400});
  try{
    const result=await createPrivateSessionRequest({
      requestType,
      serviceSlug,
      availabilityId,
      preferredCoachId:Number(body.preferredCoachId)||null,
      parentName,parentEmail,parentPhone,childName,childAge,
      requestedDate:availabilityId?"1970-01-01":requestedDate,
      requestedStartTime:availabilityId?"00:00":requestedStartTime,
      durationMinutes,
      // Brief 13: a group session is priced per child (4 to 8).
      childrenCount:Number.isInteger(Number(body.childrenCount))&&Number(body.childrenCount)>0?Number(body.childrenCount):null,
      // Brief 31 (C4): one of Futprep's places, or the parent's own idea.
      locationId:Number.isInteger(Number(body.locationId))&&Number(body.locationId)>0?Number(body.locationId):null,
      locationPreference:String(body.locationPreference??"").slice(0,200),
      sessionGoal:String(body.sessionGoal??"").slice(0,1000),
      notes:[extraChildrenNote(extraChildren),String(body.notes??"").slice(0,1000)].filter(Boolean).join("\n\n"),
      // Where the request came from (brief 05, kept by Brief 29 part D): the
      // link's tags and the first-party cookie, as a registration records them.
      attribution:{utmSource:utm(body.utmSource),utmMedium:utm(body.utmMedium),utmCampaign:utm(body.utmCampaign),referrerHost:cleanHost(String(body.referrerHost??"")),viaPortpass:body.viaPortpass===true},
    });
    // The coach, the owner and the parent are emailed after the answer goes
    // out (Brief 29, part A); a failed email never undoes a saved request.
    afterResponse(()=>notifyNewPrivateSessionRequest(result.id));
    return NextResponse.json({ok:true,referenceCode:result.referenceCode});
  }catch(error){
    const message=error instanceof Error?error.message:"Could not send request.";
    if(message==="PRIVATE_SESSIONS_MIGRATION_REQUIRED") return NextResponse.json({error:"Private-session booking is being connected. Please try again shortly."},{status:503});
    if(message==="COACH_NOT_AVAILABLE") return NextResponse.json({error:"That coach is not currently bookable. Choose another coach or Any available coach."},{status:409});
    if(message.startsWith("COACH_DAY_OFF|")) return NextResponse.json({error:message.slice("COACH_DAY_OFF|".length)},{status:400});
    if(message.startsWith("COACH_AWAY|")) return NextResponse.json({error:message.slice("COACH_AWAY|".length)},{status:400});
    if(message==="LOCATION_NOT_AVAILABLE") return NextResponse.json({error:"That place isn't taking private sessions. Choose another, or suggest a place."},{status:409});
    if(message==="SERVICE_NOT_AVAILABLE") return NextResponse.json({error:"That service is not bookable online yet. Message Futprep on WhatsApp and we'll help."},{status:409});
    if(message==="SLOT_NOT_AVAILABLE") return NextResponse.json({error:"That time has just been taken. Choose another time or suggest one."},{status:409});
    if(message.startsWith("CHILDREN_OUT_OF_RANGE")){
      const [,min,max]=message.split("|");
      const range=min&&max?(min===max?`${min} ${min==="1"?"child":"children"}`:`${min} to ${max} children`):"a set number of children";
      return NextResponse.json({error:`That session is for ${range}. Choose the session that matches how many are coming.`},{status:400});
    }
    console.error("private session request error",error);
    return NextResponse.json({error:"Could not send the request."},{status:500});
  }
}
