// api/login.js
// POST /api/login  { email, password }
// Devuelve { ok, token, usuario } o { ok: false, error }

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

export default async function handler(req, res) {
  // Solo POST
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ ok: false, error: 'Email y contraseña requeridos' });
  }

  // Buscar usuario en Supabase
  const { data: usuario, error } = await supabase
    .from('usuarios')
    .select('id, nombre, email, password, rol, activo, taller_id')
    .eq('email', email.toLowerCase().trim())
    .single();

  if (error || !usuario) {
    return res.status(401).json({ ok: false, error: 'Credenciales incorrectas' });
  }

  // Verificar que esté activo
  if (!usuario.activo) {
    return res.status(403).json({ ok: false, error: 'Usuario desactivado. Contacta al administrador.' });
  }

  // Verificar contraseña (comparación simple por ahora)
  if (usuario.password !== password) {
    return res.status(401).json({ ok: false, error: 'Credenciales incorrectas' });
  }

  // Si el usuario es dueno o tecnico, verificar que su taller esté activo
  if (usuario.rol !== 'super_admin' && usuario.taller_id) {
    const { data: taller } = await supabase
      .from('talleres')
      .select('activo, nombre')
      .eq('id', usuario.taller_id)
      .single();

    if (!taller || !taller.activo) {
      return res.status(403).json({ ok: false, error: 'Tu taller está desactivado. Contacta a TallerTech.' });
    }
  }

  // Crear token simple (base64 del payload)
  // En producción usar JWT real — por ahora es suficiente para la beta
  const payload = {
    id: usuario.id,
    nombre: usuario.nombre,
    email: usuario.email,
    rol: usuario.rol,
    taller_id: usuario.taller_id,
    exp: Date.now() + (7 * 24 * 60 * 60 * 1000) // 7 días
  };

  const token = Buffer.from(JSON.stringify(payload)).toString('base64');

  return res.status(200).json({
    ok: true,
    token,
    usuario: {
      id: usuario.id,
      nombre: usuario.nombre,
      email: usuario.email,
      rol: usuario.rol,
      taller_id: usuario.taller_id
    }
  });
}
