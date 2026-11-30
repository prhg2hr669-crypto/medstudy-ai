# HeartLab specification (D5)

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

HeartLab is the first place where the four lenses meet on one organ: an anatomically reviewed 3D heart, a live physiology model that drives it, a clinical case that uses it, and an examiner that tests it. All clinical and physiological content below is a draft for review by a physician and an anatomist; nothing ships unreviewed.

## Learning objectives

| Subject | The student can… |
|---|---|
| Anatomia | Identify chambers, valves, fibrous skeleton, conduction system, coronary arteries and veins, pericardium; describe internal features and relations in the mediastinum |
| Fisiologia | Explain the seven phases of the cardiac cycle with valve states; read the Wiggers diagram and PV loop; predict effects of preload, afterload, contractility and heart rate |
| Elettrofisiologia | Relate conduction pathway to ECG waves; recognise a normal 12-lead ECG |
| Clinica (intro) | Link LAD occlusion to anterior ST elevation and to the myocardium at risk |

## 3D heart requirements

| Group | Structures (V1 target, about 45) |
|---|---|
| External | Pericardium (fibrous, serous), auricles, sulci, apex, base |
| Chambers | RA, LA, RV, LV; interatrial and interventricular septum (muscular, membranous); fossa ovalis, crista terminalis, moderator band, trabeculae carneae |
| Valves | Tricuspid (3 leaflets), pulmonary, mitral (anterior and posterior leaflets), aortic (3 cusps); chordae tendineae; papillary muscles; fibrous skeleton |
| Conduction (labelled schematic) | SA node, internodal pathways, AV node, His bundle, left and right bundle branches, Purkinje network |
| Coronary | LCA, LAD, LCx, RCA, PDA, marginal and diagonal branches; great, middle and small cardiac veins; coronary sinus |
| Great vessels | Ascending aorta and arch, pulmonary trunk and arteries, pulmonary veins, SVC, IVC, ligamentum arteriosum |

Every structure carries a topic ID, Italian, English and Latin (Terminologia Anatomica) names, a reviewed description, relations, clinical correlations and sources. Each mesh records its origin and licence in the asset manifest.

**Fidelity and limits shown to students:** geometry derived from a single adult donor (Visible Human); conduction system drawn as a schematic, not segmented anatomy; cycle deformation is modelled, not imaged. These limits appear in an "About this model" panel.

## Asset sources and licensing

