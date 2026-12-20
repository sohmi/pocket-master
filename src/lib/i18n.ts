import type { SupportedLanguage } from "./samples";

export const SPEECH_LOCALE_MAP: Record<SupportedLanguage, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN",
};

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: "English",
  hi: "हिंदी",
  mr: "मराठी",
};

export interface UiStrings {
  appTitle: string;
  studentSubtitle: string;
  snapOrTypeTitle: string;
  uploadPhotoBtn: string;
  photoPrivacyHint: string;
  workPlaceholder: string;
  quickSamplesLabel: string;
  diagnoseBtn: string;
  diagnosingBtn: string;
  mistakeFoundBadge: string;
  extractedProblemLabel: string;
  firstWrongStepLabel: string;
  teachClassmateHeader: string;
  clarityTrackerLabel: string;
  chatPlaceholder: string;
  sendBtn: string;
  micStartLabel: string;
  micListeningLabel: string;
  speakReplyLabel: string;
  proveItBadge: string;
  proveItSubtitle: string;
  answerPlaceholder: string;
  checkAnswerBtn: string;
  masteryUnlockedTitle: string;
  recheckScheduledNote: string;
  upcomingRechecksTitle: string;
  startFreshBtn: string;
  teacherDashboardLink: string;
  fallbackModeNotice: string;
}

