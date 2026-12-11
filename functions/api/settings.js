import { verifySession } from './_session.js';
import { ensureSettingsTable, getSetting } from './_settings.js';

export async function onRequestGet(context) {
    const session = await verifySession(context);
    if (!session || !(session.permissions || ['roles']).includes('roles')) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { env } = context;
    const [guildId, webhookBek, webhookEingang, webhookBeschluss] = await Promise.all([
        getSetting(env, 'discord_guild_id', 'DISCORD_GUILD_ID'),
        getSetting(env, 'webhook_bekanntmachungen', 'DISCORD_BEKANNTMACHUNGEN_WEBHOOK'),
        getSetting(env, 'webhook_eingang', 'DISCORD_EINGANG_WEBHOOK'),
        getSetting(env, 'webhook_beschluss', 'DISCORD_BESCHLUSS_WEBHOOK')
    ]);

    let guilds = [];
    if (env.DISCORD_BOT_TOKEN) {
        try {
            const res = await fetch('https://discord.com/api/v10/users/@me/guilds', {
                headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}` }
            });
            if (res.ok) {
                const list = await res.json();
                guilds = list.map(g => ({ id: g.id, name: g.name }));
            }
        } catch {}
    }

    return Response.json({
        discord_guild_id: guildId,
        webhook_bekanntmachungen: webhookBek,
        webhook_eingang: webhookEingang,
        webhook_beschluss: webhookBeschluss,
        guilds
    });
}

export async function onRequestPost(context) {
    const session = await verifySession(context);
    if (!session || !(session.permissions || ['roles']).includes('roles')) {
        return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await context.request.json();
    const allowedKeys = [
        'discord_guild_id',
        'webhook_bekanntmachungen',
        'webhook_eingang',
        'webhook_beschluss'
    ];

    await ensureSettingsTable(context.env.DB);
    for (const key of allowedKeys) {
        if (typeof body[key] === 'string') {
            await context.env.DB.prepare(
                'INSERT INTO portal_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
            ).bind(key, body[key].trim()).run();
        }
    }

    return Response.json({ ok: true });
}
