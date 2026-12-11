async function signToken(payload, secret) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    );
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
    const hex = Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
    return `${payload}.${hex}`;
}

async function verifyToken(token, secret) {
    if (!token || !token.includes('.')) return null;
    const [payload, hex] = token.split('.');
    const expected = await signToken(payload, secret);
    if (token !== expected) return null;
    try {
        const data = JSON.parse(atob(payload));
        if (data.exp && Date.now() > data.exp) return null;
        return data;
    } catch {
        return null;
    }
}

function getCookie(request, name) {
    const cookieHeader = request.headers.get('Cookie') || '';
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
    return match ? decodeURIComponent(match[1]) : null;
}

export async function onRequestGet(context) {
    const secret = context.env.SESSION_SECRET || 'justiz-berlin-dev-secret-2026';
    const token = getCookie(context.request, 'justiz_session');
    const data = await verifyToken(token, secret);
    if (!data) {
        return Response.json({ authenticated: false }, { status: 401 });
    }
    return Response.json({
        authenticated: true,
        user: data.user,
        permissions: data.permissions || ['login', 'akten', 'akten_edit', 'akten_delete', 'gesetze', 'logs', 'roles']
    });
}

async function hashPassword(username, password, secret) {
    const enc = new TextEncoder();
    const data = enc.encode(`${username.toLowerCase()}:${password}:${secret}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function onRequestPost(context) {
    const body = await context.request.json();
    const expectedUser = context.env.ADMIN_USER || 'justiz-berlin';
    const expectedPass = context.env.ADMIN_PASS || 'SenJust2026!';
    const secret = context.env.SESSION_SECRET || 'justiz-berlin-dev-secret-2026';

    const inputUser = String(body.user || '').trim();
    const inputPass = String(body.pass || '');

    let authUser = null;
    let authPerms = null;

    // Master-Admin bleibt immer mit vollen Rechten aktiv
    if (inputUser === expectedUser && inputPass === expectedPass) {
        authUser = inputUser;
        authPerms = ['login', 'akten', 'akten_edit', 'akten_delete', 'gesetze', 'logs', 'roles'];
    } else if (context.env.DB && inputUser && inputPass) {
        try {
            const row = await context.env.DB.prepare(
                'SELECT username, display_name, pass_hash, perms FROM local_accounts WHERE username = ?'
            ).bind(inputUser.toLowerCase()).first();
            if (row) {
                const candidateHash = await hashPassword(row.username, inputPass, secret);
                if (candidateHash === row.pass_hash) {
                    authUser = row.display_name || row.username;
                    authPerms = JSON.parse(row.perms || '["login","akten"]');
                }
            }
        } catch {}
    }

    if (!authUser) {
        return Response.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const payload = btoa(JSON.stringify({
        user: authUser,
        permissions: authPerms,
        exp: Date.now() + 1000 * 60 * 60 * 12 // 12 Stunden gültig
    }));
    const token = await signToken(payload, secret);

    return new Response(JSON.stringify({ authenticated: true, user: authUser, permissions: authPerms }), {
        status: 200,
        headers: {
            'Content-Type': 'application/json',
            'Set-Cookie': `justiz_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200`
        }
    });
}

export async function onRequestDelete() {
    return new Response(JSON.stringify({ authenticated: false }), {
        status: 200,
        headers: {
            'Content-Type': 'application/json',
            'Set-Cookie': 'justiz_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0'
        }
    });
}
