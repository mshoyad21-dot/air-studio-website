// Web Speech API Helper for Voice Input & Read-Aloud

export function startSpeechRecognition({ lang = "bn-BD", onStart, onResult, onEnd, onError }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    if (onError) onError("আপনার ব্রাউজারে ভয়েস ইনপুট সাপোর্ট করে না।");
    return null;
  }
  const recognition = new SR();
  recognition.lang = lang;
  recognition.interimResults = false;
  if (onStart) onStart();
  recognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    if (onResult) onResult(transcript);
  };
  recognition.onerror = (e) => {
    if (onError) onError(e.error);
  };
  recognition.onend = () => {
    if (onEnd) onEnd();
  };
  recognition.start();
  return recognition;
}

export function speakText(text, lang = "bn-BD") {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = lang;
  window.speechSynthesis.speak(utter);
}
