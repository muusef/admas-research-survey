/* =========================================================
   script.js — Survey logic

   Table of contents
   1. Settings and small helpers
   2. Interface text (English + Somali)
   3. Questionnaire definition (sections and questions)
   4. Application state and page elements
   5. DOM helpers
   6. Rendering a section and its questions
   7. Handling answers
   8. Validation
   9. Navigation (welcome, sections, completion)
   10. Submission to Supabase
   11. Start-up
   ========================================================= */

"use strict";

/* ---------------------------------------------------------
   1. SETTINGS AND SMALL HELPERS
   --------------------------------------------------------- */

const SUBMIT_TIMEOUT_MS = 15000;      // Give up waiting for the database after 15 seconds.
const SUGGESTION_MAX_LENGTH = 1000;   // Maximum characters in the optional Q14 answer.

/** Builds an English + Somali text pair. */
function bi(en, so) {
  return { en: en, so: so };
}

/* ---------------------------------------------------------
   2. INTERFACE TEXT (ENGLISH + SOMALI)
   --------------------------------------------------------- */

const UI = {
  required: bi("Required", "Loo baahan yahay"),
  optional: bi("Optional", "Ikhtiyaari"),
  hintSingle: bi("Select one answer.", "Dooro hal jawaab."),
  hintMulti: bi("Select all that apply.", "Dooro dhammaan kuwa khuseeya."),
  hintMultiMax: function (max) {
    return bi("Select up to " + max + " answers.", "Dooro ugu badnaan " + max + " jawaab.");
  },
  hintText: bi(
    "Optional. A short answer is fine. You can leave this empty.",
    "Ikhtiyaari. Jawaab gaaban ayaa ku filan. Waad ka tagi kartaa madhan."
  ),
  hintConfirm: bi("Tick the box to confirm.", "Calaamadee sanduuqa si aad u xaqiijiso."),
  selectedCount: function (count, max) {
    return bi(
      count + " of " + max + " selected" + (count >= max ? ". Remove one to choose another." : "."),
      count + " ka mid ah " + max + " ayaa la doortay" + (count >= max ? ". Hal ka saar si aad mid kale u doorato." : ".")
    );
  },
  previous: bi("Previous", "Hore"),
  next: bi("Next", "Xigta"),
  submit: bi("Submit survey", "Dir sahanka"),
  submitting: bi("Submitting...", "Waa la dirayaa..."),
  confirmLabel: bi("I confirm", "Waan xaqiijinayaa"),
  questionRange: function (first, last) {
    if (first === last) {
      return bi("Question " + first + " of 15", "Su'aasha " + first + " ee 15");
    }
    return bi("Questions " + first + " to " + last + " of 15", "Su'aalaha " + first + " ilaa " + last + " ee 15");
  },
  progress: function (current, total) {
    return bi("Section " + current + " of " + total, "Qaybta " + current + " ee " + total);
  }
};

const ERRORS = {
  consent: bi(
    "Please tick the box to agree before starting.",
    "Fadlan calaamadee sanduuqa si aad u oggolaato ka hor inta aadan bilaabin."
  ),
  chooseOne: bi(
    "Please choose one answer to continue.",
    "Fadlan dooro hal jawaab si aad u sii wadato."
  ),
  chooseAtLeastOne: bi(
    "Please select at least one answer.",
    "Fadlan dooro ugu yaraan hal jawaab."
  ),
  tooMany: function (max) {
    return bi(
      "You can select up to " + max + " answers only. Please remove one first.",
      "Waxaad dooran kartaa ugu badnaan " + max + " jawaab. Fadlan hal ka saar marka hore."
    );
  },
  exclusiveConflict: bi(
    "This answer cannot be combined with the others. Please choose one or the other.",
    "Jawaabtan lama isku dari karo kuwa kale. Fadlan dooro mid ama ka mid ah."
  ),
  tooLong: bi(
    "Your answer is too long. Please shorten it to " + SUGGESTION_MAX_LENGTH + " characters or fewer.",
    "Jawaabtaadu aad bay u dheer tahay. Fadlan ka dhig " + SUGGESTION_MAX_LENGTH + " xaraf ama ka yar."
  ),
  confirmRequired: bi(
    "Please confirm your answers before submitting.",
    "Fadlan xaqiiji jawaabahaaga ka hor intaadan dirin."
  ),
  submitFailed: bi(
    "We could not submit your response. Please check your internet connection and try again. Your answers are still on this page.",
    "Jawaabahaaga lama dirin. Fadlan hubi xiriirka internetka oo mar kale isku day. Jawaabahaagu weli waxay ku jiraan boggan."
  )
};

/**
 * Optional Somali translations for answer options.
 * The official questionnaire provides options in English only, so this is empty.
 * To show a Somali line under an option, add it here, for example:
 *   "First Year": "Sannad koowaad",
 * The key must match the English option text exactly.
 */
