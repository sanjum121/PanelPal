import React, { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { speak } from '../../../lib/speech';
import VoiceRecorder from '../../../components/VoiceRecorder';

const calculateWPM = (transcript: string) => {
 const words = transcript.split(' ').length;
 const minutes = 1; // Assuming 1 minute of speech
 return words / minutes;
};

const detectFillerWords = (transcript: string) => {
 const fillerWords = ['um', 'uh', 'like'];
 return transcript.split(' ').filter((word) => fillerWords.includes(word)).length;
};

const detectPauses = (transcript: string) => {
 // Simple pause detection based on punctuation
 return (transcript.match(/\.\s+/g) || []).length;
};

const SessionPage: React.FC = () => {
 const { id } = useParams();
 const [transcript, setTranscript] = useState('');
 const [evaluation, setEvaluation] = useState({
 wpm: 0,
 pauses: 0,
 fillerWords: 0,
 });

 useEffect(() => {
 // Auto-speak question on load
 speak(`Question for session ${id}`);
 }, [id]);

 const handleTranscriptSubmit = (newTranscript: string) => {
 setTranscript(newTranscript);
 const wpm = calculateWPM(newTranscript);
 const pauses = detectPauses(newTranscript);
 const fillerWords = detectFillerWords(newTranscript);
 setEvaluation({ wpm, pauses, fillerWords });
 };

 return (
 <div>
 <h1>Session {id}</h1>
 <VoiceRecorder onTranscriptSubmit={handleTranscriptSubmit} />
 <div>
 <p>WPM: {evaluation.wpm}</p>
 <p>Pauses: {evaluation.pauses}</p>
 <p>Filler Words: {evaluation.fillerWords}</p>
 </div>
 </div>
 );
};

export default SessionPage;
