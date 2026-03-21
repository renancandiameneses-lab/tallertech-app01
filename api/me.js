// api/me.js
// GET /api/me  — verifica el token y devuelve los datos del usuario
// Header: Authorization: Bearer <token>

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return res.status(401).json({ ok: false, error: 'Token requerido' });
  }

  const token = auth.replace('Bearer ', '');

  try {
    const payload = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));

    // Verificar expiración
    if (payload.exp < Date.now()) {
      return res.status(401).json({ ok: false, error: 'Sesión expirada. Inicia sesión nuevamente.' });
    }

    return res.status(200).json({
      ok: true,
      usuario: {
        id: payload.id,
        nombre: payload.nombre,
        email: payload.email,
        rol: payload.rol,
        taller_id: payload.taller_id
      }
    });

  } catch (e) {
    return res.status(401).json({ ok: false, error: 'Token inválido' });
  }
}