| Source | Licence (as stated on the source) | Content | Recommended use |
|---|---|---|---|
| [HRA 3D reference organs](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html) (HuBMAP), heart male and female v1.2 | CC BY 4.0 | GLB, created from Visible Human data | **Base geometry**, with attribution in the app |
| [BodyParts3D](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html) (DBCLS) | README says CC BY 4.0 but links CC BY-SA 2.1 JP | OBJ, keyed to FMA | Reference only until the licence is clarified in writing |
| [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) | CC BY-SA 4.0 (share-alike) | Blender, derived from BodyParts3D | Avoid in our assets: share-alike would extend to derivatives |
| [BioDigital Human](https://pricing.biodigital.com/) | Commercial; SDK on School and Business plans | Full body | Benchmark; licensing option later (needs approval) |
| [PTB-XL](https://physionet.org/content/ptb-xl/1.0.3/) (PhysioNet) | CC BY 4.0 | 21,799 12-lead ECGs, 18,869 patients, 500 Hz | Real ECG traces for the ECG lab and the case |
| Marketplaces (CGTrader, TurboSquid, Sketchfab) | Per asset, not verified | Varies | Only after case-by-case licence and accuracy review |

**Recommendation:** HRA heart as the base, refined in Blender (leaflets, chordae, conduction schematic, coronary detail) and reviewed by an anatomist. First task of Phase 0: an asset audit that lists which of the 45 target structures the HRA mesh already contains. Using external data with licensing implications needs Antonio's approval.

## Anatomy interactions

- Orbit, zoom, pan; double-click to focus a structure; keyboard navigation through the structure list.
- Select, isolate, hide, ghost (semi-transparent) by structure or by layer: pericardium → myocardium → interior → valves → conduction → coronary.
- Section planes matching standard echo views: four-chamber, parasternal long axis, short axis.
- "Inside view": the camera enters the left ventricle and watches the mitral and aortic valves through a cycle.
- Labels on demand with leader lines; quiz mode hides labels and asks the student to click the named structure.
- Every selection writes to the context bus, so "Chiedi al professore" already knows the structure.

## Cardiac cycle visualisation

The 3D heart, the Wiggers diagram (aortic, LV and LA pressures, LV volume, ECG, heart sounds) and the PV loop share one clock. A scrubber moves through the cycle at 0.1x to 1x speed; any moment can be frozen and explained.

| Phase | AV valves | Semilunar valves | What the student sees |
|---|---|---|---|
| Atrial systole | Open | Closed | Atria contract, last filling of ventricles, a-wave |
| Isovolumetric contraction | Closed (S1) | Closed | Pressure rises, volume constant; vertical line on the PV loop |
| Rapid ejection | Closed | Open | Aortic valve opens, volume falls fast |
| Reduced ejection | Closed | Open | Ejection slows, T wave |
| Isovolumetric relaxation | Closed | Closed (S2) | Pressure falls at constant volume; dicrotic notch |
| Rapid filling | Open | Closed | Mitral opens, ventricle fills |
| Diastasis | Open | Closed | Slow filling; shortens first when heart rate rises |

Blood flow is shown as particles coloured by oxygen saturation; heart sounds S1 and S2 play on valve closure (synthesised, can be muted).

## AI integration

The professor receives the context payload described in D3 and may answer with whitelisted actions. Example exchange:

> **Studente** (ventricolo sinistro selezionato): Cosa succede a questa struttura in sistole?
> 
> **Professore** (violet block, sources: knowledge card *Ciclo cardiaco*, appunti p. 14): La sistole inizia con la contrazione isovolumetrica: la mitrale si è appena chiusa (S1), la valvola aortica è ancora chiusa, quindi la pressione sale senza variazione di volume… [Mostra contrazione isovolumetrica] [Apri PV loop] [Interrogami su questo]

Grounding comes first from reviewed knowledge cards per structure and phase, then from the student's documents. If neither covers the question, the answer says so and is marked as general explanation.

## Physiology experiments (BioLab, V1)

| Experiment | Student changes | Expected observation | Model limit stated |
|---|---|---|---|
| Frank–Starling | Preload (venous volume, EDV) | Higher EDV, higher stroke volume; PV loop widens | No neural or hormonal regulation |
| Afterload | Systemic resistance; aortic stenosis | Higher LV pressure, higher ESV, lower stroke volume | Valve as simple resistance |
| Contractility | Emax (inotropy) | Steeper end-systolic line, lower ESV, higher stroke volume | No cellular calcium model |
| Heart rate | 50 to 180 bpm | Diastasis shortens first, then filling falls | No baroreflex in V1 |

The model is validated against textbook adult reference values (for example EDV about 120 mL, stroke volume about 70 mL, aortic pressure about 120/80 mmHg), with exact targets fixed by the reviewer.

## Clinical simulation: "Dolore toracico in pronto soccorso"

Educational scenario, not clinical guidance. Patient: man, 58, smoker, hypertensive, dyslipidaemic; 40 minutes of oppressive retrosternal pain radiating to the left arm, sweating.

*[Diagram: scenario flow · chest pain, anterior STEMI · draft for review]* (see Phase 0 doc)

The AI speaks only in the history step; every finding, delay event and outcome is authored in the scenario file and reviewed.

- **Decision points:** time to ECG; ECG interpretation; whether to consider aortic dissection before antithrombotic therapy; urgency of reperfusion.
- **Time:** a scenario clock runs; authored events fire on delays (for example worsening pain and a penalty when no ECG by minute 10).
- **Findings:** history facts, exam findings, ECG (anterior ST elevation, a real trace selected from PTB-XL), troponin, chest X-ray if requested.
- **Critical actions (draft):** ECG within 10 minutes of first contact; recognise anterior STEMI; consider aortic dissection, pulmonary embolism, pericarditis, pneumothorax; recognise need for urgent reperfusion. Reference to confirm with the reviewer: 2023 ESC Guidelines for the management of acute coronary syndromes.

## Assessment

| Where | How |
|---|---|
| Anatomy | Click-the-structure (3D hotspot), name-the-structure, relations questions |
| Physiology | Order the phases; predict the change before running an experiment, then compare |
| Case | Rubric: critical actions, timing, missed findings, differential quality (scored by a stronger model against the rubric, explained line by line) |
| Oral | 5 to 8 questions on the cardiac cycle with follow-ups; report of covered and missing points |

Every result writes learning events to the topics involved; the debrief recommends the next activity in another lens (for example: missed LAD territory → HeartLab coronary layer).
