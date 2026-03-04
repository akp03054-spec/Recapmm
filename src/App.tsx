import React, { useState, useRef, useEffect } from 'react';
import { Upload, Film, Settings, Download, Loader2, Play, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [filter, setFilter] = useState('normal');
  const [audioOption, setAudioOption] = useState('normal');
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<string>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!jobId || status === 'completed' || status === 'error') return;

    const eventSource = new EventSource(`/api/progress/${jobId}`);
    
    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setStatus(data.status);
      setProgress(data.progress);
      
      if (data.status === 'completed') {
        setResultUrl(data.result);
        eventSource.close();
      } else if (data.status === 'error') {
        setError(data.error);
        eventSource.close();
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [jobId, status]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setJobId(null);
      setStatus('idle');
      setProgress(0);
      setResultUrl(null);
      setError(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
      setJobId(null);
      setStatus('idle');
      setProgress(0);
      setResultUrl(null);
      setError(null);
    }
  };

  const handleSubmit = async () => {
    if (!file) return;

    setStatus('uploading');
    setProgress(0);
    setError(null);

    const formData = new FormData();
    formData.append('video', file);
    formData.append('filter', filter);
    formData.append('audioOption', audioOption);

    try {
      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Failed to start processing');
      }

      const data = await response.json();
      setJobId(data.jobId);
    } catch (err: any) {
      setError(err.message || 'An error occurred');
      setStatus('error');
    }
  };

  const getStatusText = () => {
    switch (status) {
      case 'uploading': return 'Uploading video...';
      case 'queued': return 'Waiting in queue...';
      case 'extracting_script': return 'Analyzing video & extracting script...';
      case 'generating_script': return 'Writing Myanmar recap script...';
      case 'generating_audio': return 'Generating Myanmar voiceover...';
      case 'processing_video': return 'Applying zoom, filters & combining audio...';
      case 'completed': return 'Processing complete!';
      case 'error': return 'Error occurred';
      default: return 'Ready to process';
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans selection:bg-emerald-500/30">
      <div className="max-w-4xl mx-auto px-4 py-12 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center mb-12">
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="inline-flex items-center justify-center p-3 bg-emerald-500/10 rounded-2xl mb-4"
          >
            <Film className="w-8 h-8 text-emerald-400" />
          </motion.div>
          <motion.h1 
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-4xl sm:text-5xl font-bold tracking-tight mb-4"
          >
            Video Recap <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-cyan-400">AI</span>
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-zinc-400 max-w-2xl mx-auto text-lg"
          >
            Upload a video to automatically generate a Myanmar recap script, voiceover, and apply cinematic effects.
          </motion.p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Column: Controls */}
          <div className="lg:col-span-1 space-y-6">
            
            {/* Settings Card */}
            <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 backdrop-blur-sm">
              <div className="flex items-center gap-2 mb-6">
                <Settings className="w-5 h-5 text-zinc-400" />
                <h2 className="text-lg font-medium">Processing Options</h2>
              </div>

              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Color Filter</label>
                  <select 
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    disabled={status !== 'idle' && status !== 'error'}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 outline-none transition-all disabled:opacity-50"
                  >
                    <option value="normal">Normal (No Filter)</option>
                    <option value="vibrant">Vibrant (High Contrast & Saturation)</option>
                    <option value="vintage">Vintage (Warm Fade)</option>
                    <option value="bw">Black & White</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-zinc-400 mb-2">Voice Speed</label>
                  <select 
                    value={audioOption}
                    onChange={(e) => setAudioOption(e.target.value)}
                    disabled={status !== 'idle' && status !== 'error'}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 outline-none transition-all disabled:opacity-50"
                  >
                    <option value="normal">Normal Speed</option>
                    <option value="slow">Slow & Clear</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Upload & Progress */}
          <div className="lg:col-span-2">
            
            {/* Upload Area */}
            <AnimatePresence mode="wait">
              {status === 'idle' || status === 'error' ? (
                <motion.div
                  key="upload"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="h-full"
                >
                  <div 
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`h-full min-h-[300px] border-2 border-dashed rounded-3xl flex flex-col items-center justify-center p-8 text-center cursor-pointer transition-all ${
                      file ? 'border-emerald-500/50 bg-emerald-500/5' : 'border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900/50'
                    }`}
                  >
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={handleFileChange} 
                      accept="video/*" 
                      className="hidden" 
                    />
                    
                    {file ? (
                      <>
                        <div className="w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center mb-4">
                          <Play className="w-8 h-8 text-emerald-400 ml-1" />
                        </div>
                        <h3 className="text-xl font-medium mb-2">{file.name}</h3>
                        <p className="text-zinc-500 text-sm mb-6">{(file.size / (1024 * 1024)).toFixed(2)} MB</p>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSubmit();
                          }}
                          className="bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold py-3 px-8 rounded-full transition-colors flex items-center gap-2"
                        >
                          Start Processing
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="w-16 h-16 bg-zinc-900 rounded-full flex items-center justify-center mb-4">
                          <Upload className="w-8 h-8 text-zinc-400" />
                        </div>
                        <h3 className="text-xl font-medium mb-2">Upload Video</h3>
                        <p className="text-zinc-500 text-sm max-w-xs">
                          Drag and drop your video here, or click to browse.
                        </p>
                      </>
                    )}
                  </div>
                  
                  {error && (
                    <div className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm">
                      {error}
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="progress"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-zinc-900/50 border border-zinc-800 rounded-3xl p-8 backdrop-blur-sm h-full flex flex-col justify-center"
                >
                  <div className="text-center mb-8">
                    {status === 'completed' ? (
                      <div className="w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
                        <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                      </div>
                    ) : (
                      <div className="relative w-20 h-20 mx-auto mb-6">
                        <svg className="w-full h-full transform -rotate-90">
                          <circle cx="40" cy="40" r="36" className="stroke-zinc-800" strokeWidth="8" fill="none" />
                          <circle 
                            cx="40" cy="40" r="36" 
                            className="stroke-emerald-500 transition-all duration-500 ease-out" 
                            strokeWidth="8" fill="none" 
                            strokeDasharray="226" 
                            strokeDashoffset={226 - (226 * progress) / 100} 
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-sm font-medium">{Math.round(progress)}%</span>
                        </div>
                      </div>
                    )}
                    
                    <h3 className="text-xl font-medium mb-2">{getStatusText()}</h3>
                    {status !== 'completed' && (
                      <p className="text-zinc-500 text-sm flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Please don't close this window
                      </p>
                    )}
                  </div>

                  {status === 'completed' && resultUrl && (
                    <div className="flex flex-col sm:flex-row gap-4 justify-center mt-4">
                      <a 
                        href={resultUrl}
                        download="recap_video.mp4"
                        className="bg-emerald-500 hover:bg-emerald-600 text-zinc-950 font-semibold py-3 px-8 rounded-full transition-colors flex items-center justify-center gap-2"
                      >
                        <Download className="w-5 h-5" />
                        Download Video
                      </a>
                      <button 
                        onClick={() => {
                          setFile(null);
                          setStatus('idle');
                        }}
                        className="bg-zinc-800 hover:bg-zinc-700 text-white font-medium py-3 px-8 rounded-full transition-colors"
                      >
                        Process Another
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