const OPTION_TRANSLATIONS_SO = {};

/* ---------------------------------------------------------
   3. QUESTIONNAIRE DEFINITION
   Question types:
     single  = choose one (radio buttons)
     multi   = choose several (checkboxes), optional maxSelections / exclusiveOption
     text    = free text (textarea)
     confirm = single required checkbox
   "field" is the column name used when saving to Supabase.
   --------------------------------------------------------- */

const SECTIONS = [
  {
    id: "A",
    title: bi("Participant Information", "Macluumaadka Ka Qaybgalaha"),
    questions: [
      {
        id: "q1", number: 1, field: "q1_year_of_study", type: "single", required: true,
        en: "What is your current year of study?",
        so: "Sannadkee ayaad hadda waxbarashada ka maraysaa?",
        options: ["First Year", "Second Year", "Third Year", "Fourth Year", "Other"]
      }
    ]
  },
  {
    id: "B",
    title: bi("University Practical Training", "Tababarka Practical-ka ah ee Jaamacadda"),
    questions: [
      {
        id: "q2", number: 2, field: "q2_practical_activity_frequency", type: "single", required: true,
        en: "How often do you participate in practical activities during university studies, such as laboratory exercises, coding tasks, or projects?",
        so: "Immisa jeer ayaad ka qaybqaadataa hawlaha practical-ka ah inta aad jaamacadda wax ka baranayso, sida hawlaha shaybaadhka, coding-ka ama mashruucyada?",
        options: ["Always", "Often", "Sometimes", "Rarely", "Never"]
      },
      {
        id: "q3", number: 3, field: "q3_theory_practice_balance", type: "single", required: true,
        en: "How would you describe the balance between theoretical lessons and practical training in your university education?",
        so: "Sidee ayaad u tilmaami lahayd isu-dheellitirka casharrada theory-ga ah iyo tababarka practical-ka ah ee waxbarashadaada jaamacadeed?",
        options: ["Mostly theoretical", "More theoretical than practical", "Balanced", "More practical than theoretical", "Mostly practical"]
      },
      {
        id: "q4", number: 4, field: "q4_project_experience", type: "single", required: true,
        en: "Have you worked on practical technology projects as part of your university studies?",
        so: "Ma ka shaqaysay mashaariic practical ah oo technology la xiriira intii aad jaamacadda wax ka baranaysay?",
        options: ["Yes, several projects", "Yes, one project", "Currently working on a project", "No, I have not worked on any projects"]
      },
      {
        id: "q5", number: 5, field: "q5_training_opportunity_rating", type: "single", required: true,
        en: "How would you rate the practical training opportunities provided by your university?",
        so: "Sidee ayaad u qiimayn lahayd fursadaha tababarka practical-ka ah ee jaamacaddu ku siiso?",
        options: ["Very Good", "Good", "Average", "Poor", "Very Poor", "Not Sure"]
      }
    ]
  },
  {
    id: "C",
    title: bi("Practical Technology Skills", "Xirfadaha Practical-ka ah ee Technology-ga"),
    questions: [
      {
        id: "q6", number: 6, field: "q6_practiced_areas", type: "multi", required: true,
        exclusiveOption: "None of the above",
        en: "Which of the following technology areas have you practiced through actual tasks or projects?",
        so: "Qaybahee ka mid ah technology-ga ayaad ku tababartay hawlo dhab ah ama mashruucyo?",
        options: [
          "Programming", "Web Development", "Database Management", "Networking", "Cybersecurity",
          "Software Development", "Mobile App Development", "Computer Hardware and Maintenance",
          "Other", "None of the above"
        ]
      },
      {
        id: "q7", number: 7, field: "q7_problem_solving_confidence", type: "single", required: true,
        en: "How confident are you in applying your technical knowledge to solve practical problems?",
        so: "Intee ayaad ku kalsoon tahay inaad aqoontaada technology-ga u isticmaali karto xallinta dhibaatooyinka practical-ka ah?",
        options: ["Very Confident", "Confident", "Moderately Confident", "Slightly Confident", "Not Confident"]
      }
    ]
  },
  {
    id: "D",
    title: bi("Self-Learning and Skill Development", "Is-barasho iyo Horumarinta Xirfadaha"),
    questions: [
      {
        id: "q8", number: 8, field: "q8_self_learning_frequency", type: "single", required: true,
        en: "How often do you learn technology skills outside your university classes?",
        so: "Immisa jeer ayaad xirfadaha technology-ga ka barataa meel ka baxsan casharrada jaamacadda?",
        options: ["Daily", "Several times a week", "Once a week", "Several times a month", "Rarely", "Never"]
      },
      {
        id: "q9", number: 9, field: "q9_learning_methods", type: "multi", required: true,
        exclusiveOption: "I do not learn outside university",
        en: "Which methods do you use to develop your technology skills outside university?",
        so: "Hababkee ayaad u isticmaashaa horumarinta xirfadahaaga technology-ga adigoo ka baxsan jaamacadda?",
        options: [
          "YouTube Tutorials", "Online Courses", "Personal Projects", "AI Tools (e.g., ChatGPT)",
          "Books and Documentation", "Learning with Friends or Study Groups", "Other",
          "I do not learn outside university"
        ]
      }
    ]
  },
  {
    id: "E",
    title: bi("Challenges and Resources", "Caqabadaha iyo Agabka"),
    questions: [
      {
        id: "q10", number: 10, field: "q10_main_challenges", type: "multi", required: true, maxSelections: 3,
        en: "What are the main challenges you face when developing practical technology skills?",
        so: "Waa maxay caqabadaha ugu waaweyn ee aad kala kulanto horumarinta xirfadaha practical-ka ah ee technology-ga?",
        options: [
          "Lack of practical training at university", "Limited access to computers/equipment",
          "Limited internet access", "Lack of experienced instructors/guidance", "Lack of time",
          "Difficulty understanding technical concepts", "Lack of real-world project opportunities",
          "Lack of motivation", "Other"
        ]
      },
      {
        id: "q11", number: 11, field: "q11_resource_access", type: "single", required: true,
        en: "Do you have access to resources needed to practice your technology skills?",
        so: "Ma heli kartaa agabka aad u baahan tahay si aad ugu tababarto xirfadahaaga technology-ga?",
        options: ["Yes, easily", "Yes, but with difficulties", "Limited access", "No access"]
      }
    ]
  },
  {
    id: "F",
    title: bi("Career Readiness and Recommendations", "Diyaar-garowga Shaqada iyo Talooyinka"),
    questions: [
      {
        id: "q12", number: 12, field: "q12_career_readiness", type: "single", required: true,
        en: "How prepared do you feel to use your current technology skills in a professional working environment?",
        so: "Intee ayaad isu aragtaa inaad diyaar u tahay inaad xirfadahaaga technology-ga ku isticmaasho goob shaqo oo xirfadeed?",
        options: ["Very Well Prepared", "Prepared", "Moderately Prepared", "Slightly Prepared", "Not Prepared"]
      },
      {
        id: "q13", number: 13, field: "q13_university_priorities", type: "multi", required: true, maxSelections: 3,
        en: "What should universities prioritize to improve students' practical technology skills?",
        so: "Maxay tahay in jaamacaduhu mudnaanta siiyaan si loo horumariyo xirfadaha practical-ka ah ee ardayda?",
        options: [
          "More practical lab sessions", "More real-world projects", "Updated technology courses",
          "Better computer labs/equipment", "Experienced instructors", "Internship/industry opportunities",
          "Stronger connection between theory and practice", "Other"
        ]
      },
      {
        id: "q14", number: 14, field: "q14_additional_suggestion", type: "text", required: false,
        en: "What is one additional suggestion you would give to improve practical technology education at universities?",
        so: "Waa maxay hal talo oo dheeraad ah oo aad siin lahayd jaamacadaha si loo hagaajiyo barashada practical technology-ga?"
      }
    ]
  },
  {
    id: "G",
    title: bi("Final Confirmation", "Xaqiijinta Ugu Dambeysa"),
    questions: [
      {
        id: "q15", number: 15, field: "q15_honesty_confirmed", type: "confirm", required: true,
        en: "I confirm that I have answered all the questions honestly and to the best of my knowledge.",
        so: "Waxaan xaqiijinayaa inaan dhammaan su'aalaha uga jawaabay si daacad ah, anigoo ku salaynaya aqoontayda iyo waayo-aragnimadayda."
      }
    ]
  }
];

