import React, { useState, useRef, useEffect } from 'react';
import AssistantUI from './AssistantUI';
import './App.css';
import startupSound from './startup.mp3';
import {
  getJoke,
  getDefinition,
  getWeather,
  getDuckDuckAnswer,
  getWikipediaAnswer,
} from './AssistanApi';

const App = () => {
  const [output, setOutput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [lastContext, setLastContext] = useState(null);
  const [conversationHistory, setConversationHistory] = useState([]);
  const synthRef = useRef(window.speechSynthesis);
  const recognitionRef = useRef(null);
  const audioRef = useRef(null);

  // Select a natural voice
  const getNaturalVoice = () => {
    const voices = synthRef.current.getVoices();
    // Prefer Google or Microsoft voices for en-IN
    const preferredVoice = voices.find(voice =>
      voice.lang === 'en-IN' && (voice.name.includes('Google') || voice.name.includes('Microsoft'))
    ) || voices.find(voice => voice.lang === 'en-IN') || voices[0];
    return preferredVoice;
  };

  const speak = (text) => {
    synthRef.current.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-IN';
    utter.rate = 0.85; // Slower for natural pacing
    utter.pitch = 1.0; // Neutral pitch for warmth
    utter.voice = getNaturalVoice(); // Select natural voice
    synthRef.current.speak(utter);
  };

  const handleStart = () => {
    setInitialized(true);
    if (audioRef.current) {
      audioRef.current.play().catch((err) => console.warn('Audio play failed:', err));
      speak("Hello! This is Odel. Ready to assist you.");
    }
  };

  const controlDevice = async (deviceName, state) => {
    try {
      const res = await fetch(`https://iotx0-f34a3-default-rtdb.firebaseio.com/devices/${deviceName}.json`);
      const data = await res.json();
      console.log(`Checking device ${deviceName} existence:`, { status: res.status, data });
      if (!res.ok) {
        return speak(`Failed to check if ${deviceName} exists. Status: ${res.status}.`);
      }
      if (data === null) {
        return speak(`Device ${deviceName} does not exist. Please add it first.`);
      }
      await fetch(`https://iotx0-f34a3-default-rtdb.firebaseio.com/devices/${deviceName}/state.json`, {
        method: "PUT",
        body: JSON.stringify(state),
      });
      speak(`Device ${deviceName} turned ${state ? 'on' : 'off'}.`);
    } catch (err) {
      console.error(`Control ${deviceName} error:`, err.message);
      speak(`Failed to control ${deviceName}. Check your connection or Firebase setup.`);
    }
  };

  const addDevice = async (deviceName) => {
    if (!deviceName) {
      return speak("Please specify a device name.");
    }
    try {
      const checkRes = await fetch(`https://iotx0-f34a3-default-rtdb.firebaseio.com/devices/${deviceName}.json`);
      const checkData = await checkRes.json();
      console.log(`Adding device ${deviceName}:`, { checkStatus: checkRes.status, checkData });
      if (checkRes.ok && checkData !== null) {
        return speak(`Device ${deviceName} already exists.`);
      }
      const putRes = await fetch(`https://iotx0-f34a3-default-rtdb.firebaseio.com/devices/${deviceName}.json`, {
        method: "PUT",
        body: JSON.stringify({ state: 0, type: 'generic', created: Date.now() }),
      });
      console.log(`Put device ${deviceName} response:`, { putStatus: putRes.status });
      if (!putRes.ok) {
        return speak(`Failed to add device ${deviceName}. Status: ${putRes.status}.`);
      }
      speak(`New device ${deviceName} added successfully.`);
    } catch (err) {
      console.error('Add device error:', err.message);
      speak(`Failed to add device ${deviceName}. Check your connection or Firebase setup.`);
    }
  };

  const startListening = () => {
    if (!('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)) {
      speak("Sorry, speech recognition is not supported in this browser.");
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognizer = new SpeechRecognition();
    recognizer.lang = 'en-IN';
    recognizer.continuous = false;
    recognizer.interimResults = true;
    recognizer.onresult = async (event) => {
      const transcript = Array.from(event.results)
        .map(result => result[0].transcript)
        .join('');
      setOutput(`🎙️ You said: "${transcript}"`);
      if (event.results[0].isFinal) {
        await processQuery(transcript.toLowerCase());
        setIsListening(false);
      }
    };
    recognizer.onerror = (event) => {
      console.error('Recognition error:', event.error);
      speak("Sorry, I didn't catch that. Error: " + event.error);
      setIsListening(false);
    };
    recognizer.onend = () => {
      setIsListening(false);
    };
    recognizer.start();
    recognitionRef.current = recognizer;
    setIsListening(true);
  };
      const getCurrentDate = () => {
      const now = new Date();
      const options = { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        timeZoneName: 'short' 
      };
      return now.toLocaleDateString('en-IN', options);
    };

    const getCurrentTime = () => {
      const now = new Date();
      const options = { 
        hour: 'numeric', 
        minute: '2-digit', 
        hour12: true 
      };
      return now.toLocaleTimeString('en-IN', options);
    };
  const processQuery = async (query) => {
    if (!navigator.onLine) {
      speak("You are currently offline. I can only do basic tasks.");
      return;
    }
    const lowerQuery = query.toLowerCase().trim();
    const newEntry = { userQuery: lowerQuery, assistantResponse: '', intent: '' };
    const say = (text, intent = '') => {
      speak(text);
      newEntry.assistantResponse = text;
      newEntry.intent = intent;
    };
    try {
      if (lastContext === 'how-are-you' && /(i('|’)m|i am|doing|feeling)/.test(lowerQuery)) {
        setLastContext(null);
        return say("Glad to hear that!", 'response');
      }
      if (lowerQuery.includes('hi') || lowerQuery.includes('hello') || lowerQuery.includes('hey')) {
        return say("Hey there! How can I help?", 'greeting');
      }
      if (lowerQuery.includes('how are you') || lowerQuery.includes('how r u')) {
        setLastContext('how-are-you');
        return say("I'm doing great! What about you?", 'how-are-you');
      }
      if (lowerQuery.includes('your name') || lowerQuery.includes('who are you')) {
        return say("I am Odel, your voice assistant buddy.", 'identity');
      }
      if (lowerQuery.includes('who made you') || lowerQuery.includes('who created you')) {
        return say("I was created by Niranjan. That's all I know.", 'creator');
      }
      if (lowerQuery.includes('thank')) {
        return say("You're welcome!", 'thanks');
      }
      if (lowerQuery.includes('about yourself')) {
        return say("I'm Odel, a voice assistant built to answer, help, and chat with you.", 'about');
      }
      if (lowerQuery.includes('love me')) {
        return say("Of course! You're my favorite human.", 'love');
      }
      if (lowerQuery.includes('time') || lowerQuery.includes('what time')) {
      const time = getCurrentTime();
      return say(`The current time is ${time}.`, 'time');
      }
      if (lowerQuery.includes('date') || lowerQuery.includes('today')) {
        const date = getCurrentDate();
        return say(`Today is ${date}.`, 'date');
      }
      if (lowerQuery.includes('date and time') || lowerQuery.includes('datetime')) {
        const date = getCurrentDate();
        const time = getCurrentTime();
        return say(`Today is ${date}, and the time is ${time}.`, 'datetime');
      }
      const controlDeviceMatch = lowerQuery.match(/turn (on|off)\s+(\w+)/);
      if (controlDeviceMatch) {
        const state = controlDeviceMatch[1] === 'on' ? 1 : 0;
        const deviceName = controlDeviceMatch[2];
        return await controlDevice(deviceName, state);
      }
      const addDeviceMatch = lowerQuery.match(/add device\s+(\w+)/);
      if (addDeviceMatch) {
        const deviceName = addDeviceMatch[1];
        return await addDevice(deviceName);
      }
      if (lowerQuery.includes('joke')) {
        const joke = await getJoke();
        return say(joke, 'joke');
      }
      if (lowerQuery.includes('weather')) {
        const weather = await getWeather();
        return say(weather, 'weather');
      }
      if (lowerQuery.includes('define')) {
        const word = lowerQuery.replace("define", "").trim();
        const meaning = await getDefinition(word);
        return say(`Definition of ${word}: ${meaning}`, 'definition');
      }
      let answer = await getDuckDuckAnswer(lowerQuery);
      if (!answer || answer.length < 5) {
        answer = await getWikipediaAnswer(lowerQuery);
      }
      if (!answer || answer.length < 5) {
        say("I couldn't find a good answer for that. Try rephrasing?", 'no-answer');
      } else {
        say(answer, 'info');
      }
    } catch (err) {
      console.error('Process query error:', err.message);
      say("An error occurred while processing your query.", 'error');
    } finally {
      setConversationHistory(prev => [...prev.slice(-4), newEntry]);
    }
  };

  useEffect(() => {
    const loadVoices = () => {
      synthRef.current.getVoices();
    };
    window.speechSynthesis.onvoiceschanged = loadVoices;
    const handleOnline = () => speak("You're back online.");
    const handleOffline = () => speak("You are offline. Some features may not work.");
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      synthRef.current.cancel();
      recognitionRef.current?.abort();
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  return (
    <div>
      {!initialized ? (
        <div className="start-overlay">
          <button className="start-button" onClick={handleStart}>🚀 Start Odel Assistant</button>
        </div>
      ) : null}
      <AssistantUI
        isListening={isListening}
        output={output}
        onTalk={startListening}
      />
      <audio ref={audioRef} src={startupSound} preload="auto" />
    </div>
  );
};

export default App;