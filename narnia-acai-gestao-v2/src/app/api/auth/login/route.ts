import { NextRequest, NextResponse } from "next/server";import { adminDb } from "@/lib/supabase";import { createSession, normalizeName } from "@/lib/session";
export async function POST(req:NextRequest){const form=await req.formData();const name=String(form.get("name")??"");const normalized=normalizeName(name);if(normalized.length<2)return NextResponse.redirect(new URL("/login",req.url),303);
 const {data}=await adminDb().from("app_users").select("id,is_active").eq("normalized_name",normalized).maybeSingle();
 if(!data?.is_active)return NextResponse.redirect(new URL("/login?erro=acesso",req.url),303);
 await createSession(data.id);await adminDb().from("app_users").update({last_login_at:new Date().toISOString()}).eq("id",data.id);
 return NextResponse.redirect(new URL("/",req.url),303);}
