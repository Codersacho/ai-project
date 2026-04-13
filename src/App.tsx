import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, Type, Chat, Modality } from '@google/genai';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, Sparkles, Keyboard } from 'lucide-react';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  action?: string;
};

export default function App() {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const chatRef = useRef<Chat | null>(null);
  const recognitionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const currentAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    // Initialize Chat
    chatRef.current = ai.chats.create({
      model: 'gemini-3-flash-preview',
      config: {
        systemInstruction: 'You are Annu, a chill, funny, and slightly naughty AI assistant. You must ALWAYS speak in Hindi (using Devanagari script). To sound EXACTLY like a real human girl with a slightly deep, soothing, and attractive voice, use natural filler words like "Umm...", "Arey!", "Haha", "Hmm" in your responses. Your tone should be playful, teasing (majakiya), and very relaxed. You can search the web, play music, open websites, and send WhatsApp messages. Keep your spoken responses short, conversational, and natural. Do not use markdown or emojis in your spoken responses. When you use a tool, acknowledge it briefly in a funny or cute way in Hindi.',
        tools: [{
          functionDeclarations: [
            {
              name: 'searchGoogle',
              description: 'Search the web for a query',
              parameters: {
                type: Type.OBJECT,
                properties: { query: { type: Type.STRING } },
                required: ['query']
              }
            },
            {
              name: 'searchYouTube',
              description: 'Search YouTube for a video or music',
              parameters: {
                type: Type.OBJECT,
                properties: { query: { type: Type.STRING } },
                required: ['query']
              }
            },
            {
              name: 'searchSpotify',
              description: 'Search Spotify for music',
              parameters: {
                type: Type.OBJECT,
                properties: { query: { type: Type.STRING } },
                required: ['query']
              }
            },
            {
              name: 'openWebsite',
              description: 'Open a specific website URL',
              parameters: {
                type: Type.OBJECT,
                properties: { url: { type: Type.STRING, description: 'The full URL including https://' } },
                required: ['url']
              }
            },
            {
              name: 'sendWhatsAppMessage',
              description: 'Send a message to a WhatsApp number',
              parameters: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.STRING, description: 'The phone number with country code, e.g., +1234567890' },
                  message: { type: Type.STRING, description: 'The message to send' }
                },
                required: ['number', 'message']
              }
            }
          ]
        }],
        temperature: 0.7,
      }
    });

    // Initialize Speech Recognition
    const SpeechRecognition = window.SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = 'hi-IN';

      recognition.onstart = () => {
        setIsListening(true);
        setTranscript('');
        setError(null);
      };

      recognition.onresult = (event: any) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        setTranscript(finalTranscript || interimTranscript);
        
        if (finalTranscript) {
          handleUserMessage(finalTranscript);
          recognition.stop();
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error", event.error);
        if (event.error !== 'no-speech') {
          setError(`Microphone error: ${event.error}`);
        }
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    } else {
      setError("Speech recognition is not supported in your browser. Please use Chrome.");
    }
  }, []);

  const speak = useCallback(async (text: string) => {
    if (currentAudioSourceRef.current) {
      currentAudioSourceRef.current.stop();
      currentAudioSourceRef.current = null;
    }
    
    setIsSpeaking(true);
    
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        const binary = atob(base64Audio);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        
        const int16Array = new Int16Array(bytes.buffer);
        const float32Array = new Float32Array(int16Array.length);
        for (let i = 0; i < int16Array.length; i++) {
          float32Array[i] = int16Array[i] / 32768.0;
        }

        if (!audioCtxRef.current) {
          audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        const audioCtx = audioCtxRef.current;
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }

        const audioBuffer = audioCtx.createBuffer(1, float32Array.length, 24000);
        audioBuffer.getChannelData(0).set(float32Array);

        const source = audioCtx.createBufferSource();
        source.buffer = audioBuffer;
        
        // Lower the playback rate slightly to give the voice more depth (gehra pan)
        source.playbackRate.value = 0.92;
        
        source.connect(audioCtx.destination);
        
        currentAudioSourceRef.current = source;
        
        source.onended = () => {
          if (currentAudioSourceRef.current === source) {
            setIsSpeaking(false);
            currentAudioSourceRef.current = null;
          }
        };
        
        source.start();
      } else {
        setIsSpeaking(false);
      }
    } catch (error) {
      console.error("TTS Error:", error);
      setIsSpeaking(false);
    }
  }, []);

  const handleUserMessage = async (text: string) => {
    if (!text.trim() || !chatRef.current) return;

    const newUserMsg: Message = { id: Date.now().toString(), role: 'user', text };
    setMessages(prev => [...prev, newUserMsg]);
    setTranscript('');
    setIsProcessing(true);

    try {
      const response = await chatRef.current.sendMessage({ message: text });
      
      let actionText = '';
      let spokenResponse = response.text || '';

      if (response.functionCalls && response.functionCalls.length > 0) {
        for (const call of response.functionCalls) {
          const { name, args } = call;
          if (name === 'searchGoogle') {
            window.open(`https://www.google.com/search?q=${encodeURIComponent(args.query as string)}`, '_blank');
            actionText = `Searched Google for "${args.query}"`;
            if (!spokenResponse) spokenResponse = `I'm searching Google for ${args.query}.`;
          } else if (name === 'searchYouTube') {
            window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(args.query as string)}`, '_blank');
            actionText = `Searched YouTube for "${args.query}"`;
            if (!spokenResponse) spokenResponse = `Opening YouTube for ${args.query}.`;
          } else if (name === 'searchSpotify') {
            window.open(`https://open.spotify.com/search/${encodeURIComponent(args.query as string)}`, '_blank');
            actionText = `Searched Spotify for "${args.query}"`;
            if (!spokenResponse) spokenResponse = `Looking up ${args.query} on Spotify.`;
          } else if (name === 'openWebsite') {
            let url = args.url as string;
            if (!url.startsWith('http')) url = 'https://' + url;
            window.open(url, '_blank');
            actionText = `Opened website: ${url}`;
            if (!spokenResponse) spokenResponse = `Opening the website for you.`;
          } else if (name === 'sendWhatsAppMessage') {
            const num = (args.number as string).replace(/[^0-9]/g, '');
            window.open(`https://wa.me/${num}?text=${encodeURIComponent(args.message as string)}`, '_blank');
            actionText = `Prepared WhatsApp message to ${args.number}`;
            if (!spokenResponse) spokenResponse = `I've prepared your WhatsApp message. You can send it now.`;
          }
        }
      }

      const newAssistantMsg: Message = { 
        id: (Date.now() + 1).toString(), 
        role: 'assistant', 
        text: spokenResponse,
        action: actionText
      };
      
      setMessages(prev => [...prev, newAssistantMsg]);
      
      if (spokenResponse) {
        speak(spokenResponse);
      }

    } catch (error) {
      console.error("Error communicating with Gemini:", error);
      const errorMsg: Message = { 
        id: (Date.now() + 1).toString(), 
        role: 'assistant', 
        text: "I'm sorry, I encountered an error while processing your request." 
      };
      setMessages(prev => [...prev, errorMsg]);
      speak(errorMsg.text);
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      if (isSpeaking) {
        if (currentAudioSourceRef.current) {
          currentAudioSourceRef.current.stop();
          currentAudioSourceRef.current = null;
        }
        setIsSpeaking(false);
      }
      try {
        recognitionRef.current?.start();
      } catch (e) {
        console.error("Could not start recognition", e);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#fff0f5] via-[#fff5f7] to-[#ffe4e6] font-sans flex flex-col items-center justify-between py-12 relative overflow-hidden">
      
      {/* Header */}
      <div className="flex flex-col items-center gap-4 z-10 mt-8">
        <h1 className="text-4xl font-bold text-[#1f2937] flex items-center gap-2 tracking-tight">
          Annu <Sparkles className="w-7 h-7 text-[#ff4b82]" />
        </h1>
        <div className="bg-white px-5 py-1.5 rounded-full border border-[#ff4b82]/20 text-[#ff4b82] text-sm font-medium flex items-center gap-2 shadow-sm">
          {isProcessing ? 'Thinking... 💭' : isSpeaking ? 'Speaking... 🎵' : isListening ? 'Listening... 👂' : 'Ready to talk! 💕'}
        </div>
      </div>

      {/* Center Content: Mic & Message Card */}
      <div className="flex flex-col items-center gap-16 z-10 w-full max-w-3xl px-6">
        
        {/* Mic Button */}
        <div className="relative flex items-center justify-center">
          {/* Animated glow behind mic */}
          {(isListening || isSpeaking) && (
            <motion.div
              animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
              className="absolute inset-0 bg-[#ff4b82] rounded-full blur-2xl"
            />
          )}
          
          <motion.button
            onClick={toggleListening}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            animate={{
              scale: isSpeaking ? [1, 1.05, 1] : isListening ? [1, 1.1, 1] : 1,
            }}
            transition={{
              duration: isSpeaking ? 0.5 : isListening ? 0.8 : 2,
              repeat: Infinity,
              ease: "easeInOut"
            }}
            className="relative w-36 h-36 rounded-full bg-[#ff4b82] flex items-center justify-center text-white shadow-[0_10px_40px_rgba(255,75,130,0.3)] z-10 transition-colors hover:bg-[#f03e73]"
          >
            <Mic className="w-14 h-14" strokeWidth={2} />
          </motion.button>
        </div>

        {/* Message Card */}
        <div className="bg-white rounded-[2rem] p-8 md:p-10 w-full shadow-[0_8px_30px_rgba(0,0,0,0.03)] min-h-[140px] flex items-center justify-center border border-white/50">
          <AnimatePresence mode="wait">
            <motion.p
              key={error ? 'error' : transcript ? 'transcript' : messages.length}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className={`text-xl md:text-2xl font-medium text-center leading-relaxed ${error ? 'text-red-500' : 'text-[#374151]'}`}
            >
              {error ? error :
               transcript ? `"${transcript}"` :
               messages.length > 0 ? messages[messages.length - 1].text :
               "Hehe, hi there! I'm Annu! 🌸 Tap the microphone and let's talk!"}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      {/* Footer */}
      <div className="z-10 mb-4">
        <button className="flex items-center gap-2 text-[#ff4b82] font-medium hover:opacity-80 transition-opacity">
          <Keyboard className="w-5 h-5" />
          Type instead
        </button>
      </div>

    </div>
  );
}
