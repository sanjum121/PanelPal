import { useEffect, useState } from 'react';

// Detect browser support for Speech Synthesis and Speech Recognition
export const isSpeechSynthesisSupported = () => {
 return 'speechSynthesis' in window;
};

export const isSpeechRecognitionSupported = () => {
 return 'webkitSpeechRecognition' in window;
};

// speak() utility function
export const speak = (text: string) => {
 if (!isSpeechSynthesisSupported()) {
 console.error('Speech Synthesis is not supported in this browser.');
 return;
 }

 const utterance = new SpeechSynthesisUtterance(text);
 window.speechSynthesis.speak(utterance);
};

// startListening() utility function
export type OnResultCallback = (transcript: string) => void;
export type OnEndCallback = () => void;

export const startListening = (onResult: OnResultCallback, onEnd: OnEndCallback) => {
 if (!isSpeechRecognitionSupported()) {
 console.error('Speech Recognition is not supported in this browser.');
 onEnd();
 return;
 }

 const recognition = new webkitSpeechRecognition();
 recognition.continuous = true;
 recognition.interimResults = true;

 recognition.onresult = (event) => {
 const transcript = Array.from(event.results)
 .map((result) => result[0].transcript)
 .join('');
 onResult(transcript);
 };

 recognition.onend = () => {
 onEnd();
 };

 // Handle permission denial
 recognition.onerror = (event) => {
 if (event.error === 'not-allowed') {
 console.error('Permission to use microphone was denied.');
 }
 };

 recognition.start();
};
