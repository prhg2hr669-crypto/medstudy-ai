import type { Subject } from './schema';

export interface UniversitySeed {
  id: string;
  name: string;
  city: string;
}

export interface DegreeProgramSeed {
  id: string;
  name: string;
  /** Ministerial class of the degree. */
  classCode: string;
  years: number;
}

/**
 * Italian universities offering the single-cycle degree in Medicine and
 * Surgery (LM-41). Seed list for onboarding; an "Altro ateneo" entry covers
 * anything missing. Names only: no logos or branding are used.
 */
export const UNIVERSITIES: UniversitySeed[] = [
  { id: 'unibo', name: 'Alma Mater Studiorum – Università di Bologna', city: 'Bologna' },
  { id: 'uniroma1', name: 'Sapienza Università di Roma', city: 'Roma' },
  { id: 'uniroma2', name: 'Università degli Studi di Roma Tor Vergata', city: 'Roma' },
  { id: 'unicatt', name: 'Università Cattolica del Sacro Cuore', city: 'Roma' },
  { id: 'unicampus', name: 'Università Campus Bio-Medico di Roma', city: 'Roma' },
  { id: 'unimi', name: 'Università degli Studi di Milano', city: 'Milano' },
  { id: 'unimib', name: 'Università degli Studi di Milano-Bicocca', city: 'Milano' },
  { id: 'hunimed', name: 'Humanitas University', city: 'Milano' },
  { id: 'unisr', name: 'Università Vita-Salute San Raffaele', city: 'Milano' },
  { id: 'unipv', name: 'Università degli Studi di Pavia', city: 'Pavia' },
  { id: 'unibs', name: 'Università degli Studi di Brescia', city: 'Brescia' },
  { id: 'uninsubria', name: 'Università degli Studi dell’Insubria', city: 'Varese' },
  { id: 'unipd', name: 'Università degli Studi di Padova', city: 'Padova' },
  { id: 'univr', name: 'Università degli Studi di Verona', city: 'Verona' },
  { id: 'unitn', name: 'Università degli Studi di Trento', city: 'Trento' },
  { id: 'units', name: 'Università degli Studi di Trieste', city: 'Trieste' },
  { id: 'uniud', name: 'Università degli Studi di Udine', city: 'Udine' },
  { id: 'unito', name: 'Università degli Studi di Torino', city: 'Torino' },
  { id: 'uniupo', name: 'Università del Piemonte Orientale', city: 'Novara' },
  { id: 'unige', name: 'Università degli Studi di Genova', city: 'Genova' },
  { id: 'unipr', name: 'Università degli Studi di Parma', city: 'Parma' },
  { id: 'unimore', name: 'Università degli Studi di Modena e Reggio Emilia', city: 'Modena' },
  { id: 'unife', name: 'Università degli Studi di Ferrara', city: 'Ferrara' },
  { id: 'unifi', name: 'Università degli Studi di Firenze', city: 'Firenze' },
  { id: 'unipi', name: 'Università di Pisa', city: 'Pisa' },
  { id: 'unisi', name: 'Università degli Studi di Siena', city: 'Siena' },
  { id: 'unipg', name: 'Università degli Studi di Perugia', city: 'Perugia' },
  { id: 'univpm', name: 'Università Politecnica delle Marche', city: 'Ancona' },
  { id: 'univaq', name: 'Università degli Studi dell’Aquila', city: 'L’Aquila' },
  { id: 'unich', name: 'Università degli Studi “G. d’Annunzio” Chieti-Pescara', city: 'Chieti' },
  { id: 'unimol', name: 'Università degli Studi del Molise', city: 'Campobasso' },
  { id: 'unina', name: 'Università degli Studi di Napoli Federico II', city: 'Napoli' },
  { id: 'unicampania', name: 'Università degli Studi della Campania Luigi Vanvitelli', city: 'Napoli' },
  { id: 'unisa', name: 'Università degli Studi di Salerno', city: 'Salerno' },
  { id: 'uniba', name: 'Università degli Studi di Bari Aldo Moro', city: 'Bari' },
  { id: 'unifg', name: 'Università degli Studi di Foggia', city: 'Foggia' },
  { id: 'unicz', name: 'Università degli Studi Magna Græcia di Catanzaro', city: 'Catanzaro' },
  { id: 'unipa', name: 'Università degli Studi di Palermo', city: 'Palermo' },
  { id: 'unict', name: 'Università degli Studi di Catania', city: 'Catania' },
  { id: 'unime', name: 'Università degli Studi di Messina', city: 'Messina' },
  { id: 'unica', name: 'Università degli Studi di Cagliari', city: 'Cagliari' },
  { id: 'uniss', name: 'Università degli Studi di Sassari', city: 'Sassari' },
  { id: 'other', name: 'Altro ateneo', city: '—' },
];

export const DEGREE_PROGRAMS: DegreeProgramSeed[] = [
  { id: 'lm41', name: 'Medicina e Chirurgia', classCode: 'LM-41', years: 6 },
  { id: 'lm41_en', name: 'Medicine and Surgery (corso in inglese)', classCode: 'LM-41', years: 6 },
];

/**
 * Indicative subjects of the LM-41 course with the year in which they are
 * most often taught. Every university organises integrated courses
 * differently: the student confirms or edits these during onboarding.
 * `rootTopicId` links a subject to the part of the knowledge graph that V1
 * covers (cardiovascular system only).
 */
export const SUBJECTS: Subject[] = [
  { id: 'chimica', name: 'Chimica e propedeutica biochimica', typicalYear: 1 },
  { id: 'fisica', name: 'Fisica medica', typicalYear: 1 },
  { id: 'biologia', name: 'Biologia e genetica', typicalYear: 1 },
  { id: 'istologia', name: 'Istologia ed embriologia', typicalYear: 1, rootTopicId: 'cv.heart.myocardium' },
  { id: 'anatomia', name: 'Anatomia umana', typicalYear: 2, rootTopicId: 'cv.heart' },
  { id: 'biochimica', name: 'Biochimica', typicalYear: 2 },
  { id: 'fisiologia', name: 'Fisiologia umana', typicalYear: 2, rootTopicId: 'cv.physio' },
  { id: 'microbiologia', name: 'Microbiologia', typicalYear: 3 },
  { id: 'patologia_generale', name: 'Patologia generale e fisiopatologia', typicalYear: 3, rootTopicId: 'cv.path' },
  { id: 'semeiotica', name: 'Semeiotica e metodologia clinica', typicalYear: 3, rootTopicId: 'cv.clin' },
  { id: 'farmacologia', name: 'Farmacologia', typicalYear: 4, rootTopicId: 'cv.pharm' },
  { id: 'anatomia_patologica', name: 'Anatomia patologica', typicalYear: 4, rootTopicId: 'cv.path' },
  { id: 'cardiologia', name: 'Malattie dell’apparato cardiovascolare', typicalYear: 4, rootTopicId: 'cv' },
  { id: 'medicina_interna', name: 'Medicina interna', typicalYear: 5, rootTopicId: 'cv.clin' },
  { id: 'emergenze', name: 'Emergenze medico-chirurgiche', typicalYear: 6, rootTopicId: 'cv.clin.chest_pain' },
];

export const SUBJECT_BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]));
