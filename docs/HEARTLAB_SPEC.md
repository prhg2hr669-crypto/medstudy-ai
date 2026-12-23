# HeartLab specification (D5)

> Source: Phase 0 Discovery (Claude Doc "MedStudy AI — Phase 0 Discovery", 29 Nov 2026), imported 30 Nov 2026. Sections marked *Implementation notes* describe what the code actually does today.

HeartLab is the first place where the four lenses meet on one organ: an anatomically reviewed 3D heart, a live physiology model that drives it, a clinical case that uses it, and an examiner that tests it. All clinical and physiological content below is a draft for review by a physician and an anatomist; nothing ships unreviewed.

## Learning objectives

| Subject | The student can… |
|---|---|
| Anatomia | Identify chambers, valves, fibrous skeleton, conduction system, coronary arteries and veins, pericardium; describe internal features and relations in the mediastinum |
| Fisiologia | Explain the seven phases of the cardiac cycle with valve states; read the Wiggers diagram and PV loop; predict effects of preload, afterload, contractility and heart rate |
| Elettrofisiologia | Relate conduction pathway to ECG waves; recognise a normal 12-lead ECG; read a tracing systematically (rate, rhythm, atrial activity, AV conduction, QRS, axis, ST and T) and recognise the common rhythm and conduction disorders, saying where the disturbance is |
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
| [HRA 3D reference organs](https://hubmapconsortium.github.io/ccf/pages/ccf-3d-reference-library.html) (HuBMAP), v1.3 | CC BY 4.0 | GLB, created from Visible Human data: heart, blood vessels, about 20 male organs, the female ones | **Base geometry** of the heart (D-046), then of the female organs and of inner details, with attribution in the app |
| [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html) (DBCLS) | [CC BY 4.0 since 27 Feb 2025](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), before CC BY-SA 2.1 JP | OBJ, keyed to FMA: skeleton, muscles, vessels, brain and organs of one man | **Base geometry of the body** (approved 22 Dec 2026, D-049), with attribution in the app |
| [Z-Anatomy](https://github.com/Z-Anatomy/Models-of-human-anatomy) | CC BY-SA 4.0 (share-alike) | Blender, derived from BodyParts3D | Avoid in our assets: share-alike would extend to derivatives |
| [BioDigital Human](https://pricing.biodigital.com/) | Commercial; SDK on School and Business plans | Full body | Benchmark; licensing option later (needs approval) |
| [PTB-XL](https://physionet.org/content/ptb-xl/1.0.3/) (PhysioNet) | CC BY 4.0 | 21,799 12-lead ECGs, 18,869 patients, 500 Hz | Real ECG traces for the ECG lab and the case |
| Marketplaces (CGTrader, TurboSquid, Sketchfab) | Per asset, not verified | Varies | Only after case-by-case licence and accuracy review |

**Recommendation:** HRA heart as the base, refined in Blender (leaflets, chordae, conduction schematic, coronary detail) and reviewed by an anatomist. First task of Phase 0: an asset audit that lists which of the 45 target structures the HRA mesh already contains. Using external data with licensing implications needs Antonio's approval.

## Anatomy interactions

- Orbit, zoom, pan; double-click to focus a structure; keyboard navigation through the structure list.
- Select, isolate, hide, ghost (semi-transparent) by structure or by layer: pericardium → myocardium → interior → valves → conduction → coronary.
- Section planes matching standard echo views: four-chamber, parasternal long axis, short axis (built with eleven views of the ASE 2019 guideline, see *Echo section planes* below).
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

Blood flow is shown as drops of about 1 mL that follow the volumes and flows of the model, red in the left heart, blue in the right, amber when they come back through a leaking valve; heart sounds S1 and S2 play on valve closure (synthesised, can be muted).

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

## Clinical simulation: "Dispnea notturna in pronto soccorso"

Educational scenario, not clinical guidance (added 2 Dec 2026, D-031). Patient: woman, 76, hypertensive for twenty years, type 2 diabetes; woken at 3 a.m. by severe breathlessness, pink frothy sputum, two weeks of exertional dyspnoea and swollen ankles. At arrival: blood pressure 208/114 mmHg, heart rate 122, SpO2 84%, respiratory rate 34. Triggers to find in the history: amlodipine and ramipril stopped ten days ago, ibuprofen three times a day for a week, saltier meals.

- **Decision points:** respiratory support now (oxygen, then non-invasive ventilation); recognising pulmonary oedema from a hypertensive crisis with preserved ejection fraction; an intravenous vasodilator while systolic pressure is high, after ruling out contraindications (PDE5 inhibitors, severe aortic stenosis); a loop diuretic; avoiding fluids, routine opioids and intravenous beta-blockers; an ECG to exclude an acute coronary syndrome.
- **Time:** the clock runs at half a minute per question. Without respiratory support hypoxia worsens at minute 6; without ventilation or nitrates the patient tires at minute 15 and is exhausted at minute 25, which ends the case with intubation. Treatments act in two steps: nitroglycerin lowers the pressure within minutes and again after titration (10 minutes later), furosemide relieves congestion after 20 minutes (D-028). If nitroglycerin is started with systolic pressure below 110 mmHg, the pressure falls too far.
- **Findings:** history from the fact sheet (21 facts), examination (fine crackles from the bases to mid-lung fields, gallop, raised jugular pressure, warm and congested profile, ankle oedema), ECG with left ventricular hypertrophy and strain (synthetic), arterial blood gas, NT-proBNP, high-sensitivity troponin, blood tests, chest X-ray, lung ultrasound and bedside echocardiography (ejection fraction about 55%), each with its own delay.
- **Critical actions (draft):** oxygen or ventilation within 10 minutes; non-invasive ventilation; intravenous nitroglycerin with high systolic pressure; the diagnosis. Important: loop diuretic, ECG within 15 minutes (the case's target), adherence and over-the-counter drugs, differential diagnosis, natriuretic peptides, echocardiography, perfusion profile, contraindications before nitrates. References: 2021 ESC heart failure guidelines for the acute recommendations (superseded by the 2026 edition: the reviewer checks each one, D-030), 2026 ESC heart failure guidelines for the classification, 2018 ESC/ESH hypertension guidelines for the hypertensive emergency (superseded by the 2024 ESC guidelines: reviewer to verify), Guyton and Hall chapter 39 and Katzung chapters 12 and 13 for the physiology and the drugs.
- **Why the treatment works:** the debrief computes two states of the 0D model, at arrival (stiff ventricle, high resistance, blood shifted centrally) and after nitroglycerin (lower resistance and stressed volume, nothing else changed), and draws the two pressure–volume loops with left atrial pressure, end-diastolic pressure and volume, aortic pressure, stroke volume and ejection fraction. The student predicts before computing; the numbers are the model's, not the patient's (D-029).

## Clinical simulation: "Palpitazioni in pronto soccorso"

Educational scenario, not clinical guidance (added 12 Dec 2026, D-038). Patient: woman, 78, hypertensive for fifteen years, a transient ischaemic attack three years ago and on aspirin 100 mg ever since, never anticoagulated. Irregular palpitations that started "yesterday evening about eight", roughly 30 hours before arrival, continuous since. At arrival: heart rate 148 and irregular, blood pressure 112/74 mmHg, SpO2 95%, no congestion. Triggers to find in the history: two coffees and two glasses of wine at a dinner out, snoring with witnessed pauses, ten kilos above her usual weight.

- **Decision points:** rate control as the initial therapy in the acute setting; the ejection fraction before choosing diltiazem or verapamil; the thromboembolic risk and an oral anticoagulant; what to do with the aspirin; whether the arrhythmia may be cardioverted at 30 hours from onset, and under which conditions; the comorbidity plan.
- **Time:** the clock runs at half a minute per question. Without rate control the patient becomes more symptomatic at minute 18, congested at minute 36 and haemodynamically unstable at minute 50, which ends the case. A beta-blocker brings the mean rate towards 110 and, after titration at 12 minutes, to about 95; digoxin acts slowly, with its full effect at 25 minutes. Cardioversion, by either route, restores sinus rhythm and stops the deterioration, and the debrief says what the guideline thinks of doing it here.
- **Findings:** history from the fact sheet (14 facts), examination (irregular pulse of varying amplitude with a pulse deficit, variable first sound, no congestion, normal neurological examination), 12-lead ECG (irregularly irregular, no P waves, narrow QRS: synthetic), blood tests including thyroid function, bedside echocardiography (ejection fraction about 55%, dilated left atrium, no significant mitral stenosis), chest X-ray.
- **Critical actions (draft):** ECG within 10 minutes; rate control within 30 minutes; an oral anticoagulant. Important: time of onset, the history of hypertension and the transient ischaemic attack, the current medication, pulse and auscultation, echocardiography, blood tests, stopping the aspirin, the risk-factor plan. To avoid: early cardioversion (electrical or pharmacological) without appropriate anticoagulation or transoesophageal echocardiography, and antiplatelet therapy as a substitute for the anticoagulant. Reference: 2024 ESC guidelines on atrial fibrillation, with the class of each recommendation shown in the app; the intravenous doses are deliberately not stated (D-039).
- **Why the treatment works:** the debrief computes two states of the 0D model, atrial fibrillation at 148 and at 95 beats a minute, differing only in rate, with no atrial contraction in either (flat left atrial elastance). A longer diastole raises end-diastolic volume and stroke volume by more than a fifth, while cardiac output in the model does not rise: the benefit of rate control lies in the symptoms, in diastolic coronary perfusion time and in preventing tachycardia-induced cardiomyopathy, which the model does not contain (D-029).

## Assessment

| Where | How |
|---|---|
| Anatomy | Click-the-structure (3D hotspot), name-the-structure, relations questions |
| Physiology | Order the phases; predict the change before running an experiment, then compare |
| Case | Rubric: critical actions, timing, missed findings, differential quality (scored by a stronger model against the rubric, explained line by line) |
| Oral | 5 to 8 questions on the cardiac cycle with follow-ups; report of covered and missing points |

Every result writes learning events to the topics involved; the debrief recommends the next activity in another lens (for example: missed LAD territory → HeartLab coronary layer).

## Implementation notes (2026-12-01)

**The model (2026-12-23, D-046).** Two files of the Human Reference Atlas v1.3 describe the heart of one man: `VH_M_Heart` has the four chambers, the interventricular septum, the four valves and the papillary muscles; `VH_M_Blood_Vasculature` has his vessels, among them the aorta with its arch, the pulmonary arteries and veins, the venae cavae, the trunks of the coronary arteries and the cardiac veins. The 3D heart joins them into one piece of tissue and divides it into 33 selectable structures: 26 from the atlas (4 chambers, septum, 4 valves, 5 papillary muscles, 5 great vessels, 5 coronary arteries, coronary sinus, cardiac veins) and 7 schematic ones (SA node, AV node, His bundle, both bundle branches, Purkinje network, epicardial fat). Each structure has a layer, Italian, English and Latin names, a description, relations, clinical notes where relevant and sources; where the model departs from the atlas or leaves something out, the card says it in a note of its own. The schematic structures are flagged, and the attribution and licence (CC BY 4.0) are shown in the app. Still missing from the 45-structure target: pericardium, auricles and sulci as structures of their own, fossa ovalis, crista terminalis, moderator band, single leaflets, chordae tendineae, fibrous skeleton, septal perforators, ligamentum arteriosum.

**HeartLab (`/heartlab`).** The 3D heart, the Wiggers diagram (aortic, left ventricular and left atrial pressures, left ventricular volume, synthetic lead II ECG, heart sounds) and the PV loop share one clock with a phase scrubber and speeds of 0.1×, 0.25×, 0.5× and 1×. Open valves are lit at the model's valve events (their leaflets do not move yet), the heart moves as one body and each chamber holds the volume of the model at that instant (D-048), the impulse runs through the walls from the sinus node to the base of the ventricles, S1 and S2 are synthesised at valve closure (mutable), and the blood runs from the veins to the arteries through the chambers and the open valves as drops of about 1 mL: as many in each chamber as its millilitres at that instant, as fast as flow over section, amber when a leaking valve sends them back (D-045). The scene opens with solid walls; «Interno» makes them see-through and shows valves, conduction system and blood, «Flusso» the drops alone, and «Aspetto» holds the colours (natural or those of the lesson) and the level of detail (D-047). Seven pathology presets change the parameters and show their difference from the normal heart. An "About this model" panel lists the model's version, its review state from the review console (a draft until a physician signs that exact version, D-034), assumptions and limits. The professor can be asked from the selected structure or the current phase.

**Anatomy (`/anatomia`).** Search in the three languages, structures grouped by layer with a hide toggle per layer, isolate, transparency to see valves and conduction, six standard views (anterior, posterior, left, right, superior, inferior), labels on demand, a structure card with names, relations and clinical notes, deep links (`?structure=lad`), and the "find the structure" quiz: the first correct click counts as correct, later ones as partial, and each answer is a learning event.

**BioLab (`/biolab`).** The four experiments in the table above, each in four steps: the question, the student's prediction (recorded before the run), the run on the model with before/after numbers and plots, and the explanation with the model's stated limit. The prediction is graded and stored as a learning event; the pathology presets are free exploration (D-018).

**Clinical simulation (`/ospedale`).** The anterior STEMI case is implemented as specified: a scenario clock, history from the fact sheet (no model plays the patient yet), examination, orders with delayed results, treatments with prerequisites, a working diagnosis and a differential, authored events on delay (for example no ECG by minute 10), a bedside monitor and a 12-lead ECG on paper. The ECG is synthetic, built per lead with the anterior ST-elevation pattern and reciprocal changes and labelled as such, instead of a PTB-XL recording (D-015). The debrief compares the log with the rubric line by line and suggests what to study next.

**Second case (2026-12-02).** "Dispnea notturna in pronto soccorso" is implemented as specified above, with the engine features it needed (D-028): treatments whose effect arrives later on the case clock, deterioration that can end the case, and milestones and outcomes declared by each scenario, so the debrief draws the case's own time targets on the timeline (for this case: arrival to respiratory support, to nitroglycerin, to diuretic). The 12-lead ECG gained a left ventricular hypertrophy with strain profile (tall voltages, lateral ST depression and T inversion), synthetic like the others. The debrief of this case includes the physiology panel described above, with links to the BioLab afterload experiment and the diastolic dysfunction preset. Unit tests play the case through good management, deterioration, low-pressure nitrates and poor management, and check that the two model states differ only in the treatment's parameters; an end-to-end test plays it in the browser up to the computed loops.

**ECG lab (`/heartlab/ecg`, 2026-12-07, D-036).** Sixteen patterns in six groups, each drawn by the synthetic 12-lead generator and labelled "ECG sintetico didattico": sinus rhythm, sinus bradycardia and tachycardia; atrial fibrillation and flutter (2:1, 4:1, variable); first-degree AV block, Mobitz I, Mobitz II, 2:1 and complete AV block (junctional or ventricular escape); right and left bundle branch block; ventricular extrasystoles (bigeminy, trigeminy, one in five) and monomorphic ventricular tachycardia; anterior STEMI and left ventricular hypertrophy with strain. The generator keeps an atrial and a ventricular schedule (ladder model): P waves, flutter waves or fibrillation on one side, conducted, escape and ectopic beats on the other, with Gaussian waves per template lead (after McSharry et al. 2003) and the limb leads derived from I and II. Wenckebach groups lengthen the PR by decreasing increments, Mobitz II keeps it constant, complete block dissociates atria and ventricles, VT shows AV dissociation, a monophasic aVR and an extreme axis. Unit tests measure every pattern on the drawing (QRS width at the 0.05 mV threshold, R–R regularity, PR sequences, f-wave amplitude in AF, compensatory pause) and check that what is drawn matches the reading key for 240 random cases.

- **Explore:** sliders and choices change the rate, the PR, the conduction ratio, the escape rhythm or the frequency of extrasystoles, within the definition of the pattern; the 12-lead on paper, a 10-second rhythm strip in II or V1 with calipers (drag the arms or step them by one small square, 40 ms, with the arrows; march an interval along the strip), the ladder diagram under the strip, and the conduction system as a schematic with the site of the disturbance in red that lights up as each impulse passes when the student plays the sweep (real time or a quarter speed). Beside them: what the model measures on the tracing (rates, regularity, PR values, QRS, QT and QTc by Bazett, axis, beats conducted, ectopic and blocked), the mechanism, the criteria with their sources, and reading tips. Links lead to the topic card and to a guided reading of the same group.
- **Guided reading:** a tracing drawn from a seed (a random seed, or one in the link so a case can be shared), optionally from one group. Eight steps, one at a time, each with how to find the answer on the paper; after each answer the expected one and an explanation built from the measurements of that strip. The diagnosis comes last. At the end the score out of 8, the pattern, the ladder diagram and the conduction map, and the reading is saved: the server grades it again and records the learning events (D-036).
- **Where students meet it:** the dock, the HeartLab header, the topic cards of the rhythm topics (one link per pattern) and the daily plan, which proposes a guided reading of the group when a rhythm topic is in consolidation.
- **Review:** each pattern is an item of the review console (kind ECG) with its texts, key, measurements at the default values and waveforms, laid out in Italian.

**Echo section planes (`/heartlab/eco`, 2026-12-07, D-037).** The plane of a virtual transthoracic transducer cuts the 3D heart, and the section becomes a synthetic B-mode image: bright myocardium and valves, dark blood, speckle, the sector of a phased-array probe with its depth scale and the index-marker dot. Eleven standard views of the ASE 2019 guideline (Mitchell et al.), in three windows: parasternal long axis; parasternal short axis at the great vessels, the aortic valve, the mitral valve, the papillary muscles and the apex; apical 4, 5, 2 and 3 chambers; subcostal 4 chambers. Each view is a pose (window, rotation, tilt) computed from landmarks of the model, so the planes follow the geometry: in this heart the 2-chamber plane falls 61° and the 3-chamber plane 123° counterclockwise from the 4-chamber, where the guideline says about 60° each. Labels come from the section itself (which closed loop is a cavity, which a wall), and use the abbreviations of Italian echo reports (VS, VD, AS, AD, SIV, VM, VT, VAo, VP, Ao, AP).

- **Explore:** the views grouped by window; rotation (−180° to 180°, clockwise or counterclockwise), tilt (−60° to 60°, towards the base or the apex in the parasternal window, forward or back in the others) and depth (6 to 24 cm). The image and the 3D heart follow the probe: the heart is cut along the plane, so that muscle, fat and the lining of the cavities show on the cut faces, with the fan and the transducer with its marker, and turned as on the echo screen (or left in its anatomical position). A pose within 8° of a standard view is named as that view and its description opens; otherwise the nearest view is offered. Beside them: how to obtain the view (with the citation and the pose the model uses), what it shows, and the structures the guideline lists, each marked in or out of the plane, plus whatever else the plane cuts; hovering or tapping one finds it on the image and in 3D.
- **Riconosci la vista:** an unlabelled image of a standard view with an arrow on one of its structures (a case per seed). The student names the view (half a point for the right window with the wrong view) and the structure among five; then the labelled image, the cut heart and the description. The server grades the answers again and records them (D-037).
- **Where students meet it:** the dock, the HeartLab header, the echocardiography topic card and the cards of the chambers and valves (each links to the first view that shows it).
- **Review:** each view is an item of the review console (kind echo) with how to obtain it, what it shows, the structures, the depth and the notes on the model.
- **Limits, stated on the page:** one static frame, the heart halfway through the beat; no Doppler, M-mode or motion; the liver, the lungs, the pericardium and the chest wall are not modelled; in the model the tricuspid valve sits at the level of the mitral valve in short axis.

**The cell laboratory (`/biolab/cellula`, 2026-12-14, D-040).** Below the whole heart, the cell that makes it beat: a conductance model of the ventricular myocyte and of the sinoatrial node, with nine currents and Hodgkin–Huxley gates, integrated at 10 µs in the student's browser. It is a teaching model, not a published ionic model: the conductances were tuned so that the measurements come out at the textbook numbers (resting −87 mV, peak +28 mV, dV/dt 235 V/s, APD90 246 ms at 1 Hz, effective refractory period 263 ms; the node 97 a minute, maximum diastolic potential −62 mV, phase 4 slope 78 mV/s), and the page lists what it leaves out.

- **The preset:** 13 of them, between the two cell kinds — the antiarrhythmic classes I, III and IV, adrenergic tone, a rate of 3 Hz, potassium at 7,0 and at 3,0; on the node, vagal and adrenergic tone, ivabradine and a calcium blocker. Each asks the student to predict the direction before anything is computed; the server grades the prediction and only then does the trace appear, with the explanation.
- **What it shows:** the action potential against the normal cell with its phases marked along the top (the boundaries are read from the trace, so with I_to blocked the phase 1 band disappears instead of mislabelling the plateau); the six currents that matter for that cell as small multiples, each with its own scale because the sodium spike and the plateau currents are three orders of magnitude apart; a table of the measurements against the normal cell; and the gates of the channels from 0 to 1.
- **What the student changes:** the stimulation rate, extracellular potassium, autonomic tone and the block of each current from 0 to 90%, with the model recomputed about a quarter of a second after the slider stops. Tabulating the gate curves and the rectifiers took one simulation from 1.49 s to 0.20 s, which is what makes a live slider possible.
- **Where students meet it:** the dock under "Esplora", the BioLab header, the topic cards of the ventricular and the pacemaker action potential, refractoriness and the antiarrhythmics, and a link on to the ECG laboratory ("from the potential to the tracing").
- **Review:** each preset is an item of the review console (kind cell) with its text, its parameters and what the student is expected to see.
- **Limits, stated on the page:** no pumps or exchangers (so the resting potential follows the potassium equilibrium closely), no intracellular calcium and therefore no excitation–contraction coupling, no T-type calcium current on the node (its autonomic tone is usable between about 0,5 and 1,7), no ATP-sensitive potassium channel, drug block as a constant fraction with no use- or voltage-dependence, currents in relative units, and one cell with no propagation and no transmural differences.

**The heart in the room (`/heartlab/vr`, 2026-12-17, D-041).** The same heart, beating with the 0D model, in a WebXR session: in a headset it floats at arm's length at twice life size, in AR at 1.5× in front of the viewer, and without a headset the room stays on the screen.

- **Hands:** squeezing one controller holds the heart and turns it with the hand; squeezing both moves it with their midpoint, turns it with the line between them and scales it by their spread, from a third to six times life size. Released, it stays where it was left; «Richiama il cuore» brings it back in front of the viewer.
- **The probe:** the left controller is the transducer, its face 7 cm ahead of the fist and its index marker on the right; held against the heart, it cuts it and the synthetic B-mode image of that plane appears on a panel beside the heart, with the nearest of the 11 standard views and how far the plane, the beam and the probe are from it. On a screen the probe lands where the student clicks, aimed along the line of sight, and can be turned, tilted and aligned to the guideline pose.
- **Panels:** the card of the selected structure (Italian and English names, description) and the echo image, both drawn by the app on a canvas and turned towards the viewer.
- **Limits, stated on the page:** never tried on a real headset or AR phone (only against an emulated Quest 3); holding and the probe need controllers, with hand tracking the hands are pointers only; the AR heart is not anchored to a surface; the echo image is the static frame of the echo planes.

**Not built yet.** The inside view, colouring of the blood by its oxygen saturation (today red on the left and blue on the right), vortices, moving leaflets, shape keys from a Blender pipeline, a phase-ordering exercise, and evaluation of the case by a model (the rubric is matched deterministically).
