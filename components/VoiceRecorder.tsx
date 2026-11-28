import React, { useState, useEffect } from 'react';
import { startListening, speak } from '../lib/speech';

interface VoiceRecorderProps {
 onTranscriptSubmit: (transcript: string) => void;
}

const VoiceRecorder: React.FC<VoiceRecorderProps> = ({ onTranscriptSubmit }) => {
 const [isRecording, setIsRecording] = useState(false);
 const [transcript, setTranscript] = useState('');

 const handleStartRecording = () => {
 setIsRecording(true);
 startListening(
 (newTranscript) => setTranscript(newTranscript),
 () => setIsRecording(false)
 );
 };

 const handleStopRecording = () => {
 setIsRecording(false);
 };

 const handleReplay = () => {
 speak(transcript);
 };

 return (
 <div>
 <button
 onClick={isRecording ? handleStopRecording : handleStartRecording}
 style={{
 backgroundColor: isRecording ? 'red' : 'green',
 padding: '20px',
 borderRadius: '50%',
 }}
 >
 {isRecording ? 'Stop' : 'Record'}
 </button>
 <div>{transcript}</div>
 <button onClick={handleReplay}>Replay</button>
 <a href="#" onClick={() => onTranscriptSubmit('')}>
 Type instead
 </a>
 </div>
 );
};

export default VoiceRecorder;