// Flat lookups built once from the definition above.
const ALL_QUESTIONS = SECTIONS.flatMap(function (section) { return section.questions; });
const QUESTIONS_BY_ID = {};
ALL_QUESTIONS.forEach(function (question) { QUESTIONS_BY_ID[question.id] = question; });

/* ---------------------------------------------------------
   4. APPLICATION STATE AND PAGE ELEMENTS
   --------------------------------------------------------- */

/** Creates the starting (empty) answer for every question. */
function createEmptyAnswers() {
  const answers = {};
  ALL_QUESTIONS.forEach(function (question) {
    if (question.type === "multi") {
      answers[question.id] = [];
    } else if (question.type === "confirm") {
      answers[question.id] = false;
    } else {
      answers[question.id] = "";
    }
  });
  return answers;
}

const state = {
  view: "welcome",                 // "welcome" | "survey" | "complete"
  currentSectionIndex: 0,
  consentAccepted: false,
  answers: createEmptyAnswers(),   // All answers live here, so going back and forth never loses them.
  isSubmitting: false,             // True while a submission is in progress (blocks double clicks).
  submissionId: null               // Random ID created per response; makes retries safe (no duplicates).
};

function byId(id) {
  return document.getElementById(id);
}

const dom = {
  configNotice: byId("config-notice"),
  configNoticeDetail: byId("config-notice-detail"),

  viewWelcome: byId("view-welcome"),
  viewSurvey: byId("view-survey"),
  viewComplete: byId("view-complete"),

  welcomeTitle: byId("welcome-title"),
  consentCheckbox: byId("consent-checkbox"),
  consentError: byId("consent-error"),
  startButton: byId("start-button"),

  progressLabelEn: byId("progress-label-en"),
  progressLabelSo: byId("progress-label-so"),
  progressPercent: byId("progress-percent"),
  progressTrack: byId("progress-track"),
  progressFill: byId("progress-fill"),

  form: byId("survey-form"),
  sectionTitle: byId("section-title"),
  sectionRange: byId("section-range"),
  questionList: byId("question-list"),
  submitError: byId("submit-error"),
  previousButton: byId("previous-button"),
nextButton: byId("next-button"),
nextButtonText: byId("next-button-text"),
nextSpinner: byId("next-spinner"),
  nextButton: byId("next-button"),
  nextButtonText: byId("next-button-text"),
  nextSpinner: byId("next-spinner"),

  completeIcon: byId("complete-icon"),
  completeTitle: byId("complete-title"),
  completeMessage: byId("complete-message"),
  completeNotice: byId("complete-notice"),
  restartButton: byId("restart-button")
};

