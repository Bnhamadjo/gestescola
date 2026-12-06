import { createClient } from "npm:@supabase/supabase-js@2";

const allowedRoles = new Set(["admin", "secretary", "finance", "teacher", "student", "parent"]);
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, string>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return jsonResponse({ error: "Não autorizado" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Configuração gestEscola incompleta" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data: caller, error: callerError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
  if (callerError || !caller.user) return jsonResponse({ error: "Não autorizado" }, 401);

  const { data: callerProfile, error: profileError } = await supabase
    .from("profiles").select("role, school_id").eq("id", caller.user.id).single();
  if (profileError || !callerProfile || !["admin", "super_admin", "secretary"].includes(callerProfile.role)) {
    return jsonResponse({ error: "Permissão negada" }, 403);
  }

  const body = await req.json();
  if (!body.email || !body.full_name || !allowedRoles.has(body.role) || !body.school_id) {
    return jsonResponse({ error: "Dados inválidos" }, 400);
  }
  if (callerProfile.role === "secretary" && !["student", "parent"].includes(body.role)) {
    return jsonResponse({ error: "A secretaria só pode convidar alunos e responsáveis" }, 403);
  }
  if (["admin", "secretary"].includes(callerProfile.role) && callerProfile.school_id !== body.school_id) {
    return jsonResponse({ error: "Escola inválida" }, 403);
  }

  const redirectTo = Deno.env.get("GESTESCOLA_SITE_URL");
  const { data, error } = await supabase.auth.admin.inviteUserByEmail(body.email, {
    redirectTo,
    data: { full_name: body.full_name },
  });
  if (error || !data.user) return jsonResponse({ error: error?.message ?? "Falha ao enviar convite" }, 400);

  const { error: metadataError } = await supabase.auth.admin.updateUserById(data.user.id, {
    app_metadata: { school_id: body.school_id, role: body.role },
  });
  if (metadataError) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id);
    if (cleanupError) console.error("Falha ao remover usuário após erro nas permissões", cleanupError);
    return jsonResponse({ error: "Não foi possível configurar as permissões da conta convidada" }, 500);
  }

  const { error: profileErrorOnInsert } = await supabase.from("profiles").insert({
    id: data.user.id,
    school_id: body.school_id,
    role: body.role,
    full_name: body.full_name,
    email: body.email,
    active: true,
  });
  if (profileErrorOnInsert) {
    await supabase.auth.admin.deleteUser(data.user.id);
    return jsonResponse({ error: profileErrorOnInsert.message }, 400);
  }

  return jsonResponse({ id: data.user.id, message: "Convite enviado pelo gestEscola" });
});
