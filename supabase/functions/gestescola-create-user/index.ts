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
    .from("profiles").select("role, school_id, active").eq("id", caller.user.id).single();
  const callerMetadata = caller.user.app_metadata ?? {};
  const callerMetadataSchoolId = typeof callerMetadata.school_id === "string"
    ? callerMetadata.school_id
    : null;
  if (
    profileError
    || !callerProfile
    || !callerProfile.active
    || callerMetadata.role !== callerProfile.role
    || callerMetadataSchoolId !== callerProfile.school_id
  ) {
    return jsonResponse({ error: "Conta sem perfil ativo ou permissões atualizadas" }, 403);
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
  const studentId = typeof body.student_id === "string" ? body.student_id : null;
  const role = typeof body.role === "string"
    ? body.role
    : callerProfile.role === "super_admin"
      ? "admin"
      : "";
  const allowedSchoolRoles = new Set(["secretary", "finance", "teacher", "student", "parent"]);
  const isSchoolAdmin = callerProfile.role === "admin";
  const isSecretary = callerProfile.role === "secretary";
  const roleAllowed = callerProfile.role === "super_admin"
    ? role === "admin"
    : isSchoolAdmin
      ? allowedSchoolRoles.has(role)
      : isSecretary
        ? role === "student" || role === "parent"
        : false;

  if (
    email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || fullName.length < 2
    || fullName.length > 120
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(schoolId)
    || password.length < 12
    || password.length > 72
    || !roleAllowed
    || (body.student_id !== undefined && typeof body.student_id !== "string" && body.student_id !== null)
    || (body.student_id !== undefined && role !== "student")
    || (studentId !== null && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(studentId))
  ) {
    return jsonResponse({ error: "Dados inválidos ou perfil não permitido para esta conta" }, 400);
  }

  if (
    (callerProfile.role === "super_admin" && callerProfile.school_id !== null)
    || (callerProfile.role !== "super_admin" && callerProfile.school_id !== schoolId)
  ) {
    return jsonResponse({ error: "Não pode criar usuários para esta escola" }, 403);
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

  let linkedStudentId: string | null = null;
  if (role === "student" && studentId) {
    const { data: student, error: studentLookupError } = await supabase
      .from("students")
      .select("id, school_id, profile_id, active")
      .eq("id", studentId)
      .maybeSingle();
    if (studentLookupError) return jsonResponse({ error: studentLookupError.message }, 500);
    if (!student || student.school_id !== schoolId || student.profile_id || !student.active) {
      return jsonResponse({ error: "Ficha de aluno inválida ou já vinculada a uma conta" }, 400);
    }
    linkedStudentId = student.id;
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
    app_metadata: { school_id: schoolId, role },
  });
  if (error || !data.user) return jsonResponse({ error: error?.message ?? "Falha ao criar usuário" }, 400);

  const { error: profileInsertError } = await supabase.from("profiles").insert({
    id: data.user.id,
    school_id: schoolId,
    role,
    full_name: fullName,
    email,
    active: true,
  });
  if (profileInsertError) {
    const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id);
    if (cleanupError) console.error("Falha ao remover usuário após erro no perfil", cleanupError);
    return jsonResponse({ error: profileInsertError.message }, 400);
  }

  if (role === "student") {
    const studentWrite = linkedStudentId
      ? await supabase.from("students")
        .update({ profile_id: data.user.id, email })
        .eq("id", linkedStudentId)
        .eq("school_id", schoolId)
        .is("profile_id", null)
        .select("id")
        .maybeSingle()
      : await supabase.from("students").insert({
        school_id: schoolId,
        profile_id: data.user.id,
        full_name: fullName,
        email,
        active: true,
      });

    if (studentWrite.error || (linkedStudentId && !studentWrite.data)) {
      const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id);
      if (cleanupError) console.error("Falha ao remover usuário após erro no registo do aluno", cleanupError);
      return jsonResponse({
        error: studentWrite.error?.message
          ?? "A ficha do aluno já foi vinculada a outra conta",
      }, linkedStudentId && !studentWrite.error ? 409 : 400);
    }
  }

  return jsonResponse({
    id: data.user.id,
    message: linkedStudentId
      ? "Conta criada e vinculada à ficha do aluno. Partilhe a senha inicial por um canal seguro."
      : role === "admin"
        ? "Acesso de administrador criado sem envio de e-mail. Entregue a senha por um canal seguro."
        : "Conta criada sem envio de convite. Partilhe a senha inicial por um canal seguro.",
  });
});
