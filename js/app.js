document.addEventListener('DOMContentLoaded', () => {
    let currentSelectedAz = null;
    let isLoggedIn = false;

    // --- Dark Mode Schalter ---
    const darkBtn = document.getElementById('btn-darkmode');
    function applyDarkMode(enabled) {
        document.body.classList.toggle('dark-mode', enabled);
        if (darkBtn) darkBtn.textContent = enabled ? '☀️ Hellmodus' : '🌙 Dunkelmodus';
    }
    applyDarkMode(localStorage.getItem('justiz_darkmode') === '1');
    if (darkBtn) {
        darkBtn.addEventListener('click', () => {
            const next = !document.body.classList.contains('dark-mode');
            localStorage.setItem('justiz_darkmode', next ? '1' : '0');
            applyDarkMode(next);
        });
    }

    // --- Tab-Navigation (mit Zustandserhalt über Reload) ---
    const navTabs = document.querySelectorAll('.nav-tab');
    const tabPanels = document.querySelectorAll('.tab-panel');

    function syncUrlHash(tabId) {
        let hash = `#${tabId}`;
        if (tabId === 'gesetze' && selectedPublicBookId) {
            hash += `/${encodeURIComponent(selectedPublicBookId)}`;
            if (selectedPublicLawId) {
                hash += `/${selectedPublicLawId}`;
            }
        } else if (tabId === 'intern') {
            const activeSub = document.querySelector('.sub-tab.active')?.dataset.subtab || sessionStorage.getItem('justiz_active_subtab');
            if (activeSub) {
                hash += `/${encodeURIComponent(activeSub)}`;
                if (activeSub === 'roles') {
                    const activeAdmin = document.querySelector('.admin-subtab-btn.active')?.dataset.adminpanel || sessionStorage.getItem('justiz_active_adminpanel');
                    if (activeAdmin) hash += `/${encodeURIComponent(activeAdmin)}`;
                }
            }
        }
        if (window.location.hash !== hash) {
            history.replaceState(null, '', hash);
        }
    }

    function switchTab(tabId) {
        sessionStorage.setItem('justiz_active_tab', tabId);
        syncUrlHash(tabId);
        navTabs.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tabId);
        });
        tabPanels.forEach(panel => {
            panel.classList.toggle('active', panel.id === `tab-${tabId}`);
        });
        if (tabId === 'intern' && isLoggedIn) {
            renderInternTable();
            renderGesetzeIntern();
        }
        if (tabId === 'gesetze') {
            renderGesetzePublic();
        }
    }

    navTabs.forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Sub-Navigation im Internen Dienstportal
    document.querySelectorAll('.sub-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            sessionStorage.setItem('justiz_active_subtab', btn.dataset.subtab);
            document.querySelectorAll('.sub-tab').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.subtab-panel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`subtab-${btn.dataset.subtab}`).classList.add('active');
            if (document.getElementById('tab-intern')?.classList.contains('active')) {
                syncUrlHash('intern');
            }
            if (btn.dataset.subtab === 'gesetze-admin') {
                renderGesetzeIntern();
            } else if (btn.dataset.subtab === 'docgen') {
                renderDocGenTab();
            } else if (btn.dataset.subtab === 'logs') {
                renderLogsIntern();
                renderBekanntmachungenAdmin();
            } else if (btn.dataset.subtab === 'roles') {
                renderAccountsIntern();
                renderDiscordSettingsIntern();
                renderRolesIntern();
                renderBansIntern();
            }
        });
    });

    // Akten-Reiter (Tabs innerhalb der Aktenbearbeitung)
    document.querySelectorAll('.akte-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.akte-tab').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.aktetab-panel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`aktetab-${btn.dataset.aktetab}`).classList.add('active');
        });
    });

    // Schnellzugriff-Kacheln auf der Startseite
    document.querySelectorAll('.quick-tab-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            switchTab(link.dataset.tab);
        });
    });

    // Direktlinks von der Startseite zum Service-Formular
    document.querySelectorAll('.quick-nav').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const preset = link.dataset.preset;
            const select = document.getElementById('antrag-typ');
            const map = {
                strafanzeige: 'Strafanzeige / Ermittlungsakte der Polizei',
                haftbefehl: 'Antrag auf Haftbefehl / Durchsuchungsbeschluss',
                schlichtung: 'Zivilrechtliche Schlichtung / Verbraucherschutz-Beschwerde',
                schoeffe: 'Bewerbung als ehrenamtliche/r Schöffe/in'
            };
            if (map[preset]) select.value = map[preset];
            switchTab('service');
        });
    });

    // --- Startseite: Kennzahlen, Schnellabfrage & Bekanntmachungen ---
    async function updateStats() {
        const akten = await AktenAPI.getAll();
        const total = akten.length;
        const open = akten.filter(a => a.status === 'Eingegangen' || a.status === 'In staatsanwaltschaftlicher Prüfung').length;
        const beschluss = akten.filter(a => a.status === 'Beschluss erlassen' || a.status === 'Anklage erhoben').length;

        document.getElementById('stat-total').textContent = total;
        document.getElementById('stat-open').textContent = open;
        document.getElementById('stat-beschluss').textContent = beschluss;
    }

    updateStats();
    renderNewBookNotice();

    async function renderNewBookNotice() {
        const data = await GesetzeAPI.getAll();
        const noticeEl = document.getElementById('new-book-notice');
        const customBooks = data.books.filter(b => b.createdAt);
        if (customBooks.length === 0) {
            noticeEl.classList.add('hidden');
            return;
        }
        const latest = customBooks[customBooks.length - 1];
        noticeEl.innerHTML = `<strong>Neue Gesetzesveröffentlichung (${escapeHtml(latest.createdAt)}):</strong> Das Gesetzbuch <strong>${escapeHtml(latest.title)}</strong> wurde neu in die Berliner Gesetzessammlung aufgenommen. <a href="#gesetze" id="notice-goto-gesetze">Zur Gesetzessammlung</a>`;
        noticeEl.classList.remove('hidden');

        document.getElementById('notice-goto-gesetze').addEventListener('click', (e) => {
            e.preventDefault();
            selectedPublicBookId = latest.id;
            switchTab('gesetze');
        });
    }

    document.getElementById('card-quick-search').addEventListener('submit', (e) => {
        e.preventDefault();
        const az = document.getElementById('card-quick-az').value.trim();
        if (az) {
            document.getElementById('auskunft-az').value = az;
            switchTab('auskunft');
            document.getElementById('auskunft-nachname').focus();
        }
    });

    async function renderBekanntmachungen() {
        const tbody = document.getElementById('bekanntmachungen-tbody');
        const [akten, gesetze, manualBek] = await Promise.all([
            AktenAPI.getAll(),
            GesetzeAPI.getAll(),
            fetch('/api/bekanntmachungen').then(r => r.ok ? r.json() : []).catch(() => [])
        ]);

        const items = [];

        // Freie amtliche Bekanntmachungen
        (manualBek || []).forEach(b => {
            items.push({
                datum: b.datum,
                betreff: `<strong>${escapeHtml(b.title)}</strong>`,
                az: b.az || 'SenJustV',
                detailTitle: `${b.title} (${b.az || 'SenJustV'})`,
                detailText: b.text
            });
        });

        // Echte veröffentlichte Gesetzbücher
        gesetze.books.filter(b => b.createdAt).forEach(b => {
            items.push({
                datum: b.createdAt,
                betreff: `<strong>Gesetzbuch veröffentlicht:</strong> ${escapeHtml(b.title)}`,
                az: b.short,
                detailTitle: `Veröffentlichung: ${b.title} (${b.short})`,
                detailText: `Das Gesetzbuch "${b.title}" wurde am ${b.createdAt} in die Berliner Gesetzessammlung aufgenommen.`
            });
        });

        // Echte erlassene Beschlüsse & Anklagen
        akten.filter(a => a.status === 'Beschluss erlassen' || a.status === 'Anklage erhoben').forEach(a => {
            items.push({
                datum: a.datum,
                betreff: `<strong>${escapeHtml(a.status)}:</strong> ${escapeHtml(a.typ)}`,
                az: a.az,
                detailTitle: `${a.status} – Az. ${a.az}`,
                detailText: `Im Verfahren ${a.az} (${a.typ}) wurde der Status "${a.status}" vermerkt.`
            });
        });

        tbody.innerHTML = '';
        if (items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3">Aktuell liegen keine amtlichen Bekanntmachungen vor.</td></tr>';
            return;
        }

        items.forEach(item => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${escapeHtml(item.datum)}</td>
                <td>${item.betreff}</td>
                <td class="mono-bold">${escapeHtml(item.az)}</td>
            `;
            tr.addEventListener('click', () => {
                document.getElementById('bekanntmachung-detail-title').textContent = item.detailTitle;
                document.getElementById('bekanntmachung-detail-text').textContent = item.detailText;
                document.getElementById('bekanntmachung-detail').classList.remove('hidden');
            });
            tbody.appendChild(tr);
        });
    }

    renderBekanntmachungen();

    document.getElementById('close-bekanntmachung').addEventListener('click', () => {
        document.getElementById('bekanntmachung-detail').classList.add('hidden');
    });

    // Header-Suchleiste -> springt zur Aktenauskunft
    document.getElementById('header-search-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const query = document.getElementById('header-search-input').value.trim();
        if (query) {
            document.getElementById('auskunft-az').value = query;
            switchTab('auskunft');
            document.getElementById('auskunft-nachname').focus();
        }
    });

    // --- TAB 2: Online-Antrag einreichen (Intelligentes Formular & Beweismittel) ---
    const antragForm = document.getElementById('antrag-form');
    const antragTypSelect = document.getElementById('antrag-typ');
    const extraFieldsContainer = document.getElementById('extra-fields-container');
    const beweismittelInput = document.getElementById('beweismittel-input');
    const beweismittelListEl = document.getElementById('beweismittel-list');
    const confBox = document.getElementById('antrag-bestaetigung');

    let currentBeweismittel = [];

    function updateDynamicFormFields() {
        const typ = antragTypSelect.value;
        const wrapper = document.getElementById('antrag-fields-wrapper');
        if (!typ) {
            wrapper.classList.add('hidden');
            return;
        }
        wrapper.classList.remove('hidden');

        const lblBehoerde = document.getElementById('lbl-behoerde');
        const inpBehoerde = document.getElementById('antrag-behoerde');
        const lblBeteiligter = document.getElementById('lbl-beteiligter');
        const inpBeteiligter = document.getElementById('antrag-beteiligter');
        const rowBeteiligter = document.getElementById('row-beteiligter');
        const lblSachverhalt = document.getElementById('lbl-sachverhalt');
        const inpSachverhalt = document.getElementById('antrag-sachverhalt');
        const lblWahrheit = document.getElementById('lbl-wahrheit-text');

        extraFieldsContainer.innerHTML = '';
        extraFieldsContainer.classList.add('hidden');
        rowBeteiligter.classList.remove('hidden');

        // Standard-Texte zurücksetzen
        lblWahrheit.textContent = 'Ich versichere, sämtliche Angaben nach bestem Wissen und Gewissen wahrheitsgemäß gemacht zu haben (Hinweis auf § 164 StGB – Falsche Verdächtigung).';

        if (typ.includes('Strafanzeige')) {
            lblBehoerde.textContent = 'Dienststelle / Anschrift';
            inpBehoerde.placeholder = 'z. B. Polizei Berlin LKA 41 oder Wohnanschrift';
            lblBeteiligter.textContent = 'Tatverdächtige/r / Beschuldigte/r';
            inpBeteiligter.placeholder = 'Name des Beschuldigten (falls bekannt)';
            lblSachverhalt.innerHTML = 'Tathergang / Ermittlungsergebnis <span class="req">*</span>';
            inpSachverhalt.placeholder = 'Schildern Sie den Tathergang sachlich und vollständig (Ort, Zeit, Tatvorwurf)...';
            extraFieldsContainer.innerHTML = `
                <div class="form-grid-2">
                    <div class="form-row">
                        <label for="extra-tatort">Tatort</label>
                        <input type="text" id="extra-tatort" placeholder="z. B. Kurfürstendamm 45">
                    </div>
                    <div class="form-row">
                        <label for="extra-tatzeit">Tatzeit</label>
                        <input type="text" id="extra-tatzeit" placeholder="z. B. 16.11.2026, ca. 02:30 Uhr">
                    </div>
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        } else if (typ.includes('Haftbefehl')) {
            lblBehoerde.textContent = 'Antragstellende Dienststelle / StA';
            inpBehoerde.placeholder = 'z. B. Polizei Berlin LKA 41 / StA Berlin';
            lblBeteiligter.textContent = 'Zielperson / Beschuldigte/r';
            inpBeteiligter.placeholder = 'Name und Geburtsdatum der Zielperson';
            lblSachverhalt.innerHTML = 'Dringender Tatverdacht &amp; Begründung <span class="req">*</span>';
            inpSachverhalt.placeholder = 'Begründen Sie den dringenden Tatverdacht und die beantragte Maßnahme...';
            extraFieldsContainer.innerHTML = `
                <div class="form-row">
                    <label for="extra-haftgrund">Haftgrund / Dringlichkeit</label>
                    <input type="text" id="extra-haftgrund" placeholder="z. B. Fluchtgefahr (§ 112 StPO) / Eilantrag">
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        } else if (typ.includes('Schlichtung')) {
            lblBehoerde.textContent = 'Wohnanschrift';
            inpBehoerde.placeholder = 'z. B. Musterstraße 12, 10115 Berlin';
            lblBeteiligter.textContent = 'Antragsgegner / Unternehmen';
            inpBeteiligter.placeholder = 'Name des Antragsgegners oder Unternehmens';
            lblSachverhalt.innerHTML = 'Streitgegenstand / Beschwerde <span class="req">*</span>';
            inpSachverhalt.placeholder = 'Schildern Sie den Streitgegenstand und Ihre Forderung...';
            extraFieldsContainer.innerHTML = `
                <div class="form-row">
                    <label for="extra-streitwert">Streitwert / Forderung (in EUR)</label>
                    <input type="text" id="extra-streitwert" placeholder="z. B. 2.500 EUR">
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        } else if (typ.includes('Schöffe')) {
            lblBehoerde.textContent = 'Meldeanschrift in Berlin';
            inpBehoerde.placeholder = 'z. B. Musterstraße 12, 10115 Berlin';
            rowBeteiligter.classList.add('hidden');
            lblSachverhalt.innerHTML = 'Motivation &amp; Eignung <span class="req">*</span>';
            inpSachverhalt.placeholder = 'Warum möchten Sie das Schöffenamt ausüben? Kurze Darstellung Ihrer Eignung...';
            lblWahrheit.textContent = 'Ich versichere, dass keine Vorstrafen vorliegen und alle Angaben wahrheitsgemäß sind.';
            extraFieldsContainer.innerHTML = `
                <div class="form-grid-2">
                    <div class="form-row">
                        <label for="extra-geburtsdatum">Geburtsdatum</label>
                        <input type="text" id="extra-geburtsdatum" placeholder="z. B. 12.04.1992">
                    </div>
                    <div class="form-row">
                        <label for="extra-beruf">Beruf / Tätigkeit</label>
                        <input type="text" id="extra-beruf" placeholder="z. B. Kaufmann / Angestellte">
                    </div>
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        } else if (typ.includes('Akteneinsicht')) {
            lblBehoerde.textContent = 'Kanzlei / Anschrift';
            inpBehoerde.placeholder = 'z. B. Kanzlei Dr. Baumann, Kurfürstendamm 12';
            lblBeteiligter.textContent = 'Mandant / Beschuldigte/r';
            inpBeteiligter.placeholder = 'Name des vertretenen Mandanten';
            lblSachverhalt.innerHTML = 'Begründung / Umfang der Akteneinsicht <span class="req">*</span>';
            inpSachverhalt.placeholder = 'Beantragt wird vollständige Akteneinsicht gemäß § 147 StPO...';
            lblWahrheit.textContent = 'Ich versichere, dass eine ordnungsgemäße Verteidigungsvollmacht vorliegt und alle Angaben wahrheitsgemäß sind.';
            extraFieldsContainer.innerHTML = `
                <div class="form-row">
                    <label for="extra-az">Bestehendes Aktenzeichen (falls vorhanden)</label>
                    <input type="text" id="extra-az" placeholder="z. B. 204/26 StA">
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        } else if (typ.includes('Einspruch')) {
            lblBehoerde.textContent = 'Wohnanschrift';
            inpBehoerde.placeholder = 'z. B. Musterstraße 12, 10115 Berlin';
            lblBeteiligter.textContent = 'Ausstellende Behörde';
            inpBeteiligter.placeholder = 'z. B. Polizei Berlin / Ordnungsamt / Amtsgericht';
            lblSachverhalt.innerHTML = 'Begründung des Einspruchs <span class="req">*</span>';
            inpSachverhalt.placeholder = 'Begründen Sie, warum der Bußgeldbescheid bzw. Strafbefehl fehlerhaft ist...';
            lblWahrheit.textContent = 'Ich versichere, sämtliche Angaben nach bestem Wissen und Gewissen wahrheitsgemäß gemacht zu haben.';
            extraFieldsContainer.innerHTML = `
                <div class="form-row">
                    <label for="extra-bescheid-az">Aktenzeichen / Ticket-Nummer des Bescheids</label>
                    <input type="text" id="extra-bescheid-az" placeholder="z. B. OWi-2026-4412 oder 88/26 AG">
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        } else if (typ.includes('Hafterleichterung')) {
            lblBehoerde.textContent = 'Kanzlei / Anschrift';
            inpBehoerde.placeholder = 'z. B. Kanzlei oder Wohnanschrift';
            lblBeteiligter.textContent = 'Betroffene/r Inhaftierte/r';
            inpBeteiligter.placeholder = 'Name der inhaftierten Person';
            lblSachverhalt.innerHTML = 'Begründung des Antrags <span class="req">*</span>';
            inpSachverhalt.placeholder = 'Begründen Sie den Antrag auf Haftprüfung oder Hafterleichterung (z. B. Wegfall der Fluchtgefahr)...';
            lblWahrheit.textContent = 'Ich versichere, sämtliche Angaben nach bestem Wissen und Gewissen wahrheitsgemäß gemacht zu haben.';
            extraFieldsContainer.innerHTML = `
                <div class="form-row">
                    <label for="extra-haft-az">Haftanstalt / Aktuelles Aktenzeichen</label>
                    <input type="text" id="extra-haft-az" placeholder="z. B. JVA Moabit, Az. 204/26 StA">
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        } else if (typ.includes('Führungszeugnis')) {
            rowBeteiligter.classList.add('hidden');
            lblBehoerde.textContent = 'Wohnanschrift / Meldeadresse';
            inpBehoerde.placeholder = 'z. B. Alexanderplatz 1, 10178 Berlin';
            lblSachverhalt.innerHTML = 'Verwendungszweck / Hinweise <span class="req">*</span>';
            inpSachverhalt.placeholder = 'z. B. Vorlage beim Arbeitgeber, Bewerbung im öffentlichen Dienst oder Behördenvorlage...';
            lblWahrheit.textContent = 'Ich versichere, dass alle Angaben zu meiner Person der Wahrheit entsprechen.';
            extraFieldsContainer.innerHTML = `
                <div class="form-grid-2">
                    <div class="form-row">
                        <label for="extra-fz-geburt">Geburtsdatum &amp; Geburtsort</label>
                        <input type="text" id="extra-fz-geburt" placeholder="z. B. 12.04.1995, Berlin">
                    </div>
                    <div class="form-row">
                        <label for="extra-fz-art">Art des Führungszeugnisses</label>
                        <input type="text" id="extra-fz-art" placeholder="z. B. Privat (Belegart N) oder Behördlich (Belegart O)">
                    </div>
                </div>
            `;
            extraFieldsContainer.classList.remove('hidden');
        }
    }

    antragTypSelect.addEventListener('change', updateDynamicFormFields);

    document.querySelectorAll('.type-card').forEach(card => {
        card.addEventListener('click', () => {
            document.querySelectorAll('.type-card').forEach(c => c.classList.remove('active'));
            card.classList.add('active');
            antragTypSelect.value = card.dataset.value;
            updateDynamicFormFields();
        });
    });

    function renderBeweismittelList() {
        if (currentBeweismittel.length === 0) {
            beweismittelListEl.innerHTML = '';
            return;
        }
        const table = document.createElement('table');
        table.className = 'compact-table';
        table.innerHTML = '<tbody></tbody>';
        const tbody = table.querySelector('tbody');

        currentBeweismittel.forEach((bwm, idx) => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="mono-bold" style="width: 120px;">${escapeHtml(bwm.kennung)}</td>
                <td>${escapeHtml(bwm.name)} <small>(${escapeHtml(bwm.size)})</small></td>
                <td style="width: 80px; text-align: right;"><button type="button" class="btn-secondary btn-small btn-rem-bwm" data-idx="${idx}">Entfernen</button></td>
            `;
            tbody.appendChild(tr);
        });

        beweismittelListEl.innerHTML = '';
        beweismittelListEl.appendChild(table);

        beweismittelListEl.querySelectorAll('.btn-rem-bwm').forEach(btn => {
            btn.addEventListener('click', () => {
                currentBeweismittel.splice(Number(btn.dataset.idx), 1);
                renderBeweismittelList();
            });
        });
    }

    function getTimestampDE() {
        return new Date().toLocaleString('de-DE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }) + ' Uhr';
    }

    function readFileAsEvidence(file) {
        return new Promise((resolve) => {
            const num = Math.floor(100 + Math.random() * 899);
            const kennung = `BWM-26-${num}`;
            const sizeKb = Math.max(1, Math.round(file.size / 1024));
            const base = {
                kennung,
                name: file.name,
                type: file.type || 'application/octet-stream',
                size: `${sizeKb} KB`,
                addedAt: getTimestampDE(),
                dataUrl: null
            };
            if (file.size <= 10 * 1024 * 1024) {
                const reader = new FileReader();
                reader.onload = () => {
                    base.dataUrl = reader.result;
                    resolve(base);
                };
                reader.onerror = () => resolve(base);
                reader.readAsDataURL(file);
            } else {
                resolve(base);
            }
        });
    }

    beweismittelInput.addEventListener('change', async () => {
        const files = Array.from(beweismittelInput.files || []);
        for (const file of files) {
            const bwm = await readFileAsEvidence(file);
            currentBeweismittel.push(bwm);
        }
        beweismittelInput.value = '';
        renderBeweismittelList();
    });

    document.getElementById('btn-add-bwm-link').addEventListener('click', () => {
        const url = document.getElementById('bwm-link-url').value.trim();
        const title = document.getElementById('bwm-link-title').value.trim();
        if (!url) return;
        const num = Math.floor(100 + Math.random() * 899);
        currentBeweismittel.push({
            kennung: `BWM-26-${num}`,
            name: title || url,
            externalUrl: url,
            type: 'link',
            size: 'Externer Link',
            addedAt: getTimestampDE(),
            dataUrl: null
        });
        document.getElementById('bwm-link-url').value = '';
        document.getElementById('bwm-link-title').value = '';
        renderBeweismittelList();
    });

    antragForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        // Falls noch ein Link im Feld steht, automatisch übernehmen
        const pendingUrl = document.getElementById('bwm-link-url').value.trim();
        if (pendingUrl) {
            document.getElementById('btn-add-bwm-link').click();
        }
        const typ = antragTypSelect.value;
        const vorname = document.getElementById('antrag-vorname').value.trim();
        const nachname = document.getElementById('antrag-nachname').value.trim();
        const kontakt = document.getElementById('antrag-kontakt').value.trim();
        const behoerde = document.getElementById('antrag-behoerde').value.trim() || 'Keine Angabe';
        const beteiligter = document.getElementById('antrag-beteiligter').value.trim() || 'Keine Angabe';
        let sachverhalt = document.getElementById('antrag-sachverhalt').value.trim();

        // Zusatzfelder an Sachverhalt anhängen
        const extras = [];
        extraFieldsContainer.querySelectorAll('input').forEach(inp => {
            if (inp.value.trim()) {
                const label = extraFieldsContainer.querySelector(`label[for="${inp.id}"]`)?.textContent || inp.id;
                extras.push(`${label}: ${inp.value.trim()}`);
            }
        });
        if (extras.length > 0) {
            sachverhalt = `${extras.join(' | ')}\n\n${sachverhalt}`;
        }

        const az = AktenAPI.generateAktenzeichen(typ);
        const heute = new Date().toLocaleDateString('de-DE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });

        const neueAkte = {
            az,
            datum: heute,
            typ,
            vorname,
            nachname,
            kontakt,
            behoerde,
            beteiligter,
            sachverhalt,
            status: 'Eingegangen',
            vermerk: 'Elektronisch über Bürger-/Polizei-Service eingereicht.',
            beweismittel: [...currentBeweismittel]
        };

        await AktenAPI.create(neueAkte);

        document.getElementById('conf-az').textContent = az;
        document.getElementById('conf-name').textContent = `${vorname} ${nachname}`;
        document.getElementById('conf-typ').textContent = typ;
        document.getElementById('conf-datum').textContent = heute;
        document.getElementById('conf-beweismittel').textContent = currentBeweismittel.length > 0
            ? currentBeweismittel.map(b => `${b.kennung} (${b.name})`).join(', ')
            : 'Keine';

        confBox.classList.remove('hidden');
        antragForm.reset();
        currentBeweismittel = [];
        renderBeweismittelList();
        updateDynamicFormFields();
        updateStats();
        confBox.scrollIntoView({ behavior: 'smooth' });
    });

    document.getElementById('btn-print-confirmation').addEventListener('click', () => {
        const az = document.getElementById('conf-az').textContent;
        const name = document.getElementById('conf-name').textContent;
        const typ = document.getElementById('conf-typ').textContent;
        const datum = document.getElementById('conf-datum').textContent;
        const bwm = document.getElementById('conf-beweismittel').textContent;

        document.getElementById('print-az').textContent = az;
        document.getElementById('print-datum').textContent = datum;
        document.getElementById('print-doc-title').textContent = 'AMTLICHE EINGANGSBESTÄTIGUNG';
        document.getElementById('print-signer').textContent = 'Elektronische Poststelle – Senatsverwaltung für Justiz und Verbraucherschutz';
        document.getElementById('print-doc-body').innerHTML = `
            <p>Hiermit wird der elektronische Eingang Ihres Vorgangs bei der Senatsverwaltung für Justiz und Verbraucherschutz – Land Berlin bestätigt.</p>
            <table style="width:100%; border-collapse:collapse; margin: 20px 0;">
                <tr><th style="text-align:left; padding:8px; border:1px solid #999; background:#F2F2F2; width:35%;">Aktenzeichen:</th><td style="padding:8px; border:1px solid #999;"><strong>${escapeHtml(az)}</strong></td></tr>
                <tr><th style="text-align:left; padding:8px; border:1px solid #999; background:#F2F2F2;">Antragsteller/in:</th><td style="padding:8px; border:1px solid #999;">${escapeHtml(name)}</td></tr>
                <tr><th style="text-align:left; padding:8px; border:1px solid #999; background:#F2F2F2;">Vorgangsart:</th><td style="padding:8px; border:1px solid #999;">${escapeHtml(typ)}</td></tr>
                <tr><th style="text-align:left; padding:8px; border:1px solid #999; background:#F2F2F2;">Eingangsdatum:</th><td style="padding:8px; border:1px solid #999;">${escapeHtml(datum)}</td></tr>
                <tr><th style="text-align:left; padding:8px; border:1px solid #999; background:#F2F2F2;">Beweismittel:</th><td style="padding:8px; border:1px solid #999;">${escapeHtml(bwm)}</td></tr>
            </table>
            <p>Bitte bewahren Sie das Aktenzeichen <strong>${escapeHtml(az)}</strong> für Rückfragen unter „Vorgangs- &amp; Aktenauskunft“ auf.</p>
        `;
        triggerOfficialPrint(az);
    });

    // --- TAB 3: Vorgangs- & Aktenauskunft ---
    const auskunftForm = document.getElementById('auskunft-form');
    const auskunftErgebnis = document.getElementById('auskunft-ergebnis');

    let pendingVerifyId = '';

    auskunftForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const azInput = document.getElementById('auskunft-az').value.trim().toLowerCase();
        const nameInput = document.getElementById('auskunft-nachname').value.trim().toLowerCase();

        const akten = await AktenAPI.getAll();
        const treffer = akten.find(a =>
            a.az.toLowerCase() === azInput &&
            a.nachname.toLowerCase() === nameInput
        );

        auskunftErgebnis.classList.remove('hidden');

        if (!treffer) {
            pendingVerifyId = '';
            auskunftErgebnis.innerHTML = `
                <h3>Kein Vorgang gefunden</h3>
                <p>Unter dem Aktenzeichen <strong>${escapeHtml(document.getElementById('auskunft-az').value)}</strong> in Verbindung mit dem angegebenen Nachnamen konnte kein Vorgang ermittelt werden. Bitte prüfen Sie Ihre Eingaben.</p>
            `;
            return;
        }

        renderAuskunftDetail(treffer);
        if (pendingVerifyId) {
            const banner = document.createElement('div');
            banner.style.cssText = 'background:#EAF4EA; border:1px solid #1B5E20; border-left:4px solid #1B5E20; color:#1B5E20; padding:10px 14px; margin-bottom:16px; border-radius:4px; font-size:13.5px;';
            banner.innerHTML = `<strong>✓ Amtliches Dokument elektronisch verifiziert</strong> – Vorgang <code>${escapeHtml(treffer.az)}</code> ist im eAkte-System der Berliner Justiz registriert (Prüf-ID: <code>${escapeHtml(pendingVerifyId)}</code>).`;
            auskunftErgebnis.prepend(banner);
            pendingVerifyId = '';
        }
    });

    function renderAuskunftDetail(treffer) {
        let bwmList = [];
        try {
            bwmList = typeof treffer.beweismittel === 'string'
                ? JSON.parse(treffer.beweismittel)
                : (treffer.beweismittel || []);
        } catch { bwmList = []; }

        let nachtraegeList = [];
        try {
            nachtraegeList = typeof treffer.nachtraege === 'string'
                ? JSON.parse(treffer.nachtraege)
                : (treffer.nachtraege || []);
        } catch { nachtraegeList = []; }

        const bwmHtml = bwmList.length === 0
            ? 'Keine Beweismittel hinterlegt.'
            : bwmList.map((b, idx) => `
                <div class="detail-header-row" style="padding: 4px 0; border-bottom: 1px solid #E5E5E5;">
                    <span><span class="mono-bold">${escapeHtml(b.kennung)}</span> – ${escapeHtml(b.name)} (${escapeHtml(b.size || '')})</span>
                    <button type="button" class="btn-secondary btn-small btn-auskunft-view-bwm" data-idx="${idx}">Ansehen</button>
                </div>
            `).join('');

        const nachtraegeHtml = nachtraegeList.length === 0
            ? 'Keine Nachträge vorhanden.'
            : nachtraegeList.map(n =>
                `<div style="padding: 6px 0; border-bottom: 1px solid #E5E5E5;"><strong>${escapeHtml(n.timestamp)}</strong> (${escapeHtml(n.author)}):<br>${escapeHtml(n.text)}</div>`
            ).join('');

        auskunftErgebnis.innerHTML = `
            <h3>Auskunft zum Vorgang ${escapeHtml(treffer.az)}</h3>
            <table class="compact-table">
                <tbody>
                    <tr><th>Aktenzeichen:</th><td class="mono-bold">${escapeHtml(treffer.az)}</td></tr>
                    <tr><th>Eingangsdatum:</th><td>${escapeHtml(treffer.datum)}</td></tr>
                    <tr><th>Vorgangsart:</th><td>${escapeHtml(treffer.typ)}</td></tr>
                    <tr><th>Aktueller Bearbeitungsstatus:</th><td><strong>${escapeHtml(treffer.status)}</strong></td></tr>
                </tbody>
            </table>
            <p class="mt-10"><strong>Amtlicher Hinweis:</strong> ${getStatusHinweis(treffer.status)}</p>

            <hr class="divider">
            <p><strong>Eingereichte Beweismittel:</strong></p>
            <div class="sachverhalt-box">${bwmHtml}</div>
            <div id="auskunft-bwm-preview" class="sachverhalt-box mt-10 hidden"></div>

            <p class="mt-10"><strong>Chronologie / Nachträge:</strong></p>
            <div class="sachverhalt-box">${nachtraegeHtml}</div>

            <form id="form-auskunft-nachtrag" class="official-form mt-20">
                <h4 class="box-title">Weitere Aussage oder Beweismittel nachreichen</h4>
                <div class="form-row">
                    <label for="auskunft-nachtrag-text">Ergänzende Erklärung / Aussage</label>
                    <textarea id="auskunft-nachtrag-text" rows="2" placeholder="Schildern Sie Ihre Ergänzung zum Vorgang..."></textarea>
                </div>
                <div class="form-row">
                    <label for="auskunft-nachtrag-files">Weitere Beweismittel anhängen (PDF, Bilder, Videos, Audio)</label>
                    <input type="file" id="auskunft-nachtrag-files" multiple accept=".pdf,image/*,video/*,audio/*">
                </div>
                <button type="submit" class="btn-primary">Mit Zeitstempel nachreichen</button>
            </form>
        `;

        auskunftErgebnis.querySelectorAll('.btn-auskunft-view-bwm').forEach(btn => {
            btn.addEventListener('click', () => {
                const b = bwmList[Number(btn.dataset.idx)];
                const previewBox = document.getElementById('auskunft-bwm-preview');
                if (!b || !b.dataUrl) {
                    previewBox.classList.remove('hidden');
                    previewBox.textContent = 'Für diese Datei liegt keine direkte Browser-Vorschau vor.';
                    return;
                }
                previewBox.classList.remove('hidden');
                const header = `<div class="detail-header-row" style="margin-bottom:8px;"><strong>Vorschau: ${escapeHtml(b.kennung)} – ${escapeHtml(b.name)}</strong><button type="button" id="btn-close-auskunft-preview" class="btn-secondary btn-small">Schließen</button></div>`;
                let media = '';
                if ((b.type || '').startsWith('image/')) {
                    media = `<img src="${b.dataUrl}" alt="${escapeHtml(b.name)}" style="max-width:100%; max-height:400px; border:1px solid #CCC;">`;
                } else if (b.type === 'application/pdf' || b.name.toLowerCase().endsWith('.pdf')) {
                    media = `<iframe src="${b.dataUrl}" style="width:100%; height:420px; border:1px solid #CCC;"></iframe>`;
                } else if ((b.type || '').startsWith('video/')) {
                    media = `<video src="${b.dataUrl}" controls style="max-width:100%; max-height:360px;"></video>`;
                } else if ((b.type || '').startsWith('audio/')) {
                    media = `<audio src="${b.dataUrl}" controls style="width:100%;"></audio>`;
                } else {
                    media = `<a href="${b.dataUrl}" download="${escapeHtml(b.name)}" class="btn-secondary btn-small">Datei herunterladen</a>`;
                }
                previewBox.innerHTML = header + media;
                document.getElementById('btn-close-auskunft-preview').addEventListener('click', () => {
                    previewBox.classList.add('hidden');
                    previewBox.innerHTML = '';
                });
            });
        });

        document.getElementById('form-auskunft-nachtrag').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const text = document.getElementById('auskunft-nachtrag-text').value.trim();
            const files = Array.from(document.getElementById('auskunft-nachtrag-files').files || []);
            if (!text && files.length === 0) return;

            const newBwms = [];
            for (const file of files) {
                const bwm = await readFileAsEvidence(file);
                bwmList.push(bwm);
                newBwms.push(bwm.kennung);
            }

            let entryText = text;
            if (newBwms.length > 0) {
                entryText = (entryText ? entryText + ' ' : '') + `[Beweismittel nachgereicht: ${newBwms.join(', ')}]`;
            }

            nachtraegeList.push({
                timestamp: getTimestampDE(),
                author: `${treffer.vorname} ${treffer.nachname} (Antragsteller/in)`,
                text: entryText
            });

            await AktenAPI.update(treffer.az, {
                beweismittel: bwmList,
                nachtraege: nachtraegeList
            });

            treffer.beweismittel = bwmList;
            treffer.nachtraege = nachtraegeList;
            renderAuskunftDetail(treffer);
        });
    }

    function getStatusHinweis(status) {
        switch (status) {
            case 'Eingegangen':
                return 'Ihr Vorgang ist bei der zuständigen Geschäftsstelle eingegangen und wartet auf Zuweisung an ein Dezernat.';
            case 'In staatsanwaltschaftlicher Prüfung':
                return 'Die Akte befindet sich derzeit in der rechtlichen Prüfung durch die Staatsanwaltschaft Berlin.';
            case 'Anklage erhoben':
                return 'Die Staatsanwaltschaft hat Anklage beim zuständigen Gericht erhoben.';
            case 'Beschluss erlassen':
                return 'In dieser Sache wurde ein gerichtlicher Beschluss erlassen. Die Zustellung erfolgt gesondert.';
            case 'Eingestellt':
                return 'Das Verfahren wurde gemäß den gesetzlichen Bestimmungen eingestellt.';
            default:
                return 'Vorgang in Bearbeitung.';
        }
    }

    // --- TAB 4: Internes Dienstportal ---
    const loginView = document.getElementById('intern-login-view');
    const dashboardView = document.getElementById('intern-dashboard-view');
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error');

    function applyLoggedInUI(user, permissions = ['login', 'akten', 'akten_edit', 'akten_delete', 'gesetze', 'logs', 'roles']) {
        isLoggedIn = true;
        loginError.classList.add('hidden');
        loginView.classList.add('hidden');
        dashboardView.classList.remove('hidden');
        document.getElementById('logged-user-display').textContent = user;

        const tabAkten = document.querySelector('.sub-tab[data-subtab="akten"]');
        const tabDocGen = document.querySelector('.sub-tab[data-subtab="docgen"]');
        const tabGesetze = document.querySelector('.sub-tab[data-subtab="gesetze-admin"]');
        const tabLogs = document.querySelector('.sub-tab[data-subtab="logs"]');
        const tabRoles = document.querySelector('.sub-tab[data-subtab="roles"]');

        tabAkten.classList.toggle('hidden', !permissions.includes('akten'));
        tabDocGen.classList.toggle('hidden', !permissions.includes('akten_edit'));
        tabGesetze.classList.toggle('hidden', !permissions.includes('gesetze'));
        tabLogs.classList.toggle('hidden', !permissions.includes('logs'));
        tabRoles.classList.toggle('hidden', !permissions.includes('roles'));

        // Feine Berechtigungen innerhalb der Aktenbearbeitung
        document.getElementById('btn-delete-akte').classList.toggle('hidden', !permissions.includes('akten_delete'));
        document.getElementById('btn-save-akte').classList.toggle('hidden', !permissions.includes('akten_edit'));
        document.getElementById('btn-print-doc').classList.toggle('hidden', !permissions.includes('akten_edit'));

        // Ersten erlaubten Sub-Tab aktivieren
        const firstAllowed = [
            permissions.includes('akten') ? tabAkten : null,
            permissions.includes('gesetze') ? tabGesetze : null,
            permissions.includes('logs') ? tabLogs : null
        ].find(Boolean);
        if (firstAllowed) firstAllowed.click();

        if (permissions.includes('akten')) renderInternTable();
        if (permissions.includes('gesetze')) renderGesetzeIntern();
    }

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const user = document.getElementById('login-user').value.trim();
        const pass = document.getElementById('login-pass').value;

        try {
            const res = await fetch('/api/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ user, pass })
            });
            if (res.ok) {
                const data = await res.json();
                sessionStorage.setItem('justiz_auth_user', data.user);
                applyLoggedInUI(data.user);
                logActivity('Anmeldung', 'Erfolgreich im Internen Dienstportal angemeldet.');
            } else {
                loginError.classList.remove('hidden');
            }
        } catch {
            loginError.classList.remove('hidden');
        }
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
        isLoggedIn = false;
        currentSelectedAz = null;
        sessionStorage.removeItem('justiz_auth_user');
        try { await fetch('/api/auth', { method: 'DELETE' }); } catch {}
        document.getElementById('intern-detail-panel').classList.add('hidden');
        dashboardView.classList.add('hidden');
        loginView.classList.remove('hidden');
        loginForm.reset();
    });

    async function restoreSessionAndTab() {
        try {
            const res = await fetch('/api/auth');
            if (res.ok) {
                const data = await res.json();
                if (data.authenticated) {
                    applyLoggedInUI(data.user, data.permissions);
                }
            }
        } catch {
            const localUser = sessionStorage.getItem('justiz_auth_user');
            if (localUser) applyLoggedInUI(localUser);
        }

        const rawHash = window.location.hash.replace('#', '');
        const [hashPath, hashQuery] = rawHash.split('?');
        const hashParts = hashPath.split('/');
        const hashTab = hashParts[0];
        if (hashTab === 'gesetze') {
            if (hashParts[1]) selectedPublicBookId = decodeURIComponent(hashParts[1]);
            if (hashParts[2]) selectedPublicLawId = Number(hashParts[2]);
        } else if (hashTab === 'intern') {
            if (hashParts[1]) sessionStorage.setItem('justiz_active_subtab', decodeURIComponent(hashParts[1]));
            if (hashParts[2]) sessionStorage.setItem('justiz_active_adminpanel', decodeURIComponent(hashParts[2]));
        }

        const savedSubTab = sessionStorage.getItem('justiz_active_subtab');
        if (savedSubTab) {
            const subBtn = document.querySelector(`.sub-tab[data-subtab="${savedSubTab}"]`);
            if (subBtn && !subBtn.classList.contains('hidden')) subBtn.click();
        }

        const savedAdminPanel = sessionStorage.getItem('justiz_active_adminpanel');
        if (savedAdminPanel) {
            const admBtn = document.querySelector(`.admin-subtab-btn[data-adminpanel="${savedAdminPanel}"]`);
            if (admBtn) admBtn.click();
        }

        const savedTab = (hashTab && document.getElementById(`tab-${hashTab}`))
            ? hashTab
            : sessionStorage.getItem('justiz_active_tab');
        if (savedTab && document.getElementById(`tab-${savedTab}`)) {
            switchTab(savedTab);
        }
        if (hashTab === 'auskunft' && hashQuery) {
            const params = new URLSearchParams(hashQuery);
            const qAz = params.get('az') || '';
            const qName = params.get('name') || '';
            const qId = params.get('id') || '';
            if (qAz) document.getElementById('auskunft-az').value = qAz;
            if (qName) document.getElementById('auskunft-nachname').value = qName;
            if (qId) pendingVerifyId = qId;
            if (qAz && qName) {
                auskunftForm.dispatchEvent(new Event('submit', { cancelable: true }));
            }
        }
    }

    restoreSessionAndTab();

    // Cookie-Hinweis-Banner
    const cookieBanner = document.getElementById('cookie-banner');
    if (localStorage.getItem('justiz_cookie_ok') === '1') {
        cookieBanner.classList.add('hidden');
    }
    document.getElementById('btn-accept-cookies').addEventListener('click', () => {
        localStorage.setItem('justiz_cookie_ok', '1');
        cookieBanner.classList.add('hidden');
    });

    document.getElementById('filter-status').addEventListener('change', renderInternTable);
    document.getElementById('filter-search').addEventListener('input', renderInternTable);

    function getStatusBadgeHtml(status) {
        let cls = 'status-eingegangen';
        if (status === 'In staatsanwaltschaftlicher Prüfung') cls = 'status-pruefung';
        else if (status === 'Anklage erhoben') cls = 'status-anklage';
        else if (status === 'Beschluss erlassen') cls = 'status-beschluss';
        else if (status === 'Eingestellt') cls = 'status-eingestellt';
        return `<span class="status-badge ${cls}">${escapeHtml(status)}</span>`;
    }

    async function renderInternTable() {
        const tbody = document.getElementById('intern-akten-tbody');
        const statusFilter = document.getElementById('filter-status').value;
        const searchFilter = document.getElementById('filter-search').value.trim().toLowerCase();

        const akten = await AktenAPI.getAll();
        const gefiltert = akten.filter(a => {
            const matchStatus = statusFilter === 'alle' || a.status === statusFilter;
            const matchSearch = !searchFilter ||
                a.az.toLowerCase().includes(searchFilter) ||
                a.nachname.toLowerCase().includes(searchFilter) ||
                a.behoerde.toLowerCase().includes(searchFilter) ||
                a.typ.toLowerCase().includes(searchFilter);
            return matchStatus && matchSearch;
        });

        document.getElementById('intern-akten-count').textContent = `${gefiltert.length} von ${akten.length} Vorgängen`;

        tbody.innerHTML = '';

        if (gefiltert.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">Keine passenden Akten gefunden.</td></tr>';
            return;
        }

        gefiltert.forEach(akte => {
            const tr = document.createElement('tr');
            if (akte.az === currentSelectedAz) tr.classList.add('active-row');
            tr.innerHTML = `
                <td class="mono-bold">${escapeHtml(akte.az)}</td>
                <td>${escapeHtml(akte.datum)}</td>
                <td>${escapeHtml(akte.vorname)} ${escapeHtml(akte.nachname)}<br><small>${escapeHtml(akte.behoerde)}</small></td>
                <td>${escapeHtml(akte.typ)}</td>
                <td>${getStatusBadgeHtml(akte.status)}</td>
                <td><button type="button" class="btn-secondary btn-small btn-open-akte" data-az="${escapeHtml(akte.az)}">Öffnen</button></td>
            `;
            tr.addEventListener('click', (e) => {
                if (e.target.closest('.btn-open-akte')) return;
                openAkteDetail(akte.az);
            });
            tbody.appendChild(tr);
        });

        document.querySelectorAll('.btn-open-akte').forEach(btn => {
            btn.addEventListener('click', () => openAkteDetail(btn.dataset.az));
        });
    }

    async function openAkteDetail(az) {
        const akten = await AktenAPI.getAll();
        const akte = akten.find(a => a.az === az);
        if (!akte) return;

        currentSelectedAz = az;
        document.getElementById('detail-az').textContent = akte.az;
        const kontaktInfo = akte.kontakt ? ` (${akte.kontakt})` : '';
        document.getElementById('detail-name').textContent = `${akte.vorname} ${akte.nachname}${kontaktInfo}`;
        document.getElementById('detail-behoerde').textContent = akte.behoerde;
        document.getElementById('detail-beteiligter').textContent = akte.beteiligter;
        document.getElementById('detail-sachverhalt').textContent = akte.sachverhalt;
        document.getElementById('detail-bearbeiter').value = akte.bearbeiter || '';
        document.getElementById('detail-paragraphen').value = akte.paragraphen || '';
        renderDetailParaBadges();

        let bwmList = [];
        try {
            bwmList = typeof akte.beweismittel === 'string'
                ? JSON.parse(akte.beweismittel)
                : (akte.beweismittel || []);
        } catch {
            bwmList = [];
        }
        const bwmEl = document.getElementById('detail-beweismittel');
        const previewBox = document.getElementById('bwm-preview-box');
        previewBox.classList.add('hidden');
        previewBox.innerHTML = '';

        if (bwmList.length === 0) {
            bwmEl.textContent = 'Keine Beweismittel beigefügt.';
        } else {
            bwmEl.innerHTML = '';
            bwmList.forEach((b, idx) => {
                const row = document.createElement('div');
                row.className = 'detail-header-row';
                row.style.padding = '4px 0';
                row.style.borderBottom = '1px solid #E5E5E5';
                const timeInfo = b.addedAt ? ` · <small>${escapeHtml(b.addedAt)}</small>` : '';
                row.innerHTML = `
                    <span><span class="mono-bold">${escapeHtml(b.kennung)}</span> – ${escapeHtml(b.name)} (${escapeHtml(b.size || '')})${timeInfo}</span>
                    <button type="button" class="btn-secondary btn-small btn-view-bwm" data-idx="${idx}">Ansehen</button>
                `;
                bwmEl.appendChild(row);
            });

            bwmEl.querySelectorAll('.btn-view-bwm').forEach(btn => {
                btn.addEventListener('click', () => {
                    const b = bwmList[Number(btn.dataset.idx)];
                    if (!b) return;
                    if (b.externalUrl) {
                        window.open(b.externalUrl, '_blank', 'noopener');
                        return;
                    }
                    previewBox.classList.remove('hidden');
                    if (!b.dataUrl) {
                        previewBox.innerHTML = `<p><strong>${escapeHtml(b.kennung)} (${escapeHtml(b.name)}):</strong> Für diese Datei ist keine direkte Browser-Vorschau gespeichert (nur bei neu hochgeladenen Dateien bis 10 MB verfügbar).</p>`;
                        return;
                    }
                    const header = `<div class="detail-header-row" style="margin-bottom:8px;"><strong>Vorschau: ${escapeHtml(b.kennung)} – ${escapeHtml(b.name)}</strong><button type="button" id="btn-close-preview" class="btn-secondary btn-small">Schließen</button></div>`;
                    let media = '';
                    if ((b.type || '').startsWith('image/')) {
                        media = `<img src="${b.dataUrl}" alt="${escapeHtml(b.name)}" style="max-width:100%; max-height:400px; border:1px solid #CCC;">`;
                    } else if (b.type === 'application/pdf' || b.name.toLowerCase().endsWith('.pdf')) {
                        media = `<iframe src="${b.dataUrl}" style="width:100%; height:420px; border:1px solid #CCC;"></iframe>`;
                    } else if ((b.type || '').startsWith('video/')) {
                        media = `<video src="${b.dataUrl}" controls style="max-width:100%; max-height:360px;"></video>`;
                    } else if ((b.type || '').startsWith('audio/')) {
                        media = `<audio src="${b.dataUrl}" controls style="width:100%;"></audio>`;
                    } else {
                        media = `<a href="${b.dataUrl}" download="${escapeHtml(b.name)}" class="btn-secondary btn-small">Datei herunterladen</a>`;
                    }
                    previewBox.innerHTML = header + media;
                    document.getElementById('btn-close-preview').addEventListener('click', () => {
                        previewBox.classList.add('hidden');
                        previewBox.innerHTML = '';
                    });
                });
            });
        }

        let nachtraegeList = [];
        try {
            nachtraegeList = typeof akte.nachtraege === 'string'
                ? JSON.parse(akte.nachtraege)
                : (akte.nachtraege || []);
        } catch {
            nachtraegeList = [];
        }
        const nachtraegeEl = document.getElementById('detail-nachtraege');
        if (nachtraegeList.length === 0) {
            nachtraegeEl.textContent = 'Keine Nachträge vorhanden.';
        } else {
            nachtraegeEl.innerHTML = nachtraegeList.map(n =>
                `<div style="padding: 6px 0; border-bottom: 1px solid #E5E5E5;"><strong>${escapeHtml(n.timestamp)}</strong> (${escapeHtml(n.author)}):<br>${escapeHtml(n.text)}</div>`
            ).join('');
        }

        document.getElementById('tab-count-bwm').textContent = `(${bwmList.length})`;
        document.getElementById('tab-count-hist').textContent = `(${nachtraegeList.length})`;
        populateDocFields(akte);
        document.getElementById('detail-status-select').value = akte.status;
        document.getElementById('detail-vermerk').value = akte.vermerk || '';
        document.getElementById('save-feedback').classList.add('hidden');

        const panel = document.getElementById('intern-detail-panel');
        panel.classList.remove('hidden');
        renderInternTable();
        panel.scrollIntoView({ behavior: 'smooth' });
    }

    document.getElementById('btn-assign-me').addEventListener('click', () => {
        const me = document.getElementById('logged-user-display').textContent || '';
        document.getElementById('detail-bearbeiter').value = me;
    });

    function renderDetailParaBadges() {
        const container = document.getElementById('detail-para-badges');
        const val = document.getElementById('detail-paragraphen').value || '';
        const refs = val.split(',').map(s => s.trim()).filter(Boolean);
        if (refs.length === 0) {
            container.innerHTML = '';
            return;
        }
        container.innerHTML = refs.map(r => `<a href="#gesetze" class="law-ref-link" data-ref="${escapeHtml(r)}">${escapeHtml(r)}</a>`).join(' ');
        container.querySelectorAll('.law-ref-link').forEach(link => {
            link.addEventListener('click', async (e) => {
                e.preventDefault();
                const ref = link.dataset.ref;
                const d = await GesetzeAPI.getAll();
                const targetBook = d.books.find(b => ref.toLowerCase().startsWith(b.short.toLowerCase() + ' '));
                if (targetBook) {
                    const targetLaw = d.laws.find(l => l.bookId === targetBook.id && `${targetBook.short} ${l.paragraph}`.toLowerCase() === ref.toLowerCase());
                    selectedPublicBookId = targetBook.id;
                    selectedPublicLawId = targetLaw ? targetLaw.id : null;
                    switchTab('gesetze');
                }
            });
        });
    }

    document.getElementById('detail-paragraphen').addEventListener('input', renderDetailParaBadges);

    document.getElementById('btn-copy-az').addEventListener('click', async () => {
        if (!currentSelectedAz) return;
        try {
            await navigator.clipboard.writeText(currentSelectedAz);
            const btn = document.getElementById('btn-copy-az');
            btn.textContent = 'Kopiert!';
            setTimeout(() => { btn.textContent = 'AZ kopieren'; }, 1500);
        } catch {}
    });

    document.getElementById('btn-close-detail').addEventListener('click', () => {
        currentSelectedAz = null;
        document.getElementById('intern-detail-panel').classList.add('hidden');
        renderInternTable();
    });

    function showConfirmModal(title, message) {
        return new Promise((resolve) => {
            const modal = document.getElementById('confirm-modal');
            document.getElementById('confirm-modal-title').textContent = title;
            document.getElementById('confirm-modal-text').textContent = message;
            modal.classList.remove('hidden');

            const okBtn = document.getElementById('confirm-modal-ok');
            const cancelBtn = document.getElementById('confirm-modal-cancel');

            function cleanup(result) {
                modal.classList.add('hidden');
                okBtn.removeEventListener('click', onOk);
                cancelBtn.removeEventListener('click', onCancel);
                resolve(result);
            }
            function onOk() { cleanup(true); }
            function onCancel() { cleanup(false); }

            okBtn.addEventListener('click', onOk);
            cancelBtn.addEventListener('click', onCancel);
        });
    }

    document.getElementById('btn-delete-akte').addEventListener('click', async () => {
        if (!currentSelectedAz) return;
        const ok = await showConfirmModal(
            'Akte unwiderruflich löschen',
            `Möchten Sie den Vorgang ${currentSelectedAz} inklusive aller Beweismittel und Nachträge wirklich unwiderruflich löschen?`
        );
        if (!ok) return;
        await AktenAPI.remove(currentSelectedAz);
        logActivity('Akte gelöscht', `Vorgang ${currentSelectedAz} wurde gelöscht.`);
        currentSelectedAz = null;
        document.getElementById('intern-detail-panel').classList.add('hidden');
        renderInternTable();
        updateStats();
    });

    document.getElementById('btn-toggle-new-akte').addEventListener('click', () => {
        const panel = document.getElementById('intern-new-akte-panel');
        panel.classList.toggle('hidden');
        if (!panel.classList.contains('hidden')) {
            const bearbeiterInput = document.getElementById('intern-new-bearbeiter');
            if (!bearbeiterInput.value) {
                bearbeiterInput.value = document.getElementById('logged-user-display').textContent || '';
            }
        }
    });

    document.getElementById('btn-close-new-akte').addEventListener('click', () => {
        document.getElementById('intern-new-akte-panel').classList.add('hidden');
    });

    document.getElementById('form-intern-new-akte').addEventListener('submit', async (e) => {
        e.preventDefault();
        const typ = document.getElementById('intern-new-typ').value;
        const status = document.getElementById('intern-new-status').value;
        const nameRaw = document.getElementById('intern-new-name').value.trim();
        const beteiligter = document.getElementById('intern-new-beteiligter').value.trim();
        const kontakt = document.getElementById('intern-new-kontakt').value.trim();
        const bearbeiter = document.getElementById('intern-new-bearbeiter').value.trim();
        const paragraphen = document.getElementById('intern-new-paragraphen').value.trim();
        const customAz = document.getElementById('intern-new-az').value.trim();
        const sachverhalt = document.getElementById('intern-new-sachverhalt').value.trim();

        const parts = nameRaw.split(' ');
        const vorname = parts.length > 1 ? parts.slice(0, -1).join(' ') : 'Dienststelle';
        const nachname = parts[parts.length - 1];
        const az = customAz || AktenAPI.generateAktenzeichen(typ);
        const heute = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const author = document.getElementById('logged-user-display').textContent || 'Dienststelle';

        await AktenAPI.create({
            az,
            datum: heute,
            typ,
            vorname,
            nachname,
            kontakt,
            behoerde: 'Internes Dienstportal (SenJustV)',
            beteiligter,
            sachverhalt,
            status,
            bearbeiter,
            paragraphen,
            vermerk: `Direkt eröffnet durch ${author}.`,
            beweismittel: [],
            nachtraege: [{
                timestamp: getTimestampDE(),
                author,
                text: `Akte direkt im Dienstportal eröffnet (Status: ${status}).`
            }]
        });

        logActivity('Akte eröffnet', `Neue Akte ${az} direkt im Dienstportal angelegt.`);

        e.target.reset();
        document.getElementById('intern-new-akte-panel').classList.add('hidden');
        renderInternTable();
        updateStats();
        openAkteDetail(az);
    });

    document.getElementById('btn-save-akte').addEventListener('click', async () => {
        if (!currentSelectedAz) return;
        const status = document.getElementById('detail-status-select').value;
        const vermerk = document.getElementById('detail-vermerk').value;
        const bearbeiter = document.getElementById('detail-bearbeiter').value.trim();
        const paragraphen = document.getElementById('detail-paragraphen').value.trim();

        const akten = await AktenAPI.getAll();
        const akte = akten.find(a => a.az === currentSelectedAz);
        const patch = { status, vermerk, bearbeiter, paragraphen };

        if (akte && akte.status !== status) {
            let nachtraegeList = [];
            try {
                nachtraegeList = typeof akte.nachtraege === 'string'
                    ? JSON.parse(akte.nachtraege)
                    : (akte.nachtraege || []);
            } catch { nachtraegeList = []; }

            const author = document.getElementById('logged-user-display').textContent || 'Dienststelle';
            nachtraegeList.push({
                timestamp: getTimestampDE(),
                author,
                text: `[Status geändert: ${akte.status} → ${status}]`
            });
            patch.nachtraege = nachtraegeList;
        }

        await AktenAPI.update(currentSelectedAz, patch);
        logActivity('Akte bearbeitet', `Vorgang ${currentSelectedAz} aktualisiert (Status: ${status}).`);
        document.getElementById('save-feedback').classList.remove('hidden');
        renderInternTable();
        updateStats();
        if (patch.nachtraege) openAkteDetail(currentSelectedAz);
    });

    document.getElementById('form-add-nachtrag').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentSelectedAz) return;

        const text = document.getElementById('nachtrag-text').value.trim();
        const files = Array.from(document.getElementById('nachtrag-files').files || []);
        if (!text && files.length === 0) return;

        const akten = await AktenAPI.getAll();
        const akte = akten.find(a => a.az === currentSelectedAz);
        if (!akte) return;

        let bwmList = [];
        try {
            bwmList = typeof akte.beweismittel === 'string'
                ? JSON.parse(akte.beweismittel)
                : (akte.beweismittel || []);
        } catch { bwmList = []; }

        let nachtraegeList = [];
        try {
            nachtraegeList = typeof akte.nachtraege === 'string'
                ? JSON.parse(akte.nachtraege)
                : (akte.nachtraege || []);
        } catch { nachtraegeList = []; }

        const newBwms = [];
        for (const file of files) {
            const bwm = await readFileAsEvidence(file);
            bwmList.push(bwm);
            newBwms.push(bwm.kennung);
        }

        const timestamp = getTimestampDE();
        const author = document.getElementById('logged-user-display').textContent || 'Dienststelle';
        let entryText = text;
        if (newBwms.length > 0) {
            entryText = (entryText ? entryText + ' ' : '') + `[Beweismittel hinzugefügt: ${newBwms.join(', ')}]`;
        }

        nachtraegeList.push({
            timestamp,
            author,
            text: entryText
        });

        await AktenAPI.update(currentSelectedAz, {
            beweismittel: bwmList,
            nachtraege: nachtraegeList
        });

        e.target.reset();
        openAkteDetail(currentSelectedAz);
    });

    function populateDocFields(akte) {
        if (!akte) return;
        const docType = document.getElementById('doc-type-select').value;
        const customBox = document.getElementById('doc-custom-fields');
        const signerInp = document.getElementById('doc-signer-input');
        const targetInp = document.getElementById('doc-target-input');
        const extraInp = document.getElementById('doc-extra-input');
        const lblExtra = document.getElementById('lbl-doc-extra');
        const bodyInp = document.getElementById('doc-body-input');

        const hbBox = document.getElementById('doc-hb-reasons');
        if (hbBox) hbBox.classList.toggle('hidden', docType !== 'Haftbefehl');

        if (docType === 'Ermittlungsakte') {
            customBox.classList.add('hidden');
            signerInp.value = akte.bearbeiter || 'Staatsanwaltschaft Berlin / Geschäftsstelle';
            return;
        }

        customBox.classList.remove('hidden');
        targetInp.value = akte.beteiligter || `${akte.vorname} ${akte.nachname}`;
        bodyInp.value = akte.sachverhalt || '';

        if (docType === 'Haftbefehl') {
            signerInp.value = akte.bearbeiter || 'Richter/in am Amtsgericht Tiergarten';
            lblExtra.textContent = 'Haftgrund (§ 112 StPO):';
            extraInp.value = 'Fluchtgefahr (§ 112 Abs. 2 Nr. 2 StPO)';
        } else if (docType === 'Durchsuchungsbeschluss') {
            signerInp.value = akte.bearbeiter || 'Ermittlungsrichter/in am Amtsgericht Tiergarten';
            lblExtra.textContent = 'Durchsuchungsobjekt / Anschrift:';
            extraInp.value = 'Wohn- und Geschäftsräume sowie mitgeführte Fahrzeuge';
        } else if (docType === 'Strafbefehl') {
            signerInp.value = akte.bearbeiter || 'Richter/in am Amtsgericht Tiergarten';
            lblExtra.textContent = 'Festgesetzte Geldstrafe / Rechtsfolge:';
            extraInp.value = '30 Tagessätze zu je 50,00 EUR (1.500,00 EUR)';
        } else if (docType === 'Urteil') {
            signerInp.value = akte.bearbeiter || 'Vorsitzende/r Richter/in am Amtsgericht Tiergarten';
            lblExtra.textContent = 'Urteilsformel / Tenor (Strafmaß / Freispruch):';
            extraInp.value = 'Der/Die Angeklagte wird wegen ... zu einer Freiheitsstrafe / Geldstrafe von ... verurteilt.';
            bodyInp.value = akte.sachverhalt || '';
        } else if (docType === 'Einstellungsverfügung') {
            signerInp.value = akte.bearbeiter || 'Staatsanwalt/-anwältin – Staatsanwaltschaft Berlin';
            lblExtra.textContent = 'Angewandte Paragraphen / Vorwurf:';
            extraInp.value = akte.paragraphen || 'des bekannten Tatvorwurfs';
            bodyInp.value = akte.vermerk || 'Die Ermittlungen haben keinen hinreichenden Tatverdacht für die Erhebung der öffentlichen Klage ergeben.';
        } else {
            signerInp.value = 'Präsident/in des Amtsgerichts Tiergarten (Schöffengeschäftsstelle)';
            targetInp.value = `${akte.vorname} ${akte.nachname}`;
            lblExtra.textContent = 'Sitzungssaal / Terminhinweis:';
            extraInp.value = 'Amtsgericht Tiergarten – Ladung erfolgt gesondert';
        }
    }

    document.getElementById('doc-type-select').addEventListener('change', async () => {
        if (!currentSelectedAz) return;
        const akten = await AktenAPI.getAll();
        const akte = akten.find(a => a.az === currentSelectedAz);
        populateDocFields(akte);
    });

    // --- Amtlicher Dokumenten-Generator (PDF / Print) ---
    document.getElementById('btn-print-doc').addEventListener('click', async () => {
        if (!currentSelectedAz) return;
        const akten = await AktenAPI.getAll();
        const akte = akten.find(a => a.az === currentSelectedAz);
        if (!akte) return;

        const docType = document.getElementById('doc-type-select').value;
        const heute = new Date().toLocaleDateString('de-DE', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        });

        document.getElementById('print-az').textContent = akte.az;
        document.getElementById('print-datum').textContent = heute;
        document.getElementById('print-doc-title').textContent = docType === 'Ermittlungsakte'
            ? 'AMTLICHE ERMITTLUNGSAKTE'
            : docType.toUpperCase();

        const bodyEl = document.getElementById('print-doc-body');
        const signerEl = document.getElementById('print-signer');

        const customSigner = document.getElementById('doc-signer-input').value.trim();
        const customTarget = document.getElementById('doc-target-input').value.trim() || akte.beteiligter;
        const customExtra = document.getElementById('doc-extra-input').value.trim();
        const customBody = document.getElementById('doc-body-input').value.trim() || akte.sachverhalt;

        if (docType === 'Ermittlungsakte') {
            signerEl.textContent = customSigner || 'Staatsanwaltschaft Berlin / Geschäftsstelle';

            let bwmList = [];
            try {
                bwmList = typeof akte.beweismittel === 'string'
                    ? JSON.parse(akte.beweismittel)
                    : (akte.beweismittel || []);
            } catch { bwmList = []; }

            let nachtraegeList = [];
            try {
                nachtraegeList = typeof akte.nachtraege === 'string'
                    ? JSON.parse(akte.nachtraege)
                    : (akte.nachtraege || []);
            } catch { nachtraegeList = []; }

            const bwmRows = bwmList.length === 0
                ? '<tr><td colspan="4" style="padding: 8px; border: 1px solid #999;">Keine Beweismittel hinterlegt.</td></tr>'
                : bwmList.map(b => {
                    const viewUrl = b.externalUrl
                        ? b.externalUrl
                        : `${window.location.origin}/api/beweismittel?az=${encodeURIComponent(akte.az)}&kennung=${encodeURIComponent(b.kennung)}`;
                    const linkHtml = (b.dataUrl || b.externalUrl)
                        ? `<a href="${escapeHtml(viewUrl)}" target="_blank" style="color:#003366; text-decoration:underline;">${escapeHtml(b.name)}</a>`
                        : escapeHtml(b.name);
                    return `
                    <tr>
                        <td style="border:1px solid #999; padding:6px 8px; white-space:nowrap; font-family:monospace; font-weight:bold;">${escapeHtml(b.kennung)}</td>
                        <td style="border:1px solid #999; padding:6px 8px;">${linkHtml}</td>
                        <td style="border:1px solid #999; padding:6px 8px; white-space:nowrap;">${escapeHtml(b.size || '')}</td>
                        <td style="border:1px solid #999; padding:6px 8px; white-space:nowrap;">${escapeHtml(b.addedAt || akte.datum)}</td>
                    </tr>
                `;
                }).join('');

            const bwmImageItems = bwmList.filter(b => b.dataUrl && (b.type || '').startsWith('image/'));
            const bwmAnnexHtml = bwmImageItems.length === 0 ? '' : `
                <div class="print-annex-section">
                    <h3 style="border-bottom: 2px solid #000; padding-bottom: 4px; margin-top: 0;">Anlagen – Bild-Beweismittel (${bwmImageItems.length})</h3>
                    ${bwmImageItems.map((b, idx) => `
                        <div class="print-annex-item">
                            <p style="margin: 0 0 8px 0; font-size: 10.5pt;">
                                <strong>Anlage ${idx + 1} – ${escapeHtml(b.kennung)}</strong> · ${escapeHtml(b.name)}
                                <span style="color:#555; font-size:9.5pt;">(Erfasst am ${escapeHtml(b.addedAt || akte.datum)})</span>
                            </p>
                            <img src="${b.dataUrl}" style="max-width: 100%; max-height: 360px; border: 1px solid #333; display: block; margin: 0 auto;">
                        </div>
                    `).join('')}
                </div>
            `;

            const eAkteId = generateEAkteId(akte.az, akte.datum);
            const qrBoxHtml = buildPrintQrBoxHtml(akte.az, akte.nachname, akte.datum);
            const stampHtml = buildPrintStampHtml(akte.status || 'EINGEGANGEN', akte.datum);

            const nachtraegeHtml = nachtraegeList.length === 0
                ? '<p style="color:#555; font-style:italic;">Keine weiteren Ermittlungsnachträge vorhanden.</p>'
                : nachtraegeList.map(n => `
                    <div style="border-left: 3px solid #000; padding: 6px 12px; margin-bottom: 10px; background: #F9F9F9;">
                        <strong>${escapeHtml(n.timestamp)}</strong> – <em>${escapeHtml(n.author)}</em><br>
                        <span>${escapeHtml(n.text)}</span>
                    </div>
                `).join('');

            bodyEl.innerHTML = `
                <div style="page-break-after: always; border: 2px solid #000; padding: 24px 26px; margin-top: 6px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom: 20px; gap: 12px;">
                        <span style="border: 2px solid #CC0000; color: #CC0000; padding: 4px 10px; font-weight: bold; font-size: 9.5pt; letter-spacing: 1px;">AMTLICHE AKTE · NUR FÜR DEN DIENSTGEBRAUCH</span>
                        ${stampHtml}
                    </div>

                    <table style="width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 10.5pt;">
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2; width:36%;">Aktenzeichen</th><td style="padding:7px 8px; border:1px solid #999;"><strong>${escapeHtml(akte.az)}</strong></td></tr>
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2;">Vorgangsart</th><td style="padding:7px 8px; border:1px solid #999;">${escapeHtml(akte.typ)}</td></tr>
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2;">Eingangsdatum</th><td style="padding:7px 8px; border:1px solid #999;">${escapeHtml(akte.datum)}</td></tr>
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2;">Aktueller Status</th><td style="padding:7px 8px; border:1px solid #999;"><strong>${escapeHtml(akte.status)}</strong></td></tr>
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2;">Antragsteller / Dienststelle</th><td style="padding:7px 8px; border:1px solid #999;">${escapeHtml(akte.vorname)} ${escapeHtml(akte.nachname)} (${escapeHtml(akte.behoerde)})</td></tr>
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2;">Betroffene Person</th><td style="padding:7px 8px; border:1px solid #999;">${escapeHtml(akte.beteiligter)}</td></tr>
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2;">Zuständiger Sachbearbeiter</th><td style="padding:7px 8px; border:1px solid #999;">${escapeHtml(akte.bearbeiter || 'Nicht zugewiesen')}</td></tr>
                        <tr><th style="text-align:left; padding:7px 8px; border:1px solid #999; background:#F2F2F2;">Angewandte Paragraphen</th><td style="padding:7px 8px; border:1px solid #999;">${escapeHtml(akte.paragraphen || 'Keine Angabe')}</td></tr>
                    </table>

                    <div style="border-top: 2px solid #000; padding-top: 12px;">
                        <p style="margin: 0 0 6px 0;"><strong>Aktenverzeichnis:</strong></p>
                        <ol style="margin: 0; padding-left: 20px; line-height: 1.7;">
                            <li>Sachverhalt &amp; Tatvorwurf</li>
                            <li>Beweismittel-Verzeichnis (${bwmList.length} ${bwmList.length === 1 ? 'Anlage' : 'Anlagen'})</li>
                            <li>Chronologie der Ermittlungsnachträge (${nachtraegeList.length} ${nachtraegeList.length === 1 ? 'Eintrag' : 'Einträge'})</li>
                            <li>Interner Vermerk / Verfügung</li>
                            ${bwmImageItems.length > 0 ? `<li>Bild-Beweismittel (Anlagen ${bwmImageItems.length === 1 ? '1' : `1–${bwmImageItems.length}`})</li>` : ''}
                        </ol>
                    </div>

                    ${qrBoxHtml}
                </div>

                <h3 style="border-bottom: 2px solid #000; padding-bottom: 4px; margin-top: 0;">1. Sachverhalt &amp; Tatvorwurf</h3>
                <div style="border: 1px solid #999; padding: 12px; background: #FAFAFA; white-space: pre-wrap; margin-bottom: 22px;">${escapeHtml(akte.sachverhalt)}</div>

                <h3 style="border-bottom: 2px solid #000; padding-bottom: 4px;">2. Beweismittel-Verzeichnis</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 10pt; margin-bottom: 22px;">
                    <thead>
                        <tr style="background: #E9ECEF;">
                            <th style="border:1px solid #999; padding:6px 8px; text-align:left;">Kennung</th>
                            <th style="border:1px solid #999; padding:6px 8px; text-align:left;">Bezeichnung / Datei</th>
                            <th style="border:1px solid #999; padding:6px 8px; text-align:left;">Größe</th>
                            <th style="border:1px solid #999; padding:6px 8px; text-align:left;">Erfasst am</th>
                        </tr>
                    </thead>
                    <tbody>${bwmRows}</tbody>
                </table>

                <h3 style="border-bottom: 2px solid #000; padding-bottom: 4px;">3. Chronologie der Ermittlungsnachträge &amp; Aussagen</h3>
                <div style="margin-bottom: 22px;">${nachtraegeHtml}</div>

                <h3 style="border-bottom: 2px solid #000; padding-bottom: 4px;">4. Interner Vermerk / Verfügung</h3>
                <div style="border: 1px solid #999; padding: 12px; background: #FAFAFA; white-space: pre-wrap;">${escapeHtml(akte.vermerk || 'Kein Vermerk hinterlegt.')}</div>
                ${bwmAnnexHtml}
            `;
        } else if (docType === 'Haftbefehl') {
            signerEl.textContent = customSigner || 'Richter/in am Amtsgericht Tiergarten';
            const checkedReasons = Array.from(document.querySelectorAll('.hb-reason-cb:checked')).map(cb => cb.value);
            bodyEl.innerHTML = buildOfficialDocHtml('Haftbefehl', {
                az: akte.az,
                datum: heute,
                target: customTarget,
                laws: akte.paragraphen || '',
                extra: customExtra,
                reasons: checkedReasons.length > 0 ? checkedReasons : [customExtra || 'Fluchtgefahr (§ 112 Abs. 2 Nr. 2 StPO)'],
                body: customBody,
                nachname: akte.nachname
            });
        } else if (docType === 'Durchsuchungsbeschluss') {
            signerEl.textContent = customSigner || 'Ermittlungsrichter/in am Amtsgericht Tiergarten';
            bodyEl.innerHTML = buildOfficialDocHtml('Durchsuchungsbeschluss', {
                az: akte.az,
                datum: heute,
                target: customTarget,
                laws: akte.paragraphen || '',
                extra: customExtra,
                body: customBody,
                nachname: akte.nachname
            });
        } else if (docType === 'Strafbefehl') {
            signerEl.textContent = customSigner || 'Richter/in am Amtsgericht Tiergarten';
            bodyEl.innerHTML = buildOfficialDocHtml('Strafbefehl', {
                az: akte.az,
                datum: heute,
                target: customTarget,
                laws: akte.paragraphen || '',
                extra: customExtra,
                body: customBody,
                nachname: akte.nachname
            });
        } else if (docType === 'Urteil') {
            signerEl.textContent = customSigner || 'Vorsitzende/r Richter/in am Amtsgericht Tiergarten';
            bodyEl.innerHTML = buildOfficialDocHtml('Urteil', {
                az: akte.az,
                datum: heute,
                target: customTarget,
                laws: akte.paragraphen || '',
                extra: customExtra,
                body: customBody,
                nachname: akte.nachname
            });
        } else if (docType === 'Einstellungsverfügung') {
            signerEl.textContent = customSigner || akte.bearbeiter || 'Staatsanwalt/-anwältin – Staatsanwaltschaft Berlin';
            bodyEl.innerHTML = buildOfficialDocHtml('Einstellungsverfügung', {
                az: akte.az,
                datum: heute,
                target: customTarget,
                laws: customExtra || akte.paragraphen || '',
                body: customBody,
                nachname: akte.nachname
            });
        } else {
            signerEl.textContent = customSigner || 'Präsident/in des Amtsgerichts Tiergarten (Schöffengeschäftsstelle)';
            bodyEl.innerHTML = buildOfficialDocHtml('Schöffen-Ladung', {
                az: akte.az,
                datum: heute,
                target: customTarget,
                extra: customExtra,
                body: customBody,
                nachname: akte.nachname
            });
        }

        triggerOfficialPrint(akte.az, akte.datum);
    });

    const btnDocDiscord = document.getElementById('btn-doc-discord');
    if (btnDocDiscord) {
        btnDocDiscord.addEventListener('click', async () => {
            if (!currentSelectedAz) return;
            const akten = await AktenAPI.getAll();
            const akte = akten.find(a => a.az === currentSelectedAz);
            if (!akte) return;

            const docType = document.getElementById('doc-type-select').value;
            const target = document.getElementById('doc-target-input').value.trim() || akte.beteiligter;
            const signer = document.getElementById('doc-signer-input').value.trim() || akte.bearbeiter || 'Justiz Berlin';
            const extra = document.getElementById('doc-extra-input').value.trim();
            const eAkteId = generateEAkteId(akte.az, akte.datum);
            const params = new URLSearchParams({ az: akte.az, name: akte.nachname, id: eAkteId });
            const verifyUrl = `${window.location.origin}/#auskunft?${params.toString()}`;

            const msgEl = document.getElementById('doc-discord-msg');
            btnDocDiscord.disabled = true;
            try {
                const res = await fetch('/api/beschluss-webhook', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ docType, az: akte.az, target, extra, signer, verifyUrl })
                });
                if (res.ok) {
                    logActivity('Beschluss an Discord', `${docType} (Az. ${akte.az}) per Webhook an Discord übermittelt.`);
                    if (msgEl) {
                        msgEl.textContent = '✓ An Discord übermittelt';
                        msgEl.classList.remove('hidden');
                        setTimeout(() => msgEl.classList.add('hidden'), 3000);
                    }
                } else {
                    const err = await res.json().catch(() => ({}));
                    alert(err.error || 'Discord-Versand fehlgeschlagen.');
                }
            } finally {
                btnDocDiscord.disabled = false;
            }
        });
    }

    // --- Gesetzessammlung (Öffentlich & Intern) ---
    const gesetzeFilterBook = document.getElementById('gesetze-filter-book');
    const gesetzeFilterSearch = document.getElementById('gesetze-filter-search');
    let selectedPublicBookId = null;
    let selectedPublicLawId = null;

    gesetzeFilterBook.addEventListener('change', () => {
        selectedPublicBookId = gesetzeFilterBook.value === 'alle' ? null : gesetzeFilterBook.value;
        selectedPublicLawId = null;
        renderGesetzePublic();
    });
    gesetzeFilterSearch.addEventListener('input', renderGesetzePublic);

    async function renderGesetzePublic() {
        syncUrlHash('gesetze');
        const data = await GesetzeAPI.getAll();
        const search = gesetzeFilterSearch.value.trim().toLowerCase();

        // Dropdown aktualisieren
        gesetzeFilterBook.innerHTML = '<option value="alle">Alle Gesetzbücher (Übersicht)</option>';
        data.books.forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.id;
            opt.textContent = b.title;
            if (b.id === selectedPublicBookId) opt.selected = true;
            gesetzeFilterBook.appendChild(opt);
        });

        const container = document.getElementById('gesetze-public-list');
        container.innerHTML = '';

        // Ansicht 1: Bücher-Übersicht (wenn kein Buch ausgewählt und keine Suche aktiv)
        if (!selectedPublicBookId && !search) {
            const totalLaws = data.laws.length;
            const strip = document.createElement('div');
            strip.className = 'law-stats-strip';
            strip.innerHTML = `
                <span><strong>${data.books.length}</strong> ${data.books.length === 1 ? 'Gesetzbuch' : 'Gesetzbücher'}</span>
                <span><strong>${totalLaws}</strong> ${totalLaws === 1 ? 'Vorschrift' : 'Vorschriften'} insgesamt</span>
                <span>Amtliche konsolidierte Fassung · Land Berlin</span>
            `;
            container.appendChild(strip);

            const grid = document.createElement('div');
            grid.className = 'law-books-grid';

            const accentPalette = ['#B81D24', '#1E5AA8', '#2E7D32', '#9A6700', '#6A3D9A', '#00695C'];

            data.books.forEach((book, idx) => {
                const bookLaws = data.laws.filter(l => l.bookId === book.id);
                const count = bookLaws.length;
                const sections = new Set(bookLaws.map(l => (l.section || '').trim()).filter(Boolean));
                const latestUpdate = bookLaws.map(l => l.updatedAt || '').filter(Boolean).sort().pop() || '';
                const previewChips = bookLaws.slice(0, 3).map(l =>
                    `<span class="law-book-chip">${escapeHtml(l.paragraph)} ${escapeHtml((l.title || '').slice(0, 22))}${(l.title || '').length > 22 ? '…' : ''}</span>`
                ).join('');
                const accent = accentPalette[idx % accentPalette.length];

                const card = document.createElement('div');
                card.className = 'law-book-card';
                card.style.setProperty('--book-accent', accent);
                card.dataset.bookId = book.id;
                card.innerHTML = `
                    <div class="law-book-watermark">§</div>
                    <div>
                        <div class="law-book-top">
                            <span class="law-book-badge">${escapeHtml(book.short)}</span>
                            <span class="law-book-date">${latestUpdate ? `Stand: ${escapeHtml(latestUpdate)}` : 'Amtliche Fassung'}</span>
                        </div>
                        <h4 class="law-book-title">${escapeHtml(book.title)}</h4>
                        <p class="law-book-meta">
                            ${count} ${count === 1 ? 'Vorschrift' : 'Vorschriften'}${sections.size > 0 ? ` · ${sections.size} ${sections.size === 1 ? 'Abschnitt' : 'Abschnitte'}` : ''}
                        </p>
                        ${previewChips ? `<div class="law-book-chips">${previewChips}</div>` : ''}
                    </div>
                    <div class="law-book-footer">
                        <span class="law-book-cta">Gesetzbuch öffnen <span>→</span></span>
                    </div>
                `;
                card.addEventListener('click', () => {
                    selectedPublicBookId = book.id;
                    renderGesetzePublic();
                });
                grid.appendChild(card);
            });

            container.appendChild(grid);
            return;
        }

        // Ansicht 2: Einzelnes Gesetzbuch oder Suchergebnisse
        if (selectedPublicBookId) {
            const backBar = document.createElement('div');
            backBar.className = 'mb-20';
            backBar.innerHTML = `<button type="button" id="btn-back-books" class="btn-secondary btn-small">&larr; Zurück zur Übersicht aller Gesetzbücher</button>`;
            container.appendChild(backBar);

            document.getElementById('btn-back-books').addEventListener('click', () => {
                selectedPublicBookId = null;
                gesetzeFilterSearch.value = '';
                renderGesetzePublic();
            });
        }

        const booksToShow = selectedPublicBookId
            ? data.books.filter(b => b.id === selectedPublicBookId)
            : data.books;

        let anyShown = false;

        booksToShow.forEach(book => {
            const laws = data.laws.filter(l => {
                if (l.bookId !== book.id) return false;
                if (!search) return true;
                return l.paragraph.toLowerCase().includes(search) ||
                    l.title.toLowerCase().includes(search) ||
                    l.text.toLowerCase().includes(search);
            }).sort((a, b) => a.paragraph.localeCompare(b.paragraph, 'de', { numeric: true }));

            if (laws.length === 0) return;
            anyShown = true;

            const section = document.createElement('div');
            section.className = 'mb-20';
            section.innerHTML = `<h3 class="section-heading">${escapeHtml(book.title)}</h3>`;

            const layout = document.createElement('div');
            layout.className = 'law-reader-layout';

            // Linke Spalte: Inhaltsverzeichnis (mit aufklappbaren Abschnitten)
            const toc = document.createElement('aside');
            toc.className = 'law-toc';
            toc.innerHTML = `<h4 class="law-toc-title">Inhaltsverzeichnis (${escapeHtml(book.short)})</h4><div class="toc-container"></div>`;
            const tocContainer = toc.querySelector('.toc-container');

            // Aktiven Paragraphen bestimmen (Standard: erster Paragraph)
            let activeIdx = laws.findIndex(l => l.id === selectedPublicLawId);
            if (activeIdx === -1) {
                activeIdx = 0;
                selectedPublicLawId = laws[0].id;
            }
            const activeLaw = laws[activeIdx];

            const noSectionLaws = laws.filter(l => !l.section);
            if (noSectionLaws.length > 0) {
                const ul = document.createElement('ul');
                ul.className = 'law-toc-list';
                noSectionLaws.forEach(law => {
                    const isActive = law.id === activeLaw.id;
                    const li = document.createElement('li');
                    li.innerHTML = `<a href="#law-${law.id}" class="toc-jump${isActive ? ' active' : ''}" data-law-id="${law.id}"><strong>${escapeHtml(law.paragraph)}</strong> ${escapeHtml(law.title)}</a>`;
                    ul.appendChild(li);
                });
                tocContainer.appendChild(ul);
            }

            const sections = [...new Set(laws.map(l => l.section).filter(Boolean))];
            sections.forEach(secName => {
                const secLaws = laws.filter(l => l.section === secName);
                const details = document.createElement('details');
                details.className = 'toc-section';
                details.open = true;
                details.innerHTML = `<summary>${escapeHtml(secName)}</summary><ul class="law-toc-list"></ul>`;
                const ul = details.querySelector('.law-toc-list');
                secLaws.forEach(law => {
                    const isActive = law.id === activeLaw.id;
                    const li = document.createElement('li');
                    li.innerHTML = `<a href="#law-${law.id}" class="toc-jump${isActive ? ' active' : ''}" data-law-id="${law.id}"><strong>${escapeHtml(law.paragraph)}</strong> ${escapeHtml(law.title)}</a>`;
                    ul.appendChild(li);
                });
                tocContainer.appendChild(details);
            });

            // Rechte Spalte: Einzelne Gesetzes-Seite
            const contentArea = document.createElement('div');
            contentArea.className = 'law-content-area';

            const prevLaw = activeIdx > 0 ? laws[activeIdx - 1] : null;
            const nextLaw = activeIdx < laws.length - 1 ? laws[activeIdx + 1] : null;

            contentArea.innerHTML = `
                <article class="law-article" style="border-bottom: none; padding: 0;">
                    <div class="law-article-header">
                        <h4 class="law-article-title" style="font-size: 20px;">${escapeHtml(activeLaw.paragraph)} ${escapeHtml(activeLaw.title)}</h4>
                        <span class="law-article-meta">Stand: ${escapeHtml(activeLaw.updatedAt || 'Initial')}</span>
                    </div>
                    <div class="law-text-formatted" style="margin-top: 14px;">${formatLawTextHtml(activeLaw.text)}</div>
                </article>
                <div class="law-pagination">
                    <div>${prevLaw ? `<button type="button" class="btn-secondary btn-small btn-law-nav" data-law-id="${prevLaw.id}">&larr; ${escapeHtml(prevLaw.paragraph)}</button>` : ''}</div>
                    <span class="demo-hint" style="margin: 0;">Paragraph ${activeIdx + 1} von ${laws.length}</span>
                    <div>${nextLaw ? `<button type="button" class="btn-secondary btn-small btn-law-nav" data-law-id="${nextLaw.id}">${escapeHtml(nextLaw.paragraph)} &rarr;</button>` : ''}</div>
                </div>
            `;

            layout.appendChild(toc);
            layout.appendChild(contentArea);
            section.appendChild(layout);
            container.appendChild(section);
        });

        container.querySelectorAll('.toc-jump, .btn-law-nav').forEach(el => {
            el.addEventListener('click', (e) => {
                e.preventDefault();
                selectedPublicLawId = Number(el.dataset.lawId);
                renderGesetzePublic();
            });
        });

        container.querySelectorAll('.law-ref-link').forEach(link => {
            link.addEventListener('click', async (e) => {
                e.preventDefault();
                const ref = link.dataset.ref;
                const d = await GesetzeAPI.getAll();
                const targetBook = d.books.find(b => ref.startsWith(b.short + ' '));
                if (targetBook) {
                    const targetLaw = d.laws.find(l => l.bookId === targetBook.id && `${targetBook.short} ${l.paragraph}` === ref);
                    selectedPublicBookId = targetBook.id;
                    selectedPublicLawId = targetLaw ? targetLaw.id : null;
                    gesetzeFilterSearch.value = '';
                    await renderGesetzePublic();
                }
            });
        });

        if (!anyShown) {
            const emptyBox = document.createElement('div');
            emptyBox.className = 'notice-box mt-10';
            emptyBox.textContent = 'Keine passenden Vorschriften in diesem Gesetzbuch gefunden.';
            container.appendChild(emptyBox);
        }
    }

    const adminLawsFilter = document.getElementById('admin-laws-filter-book');
    adminLawsFilter.addEventListener('change', renderGesetzeIntern);

    async function renderGesetzeIntern() {
        const data = await GesetzeAPI.getAll();
        const bookSelect = document.getElementById('law-book-select');
        const currentVal = bookSelect.value;

        bookSelect.innerHTML = '';
        if (data.books.length === 0) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = '-- Bitte zuerst Gesetzbuch anlegen --';
            bookSelect.appendChild(opt);
        } else {
            data.books.forEach(b => {
                const opt = document.createElement('option');
                opt.value = b.id;
                opt.textContent = b.title;
                if (b.id === currentVal) opt.selected = true;
                bookSelect.appendChild(opt);
            });
        }
        updateNextParagraphPlaceholder(data);

        // Abschnitt-Dropdown für das aktuell gewählte Gesetzbuch aktualisieren
        const allSections = [...new Set(data.laws.map(l => l.section).filter(Boolean))];
        populateSectionSelect('law-section-select', bookSelect.value, data);

        // Checkbox-Liste für Zwischenüberschrift-Zuweisung befüllen
        const bulkLawsEl = document.getElementById('bulk-section-laws');
        if (data.laws.length === 0) {
            bulkLawsEl.innerHTML = '<span class="demo-hint">Noch keine Paragraphen vorhanden.</span>';
        } else {
            const sortedAll = [...data.laws].sort((a, b) => a.paragraph.localeCompare(b.paragraph, 'de', { numeric: true }));
            bulkLawsEl.innerHTML = sortedAll.map(l => {
                const bk = data.books.find(b => b.id === l.bookId);
                const short = bk ? bk.short : l.bookId;
                const secBadge = l.section
                    ? ` <span style="background:#E8EEF5; color:#003366; padding:1px 6px; border-radius:3px; font-size:11px; margin-left:4px;">${escapeHtml(l.section)}</span>`
                    : '';
                return `<label style="display:flex; align-items:center; gap:6px; margin-bottom:4px; font-weight:normal; cursor:pointer;">
                    <input type="checkbox" class="bulk-law-cb" value="${l.id}" style="width:auto;">
                    <span><strong>${escapeHtml(short)} ${escapeHtml(l.paragraph)}</strong> – ${escapeHtml(l.title)}${secBadge}</span>
                </label>`;
            }).join('');
        }

        // Filter-Dropdown über Verwaltungstabelle aktualisieren
        const currentFilter = adminLawsFilter.value;
        adminLawsFilter.innerHTML = '<option value="alle">Alle Gesetzbücher</option>';
        data.books.forEach(b => {
            const opt = document.createElement('option');
            opt.value = b.id;
            opt.textContent = b.title;
            if (b.id === currentFilter) opt.selected = true;
            adminLawsFilter.appendChild(opt);
        });

        // Angelegte Gesetzbücher-Liste rendern
        const booksListEl = document.getElementById('admin-books-list');
        if (data.books.length === 0) {
            booksListEl.innerHTML = '<p class="demo-hint">Noch keine Gesetzbücher angelegt.</p>';
        } else {
            booksListEl.innerHTML = '';
            data.books.forEach(b => {
                const row = document.createElement('div');
                row.className = 'detail-header-row';
                row.style.padding = '5px 0';
                row.style.borderBottom = '1px solid #E5E5E5';
                row.innerHTML = `
                    <span><strong>${escapeHtml(b.short)}</strong> – ${escapeHtml(b.title)}</span>
                    <button type="button" class="btn-secondary btn-small btn-del-book" data-book-id="${escapeHtml(b.id)}">Löschen</button>
                `;
                booksListEl.appendChild(row);
            });

            booksListEl.querySelectorAll('.btn-del-book').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const ok = await showConfirmModal(
                        'Gesetzbuch löschen',
                        'Möchten Sie dieses Gesetzbuch und alle darin enthaltenen Paragraphen wirklich unwiderruflich löschen?'
                    );
                    if (!ok) return;
                    await GesetzeAPI.deleteBook(btn.dataset.bookId);
                    renderGesetzeIntern();
                    renderGesetzePublic();
                    renderNewBookNotice();
                });
            });
        }

        const tbody = document.getElementById('intern-laws-tbody');
        tbody.innerHTML = '';

        const filteredLaws = (currentFilter === 'alle'
            ? [...data.laws]
            : data.laws.filter(l => l.bookId === currentFilter)
        ).sort((a, b) => a.paragraph.localeCompare(b.paragraph, 'de', { numeric: true }));

        if (filteredLaws.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">Noch keine Vorschriften vorhanden.</td></tr>';
            return;
        }

        filteredLaws.forEach(law => {
            const book = data.books.find(b => b.id === law.bookId);
            const tr = document.createElement('tr');
            const secOptions = [`<option value="">-- Ohne Abschnitt --</option>`]
                .concat(allSections.map(s => `<option value="${escapeHtml(s)}"${law.section === s ? ' selected' : ''}>${escapeHtml(s)}</option>`))
                .join('');

            tr.innerHTML = `
                <td>${escapeHtml(book ? book.short : law.bookId)}</td>
                <td class="mono-bold">${escapeHtml(law.paragraph)}</td>
                <td>${escapeHtml(law.title)}</td>
                <td><select class="inline-section-select" data-id="${law.id}" style="padding:4px 6px; font-size:13px; border:1px solid var(--border-dark); border-radius:4px; max-width:200px;">${secOptions}</select></td>
                <td>${escapeHtml(law.updatedAt || 'Initial')}</td>
                <td>
                    <button type="button" class="btn-secondary btn-small btn-edit-law" data-id="${law.id}">Bearbeiten</button>
                    <button type="button" class="btn-secondary btn-small btn-del-law" data-id="${law.id}">Löschen</button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        tbody.querySelectorAll('.inline-section-select').forEach(sel => {
            sel.addEventListener('change', async () => {
                const id = Number(sel.dataset.id);
                const law = data.laws.find(l => l.id === id);
                if (!law) return;
                await GesetzeAPI.updateLaw(id, {
                    paragraph: law.paragraph,
                    title: law.title,
                    text: law.text,
                    section: sel.value
                });
                renderGesetzeIntern();
                renderGesetzePublic();
            });
        });

        document.querySelectorAll('.btn-edit-law').forEach(btn => {
            btn.addEventListener('click', () => {
                const law = data.laws.find(l => l.id === Number(btn.dataset.id));
                if (!law) return;
                document.getElementById('edit-law-id').value = law.id;
                document.getElementById('edit-law-paragraph').value = law.paragraph;
                document.getElementById('edit-law-title').value = law.title;
                populateSectionSelect('edit-law-section-select', law.bookId, data, law.section || '');
                document.getElementById('edit-law-section').classList.add('hidden');
                document.getElementById('edit-law-section').value = '';
                document.getElementById('edit-law-text').value = law.text;
                const panel = document.getElementById('edit-law-panel');
                panel.classList.remove('hidden');
                panel.scrollIntoView({ behavior: 'smooth' });
            });
        });

        document.querySelectorAll('.btn-del-law').forEach(btn => {
            btn.addEventListener('click', async () => {
                await GesetzeAPI.deleteLaw(Number(btn.dataset.id));
                renderGesetzeIntern();
                renderGesetzePublic();
            });
        });
    }

    document.getElementById('btn-cancel-edit-law').addEventListener('click', () => {
        document.getElementById('edit-law-panel').classList.add('hidden');
    });
    document.getElementById('btn-cancel-edit-law-top').addEventListener('click', () => {
        document.getElementById('edit-law-panel').classList.add('hidden');
    });

    const editLawTextInput = document.getElementById('edit-law-text');
    const editLawLivePreview = document.getElementById('edit-law-live-preview');

    document.getElementById('btn-edit-insert-bold').addEventListener('click', () => {
        wrapSelection(editLawTextInput, '**', '**');
    });

    document.getElementById('btn-edit-insert-underline').addEventListener('click', () => {
        wrapSelection(editLawTextInput, '__', '__');
    });

    document.getElementById('btn-edit-insert-nr').addEventListener('click', () => {
        const nextNr = getNextNrInCurrentAbsatz(editLawTextInput);
        const prefix = editLawTextInput.value && !editLawTextInput.value.endsWith('\n') ? '\n' : '';
        insertAtCursor(editLawTextInput, `${prefix}${nextNr}. `);
    });

    document.getElementById('btn-edit-insert-absatz').addEventListener('click', () => {
        const matches = editLawTextInput.value.match(/\(\d+\)/g);
        const nextAbs = (matches ? matches.length : 0) + 1;
        const prefix = editLawTextInput.value && !editLawTextInput.value.endsWith('\n') ? '\n' : '';
        insertAtCursor(editLawTextInput, `${prefix}(${nextAbs}) `);
    });

    document.getElementById('btn-edit-insert-bullet').addEventListener('click', () => {
        const prefix = editLawTextInput.value && !editLawTextInput.value.endsWith('\n') ? '\n' : '';
        insertAtCursor(editLawTextInput, `${prefix}• `);
    });

    document.getElementById('btn-edit-insert-ref').addEventListener('click', () => {
        insertAtCursor(editLawTextInput, '@');
        editLawTextInput.dispatchEvent(new Event('input'));
    });

    document.getElementById('btn-edit-toggle-preview').addEventListener('click', () => {
        if (editLawLivePreview.classList.contains('hidden')) {
            editLawLivePreview.innerHTML = editLawTextInput.value.trim()
                ? formatLawTextHtml(editLawTextInput.value)
                : '<em>Noch kein Text eingegeben.</em>';
            editLawLivePreview.classList.remove('hidden');
        } else {
            editLawLivePreview.classList.add('hidden');
        }
    });

    document.getElementById('law-section-select').addEventListener('change', (e) => {
        document.getElementById('law-section').classList.toggle('hidden', e.target.value !== '__new__');
    });
    document.getElementById('edit-law-section-select').addEventListener('change', (e) => {
        document.getElementById('edit-law-section').classList.toggle('hidden', e.target.value !== '__new__');
    });

    document.getElementById('form-edit-law').addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = Number(document.getElementById('edit-law-id').value);
        const paragraph = document.getElementById('edit-law-paragraph').value.trim();
        const title = document.getElementById('edit-law-title').value.trim();
        const secSel = document.getElementById('edit-law-section-select').value;
        const section = secSel === '__new__'
            ? document.getElementById('edit-law-section').value.trim()
            : secSel;
        const text = document.getElementById('edit-law-text').value.trim();
        if (!id || !paragraph || !title || !text) return;

        await GesetzeAPI.updateLaw(id, { paragraph, title, text, section });
        document.getElementById('edit-law-panel').classList.add('hidden');
        renderGesetzeIntern();
        renderGesetzePublic();
    });

    document.getElementById('btn-assign-section').addEventListener('click', async () => {
        const secName = document.getElementById('bulk-section-name').value.trim();
        const checkedIds = Array.from(document.querySelectorAll('.bulk-law-cb:checked')).map(cb => Number(cb.value));
        const msgEl = document.getElementById('bulk-section-msg');

        if (!secName || checkedIds.length === 0) {
            msgEl.textContent = 'Bitte Namen eingeben und mindestens 1 Paragraphen wählen.';
            msgEl.style.color = '#CC0000';
            msgEl.classList.remove('hidden');
            setTimeout(() => { msgEl.classList.add('hidden'); msgEl.style.color = ''; }, 3000);
            return;
        }

        const data = await GesetzeAPI.getAll();
        for (const id of checkedIds) {
            const law = data.laws.find(l => l.id === id);
            if (law) {
                await GesetzeAPI.updateLaw(id, {
                    paragraph: law.paragraph,
                    title: law.title,
                    text: law.text,
                    section: secName
                });
            }
        }
        document.getElementById('bulk-section-name').value = '';
        msgEl.textContent = `✓ Zugewiesen (${checkedIds.length} Vorschriften).`;
        msgEl.style.color = '#006600';
        msgEl.classList.remove('hidden');
        setTimeout(() => msgEl.classList.add('hidden'), 3000);
        renderGesetzeIntern();
        renderGesetzePublic();
    });

    document.getElementById('form-add-book').addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = document.getElementById('book-title').value.trim();
        const short = document.getElementById('book-short').value.trim();
        if (!title || !short) return;

        await GesetzeAPI.addBook(title, short);
        e.target.reset();
        document.getElementById('book-save-msg').classList.remove('hidden');
        renderGesetzeIntern();
        renderGesetzePublic();
        renderNewBookNotice();
    });

    document.getElementById('form-add-law').addEventListener('submit', async (e) => {
        e.preventDefault();
        const bookId = document.getElementById('law-book-select').value;
        const customParagraph = document.getElementById('law-paragraph').value.trim();
        const secSel = document.getElementById('law-section-select').value;
        const section = secSel === '__new__'
            ? document.getElementById('law-section').value.trim()
            : secSel;
        const title = document.getElementById('law-title').value.trim();
        const text = document.getElementById('law-text').value.trim();
        if (!bookId || !title || !text) return;

        await GesetzeAPI.addLaw(bookId, title, text, customParagraph, section);
        document.getElementById('law-paragraph').value = '';
        document.getElementById('law-section').value = '';
        document.getElementById('law-section').classList.add('hidden');
        document.getElementById('law-title').value = '';
        document.getElementById('law-text').value = '';
        document.getElementById('law-save-msg').classList.remove('hidden');
        renderGesetzeIntern();
        renderGesetzePublic();
    });

    function formatLawTextHtml(rawText) {
        let html = escapeHtml(rawText || '');
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/__([^_]+)__/g, '<u>$1</u>');
        html = html.replace(/\[\[([^\]]+)\]\]/g, (match, ref) => {
            return `<a href="#gesetze" class="law-ref-link" data-ref="${ref}">${ref}</a>`;
        });
        const lines = html.split('\n');
        let result = '';
        lines.forEach((line, idx) => {
            const trimmed = line.trim();
            if (/^[•\-]\s+/.test(trimmed)) {
                result += `<div class="law-bullet-item">${trimmed}</div>`;
            } else if (/^\(\d+\)\s+/.test(trimmed)) {
                result += `<div class="law-absatz">${trimmed}</div>`;
            } else {
                result += (idx > 0 && !lines[idx - 1].trim().match(/^([•\-]|\(\d+\))\s+/) ? '\n' : '') + line;
            }
        });
        return result;
    }

    function attachLawAutocomplete(inputId, dropdownId) {
        const inputEl = document.getElementById(inputId);
        const dropEl = document.getElementById(dropdownId);
        if (!inputEl || !dropEl) return;

        inputEl.addEventListener('input', async () => {
            const parts = inputEl.value.split(',');
            const query = parts[parts.length - 1].trim().toLowerCase();
            if (!query) {
                dropEl.classList.add('hidden');
                return;
            }
            const data = await GesetzeAPI.getAll();
            const matches = data.laws.map(l => {
                const book = data.books.find(b => b.id === l.bookId);
                const short = book ? book.short : l.bookId;
                return {
                    ref: `${short} ${l.paragraph}`,
                    label: `${short} ${l.paragraph} – ${l.title}`
                };
            }).filter(item => item.label.toLowerCase().includes(query));

            if (matches.length === 0) {
                dropEl.classList.add('hidden');
                return;
            }
            dropEl.innerHTML = '';
            matches.slice(0, 8).forEach(item => {
                const div = document.createElement('div');
                div.className = 'ref-autocomplete-item';
                div.textContent = item.label;
                div.addEventListener('click', () => {
                    parts[parts.length - 1] = ' ' + item.ref;
                    inputEl.value = parts.map(p => p.trim()).filter(Boolean).join(', ') + ', ';
                    dropEl.classList.add('hidden');
                    inputEl.focus();
                });
                dropEl.appendChild(div);
            });
            dropEl.classList.remove('hidden');
        });
    }

    attachLawAutocomplete('intern-new-paragraphen', 'intern-new-para-autocomplete');
    attachLawAutocomplete('detail-paragraphen', 'detail-para-autocomplete');

    // @-Autocomplete & Editor-Toolbar für Gesetzestext
    const lawTextInput = document.getElementById('law-text');
    const lawRefAutocomplete = document.getElementById('law-ref-autocomplete');
    const lawBookSelect = document.getElementById('law-book-select');
    const lawParagraphInput = document.getElementById('law-paragraph');
    const lawLivePreview = document.getElementById('law-live-preview');

    function updateNextParagraphPlaceholder(data) {
        const bookId = lawBookSelect.value;
        if (!bookId) {
            lawParagraphInput.placeholder = 'Leer = automatisch, z. B. § 2a';
            return;
        }
        const count = data.laws.filter(l => l.bookId === bookId).length;
        lawParagraphInput.placeholder = `Automatisch: § ${count + 1} (oder z. B. § 2a)`;
    }

    function populateSectionSelect(selId, bookId, data, forceVal = null) {
        const sel = document.getElementById(selId);
        if (!sel) return;
        const prev = forceVal !== null ? forceVal : sel.value;
        const bookSections = [...new Set(
            data.laws.filter(l => l.bookId === bookId && l.section).map(l => l.section)
        )];
        sel.innerHTML = '<option value="">-- Ohne Abschnitt --</option>';
        bookSections.forEach(s => {
            const opt = document.createElement('option');
            opt.value = s;
            opt.textContent = s;
            sel.appendChild(opt);
        });
        const newOpt = document.createElement('option');
        newOpt.value = '__new__';
        newOpt.textContent = '+ Neuen Abschnitt eingeben...';
        sel.appendChild(newOpt);
        if (prev && (bookSections.includes(prev) || prev === '__new__')) {
            sel.value = prev;
        } else {
            sel.value = '';
        }
    }

    lawBookSelect.addEventListener('change', async () => {
        const data = await GesetzeAPI.getAll();
        updateNextParagraphPlaceholder(data);
        populateSectionSelect('law-section-select', lawBookSelect.value, data, '');
        document.getElementById('law-section').classList.add('hidden');
    });

    function insertAtCursor(textarea, textToInsert) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const val = textarea.value;
        textarea.value = val.slice(0, start) + textToInsert + val.slice(end);
        textarea.focus();
        const pos = start + textToInsert.length;
        textarea.setSelectionRange(pos, pos);
    }

    function wrapSelection(textarea, prefix, suffix) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const val = textarea.value;
        const selected = val.slice(start, end) || 'Text';
        textarea.value = val.slice(0, start) + prefix + selected + suffix + val.slice(end);
        textarea.focus();
        textarea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }

    document.getElementById('btn-insert-bold').addEventListener('click', () => {
        wrapSelection(lawTextInput, '**', '**');
    });

    document.getElementById('btn-insert-underline').addEventListener('click', () => {
        wrapSelection(lawTextInput, '__', '__');
    });

    function getNextNrInCurrentAbsatz(textarea) {
        const beforeCursor = textarea.value.slice(0, textarea.selectionStart);
        const absatzSplits = beforeCursor.split(/^\(\d+\)/m);
        const currentChunk = absatzSplits[absatzSplits.length - 1] || '';
        const matches = currentChunk.match(/^\d+\./gm);
        return (matches ? matches.length : 0) + 1;
    }

    document.getElementById('btn-insert-nr').addEventListener('click', () => {
        const nextNr = getNextNrInCurrentAbsatz(lawTextInput);
        const prefix = lawTextInput.value && !lawTextInput.value.endsWith('\n') ? '\n' : '';
        insertAtCursor(lawTextInput, `${prefix}${nextNr}. `);
    });

    document.getElementById('btn-insert-absatz').addEventListener('click', () => {
        const matches = lawTextInput.value.match(/\(\d+\)/g);
        const nextAbs = (matches ? matches.length : 0) + 1;
        const prefix = lawTextInput.value && !lawTextInput.value.endsWith('\n') ? '\n' : '';
        insertAtCursor(lawTextInput, `${prefix}(${nextAbs}) `);
    });

    document.getElementById('btn-insert-bullet').addEventListener('click', () => {
        const prefix = lawTextInput.value && !lawTextInput.value.endsWith('\n') ? '\n' : '';
        insertAtCursor(lawTextInput, `${prefix}• `);
    });

    document.getElementById('btn-insert-ref').addEventListener('click', () => {
        insertAtCursor(lawTextInput, '@');
        lawTextInput.dispatchEvent(new Event('input'));
    });

    document.getElementById('btn-toggle-law-preview').addEventListener('click', () => {
        if (lawLivePreview.classList.contains('hidden')) {
            lawLivePreview.innerHTML = lawTextInput.value.trim()
                ? formatLawTextHtml(lawTextInput.value)
                : '<em>Noch kein Text eingegeben.</em>';
            lawLivePreview.classList.remove('hidden');
        } else {
            lawLivePreview.classList.add('hidden');
        }
    });

    lawTextInput.addEventListener('input', async () => {
        const val = lawTextInput.value;
        const cursorPos = lawTextInput.selectionStart;
        const textBeforeCursor = val.slice(0, cursorPos);
        const atMatch = textBeforeCursor.match(/@([^\s@\[\]]*)$/);

        if (!atMatch) {
            lawRefAutocomplete.classList.add('hidden');
            return;
        }

        const query = atMatch[1].toLowerCase();
        const data = await GesetzeAPI.getAll();
        const items = data.laws.map(l => {
            const book = data.books.find(b => b.id === l.bookId);
            const short = book ? book.short : l.bookId;
            return {
                ref: `${short} ${l.paragraph}`,
                label: `${short} ${l.paragraph} – ${l.title}`
            };
        }).filter(item => item.label.toLowerCase().includes(query));

        if (items.length === 0) {
            lawRefAutocomplete.classList.add('hidden');
            return;
        }

        lawRefAutocomplete.innerHTML = '';
        items.slice(0, 10).forEach(item => {
            const div = document.createElement('div');
            div.className = 'ref-autocomplete-item';
            div.textContent = item.label;
            div.addEventListener('click', () => {
                const startIdx = textBeforeCursor.lastIndexOf('@');
                const before = val.slice(0, startIdx);
                const after = val.slice(cursorPos);
                const insert = `[[${item.ref}]] `;
                lawTextInput.value = before + insert + after;
                lawTextInput.focus();
                const newPos = before.length + insert.length;
                lawTextInput.setSelectionRange(newPos, newPos);
                lawRefAutocomplete.classList.add('hidden');
            });
            lawRefAutocomplete.appendChild(div);
        });
        lawRefAutocomplete.classList.remove('hidden');
    });

    // --- Aktivitäts- & Audit-Log ---
    async function logActivity(action, details) {
        const user = document.getElementById('logged-user-display').textContent || 'Dienststelle';
        await LogsAPI.add(user, action, details);
    }

    let currentLogCategory = 'all';
    let lastFilteredLogs = [];

    function classifyLogAction(action) {
        const a = String(action || '').toLowerCase();
        if (a.includes('gelöscht') || a.includes('gesperrt') || a.includes('entfernt')) return 'danger';
        if (a.includes('erstellt') || a.includes('angelegt') || a.includes('hinzugefügt') || a.includes('veröffentlicht') || a.includes('bekanntmachung')) return 'create';
        if (a.includes('geändert') || a.includes('aktualisiert') || a.includes('bearbeitet') || a.includes('status') || a.includes('nachtrag') || a.includes('rolle')) return 'edit';
        return 'system';
    }

    async function renderLogsIntern() {
        const tbody = document.getElementById('intern-logs-tbody');
        const search = document.getElementById('logs-filter-search').value.trim().toLowerCase();
        const logs = await LogsAPI.getAll();

        const todayStr = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const todayCount = logs.filter(l => String(l.timestamp || '').startsWith(todayStr)).length;
        const criticalCount = logs.filter(l => classifyLogAction(l.action) === 'danger').length;
        const uniqueUsers = new Set(logs.map(l => l.user).filter(Boolean)).size;

        const elTotal = document.getElementById('log-stat-total');
        const elToday = document.getElementById('log-stat-today');
        const elCrit = document.getElementById('log-stat-critical');
        const elUsers = document.getElementById('log-stat-users');
        if (elTotal) elTotal.textContent = logs.length;
        if (elToday) elToday.textContent = todayCount;
        if (elCrit) elCrit.textContent = criticalCount;
        if (elUsers) elUsers.textContent = uniqueUsers;

        const filtered = logs.filter(l => {
            if (currentLogCategory !== 'all' && classifyLogAction(l.action) !== currentLogCategory) return false;
            if (!search) return true;
            return (l.user || '').toLowerCase().includes(search) ||
                (l.action || '').toLowerCase().includes(search) ||
                (l.details || '').toLowerCase().includes(search);
        });
        lastFilteredLogs = filtered;

        tbody.innerHTML = '';
        if (filtered.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4">Keine passenden Aktivitäten protokolliert.</td></tr>';
            return;
        }

        filtered.forEach(l => {
            const cat = classifyLogAction(l.action);
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="white-space:nowrap; font-family:Consolas,monospace; font-size:12.5px;">${escapeHtml(l.timestamp)}</td>
                <td><strong>${escapeHtml(l.user)}</strong></td>
                <td><span class="log-badge log-badge-${cat}">${escapeHtml(l.action)}</span></td>
                <td>${escapeHtml(l.details)}</td>
            `;
            tbody.appendChild(tr);
        });
    }

    document.querySelectorAll('.log-subtab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.log-subtab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.log-subpanel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`logpanel-${btn.dataset.logpanel}`)?.classList.add('active');
        });
    });

    document.querySelectorAll('.log-cat-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            currentLogCategory = btn.dataset.cat;
            document.querySelectorAll('.log-cat-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            renderLogsIntern();
        });
    });

    document.getElementById('btn-export-logs-csv')?.addEventListener('click', () => {
        if (!lastFilteredLogs.length) return;
        const esc = v => `"${String(v || '').replace(/"/g, '""')}"`;
        const rows = [['Zeitstempel', 'Benutzer', 'Aktion', 'Details'].map(esc).join(';')];
        lastFilteredLogs.forEach(l => {
            rows.push([l.timestamp, l.user, l.action, l.details].map(esc).join(';'));
        });
        const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `JustizBerlin-AuditLog-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    });

    document.getElementById('logs-filter-search').addEventListener('input', renderLogsIntern);
    document.getElementById('btn-refresh-logs').addEventListener('click', renderLogsIntern);

    async function renderBekanntmachungenAdmin() {
        const el = document.getElementById('admin-bek-list');
        if (!el) return;
        try {
            const res = await fetch('/api/bekanntmachungen');
            if (!res.ok) return;
            const list = await res.json();
            if (list.length === 0) {
                el.innerHTML = '';
                return;
            }
            el.innerHTML = '<hr class="divider"><strong style="font-size:13px;">Veröffentlichte Bekanntmachungen:</strong>' +
                list.map(b => `
                    <div class="detail-header-row" style="padding:5px 0; border-bottom:1px solid var(--border-gray); font-size:13px;">
                        <span><strong>${escapeHtml(b.datum)}</strong> – ${escapeHtml(b.title)} (${escapeHtml(b.az || 'SenJustV')})</span>
                        <button type="button" class="btn-secondary btn-small btn-del-bek" data-id="${b.id}">Löschen</button>
                    </div>
                `).join('');
            el.querySelectorAll('.btn-del-bek').forEach(btn => {
                btn.addEventListener('click', async () => {
                    await fetch(`/api/bekanntmachungen?id=${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
                    logActivity('Bekanntmachung gelöscht', `Bekanntmachung #${btn.dataset.id} entfernt.`);
                    renderBekanntmachungenAdmin();
                    renderBekanntmachungen();
                });
            });
        } catch {}
    }

    document.getElementById('form-add-bekanntmachung').addEventListener('submit', async (e) => {
        e.preventDefault();
        const title = document.getElementById('bek-title').value.trim();
        const az = document.getElementById('bek-az').value.trim();
        const text = document.getElementById('bek-text').value.trim();
        if (!title || !text) return;

        const res = await fetch('/api/bekanntmachungen', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, az, text })
        });
        if (res.ok) {
            e.target.reset();
            const msg = document.getElementById('bek-save-msg');
            msg.classList.remove('hidden');
            setTimeout(() => msg.classList.add('hidden'), 3000);
            logActivity('Bekanntmachung veröffentlicht', `Amtliche Bekanntmachung "${title}" veröffentlicht.`);
            renderBekanntmachungen();
            renderBekanntmachungenAdmin();
        }
    });

    let cachedDiscordRoles = [];

    function renderRolesCards() {
        const container = document.getElementById('intern-roles-cards');
        if (!container) return;

        const q = (document.getElementById('roles-search-input')?.value || '').trim().toLowerCase();
        const onlyActive = document.getElementById('roles-only-active')?.checked || false;

        const filtered = cachedDiscordRoles.filter(role => {
            if (onlyActive && (!role.perms || role.perms.length === 0)) return false;
            if (!q) return true;
            const hay = `${role.name} ${(role.members || []).join(' ')}`.toLowerCase();
            return hay.includes(q);
        });

        container.innerHTML = '';
        if (filtered.length === 0) {
            container.innerHTML = '<p class="intro-text">Keine passenden Discord-Rollen gefunden.</p>';
            return;
        }

        const permDefs = [
            { key: 'login', label: 'Login', tip: 'Darf sich per Discord im internen Dienstportal anmelden.' },
            { key: 'akten', label: 'Akten', tip: 'Darf Akten, Vorgänge, Beweismittel und den Dokumenten-Generator einsehen.' },
            { key: 'akten_edit', label: 'Status / PDF', tip: 'Darf Aktenstatus, Vermerke und Nachträge bearbeiten sowie PDFs erstellen.' },
            { key: 'akten_delete', label: 'Löschen', tip: 'Darf Akten und Vorgänge unwiderruflich löschen.' },
            { key: 'gesetze', label: 'Gesetze', tip: 'Darf Gesetzbücher, Abschnitte und Paragraphen anlegen, bearbeiten und löschen.' },
            { key: 'logs', label: 'Log', tip: 'Darf das Aktivitäts-Log einsehen und Amtliche Bekanntmachungen veröffentlichen.' },
            { key: 'roles', label: 'Admin', tip: 'Vollzugriff auf Rollenverwaltung, Dienst-Accounts, Discord-Webhooks und Sperrliste.' }
        ];

        filtered.forEach(role => {
            const hasPerms = (role.perms || []).length > 0;
            const isAdmin = (role.perms || []).includes('roles');
            const members = role.members || [];
            const membersText = members.length > 0
                ? `${members.length} ${members.length === 1 ? 'Mitglied' : 'Mitglieder'}: ${members.slice(0, 4).join(', ')}${members.length > 4 ? ' …' : ''}`
                : 'Keine Mitglieder zugewiesen';

            const pillsHtml = permDefs.map(p => {
                const active = (role.perms || []).includes(p.key);
                return `
                    <label class="perm-pill ${active ? 'active' : ''}" data-perm="${p.key}" data-tooltip="${escapeHtml(p.tip)}">
                        <input type="checkbox" class="role-perm-cb" data-id="${escapeHtml(role.id)}" data-perm="${p.key}" ${active ? 'checked' : ''}>
                        ${p.label}
                    </label>
                `;
            }).join('');

            const card = document.createElement('div');
            card.className = `role-card${hasPerms ? ' has-perms' : ''}${isAdmin ? ' is-admin' : ''}`;
            if (role.color) card.style.borderLeftColor = role.color;
            card.innerHTML = `
                <div class="role-card-header">
                    <div>
                        <div class="role-card-title" title="Discord-ID: ${escapeHtml(role.id)}">
                            <span class="role-status-dot" ${role.color ? `style="background-color:${escapeHtml(role.color)};"` : ''}></span>
                            ${escapeHtml(role.name)}
                        </div>
                        <div class="role-card-members">${escapeHtml(membersText)}</div>
                    </div>
                    <button type="button" class="btn-secondary btn-small btn-danger-outline btn-del-role" data-id="${escapeHtml(role.id)}">Löschen</button>
                </div>
                <div class="perm-pill-group">${pillsHtml}</div>
                <div class="role-presets">
                    <button type="button" class="role-preset-btn" data-id="${escapeHtml(role.id)}" data-preset="richter">Richter / StA</button>
                    <button type="button" class="role-preset-btn" data-id="${escapeHtml(role.id)}" data-preset="admin">Voll-Admin</button>
                    <button type="button" class="role-preset-btn" data-id="${escapeHtml(role.id)}" data-preset="clear">Leeren</button>
                </div>
            `;
            container.appendChild(card);
        });

        container.querySelectorAll('.role-preset-btn').forEach(btn => {
            btn.addEventListener('click', async () => {
                const roleId = btn.dataset.id;
                const role = cachedDiscordRoles.find(r => r.id === roleId);
                if (!role) return;
                const presetMap = {
                    richter: ['login', 'akten', 'akten_edit'],
                    admin: ['login', 'akten', 'akten_edit', 'akten_delete', 'gesetze', 'logs', 'roles'],
                    clear: []
                };
                const newPerms = presetMap[btn.dataset.preset] || [];
                role.perms = newPerms;
                await fetch('/api/roles', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: role.id, name: role.name, perms: newPerms })
                });
                logActivity('Rolle geändert', `Vorlage "${btn.dataset.preset}" für "${role.name}" angewendet.`);
                renderRolesCards();
            });
        });

        container.querySelectorAll('.role-perm-cb').forEach(cb => {
            cb.addEventListener('change', async () => {
                const roleId = cb.dataset.id;
                const role = cachedDiscordRoles.find(r => r.id === roleId);
                if (!role) return;
                const label = cb.closest('.perm-pill');
                if (label) label.classList.toggle('active', cb.checked);

                const card = cb.closest('.role-card');
                const cardCbs = card.querySelectorAll('.role-perm-cb');
                const newPerms = Array.from(cardCbs).filter(c => c.checked).map(c => c.dataset.perm);
                role.perms = newPerms;

                card.classList.toggle('has-perms', newPerms.length > 0);
                card.classList.toggle('is-admin', newPerms.includes('roles'));

                await fetch('/api/roles', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: role.id, name: role.name, perms: newPerms })
                });
                logActivity('Rolle geändert', `Berechtigungen für "${role.name}" aktualisiert.`);
            });
        });

        container.querySelectorAll('.btn-del-role').forEach(btn => {
            btn.addEventListener('click', async () => {
                await fetch(`/api/roles?id=${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
                logActivity('Rolle gelöscht', `Discord-Rolle ${btn.dataset.id} entfernt.`);
                renderRolesIntern();
            });
        });
    }

    document.getElementById('roles-search-input')?.addEventListener('input', renderRolesCards);
    document.getElementById('roles-only-active')?.addEventListener('change', renderRolesCards);

    document.querySelectorAll('.admin-subtab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            sessionStorage.setItem('justiz_active_adminpanel', btn.dataset.adminpanel);
            document.querySelectorAll('.admin-subtab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.admin-subpanel').forEach(p => p.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`adminpanel-${btn.dataset.adminpanel}`)?.classList.add('active');
            if (document.getElementById('tab-intern')?.classList.contains('active')) {
                syncUrlHash('intern');
            }
        });
    });

    document.querySelectorAll('.acc-preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const presetMap = {
                richter: ['akten', 'akten_edit'],
                admin: ['akten', 'akten_edit', 'akten_delete', 'gesetze', 'logs', 'roles'],
                clear: []
            };
            const active = new Set(presetMap[btn.dataset.preset] || []);
            document.querySelectorAll('#form-add-account .acc-perm-cb').forEach(cb => {
                cb.checked = active.has(cb.value);
                cb.closest('.perm-pill')?.classList.toggle('active', cb.checked);
            });
        });
    });

    document.querySelectorAll('.btn-test-webhook').forEach(btn => {
        btn.addEventListener('click', async () => {
            const inputEl = document.getElementById(btn.dataset.input);
            const testUrl = inputEl?.value.trim() || '';
            if (!testUrl) {
                alert('Bitte zuerst eine Discord-Webhook-URL eintragen.');
                return;
            }
            const origText = btn.textContent;
            btn.disabled = true;
            btn.textContent = 'Sende...';
            try {
                const res = await fetch('/api/settings', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ testUrl, label: btn.dataset.label })
                });
                if (res.ok) {
                    btn.textContent = '✓ Gesendet!';
                    setTimeout(() => { btn.textContent = origText; }, 2500);
                } else {
                    const err = await res.json().catch(() => ({}));
                    alert(err.error || 'Webhook-Test fehlgeschlagen.');
                    btn.textContent = origText;
                }
            } finally {
                btn.disabled = false;
            }
        });
    });

    document.querySelectorAll('#form-add-account .acc-perm-cb').forEach(cb => {
        cb.addEventListener('change', () => {
            const pill = cb.closest('.perm-pill');
            if (pill) pill.classList.toggle('active', cb.checked);
        });
    });

    async function renderRolesIntern() {
        const container = document.getElementById('intern-roles-cards');
        if (!container) return;
        container.innerHTML = '<p class="intro-text">Lade Discord-Rollen...</p>';
        try {
            const res = await fetch('/api/roles');
            if (!res.ok) return;
            cachedDiscordRoles = await res.json();
            renderRolesCards();
        } catch {}
    }

    document.getElementById('btn-refresh-roles').addEventListener('click', renderRolesIntern);

    document.getElementById('form-add-role').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('new-role-name').value.trim();
        const id = document.getElementById('new-role-id').value.trim();
        const perms = [];
        if (document.getElementById('new-role-perm-akten').checked) perms.push('akten');
        if (document.getElementById('new-role-perm-akten-edit').checked) perms.push('akten_edit');
        if (document.getElementById('new-role-perm-akten-delete').checked) perms.push('akten_delete');
        if (document.getElementById('new-role-perm-gesetze').checked) perms.push('gesetze');
        if (document.getElementById('new-role-perm-logs').checked) perms.push('logs');

        const res = await fetch('/api/roles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id, name, perms })
        });
        if (res.ok) {
            e.target.reset();
            document.getElementById('new-role-perm-akten').checked = true;
            const msg = document.getElementById('role-save-msg');
            msg.classList.remove('hidden');
            setTimeout(() => msg.classList.add('hidden'), 2500);
            logActivity('Rolle hinzugefügt', `Discord-Rolle "${name}" (${id}) angelegt.`);
            renderRolesIntern();
        }
    });

    async function renderBansIntern() {
        const tbody = document.getElementById('intern-bans-tbody');
        try {
            const res = await fetch('/api/bans');
            if (!res.ok) return;
            const bans = await res.json();
            tbody.innerHTML = '';
            if (bans.length === 0) {
                tbody.innerHTML = '<tr><td colspan="5">Keine Benutzer gesperrt.</td></tr>';
                return;
            }
            bans.forEach(b => {
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td class="mono-bold">${escapeHtml(b.user_id)}</td>
                    <td>${escapeHtml(b.name)}</td>
                    <td>${escapeHtml(b.reason)}</td>
                    <td>${escapeHtml(b.bannedAt)}</td>
                    <td><button type="button" class="btn-secondary btn-small btn-unban" data-id="${escapeHtml(b.user_id)}">Entsperren</button></td>
                `;
                tbody.appendChild(tr);
            });
            tbody.querySelectorAll('.btn-unban').forEach(btn => {
                btn.addEventListener('click', async () => {
                    await fetch(`/api/bans?id=${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
                    logActivity('Benutzer entsperrt', `Discord-User ${btn.dataset.id} entsperrt.`);
                    renderBansIntern();
                });
            });
        } catch {}
    }

    document.getElementById('form-ban-user').addEventListener('submit', async (e) => {
        e.preventDefault();
        const user_id = document.getElementById('ban-user-id').value.trim();
        const name = document.getElementById('ban-user-name').value.trim();
        const reason = document.getElementById('ban-user-reason').value.trim();
        if (!user_id) return;

        const res = await fetch('/api/bans', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ user_id, name, reason })
        });
        if (res.ok) {
            e.target.reset();
            logActivity('Benutzer gesperrt', `Discord-User ${user_id} (${name || 'ohne Name'}) gesperrt.`);
            renderBansIntern();
        }
    });

    function applyDocGenLegalTemplate() {
        const type = document.getElementById('docgen-type').value;
        const legalEl = document.getElementById('docgen-legal');
        const extraInp = document.getElementById('docgen-extra');
        const targetInp = document.getElementById('docgen-target');
        const bodyInp = document.getElementById('docgen-body');
        const lblExtra = document.querySelector('label[for="docgen-extra"]');
        const lblTarget = document.querySelector('label[for="docgen-target"]');
        const lblBody = document.querySelector('label[for="docgen-body"]');

        const fieldConfig = {
            'Urteil': {
                targetLbl: 'Angeklagte(r)',
                targetPh: 'Name des/der Angeklagten',
                extraLbl: 'Urteilsformel / Tenor (Strafmaß oder Freispruch)',
                extraPh: 'z. B. Der Angeklagte wird wegen ... zu einer Geldstrafe von 60 Tagessätzen zu je 50 EUR verurteilt.',
                bodyLbl: 'Festgestellter Sachverhalt, Beweiswürdigung & Strafzumessung',
                bodyPh: 'Festgestellter Tathergang, Beweiswürdigung und Begründung des Strafmaßes...'
            },
            'Haftbefehl': {
                targetLbl: 'Beschuldigte(r)',
                targetPh: 'Name der gesuchten/beschuldigten Person',
                extraLbl: 'Haftgrund / Dringlichkeit',
                extraPh: 'z. B. Fluchtgefahr (§ 112 Abs. 2 Nr. 2 StPO)',
                bodyLbl: 'Dringender Tatverdacht & Haftbegründung',
                bodyPh: 'Begründung des dringenden Tatverdachts und der Haftgründe...'
            },
            'Durchsuchungsbeschluss': {
                targetLbl: 'Betroffene Person',
                targetPh: 'Name der betroffenen Person',
                extraLbl: 'Durchsuchungsobjekt / Anschrift',
                extraPh: 'z. B. Wohn- und Geschäftsräume sowie mitgeführte Fahrzeuge',
                bodyLbl: 'Tatvorwurf & Begründung der Durchsuchung',
                bodyPh: 'Begründung des Anfangsverdachts und der gesuchten Beweismittel...'
            },
            'Strafbefehl': {
                targetLbl: 'Angeschuldigte(r)',
                targetPh: 'Name des/der Angeschuldigten',
                extraLbl: 'Festgesetzte Geldstrafe / Rechtsfolge',
                extraPh: 'z. B. 30 Tagessätze zu je 50,00 EUR (1.500,00 EUR)',
                bodyLbl: 'Zur Last gelegter Sachverhalt',
                bodyPh: 'Konkreter Tatvorwurf (Ort, Zeit, Handlung)...'
            }
        };

        const cfg = fieldConfig[type] || {
            targetLbl: 'Betroffene Person / Adressat',
            targetPh: 'Vor- und Nachname',
            extraLbl: 'Haftgrund / Anordnung / Rechtsfolge',
            extraPh: 'z. B. Fluchtgefahr, Geldstrafe oder Durchsuchungsobjekt',
            bodyLbl: 'Begründung / Sachverhalt',
            bodyPh: 'Vollständiger Beschlusstext oder Sachverhalt...'
        };
        if (lblTarget) lblTarget.innerHTML = `${cfg.targetLbl} <span class="req">*</span>`;
        if (targetInp) targetInp.placeholder = cfg.targetPh;
        if (lblExtra) lblExtra.textContent = cfg.extraLbl;
        if (extraInp) extraInp.placeholder = cfg.extraPh;
        if (lblBody) lblBody.innerHTML = `${cfg.bodyLbl} <span class="req">*</span>`;
        if (bodyInp) bodyInp.placeholder = cfg.bodyPh;

        const templates = {
            'Haftbefehl': 'Gegen diesen Haftbefehl kann gemäß § 117 StPO jederzeit Antrag auf gerichtliche Haftprüfung oder gemäß § 304 StPO Beschwerde beim Landgericht Berlin eingelegt werden.',
            'Durchsuchungsbeschluss': 'Gegen diesen Beschluss ist gemäß § 304 StPO die Beschwerde zulässig, die schriftlich oder zu Protokoll der Geschäftsstelle beim Amtsgericht Tiergarten einzulegen ist.',
            'Strafbefehl': 'Gegen diesen Strafbefehl kann gemäß § 410 StPO innerhalb von zwei Wochen nach Zustellung schriftlich oder zu Protokoll der Geschäftsstelle beim Amtsgericht Tiergarten Einspruch eingelegt werden.',
            'Urteil': 'Die Kosten des Verfahrens trägt der/die Verurteilte (§ 465 StPO). Gegen dieses Urteil ist das Rechtsmittel der Berufung oder Revision zulässig, das binnen einer Woche nach Verkündung schriftlich oder zu Protokoll der Geschäftsstelle beim Amtsgericht Tiergarten einzulegen ist.',
            'Einstellungsverfügung': 'Gegen diese Einstellungsverfügung kann der Verletzte gemäß § 172 StPO binnen zwei Wochen nach Bekanntmachung Beschwerde bei der Generalstaatsanwaltschaft Berlin einlegen.',
            'Schöffen-Ladung': 'Das Schöffenamt ist ein Ehrenamt (§ 31 GVG). Ein unentschuldigtes Fernbleiben kann gemäß § 56 GVG mit einem Ordnungsgeld geahndet werden.'
        };
        if (templates[type]) legalEl.value = templates[type];
    }

    document.getElementById('docgen-type').addEventListener('change', applyDocGenLegalTemplate);

    async function renderPendingDocs() {
        const tbody = document.getElementById('docgen-pending-tbody');
        try {
            const res = await fetch('/api/docs');
            if (!res.ok) return;
            const docs = await res.json();
            tbody.innerHTML = '';
            if (docs.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6">Keine Dokumente zur Prüfung vorgelegt.</td></tr>';
                return;
            }
            docs.forEach(d => {
                const tr = document.createElement('tr');
                let badge = 'status-pruefung';
                if (d.status === 'Genehmigt & Unterzeichnet') badge = 'status-beschluss';
                else if (d.status === 'Abgelehnt') badge = 'status-anklage';
                tr.innerHTML = `
                    <td class="mono-bold">${escapeHtml(d.az)}</td>
                    <td>${escapeHtml(d.docType)}</td>
                    <td>${escapeHtml(d.target)}</td>
                    <td>${escapeHtml(d.assignedTo || 'Richterschaft')}</td>
                    <td><span class="status-badge ${badge}">${escapeHtml(d.status)}</span></td>
                    <td>
                        <button type="button" class="btn-secondary btn-small btn-doc-load" data-id="${d.id}">Laden</button>
                        <button type="button" class="btn-primary btn-small btn-doc-approve" data-id="${d.id}">Genehmigen</button>
                        <button type="button" class="btn-secondary btn-small btn-doc-reject" data-id="${d.id}">Ablehnen</button>
                    </td>
                `;
                tbody.appendChild(tr);
            });

            tbody.querySelectorAll('.btn-doc-load').forEach(btn => {
                btn.addEventListener('click', () => {
                    const d = docs.find(x => x.id === Number(btn.dataset.id));
                    if (!d) return;
                    document.getElementById('docgen-type').value = d.docType;
                    document.getElementById('docgen-az').value = d.az;
                    document.getElementById('docgen-date').value = d.datum;
                    document.getElementById('docgen-target').value = d.target;
                    document.getElementById('docgen-laws').value = d.laws || '';
                    document.getElementById('docgen-extra').value = d.extra || '';
                    document.getElementById('docgen-signer').value = d.signer || '';
                    document.getElementById('docgen-body').value = d.body || '';
                    document.getElementById('docgen-legal').value = d.legal || '';
                    document.getElementById('docgen-assign').value = d.assignedTo || '';

                    // Direkt als PDF öffnen (mit echter Richter-Unterschrift, falls genehmigt)
                    document.getElementById('print-az').textContent = d.az;
                    document.getElementById('print-datum').textContent = d.datum;
                    document.getElementById('print-doc-title').textContent = d.docType.toUpperCase();

                    const sigHtml = d.status === 'Genehmigt & Unterzeichnet'
                        ? `<div style="font-family: 'Brush Script MT', 'Segoe Script', cursive; font-size: 22pt; color: #002266; margin-bottom: -8px;">${escapeHtml(d.signer)}</div>`
                        : '';
                    document.getElementById('print-signer').innerHTML = `${sigHtml}${escapeHtml(d.signer || 'Richter/in am Amtsgericht')}`;

                    let html = `<p><strong>Betroffene Person / Adressat:</strong> ${escapeHtml(d.target)}</p>`;
                    if (d.laws) html += `<p><strong>Tatvorwurf / Angewandte Vorschriften:</strong> ${escapeHtml(d.laws)}</p>`;
                    if (d.extra) html += `<p><strong>Anordnung / Maßnahme / Rechtsfolge:</strong> ${escapeHtml(d.extra)}</p>`;
                    html += `<p style="margin-top: 16px;"><strong>Begründung / Beschlusstext:</strong><br><span style="white-space:pre-wrap;">${escapeHtml(d.body)}</span></p>`;
                    if (d.legal) html += `<p style="margin-top: 18px; font-size: 10.5pt; border-top: 1px solid #999; padding-top: 10px;"><strong>Rechtsmittelbelehrung / Hinweis:</strong><br><span style="white-space:pre-wrap;">${escapeHtml(d.legal)}</span></p>`;

                    document.getElementById('print-doc-body').innerHTML = html;
                    triggerOfficialPrint(document.getElementById('print-az')?.textContent || '', document.getElementById('print-datum')?.textContent || '');
                });
            });

            tbody.querySelectorAll('.btn-doc-approve').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const d = docs.find(x => x.id === Number(btn.dataset.id));
                    const me = document.getElementById('logged-user-display').textContent || 'Richter/in';
                    await fetch('/api/docs', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: Number(btn.dataset.id), status: 'Genehmigt & Unterzeichnet', signer: me })
                    });
                    // Falls Akte existiert, automatisch in deren Chronologie anhängen
                    if (d && d.az) {
                        const akten = await AktenAPI.getAll();
                        const akte = akten.find(a => a.az === d.az);
                        if (akte) {
                            let nachtraege = [];
                            try {
                                nachtraege = typeof akte.nachtraege === 'string'
                                    ? JSON.parse(akte.nachtraege)
                                    : (akte.nachtraege || []);
                            } catch { nachtraege = []; }
                            nachtraege.push({
                                timestamp: getTimestampDE(),
                                author: me,
                                text: `[Dokument genehmigt & unterzeichnet: ${d.docType}]`
                            });
                            await AktenAPI.update(akte.az, { nachtraege });
                        }
                    }
                    logActivity('Dokument genehmigt', `Dokument #${btn.dataset.id} richterlich unterzeichnet.`);
                    renderPendingDocs();
                });
            });

            tbody.querySelectorAll('.btn-doc-reject').forEach(btn => {
                btn.addEventListener('click', async () => {
                    await fetch('/api/docs', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: Number(btn.dataset.id), status: 'Abgelehnt' })
                    });
                    logActivity('Dokument abgelehnt', `Dokument #${btn.dataset.id} abgelehnt.`);
                    renderPendingDocs();
                });
            });
        } catch {}
    }

    document.getElementById('btn-docgen-send').addEventListener('click', async () => {
        const docType = document.getElementById('docgen-type').value;
        const az = document.getElementById('docgen-az').value.trim() || 'Ohne Az.';
        const datum = document.getElementById('docgen-date').value.trim() || new Date().toLocaleDateString('de-DE');
        const target = document.getElementById('docgen-target').value.trim();
        const laws = document.getElementById('docgen-laws').value.trim();
        const extra = document.getElementById('docgen-extra').value.trim();
        const signer = document.getElementById('docgen-signer').value.trim();
        const body = document.getElementById('docgen-body').value.trim();
        const legal = document.getElementById('docgen-legal').value.trim();
        const assignedTo = document.getElementById('docgen-assign').value.trim() || 'Richterschaft';

        if (!target || !body) return;

        const res = await fetch('/api/docs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ az, docType, datum, target, laws, extra, signer, body, legal, assignedTo })
        });
        if (res.ok) {
            const msg = document.getElementById('docgen-send-msg');
            msg.textContent = `✓ An "${assignedTo}" zur Unterschrift vorgelegt.`;
            msg.classList.remove('hidden');
            setTimeout(() => msg.classList.add('hidden'), 3000);
            logActivity('Dokument vorgelegt', `${docType} (Az. ${az}) an ${assignedTo} zugewiesen.`);
            renderPendingDocs();
        }
    });

    // --- Eigenständiger Haupt-Tab: Dokumenten-Generator ---
    async function renderDocGenTab() {
        applyDocGenLegalTemplate();
        renderPendingDocs();
        const sel = document.getElementById('docgen-load-akte');
        const dateInp = document.getElementById('docgen-date');
        if (!dateInp.value) {
            dateInp.value = new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
        }
        const akten = await AktenAPI.getAll();
        const prev = sel.value;
        sel.innerHTML = '<option value="">-- Frei ausfüllen (ohne Akte) --</option>';
        akten.forEach(a => {
            const opt = document.createElement('option');
            opt.value = a.az;
            opt.textContent = `${a.az} – ${a.beteiligter || a.nachname} (${a.typ})`;
            sel.appendChild(opt);
        });
        if (prev) sel.value = prev;
    }

    document.getElementById('docgen-load-akte').addEventListener('change', async (e) => {
        const az = e.target.value;
        if (!az) return;
        const akten = await AktenAPI.getAll();
        const a = akten.find(x => x.az === az);
        if (!a) return;
        document.getElementById('docgen-az').value = a.az;
        document.getElementById('docgen-target').value = a.beteiligter || `${a.vorname} ${a.nachname}`;
        document.getElementById('docgen-laws').value = a.paragraphen || '';
        document.getElementById('docgen-signer').value = a.bearbeiter || document.getElementById('logged-user-display').textContent || '';
        document.getElementById('docgen-body').value = a.sachverhalt || '';
    });

    document.getElementById('btn-docgen-share')?.addEventListener('click', async () => {
        const docType = document.getElementById('docgen-type').value;
        const az = document.getElementById('docgen-az').value.trim() || 'Ohne Az.';
        const datum = document.getElementById('docgen-date').value.trim() || new Date().toLocaleDateString('de-DE');
        const target = document.getElementById('docgen-target').value.trim() || 'Unbekannt';
        const laws = document.getElementById('docgen-laws').value.trim();
        const extra = document.getElementById('docgen-extra').value.trim();
        const signer = document.getElementById('docgen-signer').value.trim() || 'Richter/in am Amtsgericht Tiergarten';
        const body = document.getElementById('docgen-body').value.trim();
        const legal = document.getElementById('docgen-legal').value.trim();

        if (!body) {
            alert('Bitte gib zuerst einen Begründungstext / Sachverhalt ein.');
            return;
        }

        const res = await fetch('/api/docs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ az, docType, datum, target, laws, extra, signer, body, legal, assignedTo: 'Veröffentlicht' })
        });
        if (res.ok) {
            const data = await res.json();
            const shareUrl = `${window.location.origin}/api/doc-view?id=${data.id}`;
            navigator.clipboard?.writeText(shareUrl).catch(() => {});
            const msg = document.getElementById('docgen-send-msg');
            if (msg) {
                msg.innerHTML = `✓ Link kopiert: <a href="${escapeHtml(shareUrl)}" target="_blank" style="color:var(--link-blue); text-decoration:underline;">PDF-Ansicht öffnen</a>`;
                msg.classList.remove('hidden');
            }
            logActivity('Dokument veröffentlicht', `${docType} (Az. ${az}) als PDF-Direktlink (#${data.id}) erstellt.`);
            renderPendingDocs();
        }
    });

    document.getElementById('btn-docgen-print').addEventListener('click', () => {
        const docType = document.getElementById('docgen-type').value;
        const az = document.getElementById('docgen-az').value.trim() || 'Ohne Az.';
        const datum = document.getElementById('docgen-date').value.trim() || new Date().toLocaleDateString('de-DE');
        const target = document.getElementById('docgen-target').value.trim() || 'Unbekannt';
        const laws = document.getElementById('docgen-laws').value.trim();
        const extra = document.getElementById('docgen-extra').value.trim();
        const signer = document.getElementById('docgen-signer').value.trim() || 'Senatsverwaltung für Justiz und Verbraucherschutz';
        const bodyText = document.getElementById('docgen-body').value.trim();
        const legalText = document.getElementById('docgen-legal').value.trim();

        document.getElementById('print-az').textContent = az;
        document.getElementById('print-datum').textContent = datum;
        document.getElementById('print-doc-title').textContent = docType.toUpperCase();
        document.getElementById('print-signer').textContent = signer;

        const targetLastName = target.trim().split(/\s+/).slice(-1)[0] || '';
        const html = buildOfficialDocHtml(docType, {
            az,
            datum,
            target,
            laws,
            extra,
            reasons: extra ? extra.split(';').map(s => s.trim()).filter(Boolean) : ['Fluchtgefahr (§ 112 Abs. 2 Nr. 2 StPO)'],
            body: bodyText,
            legal: legalText,
            nachname: targetLastName
        });

        document.getElementById('print-doc-body').innerHTML = html;
        logActivity('Dokument erstellt', `${docType} (Az. ${az}) im Dokumenten-Generator gedruckt.`);
        triggerOfficialPrint(az, document.getElementById('print-datum')?.textContent || '');
    });

    document.querySelectorAll('.hb-reason-cb').forEach(cb => {
        cb.addEventListener('change', () => {
            const selected = Array.from(document.querySelectorAll('.hb-reason-cb:checked')).map(el => el.value);
            const extraInp = document.getElementById('doc-extra-input');
            if (extraInp) extraInp.value = selected.join('; ');
        });
    });

    function buildOfficialDocHtml(docType, data) {
        const { az, datum, target, laws, extra, reasons, body, legal, nachname } = data;
        if (docType === 'Haftbefehl') {
            return buildHaftbefehlHtml({ az, datum, target, laws, reasons, body, nachname });
        }

        if (docType === 'Durchsuchungsbeschluss') {
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                    <span style="border: 2px solid #CC0000; color: #CC0000; padding: 3px 9px; font-weight: bold; font-size: 9pt; letter-spacing: 1px;">RICHTERLICHE ANORDNUNG · §§ 102, 105 StPO</span>
                    ${buildPrintStampHtml('DURCHSUCHUNG', datum, 'red')}
                </div>
                <div style="border: 1.5px solid #000; background: #F7F7F7; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5pt;">
                    <div style="font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; border-bottom: 1px solid #999; padding-bottom: 4px;">
                        Amtsgericht Tiergarten – Ermittlungsrichter –
                    </div>
                    <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt;">
                        <tr><td style="width: 28%; padding: 2px 0; font-weight: bold;">Betroffene Person:</td><td style="padding: 2px 0;"><strong>${escapeHtml(target)}</strong></td></tr>
                        <tr><td style="padding: 2px 0; font-weight: bold;">Tatvorwurf:</td><td style="padding: 2px 0;">${escapeHtml(laws || 'Verdacht einer Straftat gemäß Ermittlungsakte')}</td></tr>
                        <tr><td style="padding: 2px 0; font-weight: bold;">Durchsuchungsobjekt:</td><td style="padding: 2px 0;"><strong>${escapeHtml(extra || 'Wohn- und Geschäftsräume sowie mitgeführte Fahrzeuge')}</strong></td></tr>
                    </table>
                </div>
                <p style="margin: 0 0 10px 0;"><strong>I. Beschluss (Anordnung)</strong><br>
                Auf Antrag der Staatsanwaltschaft Berlin wird gemäß §§ 102, 105 StPO die <strong>Durchsuchung</strong> der oben bezeichneten Räumlichkeiten, Fahrzeuge und der Person angeordnet. Zugleich wird die Beschlagnahme verfahrensrelevanter Beweismittel (§ 94 StPO) angeordnet.</p>
                <p style="margin: 0 0 4px 0;"><strong>II. Sachverhalt &amp; Gründe</strong></p>
                <div style="border: 1px solid #999; background: #FAFAFA; padding: 9px 12px; margin-bottom: 12px; white-space: pre-wrap; font-size: 10.5pt;">${escapeHtml(body)}</div>
                <p style="margin: 0 0 8px 0; font-size: 10pt;"><strong>III. Vollstreckung &amp; Rechtsbehelfsbelehrung</strong><br>
                ${escapeHtml(legal || 'Die Durchführung obliegt der Polizei Berlin. Gegen diesen Beschluss ist das Rechtsmittel der Beschwerde (§ 304 StPO) beim Amtsgericht Tiergarten zulässig.')}</p>
                <div style="border: 1px dashed #666; padding: 7px 10px; margin-top: 10px; font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #333;">
                    <strong>Durchsuchungsvermerk (Polizei Berlin):</strong> Durchgeführt am: ____________ von _____ bis _____ Uhr · Sicherstellungen: ☐ Ja ☐ Nein · Beamter: _____________________
                </div>
                ${buildPrintQrBoxHtml(az, nachname, datum)}
            `;
        }

        if (docType === 'Urteil') {
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                    <span style="border: 1.5px solid #003366; color: #003366; padding: 3px 9px; font-weight: bold; font-size: 9pt; letter-spacing: 1px;">AMTSGERICHT TIERGARTEN / LANDGERICHT BERLIN</span>
                    ${buildPrintStampHtml('IM NAMEN DES VOLKES', datum, 'blue')}
                </div>
                <div style="text-align:center; font-size:13pt; font-weight:bold; letter-spacing:2.5px; margin-bottom:14px;">
                    IM NAMEN DES VOLKES
                </div>
                <div style="border: 1.5px solid #000; background: #F7F7F7; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5pt;">
                    <div style="font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; border-bottom: 1px solid #999; padding-bottom: 4px;">
                        Strafkammer – Urteilsausfertigung
                    </div>
                    <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt;">
                        <tr><td style="width: 28%; padding: 2px 0; font-weight: bold;">In der Strafsache gegen:</td><td style="padding: 2px 0;"><strong>${escapeHtml(target)}</strong></td></tr>
                        <tr><td style="padding: 2px 0; font-weight: bold;">Wegen:</td><td style="padding: 2px 0;">${escapeHtml(laws || 'Gemäß Anklageschrift der Staatsanwaltschaft Berlin')}</td></tr>
                        <tr><td style="padding: 2px 0; font-weight: bold;">Verkündet am:</td><td style="padding: 2px 0;">${escapeHtml(datum)}</td></tr>
                    </table>
                </div>
                <p style="margin: 0 0 4px 0;"><strong>I. Urteilsformel (Tenor)</strong></p>
                <div style="border: 1.5px solid #003366; background: #F2F6FA; padding: 9px 12px; margin-bottom: 12px; font-size: 10.5pt;">
                    <strong>${escapeHtml(extra || 'Der/Die Angeklagte wird schuldig gesprochen und nach Maßgabe der gesetzlichen Bestimmungen verurteilt.')}</strong>
                </div>
                <p style="margin: 0 0 4px 0;"><strong>II. Festgestellter Sachverhalt, Beweiswürdigung &amp; Strafzumessung</strong></p>
                <div style="border: 1px solid #999; background: #FAFAFA; padding: 9px 12px; margin-bottom: 12px; white-space: pre-wrap; font-size: 10.5pt;">${escapeHtml(body)}</div>
                <p style="margin: 0 0 8px 0; font-size: 10pt;"><strong>III. Kostenentscheidung &amp; Rechtsmittelbelehrung</strong><br>
                ${escapeHtml(legal || 'Die Kosten des Verfahrens trägt der/die Verurteilte (§ 465 StPO). Gegen dieses Urteil ist das Rechtsmittel der Berufung oder Revision zulässig, das binnen einer Woche nach Verkündung schriftlich oder zu Protokoll der Geschäftsstelle einzulegen ist.')}</p>
                ${buildPrintQrBoxHtml(az, nachname, datum)}
            `;
        }

        if (docType === 'Strafbefehl') {
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                    <span style="border: 1.5px solid #003366; color: #003366; padding: 3px 9px; font-weight: bold; font-size: 9pt; letter-spacing: 1px;">AMTSGERICHT TIERGARTEN · STRAFBEFEHLSVERFAHREN · § 407 StPO</span>
                    ${buildPrintStampHtml('STRAFBEFEHL', datum, 'blue')}
                </div>
                <div style="border: 1.5px solid #000; background: #F7F7F7; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5pt;">
                    <div style="font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; border-bottom: 1px solid #999; padding-bottom: 4px;">
                        Amtsgericht Tiergarten – Strafrichter –
                    </div>
                    <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt;">
                        <tr><td style="width: 28%; padding: 2px 0; font-weight: bold;">Angeschuldigte(r):</td><td style="padding: 2px 0;"><strong>${escapeHtml(target)}</strong></td></tr>
                        <tr><td style="padding: 2px 0; font-weight: bold;">Angewandte Vorschriften:</td><td style="padding: 2px 0;">${escapeHtml(laws || 'Gemäß Antrag der Staatsanwaltschaft Berlin')}</td></tr>
                    </table>
                </div>
                <p style="margin: 0 0 4px 0;"><strong>I. Festgesetzte Rechtsfolge (Tenor)</strong></p>
                <div style="border: 1.5px solid #003366; background: #F2F6FA; padding: 9px 12px; margin-bottom: 12px; font-size: 10.5pt;">
                    Auf Antrag der Staatsanwaltschaft Berlin wird gegen Sie gemäß § 407 StPO folgende Rechtsfolge festgesetzt:<br>
                    <strong>${escapeHtml(extra || 'Geldstrafe gemäß gesetzlicher Bestimmung')}</strong>
                </div>
                <p style="margin: 0 0 4px 0;"><strong>II. Zur Last gelegter Sachverhalt</strong></p>
                <div style="border: 1px solid #999; background: #FAFAFA; padding: 9px 12px; margin-bottom: 12px; white-space: pre-wrap; font-size: 10.5pt;">${escapeHtml(body)}</div>
                <p style="margin: 0 0 8px 0; font-size: 10pt;"><strong>III. Kosten &amp; Rechtsbehelfsbelehrung</strong><br>
                ${escapeHtml(legal || 'Sie tragen die Kosten des Verfahrens (§ 465 StPO). Gegen diesen Strafbefehl können Sie innerhalb von zwei Wochen nach Zustellung schriftlich oder zu Protokoll der Geschäftsstelle Einspruch einlegen. Wird kein rechtzeitiger Einspruch erhoben, steht der Strafbefehl einem rechtskräftigen Urteil gleich.')}</p>
                ${buildPrintQrBoxHtml(az, nachname, datum)}
            `;
        }

        if (docType === 'Einstellungsverfügung') {
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                    <span style="border: 1.5px solid #555; color: #555; padding: 3px 9px; font-weight: bold; font-size: 9pt; letter-spacing: 1px;">STAATSANWALTSCHAFT BERLIN · VERFAHRENSABSCHLUSS</span>
                    ${buildPrintStampHtml('EINGESTELLT', datum, 'gray')}
                </div>
                <div style="border: 1.5px solid #000; background: #F7F7F7; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5pt;">
                    <div style="font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; border-bottom: 1px solid #999; padding-bottom: 4px;">
                        Staatsanwaltschaft Berlin – Dezernat für Ermittlungsverfahren –
                    </div>
                    <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt;">
                        <tr><td style="width: 28%; padding: 2px 0; font-weight: bold;">Ermittlungsverfahren gegen:</td><td style="padding: 2px 0;"><strong>${escapeHtml(target)}</strong></td></tr>
                        <tr><td style="padding: 2px 0; font-weight: bold;">Wegen:</td><td style="padding: 2px 0;">${escapeHtml(laws || 'Des bekannten Tatvorwurfs')}</td></tr>
                    </table>
                </div>
                <p style="margin: 0 0 10px 0;"><strong>I. Verfügung</strong><br>
                Das vorbezeichnete Ermittlungsverfahren wird gemäß <strong>§ 170 Abs. 2 StPO</strong> eingestellt.</p>
                <p style="margin: 0 0 4px 0;"><strong>II. Gründe</strong></p>
                <div style="border: 1px solid #999; background: #FAFAFA; padding: 9px 12px; margin-bottom: 12px; white-space: pre-wrap; font-size: 10.5pt;">${escapeHtml(body)}</div>
                <p style="margin: 0 0 8px 0; font-size: 10pt;"><strong>III. Rechtsbehelfsbelehrung</strong><br>
                ${escapeHtml(legal || 'Gegen diesen Bescheid steht dem Verletzten, der zugleich Antragsteller ist, binnen zwei Wochen nach Bekanntmachung die Beschwerde an den Generalstaatsanwalt in Berlin zu (§ 172 Abs. 1 StPO).')}</p>
                ${buildPrintQrBoxHtml(az, nachname, datum)}
            `;
        }

        if (docType === 'Schöffen-Ladung') {
            return `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                    <span style="border: 1.5px solid #1B5E20; color: #1B5E20; padding: 3px 9px; font-weight: bold; font-size: 9pt; letter-spacing: 1px;">AMTLICHE BERUFUNG · EHRENAMTLICHER RICHTERDIENST · § 45 GVG</span>
                    ${buildPrintStampHtml('BERUFEN', datum, 'green')}
                </div>
                <div style="border: 1.5px solid #000; background: #F7F7F7; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5pt;">
                    <div style="font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; border-bottom: 1px solid #999; padding-bottom: 4px;">
                        Der Präsident des Amtsgerichts Tiergarten – Schöffengeschäftsstelle –
                    </div>
                    <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt;">
                        <tr><td style="width: 28%; padding: 2px 0; font-weight: bold;">Berufene Person:</td><td style="padding: 2px 0;"><strong>${escapeHtml(target)}</strong></td></tr>
                    </table>
                </div>
                <p style="margin: 0 0 10px 0;"><strong>I. Berufung zum Schöffendienst</strong><br>
                Sehr geehrte(r) <strong>${escapeHtml(target)}</strong>, auf Grundlage Ihrer Bewerbung / der Vorschlagsliste werden Sie hiermit gemäß § 45 GVG zum ehrenamtlichen Schöffendienst am Amtsgericht Tiergarten berufen.</p>
                <p style="margin: 0 0 4px 0;"><strong>II. Termin &amp; Hinweise</strong></p>
                <div style="border: 1px solid #999; background: #FAFAFA; padding: 9px 12px; margin-bottom: 12px; white-space: pre-wrap; font-size: 10.5pt;">${escapeHtml(extra || body || 'Die genaue Terminladung zu den Hauptverhandlungen erfolgt gesondert.')}</div>
                <p style="margin: 0 0 8px 0; font-size: 10pt;"><strong>III. Rechtliche Hinweise</strong><br>
                ${escapeHtml(legal || 'Das Schöffenamt ist ein Ehrenamt. Schöffen unterliegen der richterlichen Unabhängigkeit sowie der gesetzlichen Verschwiegenheitspflicht über den Hergang der Beratung und Abstimmung (§ 43 DRiG).')}</p>
                ${buildPrintQrBoxHtml(az, nachname, datum)}
            `;
        }

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <span style="border: 1.5px solid #003366; color: #003366; padding: 3px 9px; font-weight: bold; font-size: 9pt; letter-spacing: 1px;">AMTLICHE AUSFERTIGUNG · JUSTIZ BERLIN</span>
                ${buildPrintStampHtml(docType, datum)}
            </div>
            <div style="border: 1.5px solid #000; background: #F7F7F7; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5pt;">
                <div style="font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; border-bottom: 1px solid #999; padding-bottom: 4px;">
                    Senatsverwaltung für Justiz und Verbraucherschutz – Land Berlin
                </div>
                <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt;">
                    <tr><td style="width: 28%; padding: 2px 0; font-weight: bold;">Betroffene Person:</td><td style="padding: 2px 0;"><strong>${escapeHtml(target)}</strong></td></tr>
                    ${laws ? `<tr><td style="padding: 2px 0; font-weight: bold;">Rechtsgrundlage:</td><td style="padding: 2px 0;">${escapeHtml(laws)}</td></tr>` : ''}
                </table>
            </div>
            ${extra ? `<p style="margin: 0 0 10px 0;"><strong>I. Anordnung / Maßnahme</strong><br>${escapeHtml(extra)}</p>` : ''}
            <p style="margin: 0 0 4px 0;"><strong>${extra ? 'II.' : 'I.'} Begründung / Beschlusstext</strong></p>
            <div style="border: 1px solid #999; background: #FAFAFA; padding: 9px 12px; margin-bottom: 12px; white-space: pre-wrap; font-size: 10.5pt;">${escapeHtml(body)}</div>
            ${legal ? `<p style="margin: 0 0 8px 0; font-size: 10pt;"><strong>Rechtsmittelbelehrung / Hinweis</strong><br><span style="white-space:pre-wrap;">${escapeHtml(legal)}</span></p>` : ''}
            ${buildPrintQrBoxHtml(az, nachname, datum)}
        `;
    }

    function buildHaftbefehlHtml({ az, datum, target, laws, reasons, body, nachname }) {
        const allReasons = [
            'Flucht (§ 112 Abs. 2 Nr. 1 StPO)',
            'Fluchtgefahr (§ 112 Abs. 2 Nr. 2 StPO)',
            'Verdunkelungsgefahr (§ 112 Abs. 2 Nr. 3 StPO)',
            'Schwere der Tat (§ 112 Abs. 3 StPO)',
            'Wiederholungsgefahr (§ 112a StPO)'
        ];
        const activeSet = new Set(reasons || []);
        const checklistHtml = allReasons.map(r => {
            const isChecked = activeSet.has(r);
            return `<div style="margin: 2px 0; ${isChecked ? 'font-weight: bold; color: #000;' : 'color: #666;'}">${isChecked ? '☑' : '☐'} ${escapeHtml(r)}</div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                <span style="border: 2px solid #CC0000; color: #CC0000; padding: 3px 9px; font-weight: bold; font-size: 9pt; letter-spacing: 1px;">EILBEDÜRFTIG · VOLLSTRECKUNGSAUFTRAG · § 114 StPO</span>
                ${buildPrintStampHtml('HAFTBEFEHL', datum, 'red')}
            </div>

            <div style="border: 1.5px solid #000; background: #F7F7F7; padding: 10px 14px; margin-bottom: 14px; font-size: 10.5pt;">
                <div style="font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px; border-bottom: 1px solid #999; padding-bottom: 4px;">
                    Amtsgericht Tiergarten – Ermittlungsrichter –
                </div>
                <table style="width: 100%; border-collapse: collapse; font-size: 10.5pt;">
                    <tr><td style="width: 24%; padding: 2px 0; font-weight: bold;">Beschuldigte(r):</td><td style="padding: 2px 0;"><strong>${escapeHtml(target)}</strong></td></tr>
                    <tr><td style="padding: 2px 0; font-weight: bold;">Tatvorwurf:</td><td style="padding: 2px 0;">${escapeHtml(laws || 'Verdacht einer Straftat gemäß Ermittlungsakte')}</td></tr>
                </table>
            </div>

            <p style="margin: 0 0 10px 0;"><strong>I. Anordnung (Tenor)</strong><br>
            Auf Antrag der Staatsanwaltschaft Berlin wird gegen den/die vorgenannte(n) Beschuldigte(n) gemäß §§ 112, 114 StPO die <strong>Untersuchungshaft</strong> angeordnet.</p>

            <p style="margin: 0 0 4px 0;"><strong>II. Dringender Tatverdacht &amp; Gründe</strong></p>
            <div style="border: 1px solid #999; background: #FAFAFA; padding: 9px 12px; margin-bottom: 12px; white-space: pre-wrap; font-size: 10.5pt;">${escapeHtml(body)}</div>

            <p style="margin: 0 0 4px 0;"><strong>III. Haftgründe (§§ 112, 112a StPO)</strong></p>
            <div style="border: 1px solid #999; padding: 8px 12px; margin-bottom: 12px; font-size: 10pt; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 16px;">
                ${checklistHtml}
            </div>

            <p style="margin: 0 0 8px 0; font-size: 10pt;"><strong>IV. Vollstreckungsauftrag &amp; Rechtsbehelfsbelehrung (§§ 114b, 115 StPO)</strong><br>
            Die Vollstreckung dieses Haftbefehls obliegt der Polizei Berlin. Der/die Beschuldigte ist unverzüglich, spätestens am Tage nach der Ergreifung, dem zuständigen Gericht vorzuführen. Gegen diesen Haftbefehl ist die Beschwerde (§ 304 StPO) sowie jederzeit der Antrag auf gerichtliche Haftprüfung (§ 117 StPO) zulässig.</p>

            <div style="border: 1px dashed #666; padding: 7px 10px; margin-top: 10px; font-family: Arial, Helvetica, sans-serif; font-size: 8.5pt; color: #333;">
                <strong>Vollzugsvermerk (Polizei Berlin):</strong> Festgenommen am: ________________ um: ________ Uhr · Dienststelle / Beamter: ______________________________
            </div>

            ${buildPrintQrBoxHtml(az, nachname, datum)}
        `;
    }

    function buildPrintStampHtml(label, datum, variant) {
        const lower = String(label || '').toLowerCase();
        let cls = 'print-stamp';
        if (variant === 'red' || (!variant && (lower.includes('anklage') || lower.includes('haft') || lower.includes('durchsuch')))) {
            cls += ' print-stamp-red';
        } else if (variant === 'green' || (!variant && (lower.includes('beschluss') || lower.includes('abgeschlossen') || lower.includes('beruf') || lower.includes('freigegeben')))) {
            cls += ' print-stamp-green';
        } else if (variant === 'gray' || (!variant && lower.includes('eingestellt'))) {
            cls += ' print-stamp-gray';
        }
        return `<div class="${cls}">${escapeHtml(label || 'AMTLICH')}<small>${escapeHtml(datum || '')}</small></div>`;
    }

    function buildPrintQrBoxHtml(az, nachname, datum) {
        const eAkteId = generateEAkteId(az, datum);
        const params = new URLSearchParams();
        if (az && az !== 'Ohne Az.') params.set('az', az);
        if (nachname) params.set('name', nachname);
        params.set('id', eAkteId);
        const qs = params.toString();
        const verifyUrl = `${window.location.origin}/#auskunft${qs ? `?${qs}` : ''}`;
        const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=2&data=${encodeURIComponent(verifyUrl)}`;
        return `
            <div class="print-qr-box">
                <img src="${qrImgUrl}" alt="QR-Code Online-Auskunft" class="print-qr-img">
                <div>
                    <strong>Elektronische Echtheitsprüfung &amp; Online-Aktenauskunft</strong><br>
                    QR-Code scannen für direkten Vorgangsabruf${az ? ` (Az. ${escapeHtml(az)})` : ''}<br>
                    <span style="font-family:monospace;">eAkte-Prüf-ID: ${escapeHtml(eAkteId)}</span>
                </div>
            </div>
        `;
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
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="24" viewBox="0 0 ${totalW} 24" style="display:block; margin:0 auto;">${bars.join('')}</svg><div style="font-family:Consolas,monospace; font-size:7pt; letter-spacing:1px; margin-top:2px;">*${escapeHtml(clean)}*</div>`;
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

    function triggerOfficialPrint(az, datum) {
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const ts = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())} Uhr`;
        const eAkteId = generateEAkteId(az, datum || ts);

        const runAz = document.getElementById('print-running-az');
        const runMeta = document.getElementById('print-running-meta');
        const sigHash = document.getElementById('print-sig-hash');
        const barcodeEl = document.getElementById('print-barcode');
        const handSigEl = document.getElementById('print-handwritten-sig');
        const signerText = document.getElementById('print-signer')?.textContent || '';

        if (runAz) runAz.textContent = az ? `Geschäftszeichen: ${az}` : '';
        if (runMeta) runMeta.textContent = `Ausgedruckt: ${ts} · eAkte-ID: ${eAkteId}`;
        if (sigHash) sigHash.textContent = `Elektronische Prüfsumme: ${eAkteId} · Ausfertigung: ${ts}`;
        if (barcodeEl) barcodeEl.innerHTML = az ? generateBarcodeSvg(az) : '';
        if (handSigEl) {
            const cleanSig = signerText.split('(')[0].split('–')[0].trim();
            handSigEl.textContent = cleanSig.length <= 36 ? cleanSig : '';
        }

        const imgs = Array.from(document.querySelectorAll('#print-document img'));
        const pending = imgs.filter(img => !img.complete);
        if (pending.length === 0) {
            window.print();
            return;
        }
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            window.print();
        };
        let remaining = pending.length;
        pending.forEach(img => {
            const onDone = () => { if (--remaining <= 0) finish(); };
            img.addEventListener('load', onDone, { once: true });
            img.addEventListener('error', onDone, { once: true });
        });
        setTimeout(finish, 900);
    }

    async function renderAccountsIntern() {
        const tbody = document.getElementById('intern-accounts-tbody');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5">Lade Accounts...</td></tr>';
        try {
            const res = await fetch('/api/accounts');
            if (!res.ok) {
                tbody.innerHTML = '<tr><td colspan="5">Keine Berechtigung oder Fehler beim Laden.</td></tr>';
                return;
            }
            const accounts = await res.json();
            if (!accounts.length) {
                tbody.innerHTML = '<tr><td colspan="5">Noch keine zusätzlichen Dienst-Accounts angelegt.</td></tr>';
                return;
            }
            const permLabels = {
                akten: 'Akten',
                akten_edit: 'Status/PDF',
                akten_delete: 'Löschen',
                gesetze: 'Gesetze',
                logs: 'Log',
                roles: 'Admin'
            };
            tbody.innerHTML = '';
            accounts.forEach(acc => {
                const badges = (acc.perms || [])
                    .filter(p => p !== 'login')
                    .map(p => `<span class="law-book-chip" style="margin-right:4px;">${escapeHtml(permLabels[p] || p)}</span>`)
                    .join('');
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td class="mono-bold">${escapeHtml(acc.username)}</td>
                    <td>${escapeHtml(acc.displayName)}</td>
                    <td>${badges || 'Nur Login'}</td>
                    <td>${escapeHtml(acc.createdAt || '')}</td>
                    <td><button type="button" class="btn-secondary btn-small btn-danger-outline btn-del-account" data-user="${escapeHtml(acc.username)}">Löschen</button></td>
                `;
                tbody.appendChild(tr);
            });
            tbody.querySelectorAll('.btn-del-account').forEach(btn => {
                btn.addEventListener('click', async () => {
                    const user = btn.dataset.user;
                    const ok = await showConfirmModal(`Möchtest du den Account „${user}“ wirklich unwiderruflich löschen?`);
                    if (!ok) return;
                    const delRes = await fetch(`/api/accounts?username=${encodeURIComponent(user)}`, { method: 'DELETE' });
                    if (delRes.ok) {
                        logActivity('Account gelöscht', `Dienst-Account "${user}" wurde entfernt.`);
                        renderAccountsIntern();
                    }
                });
            });
        } catch {
            tbody.innerHTML = '<tr><td colspan="5">Fehler beim Laden der Accounts.</td></tr>';
        }
    }

    const formAddAccount = document.getElementById('form-add-account');
    if (formAddAccount) {
        formAddAccount.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('acc-username').value.trim();
            const displayName = document.getElementById('acc-displayname').value.trim();
            const password = document.getElementById('acc-password').value;
            const perms = Array.from(document.querySelectorAll('.acc-perm-cb:checked')).map(cb => cb.value);
            const msgEl = document.getElementById('acc-save-msg');

            const res = await fetch('/api/accounts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, displayName, password, perms })
            });
            if (res.ok) {
                logActivity('Account angelegt', `Dienst-Account "${username}" (${displayName}) wurde erstellt/aktualisiert.`);
                formAddAccount.reset();
                if (msgEl) {
                    msgEl.textContent = `✓ Account "${username}" gespeichert.`;
                    msgEl.classList.remove('hidden');
                    setTimeout(() => msgEl.classList.add('hidden'), 3000);
                }
                renderAccountsIntern();
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || 'Account konnte nicht angelegt werden.');
            }
        });
    }

    async function renderDiscordSettingsIntern() {
        const sel = document.getElementById('set-guild-select');
        const idInp = document.getElementById('set-guild-id');
        const bekInp = document.getElementById('set-webhook-bek');
        const einInp = document.getElementById('set-webhook-eingang');
        const besInp = document.getElementById('set-webhook-beschluss');
        if (!sel || !idInp) return;

        try {
            const res = await fetch('/api/settings');
            if (!res.ok) return;
            const cfg = await res.json();

            idInp.value = cfg.discord_guild_id || '';
            if (bekInp) bekInp.value = cfg.webhook_bekanntmachungen || '';
            if (einInp) einInp.value = cfg.webhook_eingang || '';
            if (besInp) besInp.value = cfg.webhook_beschluss || '';

            sel.innerHTML = '<option value="">-- Manuelle Server-ID verwenden --</option>';
            (cfg.guilds || []).forEach(g => {
                const opt = document.createElement('option');
                opt.value = g.id;
                opt.textContent = `${g.name} (${g.id})`;
                if (g.id === cfg.discord_guild_id) opt.selected = true;
                sel.appendChild(opt);
            });
        } catch {}
    }

    const setGuildSelect = document.getElementById('set-guild-select');
    if (setGuildSelect) {
        setGuildSelect.addEventListener('change', () => {
            if (setGuildSelect.value) {
                document.getElementById('set-guild-id').value = setGuildSelect.value;
            }
        });
    }

    const formDiscordSettings = document.getElementById('form-discord-settings');
    if (formDiscordSettings) {
        formDiscordSettings.addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                discord_guild_id: document.getElementById('set-guild-id').value.trim(),
                webhook_bekanntmachungen: document.getElementById('set-webhook-bek').value.trim(),
                webhook_eingang: document.getElementById('set-webhook-eingang').value.trim(),
                webhook_beschluss: document.getElementById('set-webhook-beschluss').value.trim()
            };
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const msgEl = document.getElementById('settings-save-msg');
            if (res.ok) {
                logActivity('Discord-Einstellungen geändert', `Server-ID (${payload.discord_guild_id || 'Standard'}) & Webhooks aktualisiert.`);
                if (msgEl) {
                    msgEl.textContent = '✓ Einstellungen gespeichert – Rollen werden neu geladen...';
                    msgEl.classList.remove('hidden');
                    setTimeout(() => msgEl.classList.add('hidden'), 3500);
                }
                renderRolesIntern();
            } else {
                alert('Fehler beim Speichern der Discord-Einstellungen.');
            }
        });
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
});
