// api/talleres.js
// GET  /api/talleres         — lista todos los talleres (solo super_admin)
// POST /api/talleres         — crea un nuevo taller con su dueño
// PUT  /api/talleres         — activa o desactiva un taller

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

function getUser(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  try {
    const payload = JSON.parse(Buffer.from(auth.replace('Bearer ', ''), 'base64').toString());
    if (payload.exp < Date.now()) return null;
    return payload;
  } catch { return null; }
}

export default async function handler(req, res) {
  const user = getUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'No autorizado' });
  if (user.rol !== 'super_admin') return res.status(403).json({ ok: false, error: 'Solo super admin puede acceder' });

  // ── GET: listar talleres ──────────────────────────────────
  if (req.method === 'GET') {
    const { data: talleres, error } = await supabase
      .from('talleres')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ ok: false, error: error.message });

    // Para cada taller, contar usuarios
    const talloresConStats = await Promise.all(talleres.map(async (t) => {
      const { count: usuarios } = await supabase
        .from('usuarios')
        .select('*', { count: 'exact', head: true })
        .eq('taller_id', t.id);

      const { count: ordenes } = await supabase
        .from('ordenes')
        .select('*', { count: 'exact', head: true })
        .eq('taller_id', t.id);

      return { ...t, usuarios: usuarios || 0, ordenes: ordenes || 0 };
    }));

    return res.status(200).json({ ok: true, talleres: talloresConStats });
  }

  // ── POST: crear taller + dueño ────────────────────────────
  if (req.method === 'POST') {
    const { nombre, email, telefono, direccion, plan, dueno_nombre, dueno_email, dueno_password } = req.body;

    if (!nombre || !dueno_email || !dueno_password) {
      return res.status(400).json({ ok: false, error: 'Nombre del taller, email y contraseña del dueño son requeridos' });
    }

    // Crear taller
    const { data: taller, error: errorTaller } = await supabase
      .from('talleres')
      .insert({ nombre, email, telefono, direccion, plan: plan || 'basico', activo: true })
      .select()
      .single();

    if (errorTaller) return res.status(500).json({ ok: false, error: errorTaller.message });

    // Crear usuario dueño
    const { error: errorUsuario } = await supabase
      .from('usuarios')
      .insert({
        taller_id: taller.id,
        nombre: dueno_nombre || nombre,
        email: dueno_email.toLowerCase().trim(),
        password: dueno_password,
        rol: 'dueno',
        activo: true
      });

    if (errorUsuario) {
      // Rollback: eliminar taller si falla el usuario
      await supabase.from('talleres').delete().eq('id', taller.id);
      return res.status(500).json({ ok: false, error: errorUsuario.message });
    }

    // Crear configuración vacía para el taller
    await supabase.from('configuracion').insert({ taller_id: taller.id });

    return res.status(200).json({ ok: true, taller });
  }

  // ── PUT: activar/desactivar taller ────────────────────────
  if (req.method === 'PUT') {
    const { taller_id, activo } = req.body;

    if (!taller_id) return res.status(400).json({ ok: false, error: 'taller_id requerido' });

    const { error } = await supabase
      .from('talleres')
      .update({ activo })
      .eq('id', taller_id);

    if (error) return res.status(500).json({ ok: false, error: error.message });

    return res.status(200).json({ ok: true });
  }

  // ── PATCH: editar datos del taller ───────────────────────
  if (req.method === 'PATCH') {
    const { taller_id, nombre, email, telefono, direccion, plan } = req.body;
    if (!taller_id) return res.status(400).json({ ok: false, error: 'taller_id requerido' });

    const updates = {};
    if (nombre) updates.nombre = nombre;
    if (email !== undefined) updates.email = email;
    if (telefono !== undefined) updates.telefono = telefono;
    if (direccion !== undefined) updates.direccion = direccion;
    if (plan) updates.plan = plan;

    const { error } = await supabase
      .from('talleres')
      .update(updates)
      .eq('id', taller_id);

    if (error) return res.status(500).json({ ok: false, error: error.message });
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ ok: false, error: 'Método no permitido' });
}