// If supabase-config.js failed to load, fall back to a "not configured" stand-in
// so the survey still works in test mode instead of crashing.
const SURVEY_DB = window.SURVEY_DB || {
  tableName: "survey_responses",
  isConfigured: function () { return false; },
  getConfigProblem: function () { return "supabase-config.js did not load."; },
  getClient: function () { return null; }
};

/* ---------------------------------------------------------
   5. DOM HELPERS
   --------------------------------------------------------- */

/** Creates an element in one call. Text is always inserted as plain text (never as HTML). */
function createElement(tagName, options, children) {
  const settings = options || {};
  const element = document.createElement(tagName);

  if (settings.className) {
    element.className = settings.className;
  }
  if (settings.text !== undefined) {
    element.textContent = settings.text;
  }
  if (settings.attrs) {
    Object.keys(settings.attrs).forEach(function (name) {
      const value = settings.attrs[name];
      if (value !== false && value !== null && value !== undefined) {
        element.setAttribute(name, value === true ? "" : value);
      }
    });
  }
  (children || []).forEach(function (child) { element.appendChild(child); });
  return element;
}

/** Returns the English span and the Somali span for a text pair. */
function createBilingualSpans(pair) {
  return [
    createElement("span", { className: "en", text: pair.en }),
    createElement("span", { className: "so", text: pair.so, attrs: { lang: "so" } })
  ];
}

/** Replaces the content of an element with an English line and a Somali line. */
function setBilingual(element, pair) {
  element.replaceChildren.apply(element, createBilingualSpans(pair));
}

function getScrollBehavior() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/** Scrolls to the top of the page and moves keyboard focus to a heading (good for screen readers). */
function scrollToTopAndFocus(heading) {
  window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  if (heading) {
    heading.focus({ preventScroll: true });
  }
}

/* ---------------------------------------------------------
   6. RENDERING A SECTION AND ITS QUESTIONS
   --------------------------------------------------------- */

function getHint(question) {
  if (question.type === "single") { return UI.hintSingle; }
  if (question.type === "text") { return UI.hintText; }
  if (question.type === "confirm") { return UI.hintConfirm; }
  return question.maxSelections ? UI.hintMultiMax(question.maxSelections) : UI.hintMulti;
}

/** Builds the radio button or checkbox row for one answer option. */
function renderOption(question, optionLabel, index) {
  const isMulti = question.type === "multi";
  const inputId = question.id + "-option-" + index;

  const input = createElement("input", {
    attrs: {
      type: isMulti ? "checkbox" : "radio",
      id: inputId,
      name: question.id,
      value: optionLabel,
      "data-question-id": question.id
    }
  });

  const textParts = [createElement("span", { className: "option-en", text: optionLabel })];
  const somaliText = OPTION_TRANSLATIONS_SO[optionLabel];
  if (somaliText) {
    textParts.push(createElement("span", { className: "option-so", text: somaliText, attrs: { lang: "so" } }));
  }

  return createElement("label", { className: "option", attrs: { for: inputId } }, [
    input,
    createElement("span", { className: "option-text" }, textParts)
  ]);
}

