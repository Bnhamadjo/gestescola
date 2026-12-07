import { createClient } from "npm:@supabase/supabase-js@2";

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
  const token = authHeader.replace("Bearer ", "");
  const { data: caller, error: callerError } = await supabase.auth.getUser(token);
  if (callerError || !caller.user) return jsonResponse({ error: "Não autorizado" }, 401);

  const { data: callerProfile, error: profileError } = await supabase
    .from("profiles").select("role, school_id").eq("id", caller.user.id).single();
  if (profileError || !callerProfile || callerProfile.role !== "super_admin") {
    return jsonResponse({ error: "Somente o superadmin pode criar acessos de administrador escolar" }, 403);
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "Corpo da solicitação inválido" }, 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return jsonResponse({ error: "Dados inválidos" }, 400);
  }
  const body = payload as Record<string, unknown>;
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const schoolId = typeof body.school_id === "string" ? body.school_id : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (
    !email.includes("@")
    || fullName.length < 2
    || fullName.length > 120
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolId)
    || password.length < 12
    || password.length > 72
  ) {
    return jsonResponse({ error: "Informe nome, e-mail, escola e senha válida (12 a 72 caracteres)" }, 400);
  }

  const { data: school, error: schoolError } = await supabase
    .from("schools")
    .select("id")
    .eq("id", schoolId)
    .eq("active", true)
    .eq("lifecycle_status", "active")
    .maybeSingle();
  if (schoolError) return jsonResponse({ error: schoolError.message }, 500);
  if (!school) return jsonResponse({ error: "Escola não encontrada ou inativa" }, 404);

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    app_metadata: { school_id: schoolId, role: "admin" },
  });
  if (error || !data.user) return jsonResponse({ error: error?.message ?? "Falha ao criar usuário" }, 400);

  const { error: profileInsertError } = await supabase.from("profiles").insert({
    id: data.user.id,
    school_id: schoolId,
    role: "admin",
    full_name: fullName,
    email,
    active: true,
  });
  if (profileInsertError) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id);
    if (cleanupError) console.error("Falha ao remover usuário após erro no perfil", cleanupError);
    return jsonResponse({ error: profileInsertError.message }, 400);
  }

  return jsonResponse({
    id: data.user.id,
    message: "Acesso de administrador criado sem envio de e-mail. Entregue a senha por um canal seguro.",
  });
});
