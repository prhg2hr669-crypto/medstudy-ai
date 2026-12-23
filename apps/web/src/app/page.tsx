import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FileText, FlaskConical, HeartPulse, Layers, Mic, Orbit, ShieldCheck, Sparkles, Stethoscope, WifiOff } from 'lucide-react';
import { PLANS, PLAN_IDS } from '@medstudy/ai';
import { getCurrentUser } from '@/server/session';
import { ModelTraces } from '@/components/viz/ModelTraces';
import { Logo } from '@/components/shell/AppShell';
import { LinkButton } from '@/components/ui';

export const dynamic = 'force-dynamic';

const ENVIRONMENTS = [
  { icon: HeartPulse, title: 'HeartLab', text: 'Un cuore anatomico 3D che batte seguendo un modello fisiologico a circuito chiuso: valvole, pressioni, volumi, ECG e toni sincronizzati.' },
  { icon: Sparkles, title: 'Professore AI', text: 'Spiega con quattro strategie, cita sempre le fonti, dichiara l’incertezza e ti interroga. Funziona anche offline, gratis, sulle schede curate.', ai: true },
  { icon: Stethoscope, title: 'Ospedale virtuale', text: 'Un paziente con dolore toracico in pronto soccorso: anamnesi in linguaggio naturale, esame obiettivo, ECG a 12 derivazioni, decisioni a tempo, debriefing.' },
  { icon: FlaskConical, title: 'BioLab', text: 'Prima prevedi, poi esegui l’esperimento sul modello: Frank–Starling, postcarico, contrattilità, frequenza. Ogni esperimento dichiara i suoi limiti.' },
  { icon: Mic, title: 'Esame orale', text: 'Un esaminatore che fa domande, chiede di approfondire ciò che manca e corregge gli errori tipici. Anche a voce.' },
  { icon: Orbit, title: 'Universo della conoscenza', text: 'Ogni argomento è una stella collegata ai suoi prerequisiti: si accende quando inizi a studiarlo e brilla di più man mano che lo consolidi.' },
  { icon: Layers, title: 'Flashcard e quiz', text: 'Ripetizione spaziata FSRS, quiz che partono dai tuoi punti deboli, errori che diventano flashcard.' },
  { icon: FileText, title: 'I tuoi documenti', text: 'Carica appunti e slide: argomenti riconosciuti, riassunto con le pagine, flashcard e domande dal tuo testo.' },
];