/** Builds the "Q6 / Required" header plus English and Somali question text. */
function renderLegend(question) {
  const requirement = question.required ? UI.required : UI.optional;

  return createElement("legend", { className: "question-legend", attrs: { id: "legend-" + question.id } }, [
    createElement("span", { className: "question-meta" }, [
      createElement("span", { className: "question-number", text: "Q" + question.number }),
      createElement("span", {
        className: "tag " + (question.required ? "tag-required" : "tag-optional"),
        text: requirement.en + " / " + requirement.so
      })
    ]),
    createElement("span", { className: "question-en", text: question.en }),
    createElement("span", { className: "question-so", text: question.so, attrs: { lang: "so" } })
  ]);
}

/** Builds one complete question block (legend, hint, answer controls, error area). */
function renderQuestion(question) {
  const hintId = "hint-" + question.id;
  const errorId = "error-" + question.id;

  const fieldset = createElement("fieldset", {
    className: "question",
    attrs: { id: "question-" + question.id, "aria-describedby": hintId + " " + errorId }
  });

  fieldset.appendChild(renderLegend(question));
  fieldset.appendChild(createElement("p", { className: "question-hint", attrs: { id: hintId } }, createBilingualSpans(getHint(question)).map(function (span, index) {
    // Show the hint as "English / Somali" on one line.
    if (index === 1) { span.textContent = " / " + span.textContent; }
    return span;
  })));

  if (question.type === "single" || question.type === "multi") {
    const optionList = createElement("div", { className: "options" });
    question.options.forEach(function (optionLabel, index) {
      optionList.appendChild(renderOption(question, optionLabel, index));
    });
    fieldset.appendChild(optionList);

    if (question.maxSelections) {
      fieldset.appendChild(createElement("p", {
        className: "selection-count",
        attrs: { "aria-live": "polite", "data-counter-for": question.id }
      }));
    }
  }

  if (question.type === "text") {
    fieldset.appendChild(createElement("textarea", {
      className: "answer-textarea",
      attrs: {
        id: "input-" + question.id,
        name: question.id,
        rows: 5,
        maxlength: SUGGESTION_MAX_LENGTH,
        "data-question-id": question.id,
        "aria-labelledby": "legend-" + question.id
      }
    }));
    fieldset.appendChild(createElement("p", { className: "char-count", attrs: { id: "count-" + question.id } }));
  }

  if (question.type === "confirm") {
    const input = createElement("input", {
      attrs: { type: "checkbox", id: "input-" + question.id, name: question.id, "data-question-id": question.id }
    });
    fieldset.appendChild(createElement("div", { className: "options" }, [
      createElement("label", { className: "option", attrs: { for: "input-" + question.id } }, [
        input,
        createElement("span", { className: "option-text" }, [
          createElement("span", { className: "option-en", text: UI.confirmLabel.en }),
          createElement("span", { className: "option-so", text: UI.confirmLabel.so, attrs: { lang: "so" } })
        ])
      ])
    ]));
  }

  fieldset.appendChild(createElement("div", {
    className: "error-message",
    attrs: { id: errorId, role: "alert", hidden: true }
  }));

  return fieldset;
}

/** Re-applies the saved answer to the on-screen controls of one question. */
function syncQuestionUI(question) {
  const fieldset = byId("question-" + question.id);
  if (!fieldset) { return; }
  const answer = state.answers[question.id];

  if (question.type === "single" || question.type === "multi") {
    const selected = question.type === "multi" ? answer : (answer ? [answer] : []);
    const limitReached = Boolean(question.maxSelections) && selected.length >= question.maxSelections;

    fieldset.querySelectorAll("input").forEach(function (input) {
      const isChecked = selected.indexOf(input.value) !== -1;
      const optionRow = input.closest(".option");
      input.checked = isChecked;
      // Once the maximum is reached, the remaining unchecked options are locked.
      input.disabled = limitReached && !isChecked;
      optionRow.classList.toggle("is-selected", isChecked);
      optionRow.classList.toggle("is-disabled", input.disabled);
    });

    const counter = fieldset.querySelector(".selection-count");
    if (counter) {
      setBilingual(counter, UI.selectedCount(selected.length, question.maxSelections));
    }
  }

  if (question.type === "text") {
    const textarea = byId("input-" + question.id);
    textarea.value = answer;
    byId("count-" + question.id).textContent = answer.length + " / " + SUGGESTION_MAX_LENGTH;
  }

  if (question.type === "confirm") {
    const checkbox = byId("input-" + question.id);
    checkbox.checked = answer;
    checkbox.closest(".option").classList.toggle("is-selected", answer);
  }
}

