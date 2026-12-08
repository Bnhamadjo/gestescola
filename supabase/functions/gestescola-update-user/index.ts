import { createClient } from "npm:@supabase/supabase-js@2";

const editableRoles = new Set(["admin", "secretary", "finance", "teacher", "student", "parent"]);
const schoolEditableRoles = new Set(["secretary", "finance", "teacher", "student", "parent"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: corsHeaders });
  }

  const authHeader = req.headers.get("Authorization");
  const token = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return jsonResponse({ error: "Não autorizado" }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Configuração gestEscola incompleta" }, 500);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: caller, error: callerError } = await supabase.auth.getUser(token);
  if (callerError || !caller.user) return jsonResponse({ error: "Não autorizado" }, 401);

  const { data: callerProfile, error: callerProfileError } = await supabase
    .from("profiles")
    .select("id, role, school_id, active")
    .eq("id", caller.user.id)
    .maybeSingle();
  const callerMetadata = caller.user.app_metadata ?? {};
  const callerMetadataSchoolId = typeof callerMetadata.school_id === "string"
    ? callerMetadata.school_id
    : null;
  if (
    callerProfileError
    || !callerProfile
    || !callerProfile.active
    || !["admin", "super_admin"].includes(callerProfile.role)
    || callerMetadata.role !== callerProfile.role
    || callerMetadataSchoolId !== callerProfile.school_id
    || (callerProfile.role === "super_admin" && callerProfile.school_id !== null)
    || (callerProfile.role === "admin" && !callerProfile.school_id)
  ) {
    return jsonResponse({ error: "Conta sem perfil ativo ou permissões atualizadas" }, 403);
  }

  if (callerProfile.role === "admin") {
    const { data: school, error: schoolError } = await supabase
      .from("schools")
      .select("id")
      .eq("id", callerProfile.school_id)
      .eq("active", true)
      .eq("lifecycle_status", "active")
      .maybeSingle();
    if (schoolError) return jsonResponse({ error: "Não foi possível validar a escola" }, 500);
    if (!school) return jsonResponse({ error: "A escola não está ativa" }, 403);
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
  const userId = typeof body.user_id === "string" ? body.user_id : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const fullName = typeof body.full_name === "string" ? body.full_name.trim() : "";
  const role = typeof body.role === "string" ? body.role : "";
  const password = body.password;
  const active = body.active;

  if (
    !uuidPattern.test(userId)
    || userId === caller.user.id
    || email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || fullName.length < 2
    || fullName.length > 120
    || !editableRoles.has(role)
    || typeof active !== "boolean"
    || (password !== undefined
      && (typeof password !== "string" || password.length < 12 || password.length > 72))
  ) {
    return jsonResponse({ error: "Dados inválidos" }, 400);
  }

  const { data: target, error: targetError } = await supabase
    .from("profiles")
    .select("id, school_id, role, full_name, email, active")
    .eq("id", userId)
    .maybeSingle();
  if (targetError) return jsonResponse({ error: "Não foi possível consultar o perfil" }, 500);
  if (!target || !target.school_id || target.role === "super_admin") {
    return jsonResponse({ error: "Perfil não encontrado ou não pode ser editado" }, 404);
  }

  if (callerProfile.role === "admin") {
    if (
      callerProfile.school_id !== target.school_id
      || target.role === "admin"
      || !schoolEditableRoles.has(role)
    ) {
      return jsonResponse({ error: "Não tem permissão para editar este perfil" }, 403);
    }
  }

  const { data: targetAuth, error: targetAuthError } = await supabase.auth.admin.getUserById(userId);
  if (targetAuthError || !targetAuth.user) {
    return jsonResponse({ error: "Não foi possível consultar a conta de autenticação" }, 500);
  }

  let linkedStudent: { id: string; full_name: string; email: string | null } | null = null;
  if (target.role === "student" && role === "student") {
    const { data, error: studentLookupError } = await supabase
      .from("students")
      .select("id, full_name, email")
      .eq("profile_id", userId)
      .maybeSingle();
    if (studentLookupError) {
      return jsonResponse({ error: "Não foi possível consultar a ficha do aluno" }, 500);
    }
    linkedStudent = data;
  }

  const { error: profileUpdateError } = await supabase
    .from("profiles")
    .update({ email, full_name: fullName, role, active })
    .eq("id", userId)
    .eq("school_id", target.school_id);
  if (profileUpdateError) {
    return jsonResponse({ error: "Não foi possível atualizar o perfil" }, 500);
  }

  if (linkedStudent) {
    const { error: studentUpdateError } = await supabase
      .from("students")
      .update({ email, full_name: fullName })
      .eq("id", linkedStudent.id);
    if (studentUpdateError) {
      const { error: rollbackError } = await supabase
        .from("profiles")
        .update({
          email: target.email,
          full_name: target.full_name,
          role: target.role,
          active: target.active,
        })
        .eq("id", userId)
        .eq("school_id", target.school_id);
      if (rollbackError) console.error("Falha ao reverter o perfil após erro na ficha do aluno", rollbackError);
      return jsonResponse({
        error: rollbackError
          ? "Não foi possível sincronizar o perfil e não foi possível revertê-lo; contacte o suporte"
          : "Não foi possível atualizar a ficha do aluno; o perfil foi revertido",
      }, 500);
    }
  }

  const authAttributes: {
    email: string;
    email_confirm: boolean;
    user_metadata: Record<string, unknown>;
    app_metadata: Record<string, unknown>;
    password?: string;
    ban_duration?: string;
  } = {
    email,
    email_confirm: true,
    user_metadata: { ...(targetAuth.user.user_metadata ?? {}), full_name: fullName },
    app_metadata: {
      ...(targetAuth.user.app_metadata ?? {}),
      role,
      school_id: target.school_id,
    },
  };
  if (typeof password === "string") authAttributes.password = password;
  if (active !== target.active) authAttributes.ban_duration = active ? "none" : "876000h";

  const { error: authUpdateError } = await supabase.auth.admin.updateUserById(userId, authAttributes);
  if (authUpdateError) {
    const { error: rollbackError } = await supabase
      .from("profiles")
      .update({
        email: target.email,
        full_name: target.full_name,
        role: target.role,
        active: target.active,
      })
      .eq("id", userId)
      .eq("school_id", target.school_id);
    if (rollbackError) {
      console.error("Falha ao reverter o perfil após erro na conta Auth", rollbackError);
      return jsonResponse({
        error: "A conta Auth não foi atualizada e o perfil precisa de verificação pelo suporte",
      }, 500);
    }
    if (linkedStudent) {
      const { error: studentRollbackError } = await supabase
        .from("students")
        .update({ email: linkedStudent.email, full_name: linkedStudent.full_name })
        .eq("id", linkedStudent.id);
      if (studentRollbackError) {
        console.error("Falha ao reverter a ficha do aluno após erro na conta Auth", studentRollbackError);
        return jsonResponse({
          error: "A conta Auth não foi atualizada; a ficha do aluno precisa de verificação pelo suporte",
        }, 500);
      }
    }
    return jsonResponse({ error: authUpdateError.message }, 400);
  }

  const { error: auditError } = await supabase.from("audit_log").insert({
    school_id: target.school_id,
    actor_id: caller.user.id,
    table_name: "profiles",
    record_id: userId,
    action: "UPDATE",
    payload: {
      changed_fields: [
        ...(target.full_name !== fullName ? ["full_name"] : []),
        ...(target.email !== email ? ["email"] : []),
        ...(target.role !== role ? ["role"] : []),
        ...(target.active !== active ? ["active"] : []),
        ...(typeof password === "string" ? ["password"] : []),
      ],
    },
  });
  if (auditError) {
    console.error("Perfil atualizado, mas o registo de auditoria falhou", auditError);
    return jsonResponse({
      error: "Perfil atualizado, mas não foi possível registar a alteração no histórico. Não repita; contacte o suporte.",
    }, 500);
  }

  return jsonResponse({
    id: userId,
    message: typeof password === "string"
      ? "Dados atualizados e nova senha definida. Partilhe a senha por um canal seguro."
      : "Dados do usuário atualizados.",
  });
});
