import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSupabaseAdmin } from "@/db/supabase";
import { requireAdmin } from "@/lib/auth/admin";
import { hasPlatformRole } from "@/lib/auth/guards";
import { AdminShell } from "../_components/AdminShell";

const path = "/admin/futprep-operations";
const areas = ["Replacement coach","School contact","Parent complaint","Cancellation review","Kit and equipment","Reconciliation","Pay review","Saturday succession","Other"] as const;
const sites = ["All","NLS","St Andrew’s","Meridian","Saturday 9","Saturday 10"] as const;
const week = [
 ["Mon / Wed / Fri","NLS · school contract","3–3:45 and 4–5 pm","Ronaldo, Andre, Jess · confirm rotation"],
 ["Tue / Thu","St Andrew’s","3:30–4:45 pm","Andre leads Rickey and Reshan"],
 ["Tue / Thu","Meridian","3:30–4:45 pm","Collins"],
 ["Sat","Both groups","9–9:30 and 10–10:45 am","Bex through Term 2 · successor needed"]
];
async function access(){
 const session = await requireAdmin(path);
 if (!hasPlatformRole(session,"platform_owner")) notFound();
 return session;
}
async function add(data:FormData){
 "use server";
 const session=await access();
 const input=z.object({area:z.enum(areas),programme:z.enum(sites),owner_name:z.string().trim().min(1).max(55),due:z.iso.date(),note:z.string().trim().min(1).max(400)}).parse(Object.fromEntries(data));
 const {error}=await getSupabaseAdmin().from("futprep_desk").insert({...input,actor:session.userId});
 if(error) throw new Error("Could not save action");
 revalidatePath(path);
}
async function close(data:FormData){
 "use server";
 const session=await access();
 const id=z.coerce.number().int().positive().parse(data.get("id"));
 const resolution=z.string().trim().min(1).max(250).parse(data.get("resolution"));
 const {error}=await getSupabaseAdmin().from("futprep_desk").update({resolution,closed_by:session.userId,closed_at:new Date().toISOString()}).eq("id",id).is("closed_at",null).select("id").single();
 if(error) throw new Error("Refresh and check whether the action already closed");
 revalidatePath(path);
}
export const dynamic="force-dynamic";
export default async function Desk(){
 const session=await access();
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Nassau"}).format(new Date());
 const db=getSupabaseAdmin();
 const [open,done]=await Promise.all([
 db.from("futprep_desk").select("*",{count:"exact"}).is("closed_at",null).order("due").limit(100),
 db.from("futprep_desk").select("area,programme,closed_at",{count:"exact"}).gte("closed_at",new Date(Date.now()-604800000).toISOString()).order("closed_at",{ascending:false}).limit(100)
 ]);
 const ready=!open.error&&!done.error;
 return <AdminShell session={session} current="/admin/tools" title="Futprep operations" lede="PortPass owners · Nassau time · internal working copy">
 <h2>Weekly coverage</h2>
 <dl className="admin-facts">{week.map(([days,site,time,staff])=><div key={site}><dt>{days} · {site}</dt><dd>{time}<br/>{staff}</dd></div>)}</dl>
 <p>Check Oliver first, then other approved cover. Bex is emergency cover by agreement. Confirm each field separately on Tuesday and Thursday. Recruit and shadow a Saturday successor before Term 2 ends.</p>
 <p>Coach makes the field call. Log PortPass confirmation and family notice. Stop unsafe play immediately. For rain, record a term-end make-up.</p>
 <p><Link href="/futprep/staff/contracts">Contracts</Link> · <Link href="/futprep/staff/pay">Coach pay</Link> · <Link href="/futprep/staff/payments">Payments</Link> · <Link href="/futprep/staff/ops">Operating map</Link></p>
 <h2>Monday review · {today}</h2>
 {!ready?<p role="alert">Action log unavailable. Check database setup before reporting.</p>:<>
 <p>{open.count} open · {done.count} closed in the past seven days. Showing up to 100 each. Review every Monday until a fortnightly cadence is agreed.</p>
 <p>Review attendance, contract hours, receipts, discrepancies and equipment. PortPass calculates coach pay. Alex distributes it. Send only an approved summary and decisions needed.</p>
 <details><summary>Completed work by programme</summary>{done.data?.map((x,i)=><p key={i}>{x.programme} · {x.area}</p>)}</details>
 <h2>Record an action</h2>
 <p>Use internal references only. Keep child details, complaint narratives, rates and bank data out of this log. Recording an action does not send messages or change the roster.</p>
 <form action={add} style={{display:"grid",gap:12,maxWidth:600}}>
 <label>Area <select name="area">{areas.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Programme <select name="programme">{sites.map(x=><option key={x}>{x}</option>)}</select></label>
 <label>Responsible person <input required name="owner_name" maxLength={55}/></label>
 <label>Due <input type="date" required name="due" defaultValue={today}/></label>
 <textarea aria-label="Next step" placeholder="Next step and reference" name="note" maxLength={400} required/>
 <button className="secondary-button">Add action</button></form>
 <h2>Open actions by due date</h2>
 {open.data?.map(x=><article key={x.id} style={{borderTop:"1px solid #999",paddingBlock:16,overflowWrap:"anywhere"}}>
 <strong>{x.due<today?"Overdue · ":""}{x.due} · {x.programme} · {x.area}</strong>
 <p>{x.owner_name} — {x.note}</p>
 <form action={close}><input type="hidden" name="id" value={x.id}/><input required name="resolution" maxLength={250} aria-label="Outcome" placeholder="Outcome or evidence reference"/> <button>Close action</button></form>
 </article>)}</>}
 </AdminShell>;
}
