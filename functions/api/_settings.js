export async function ensureSettingsTable(db) {
    if (!db) return;
    await db.prepare(`
        CREATE TABLE IF NOT EXISTS portal_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    `).run();
}

export async function getSetting(env, key, envFallbackKey) {
    if (env?.DB) {
        try {
            await ensureSettingsTable(env.DB);
            const row = await env.DB.prepare('SELECT value FROM portal_settings WHERE key = ?').bind(key).first();
            if (row && row.value && row.value.trim() !== '') {
                return row.value.trim();
            }
        } catch {}
    }
    return envFallbackKey ? (env?.[envFallbackKey] || '') : '';
}