/** Draws the current section: header, progress bar, questions, and button labels. */
function renderSection() {
  const sectionIndex = state.currentSectionIndex;
  const section = SECTIONS[sectionIndex];
  const total = SECTIONS.length;
  const firstNumber = section.questions[0].number;
  const lastNumber = section.questions[section.questions.length - 1].number;

  // Header
  setBilingual(dom.sectionTitle, bi("Section " + section.id + ": " + section.title.en, "Qaybta " + section.id + ": " + section.title.so));
  const range = UI.questionRange(firstNumber, lastNumber);
  dom.sectionRange.textContent = range.en + " / " + range.so;

  // Progress
  const percent = Math.round(((sectionIndex + 1) / total) * 100);
  const progressText = UI.progress(sectionIndex + 1, total);
  dom.progressLabelEn.textContent = progressText.en;
  dom.progressLabelSo.textContent = "/ " + progressText.so;
  dom.progressPercent.textContent = percent + "%";
  dom.progressFill.style.width = percent + "%";
  dom.progressTrack.setAttribute("aria-valuenow", String(percent));

  // Questions
  dom.questionList.replaceChildren();
  section.questions.forEach(function (question) {
    dom.questionList.appendChild(renderQuestion(question));
    syncQuestionUI(question);
  });

  // Buttons
  const isLastSection = sectionIndex === total - 1;
  const nextLabel = isLastSection ? UI.submit : UI.next;
  dom.nextButtonText.textContent = nextLabel.en + " / " + nextLabel.so;
  dom.previousButton.querySelector(".btn-text").textContent = UI.previous.en + " / " + UI.previous.so;
  hideSubmitError();
}

/* ---------------------------------------------------------
   7. HANDLING ANSWERS
   --------------------------------------------------------- */

/** Handles a click on a radio button or checkbox (single, multi, and confirm questions). */
function handleChoiceChange(question, input) {
  if (question.type === "single") {
    state.answers[question.id] = input.value;
  } else if (question.type === "confirm") {
    state.answers[question.id] = input.checked;
  } else if (question.type === "multi") {
    updateMultiAnswer(question, input);
  }

  showQuestionError(question, null);
  syncQuestionUI(question);
}

/** Applies the "maximum selections" and "exclusive option" rules to a checkbox group. */
function updateMultiAnswer(question, input) {
  const selected = new Set(state.answers[question.id]);
  const value = input.value;

  if (input.checked) {
    if (question.exclusiveOption && value === question.exclusiveOption) {
      // "None of the above" clears every other choice.
      selected.clear();
    } else if (question.exclusiveOption) {
      // Choosing anything else clears "None of the above".
      selected.delete(question.exclusiveOption);
    }

    if (question.maxSelections && selected.size >= question.maxSelections) {
      // Safety net: the UI already disables extra options, but never allow a 4th answer.
      return;
    }
    selected.add(value);
  } else {
    selected.delete(value);
  }

  // Keep the answers in the same order as the options list.
  state.answers[question.id] = question.options.filter(function (option) { return selected.has(option); });
}

/** Single listener for every input inside the question list (event delegation). */
dom.questionList.addEventListener("change", function (event) {
  const question = QUESTIONS_BY_ID[event.target.getAttribute("data-question-id")];
  if (question && question.type !== "text") {
    handleChoiceChange(question, event.target);
  }
});

dom.questionList.addEventListener("input", function (event) {
  const question = QUESTIONS_BY_ID[event.target.getAttribute("data-question-id")];
  if (question && question.type === "text") {
    state.answers[question.id] = event.target.value;
    byId("count-" + question.id).textContent = event.target.value.length + " / " + SUGGESTION_MAX_LENGTH;
    showQuestionError(question, null);
  }
});

/* ---------------------------------------------------------
   8. VALIDATION
   --------------------------------------------------------- */

/** Returns an error message pair for a question, or null when the answer is valid. */
function getValidationError(question) {
  const answer = state.answers[question.id];

  switch (question.type) {
    case "single":
      return question.required && !answer ? ERRORS.chooseOne : null;

    case "multi":
      if (answer.length === 0) {
        return question.required ? ERRORS.chooseAtLeastOne : null;
      }
      if (question.maxSelections && answer.length > question.maxSelections) {
        return ERRORS.tooMany(question.maxSelections);
      }
      if (question.exclusiveOption && answer.indexOf(question.exclusiveOption) !== -1 && answer.length > 1) {
        return ERRORS.exclusiveConflict;
      }
      return null;

    case "text":
      return answer.length > SUGGESTION_MAX_LENGTH ? ERRORS.tooLong : null;

    case "confirm":
      return question.required && answer !== true ? ERRORS.confirmRequired : null;

    default:
      return null;
  }
}

