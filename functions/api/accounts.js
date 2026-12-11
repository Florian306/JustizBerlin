import { verifySession } from './_session.js';

async function hashPassword(username, password, secret) {
    const enc = new TextEncoder();
    const data = enc.encode(`${username.toLowerCase()}:${password}:${secret}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function ensureAccountsTable(db) {
    await db.prepare(`
        CREATE TABLE IF NOT EXISTS local_accounts (
            username TEXT PRIMARY KEY,
            display_name TEXT NOT NULL,
            pass_hash TEXT NOT NULL,
            perms TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    `).run();
}

export async function onRequestGet(context) {
    const session = await verifySession(context);
    if (!session || !(session.permissions || ['roles']).includes('roles')) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await ensureAccountsTable(context.env.DB);
    const { results } = await context.env.DB.prepare(
        'SELECT username, display_name, perms, created_at FROM local_accounts ORDER BY created_at DESC'
    ).all();

    return Response.json(results.map(r => ({
        username: r.username,
        displayName: r.display_name,
        perms: JSON.parse(r.perms || '[]'),
        createdAt: r.created_at
    })));
}

export async function onRequestPost(context) {
    const session = await verifySession(context);
    if (!session || !(session.permissions || ['roles']).includes('roles')) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await ensureAccountsTable(context.env.DB);
    const body = await context.request.json();
    const username = String(body.username || '').trim().toLowerCase();
    const displayName = String(body.displayName || '').trim() || username;
    const password = String(body.password || '').trim();
    const perms = Array.isArray(body.perms) ? body.perms : ['login', 'akten'];

    if (!username || !password) {
        return Response.json({ error: 'Benutzername und Passwort sind erforderlich.' }, { status: 400 });
    }

    const masterUser = (context.env.ADMIN_USER || 'justiz-berlin').toLowerCase();
    if (username === masterUser) {
        return Response.json({ error: 'Der Haupt-Administrator-Account kann nicht überschrieben werden.' }, { status: 400 });
    }

    const secret = context.env.SESSION_SECRET || 'justiz-berlin-dev-secret-2026';
    const passHash = await hashPassword(username, password, secret);
    const finalPerms = Array.from(new Set(['login', ...perms]));
    const createdAt = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

    await context.env.DB.prepare(`
        INSERT INTO local_accounts (username, display_name, pass_hash, perms, created_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(username) DO UPDATE SET
            display_name = excluded.display_name,
            pass_hash = excluded.pass_hash,
            perms = excluded.perms
    `).bind(username, displayName, passHash, JSON.stringify(finalPerms), createdAt).run();

    return Response.json({ username, displayName, perms: finalPerms, createdAt }, { status: 201 });
}

export async function onRequestDelete(context) {
    const session = await verifySession(context);
    if (!session || !(session.permissions || ['roles']).includes('roles')) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await ensureAccountsTable(context.env.DB);
    const url = new URL(context.request.url);
    const username = String(url.searchParams.get('username') || '').trim().toLowerCase();
    if (!username) return Response.json({ error: 'Missing username' }, { status: 400 });

    const masterUser = (context.env.ADMIN_USER || 'justiz-berlin').toLowerCase();
    if (username === masterUser) {
        return Response.json({ error: 'Der Haupt-Administrator-Account kann nicht gelöscht werden.' }, { status: 400 });
    }

    await context.env.DB.prepare('DELETE FROM local_accounts WHERE username = ?').bind(username).run();
    return Response.json({ deleted: username });
}
