export async function onRequestGet(context) {
    const clientId = context.env.DISCORD_CLIENT_ID;
    if (!clientId) {
        return new Response('DISCORD_CLIENT_ID ist nicht konfiguriert.', { status: 500 });
    }
    const url = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(clientId)}&permissions=0&scope=bot`;
    return Response.redirect(url, 302);
}
