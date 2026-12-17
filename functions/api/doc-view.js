function esc(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function generateEAkteId(az, datum) {
    const seed = `${az || 'JB'}|${datum || ''}|SenJustV`;
    let hash = 0x811c9dc5;
    for (let i = 0; i < seed.length; i++) {
        hash ^= seed.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6);
    const cleanAz = String(az || 'DOK').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10);
    return `JB-${cleanAz}-${hex}`;
}

function generateBarcodeSvg(text) {
    const clean = String(text || 'JUSTIZ-BERLIN').trim();
    let x = 2;
    const bars = [];
    for (let i = 0; i < clean.length; i++) {
        const code = clean.charCodeAt(i);
        const pattern = [
            (code % 2) + 1,
            ((code >> 1) % 2) + 1,
            ((code >> 2) % 3) + 1,
            ((code >> 4) % 2) + 1
        ];
        for (let j = 0; j < pattern.length; j++) {
            const w = pattern[j];
            if (j % 2 === 0) bars.push(`<rect x="${x}" y="0" width="${w}" height="24" fill="#000"/>`);
            x += w;
        }
        x += 1;
    }
    const totalW = Math.max(x + 2, 80);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" viewBox="0 0 ${totalW} 24" style="display:block; margin:0 auto;">${bars.join('')}</svg><div style="font-family:Consolas,monospace; font-size:7pt; letter-spacing:1px; margin-top:2px;">*${esc(clean)}*</div>`;
}

