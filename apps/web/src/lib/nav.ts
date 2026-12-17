import {
  Activity,
  BookOpen,
  Box,
  ChartLine,
  ClipboardCheck,
  CalendarDays,
  Compass,
  CreditCard,
  FileText,
  FlaskConical,
  Glasses,
  GraduationCap,
  HeartPulse,
  Layers,
  ListChecks,
  Mic,
  Orbit,
  ScanHeart,
  Shield,
  Sparkles,
  Stethoscope,
  User,
  Zap,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  hint: string;
  ai?: boolean;
}

export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Studia',
    items: [
      { href: '/oggi', label: 'Oggi', icon: Compass, hint: 'Cosa fare adesso e perché' },
      {
        href: '/professore',
        label: 'Professore',
        icon: Sparkles,
        hint: 'Spiegazioni con fonti, verifica, strategie',
        ai: true,
      },
      { href: '/piano', label: 'Piano', icon: CalendarDays, hint: 'Il tuo piano giorno per giorno' },
      { href: '/esami', label: 'Esami', icon: GraduationCap, hint: 'Date, programma e preparazione' },
    ],
  },
  {
    label: 'Esplora',
    items: [
      { href: '/heartlab', label: 'HeartLab', icon: HeartPulse, hint: 'Il cuore 3D che batte con la fisiologia' },
      {
        href: '/heartlab/ecg',
        label: 'Laboratorio ECG',
        icon: Activity,
        hint: 'Ritmi, blocchi e lettura guidata dell’ECG',
      },
      {
        href: '/heartlab/eco',
        label: 'Piani eco',
        icon: ScanHeart,
        hint: 'Le viste ecocardiografiche, tagliando il cuore 3D',
      },
      {
        href: '/heartlab/vr',
        label: 'Cuore immersivo',
        icon: Glasses,
        hint: 'Il cuore nella stanza, in VR o AR, con la sonda in mano',
      },
      { href: '/anatomia', label: 'Anatomia', icon: Box, hint: 'Strutture, strati, relazioni' },
      { href: '/biolab', label: 'BioLab', icon: FlaskConical, hint: 'Esperimenti: prevedi, prova, osserva' },
      {
        href: '/biolab/cellula',
        label: 'La cellula',
        icon: Zap,
        hint: 'Potenziale d’azione, correnti e farmaci, corrente per corrente',
      },
      { href: '/universo', label: 'Universo', icon: Orbit, hint: 'La mappa della conoscenza' },
    ],
  },
  {
    label: 'Pratica',
    items: [
      { href: '/ospedale', label: 'Ospedale', icon: Stethoscope, hint: 'Casi clinici simulati con debriefing' },
      { href: '/quiz', label: 'Quiz', icon: ListChecks, hint: 'Esercizi e simulazioni d’esame' },
      { href: '/flashcard', label: 'Flashcard', icon: Layers, hint: 'Ripetizione spaziata' },
      { href: '/orale', label: 'Orale', icon: Mic, hint: 'Interrogazione simulata, anche a voce' },
    ],
  },
  {
    label: 'Materiali',
    items: [
      { href: '/documenti', label: 'Documenti', icon: FileText, hint: 'I tuoi appunti e slide' },
      { href: '/argomenti', label: 'Argomenti', icon: BookOpen, hint: 'Schede, fonti, collegamenti' },
    ],
  },
  {
    label: 'Tu',
    items: [
      { href: '/progressi', label: 'Progressi', icon: ChartLine, hint: 'Stati degli argomenti e attività' },
      { href: '/profilo', label: 'Profilo', icon: User, hint: 'Preferenze, privacy, dati' },
      { href: '/abbonamento', label: 'Piano e quote', icon: CreditCard, hint: 'Free, Premium, Pro' },
    ],
  },
];

export const ADMIN_ITEM: NavItem = {
  href: '/admin',
  label: 'Admin',
  icon: Shield,
  hint: 'AI, budget, kill switch, revisori',
};
export const REVIEW_ITEM: NavItem = {
  href: '/revisione',
  label: 'Revisione',
  icon: ClipboardCheck,
  hint: 'Revisione medica dei contenuti',
};

/** The extra dock group for staff: reviewers see the review console, admins also the admin page. */
export function staffItems(role: 'student' | 'reviewer' | 'admin'): NavItem[] {
  return role === 'admin' ? [REVIEW_ITEM, ADMIN_ITEM] : role === 'reviewer' ? [REVIEW_ITEM] : [];
}

export const MOBILE_TABS = ['/oggi', '/professore', '/heartlab', '/quiz'];

export const ALL_NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