/** Shows (or clears, when error is null) the error message under a question. */
function showQuestionError(question, error) {
  const errorElement = byId("error-" + question.id);
  const fieldset = byId("question-" + question.id);
  if (!errorElement || !fieldset) { return; }

  if (!error) {
    errorElement.hidden = true;
    errorElement.replaceChildren();
    fieldset.classList.remove("has-error");
    return;
  }

  setBilingual(errorElement, error);
  errorElement.hidden = false;
  fieldset.classList.add("has-error");
}

/** Moves the view and keyboard focus to a question. */
function focusQuestion(question) {
  const fieldset = byId("question-" + question.id);
  if (!fieldset) { return; }
  fieldset.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
  const control = fieldset.querySelector("input:not(:disabled), textarea");
  if (control) {
    control.focus({ preventScroll: true });
  }
}

/** Validates the questions on screen. Shows every error and focuses the first one. */
function validateCurrentSection() {
  let firstInvalidQuestion = null;

  SECTIONS[state.currentSectionIndex].questions.forEach(function (question) {
    const error = getValidationError(question);
    showQuestionError(question, error);
    if (error && !firstInvalidQuestion) {
      firstInvalidQuestion = question;
    }
  });

  if (firstInvalidQuestion) {
    focusQuestion(firstInvalidQuestion);
    return false;
  }
  return true;
}

/** Validates the whole survey. If something is wrong, jumps to the first problem. */
function validateWholeSurvey() {
  for (let sectionIndex = 0; sectionIndex < SECTIONS.length; sectionIndex++) {
    const hasProblem = SECTIONS[sectionIndex].questions.some(function (question) {
      return getValidationError(question) !== null;
    });

    if (hasProblem) {
      state.currentSectionIndex = sectionIndex;
      renderSection();
      validateCurrentSection();
      return false;
    }
  }
  return true;
}

/* ---------------------------------------------------------
   9. NAVIGATION
   --------------------------------------------------------- */

function showView(viewName) {
  state.view = viewName;
  dom.viewWelcome.hidden = viewName !== "welcome";
  dom.viewSurvey.hidden = viewName !== "survey";
  dom.viewComplete.hidden = viewName !== "complete";
}

function handleStart() {
  if (!dom.consentCheckbox.checked) {
    setBilingual(dom.consentError, ERRORS.consent);
    dom.consentError.hidden = false;
    dom.consentCheckbox.focus();
    return;
  }

  state.consentAccepted = true;
  if (!state.submissionId) {
    state.submissionId = generateUuid();
  }
  state.currentSectionIndex = 0;
  showView("survey");
  renderSection();
  scrollToTopAndFocus(dom.sectionTitle);
}

function handlePrevious() {
  if (state.isSubmitting) { return; }

  if (state.currentSectionIndex === 0) {
    showView("welcome");
    scrollToTopAndFocus(dom.welcomeTitle);
    return;
  }
  state.currentSectionIndex -= 1;
  renderSection();
  scrollToTopAndFocus(dom.sectionTitle);
}

function handleNext() {
  if (!validateCurrentSection()) { return; }
  state.currentSectionIndex += 1;
  renderSection();
  scrollToTopAndFocus(dom.sectionTitle);
}

/** Shows the final screen. "saved" = stored in Supabase, "not-configured" = test mode only. */
function showCompletion(outcome) {
  const isSaved = outcome === "saved";

  setBilingual(dom.completeTitle, isSaved
    ? bi("Thank you for taking part", "Mahadsanid ka qaybgalkaaga")
    : bi("Test finished: nothing was saved", "Tijaabadii way dhammaatay: waxba lama keydin"));

  const messageParts = isSaved
    ? bi("Your response has been submitted. Your answers are anonymous and will be used only for academic research. You can now close this page.",
         "Jawaabahaaga waa la diray. Jawaabahaagu waa kuwo aan magacaaga lagu aqoonsan karin, waxaana loo isticmaali doonaa oo keliya cilmi-baadhis waxbarasho. Hadda waad xidhi kartaa boggan.")
    : bi("The survey works, but the database is not connected yet, so your answers were not stored anywhere.",
         "Sahanku wuu shaqaynayaa, laakiin kaydka xogta weli lama xirin, sidaas darteed jawaabahaaga meel lagama keydin.");
  setBilingual(dom.completeMessage, messageParts);

  dom.completeIcon.classList.toggle("is-warning", !isSaved);
  dom.completeNotice.hidden = isSaved;
  dom.restartButton.hidden = isSaved;

  // Remove answers from memory so nothing is left on screen or in state on a shared computer.
  resetSurveyState();
  showView("complete");
  scrollToTopAndFocus(dom.completeTitle);
}

function resetSurveyState() {
  state.answers = createEmptyAnswers();
  state.currentSectionIndex = 0;
  state.consentAccepted = false;
  state.submissionId = null;
  dom.consentCheckbox.checked = false;
  dom.consentError.hidden = true;
}