export async function onRequestGet(context) {
    const url = new URL(context.request.url);
    const id = Number(url.searchParams.get('id'));
    if (!id) {
        return new Response('Fehlende Dokument-ID.', { status: 400 });
    }

    const doc = await context.env.DB.prepare('SELECT * FROM pending_docs WHERE id = ?').bind(id).first();
    if (!doc) {
        return new Response('Amtliches Dokument nicht gefunden.', { status: 404 });
    }

    const origin = url.origin;
    const eAkteId = generateEAkteId(doc.az, doc.datum);
    const targetLastName = String(doc.target || '').trim().split(/\s+/).slice(-1)[0] || '';
    const verifyParams = new URLSearchParams();
    if (doc.az && doc.az !== 'Ohne Az.') verifyParams.set('az', doc.az);
    if (targetLastName) verifyParams.set('name', targetLastName);
    verifyParams.set('id', eAkteId);
    const verifyUrl = `${origin}/#auskunft?${verifyParams.toString()}`;
    const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=2&data=${encodeURIComponent(verifyUrl)}`;

    const isUrteil = doc.docType === 'Urteil';
    const isUrgent = doc.docType === 'Haftbefehl' || doc.docType === 'Durchsuchungsbeschluss';
    const stampColor = isUrgent ? '#B30000' : (isUrteil ? '#003366' : '#003366');
    const stampLabel = isUrteil ? 'IM NAMEN DES VOLKES' : doc.docType.toUpperCase();
    const cleanSig = String(doc.signer || 'Richter/in am Amtsgericht').split('(')[0].split('–')[0].trim();

    let innerBody = '';
    if (isUrteil) {
        innerBody = `
            <div style="text-align:center; font-size:13pt; font-weight:bold; letter-spacing:2.5px; margin-bottom:14px; color:#000;">
                IM NAMEN DES VOLKES
            </div>
            <div style="border:1.5px solid #000; background:#F7F7F7; padding:10px 14px; margin-bottom:16px; font-size:10.5pt;">
                <div style="font-weight:bold; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:6px; border-bottom:1px solid #999; padding-bottom:4px;">
                    Amtsgericht Tiergarten / Landgericht Berlin – Strafkammer –
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:10.5pt;">
                    <tr><td style="width:26%; padding:2px 0; font-weight:bold;">In der Strafsache gegen:</td><td style="padding:2px 0;"><strong>${esc(doc.target)}</strong></td></tr>
                    <tr><td style="padding:2px 0; font-weight:bold;">Wegen:</td><td style="padding:2px 0;">${esc(doc.laws || 'Gemäß Anklageschrift der Staatsanwaltschaft Berlin')}</td></tr>
                    <tr><td style="padding:2px 0; font-weight:bold;">Sitzungstag / Verkündung:</td><td style="padding:2px 0;">${esc(doc.datum)}</td></tr>
                </table>
            </div>
            <p style="margin:0 0 4px 0;"><strong>I. Urteilsformel (Tenor)</strong></p>
            <div style="border:1.5px solid #003366; background:#F2F6FA; padding:10px 14px; margin-bottom:14px; font-size:10.5pt;">
                <strong>${esc(doc.extra || 'Der/Die Angeklagte wird schuldig gesprochen und nach Maßgabe der gesetzlichen Vorschriften verurteilt.')}</strong>
            </div>
            <p style="margin:0 0 4px 0;"><strong>II. Festgestellter Sachverhalt, Beweiswürdigung &amp; Strafzumessung</strong></p>
            <div style="border:1px solid #999; background:#FAFAFA; padding:10px 14px; margin-bottom:14px; white-space:pre-wrap; font-size:10.5pt;">${esc(doc.body)}</div>
            <p style="margin:0 0 8px 0; font-size:10pt;"><strong>III. Kostenentscheidung &amp; Rechtsmittelbelehrung</strong><br>
            ${esc(doc.legal || 'Die Kosten des Verfahrens trägt der/die Verurteilte (§ 465 StPO). Gegen dieses Urteil ist das Rechtsmittel der Berufung oder Revision zulässig, das binnen einer Woche nach Verkündung schriftlich oder zu Protokoll der Geschäftsstelle einzulegen ist.')}</p>
        `;
    } else {
        innerBody = `
            <div style="border:1.5px solid #000; background:#F7F7F7; padding:10px 14px; margin-bottom:14px; font-size:10.5pt;">
                <div style="font-weight:bold; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:6px; border-bottom:1px solid #999; padding-bottom:4px;">
                    Senatsverwaltung für Justiz und Verbraucherschutz – Land Berlin
                </div>
                <table style="width:100%; border-collapse:collapse; font-size:10.5pt;">
                    <tr><td style="width:26%; padding:2px 0; font-weight:bold;">Betroffene Person:</td><td style="padding:2px 0;"><strong>${esc(doc.target)}</strong></td></tr>
                    ${doc.laws ? `<tr><td style="padding:2px 0; font-weight:bold;">Rechtsgrundlage:</td><td style="padding:2px 0;">${esc(doc.laws)}</td></tr>` : ''}
                </table>
            </div>
            ${doc.extra ? `<p style="margin:0 0 10px 0;"><strong>I. Anordnung / Rechtsfolge</strong><br>${esc(doc.extra)}</p>` : ''}
            <p style="margin:0 0 4px 0;"><strong>${doc.extra ? 'II.' : 'I.'} Begründung / Sachverhalt</strong></p>
            <div style="border:1px solid #999; background:#FAFAFA; padding:10px 14px; margin-bottom:14px; white-space:pre-wrap; font-size:10.5pt;">${esc(doc.body)}</div>
            ${doc.legal ? `<p style="margin:0 0 8px 0; font-size:10pt;"><strong>Rechtsmittelbelehrung / Hinweis</strong><br><span style="white-space:pre-wrap;">${esc(doc.legal)}</span></p>` : ''}
        `;
    }

    const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(doc.docType)} – Az. ${esc(doc.az)} | Justiz Berlin</title>
<style>
    * { box-sizing: border-box; }
    body {
        margin: 0;
        background: #2B2E34;
        font-family: "Times New Roman", Times, serif;
        color: #000;
        padding: 72px 16px 40px 16px;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
    }
    .viewer-bar {
        position: fixed;
        top: 0; left: 0; right: 0;
        background: #1B1E24;
        color: #F3F4F6;
        border-bottom: 2px solid #CC0000;
        padding: 10px 20px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 13.5px;
        z-index: 100;
    }
    .viewer-btn {
        background: #003366;
        color: #FFF;
        border: none;
        border-radius: 4px;
        padding: 7px 14px;
        font-size: 13px;
        font-weight: bold;
        cursor: pointer;
    }
    .viewer-btn.secondary {
        background: #374151;
    }
    .a4-sheet {
        position: relative;
        width: 210mm;
        min-height: 297mm;
        margin: 0 auto;
        background: #FFFFFF;
        padding: 16mm 18mm 16mm 22mm;
        box-shadow: 0 12px 40px rgba(0,0,0,0.45);
        font-size: 11.5pt;
        line-height: 1.5;
        overflow: hidden;
    }
    .watermark {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        opacity: 0.045;
        z-index: 0;
    }
    .watermark img { width: 105mm; height: 105mm; object-fit: contain; filter: grayscale(100%); }
    .layer { position: relative; z-index: 1; }
    .header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        border-bottom: 2px solid #000;
        padding-bottom: 10px;
        margin-bottom: 14px;
    }
    .meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
        font-size: 11pt;
    }
    .title-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
    }
    .stamp {
        display: inline-block;
        border: 3px double ${stampColor};
        color: ${stampColor};
        padding: 4px 12px;
        font-family: Arial, Helvetica, sans-serif;
        font-weight: bold;
        font-size: 9.5pt;
        letter-spacing: 1px;
        transform: rotate(-4deg);
        text-align: center;
    }
    .stamp small { display: block; font-size: 7.5pt; font-weight: normal; margin-top: 2px; }
    .qr-box {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 16px;
        padding-top: 12px;
        border-top: 1px dashed #999;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 8.5pt;
        color: #333;
    }
    .sig-row {
        margin-top: 34px;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
    }
    .hand-sig {
        font-family: "Brush Script MT", "Segoe Script", cursive;
        font-size: 21pt;
        color: #0B2545;
        margin-bottom: -10px;
        padding-left: 8px;
        transform: rotate(-2deg);
    }
    .footer-line {
        margin-top: 26px;
        padding-top: 6px;
        border-top: 0.5pt solid #CCC;
        display: flex;
        justify-content: space-between;
        font-family: Arial, Helvetica, sans-serif;
        font-size: 7.5pt;
        color: #555;
    }
    @media print {
        @page { size: A4; margin: 14mm 18mm 14mm 22mm; }
        body { background: #FFF; padding: 0; }
        .viewer-bar { display: none !important; }
        .a4-sheet { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
    }
</style>
</head>
<body>
    <div class="viewer-bar">
        <div><strong>⚖️ Justiz Berlin – Amtliche Ausfertigung</strong> · ${esc(doc.docType)} (Az. ${esc(doc.az)})</div>
        <div style="display:flex; gap:8px;">
            <button class="viewer-btn secondary" onclick="navigator.clipboard?.writeText(window.location.href); this.textContent='✓ Link kopiert!';">Link kopieren</button>
            <button class="viewer-btn" onclick="window.print()">Als PDF speichern / Drucken</button>
        </div>
    </div>
    <div class="a4-sheet">
        <div class="watermark"><img src="${origin}/assets/logo.jpg" alt=""></div>
        <div class="layer">
            <div class="header">
                <div style="font-size:10.5pt; line-height:1.4;">
                    <strong>LAND BERLIN</strong><br>
                    Senatsverwaltung für Justiz und Verbraucherschutz<br>
                    Amtsgericht Tiergarten / Staatsanwaltschaft Berlin<br>
                    Turmstraße 91, 10559 Berlin
                </div>
                <img src="${origin}/assets/logo.jpg" alt="Dienstsiegel" style="width:80px; height:80px; object-fit:contain;">
            </div>
            <div class="meta">
                <div><strong>Geschäftszeichen:</strong> ${esc(doc.az)}</div>
                <div style="text-align:center; line-height:1;">${generateBarcodeSvg(doc.az)}</div>
                <div><strong>Datum:</strong> ${esc(doc.datum)}</div>
            </div>
            <div class="title-row">
                <h1 style="margin:0; font-size:16pt; text-transform:uppercase; letter-spacing:1px; text-decoration:underline;">${esc(doc.docType)}</h1>
                <div class="stamp">${esc(stampLabel)}<small>${esc(doc.datum)}</small></div>
            </div>
            ${innerBody}
            <div class="qr-box">
                <img src="${qrImgUrl}" alt="QR-Code" style="width:68px; height:68px; border:1px solid #CCC; padding:2px; background:#FFF;">
                <div>
                    <strong>Elektronische Echtheitsprüfung &amp; Online-Aktenauskunft</strong><br>
                    QR-Code scannen für direkten Vorgangsabruf (Az. ${esc(doc.az)})<br>
                    <span style="font-family:monospace;">eAkte-Prüf-ID: ${esc(eAkteId)}</span>
                </div>
            </div>
            <div class="sig-row">
                <div style="font-size:10.5pt;">
                    <div class="hand-sig">${esc(cleanSig)}</div>
                    ________________________________________<br>
                    ${esc(doc.signer || 'Richter/in am Amtsgericht Tiergarten')}<br>
                    <em>(Elektronisch ausgefertigt – gültig ohne Unterschrift gemäß § 37a VwVfG / § 32b StPO)</em>
                    <div style="margin-top:4px; font-family:Consolas,monospace; font-size:8pt; color:#555;">Elektronische Prüfsumme: ${esc(eAkteId)}</div>
                </div>
                <div style="text-align:center;">
                    <img src="${origin}/assets/logo.jpg" alt="Dienstsiegel" style="width:72px; height:72px; object-fit:contain; opacity:0.82; display:block; margin:0 auto 2px auto;">
                    <span style="font-family:Arial,sans-serif; font-size:7.5pt; color:#555; letter-spacing:0.8px;">DIENSTSIEGEL</span>
                </div>
            </div>
            <div class="footer-line">
                <span>Turmstraße 91, 10559 Berlin · eAkte-System Justiz Berlin</span>
                <span>Az.: ${esc(doc.az)} · eAkte-ID: ${esc(eAkteId)}</span>
            </div>
        </div>
    </div>
</body>
</html>`;

    return new Response(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
}
