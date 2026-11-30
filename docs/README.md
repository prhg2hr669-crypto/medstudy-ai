# MedStudy AI — documentazione

Questa cartella è la memoria permanente del progetto. Si riprende il lavoro da **IMPLEMENTATION_STATUS.md**.

| File | Contenuto |
|---|---|
| [MASTER_BLUEPRINT.md](MASTER_BLUEPRINT.md) | La visione del fondatore (blueprint e brief di esecuzione autonoma) |
| [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) | Cosa esiste e funziona oggi, cosa manca, prossimo passo esatto |
| [DECISION_LOG.md](DECISION_LOG.md) | Decisioni prese, con motivazione |
| [ROADMAP.md](ROADMAP.md) | Fasi, gate, ordine di costruzione |
| [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) | Requisiti di prodotto (D2) |
| [COMPETITIVE_ANALYSIS.md](COMPETITIVE_ANALYSIS.md) | Analisi strategica e concorrenti (D1) |
| [TECH_ARCHITECTURE.md](TECH_ARCHITECTURE.md) | Architettura tecnica (D3) |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Schema del database |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | API HTTP e contratti tra moduli |
| [TESTING_STRATEGY.md](TESTING_STRATEGY.md) | Strategia e comandi di test |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Linguaggio visivo Lumen (D4) |
| [HEARTLAB_SPEC.md](HEARTLAB_SPEC.md) | Specifica HeartLab (D5) e audit dell'asset 3D |
| [COST_TRACKER.md](COST_TRACKER.md) | Modello di costo e registro delle spese (D7) |

## Sintesi esecutiva della Fase 0 (29 novembre 2026)

Raccomandazione: partire dal **cuore**, non da sette ambienti. La prima versione deve essere un "Cardio Core": AI Professor contestuale + HeartLab 3D con ciclo cardiaco vivo + workspace documenti + simulatore di esame orale in italiano, tutti agganciati allo stesso grafo di argomenti. La visione resta intatta; cambia l'ordine con cui la costruiamo.

**Fatti, ipotesi e raccomandazioni sono separati in tutto il documento.** Prezzi e dati di mercato sono verificati su fonti aperte il 29 novembre 2026 (link nelle singole sezioni); tutto il resto è marcato come ipotesi.

### I 10 risultati principali

1. **Lo studio da PDF con AI è ormai una commodity gratuita.** NotebookLM genera flashcard, quiz, guide di studio, audio e video overview ([Google, set. 2025](https://blog.google/technology/google-labs/notebooklm-student-features/)); ChatGPT ha una "study mode" anche per il piano Free dal 29 luglio 2025 ([OpenAI](https://openai.com/index/chatgpt-study-mode/)). La Fase 1 del blueprint (upload PDF, riassunti, quiz, flashcard) è necessaria ma non differenzia.
2. **I grandi player sono in inglese e centrati sugli USMLE.** AMBOSS costa $19,99/mese o $12,50/mese annuale ([pricing](https://www.amboss.com/int/pricing)); Lecturio dichiara che "la maggior parte del materiale è in inglese" ([Lecturio IT](https://www.lecturio.com/medical/medical-students-it/)). Le piattaforme italiane trovate puntano all'SSM, non agli esami di corso.
3. **L'esame orale è il nostro cuneo locale più forte (ipotesi da validare).** Un esaminatore AI in italiano che fa domande di follow-up, trova le lacune e rimanda al punto giusto del 3D non è servito dai Qbank americani a scelta multipla.
4. **Sull'anatomia 3D "di catalogo" non si vince.** Visible Body costa 22,99 € una tantum sull'App Store italiano, è in italiano, 4,8 stelle su 4,5K valutazioni ([App Store](https://apps.apple.com/it/app/id1117998129)); Complete Anatomy costa $74,99/anno per studenti ([store](https://store.3d4medical.com/complete-anatomy/license/student)). Vinciamo con anatomia che *spiega se stessa*: fisiologia in movimento + AI contestuale + clinica collegata.
5. **Il "paziente virtuale con AI" non è più nuovo.** Full Code offre 300+ casi con conversazioni AI a $11,99/mese ([pricing](https://fullcodemedical.com/pricing/)). La differenza la fa un motore deterministico rivisto da medici, con parametri vitali calcolati da un modello fisiologico e collegato a 3D ed esami.
6. **Il semestre filtro è enorme ma non è il nostro ingresso.** 64.825 iscritti nel 2025/26, di cui 54.313 a Medicina ([QuiFinanza](https://quifinanza.it/salute/test-medicina-2025-iscritti-semestre-filtro/922234/)); circa 17.000 posti statali a Medicina ([Il Post](https://www.ilpost.it/2026/01/09/graduatorie-semestre-filtro-accesso-universita-medicina/)). È però stagionale e già presidiato da strumenti gratuiti ufficiali (Mood/TheFaculty con allenatore AI in 44 atenei, [Avvenire](https://www.avvenire.it/attualita/il-semestre-filtro-degli-aspiranti-medici-si-prepara-con-quiz-piattaforme-e-ia_113188)). Utile più avanti come canale di acquisizione gratuito.
7. **Il costo AI per utente testuale è di centesimi.** Claude Haiku 5.5 costa $0,10 / $0,50 per milione di token ([Anthropic](https://platform.claude.com/docs/en/about-claude/pricing)). Stimiamo circa $0,85 al mese per un utente Premium tipico. Il vero rischio di costo è la **voce** (GPT-Live a $0,05/minuto, [OpenAI](https://developers.openai.com/api/docs/pricing)): va limitata a quote nel piano Pro.
8. **Il costo iniziale vero è la revisione medica e il lavoro 3D, non l'infrastruttura.** L'infrastruttura parte da circa $46/mese; un revisore medico part-time è la spesa che conta (ipotesi in D7).
9. **Normativa gestibile se la progettiamo da subito.** Gli obblighi AI Act "alto rischio" per l'istruzione (Allegato III) slittano al 2 dicembre 2027; il Digital Omnibus è in Gazzetta UE dal 24 luglio 2026 ([Garrigues](https://www.garrigues.com/en_GB/garrigues-digital/ai-digital-omnibus-regulation-has-been-published-redefining-deadlines-and)). Le licenze istituzionali che valutano gli apprendimenti potrebbero ricadervi. Per l'MDR conta la destinazione d'uso dichiarata: restiamo rigorosamente educativi.
10. **Esiste un asset 3D del cuore utilizzabile commercialmente.** I modelli di organo dello Human Reference Atlas (HuBMAP), cuore maschile e femminile in GLB, sono rilasciati in CC BY 4.0 ([CCF library](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html)). Il livello di dettaglio interno (valvole, sistema di conduzione) va verificato con un audit.

### Proposta di valore

**L'unico ambiente in cui uno stesso argomento si studia con quattro lenti collegate: anatomia 3D, fisiologia simulata, caso clinico ed esame, in italiano e sul programma del proprio ateneo.** Nessuno dei concorrenti analizzati collega le quattro lenti in un unico grafo di argomenti (valutazione nostra, basata sulle pagine prodotto consultate).

### Decisioni che spettano ad Antonio

- Approvare il cambio d'ordine: HeartLab v1 dentro la Fase 1 invece che in Fase 3.
- Approvare l'uso del cuore HRA (CC BY 4.0, con attribuzione) come base del modello 3D.
- Creare un repository GitHub per codice e documentazione e collegarlo al progetto.
- Avviare la validazione: 20 interviste e un sondaggio con almeno 150 studenti (script in D2).
- Valutare un revisore medico part-time (unica spesa ricorrente significativa nei primi mesi; nessuna spesa avviata).