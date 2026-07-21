import { fail, ok, routeError } from "@/lib/http";
import { requireUser } from "@/lib/session";
import { loadReportData, parsePeriod, summarizeReport } from "@/lib/reports";
export async function GET(request:Request){try{await requireUser("reports:view");const url=new URL(request.url);const {start,end}=parsePeriod(url);const data=await loadReportData(start,end,{locationId:url.searchParams.get("location_id")||undefined,paymentMethod:url.searchParams.get("payment_method")||undefined});return ok(summarizeReport(data,start,end))}catch(error){if(error instanceof Error&&/período|max/i.test(error.message))return fail(error.message,422);return routeError(error)}}
