# Variables de entorno — Mobile

## Nueva variable

### `MOBILE_JWT_SALT`

String aleatorio de 64 caracteres (hex). Se concatena con `NEXTAUTH_SECRET`
para derivar el secret de firma de los JWT emitidos por `/api/mobile/auth/*`.

Garantiza que:
- Un token emitido por NextAuth (web) **nunca** se acepta como sesión móvil.
- Un token emitido por `/api/mobile/auth/login` **nunca** se acepta como
  sesión web.

La derivación es `HMAC-SHA256(NEXTAUTH_SECRET + ":" + MOBILE_JWT_SALT)` —
ver `code/lib/auth/mobile-jwt.ts`.

## Generación

```bash
openssl rand -hex 32
```

## Ubicación

- `code/.env.local` — desarrollo local (incluir, NO commitear)
- `code/.env.production` — producción (incluir, NO commitear)
- `code/.env.example` — placeholder documentando el var (SÍ commiteado)

## Rotación

Rotar `MOBILE_JWT_SALT` invalida todos los access y refresh tokens móviles en
circulación — todas las apps instaladas deberán re-loguearse en la siguiente
petición.

Planear la rotación coordinada con una release de app que:
1. Maneje 401 en cualquier request montado como prompt de re-login.
2. Descarte el `refreshToken` almacenado localmente al recibir 401.

No es necesario rotar `NEXTAUTH_SECRET` al rotar `MOBILE_JWT_SALT` — las
sesiones web permanecen válidas (la salt sólo cambia el secret derivado
del canal móvil).
