'use client';

import { useState, useEffect, useRef } from 'react';

// --- Interfaces (Unchanged) ---
interface VideoInfo {
  title: string;
  thumbnail: string;
  qualities: string[];
}

interface TaskStatus {
  status: 'pending' | 'starting' | 'downloading' | 'merging' | 're-encoding' | 'complete' | 'error';
  progress: number;
  message: string;
  filename?: string;
}

// --- Helper Components (Unchanged) ---
const ProgressBar = ({ progress, statusText }: { progress: number; statusText: string }) => (
  <div className="w-full bg-gray-700 rounded-full h-8 border-2 border-gray-600 overflow-hidden relative">
    <div
      className="bg-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
      style={{ width: `${progress}%` }}
    />
    <span className="absolute inset-0 flex items-center justify-center text-sm font-medium text-white mix-blend-difference">
      {statusText} - {Math.round(progress)}%
    </span>
  </div>
);

// --- Main Page Component ---
export default function Home() {
  const [url, setUrl] = useState('');
  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const [selectedQuality, setSelectedQuality] = useState('');
  
  const [taskId, setTaskId] = useState<string | null>(null);
  const [taskStatus, setTaskStatus] = useState<TaskStatus | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!taskId) return;

    const pollStatus = async () => {
      try {
        const response = await fetch(`http://localhost:8000/api/status/${taskId}`);
        if (!response.ok) throw new Error('Failed to get status');
        
        const data: TaskStatus = await response.json();
        setTaskStatus(data);

        if (data.status === 'complete' || data.status === 'error') {
          if (intervalRef.current) clearInterval(intervalRef.current);
          if (data.status === 'complete') {
            window.location.href = `http://localhost:8000/api/fetch/${taskId}`;
            setTimeout(() => {
                setTaskId(null);
                setTaskStatus(null);
            }, 5000);
          }
          if (data.status === 'error') {
            // No need to set a separate error state, the UI will react to taskStatus.status
          }
        }
      } catch (err) {
        setError('Could not connect to the server to get status.');
        if (intervalRef.current) clearInterval(intervalRef.current);
      }
    };

    intervalRef.current = setInterval(pollStatus, 2000);
    
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [taskId]);

  const handleGetVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;
    
    setIsLoading(true);
    setError('');
    setVideoInfo(null);
    setTaskId(null);
    setTaskStatus(null);
    
    try {
      const response = await fetch('http://localhost:8000/api/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || 'Failed to fetch video info.');
      }
      const data: VideoInfo = await response.json();
      setVideoInfo(data);
      if (data.qualities.length > 0) setSelectedQuality(data.qualities[0]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownload = async () => {
    if (!selectedQuality) return;
    setError('');
    
    try {
      const response = await fetch('http://localhost:8000/api/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, quality_label: selectedQuality }),
      });
      if (!response.ok) throw new Error('Failed to start download');
      const data = await response.json();
      setVideoInfo(null); // Hide the video info card once download starts
      setTaskId(data.task_id);
    } catch (err: any) {
      setError(err.message);
    }
  };

  // --- NEW: Function to reset the entire UI state ---
  const handleReset = () => {
    setError('');
    setVideoInfo(null);
    setTaskId(null);
    setTaskStatus(null);
    setUrl(''); // Clear the URL input for a fresh start
  };

  return (
    <div className="bg-gray-900 text-white min-h-screen font-sans flex items-center justify-center p-4">
      <main className="w-full max-w-2xl mx-auto space-y-8">
        <header className="text-center">
          <h1 className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-500">
            TubeGrab
          </h1>
          <p className="text-gray-400 mt-2">A simple, modern video downloader.</p>
        </header>

        {/* --- Input Form --- */}
        <form onSubmit={handleGetVideo} className="flex shadow-lg">
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste YouTube URL here..."
            className="w-full p-4 bg-gray-800 border-2 border-gray-700 rounded-l-lg focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/50 transition"
            disabled={!!taskId || isLoading}
          />
          <button
            type="submit"
            disabled={isLoading || !url || !!taskId}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold p-4 rounded-r-lg transition disabled:bg-gray-600 disabled:cursor-not-allowed"
          >
            {isLoading ? 'Loading...' : 'Get Video'}
          </button>
        </form>

        {error && <div className="bg-red-900/50 border border-red-700 text-red-300 p-3 rounded-lg text-center">{error}</div>}

        {/* --- Task Progress & Error Section --- */}
        {taskId && taskStatus && (
          <div className="bg-gray-800 p-6 rounded-lg shadow-lg space-y-4 animate-fade-in">
            {taskStatus.status === 'error' ? (
              // --- NEW: Error State UI ---
              <div className="text-center space-y-4">
                <h3 className="text-xl font-semibold text-red-400">Download Failed</h3>
                <p className="text-gray-300 bg-gray-900/50 p-3 rounded-md text-sm break-words">
                  {taskStatus.message}
                </p>
                <button
                  onClick={handleReset}
                  className="bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-2 px-6 rounded-lg transition"
                >
                  Start Over
                </button>
              </div>
            ) : taskStatus.status !== 'complete' ? (
              // --- Existing Progress Bar UI ---
              <>
                <h3 className="text-lg font-semibold text-center">Download in Progress...</h3>
                <ProgressBar progress={Number(taskStatus.progress)} statusText={taskStatus.message} />
              </>
            ) : (
              // --- Completed State UI ---
              <div className="text-center space-y-2">
                 <h3 className="text-xl font-semibold text-emerald-400">Download Complete!</h3>
                 <p className="text-gray-300">Your file should have started downloading automatically.</p>
                 <button onClick={handleReset} className="text-sm text-cyan-400 hover:underline">
                    Download another video
                 </button>
              </div>
            )}
          </div>
        )}

        {/* --- Video Info & Download Section --- */}
        {videoInfo && !taskId && (
          <div className="bg-gray-800 rounded-lg shadow-lg overflow-hidden animate-fade-in">
            <img src={videoInfo.thumbnail} alt={videoInfo.title} className="w-full h-auto" />
            <div className="p-6 space-y-6">
              <h2 className="text-2xl font-semibold">{videoInfo.title}</h2>
              <div>
                <h3 className="font-semibold text-gray-300 mb-3">Select Quality:</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {videoInfo.qualities.map(q => (
                    <button
                      key={q}
                      onClick={() => setSelectedQuality(q)}
                      className={`p-3 rounded-lg text-center font-semibold transition border-2 ${selectedQuality === q ? 'bg-emerald-500 border-emerald-400 text-white' : 'bg-gray-700 border-gray-600 hover:border-gray-500'}`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              <button
                onClick={handleDownload}
                className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-4 rounded-lg text-lg transition shadow-md hover:shadow-lg"
              >
                Download Now
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}