export default async function Landing() {
  const user = await getCurrentUser();
  if (user?.profile?.onboardingCompletedAt) redirect('/oggi');
  if (user?.role === 'reviewer') redirect('/revisione');
  return (
    <div className="relative overflow-hidden">
      <div className="hero-aurora pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <div className="grid-field pointer-events-none absolute inset-x-0 top-0 -z-10 h-[720px]" aria-hidden />
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Link href="/" className="flex items-center gap-2.5">
          <Logo className="size-7" />
          <span className="wordmark text-xs text-pearl">MedStudy AI</span>
        </Link>
        <nav className="flex items-center gap-2">
          {user ? (
            <LinkButton href="/benvenuto" variant="primary" size="sm">
              Completa il profilo
            </LinkButton>
          ) : (
            <>
              <LinkButton href="/accedi" variant="ghost" size="sm">
                Accedi
              </LinkButton>
              <LinkButton href="/registrati" variant="primary" size="sm">
                Crea un account
              </LinkButton>
            </>
          )}
        </nav>
      </header>

      <section className="mx-auto grid grid-cols-1 max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.05fr_1fr] md:pt-20">
        <div className="animate-rise">
          <div className="eyebrow mb-4">Medicina e Chirurgia · cardiovascolare</div>
          <h1 className="font-serif text-5xl leading-[1.02] text-pearl md:text-7xl">
            La medicina,
            <br />
            <em className="text-ice">vista dall’interno.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-pearl-2">
            Un ecosistema di apprendimento dove l’anatomia si muove con la fisiologia, i casi clinici rispondono alle tue decisioni e un professore AI ti
            spiega, ti interroga e ti dice da dove vengono le sue risposte.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton href={user ? '/benvenuto' : '/registrati'} variant="primary" size="lg">
              Inizia gratis
            </LinkButton>
            <LinkButton href="#ambienti" variant="secondary" size="lg">
              Scopri gli ambienti
            </LinkButton>
          </div>
          <p className="mt-5 flex items-center gap-2 text-xs text-pearl-3">
            <ShieldCheck className="size-4 text-ok" aria-hidden />
            Solo uso didattico. Nessun dato di pazienti reali. Nessuna pubblicità.
          </p>
        </div>
        <div className="glass relative p-4 md:p-6 animate-fade-in">
          <ModelTraces className="w-full" />
          <p className="mt-3 border-t border-hairline pt-3 text-xs leading-relaxed text-pearl-3">
            Tracciati calcolati in tempo reale dal modello fisiologico di MedStudy AI (modello a parametri concentrati, bozza didattica in revisione), non
            immagini di repertorio.
          </p>
        </div>
      </section>

      <section id="ambienti" className="mx-auto max-w-6xl px-5 py-16">
        <div className="eyebrow mb-3">Gli ambienti</div>
        <h2 className="max-w-2xl font-serif text-4xl text-pearl">Ogni argomento, da quattro lati: anatomia, fisiologia, clinica, esame.</h2>
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ENVIRONMENTS.map(({ icon: Icon, title, text, ai }) => (
            <article key={title} className="card p-5 transition-colors hover:border-hairline-strong">
              <Icon className={ai ? 'size-6 text-violet' : 'size-6 text-ice'} aria-hidden />
              <h3 className="mt-4 text-base font-medium text-pearl">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-pearl-3">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto grid grid-cols-1 max-w-6xl gap-6 px-5 py-16 md:grid-cols-3">
        <div className="md:col-span-1">
          <div className="eyebrow mb-3">Scienza trasparente</div>
          <h2 className="font-serif text-4xl text-pearl">Nessuna risposta senza fonte.</h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:col-span-2 sm:grid-cols-2">
          <div className="ai-block p-5">
            <div className="flex items-center gap-2 text-sm font-medium text-violet">
              <Sparkles className="size-4" /> Ciò che dice l’AI è viola
            </div>
            <p className="mt-2 text-sm leading-relaxed text-pearl-2">Ogni risposta mostra le fonti citate e il livello di incertezza. Se non ha materiale, il professore lo dice.</p>
          </div>
          <div className="reviewed-block bg-white/[0.02] p-5">
            <div className="text-sm font-medium text-pearl">Contenuti con stato dichiarato</div>
            <p className="mt-2 text-sm leading-relaxed text-pearl-2">
              Le schede sono scritte da testi di riferimento e restano “bozza” finché un medico revisore non le valida.
            </p>
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-2 text-sm font-medium text-pearl">
              <WifiOff className="size-4 text-ice" /> Gratis e offline per default
            </div>
            <p className="mt-2 text-sm leading-relaxed text-pearl-2">
              Il professore offline lavora sulle schede curate senza inviare i tuoi testi a terzi. Il modello a pagamento si attiva solo con il tuo consenso.
            </p>
          </div>
          <div className="card p-5">
            <div className="text-sm font-medium text-pearl">Simulazione, non clinica</div>
            <p className="mt-2 text-sm leading-relaxed text-pearl-2">
              Casi e modelli servono a capire i meccanismi. Non sono strumenti per diagnosticare o curare pazienti reali.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="eyebrow mb-3">Piani</div>
        <h2 className="font-serif text-4xl text-pearl">Inizia gratis. Nessun pagamento attivo.</h2>
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {PLAN_IDS.map((id) => {
            const p = PLANS[id];
            return (
              <div key={id} className={id === 'premium' ? 'card-raised p-6' : 'card p-6'}>
                <div className="flex items-baseline justify-between">
                  <h3 className="text-lg font-medium text-pearl">{p.name}</h3>
                  <span className="tabular text-pearl-2">{p.priceMonthlyEur ? `€${p.priceMonthlyEur.toFixed(2).replace('.', ',')}/mese` : 'Gratis'}</span>
                </div>
                <p className="mt-2 text-sm text-pearl-3">{p.tagline}</p>
                <ul className="prose-lumen mt-4 space-y-1.5 text-sm text-pearl-2">
                  {p.features.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-pearl-3">Prezzi indicativi in fase di test: oggi tutti gli account usano il piano Free e nessun pagamento viene richiesto.</p>
      </section>

      <footer className="border-t border-hairline">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-xs text-pearl-3 md:flex-row md:items-center md:justify-between">
          <span>MedStudy AI · piattaforma educativa, non un dispositivo medico.</span>
          <span>
            Modello 3D del cuore: HuBMAP Human Reference Atlas, licenza{' '}
            <a className="underline hover:text-pearl-2" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
            .
          </span>
          <span className="flex gap-4">
            <Link href="/privacy" className="hover:text-pearl-2">
              Privacy
            </Link>
            <Link href="/termini" className="hover:text-pearl-2">
              Termini
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