function handleRestart() {
  resetSurveyState();
  showView("welcome");
  scrollToTopAndFocus(dom.welcomeTitle);
}

/* ---------------------------------------------------------
   10. SUBMISSION TO SUPABASE
   --------------------------------------------------------- */

/** Creates a random unique ID (uses the browser's built-in generator when available). */
function generateUuid() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
}

/** Turns the saved answers into one database row. Column names come from each question's "field". */
function buildSubmissionPayload() {
  const payload = {
    client_submission_id: state.submissionId,
    consent_accepted: state.consentAccepted
  };

  ALL_QUESTIONS.forEach(function (question) {
    const answer = state.answers[question.id];
    if (question.type === "text") {
      const trimmed = answer.trim();
      payload[question.field] = trimmed === "" ? null : trimmed;
    } else {
      payload[question.field] = answer;
    }
  });

  return payload;
}

/**
 * Sends one response to Supabase.
 * Returns "saved" on success, or "not-configured" when no database is set up (nothing is sent).
 * Throws an Error if saving fails, so the caller can show an error and allow a retry.
 */
async function saveResponse(payload) {
  if (!SURVEY_DB.isConfigured()) {
    // Honest test mode: never pretend the data was stored.
    console.info("[Test mode] Database not configured. This response was NOT saved:", payload);
    return "not-configured";
  }

  const client = SURVEY_DB.getClient();
  const controller = new AbortController();
  const timeoutId = window.setTimeout(function () { controller.abort(); }, SUBMIT_TIMEOUT_MS);

  try {
    const result = await client.from(SURVEY_DB.tableName).insert([payload]).abortSignal(controller.signal);

    if (result.error) {
      // 23505 = duplicate client_submission_id: this exact response was already stored
      // (for example, the first attempt succeeded but the reply was lost). Treat as saved.
      if (result.error.code === "23505") {
        return "saved";
      }
      throw new Error("Supabase insert failed: " + (result.error.message || result.error.code || "unknown error"));
    }
    return "saved";
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function setSubmittingUI(isSubmitting) {
  dom.nextButton.disabled = isSubmitting;
  dom.previousButton.disabled = isSubmitting;
  dom.nextSpinner.hidden = !isSubmitting;
  dom.form.setAttribute("aria-busy", isSubmitting ? "true" : "false");

  const label = isSubmitting ? UI.submitting : UI.submit;
  dom.nextButtonText.textContent = label.en + " / " + label.so;
}

function showSubmitError(error) {
  setBilingual(dom.submitError, error);
  dom.submitError.hidden = false;
  dom.submitError.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
}

function hideSubmitError() {
  dom.submitError.hidden = true;
  dom.submitError.replaceChildren();
}

async function handleSubmit() {
  // Guard 1: ignore repeated clicks while a submission is already running.
  if (state.isSubmitting) { return; }

  // Guard 2: the whole survey must be valid, not just the last section.
  if (!validateWholeSurvey()) { return; }

  state.isSubmitting = true;
  setSubmittingUI(true);
  hideSubmitError();

  try {
    const outcome = await saveResponse(buildSubmissionPayload());
    showCompletion(outcome);
  } catch (error) {
    console.error("Survey submission failed:", error);
    showSubmitError(ERRORS.submitFailed);
  } finally {
    state.isSubmitting = false;
    setSubmittingUI(false);
  }
}

/* ---------------------------------------------------------
   11. START-UP
   --------------------------------------------------------- */

function hasAnyAnswer() {
  return ALL_QUESTIONS.some(function (question) {
    const answer = state.answers[question.id];
    return Array.isArray(answer) ? answer.length > 0 : Boolean(answer);
  });
}

function showConfigNoticeIfNeeded() {
  if (SURVEY_DB.isConfigured()) { return; }
  dom.configNoticeDetail.textContent = "Developer detail: " + SURVEY_DB.getConfigProblem();
  dom.configNotice.hidden = false;
  console.warn("Survey is in test mode. " + SURVEY_DB.getConfigProblem());
}

function initialise() {
  dom.startButton.addEventListener("click", handleStart);

  dom.consentCheckbox.addEventListener("change", function () {
    dom.consentError.hidden = true;
  });

  dom.previousButton.addEventListener("click", handlePrevious);
  dom.restartButton.addEventListener("click", handleRestart);

  // The Next/Submit button is a real submit button, so pressing Enter also works.
  dom.form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (state.currentSectionIndex === SECTIONS.length - 1) {
      handleSubmit();
    } else {
      handleNext();
    }
  });

  // Warn before leaving the page with unsaved answers.
  window.addEventListener("beforeunload", function (event) {
    if (state.view === "survey" && hasAnyAnswer()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  showConfigNoticeIfNeeded();
  showView("welcome");
}

initialise();
