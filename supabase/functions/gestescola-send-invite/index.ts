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

  const { data: school, error: schoolError } = await supabase
    .from("schools")
    .select("id")
    .eq("id", body.school_id)
    .eq("active", true)
    .eq("lifecycle_status", "active")
    .maybeSingle();
  if (schoolError) return jsonResponse({ error: schoolError.message }, 500);
  if (!school) return jsonResponse({ error: "Instituição inativa ou indisponível" }, 403);

  let linkedStudentId: string | null = null;
  if (body.role === "student" && body.student_id !== undefined) {
    if (typeof body.student_id !== "string") return jsonResponse({ error: "Aluno inválido" }, 400);
    const { data: student, error: studentLookupError } = await supabase
      .from("students")
      .select("id, school_id, profile_id, active")
      .eq("id", body.student_id)
      .maybeSingle();
    if (studentLookupError) return jsonResponse({ error: studentLookupError.message }, 500);
    if (!student || student.school_id !== body.school_id || student.profile_id || !student.active) {
      return jsonResponse({ error: "Ficha de aluno inválida ou já vinculada a uma conta" }, 400);
    }
    linkedStudentId = student.id;
  } else if (body.role !== "student" && body.student_id !== undefined) {
    return jsonResponse({ error: "Apenas uma conta de aluno pode ser vinculada a uma ficha de aluno" }, 400);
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

  if (body.role === "student") {
    const studentWrite = linkedStudentId
      ? await supabase.from("students")
        .update({ profile_id: data.user.id, email: body.email })
        .eq("id", linkedStudentId)
        .is("profile_id", null)
        .select("id")
        .maybeSingle()
      : await supabase.from("students").insert({
        id: data.user.id,
        profile_id: data.user.id,
        school_id: body.school_id,
        full_name: body.full_name,
        email: body.email,
        active: true,
      });
    const studentError = studentWrite.error;
    if (studentError) {
      const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id);
      if (cleanupError) console.error("Falha ao remover usuário após erro no cadastro do aluno", cleanupError);
      return jsonResponse({ error: studentError.message }, 400);
    }
    if (linkedStudentId && !studentWrite.data) {
      const { error: cleanupError } = await supabase.auth.admin.deleteUser(data.user.id);
      if (cleanupError) console.error("Falha ao remover usuário após conflito no vínculo", cleanupError);
      return jsonResponse({ error: "A ficha do aluno já foi vinculada a outra conta" }, 409);
    }
  }

  return jsonResponse({
    id: data.user.id,
    message: linkedStudentId ? "Convite enviado e ficha do aluno vinculada" : "Convite enviado pelo gestEscola",
  });
});
