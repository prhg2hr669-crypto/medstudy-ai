import type { Source } from './schema';

/**
 * Bibliography. Only real, published works. Chapter locators in the content
 * are indicative and must be checked by the medical reviewer against the
 * edition cited here before content is marked "reviewed".
 */
export const SOURCES: Source[] = [
  {
    id: 'src.guyton14',
    kind: 'textbook',
    citation:
      'Hall JE, Hall ME. Guyton and Hall Textbook of Medical Physiology. 14th ed. Philadelphia: Elsevier; 2021.',
  },
  {
    id: 'src.boron3',
    kind: 'textbook',
    citation: 'Boron WF, Boulpaep EL. Medical Physiology. 3rd ed. Philadelphia: Elsevier; 2017.',
  },
  {
    id: 'src.grays_students4',
    kind: 'textbook',
    citation: "Drake RL, Vogl AW, Mitchell AWM. Gray's Anatomy for Students. 4th ed. Philadelphia: Elsevier; 2020.",
  },
  {
    id: 'src.ta2',
    kind: 'terminology',
    citation:
      'Federative International Programme for Anatomical Terminology (FIPAT). Terminologia Anatomica. 2nd ed. 2019.',
    url: 'https://fipat.library.dal.ca/ta2/',
  },
  {
    id: 'src.junqueira16',
    kind: 'textbook',
    citation: "Mescher AL. Junqueira's Basic Histology: Text and Atlas. 16th ed. New York: McGraw Hill; 2021.",
  },
  {
    id: 'src.robbins10',
    kind: 'textbook',
    citation:
      'Kumar V, Abbas AK, Aster JC. Robbins and Cotran Pathologic Basis of Disease. 10th ed. Philadelphia: Elsevier; 2020.',
  },
  {
    id: 'src.katzung15',
    kind: 'textbook',
    citation: 'Katzung BG, Vanderah TW. Basic and Clinical Pharmacology. 15th ed. New York: McGraw Hill; 2021.',
  },
  {
    id: 'src.bates13',
    kind: 'textbook',
    citation:
      "Bickley LS, Szilagyi PG, Hoffman RM, Soriano RP. Bates' Guide to Physical Examination and History Taking. 13th ed. Philadelphia: Wolters Kluwer; 2021.",
  },
  {
    id: 'src.esc_acs_2023',
    kind: 'guideline',
    citation:
      'Byrne RA, Rossello X, Coughlan JJ, et al. 2023 ESC Guidelines for the management of acute coronary syndromes. Eur Heart J. 2023;44(38):3720–3826.',
    url: 'https://doi.org/10.1093/eurheartj/ehad191',
  },
  {
    id: 'src.udmi4',
    kind: 'guideline',
    citation:
      'Thygesen K, Alpert JS, Jaffe AS, et al. Fourth Universal Definition of Myocardial Infarction (2018). Eur Heart J. 2019;40(3):237–269.',
    url: 'https://doi.org/10.1093/eurheartj/ehy462',
  },
  {
    id: 'src.esc_hf_2021',
    kind: 'guideline',
    citation:
      'McDonagh TA, Metra M, Adamo M, et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599–3726. (Superseded by the 2026 ESC Guidelines for the management of heart failure: reviewer to verify each recommendation against them.)',
    url: 'https://doi.org/10.1093/eurheartj/ehab368',
  },
  {
    id: 'src.esc_hf_2026',
    kind: 'guideline',
    citation:
      'Køber L, Adamo M, Ruwald A, et al. 2026 ESC Guidelines for the management of heart failure. Eur Heart J. 2026 (published online 28 August 2026).',
    url: 'https://doi.org/10.1093/eurheartj/ehag100',
  },
  {
    id: 'src.esc_esh_htn_2018',
    kind: 'guideline',
    citation:
      'Williams B, Mancia G, Spiering W, et al. 2018 ESC/ESH Guidelines for the management of arterial hypertension. Eur Heart J. 2018;39(33):3021–3104. (Superseded by the 2024 ESC Guidelines for the management of elevated blood pressure and hypertension, doi:10.1093/eurheartj/ehae178: reviewer to verify.)',
    url: 'https://doi.org/10.1093/eurheartj/ehy339',
  },
  {
    id: 'src.esc_valve_2021',
    kind: 'guideline',
    citation:
      'Vahanian A, Beyersdorf F, Praz F, et al. 2021 ESC/EACTS Guidelines for the management of valvular heart disease. Eur Heart J. 2022;43(7):561–632.',
    url: 'https://doi.org/10.1093/eurheartj/ehab395',
  },
  {
    id: 'src.esc_pe_2019',
    kind: 'guideline',
    citation:
      'Konstantinides SV, Meyer G, Becattini C, et al. 2019 ESC Guidelines for the diagnosis and management of acute pulmonary embolism. Eur Heart J. 2020;41(4):543–603.',
    url: 'https://doi.org/10.1093/eurheartj/ehz405',
  },
  {
    id: 'src.esc_pericardial_2015',
    kind: 'guideline',
    citation:
      'Adler Y, Charron P, Imazio M, et al. 2015 ESC Guidelines for the diagnosis and management of pericardial diseases. Eur Heart J. 2015;36(42):2921–2964. (Superseded by the 2025 ESC myocarditis and pericarditis guidelines: reviewer to update.)',
    url: 'https://doi.org/10.1093/eurheartj/ehv318',
  },
  {
    id: 'src.aha_ecg_2009_ivcd',
    kind: 'guideline',
    citation:
      'Surawicz B, Childers R, Deal BJ, Gettes LS. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part III: intraventricular conduction disturbances. Circulation. 2009;119(10):e235–e240.',
    url: 'https://doi.org/10.1161/CIRCULATIONAHA.108.191095',
  },
  {
    id: 'src.aha_ecg_2009_qt',
    kind: 'guideline',
    citation:
      'Rautaharju PM, Surawicz B, Gettes LS. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram: part IV: the ST segment, T and U waves, and the QT interval. Circulation. 2009;119(10):e241–e250.',
    url: 'https://doi.org/10.1161/CIRCULATIONAHA.108.191096',
  },
  {
    id: 'src.acc_aha_brady_2018',
    kind: 'guideline',
    citation:
      'Kusumoto FM, Schoenfeld MH, Barrett C, et al. 2018 ACC/AHA/HRS guideline on the evaluation and management of patients with bradycardia and cardiac conduction delay. J Am Coll Cardiol. 2019;74(7):e51–e156.',
    url: 'https://doi.org/10.1016/j.jacc.2018.10.044',
  },
  {
    id: 'src.esc_af_2024',
    kind: 'guideline',
    citation:
      'Van Gelder IC, Rienstra M, Bunting KV, et al. 2024 ESC Guidelines for the management of atrial fibrillation developed in collaboration with the European Association for Cardio-Thoracic Surgery (EACTS). Eur Heart J. 2024;45(36):3314–3414.',
    url: 'https://doi.org/10.1093/eurheartj/ehae176',
  },
  {
    id: 'src.europace_af_2024_spotlight',
    kind: 'paper',
    citation:
      'Rienstra M, Tzeis S, Bunting KV, et al. Spotlight on the 2024 ESC/EACTS management of atrial fibrillation guidelines: 10 novel key aspects. Europace. 2024;26(12):euae298.',
    url: 'https://doi.org/10.1093/europace/euae298',
  },
  {
    id: 'src.acc_aha_svt_2015',
    kind: 'guideline',
    citation:
      'Page RL, Joglar JA, Caldwell MA, et al. 2015 ACC/AHA/HRS guideline for the management of adult patients with supraventricular tachycardia. Circulation. 2016;133:e506–e574.',
    url: 'https://doi.org/10.1161/CIR.0000000000000311',
  },
  {
    id: 'src.esc_svt_2019',
    kind: 'guideline',
    citation:
      'Brugada J, Katritsis DG, Arbelo E, et al. 2019 ESC Guidelines for the management of patients with supraventricular tachycardia. Eur Heart J. 2020;41(5):655–720.',
    url: 'https://doi.org/10.1093/eurheartj/ehz467',
  },
  {
    id: 'src.aha_va_2017',
    kind: 'guideline',
    citation:
      'Al-Khatib SM, Stevenson WG, Ackerman MJ, et al. 2017 AHA/ACC/HRS guideline for management of patients with ventricular arrhythmias and the prevention of sudden cardiac death. J Am Coll Cardiol. 2018;72(14):e91–e220.',
    url: 'https://doi.org/10.1016/j.jacc.2017.10.054',
  },
  {
    id: 'src.ase_tte_2019',
    kind: 'guideline',
    citation:
      'Mitchell C, Rahko PS, Blauwet LA, et al. Guidelines for performing a comprehensive transthoracic echocardiographic examination in adults: recommendations from the American Society of Echocardiography. J Am Soc Echocardiogr. 2019;32(1).',
    url: 'https://doi.org/10.1016/j.echo.2018.06.004',
  },
  {
    id: 'src.hra_heart',
    kind: 'model',
    citation:
      'HuBMAP Human Reference Atlas, CCF 3D Reference Object Library: VH_M_Heart and VH_M_Blood_Vasculature (male heart and vessels, Visible Human Project data), CCF release v1.3.',
    url: 'https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html',
    licence: 'CC BY 4.0',
  },
  {
    id: 'src.dodge1992',
    kind: 'paper',
    citation:
      'Dodge JT Jr, Brown BG, Bolson EL, Dodge HT. Lumen diameter of normal human coronary arteries: influence of age, sex, anatomic variation, and left ventricular hypertrophy or dilation. Circulation. 1992;86(1):232–246.',
    url: 'https://doi.org/10.1161/01.CIR.86.1.232',
  },
  {
    id: 'src.kim_pv_2005',
    kind: 'paper',
    citation:
      'Kim YH, Marom EM, Herndon JE II, McAdams HP. Pulmonary vein diameter, cross-sectional area, and shape: CT analysis. Radiology. 2005;235(1):43–49.',
    url: 'https://doi.org/10.1148/radiol.2351032106',
  },
  {
    id: 'src.walpot_lv_2019',
    kind: 'paper',
    citation:
      'Walpot J, Juneau D, Massalha S, Dwivedi G, Rybicki FJ, Chow BJW, Inácio JR. Left ventricular mid-diastolic wall thickness: normal values for coronary CT angiography. Radiol Cardiothorac Imaging. 2019;1(5):e190034.',
    url: 'https://doi.org/10.1148/ryct.2019190034',
  },
  {
    id: 'src.rajiah_papillary_2019',
    kind: 'paper',
    citation:
      'Rajiah P, Fulton NL, Bolen M. Magnetic resonance imaging of the papillary muscles of the left ventricle: normal anatomy, variants, and abnormalities. Insights Imaging. 2019;10:83.',
    url: 'https://doi.org/10.1186/s13244-019-0761-3',
  },
  {
    id: 'src.leo_fat_2019',
    kind: 'paper',
    citation:
      'Leo LA, Paiocchi VL, Schlossbauer SA, Ho SY, Faletra FF. The intrusive nature of epicardial adipose tissue as revealed by cardiac magnetic resonance. J Cardiovasc Echogr. 2019;29(2):45–51.',
    url: 'https://doi.org/10.4103/jcecho.jcecho_22_19',
  },
  {
    id: 'src.nguyen_fat_2009',
    kind: 'paper',
    citation:
      'Nguyen T, Kumar K, Francis A, et al. Pseudo cardiac tamponade in the setting of excess pericardial fat. Cardiovasc Ultrasound. 2009;7:3.',
    url: 'https://doi.org/10.1186/1476-7120-7-3',
  },
  {
    id: 'src.mcsharry2003',
    kind: 'paper',
    citation:
      'McSharry PE, Clifford GD, Tarassenko L, Smith LA. A dynamical model for generating synthetic electrocardiogram signals. IEEE Trans Biomed Eng. 2003;50(3):289–294.',
  },
  {
    id: 'src.stergiopulos1996',
    kind: 'paper',
    citation:
      'Stergiopulos N, Meister JJ, Westerhof N. Determinants of stroke volume and systolic and diastolic aortic pressure. Am J Physiol. 1996;270(6 Pt 2):H2050–H2059.',
  },
];

export const SOURCE_BY_ID = new Map(SOURCES.map((s) => [s.id, s]));