export const UI_STRINGS: Record<SupportedLanguage, UiStrings> = {
  en: {
    appTitle: "Pocket Master",
    studentSubtitle: "Spot your slip • Teach your AI classmate • Master Class 6–10 Maths",
    snapOrTypeTitle: "1. Snap Your Notebook or Try a Sample",
    uploadPhotoBtn: "Snap / Upload Work",
    photoPrivacyHint: "Processed in memory only — photos are never stored.",
    workPlaceholder:
      "Type the math problem and your step-by-step attempt (e.g., (x + 3)^2 = x^2 + 9)...",
    quickSamplesLabel: "Quick-Demo Samples (Class 6–10 NCERT)",
    diagnoseBtn: "Find My Mistake",
    diagnosingBtn: "Reading your steps...",
    mistakeFoundBadge: "Mistake Found",
    extractedProblemLabel: "Problem",
    firstWrongStepLabel: "Exact Slip to Fix",
    teachClassmateHeader: "2. Teach Your Confused AI Classmate",
    clarityTrackerLabel: "Classmate Clarity",
    chatPlaceholder: "Explain in your own words why that step doesn't work...",
    sendBtn: "Send",
    micStartLabel: "Speak",
    micListeningLabel: "Listening...",
    speakReplyLabel: "Read aloud",
    proveItBadge: "3. Prove It Twice",
    proveItSubtitle: "Your classmate gets it! Now lock in mastery on a fresh problem:",
    answerPlaceholder: "Type your final answer (e.g., 11/12 or x^2 + 10x + 25)...",
    checkAnswerBtn: "Verify Answer",
    masteryUnlockedTitle: "Mastery Badge Unlocked!",
    recheckScheduledNote: "3-day spaced recheck scheduled automatically.",
    upcomingRechecksTitle: "Upcoming 3-Day Rechecks",
    startFreshBtn: "Try Another Problem",
    teacherDashboardLink: "Teacher Heatmap",
    fallbackModeNotice:
      "Offline / Demo AI mode active (no live Gemini key or quota reached) — full Class 6–10 flow ready.",
  },
  hi: {
    appTitle: "पॉकेट मास्टर",
    studentSubtitle: "अपनी गलती पहचानें • AI सहपाठी को सिखाएँ • कक्षा 6–10 गणित में महारत पाएँ",
    snapOrTypeTitle: "1. कॉपी की फोटो लें या उदाहरण चुनें",
    uploadPhotoBtn: "फोटो लें / अपलोड करें",
    photoPrivacyHint: "केवल मेमोरी में जाँच — फोटो कभी सेव नहीं की जाती।",
    workPlaceholder: "सवाल और अपने हल के चरण लिखें (जैसे: 1/2 + 1/3 = 2/5)...",
    quickSamplesLabel: "त्वरित डेमो उदाहरण (कक्षा 6–10 NCERT)",
    diagnoseBtn: "मेरी गलती खोजें",
    diagnosingBtn: "आपके चरण पढ़े जा रहे हैं...",
    mistakeFoundBadge: "गलती मिली",
    extractedProblemLabel: "सवाल",
    firstWrongStepLabel: "पहला गलत चरण",
    teachClassmateHeader: "2. अपने उलझे हुए AI सहपाठी को समझाएँ",
    clarityTrackerLabel: "सहपाठी की समझ",
    chatPlaceholder: "अपने शब्दों में समझाएँ कि यह चरण क्यों गलत है...",
    sendBtn: "भेजें",
    micStartLabel: "बोलें",
    micListeningLabel: "सुन रहा है...",
    speakReplyLabel: "सुनें",
    proveItBadge: "3. दो बार सिद्ध करें",
    proveItSubtitle: "सहपाठी समझ गया! अब नए सवाल को हल करके महारत पक्की करें:",
    answerPlaceholder: "अपना उत्तर लिखें (जैसे 11/12 या x^2 + 10x + 25)...",
    checkAnswerBtn: "उत्तर जाँचें",
    masteryUnlockedTitle: "मास्टरी बैज अनलॉक!",
    recheckScheduledNote: "3 दिन बाद का रिवीजन स्वतः सेट हो गया है।",
    upcomingRechecksTitle: "आगामी 3-दिवसीय रीचेक",
    startFreshBtn: "नया सवाल हल करें",
    teacherDashboardLink: "शिक्षक हीटमैप",
    fallbackModeNotice: "ऑफ़लाइन / डेमो AI मोड सक्रिय — कक्षा 6–10 का पूरा अभ्यास उपलब्ध है।",
  },
  mr: {
    appTitle: "पॉकेट मास्टर",
    studentSubtitle: "चूक शोधा • AI वर्गाला शिकवा • इयत्ता 6–10 गणितात प्राविण्य मिळवा",
    snapOrTypeTitle: "1. वहीचा फोटो काढा किंवा नमुना निवडा",
    uploadPhotoBtn: "फोटो काढा / निवडा",
    photoPrivacyHint: "फक्त मेमरीमध्ये तपासणी — फोटो कधीही साठवला जात नाही.",
    workPlaceholder: "गणित आणि तुमच्या पायऱ्या लिहा (उदा. (x + 3)^2 = x^2 + 9)...",
    quickSamplesLabel: "झटपट डेमो नमुने (इयत्ता 6–10 NCERT)",
    diagnoseBtn: "माझी चूक शोधा",
    diagnosingBtn: "तुमच्या पायऱ्या तपासत आहे...",
    mistakeFoundBadge: "चूक सापडली",
    extractedProblemLabel: "प्रश्न",
    firstWrongStepLabel: "पहिली चुकीची पायरी",
    teachClassmateHeader: "2. गोंधळलेल्या AI वर्गमित्राला समजावून सांगा",
    clarityTrackerLabel: "वर्गमित्राची समज",
    chatPlaceholder: "तुमच्या शब्दांत सांगा की ही पायरी का चुकली...",
    sendBtn: "पाठवा",
    micStartLabel: "बोला",
    micListeningLabel: "ऐकत आहे...",
    speakReplyLabel: "ऐका",
    proveItBadge: "3. सिद्ध करून दाखवा",
    proveItSubtitle: "वर्गमित्राला समजले! आता नवीन प्रश्नाचे उत्तर देऊन प्राविण्य सिद्ध करा:",
    answerPlaceholder: "तुमचे उत्तर लिहा (उदा. 11/12 किंवा x^2 + 10x + 25)...",
    checkAnswerBtn: "उत्तर तपासा",
    masteryUnlockedTitle: "प्राविण्य पदक मिळाले!",
    recheckScheduledNote: "3 दिवसांनंतरची उजळणी आपोआप नियोजित केली आहे.",
    upcomingRechecksTitle: "येणारी 3-दिवसांची उजळणी",
    startFreshBtn: "नवीन प्रश्न सोडवा",
    teacherDashboardLink: "शिक्षक हीटमॅप",
    fallbackModeNotice: "ऑफलाइन / डेमो AI मोड सक्रिय — इयत्ता 6–10 संपूर्ण सराव सज्ज आहे.",
  },
};
